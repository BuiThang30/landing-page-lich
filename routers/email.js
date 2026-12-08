// API đơn hàng + email
//   POST /api/orders                 tạo đơn
//   GET  /api/orders/:id?key=        xem trạng thái đơn
//   POST /api/orders/:id/paid        khách báo đã chuyển khoản -> mail cho người bán
//   GET  /api/orders/:id/admin?t=    trang xác nhận (mở từ nút trong mail)
//   POST /api/orders/:id/admin?t=    người bán xác nhận -> mail cho khách
const crypto = require("crypto");
const express = require("express");
const orders = require("../services/orders");
const { mailAdmin, mailSuccess, mailShort, details, SHOP } = require("../services/mailer");
const { money, statusText } = require("../services/format");

const router = express.Router();
router.use(express.urlencoded({ extended: false, limit: "10kb" }));

class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Xử lý lần lượt, tránh bấm 2 lần gửi 2 mail
let queue = Promise.resolve();
const locked = (fn) => {
  const run = queue.then(fn);
  queue = run.catch(() => {});
  return run;
};

const publicView = (o) => ({ ok: true, id: o.id, status: o.status, total: o.total, due: o.due });

function customerOrder(id, key) {
  const o = orders.find(id);
  if (!o || o.key !== key) throw new UserError("Không tìm thấy đơn hàng", 404);
  return o;
}

// Địa chỉ web khách đang dùng (localhost, ngrok, tên miền riêng...) để link trong mail trỏ đúng về đó.
// Chỉ nhận tên máy hợp lệ. Nếu .env có BASE_URL thì BASE_URL được ưu tiên (xem services/mailer.js).
const VALID_HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;
function baseOf(req) {
  const host = String(req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
  if (!VALID_HOST.test(host)) return undefined;
  const proto = String(req.get("x-forwarded-proto") || req.protocol).split(",")[0].trim();
  return `${proto === "https" ? "https" : "http"}://${host}`;
}

function validate(body = {}) {
  const clean = (v, max) => String(v || "").replace(/[\r\n\t|]+/g, " ").trim().slice(0, max);
  const d = {
    hoTen: clean(body.hoTen, 80),
    sdt: clean(body.sdt, 15),
    email: clean(body.email, 120),
    diaChi: clean(body.diaChi, 250),
    soLuong: Number(body.soLuong),
  };
  if (!d.hoTen || !d.diaChi || !/^(0|\+84)\d{9}$/.test(d.sdt) ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(d.email) ||
      !(Number.isInteger(d.soLuong) && d.soLuong >= 1 && d.soLuong <= orders.LIMIT)) {
    throw new UserError("Thông tin chưa hợp lệ");
  }
  return d;
}

// Chống spam: tối đa 30 đơn mỗi giờ
const recent = [];
function limit() {
  while (recent.length && recent[0] < Date.now() - 3600000) recent.shift();
  if (recent.length >= 30) throw new UserError("Hệ thống đang bận, vui lòng thử lại sau", 429);
  recent.push(Date.now());
}

// Còn bao nhiêu cuốn (hiện trên thanh menu)
router.get("/stock", (req, res) => {
  res.set("Cache-Control", "no-store").json({ ok: true, limit: orders.LIMIT, left: orders.left() });
});

function checkStock(n) {
  const left = orders.left();
  if (left <= 0) throw new UserError("Rất tiếc, lịch đã bán hết", 409);
  if (n > left) throw new UserError(`Chỉ còn ${left} cuốn, vui lòng giảm số lượng`, 409);
}

router.post("/orders", (req, res) => {
  const data = validate(req.body);
  limit();
  checkStock(data.soLuong); // kiểm tra và tạo đơn cùng lúc, không bị 2 người mua vượt số lượng
  const o = orders.create({ ...data, baseUrl: baseOf(req) });
  res.status(201).json({ ...publicView(o), key: o.key });
});

router.get("/orders/:id", (req, res) => {
  res.set("Cache-Control", "no-store").json(publicView(customerOrder(req.params.id, req.query.key)));
});

// Khách bấm "Đặt lại từ đầu": hủy đơn chưa chuyển khoản, trả số cuốn về kho
router.post("/orders/:id/cancel", async (req, res) => {
  const o = customerOrder(req.params.id, req.body?.key);
  await locked(async () => {
    if (o.status === "CHO_CHUYEN_KHOAN") orders.update(o, { status: "DA_HUY" });
  });
  res.json(publicView(o));
});

router.post("/orders/:id/paid", async (req, res) => {
  const o = customerOrder(req.params.id, req.body?.key);
  await locked(async () => {
    if (o.status !== "CHO_CHUYEN_KHOAN" && o.status !== "CHUA_DU") return;
    if (!orders.holding(o)) checkStock(o.soLuong); // đơn đã quá hạn giữ hàng: phải còn hàng mới nhận
    o.adminKey = crypto.randomUUID(); // mỗi mail một mã mới, nút trong mail cũ hết hiệu lực
    o.baseUrl = baseOf(req) || o.baseUrl; // link trong mail theo địa chỉ khách đang dùng
    await mailAdmin(o); // gửi được mail mới đổi trạng thái, lỗi thì khách bấm lại
    orders.update(o, { status: "CHO_XAC_NHAN" });
  });
  res.json(publicView(o));
});

/* ---------- Trang của người bán ---------- */
const page = (body) => `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${SHOP}</title>
<style>body{font-family:sans-serif;text-align:center;padding:32px 16px;background:#fafafa}
h1{font-family:serif;font-weight:400}button{font-size:22px;padding:14px 24px;border:1px solid #000;border-radius:15px;background:#fff;cursor:pointer}
input{font-size:20px;padding:8px}</style>${body}`;

// Nút trong mail chỉ dùng được 1 lần: đúng mã của mail mới nhất và đơn đang chờ xác nhận
const usable = (o, t) => o.adminKey === t && o.status === "CHO_XAC_NHAN";
const USED = "Nút này đã được dùng hoặc đã hết hiệu lực";
const usedPage = (o, t) => page(`<h1>${USED}</h1>` +
  (o.adminKey === t ? `<p>Đơn ${o.id}: ${statusText(o)}</p>` : ""));

function adminOrder(req, res, next) {
  const o = orders.find(req.params.id);
  if (!o) return res.status(404).send(page("<h1>Link không hợp lệ</h1>"));
  if (!usable(o, req.query.t)) return res.status(410).send(usedPage(o, req.query.t));
  req.order = o;
  next();
}

// GET chỉ hỏi lại, bấm nút (POST) mới xử lý: tránh trình quét mail tự xác nhận đơn
router.get("/orders/:id/admin", adminOrder, (req, res) => {
  const o = req.order;
  const short = req.query.a === "thieu";
  res.send(page(`<h1>Thông Tin và Thanh Toán</h1><h3>Đơn ${o.id}</h3>${details(o)}
<form method="post" onsubmit="this.querySelector('button').disabled=true">
<input type="hidden" name="action" value="${short ? "thieu" : "ok"}">
${short ? `<p>Số tiền vừa nhận (VNĐ):<br><input name="received" type="number" min="0" max="${o.due - 1}" value="0"></p>` : ""}
<button>${short ? "Báo khách chưa đủ tiền" : "Xác nhận đơn hàng"}</button></form>`));
});

router.post("/orders/:id/admin", adminOrder, async (req, res) => {
  const o = req.order;
  try {
    const message = await locked(async () => {
      if (!usable(o, req.query.t)) return USED; // kiểm tra lại, phòng bấm ở 2 tab cùng lúc
      const { action, received } = req.body || {};
      if (action === "ok") {
        await mailSuccess(o);
        orders.update(o, { status: "DA_XAC_NHAN", due: 0 });
        return "✓ Thanh toán thành công. Đã gửi mail cho khách.";
      }
      if (action !== "thieu") throw new UserError("Yêu cầu không hợp lệ");
      const got = Number(received) || 0;
      if (got < 0 || got >= o.due) throw new UserError("Số đã nhận phải từ 0 đến dưới " + money(o.due));
      const due = o.due - got;
      await mailShort(o, due);
      orders.update(o, { status: "CHUA_DU", due });
      return "Đã báo khách còn thiếu " + money(due) + ".";
    });
    res.send(page(`<h1>${message}</h1>`));
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    res.status(400).send(page(`<h1>${e instanceof UserError ? e.message : "Chưa gửi được mail, hãy thử lại"}</h1>`));
  }
});

router.use(require("./shop")); // tranh đã bán + đăng nhập admin

// Lỗi trả về dạng JSON cho trang web
router.use((err, req, res, next) => {
  if (!(err instanceof UserError)) console.error(err);
  res.status(err.status || 500).json({ ok: false, error: err instanceof UserError ? err.message : "Lỗi máy chủ" });
});

module.exports = router;
