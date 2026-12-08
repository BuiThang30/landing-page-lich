const API_URL = '/api/orders';

const PRICE = 250000;                 // đổi giá thì sửa cả trong services/orders.js và index.html
// Liên hệ mua tranh (hiện trong popup). Điền số điện thoại vào CONTACT_PHONE khi có.
const CONTACT_EMAIL = 'anhpq2906@gmail.com', CONTACT_PHONE = '0944488666';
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

/* ---------- Số lượng còn lại (hiện trên thanh menu) ---------- */
const stockEl = document.createElement('span');
stockEl.className = 'stock';
stockEl.hidden = true;
$('#order').soLuong.max = 150; // tối đa 150, sau đó thu nhỏ theo số còn lại
$('.header nav').prepend(stockEl);

async function loadStock() {
  try {
    const r = await (await fetch('/api/stock', { cache: 'no-store' })).json();
    if (!r.ok) return;
    const out = r.left <= 0;
    stockEl.hidden = false;
    stockEl.classList.toggle('out', out);
    stockEl.innerHTML = out ? 'Đã bán hết' : `Còn <b>${r.left}</b>/${r.limit} cuốn`;
    const f = $('#order');
    f.soLuong.max = Math.max(1, Math.min(r.limit, r.left));
    f.querySelector('button[type="submit"]').disabled = out;
    f.querySelector('button[type="submit"]').textContent = out ? 'Đã bán hết' : 'Thanh Toán';
    check(f.soLuong);
  } catch (e) { /* mất mạng: giữ số cũ */ }
}
setInterval(() => { if (!document.hidden) loadStock(); }, 30000);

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
      : action === 'cancel' ? await fetch(`${API_URL}/${encodeURIComponent(id)}/cancel`, post({ key }))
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
  soLuong: ['Vui lòng nhập số lượng.', 'Số lượng phải là số nguyên từ 1 đến 150.'],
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
  let [empty, wrong] = MESSAGES[input.name];
  if (input.name === 'soLuong') wrong = `Số lượng phải là số nguyên từ 1 đến ${input.max}.`;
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
  run(form.querySelector('button'), async () => {
    try { return await api({ action: 'create', ...data }); } finally { loadStock(); }
  });
});
$('#paid').onclick = e => run(e.currentTarget, async () => ({ ...order, ...await api({ action: 'paid', id: order.id, key: order.key }) }));
$('#cancel').addEventListener('click', () => {
  // hủy đơn chưa chuyển khoản trên server để trả số cuốn về kho
  if (order && order.status === 'CHO_CHUYEN_KHOAN') api({ action: 'cancel', id: order.id, key: order.key }).catch(() => {}).finally(loadStock);
});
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
loadStock();

/* ---------- Menu ba gạch (màn hình ≤ 768px) ---------- */
const nav = $('.header nav'), toggle = $('.nav-toggle');
function setMenu(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', open ? 'Đóng menu' : 'Mở menu');
}
toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', e => { if (e.target.closest('.menu a')) setMenu(false); });
document.addEventListener('click', e => { if (!e.target.closest('.header')) setMenu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
addEventListener('resize', () => { if (innerWidth > 768) setMenu(false); });

/* ---------- Sản phẩm khác: popup liên hệ + tranh đã bán ---------- */
const buy = document.createElement('dialog');
buy.className = 'buy';
buy.setAttribute('aria-label', 'Liên hệ mua tranh');
buy.innerHTML = '<button type="button" class="x" aria-label="Đóng">×</button><img alt="">' +
  '<h3>Liên hệ mua tranh</h3><p>Nếu bạn muốn mua tranh này, vui lòng liên hệ:</p>' +
  '<p>Gmail: <a class="mail"></a></p><p>Số điện thoại: <span class="tel"></span></p>';
document.body.append(buy);
const mail = buy.querySelector('.mail'), tel = buy.querySelector('.tel');
mail.textContent = CONTACT_EMAIL;
if (CONTACT_PHONE) tel.innerHTML = `<a href="tel:${CONTACT_PHONE.replace(/\s/g, '')}">${CONTACT_PHONE}</a>`;
buy.addEventListener('click', e => { if (e.target === buy || e.target.closest('.x')) buy.close(); });

$$('.product').forEach((card, i) => {
  card.querySelector('.art').addEventListener('click', () => {
    const img = card.querySelector('img');
    buy.querySelector('img').src = img.src;
    buy.querySelector('img').alt = img.alt;
    mail.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Hỏi mua tranh số ' + (i + 1))}`;
    buy.showModal();
  });
});

/* Admin bấm vào số cuốn còn lại trên menu để chỉnh tay */
const stockBox = document.createElement('dialog');
stockBox.className = 'buy stockbox';
stockBox.setAttribute('aria-label', 'Chỉnh số cuốn còn lại');
stockBox.innerHTML = '<button type="button" class="x" aria-label="Đóng">×</button><h3>Chỉnh số cuốn còn lại</h3>' +
  '<form><p><input type="number" name="left" min="0" step="1" required> / <span class="lim"></span> cuốn</p>' +
  '<p class="err" role="alert"></p><button class="btn" type="submit">Lưu</button></form>';
document.body.append(stockBox);
const stockForm = stockBox.querySelector('form');
stockBox.addEventListener('click', e => { if (e.target === stockBox || e.target.closest('.x')) stockBox.close(); });
stockEl.addEventListener('click', async () => {
  if (!isAdmin) return;
  await loadStock();
  const m = /(\d+)\/(\d+)/.exec(stockEl.textContent) || [0, 0, 150];
  stockForm.left.max = m[2];
  stockForm.left.value = stockEl.classList.contains('out') ? 0 : m[1];
  stockBox.querySelector('.lim').textContent = m[2];
  stockBox.querySelector('.err').textContent = '';
  stockBox.showModal();
  stockForm.left.select();
});
stockForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = stockForm.querySelector('button'), err = stockBox.querySelector('.err');
  btn.disabled = true;
  try {
    const res = await fetch('/api/stock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ left: Number(stockForm.left.value) }) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error);
    await loadStock();
    stockBox.close();
  } catch (x) { err.textContent = x.message; }
  btn.disabled = false;
});

let soldList = [], isAdmin = false;
function paintSold() {
  document.body.classList.toggle('is-admin', isAdmin);
  stockEl.classList.toggle('admin', isAdmin);
  stockEl.title = isAdmin ? 'Bấm để chỉnh số cuốn còn lại' : '';
  $$('.product').forEach(card => {
    const done = soldList.includes(card.dataset.id);
    card.classList.toggle('sold', done);
    const b = card.querySelector('.sold-btn');
    b.hidden = !isAdmin;
    b.textContent = done ? 'Hoàn lại (chưa bán)' : 'Đã bán';
  });
}
async function loadSold() {
  try {
    const [s, me] = await Promise.all([fetch('/api/sold', { cache: 'no-store' }), fetch('/api/me', { cache: 'no-store' })]);
    soldList = (await s.json()).sold || [];
    isAdmin = !!(await me.json()).admin;
    paintSold();
  } catch (e) { /* mất mạng: giữ nguyên */ }
}
$$('.sold-btn').forEach(b => b.addEventListener('click', async () => {
  const card = b.closest('.product');
  b.disabled = true;
  try {
    const res = await fetch('/api/sold/' + card.dataset.id, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sold: !card.classList.contains('sold') })
    });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    soldList = json.sold;
    paintSold();
  } catch (e) { alert('Chưa lưu được: ' + e.message); }
  b.disabled = false;
}));
loadSold();
setInterval(() => { if (!document.hidden) loadSold(); }, 60000);