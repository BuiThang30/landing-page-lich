// Nén ảnh trong public/image cho web tải nhanh. Chạy:  node scripts/optimize-images.js
// - Giữ nguyên tên file và định dạng nên không phải sửa HTML
// - Ảnh gốc được sao lưu vào thư mục image-goc/ (cạnh public/) trước khi nén
// - Chạy lại nhiều lần vẫn an toàn: ảnh gốc luôn lấy từ bản sao lưu
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "public", "image");
const BACKUP = path.join(ROOT, "image-goc");
const MAX_WIDTH = { "anh-bia.jpg": 1800 }; // ảnh khác tối đa 1400px
const DEFAULT_WIDTH = 1400;

function* walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) yield* walk(p);
    else if (/\.(jpe?g|png)$/i.test(f.name)) yield p;
  }
}

(async () => {
  let before = 0, after = 0;
  for (const file of walk(SRC)) {
    const rel = path.relative(SRC, file);
    const backup = path.join(BACKUP, rel);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);

    const width = MAX_WIDTH[path.basename(rel)] || DEFAULT_WIDTH;
    const img = sharp(backup, { failOn: "none" }).rotate().resize({ width, withoutEnlargement: true });
    const out = /\.png$/i.test(rel)
      ? await img.png({ compressionLevel: 9, palette: true }).toBuffer()
      : await img.jpeg({ quality: 80, mozjpeg: true }).toBuffer();

    const size = fs.statSync(backup).size;
    // chỉ ghi nếu thật sự nhẹ hơn
    fs.writeFileSync(file, out.length < size ? out : fs.readFileSync(backup));
    before += size;
    after += Math.min(out.length, size);
    console.log(`${rel}: ${(size / 1024).toFixed(0)}KB -> ${(Math.min(out.length, size) / 1024).toFixed(0)}KB`);
  }
  console.log(`Tổng: ${(before / 1048576).toFixed(1)}MB -> ${(after / 1048576).toFixed(1)}MB`);
})();
