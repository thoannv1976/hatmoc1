// Explicitly scoped smoke checks against the educational hatmoc1 project.
// Credentials stay in Cloud Shell home, outside the repository and test output.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { initializeApp as initAdmin, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth as adminAuth } from 'firebase-admin/auth';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp, Timestamp, terminate } from 'firebase/firestore';

assert.equal(process.env.HATMOC_ALLOW_DEMO_SMOKE, 'hatmoc1', 'Explicit demo target required');
const config = JSON.parse(readFileSync('/tmp/hatmoc-web-config.json', 'utf8'));
assert.equal(config.projectId, 'hatmoc1');
const credentials = JSON.parse(readFileSync(`${homedir()}/hatmoc1-demo-access.json`, 'utf8'));
assert.equal(credentials.project, 'hatmoc1');
const admin = initAdmin({ projectId: 'hatmoc1' }, 'hatmoc-smoke-admin');
const database = adminFirestore(admin);
const clients = [];
const createdIds = [];
let passed = 0;
async function client(email) {
  const app = initializeApp(config, `smoke-${clients.length}`);
  clients.push(app);
  const auth = getAuth(app);
  if (email) {
    const account = credentials.accounts.find(a => a.email === email);
    assert.ok(account, 'Missing demo account');
    await signInWithEmailAndPassword(auth, account.email, account.password);
  }
  return { db: getFirestore(app), uid: auth.currentUser?.uid };
}
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
const denied = (promise) => assert.rejects(promise, e => e.code === 'permission-denied');
const prefix = `SMOKE-${Date.now()}`;
const makeOrder = (id, uid) => ({
  code: id, userId: uid, customerName: 'Demo smoke check', phone: '0901234567',
  address: 'Synthetic test address only', note: 'Deployment verification; synthetic data',
  items: [{ productId: 'demo', name: 'Demo smoke item', unit: 'demo', price: 10000, qty: 1 }],
  subtotal: 10000, shippingFee: 25000, total: 35000, paymentMethod: 'COD', status: 'pending',
  statusHistory: [{ status: 'pending', at: Timestamp.now(), by: 'customer' }],
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
try {
  const a = await client('an.nguyen@khach.demo');
  const b = await client('binh.tran@khach.demo');
  const manager = await client('admin@hatmoc.demo');
  const guest = await client();
  assert.equal((await database.doc(`users/${manager.uid}`).get()).data().role, 'admin');
  const products = JSON.parse(readFileSync('scripts/seed-data.json', 'utf8')).products;
  const hidden = products.find(p => !p.active).id;
  const active = products.find(p => p.active).id;
  const ids = ['A', 'B', 'NEW'].map(s => `${prefix}-${s}`);
  for (let i = 0; i < 2; i++) {
    createdIds.push(ids[i]);
    const order = makeOrder(ids[i], i ? b.uid : a.uid);
    order.createdAt = FieldValue.serverTimestamp();
    order.updatedAt = FieldValue.serverTimestamp();
    order.statusHistory = [];
    await database.doc(`orders/${ids[i]}`).create(order);
  }
  await check('public active catalogue', async () => {
    const result = await getDocs(query(collection(guest.db, 'products'), where('active', '==', true)));
    assert.equal(result.size, 12);
  });
  await check('customer reads own order', async () => assert.ok((await getDoc(doc(a.db, 'orders', ids[0]))).exists()));
  await check('customer cannot read another customer order', () => denied(getDoc(doc(a.db, 'orders', ids[1]))));
  await check('customer cannot confirm order', () => denied(updateDoc(doc(a.db, 'orders', ids[0]), { status: 'confirmed', updatedAt: serverTimestamp() })));
  await check('customer cannot change product price', () => denied(updateDoc(doc(a.db, 'products', active), { price: 1 })));
  await check('customer cannot promote own role', () => denied(updateDoc(doc(a.db, 'users', a.uid), { role: 'admin' })));
  await check('guest cannot create order', () => denied(setDoc(doc(guest.db, 'orders', `${prefix}-GUEST`), makeOrder(`${prefix}-GUEST`, a.uid))));
  await check('customer cannot order as another user', () => denied(setDoc(doc(a.db, 'orders', `${prefix}-OTHER`), makeOrder(`${prefix}-OTHER`, b.uid))));
  await check('invalid total rejected', () => denied(setDoc(doc(a.db, 'orders', `${prefix}-BAD`), { ...makeOrder(`${prefix}-BAD`, a.uid), total: 1 })));
  createdIds.push(ids[2]);
  await check('valid customer order accepted', () => setDoc(doc(a.db, 'orders', ids[2]), makeOrder(ids[2], a.uid)));
  await check('hidden product denied to customer and visible to admin', async () => {
    await denied(getDoc(doc(a.db, 'products', hidden)));
    assert.ok((await getDoc(doc(manager.db, 'products', hidden))).exists());
  });
  await check('admin can confirm an order', () => updateDoc(doc(manager.db, 'orders', ids[0]), { status: 'confirmed', updatedAt: serverTimestamp() }));
  await check('customer can cancel own pending order', () => updateDoc(doc(a.db, 'orders', ids[2]), { status: 'cancelled', updatedAt: serverTimestamp() }));
  console.log(`CLOUD_SMOKE_OK ${passed}/13`);
} finally {
  const batch = database.batch();
  for (const id of createdIds) batch.delete(database.doc(`orders/${id}`));
  await batch.commit();
  for (const app of clients) { await terminate(getFirestore(app)); await deleteApp(app); }
  await deleteAdmin(admin);
  console.log('Synthetic smoke orders cleaned up');
}
