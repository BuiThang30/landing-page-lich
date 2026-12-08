// Gửi mail bằng Gmail và nội dung các mail
const nodemailer = require("nodemailer");
const { money, esc } = require("./format");

const SHOP = "Bốn Mùa Việt Nam";
const { GMAIL_USER, GMAIL_APP_PASSWORD, ADMIN_EMAIL } = process.env;
// Link trong mail trỏ về địa chỉ web mà khách đang dùng (localhost, ngrok...), được lưu lúc đặt đơn.
// Nếu .env có BASE_URL thì dùng BASE_URL.
const baseOf = (o) =>
  (process.env.BASE_URL || o.baseUrl || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, "");

const transporter = GMAIL_USER && GMAIL_APP_PASSWORD
  ? nodemailer.createTransport({ service: "gmail", auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } })
  : null;
if (transporter && !ADMIN_EMAIL) throw new Error("Chưa điền ADMIN_EMAIL trong .env");
if (!transporter) console.log("Chưa cấu hình Gmail: mail chỉ in ra terminal (chế độ thử)");

async function send(to, subject, html) {
  if (!transporter) {
    console.log(`\n[MAIL THỬ] tới ${to || "(người bán)"}: ${subject}`);
    for (const m of html.matchAll(/href="([^"]+)"/g)) console.log("  " + m[1].replace(/&#38;/g, "&"));
    return;
  }
  await transporter.sendMail({ from: `"${SHOP}" <${GMAIL_USER}>`, to, replyTo: ADMIN_EMAIL, subject, html });
}

const details = (o) =>
  `<p>Họ tên: ${esc(o.hoTen)}<br>SĐT: ${esc(o.sdt)}<br>Email: ${esc(o.email)}<br>` +
  `Địa chỉ: ${esc(o.diaChi)}<br>Số lượng: ${o.soLuong}<br>Tổng tiền: <b>${money(o.total)}</b>` +
  (o.due > 0 && o.due < o.total ? `<br>Còn thiếu: <b>${money(o.due)}</b>` : "") + "</p>";

const button = (url, text, color) =>
  `<a href="${esc(url)}" style="display:inline-block;margin:4px;padding:12px 20px;border-radius:8px;` +
  `background:${color};color:#fff;text-decoration:none">${text}</a>`;

const orderLink = (o) => "<p>" + button(`${baseOf(o)}/?don=${o.id}&key=${o.key}`, "Xem đơn hàng", "#2c2c2c") + "</p>";

// 1. Gửi cho người bán khi khách bấm "Xác nhận đã thanh toán"
function mailAdmin(o) {
  const url = `${baseOf(o)}/api/orders/${o.id}/admin?t=${o.adminKey}`;
  return send(ADMIN_EMAIL, `[${o.id}] Khách báo đã chuyển ${money(o.due)}`,
    `<h2>Đơn ${o.id}</h2>${details(o)}<p><b>Hãy kiểm tra tài khoản ngân hàng trước khi bấm.</b><br>Chỉ xử lý được 1 lần cho mỗi mail.</p><p>` +
    button(url + "&a=ok", "Đủ tiền – Xác nhận đơn hàng", "#2e7d32") + " " +
    button(url + "&a=thieu", "Chưa đủ tiền", "#a40000") + "</p>");
}

// 2. Gửi cho khách khi đã xác nhận đủ tiền
function mailSuccess(o) {
  return send(o.email, `${SHOP} – Thanh toán thành công đơn ${o.id}`,
    `<h2>Thanh toán thành công</h2><p>Cảm ơn bạn đã đồng hành cùng ${SHOP}.</p>` +
    details({ ...o, due: 0 }) + orderLink(o));
}

// 3. Gửi cho khách khi chưa đủ tiền
function mailShort(o, due) {
  return send(o.email, `${SHOP} – Đơn ${o.id} chưa nhận đủ tiền`,
    `<p>Chúng tôi chưa nhận đủ tiền cho đơn <b>${o.id}</b>. Còn thiếu: <b>${money(due)}</b>.</p>` +
    `<p>Techcombank – PHAM QUYNH ANH – 6222 2229 999<br>Nội dung: ${o.id}</p>` +
    `<p>Nếu bạn đã chuyển đủ, hãy trả lời email này.</p>` + orderLink(o));
}

// 4. Link đăng nhập admin (để đánh dấu tranh đã bán)
function mailAdminLogin(url, to) {
  return send(to || ADMIN_EMAIL, `${SHOP} – Link đăng nhập admin`,
    "<p>Bấm nút để đăng nhập admin trên trình duyệt này. Link dùng 1 lần, hết hạn sau 15 phút.</p><p>" +
    button(url, "Đăng nhập admin", "#2c2c2c") + "</p><p>Nếu không phải bạn yêu cầu, hãy bỏ qua mail này.</p>");
}

module.exports = { mailAdminLogin, mailAdmin, mailSuccess, mailShort, details, SHOP };
