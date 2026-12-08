import './styles.css';
import { auth, db } from './firebase.js';
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updateProfile,
} from 'firebase/auth';
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, query, where, orderBy,
  serverTimestamp, Timestamp, arrayUnion,
} from 'firebase/firestore';
import { vnd, esc, fmtTime, STATUS, NEXT_STATUS, newOrderCode } from './format.js';
import { getCart, addToCart, setQty, clearCart, totals, FREE_SHIP_FROM } from './cart.js';
import { validateCheckout } from './validate.js';

const $app = document.getElementById('app');
const state = { user: null, profile: null, categories: [], products: null, authReady: false };
const isAdmin = () => state.profile?.role === 'admin';

/* ---------- tiện ích giao diện ---------- */
function toast(msg, type = 'ok') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `show ${type}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = ''), 3200);
}
const go = (h) => { location.hash = h; };
const friendlyError = (e) => {
  const code = e?.code || '';
  if (code.includes('permission-denied')) return 'Bạn không có quyền thực hiện thao tác này.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Email hoặc mật khẩu không đúng.';
  if (code.includes('email-already-in-use')) return 'Email này đã được đăng ký.';
  if (code.includes('weak-password')) return 'Mật khẩu cần ít nhất 6 ký tự.';
  if (code.includes('unavailable')) return 'Mất kết nối máy chủ, vui lòng thử lại.';
  return 'Có lỗi xảy ra, vui lòng thử lại.';
};

function renderNav() {
  const { count } = totals();
  const nav = document.getElementById('nav');
  nav.innerHTML = `
    <a href="#/" class="nav-products">Sản phẩm</a>
    ${state.user ? '<a href="#/orders">Đơn của tôi</a>' : ''}
    ${isAdmin() ? '<a href="#/admin" class="admin-link">Quản trị</a>' : ''}
    <a href="#/cart" class="cart-link" aria-label="Giỏ hàng">Giỏ <span class="badge" data-testid="cart-count">${count}</span></a>
    ${state.user
      ? `<button class="link" id="logout" title="${esc(state.user.email)}">Đăng xuất</button>`
      : '<a href="#/login" class="btn btn-sm">Đăng nhập</a>'}`;
  document.getElementById('logout')?.addEventListener('click', async () => {
    await signOut(auth);
    toast('Đã đăng xuất.');
    go('#/');
  });
  renderCartBar();
}

/* Thanh giỏ hàng cố định trên điện thoại (cải tiến v1.1 sau dùng thử tuần 5) */
function renderCartBar() {
  const bar = document.getElementById('cartbar');
  const t = totals();
  const hide = t.count === 0 || ['#/cart', '#/login'].includes(location.hash) || location.hash.startsWith('#/admin');
  if (hide) { bar.innerHTML = ''; bar.className = ''; return; }
  const remain = FREE_SHIP_FROM - t.subtotal;
  bar.className = 'cartbar';
  bar.innerHTML = `
    <div><strong>${t.count} món · ${vnd(t.subtotal)}</strong>
      <small>${remain > 0 ? `Mua thêm ${vnd(remain)} để được miễn phí giao hàng` : 'Đơn của bạn được miễn phí giao hàng'}</small></div>
    <a href="#/cart" class="btn">Xem giỏ & đặt hàng</a>`;
}

/* ---------- dữ liệu ---------- */
async function loadCatalog(force = false) {
  if (state.products && !force) return;
  const [cs, ps] = await Promise.all([
    getDocs(query(collection(db, 'categories'), orderBy('order'))),
    getDocs(query(collection(db, 'products'), where('active', '==', true))),
  ]);
  state.categories = cs.docs.map((d) => ({ id: d.id, ...d.data() }));
  state.products = ps.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.featured - a.featured) || a.name.localeCompare(b.name, 'vi'));
}
const catName = (id) => state.categories.find((c) => c.id === id)?.name || id;

/* ---------- trang chủ: danh mục, tìm kiếm, lọc ---------- */
async function viewHome(params) {
  await loadCatalog();
  const q = params.get('q') || '';
  const cat = params.get('cat') || '';
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
  const list = state.products.filter((p) => (!cat || p.categoryId === cat) && (!q || norm(p.name + ' ' + p.description).includes(norm(q))));
  $app.innerHTML = `
    <section class="hero">
      <h1>Cà phê rang mộc & đặc sản Tây Nguyên</h1>
      <p>Đặt online, nhận tại nhà trong 1–2 ngày ở TP.HCM. Giao hàng 25.000 đ, <strong>miễn phí từ ${vnd(FREE_SHIP_FROM)}</strong>. Thanh toán khi nhận hàng (COD).</p>
    </section>
    <form class="search" id="searchForm" role="search">
      <input type="search" name="q" placeholder="Tìm sản phẩm, ví dụ: arabica, mắc ca…" value="${esc(q)}" aria-label="Tìm sản phẩm" />
      <button class="btn">Tìm</button>
    </form>
    <div class="chips" role="tablist">
      <a href="#/${q ? `?q=${encodeURIComponent(q)}` : ''}" class="chip ${!cat ? 'on' : ''}">Tất cả</a>
      ${state.categories.map((c) => `<a href="#/?cat=${c.id}${q ? `&q=${encodeURIComponent(q)}` : ''}" class="chip ${cat === c.id ? 'on' : ''}">${esc(c.name)}</a>`).join('')}
    </div>
    <p class="muted" data-testid="result-count">${list.length} sản phẩm${q ? ` cho “${esc(q)}”` : ''}</p>
    <div class="grid">
      ${list.map((p) => `
        <article class="card" data-testid="product-card">
          <a href="#/p/${p.id}"><img src="${p.image}" alt="${esc(p.name)}" loading="lazy" /></a>
          <div class="card-body">
            <span class="tag">${esc(catName(p.categoryId))}</span>
            <h3><a href="#/p/${p.id}">${esc(p.name)}</a></h3>
            <p class="muted small">${esc(p.unit)}</p>
            <div class="row"><strong class="price">${vnd(p.price)}</strong>
              <button class="btn btn-sm" data-add="${p.id}">Thêm</button></div>
          </div>
        </article>`).join('') || '<p class="empty">Không tìm thấy sản phẩm phù hợp. Thử từ khóa khác.</p>'}
    </div>`;
  document.getElementById('searchForm').onsubmit = (e) => {
    e.preventDefault();
    const v = new FormData(e.target).get('q').trim();
    go(`#/?${new URLSearchParams({ ...(v && { q: v }), ...(cat && { cat }) })}`);
  };
  $app.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => {
    addToCart(state.products.find((p) => p.id === b.dataset.add));
    toast('Đã thêm vào giỏ.');
  }));
}

/* ---------- chi tiết sản phẩm ---------- */
async function viewProduct(id) {
  await loadCatalog();
  let p = state.products.find((x) => x.id === id);
  if (!p) {
    try { const s = await getDoc(doc(db, 'products', id)); if (s.exists()) p = { id: s.id, ...s.data() }; } catch { /* sản phẩm ẩn */ }
  }
  if (!p || (!p.active && !isAdmin())) { $app.innerHTML = '<p class="empty">Sản phẩm không tồn tại hoặc đã ngừng bán. <a href="#/">Quay lại</a></p>'; return; }
  $app.innerHTML = `
    <a href="#/" class="back">← Tất cả sản phẩm</a>
    <div class="detail">
      <img src="${p.image}" alt="${esc(p.name)}" />
      <div>
        <span class="tag">${esc(catName(p.categoryId))}</span>
        <h1>${esc(p.name)}</h1>
        <p class="muted">${esc(p.unit)}</p>
        <p class="price big">${vnd(p.price)}</p>
        <p>${esc(p.description)}</p>
        <div class="qty"><button class="btn-ghost" id="minus" aria-label="Giảm">−</button>
          <input id="qty" type="number" min="1" max="20" value="1" aria-label="Số lượng" />
          <button class="btn-ghost" id="plus" aria-label="Tăng">+</button></div>
        <button class="btn btn-lg" id="add">Thêm vào giỏ</button>
      </div>
    </div>`;
  const qty = document.getElementById('qty');
  document.getElementById('minus').onclick = () => (qty.value = Math.max(1, +qty.value - 1));
  document.getElementById('plus').onclick = () => (qty.value = Math.min(20, +qty.value + 1));
  document.getElementById('add').onclick = () => {
    addToCart(p, Math.max(1, Math.min(20, parseInt(qty.value, 10) || 1)));
    toast(`Đã thêm ${qty.value} × ${p.name} vào giỏ.`);
  };
}

/* ---------- giỏ hàng & đặt hàng ---------- */
function viewCart() {
  const c = getCart();
  const t = totals(c);
  if (!c.length) { $app.innerHTML = '<h1>Giỏ hàng</h1><p class="empty">Giỏ hàng đang trống. <a href="#/">Chọn sản phẩm</a></p>'; return; }
  $app.innerHTML = `
    <h1>Giỏ hàng</h1>
    <div class="cart-layout">
      <div>
        ${c.map((i) => `
          <div class="line" data-testid="cart-line">
            <img src="${i.image}" alt="" />
            <div class="grow"><strong>${esc(i.name)}</strong><br><span class="muted small">${esc(i.unit)} · ${vnd(i.price)}</span></div>
            <div class="qty sm"><button class="btn-ghost" data-dec="${i.productId}" aria-label="Giảm">−</button><span>${i.qty}</span>
              <button class="btn-ghost" data-inc="${i.productId}" aria-label="Tăng">+</button></div>
            <strong class="line-total">${vnd(i.price * i.qty)}</strong>
          </div>`).join('')}
        <div class="sum">
          <div><span>Tạm tính</span><span data-testid="subtotal">${vnd(t.subtotal)}</span></div>
          <div><span>Phí giao hàng</span><span data-testid="ship">${t.shippingFee ? vnd(t.shippingFee) : 'Miễn phí'}</span></div>
          <div class="total"><span>Tổng thanh toán</span><span data-testid="total">${vnd(t.total)}</span></div>
          ${t.subtotal < FREE_SHIP_FROM ? `<p class="muted small">Mua thêm ${vnd(FREE_SHIP_FROM - t.subtotal)} để được miễn phí giao hàng.</p>` : ''}
        </div>
      </div>
      <form id="checkout" class="panel" novalidate>
        <h2>Thông tin nhận hàng</h2>
        ${!state.user ? '<p class="notice">Vui lòng <a href="#/login?next=cart">đăng nhập</a> để đặt hàng và theo dõi đơn.</p>' : ''}
        <label>Họ tên người nhận<input name="customerName" value="${esc(state.profile?.displayName?.replace(/\s*\(.*\)$/, '') || '')}" /></label>
        <small class="err" data-err="customerName"></small>
        <label>Số điện thoại<input name="phone" inputmode="tel" placeholder="VD: 0901234567" value="${esc(state.profile?.phone || '')}" /></label>
        <small class="err" data-err="phone"></small>
        <label>Địa chỉ giao hàng<textarea name="address" rows="2" placeholder="Số nhà, đường, phường, quận"></textarea></label>
        <small class="err" data-err="address"></small>
        <label>Ghi chú (không bắt buộc)<input name="note" maxlength="200" /></label>
        <fieldset><legend>Thanh toán</legend>
          <label class="radio"><input type="radio" checked disabled /><span>Thanh toán khi nhận hàng (COD) – <em>mô phỏng, không thu tiền thật</em></span></label>
        </fieldset>
        <button class="btn btn-lg" ${state.user ? '' : 'disabled'} id="placeOrder">Đặt hàng · ${vnd(t.total)}</button>
        <p class="err" id="formErr"></p>
      </form>
    </div>`;
  $app.querySelectorAll('[data-inc]').forEach((b) => (b.onclick = () => { const i = getCart().find((x) => x.productId === b.dataset.inc); setQty(i.productId, i.qty + 1); viewCart(); }));
  $app.querySelectorAll('[data-dec]').forEach((b) => (b.onclick = () => { const i = getCart().find((x) => x.productId === b.dataset.dec); setQty(i.productId, i.qty - 1); viewCart(); }));
  document.getElementById('checkout').onsubmit = placeOrder;
}

async function placeOrder(e) {
  e.preventDefault();
  const form = e.target;
  const f = Object.fromEntries(new FormData(form));
  const errs = validateCheckout(f);
  form.querySelectorAll('[data-err]').forEach((el) => (el.textContent = errs[el.dataset.err] || ''));
  form.querySelectorAll('input,textarea').forEach((el) => el.classList.toggle('invalid', !!errs[el.name]));
  if (Object.keys(errs).length) { document.getElementById('formErr').textContent = 'Vui lòng kiểm tra các ô được đánh dấu.'; return; }
  const btn = document.getElementById('placeOrder');
  btn.disabled = true; btn.textContent = 'Đang gửi đơn…';
  const c = getCart();
  const t = totals(c);
  const code = newOrderCode();
  try {
    await setDoc(doc(db, 'orders', code), {
      code, userId: state.user.uid,
      customerName: f.customerName.trim(), phone: f.phone.trim(), address: f.address.trim(), note: (f.note || '').trim(),
      items: c.map(({ productId, name, unit, price, qty }) => ({ productId, name, unit, price, qty })),
      subtotal: t.subtotal, shippingFee: t.shippingFee, total: t.total,
      paymentMethod: 'COD', status: 'pending',
      statusHistory: [{ status: 'pending', at: Timestamp.now(), by: 'customer' }],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    clearCart();
    toast(`Đặt hàng thành công! Mã đơn ${code}`);
    go(`#/orders/${code}?new=1`);
  } catch (err) {
    console.error(err);
    document.getElementById('formErr').textContent = friendlyError(err);
    btn.disabled = false; btn.textContent = `Đặt hàng · ${vnd(t.total)}`;
  }
}

/* ---------- đơn của tôi ---------- */
async function viewMyOrders() {
  if (!state.user) return go('#/login?next=orders');
  const s = await getDocs(query(collection(db, 'orders'), where('userId', '==', state.user.uid), orderBy('createdAt', 'desc')));
  const orders = s.docs.map((d) => d.data());
  $app.innerHTML = `<h1>Đơn của tôi</h1>
    ${orders.length ? `<div class="orders">${orders.map((o) => `
      <a class="order-row" href="#/orders/${o.code}" data-testid="order-row">
        <div><strong>${o.code}</strong><br><span class="muted small">${fmtTime(o.createdAt)} · ${o.items.reduce((s, i) => s + i.qty, 0)} món</span></div>
        <span class="status ${STATUS[o.status].cls}">${STATUS[o.status].label}</span>
        <strong>${vnd(o.total)}</strong></a>`).join('')}</div>`
      : '<p class="empty">Bạn chưa có đơn nào. <a href="#/">Mua sắm ngay</a></p>'}`;
}

function timeline(o) {
  const steps = o.status === 'cancelled' ? ['pending', 'cancelled'] : ['pending', 'confirmed', 'shipping', 'completed'];
  const reached = new Set(o.statusHistory.map((h) => h.status));
  return `<ol class="timeline">${steps.map((st) => {
    const h = o.statusHistory.find((x) => x.status === st);
    return `<li class="${reached.has(st) ? 'done' : ''} ${o.status === st ? 'current' : ''}"><span>${STATUS[st].label}</span><small>${h ? fmtTime(h.at) : ''}</small></li>`;
  }).join('')}</ol>`;
}

async function viewOrder(code, params) {
  if (!state.user) return go('#/login?next=orders');
  let o;
  try {
    const s = await getDoc(doc(db, 'orders', code));
    if (!s.exists()) { $app.innerHTML = '<p class="empty">Không tìm thấy đơn hàng.</p>'; return; }
    o = s.data();
  } catch (err) {
    $app.innerHTML = `<div class="denied" data-testid="denied"><h1>Không thể xem đơn này</h1><p>${friendlyError(err)} Mỗi khách chỉ xem được đơn của chính mình.</p><a href="#/orders" class="btn">Về đơn của tôi</a></div>`;
    return;
  }
  const admin = isAdmin() && o.userId !== state.user.uid;
  $app.innerHTML = `
    <a href="${admin ? '#/admin' : '#/orders'}" class="back">← ${admin ? 'Danh sách đơn' : 'Đơn của tôi'}</a>
    ${params.get('new') ? `<div class="success" data-testid="order-success"><strong>Đặt hàng thành công!</strong> Mã đơn của bạn là <strong>${o.code}</strong>. Cửa hàng sẽ gọi xác nhận trong giờ làm việc.</div>` : ''}
    <div class="order-head"><h1>Đơn ${o.code}</h1><span class="status ${STATUS[o.status].cls}" data-testid="order-status">${STATUS[o.status].label}</span></div>
    ${timeline(o)}
    <div class="cart-layout">
      <div class="panel">
        ${o.items.map((i) => `<div class="line slim"><div class="grow">${esc(i.name)} <span class="muted small">(${esc(i.unit)})</span></div><span>${i.qty} × ${vnd(i.price)}</span><strong class="line-total">${vnd(i.qty * i.price)}</strong></div>`).join('')}
        <div class="sum"><div><span>Tạm tính</span><span>${vnd(o.subtotal)}</span></div>
          <div><span>Phí giao hàng</span><span>${o.shippingFee ? vnd(o.shippingFee) : 'Miễn phí'}</span></div>
          <div class="total"><span>Tổng (COD)</span><span data-testid="order-total">${vnd(o.total)}</span></div></div>
      </div>
      <div class="panel">
        <h2>Giao đến</h2>
        <p><strong>${esc(o.customerName)}</strong> · ${esc(o.phone)}<br>${esc(o.address)}</p>
        ${o.note ? `<p class="muted">Ghi chú: ${esc(o.note)}</p>` : ''}
        <p class="muted small">Đặt lúc ${fmtTime(o.createdAt)}</p>
        ${!admin && o.status === 'pending' ? '<button class="btn-ghost danger" id="cancel">Hủy đơn</button>' : ''}
        ${admin ? adminStatusControls(o) : ''}
      </div>
    </div>`;
  document.getElementById('cancel')?.addEventListener('click', async () => {
    if (!confirmInline('cancel')) return;
    await changeStatus(o.code, 'cancelled', 'customer');
    viewOrder(code, new URLSearchParams());
  });
  bindStatusButtons(() => viewOrder(code, new URLSearchParams()));
}
// Xác nhận 2 bước ngay trên nút (tránh hộp thoại trình duyệt)
function confirmInline(id) {
  const b = document.getElementById(id);
  if (b.dataset.armed) return true;
  b.dataset.armed = '1'; b.textContent = 'Bấm lần nữa để xác nhận hủy';
  return false;
}

async function changeStatus(code, status, by) {
  try {
    await updateDoc(doc(db, 'orders', code), {
      status, updatedAt: serverTimestamp(),
      statusHistory: arrayUnion({ status, at: Timestamp.now(), by }),
    });
    toast(`Đơn ${code}: ${STATUS[status].label}`);
  } catch (err) { toast(friendlyError(err), 'err'); }
}
function adminStatusControls(o) {
  const next = NEXT_STATUS[o.status];
  return next.length ? `<div class="admin-actions"><span class="muted small">Chuyển trạng thái:</span>${next.map((s) => `<button class="btn btn-sm ${s === 'cancelled' ? 'danger' : ''}" data-status="${s}" data-code="${o.code}">${STATUS[s].label}</button>`).join('')}</div>` : '<span class="muted small">Đơn đã kết thúc</span>';
}
function bindStatusButtons(after) {
  $app.querySelectorAll('[data-status]').forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    await changeStatus(b.dataset.code, b.dataset.status, 'admin');
    after();
  }));
}

/* ---------- đăng nhập / đăng ký ---------- */
function viewLogin(params) {
  const next = params.get('next');
  $app.innerHTML = `
    <div class="auth">
      <h1>Đăng nhập</h1>
      <form id="loginForm" class="panel">
        <label>Email<input name="email" type="email" autocomplete="username" required /></label>
        <label>Mật khẩu<input name="password" type="password" autocomplete="current-password" required /></label>
        <button class="btn btn-lg">Đăng nhập</button>
        <p class="err" id="loginErr"></p>
      </form>
      <details class="panel"><summary>Chưa có tài khoản? Đăng ký</summary>
        <form id="regForm">
          <label>Họ tên<input name="name" required minlength="2" /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Mật khẩu (ít nhất 6 ký tự)<input name="password" type="password" required minlength="6" /></label>
          <button class="btn">Tạo tài khoản</button>
          <p class="err" id="regErr"></p>
        </form>
      </details>
    </div>`;
  const after = () => go(next ? `#/${next}` : '#/');
  document.getElementById('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try { await signInWithEmailAndPassword(auth, f.email.trim(), f.password); await waitProfile(); toast('Đăng nhập thành công.'); after(); }
    catch (err) { document.getElementById('loginErr').textContent = friendlyError(err); }
  };
  document.getElementById('regForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const cred = await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
      await updateProfile(cred.user, { displayName: f.name.trim() });
      await setDoc(doc(db, 'users', cred.user.uid), { email: f.email.trim(), displayName: f.name.trim(), role: 'customer', createdAt: serverTimestamp() });
      await loadProfile(cred.user); toast('Tạo tài khoản thành công.'); after();
    } catch (err) { document.getElementById('regErr').textContent = friendlyError(err); }
  };
}

/* ---------- quản trị: đơn hàng ---------- */
function adminTabs(active) {
  return `<div class="tabs"><a href="#/admin" class="${active === 'orders' ? 'on' : ''}">Đơn hàng</a><a href="#/admin/products" class="${active === 'products' ? 'on' : ''}">Sản phẩm</a></div>`;
}
function denied() {
  $app.innerHTML = '<div class="denied" data-testid="denied"><h1>Không có quyền truy cập</h1><p>Trang này chỉ dành cho quản trị viên cửa hàng.</p><a href="#/" class="btn">Về trang chủ</a></div>';
}
async function viewAdminOrders(params) {
  if (!isAdmin()) return denied();
  const f = params.get('status') || '';
  const s = await getDocs(f
    ? query(collection(db, 'orders'), where('status', '==', f), orderBy('createdAt', 'desc'))
    : query(collection(db, 'orders'), orderBy('createdAt', 'desc')));
  const orders = s.docs.map((d) => d.data());
  $app.innerHTML = `<h1>Quản trị</h1>${adminTabs('orders')}
    <div class="chips">${['', ...Object.keys(STATUS)].map((k) => `<a class="chip ${f === k ? 'on' : ''}" href="#/admin${k ? `?status=${k}` : ''}">${k ? STATUS[k].label : 'Tất cả'}</a>`).join('')}</div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Mã đơn</th><th>Khách</th><th>Thời gian</th><th>Tổng</th><th>Trạng thái</th><th>Xử lý</th></tr></thead>
      <tbody>${orders.map((o) => `<tr data-testid="admin-order-row">
        <td><a href="#/orders/${o.code}">${o.code}</a></td><td>${esc(o.customerName)}<br><span class="muted small">${esc(o.phone)}</span></td>
        <td class="small">${fmtTime(o.createdAt)}</td><td>${vnd(o.total)}</td>
        <td><span class="status ${STATUS[o.status].cls}">${STATUS[o.status].label}</span></td>
        <td>${adminStatusControls(o)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Chưa có đơn.</td></tr>'}</tbody></table></div>`;
  bindStatusButtons(() => viewAdminOrders(params));
}

/* ---------- quản trị: sản phẩm ---------- */
async function viewAdminProducts(params) {
  if (!isAdmin()) return denied();
  await loadCatalog();
  const s = await getDocs(collection(db, 'products'));
  const all = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.categoryId.localeCompare(b.categoryId) || a.name.localeCompare(b.name, 'vi'));
  const editId = params.get('edit');
  const ed = editId === 'new' ? { id: '', name: '', categoryId: state.categories[0]?.id, price: '', unit: '', description: '', image: '/img/logo.svg', active: true } : all.find((p) => p.id === editId);
  $app.innerHTML = `<h1>Quản trị</h1>${adminTabs('products')}
    <div class="row"><p class="muted">${all.length} sản phẩm · ${all.filter((p) => !p.active).length} đang ẩn</p><a class="btn btn-sm" href="#/admin/products?edit=new">+ Thêm sản phẩm</a></div>
    ${ed ? productForm(ed) : ''}
    <div class="table-wrap"><table class="table">
      <thead><tr><th></th><th>Sản phẩm</th><th>Danh mục</th><th>Giá</th><th>Hiển thị</th><th></th></tr></thead>
      <tbody>${all.map((p) => `<tr class="${p.active ? '' : 'inactive'}" data-testid="admin-product-row">
        <td><img src="${p.image}" alt="" class="thumb" /></td><td><strong>${esc(p.name)}</strong><br><span class="muted small">${esc(p.unit)}</span></td>
        <td class="small">${esc(catName(p.categoryId))}</td><td>${vnd(p.price)}</td>
        <td>${p.active ? '<span class="status st-completed">Đang bán</span>' : '<span class="status st-cancelled">Đã ẩn</span>'}</td>
        <td class="nowrap"><a class="btn-ghost btn-sm" href="#/admin/products?edit=${p.id}">Sửa</a>
          <button class="btn-ghost btn-sm" data-toggle="${p.id}">${p.active ? 'Ẩn' : 'Hiện'}</button></td></tr>`).join('')}</tbody></table></div>`;
  $app.querySelectorAll('[data-toggle]').forEach((b) => (b.onclick = async () => {
    const p = all.find((x) => x.id === b.dataset.toggle);
    try {
      await updateDoc(doc(db, 'products', p.id), { active: !p.active, updatedAt: serverTimestamp() });
      toast(p.active ? `Đã ẩn “${p.name}”` : `Đã hiện “${p.name}”`);
      await loadCatalog(true); viewAdminProducts(new URLSearchParams());
    } catch (err) { toast(friendlyError(err), 'err'); }
  }));
  document.getElementById('productForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const price = parseInt(String(f.price).replace(/\D/g, ''), 10);
    if (!f.name.trim() || !price || price <= 0) { document.getElementById('pErr').textContent = 'Tên và giá (> 0) là bắt buộc.'; return; }
    const id = ed.id || f.name.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const data = { name: f.name.trim(), categoryId: f.categoryId, price, unit: f.unit.trim(), description: f.description.trim(), image: f.image || '/img/logo.svg', active: f.active === 'on', featured: ed.featured || false, updatedAt: serverTimestamp() };
    try {
      await setDoc(doc(db, 'products', id), data, { merge: true });
      toast(ed.id ? 'Đã lưu thay đổi.' : 'Đã thêm sản phẩm.');
      await loadCatalog(true); go('#/admin/products');
    } catch (err) { document.getElementById('pErr').textContent = friendlyError(err); }
  });
}
function productForm(p) {
  return `<form id="productForm" class="panel form-grid">
    <h2>${p.id ? `Sửa: ${esc(p.name)}` : 'Thêm sản phẩm mới'}</h2>
    <label>Tên sản phẩm<input name="name" value="${esc(p.name)}" required /></label>
    <label>Danh mục<select name="categoryId">${state.categories.map((c) => `<option value="${c.id}" ${c.id === p.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>Giá bán (đ)<input name="price" inputmode="numeric" value="${p.price}" required /></label>
    <label>Quy cách<input name="unit" value="${esc(p.unit)}" placeholder="VD: Túi 500g" /></label>
    <label class="span2">Mô tả<textarea name="description" rows="2">${esc(p.description)}</textarea></label>
    <label>Đường dẫn ảnh<input name="image" value="${esc(p.image)}" /></label>
    <label class="radio"><input type="checkbox" name="active" ${p.active ? 'checked' : ''} /> Đang bán (hiển thị cho khách)</label>
    <div class="span2 row"><a href="#/admin/products" class="btn-ghost">Hủy</a><button class="btn">Lưu</button></div>
    <p class="err span2" id="pErr"></p>
  </form>`;
}

/* ---------- router ---------- */
async function router() {
  if (!state.authReady) return;
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(qs);
  const parts = path.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  renderNav();
  try {
    if (!parts.length) await viewHome(params);
    else if (parts[0] === 'p') await viewProduct(parts[1]);
    else if (parts[0] === 'cart') viewCart();
    else if (parts[0] === 'login') viewLogin(params);
    else if (parts[0] === 'orders' && parts[1]) await viewOrder(parts[1], params);
    else if (parts[0] === 'orders') await viewMyOrders();
    else if (parts[0] === 'admin' && parts[1] === 'products') await viewAdminProducts(params);
    else if (parts[0] === 'admin') await viewAdminOrders(params);
    else $app.innerHTML = '<p class="empty">Không tìm thấy trang. <a href="#/">Về trang chủ</a></p>';
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<p class="empty">${friendlyError(err)}</p>`;
  }
}

async function loadProfile(user) {
  state.user = user;
  state.profile = null;
  if (user) {
    const s = await getDoc(doc(db, 'users', user.uid));
    state.profile = s.exists() ? s.data() : { role: 'customer', displayName: user.displayName };
  }
}
let profileReady = Promise.resolve();
const waitProfile = () => profileReady;
onAuthStateChanged(auth, (user) => {
  profileReady = loadProfile(user).then(() => {
    state.authReady = true;
    router();
  });
});
window.addEventListener('hashchange', router);
window.addEventListener('cart', renderNav);
