const API_URL = '/api/orders';

const PRICE = 250000;                 // đổi giá thì sửa cả trong services/orders.js và index.html
const BANK = 'TCB', ACCOUNT = '62222229999', OWNER = 'PHAM QUYNH ANH';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => n.toLocaleString('vi-VN') + ' VNĐ';

/* ---------- Hiện dần khi cuộn ---------- */
if ('IntersectionObserver' in window) {
  // Hiện khi cuộn tới
  const io = new IntersectionObserver(list => list.filter(e => e.isIntersecting).forEach((e, i) => {
    e.target.style.transitionDelay = i * 120 + 'ms';
    e.target.classList.add('show');
  }), { threshold: 0.08 });
  // Ẩn lại khi đã ra khỏi màn hình (vùng đệm 80px để không bị chớp) => cuộn lại sẽ chạy hiệu ứng lần nữa
  const reset = new IntersectionObserver(list => list.filter(e => !e.isIntersecting).forEach(e => {
    e.target.style.transitionDelay = '0ms';
    e.target.classList.remove('show');
  }), { rootMargin: '80px 0px 80px 0px' });
  $$('.reveal').forEach(el => { io.observe(el); reset.observe(el); });
} else $$('.reveal').forEach(el => el.classList.add('show'));

/* ---------- Báo ảnh còn thiếu ---------- */
$$('main img[src]').forEach(img => {
  const miss = () => {
    const d = document.createElement('div');
    d.className = 'missing';
    d.textContent = 'Thêm ảnh: ' + img.getAttribute('src');
    img.replaceWith(d);
  };
  img.complete && !img.naturalWidth ? miss() : img.addEventListener('error', miss);
});

/* ---------- Slide (tự động chuyển trang) ---------- */
const AUTO_MS = 4000; // thời gian mỗi trang, tính bằng mili giây
const HOLD_MS = 10000; // bấm chấm hoặc vuốt xong thì dừng bấy lâu rồi mới tự chạy lại
$$('.slider').forEach(slider => {
  const track = slider.querySelector('.track'), dots = slider.querySelector('.dots');
  const count = () => Math.max(1, Math.round(track.scrollWidth / track.clientWidth));
  const index = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = i => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
  const update = () => {
    [...dots.children].forEach((d, i) => d.setAttribute('aria-current', i === index()));
  };
  const build = () => {
    dots.innerHTML = '';
    for (let i = 0; i < count() && count() > 1; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Trang ' + (i + 1));
      b.onclick = () => go(i);
      dots.append(b);
    }
    update();
  };
  track.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', build);
  addEventListener('load', build);
  build();

  // Tự cuộn khi slide đang trên màn hình; dừng lúc người xem rê chuột hoặc chạm vào
  let timer = null, holdTimer = null, visible = false, hover = false, touching = false;
  const restart = () => {
    clearInterval(timer);
    if (visible && !hover && !touching && !holdTimer) {
      timer = setInterval(() => { if (!document.hidden && !document.querySelector('.lightbox[open]')) go((index() + 1) % count()); }, AUTO_MS);
    }
  };
  const hold = () => {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { holdTimer = null; restart(); }, HOLD_MS);
    restart();
  };
  track.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; restart(); } });
  track.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = false; restart(); } });
  slider.addEventListener('touchstart', () => { touching = true; restart(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach(t => slider.addEventListener(t, () => { touching = false; hold(); }));
  dots.addEventListener('click', hold);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; restart(); }, { threshold: 0.3 }).observe(slider);
  } else { visible = true; restart(); }
});

/* ---------- Bấm ảnh trên slide để xem lớn ---------- */
const box = document.createElement('dialog');
box.className = 'lightbox';
box.setAttribute('aria-label', 'Xem ảnh');
box.innerHTML = '<button type="button" aria-label="Đóng">×</button><img alt="">';
document.body.append(box);
const bigImg = box.querySelector('img');
let gallery = [], current = 0;

function showImage(i) {
  current = (i + gallery.length) % gallery.length;
  bigImg.src = gallery[current].src;
  bigImg.alt = gallery[current].alt;
}
function openImage(img) {
  gallery = [...img.closest('.slider').querySelectorAll('.track img')];
  showImage(gallery.indexOf(img));
  box.showModal();
}
$$('.slider .track img').forEach(img => {
  img.tabIndex = 0;
  img.addEventListener('click', () => openImage(img));
  img.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); openImage(img); } });
});
// Đóng bằng nút ×, bấm ra ngoài ảnh hoặc phím Esc
box.addEventListener('click', e => { if (e.target !== bigImg) box.close(); });
// Chuyển ảnh bằng phím mũi tên hoặc vuốt ngang
box.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') showImage(current - 1);
  if (e.key === 'ArrowRight') showImage(current + 1);
});
let startX = null;
box.addEventListener('touchstart', e => { startX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
box.addEventListener('touchend', e => {
  if (startX === null) return;
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 50) showImage(current + (dx < 0 ? 1 : -1));
});

/* ---------- Đặt hàng ---------- */
const form = $('#order');
const KEY = 'bonmua-don';
let order = null, timer = null;

const save = () => { try { order ? localStorage.setItem(KEY, JSON.stringify(order)) : localStorage.removeItem(KEY); } catch (e) {} };

async function api({ action, id, key, ...data }) {
  const post = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  let json;
  try {
    const res = action === 'create' ? await fetch(API_URL, post(data))
      : action === 'paid' ? await fetch(`${API_URL}/${encodeURIComponent(id)}/paid`, post({ key }))
      : await fetch(`${API_URL}/${encodeURIComponent(id)}?key=${encodeURIComponent(key)}`);
    json = await res.json();
  } catch (e) {
    throw new Error('không kết nối được máy chủ, hãy kiểm tra mạng');
  }
  if (!json.ok) throw new Error(json.error);
  return json;
}

function show() {
  const status = order ? order.status : 'NEW';
  const step = { NEW: 'form', CHO_CHUYEN_KHOAN: 'pay', CHUA_DU: 'pay', CHO_XAC_NHAN: 'wait', DA_XAC_NHAN: 'done' }[status];
  $$('.step').forEach(el => { el.hidden = el.dataset.step !== step; });
  $('#cancel').hidden = !(status === 'CHO_CHUYEN_KHOAN');
  clearTimeout(timer);
  if (!order) return;
  $('#code').textContent = order.id;
  $$('.code').forEach(el => { el.textContent = order.id; });
  $('#amount').textContent = money(order.due);
  $('#short').hidden = status !== 'CHUA_DU';
  $('#short').textContent = `Chúng tôi chưa nhận đủ tiền. Vui lòng chuyển thêm ${money(order.due)} rồi ấn xác nhận. Nếu bạn đã chuyển đủ, hãy trả lời email để chúng tôi kiểm tra.`;
  $('#paid').textContent = status === 'CHUA_DU' ? 'Tôi đã chuyển bổ sung' : 'Xác nhận đã thanh toán';
  if (step === 'pay') {
    const qr = $('#qr');
    // Mã QR có sẵn số tiền + nội dung; lỗi mạng thì dùng mã tĩnh image/qr.png
    qr.onerror = () => { qr.onerror = null; qr.src = 'image/qr.png'; };
    qr.src = `https://img.vietqr.io/image/${BANK}-${ACCOUNT}-qr_only.png?amount=${order.due}&addInfo=${order.id}&accountName=${encodeURIComponent(OWNER)}`;
  }
  if ((status === 'CHO_XAC_NHAN' || status === 'CHUA_DU')) timer = setTimeout(poll, 8000);
}

async function poll() {
  if (!order) return;
  if (document.hidden) { timer = setTimeout(poll, 8000); return; }
  const asked = order;
  try {
    const r = await api({ action: 'status', id: asked.id, key: asked.key });
    if (order !== asked) return;
    const changed = r.status !== order.status || r.due !== order.due;
    order = { ...order, ...r };
    save();
    if (changed) return show();
  } catch (e) { /* mất mạng tạm thời: thử lại */ }
  clearTimeout(timer);
  timer = setTimeout(poll, 8000);
}

async function run(button, job) {
  button.disabled = true;
  $('#error').textContent = '';
  try {
    order = await job();
    save();
    show();
    $('#thanh-toan').scrollIntoView();
  } catch (e) {
    $('#error').textContent = 'Chưa gửi được: ' + e.message + '. Vui lòng thử lại.';
  }
  button.disabled = false;
}

/* ---------- Thông báo lỗi nhập liệu bằng tiếng Việt ---------- */
const MESSAGES = {
  soLuong: ['Vui lòng nhập số lượng.', 'Số lượng phải là số nguyên từ 1 đến 100.'],
  hoTen: ['Vui lòng nhập họ và tên.'],
  sdt: ['Vui lòng nhập số điện thoại.', 'Số điện thoại chưa đúng. Ví dụ: 0912345678'],
  email: ['Vui lòng nhập Gmail.', 'Gmail chưa đúng. Ví dụ: ten@gmail.com'],
  diaChi: ['Vui lòng nhập địa chỉ giao hàng.']
};
const fields = [...form.querySelectorAll('input')];
function check(input) {
  input.setCustomValidity(''); // xóa thông báo cũ rồi kiểm tra lại
  const v = input.validity;
  if (v.valid) return;
  const [empty, wrong] = MESSAGES[input.name];
  input.setCustomValidity(v.valueMissing && !v.badInput ? empty : wrong || empty);
}
fields.forEach(input => {
  input.addEventListener('input', () => check(input));
  input.addEventListener('invalid', () => check(input));
  check(input);
});

const updateTotal = () => {
  const n = Number(form.soLuong.value);
  $('#total').textContent = n > 0 ? 'Tổng cộng: ' + money(n * PRICE) : '';
};
form.soLuong.addEventListener('input', updateTotal);

form.addEventListener('submit', e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.soLuong = Number(data.soLuong);
  run(form.querySelector('button'), () => api({ action: 'create', ...data }));
});
$('#paid').onclick = e => run(e.currentTarget, async () => ({ ...order, ...await api({ action: 'paid', id: order.id, key: order.key }) }));
$('#again').onclick = $('#cancel').onclick = () => { order = null; save(); form.reset(); fields.forEach(check); updateTotal(); show(); };
// Khôi phục đơn đang dở (hoặc mở từ link trong email: ?don=...&key=...)
const q = new URLSearchParams(location.search);
if (q.get('don') && q.get('key')) {
  order = { id: q.get('don'), key: q.get('key'), status: 'CHO_XAC_NHAN', total: 0, due: 0 };
  show();
  poll();
  // Cuộn thẳng tới phần thanh toán. Ảnh tải xong làm trang dài ra nên cuộn lại vài lần,
  // dừng ngay khi người xem tự cuộn.
  let moved = false;
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => addEventListener(t, () => { moved = true; }, { once: true, passive: true }));
  const goPay = () => { if (!moved) $('#thanh-toan').scrollIntoView({ behavior: 'instant' }); };
  goPay();
  addEventListener('load', goPay);
  setTimeout(goPay, 1000);
  setTimeout(goPay, 2500);
} else {
  try { order = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  show();
  if (order) poll();
}
