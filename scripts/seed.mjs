// Tạo dữ liệu mẫu: danh mục, sản phẩm, tài khoản demo (1 quản trị, 2 khách).
// Chạy với Emulator:   npm run seed:emulator
// Chạy với dự án thật: đăng nhập trước bằng `gcloud auth application-default login`, rồi
//                      đặt biến DEMO_PASSWORD và chạy: node scripts/seed.mjs --project <project-id>
// Mật khẩu KHÔNG nằm trong mã nguồn: lấy từ biến môi trường DEMO_PASSWORD.
import fs from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const args = process.argv.slice(2);
if (args.includes('--emulator')) {
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
}
const projectIndex = args.indexOf('--project');
const projectId = (projectIndex >= 0 ? args[projectIndex + 1] : null) || process.env.GCLOUD_PROJECT;
if (!projectId) { console.error('Thiếu --project <project-id>'); process.exit(1); }
const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;
if (!usingEmulator && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Refusing mixed production Firestore and emulator Authentication.');
}
const password = process.env.DEMO_PASSWORD || (usingEmulator ? 'demo-emulator-only' : null);
if (!password) { console.error('Đặt biến DEMO_PASSWORD trước khi tạo tài khoản trên dự án thật.'); process.exit(1); }

initializeApp({ projectId });
const db = getFirestore();
const auth = getAuth();
const data = JSON.parse(fs.readFileSync(new URL('./seed-data.json', import.meta.url)));

for (const c of data.categories) {
  await db.doc(`categories/${c.id}`).set({ name: c.name, order: c.order, isDemo: true });
}
for (const p of data.products) {
  const { id, ...rest } = p;
  await db.doc(`products/${id}`).set({ ...rest, isDemo: true, updatedAt: FieldValue.serverTimestamp() });
}
for (const u of data.users) {
  let rec;
  try { rec = await auth.getUserByEmail(u.email); }
  catch { rec = await auth.createUser({ email: u.email, password, displayName: u.displayName }); }
  await db.doc(`users/${rec.uid}`).set({ email: u.email, displayName: u.displayName, role: u.role, isDemo: true, createdAt: FieldValue.serverTimestamp() });
  console.log(`  ${u.role.padEnd(8)} ${u.email}`);
}
console.log(`Đã tạo ${data.categories.length} danh mục, ${data.products.length} sản phẩm (${data.products.filter(p => !p.active).length} đang ẩn) trên dự án ${projectId}${usingEmulator ? ' (Emulator)' : ''}.`);
process.exit(0);
