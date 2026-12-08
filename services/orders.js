// Lưu đơn hàng vào data/orders.json
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { syncDoc, syncAll } = require("./googleDoc");

const FILE = process.env.ORDERS_FILE || path.join(__dirname, "..", "data", "orders.json");
const PRICE = 250000;
const LIMIT = 150; // tổng số cuốn bán ra
const HOLD_MS = 30 * 60 * 1000; // đơn chưa chuyển khoản chỉ giữ hàng 30 phút

fs.mkdirSync(path.dirname(FILE), { recursive: true });
const orders = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};

syncAll(Object.values(orders)); // khởi động: đưa các đơn chưa lên Trang tính lên

function save(order) {
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(orders, null, 2));
  fs.renameSync(FILE + ".tmp", FILE);
  syncDoc(order);
}

const find = (id) => (Object.hasOwn(orders, id) ? orders[id] : null);

// Đơn đang giữ hàng: đã báo chuyển khoản / chưa đủ tiền / đã xác nhận,
// hoặc mới tạo và chưa quá 30 phút. Khách bấm "Đặt lại từ đầu" (đơn hủy) hoặc bỏ dở quá 30 phút thì hàng được trả lại
const holding = (o) =>
  o.status === "CHO_CHUYEN_KHOAN" ? Date.now() - (o.at || 0) < HOLD_MS : o.status !== "DA_HUY";
const sold = () => Object.values(orders).reduce((n, o) => n + (holding(o) ? o.soLuong : 0), 0);
// Admin chỉnh tay số cuốn còn lại: lưu độ lệch trong data/stock.json
const STOCK_FILE = process.env.STOCK_FILE || path.join(path.dirname(FILE), "stock.json");
let offset = 0;
try { offset = Number(JSON.parse(fs.readFileSync(STOCK_FILE, "utf8")).offset) || 0; } catch {}
const left = () => Math.min(LIMIT, Math.max(0, LIMIT - sold() - offset));
function setLeft(n) {
  offset = LIMIT - sold() - n; // đơn hủy / hết hạn sau đó vẫn trả cuốn về kho như bình thường
  fs.writeFileSync(STOCK_FILE, JSON.stringify({ offset }));
  return left();
}

function create(data) {
  let id;
  do id = "BM" + crypto.randomBytes(3).toString("hex").toUpperCase();
  while (find(id));
  const total = data.soLuong * PRICE; // giá luôn tính ở server
  orders[id] = {
    ...data,
    id,
    key: crypto.randomUUID(), // khóa của khách
    adminKey: crypto.randomUUID(), // khóa của người bán (chỉ nằm trong mail của bạn)
    total,
    at: Date.now(),
    due: total,
    status: "CHO_CHUYEN_KHOAN",
    time: new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
  };
  save(orders[id]);
  return orders[id];
}

function update(order, changes) {
  Object.assign(order, changes);
  save(order);
}

module.exports = { create, find, update, left, setLeft, holding, LIMIT };
