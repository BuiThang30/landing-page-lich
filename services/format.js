const STATUS = {
  CHO_CHUYEN_KHOAN: "Chờ chuyển khoản",
  CHO_XAC_NHAN: "Khách báo đã chuyển",
  CHUA_DU: "Chưa đủ tiền",
  DA_XAC_NHAN: "Đã xác nhận",
  DA_HUY: "Khách đã hủy",
};
const money = (n) => n.toLocaleString("vi-VN") + " VNĐ";
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const statusText = (o) => STATUS[o.status] + (o.status === "CHUA_DU" ? ` (thiếu ${money(o.due)})` : "");

module.exports = { money, esc, statusText };
