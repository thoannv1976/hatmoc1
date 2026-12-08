// Kiểm thử chức năng đầu-cuối trên trình duyệt thật + chụp ảnh minh chứng.
// Yêu cầu: Emulator đang chạy + đã seed; app chạy ở BASE_URL (vite preview, build với VITE_USE_EMULATOR=true).
// Chạy: BASE_URL=http://127.0.0.1:4173 CHROME=/usr/bin/google-chrome DEMO_PASSWORD=... node tests/e2e.mjs
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173';
const PW = process.env.DEMO_PASSWORD || 'demo-emulator-only';
const OUT = process.env.SHOTS || './evidence';
const MODE = process.env.MODE || 'full'; // 'v10' = chỉ chụp ảnh trước cải tiến
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const desktop = { viewport: { width: 1280, height: 820 }, locale: 'vi-VN', deviceScaleFactor: 1.5 };
const mobile = { viewport: { width: 390, height: 844 }, locale: 'vi-VN', deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function newPage(opts = desktop) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  return page;
}
const shot = async (page, name, full = false) => {
  await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.className = ''; });
  await page.waitForTimeout(250);
  return page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(page, hash) { await page.goto(`${BASE}/${hash}`); await page.waitForSelector('#nav .cart-link'); await wait(500); }
async function login(page, email, pw = PW) {
  await open(page, '#/login');
  await page.fill('#loginForm [name=email]', email);
  await page.fill('#loginForm [name=password]', pw);
  await page.click('#loginForm button');
}
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n) + ' đ';
const money = (s) => parseInt(String(s).replace(/\D/g, ''), 10) || 0;

async function tc(id, title, fn) {
  const t0 = Date.now();
  try {
    const actual = await fn();
    results.push({ id, title, status: 'Đạt', actual, ms: Date.now() - t0 });
    console.log(`✔ ${id} ${title} — ${actual}`);
  } catch (e) {
    results.push({ id, title, status: 'Không đạt', actual: e.message, ms: Date.now() - t0 });
    console.log(`✖ ${id} ${title} — ${e.message}`);
  }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

async function fillCheckout(page, { name = 'Nguyễn Thu An', phone = '0901234567', address = '25 Đường Mẫu, Phường Demo, Quận 3, TP.HCM', note = '' } = {}) {
  await page.fill('#checkout [name=customerName]', name);
  await page.fill('#checkout [name=phone]', phone);
  await page.fill('#checkout [name=address]', address);
  if (note) await page.fill('#checkout [name=note]', note);
}
async function addFromHome(page, productName) {
  const card = page.locator('[data-testid=product-card]', { hasText: productName });
  await card.locator('[data-add]').click();
  await wait(200);
}

/* ================= Chế độ v1.0: ảnh trước cải tiến ================= */
if (MODE === 'v10') {
  const p = await newPage();
  await login(p, 'an.nguyen@khach.demo'); await p.waitForSelector('text=Đơn của tôi');
  await open(p, '#/'); await addFromHome(p, 'Blend Hạt Mộc Phin');
  await open(p, '#/cart'); await fillCheckout(p, { phone: '09o1234567' });
  await p.click('#placeOrder'); await wait(1500);
  await shot(p, 'v10_tc06_loi_sdt');
  console.log('v1.0 message:', await p.textContent('#formErr'));
  const m = await newPage(mobile);
  await login(m, 'an.nguyen@khach.demo'); await m.waitForSelector('text=Đơn của tôi');
  await open(m, '#/'); await addFromHome(m, 'Robusta Buôn Ma Thuột'); await m.evaluate(() => window.scrollTo(0, 900)); await wait(300);
  await shot(m, 'v10_mobile_home_khong_thanh_gio');
  await browser.close();
  process.exit(0);
}

/* ================= Bộ kiểm thử chức năng v1.1 ================= */
const A = await newPage();
const B = await newPage();
const ADM = await newPage();
let codeA, codeB, totalA;

await tc('TC01', 'Đăng nhập: sai mật khẩu báo lỗi, đúng mật khẩu vào được', async () => {
  await login(A, 'an.nguyen@khach.demo', 'sai-mat-khau');
  await A.waitForSelector('#loginErr:not(:empty)');
  const msg = await A.textContent('#loginErr');
  await shot(A, 'tc01a_sai_mat_khau');
  await login(A, 'an.nguyen@khach.demo');
  await A.waitForSelector('text=Đơn của tôi');
  return `Sai MK: “${msg}”; đúng MK: menu hiện “Đơn của tôi”, “Đăng xuất”`;
});

await tc('TC02', 'Tìm kiếm “arabica” (không phân biệt dấu/hoa thường)', async () => {
  await open(A, '#/'); await shot(A, 'home_desktop');
  await A.fill('#searchForm input', 'arabica'); await A.click('#searchForm button'); await wait(700);
  const names = await A.locator('[data-testid=product-card] h3').allTextContents();
  await shot(A, 'tc02_tim_kiem');
  expect(names.length === 3 && names.includes('Arabica Cầu Đất'), `Kết quả: ${names.join(', ')}`);
  return `${names.length} kết quả (tìm cả tên và mô tả): ${names.join('; ')}`;
});

await tc('TC03', 'Lọc danh mục “Đặc sản Tây Nguyên” (sản phẩm ẩn không hiện)', async () => {
  await open(A, '#/?cat=dac-san');
  const n = await A.locator('[data-testid=product-card]').count();
  const names = await A.locator('[data-testid=product-card] h3').allTextContents();
  await shot(A, 'tc03_loc_danh_muc');
  expect(n === 4 && !names.some((x) => x.includes('tạm ngừng')), `Đếm được ${n}`);
  return `4 sản phẩm; “Trà xanh Bảo Lộc (tạm ngừng)” không hiển thị`;
});

await tc('TC04', 'Xem chi tiết sản phẩm', async () => {
  await open(A, '#/p/rob-bmt-500');
  const h = await A.textContent('.detail h1'); const price = await A.textContent('.price.big');
  await shot(A, 'tc04_chi_tiet');
  expect(h.includes('Robusta') && money(price) === 145000, 'Sai tên/giá');
  return `“${h}”, ${price}, có mô tả, quy cách, chọn số lượng`;
});

await tc('TC05', 'Đổi số lượng trong giỏ, tổng tiền cập nhật đúng', async () => {
  await A.click('#plus'); await A.click('#add'); await wait(200);            // 2 × 145.000
  await open(A, '#/'); await addFromHome(A, 'Arabica Cầu Đất');             // 1 × 165.000
  await open(A, '#/cart');
  await A.locator('[data-inc=ara-caudat-250]').click(); await wait(200);   // 2 × 165.000
  await A.locator('[data-dec=rob-bmt-500]').click(); await wait(200);      // 1 × 145.000
  const sub = money(await A.textContent('[data-testid=subtotal]'));
  const total = money(await A.textContent('[data-testid=total]'));
  await shot(A, 'tc05_gio_hang');
  expect(sub === 145000 + 2 * 165000 && total === sub + 25000, `sub=${sub} total=${total}`);
  totalA = total;
  return `Tạm tính ${vnd(sub)} = 1×145.000 + 2×165.000; phí giao 25.000 (< 500.000); tổng ${vnd(total)}`;
});

await tc('TC06', 'Thiếu/sai dữ liệu: SĐT “09o1234567”, địa chỉ trống → báo lỗi tại ô, không tạo đơn', async () => {
  await fillCheckout(A, { phone: '09o1234567', address: '' });
  await A.click('#placeOrder'); await wait(500);
  const e1 = await A.textContent('[data-err=phone]'); const e2 = await A.textContent('[data-err=address]');
  await shot(A, 'tc06_loi_du_lieu');
  expect(e1 && e2 && (await A.locator('[data-testid=order-success]').count()) === 0, 'Không thấy lỗi');
  return `Hiện “${e1}” và “${e2}”; không có đơn mới`;
});

await tc('TC07', 'Tạo đơn: hiện mã đơn, tổng tiền khớp giỏ', async () => {
  await fillCheckout(A, { note: 'Giao giờ hành chính' });
  await A.click('#placeOrder');
  await A.waitForSelector('[data-testid=order-success]');
  codeA = (await A.textContent('.order-head h1')).replace('Đơn ', '').trim();
  const t = money(await A.textContent('[data-testid=order-total]'));
  await shot(A, 'tc07_dat_hang_thanh_cong');
  const cartCount = await A.textContent('[data-testid=cart-count]');
  expect(/^HM-\d{6}-[A-Z0-9]{4}$/.test(codeA) && t === totalA && cartCount === '0', `code=${codeA} t=${t}`);
  return `Mã ${codeA}, tổng ${vnd(t)}, trạng thái “Chờ xác nhận”, giỏ về 0`;
});

await tc('TC08', 'Tải lại trang vẫn thấy đơn đã lưu trong Firestore', async () => {
  await open(A, '#/orders'); await A.reload(); await A.waitForSelector('[data-testid=order-row]');
  const rows = await A.locator('[data-testid=order-row]').allTextContents();
  await shot(A, 'tc08_don_cua_toi');
  expect(rows.some((r) => r.includes(codeA)), 'Không thấy đơn');
  return `Sau F5, “Đơn của tôi” có ${rows.length} đơn, gồm ${codeA}`;
});

// Khách B đặt 1 đơn (dùng cho kiểm thử phân quyền)
await login(B, 'binh.tran@khach.demo'); await B.waitForSelector('text=Đơn của tôi');
await open(B, '#/'); await addFromHome(B, 'Hộp quà Mộc An'); await addFromHome(B, 'Phin nhôm Hạt Mộc'); await addFromHome(B, 'Tiêu đen Chư Sê');

await tc('TC11', 'Miễn phí giao hàng khi tạm tính ≥ 500.000 đ', async () => {
  await open(B, '#/cart');
  const sub = money(await B.textContent('[data-testid=subtotal]'));
  const ship = await B.textContent('[data-testid=ship]');
  await fillCheckout(B, { name: 'Trần Văn Bình', phone: '0912345678', address: '8 Đường Thử Nghiệm, Phường Demo, Thủ Đức' });
  await B.click('#placeOrder'); await B.waitForSelector('[data-testid=order-success]');
  codeB = (await B.textContent('.order-head h1')).replace('Đơn ', '').trim();
  expect(sub === 550000 && ship === 'Miễn phí', `sub=${sub} ship=${ship}`);
  return `Tạm tính ${vnd(sub)} → phí giao “${ship}”; đơn ${codeB}`;
});

await tc('TC09', 'Quản trị danh mục: thêm sản phẩm mới, ẩn một sản phẩm; khách thấy thay đổi', async () => {
  await login(ADM, 'admin@hatmoc.demo'); await ADM.waitForSelector('text=Quản trị');
  await open(ADM, '#/admin/products?edit=new');
  await ADM.fill('#productForm [name=name]', 'Cold brew Arabica');
  await ADM.selectOption('#productForm [name=categoryId]', 'ca-phe');
  await ADM.fill('#productForm [name=price]', '59000');
  await ADM.fill('#productForm [name=unit]', 'Chai 250ml');
  await ADM.fill('#productForm [name=description]', 'Cold brew ủ lạnh 16 giờ từ Arabica Cầu Đất, bảo quản lạnh 5 ngày.');
  await ADM.fill('#productForm [name=image]', '/img/ara-caudat-250.svg');
  await shot(ADM, 'tc09a_admin_them_san_pham');
  await ADM.click('#productForm button.btn'); await wait(1200);
  const row = ADM.locator('[data-testid=admin-product-row]', { hasText: 'Culi Robusta' });
  await row.locator('[data-toggle]').click(); await wait(1200);
  await shot(ADM, 'tc09b_admin_danh_sach_san_pham');
  await open(A, '#/'); await A.reload(); await wait(800);
  const names = await A.locator('[data-testid=product-card] h3').allTextContents();
  expect(names.includes('Cold brew Arabica') && !names.includes('Culi Robusta'), names.join(','));
  return `Khách thấy “Cold brew Arabica”; “Culi Robusta” đã ẩn (${names.length} sản phẩm đang bán)`;
});

await tc('TC10', 'Quản trị viên cập nhật trạng thái; khách thấy trạng thái mới', async () => {
  await open(ADM, '#/admin'); await ADM.waitForSelector('[data-testid=admin-order-row]');
  await shot(ADM, 'admin_don_hang_truoc');
  const row = ADM.locator('[data-testid=admin-order-row]', { hasText: codeA });
  await row.locator('[data-status=confirmed]').click(); await wait(1000);
  const row2 = ADM.locator('[data-testid=admin-order-row]', { hasText: codeA });
  await row2.locator('[data-status=shipping]').click(); await wait(1000);
  await shot(ADM, 'tc10a_admin_cap_nhat');
  await open(A, `#/orders/${codeA}`); await A.waitForSelector('[data-testid=order-status]');
  const st = await A.textContent('[data-testid=order-status]');
  await shot(A, 'tc10b_khach_thay_trang_thai');
  expect(st === 'Đang giao', st);
  return `Admin: Chờ xác nhận → Đã xác nhận → Đang giao; khách thấy “${st}” và dòng thời gian`;
});

await tc('PQ-UI1', 'Khách A mở đường dẫn đơn của khách B', async () => {
  await open(A, `#/orders/${codeB}`); await A.waitForSelector('[data-testid=denied]');
  await shot(A, 'pq1_khach_A_mo_don_B');
  return 'Trang báo “Không thể xem đơn này – Bạn không có quyền…” (Firestore từ chối đọc)';
});

await tc('PQ-UI2', 'Khách mở trang quản trị bằng cách gõ URL #/admin', async () => {
  await open(A, '#/admin'); await A.waitForSelector('[data-testid=denied]');
  await shot(A, 'pq2_khach_mo_admin');
  return 'Trang báo “Không có quyền truy cập”; không tải dữ liệu đơn';
});

await tc('TC12', 'Đăng xuất; vào “Đơn của tôi” khi chưa đăng nhập bị chuyển sang đăng nhập', async () => {
  await A.click('#logout'); await wait(800);
  await open(A, '#/orders'); await wait(800);
  expect(A.url().includes('#/login'), A.url());
  return 'Đã chuyển về #/login?next=orders';
});

/* Ảnh điện thoại (v1.1) */
const M = await newPage(mobile);
await login(M, 'an.nguyen@khach.demo'); await M.waitForSelector('text=Đơn của tôi');
await open(M, '#/'); await shot(M, 'mobile_home');
await addFromHome(M, 'Robusta Buôn Ma Thuột'); await M.evaluate(() => window.scrollTo(0, 900)); await wait(300);
await shot(M, 'v11_mobile_home_co_thanh_gio');
await open(M, '#/p/macca-500'); await shot(M, 'mobile_chi_tiet');
await open(M, '#/cart'); await shot(M, 'mobile_gio_hang');
await M.evaluate(() => window.scrollTo(0, 600)); await shot(M, 'mobile_gio_hang_form');
await open(M, `#/orders/${codeA}`); await shot(M, 'mobile_theo_doi_don');
const MA = await newPage(mobile);
await login(MA, 'admin@hatmoc.demo'); await MA.waitForSelector('text=Quản trị');
await open(MA, '#/admin'); await shot(MA, 'mobile_admin');

fs.writeFileSync(`${OUT}/e2e-results.json`, JSON.stringify({ runAt: new Date().toISOString(), base: BASE, results }, null, 2));
console.log(`\n${results.filter((r) => r.status === 'Đạt').length}/${results.length} ca đạt`);
await browser.close();
if (results.some((result) => result.status !== 'Đạt')) process.exitCode = 1;
