// Đẩy toàn bộ đơn đã có trong data/orders.json sang Google Trang tính.
// Chạy:  node scripts/sync.js
require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const { money, statusText } = require("../services/format");

const { GOOGLE_SCRIPT_URL, GOOGLE_SCRIPT_SECRET } = process.env;
const file = path.join(__dirname, "..", "data", "orders.json");
if (!GOOGLE_SCRIPT_URL) { console.error("Chưa điền GOOGLE_SCRIPT_URL trong .env"); process.exit(1); }
if (!fs.existsSync(file)) { console.error("Chưa có đơn nào (data/orders.json)"); process.exit(1); }

(async () => {
  const orders = Object.values(JSON.parse(fs.readFileSync(file, "utf8")));
  for (const o of orders) {
    const row = [o.id, o.time, o.hoTen, o.sdt, o.email, o.diaChi, o.soLuong, money(o.total), statusText(o)];
    const res = await fetch(GOOGLE_SCRIPT_URL, { method: "POST", body: JSON.stringify({ secret: GOOGLE_SCRIPT_SECRET, row }) });
    const json = await res.json().catch(() => ({ error: "Link Apps Script sai hoặc chưa triển khai đúng" }));
    console.log(json.ok ? "Đã ghi" : "LỖI: " + json.error, o.id);
    if (!json.ok) process.exit(1);
  }
  console.log(`Xong ${orders.length} đơn.`);
})();
