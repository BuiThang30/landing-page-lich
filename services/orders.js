// Lưu đơn hàng vào data/orders.json
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { syncDoc, syncAll } = require("./googleDoc");

const FILE = process.env.ORDERS_FILE || path.join(__dirname, "..", "data", "orders.json");
const PRICE = 250000;

fs.mkdirSync(path.dirname(FILE), { recursive: true });
const orders = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {};

syncAll(Object.values(orders)); // khởi động: đưa các đơn chưa lên Trang tính lên

function save(order) {
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(orders, null, 2));
  fs.renameSync(FILE + ".tmp", FILE);
  syncDoc(order);
}

const find = (id) => (Object.hasOwn(orders, id) ? orders[id] : null);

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

module.exports = { create, find, update };
