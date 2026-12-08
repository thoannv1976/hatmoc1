// Kiểm thử phân quyền Firestore Rules bằng yêu cầu trực tiếp (không qua giao diện).
// Chạy: npm run test:rules   (tự bật Firestore Emulator, chạy test, rồi tắt)
import { test, before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-hatmoc-rules',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8'), host, port: Number(port) },
  });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { role: 'admin' });
    await setDoc(doc(db, 'users/userA'), { role: 'customer' });
    await setDoc(doc(db, 'users/userB'), { role: 'customer' });
    await setDoc(doc(db, 'products/p1'), { name: 'Robusta', price: 145000, active: true });
    await setDoc(doc(db, 'products/p2'), { name: 'Trà (ẩn)', price: 70000, active: false });
    await setDoc(doc(db, 'orders/HM-B-0001'), { code: 'HM-B-0001', userId: 'userB', status: 'pending', total: 170000 });
    await setDoc(doc(db, 'orders/HM-A-0001'), { code: 'HM-A-0001', userId: 'userA', status: 'pending', total: 170000 });
  });
});
const as = (uid) => env.authenticatedContext(uid).firestore();
const validOrder = (uid, code) => ({
  code, userId: uid, customerName: 'Khách A', phone: '0901234567', address: '12 Đường Mẫu, Quận Demo',
  note: '', items: [{ productId: 'p1', name: 'Robusta', unit: 'Túi 500g', price: 145000, qty: 1 }],
  subtotal: 145000, shippingFee: 25000, total: 170000, paymentMethod: 'COD', status: 'pending',
  statusHistory: [{ status: 'pending', at: Timestamp.now(), by: 'customer' }],
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});

test('PQ01 – Khách A KHÔNG đọc được đơn của khách B', async () => {
  await assertFails(getDoc(doc(as('userA'), 'orders/HM-B-0001')));
});
test('PQ01b – Khách A đọc được đơn của chính mình', async () => {
  await assertSucceeds(getDoc(doc(as('userA'), 'orders/HM-A-0001')));
});
test('PQ02 – Khách KHÔNG tự chuyển đơn sang "confirmed" bằng yêu cầu trực tiếp', async () => {
  await assertFails(updateDoc(doc(as('userA'), 'orders/HM-A-0001'), { status: 'confirmed' }));
});
test('PQ03 – Khách KHÔNG sửa được giá sản phẩm', async () => {
  await assertFails(updateDoc(doc(as('userA'), 'products/p1'), { price: 1000 }));
});
test('PQ04 – Khách KHÔNG tự nâng vai trò thành admin', async () => {
  await assertFails(updateDoc(doc(as('userA'), 'users/userA'), { role: 'admin' }));
});
test('PQ05 – Khách không đăng nhập KHÔNG tạo được đơn', async () => {
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'orders/HM-X-0001'), validOrder('anon', 'HM-X-0001')));
});
test('PQ06 – Khách KHÔNG tạo đơn đứng tên người khác', async () => {
  await assertFails(setDoc(doc(as('userA'), 'orders/HM-X-0002'), validOrder('userB', 'HM-X-0002')));
});
test('PQ07 – Đơn có tổng tiền sai (total ≠ subtotal + ship) bị từ chối', async () => {
  await assertFails(setDoc(doc(as('userA'), 'orders/HM-X-0003'), { ...validOrder('userA', 'HM-X-0003'), total: 1000 }));
});
test('PQ08 – Đơn hợp lệ của chính mình được tạo', async () => {
  await assertSucceeds(setDoc(doc(as('userA'), 'orders/HM-X-0004'), validOrder('userA', 'HM-X-0004')));
});
test('PQ09 – Khách KHÔNG đọc được sản phẩm đã ẩn; quản trị viên đọc được', async () => {
  await assertFails(getDoc(doc(as('userA'), 'products/p2')));
  await assertSucceeds(getDoc(doc(as('admin1'), 'products/p2')));
});
test('PQ10 – Quản trị viên cập nhật trạng thái đơn', async () => {
  await assertSucceeds(updateDoc(doc(as('admin1'), 'orders/HM-B-0001'), { status: 'confirmed', updatedAt: serverTimestamp() }));
});
test('PQ11 – Khách được tự hủy đơn đang chờ xác nhận của mình', async () => {
  await assertSucceeds(updateDoc(doc(as('userA'), 'orders/HM-A-0001'), { status: 'cancelled', updatedAt: serverTimestamp() }));
});
