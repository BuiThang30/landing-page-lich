// Tranh "Sản Phẩm Khác": đánh dấu đã bán + đăng nhập admin bằng link gửi vào Gmail admin
//   GET  /api/sold                danh sách tranh đã bán (ai cũng xem được)
//   GET  /api/me                  đang là admin hay không
//   POST /api/sold/:id            admin đặt đã bán / chưa bán  { sold: true|false }
//   GET  /api/admin/login         trang xin link đăng nhập
//   POST /api/admin/login         gửi link đăng nhập vào ADMIN_EMAIL
//   GET  /api/admin/enter?t=      mở từ mail, bấm nút để đăng nhập
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const { mailAdminLogin, SHOP } = require("../services/mailer");
const orders = require("../services/orders");

const router = express.Router();
const DIR = path.join(__dirname, "..", "data");
const SOLD_FILE = process.env.SOLD_FILE || path.join(DIR, "sold.json");
const SECRET_FILE = path.join(DIR, "secret.key");
fs.mkdirSync(DIR, { recursive: true });

/* ---------- Tranh đã bán ---------- */
let sold = new Set();
try { sold = new Set(JSON.parse(fs.readFileSync(SOLD_FILE, "utf8"))); } catch {}
function saveSold() {
  fs.writeFileSync(SOLD_FILE + ".tmp", JSON.stringify([...sold].sort()));
  fs.renameSync(SOLD_FILE + ".tmp", SOLD_FILE);
}

/* ---------- Đăng nhập admin ---------- */
// Các Gmail được làm admin (thêm Gmail khác vào đây, hoặc ADMIN_EMAIL trong .env)
const ADMINS = ["buiquangthang30102003@gmail.com", "anhpq2906@gmail.com", "khanh.phunggia2010@gmail.com", process.env.ADMIN_EMAIL]
  .filter(Boolean).map((e) => e.trim().toLowerCase());
// Khóa ký cookie tự sinh một lần, lưu trong data/secret.key (không cần cấu hình)
let secret;
try { secret = fs.readFileSync(SECRET_FILE, "utf8").trim(); } catch {}
if (!secret) { secret = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 }); }

const sign = (exp, who) => crypto.createHmac("sha256", secret).update(`admin|${exp}|${who}`).digest("hex");
const COOKIE = "bm_admin";
const DAYS = 30;

function isAdmin(req) {
  const m = String(req.headers.cookie || "").match(new RegExp("(?:^|; )" + COOKIE + "=([^;]+)"));
  if (!m) return false;
  const [exp, who, mac] = m[1].split(".");
  if (!(Number(exp) > Date.now()) || !who || !mac) return false;
  const good = Buffer.from(sign(exp, who)), got = Buffer.from(mac);
  const email = Buffer.from(who, "base64url").toString();
  return good.length === got.length && crypto.timingSafeEqual(good, got) && ADMINS.includes(email) ? email : false;
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(403).json({ ok: false, error: "Bạn chưa đăng nhập admin" });
  next();
}

// Đặt cookie đăng nhập 30 ngày cho một Gmail admin
function setLogin(req, res, email) {
  const exp = Date.now() + DAYS * 86400000;
  const who = Buffer.from(email).toString("base64url");
  const secure = String(req.get("x-forwarded-proto") || req.protocol).split(",")[0].trim() === "https" ? "; Secure" : "";
  res.set("Set-Cookie", `${COOKIE}=${exp}.${who}.${sign(exp, who)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; SameSite=Lax${secure}`);
}

// Đăng nhập bằng Google: GOOGLE_CLIENT_ID trong .env (xem hướng dẫn gửi kèm)
const CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || "").trim();
const CLIENT_OK = /^[\w.-]+\.apps\.googleusercontent\.com$/.test(CLIENT_ID);

const tokens = new Map(); // mã trong link mail -> { email, hạn dùng } (dùng 1 lần, 15 phút)
const asks = [];
const VALID_HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;
function baseOf(req) {
  if (process.env.BASE_URL) return process.env.BASE_URL.replace(/\/$/, "");
  const host = String(req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
  const proto = String(req.get("x-forwarded-proto") || req.protocol).split(",")[0].trim();
  return VALID_HOST.test(host) ? `${proto === "https" ? "https" : "http"}://${host}` : `http://localhost:${process.env.PORT || 3000}`;
}

const page = (body) => `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${SHOP}</title>
<style>body{font-family:sans-serif;text-align:center;padding:32px 16px;background:#fafafa}
h1{font-family:serif;font-weight:400}button{font-size:20px;padding:14px 24px;border:1px solid #000;border-radius:15px;background:#fff;cursor:pointer}
a{color:inherit}</style>${body}`;

router.get("/admin/login", (req, res) => {
  const who = isAdmin(req);
  const mailForm = `<p>Nhập Gmail admin, link đăng nhập sẽ được gửi vào Gmail đó.</p>
<form method="post"><p><input name="email" type="email" placeholder="Gmail admin" required style="font-size:20px;padding:10px;width:min(360px,90%)"></p><button>Gửi link đăng nhập</button></form>`;
  const google = `<p>Đăng nhập bằng tài khoản Google của admin</p>
<div id="g" style="display:flex;justify-content:center;min-height:44px"></div><p id="msg" style="color:#a40000"></p>
<script src="https://accounts.google.com/gsi/client" async defer></script>
<script>
addEventListener("load", function init() {
  if (!window.google || !google.accounts) return setTimeout(init, 200);
  google.accounts.id.initialize({
    client_id: "${CLIENT_ID}", ux_mode: "popup",
    callback: async (r) => {
      const res = await fetch("/api/admin/google", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential: r.credential }) });
      const j = await res.json().catch(() => ({}));
      if (j.ok) location.href = "/#san-pham-khac"; else document.getElementById("msg").textContent = j.error || "Không đăng nhập được";
    }
  });
  google.accounts.id.renderButton(document.getElementById("g"), { theme: "outline", size: "large", text: "signin_with", locale: "vi", width: 300 });
});
</script>`;
  res.send(page(`<h1>Đăng nhập admin</h1>${who ? `<p>Đang đăng nhập: <b>${who}</b></p>` +
    `<p><a href="/#san-pham-khac">Về trang web</a></p><form method="post" action="/api/admin/logout"><button>Đăng xuất</button></form>`
    : CLIENT_OK ? google : mailForm}`));
});

// Google trả về một mã đã ký (credential). Hỏi Google xem mã có thật không rồi mới tin.
router.post("/admin/google", async (req, res) => {
  try {
    if (!CLIENT_OK) throw new Error("Chưa cấu hình GOOGLE_CLIENT_ID");
    const credential = String(req.body?.credential || "");
    const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential), { signal: AbortSignal.timeout(8000) });
    const t = await r.json();
    if (!r.ok || t.aud !== CLIENT_ID || String(t.email_verified) !== "true" || !(Number(t.exp) * 1000 > Date.now())) {
      return res.status(401).json({ ok: false, error: "Đăng nhập Google không hợp lệ" });
    }
    const email = String(t.email || "").toLowerCase();
    if (!ADMINS.includes(email)) return res.status(403).json({ ok: false, error: `${email} không phải tài khoản admin` });
    setLogin(req, res, email);
    res.json({ ok: true, email });
  } catch (e) {
    console.error("Đăng nhập Google lỗi:", e.message);
    res.status(500).json({ ok: false, error: "Không kết nối được Google, hãy thử lại" });
  }
});

router.post("/admin/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const done = page("<h1>Kiểm tra Gmail của bạn</h1><p>Nếu đây là Gmail admin, link đăng nhập đã được gửi. Link dùng 1 lần, hết hạn sau 15 phút.</p>");
  while (asks.length && asks[0] < Date.now() - 600000) asks.shift();
  if (asks.length >= 5) return res.status(429).send(page("<h1>Thử lại sau ít phút</h1>"));
  asks.push(Date.now());
  if (!ADMINS.includes(email)) return res.send(done); // không cho biết Gmail nào là admin
  for (const [t, v] of tokens) if (v.exp < Date.now()) tokens.delete(t);
  const t = crypto.randomBytes(24).toString("hex");
  tokens.set(t, { email, exp: Date.now() + 15 * 60000 });
  try {
    await mailAdminLogin(`${baseOf(req)}/api/admin/enter?t=${t}`, email);
    res.send(done);
  } catch (e) {
    tokens.delete(t);
    console.error(e);
    res.status(500).send(page("<h1>Chưa gửi được mail, hãy thử lại</h1>"));
  }
});

// GET chỉ hiện nút, bấm nút (POST) mới đăng nhập: trình quét mail không tự dùng mất link
const valid = (t) => (tokens.get(t)?.exp > Date.now() ? tokens.get(t) : null);
router.get("/admin/enter", (req, res) => {
  const t = String(req.query.t || "");
  if (!valid(t)) return res.status(410).send(page("<h1>Link đã được dùng hoặc đã hết hạn</h1>"));
  res.send(page(`<h1>Đăng nhập admin</h1><p>${valid(t).email}</p><form method="post"><input type="hidden" name="t" value="${t.replace(/[^a-f0-9]/g, "")}"><button>Đăng nhập</button></form>`));
});

router.post("/admin/enter", (req, res) => {
  const t = String(req.body?.t || "");
  const v = valid(t);
  if (!v) return res.status(410).send(page("<h1>Link đã được dùng hoặc đã hết hạn</h1>"));
  tokens.delete(t);
  setLogin(req, res, v.email);
  res.redirect("/#san-pham-khac");
});

router.post("/admin/logout", (req, res) => {
  res.set("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
  res.redirect("/");
});

/* ---------- API cho trang web ---------- */
router.get("/me", (req, res) => res.set("Cache-Control", "no-store").json({ ok: true, admin: isAdmin(req) }));
router.get("/sold", (req, res) => res.set("Cache-Control", "no-store").json({ ok: true, sold: [...sold] }));

// Admin chỉnh số cuốn còn lại, ví dụ 149 -> 130
router.post("/stock", requireAdmin, (req, res) => {
  const n = req.body?.left;
  if (!Number.isInteger(n) || n < 0 || n > orders.LIMIT) {
    return res.status(400).json({ ok: false, error: `Số cuốn còn lại phải từ 0 đến ${orders.LIMIT}` });
  }
  res.json({ ok: true, limit: orders.LIMIT, left: orders.setLeft(n) });
});

router.post("/sold/:id", requireAdmin, (req, res) => {
  const id = req.params.id;
  if (!/^mua-\d{2}$/.test(id) || typeof req.body?.sold !== "boolean") return res.status(400).json({ ok: false, error: "Yêu cầu không hợp lệ" });
  if (req.body.sold) sold.add(id); else sold.delete(id);
  saveSold();
  res.json({ ok: true, sold: [...sold] });
});

module.exports = router;
