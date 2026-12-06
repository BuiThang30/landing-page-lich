require("dotenv").config();
const express = require("express");
const compression = require("compression");
const path = require("path");

const emailRouter = require("./routers/email");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(compression()); // nén HTML, CSS, JS trước khi gửi
// Ảnh lưu cache 7 ngày; HTML, CSS, JS luôn kiểm tra bản mới để sửa code là thấy ngay
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders(res, file) {
    if (/\.(jpe?g|png|webp|svg)$/i.test(file)) res.setHeader("Cache-Control", "public, max-age=604800");
    else res.setHeader("Cache-Control", "no-cache");
  },
}));

app.use("/api", emailRouter);

// Route trang chủ
app.get("/", (req, res) => {
  res.redirect("/home");
});

// Route load các file HTML trong thư mục public
app.get("/:page", (req, res, next) => {
  const page = req.params.page;

  if (page === "api") {
    return next();
  }

  // chỉ nhận tên trang đơn giản, không cho đọc file ngoài thư mục public
  if (!/^[\w-]+$/.test(page)) {
    return next();
  }

  const filePath = path.join(__dirname, "public", `${page}.html`);

  res.sendFile(filePath, (err) => {
    if (err) {
      res.status(404).send("Trang không tồn tại!");
    }
  });
});

// Khởi chạy server
app.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
});