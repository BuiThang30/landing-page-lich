// Gửi đơn sang Google Apps Script (apps-script/Code.gs) để ghi vào Google Trang tính
const { money, statusText } = require("./format");

let queue = Promise.resolve();
const RETRY_MS = Number(process.env.SHEET_RETRY_MS) || 30000; // lỗi thì thử lại sau 30 giây
const MAX_TRIES = 5;

if (!process.env.GOOGLE_SCRIPT_URL) {
  console.log("Chưa điền GOOGLE_SCRIPT_URL trong .env: đơn chưa được ghi vào Google Trang tính");
}

async function post(body) {
  const res = await fetch(process.env.GOOGLE_SCRIPT_URL, { method: "POST", body, signal: AbortSignal.timeout(30000) });
  const json = await res.json().catch(() => {
    throw new Error("Link Apps Script sai hoặc chưa triển khai đúng (cần quyền truy cập: Bất kỳ ai)");
  });
  if (!json.ok) throw new Error(json.error);
}

function syncDoc(o, attempt = 1) {
  if (!process.env.GOOGLE_SCRIPT_URL) return;
  // chụp dữ liệu ngay lúc này; gửi lần lượt để thứ tự cập nhật không bị đảo
  const body = JSON.stringify({
    secret: process.env.GOOGLE_SCRIPT_SECRET,
    row: [o.id, o.time, o.hoTen, o.sdt, o.email, o.diaChi, o.soLuong, money(o.total), statusText(o)],
  });
  queue = queue
    .then(() => post(body))
    .then(() => console.log(`Đã ghi đơn ${o.id} vào Google Trang tính`))
    .catch((e) => {
      console.error(`Lỗi ghi Google Trang tính (đơn ${o.id}, lần ${attempt}/${MAX_TRIES}): ${e.message}`);
      // thử lại sau, nếu đơn đã thay đổi trong lúc chờ thì lần gửi mới nhất sẽ ghi đè
      if (attempt < MAX_TRIES) setTimeout(() => syncDoc(o, attempt + 1), RETRY_MS).unref?.();
    });
}

// Mỗi lần khởi động: gửi lại tất cả đơn (ghi theo mã đơn nên không bị trùng dòng)
function syncAll(orders) {
  orders.forEach((o) => syncDoc(o));
}

module.exports = { syncDoc, syncAll };
