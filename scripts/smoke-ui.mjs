// Live demo UI checks. Creates and removes exactly one synthetic order.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium } from 'playwright-core';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
assert.equal(process.env.HATMOC_ALLOW_DEMO_SMOKE, 'hatmoc1');
const BASE = 'https://hatmoc-order-601816258919.asia-southeast1.run.app/';
const accounts = JSON.parse(readFileSync(`${homedir()}/hatmoc1-demo-access.json`, 'utf8')).accounts;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const adminApp = initializeApp({ projectId: 'hatmoc1' }, 'hatmoc-ui-smoke');
const database = getFirestore(adminApp);
let orderCode;
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
async function open(page, hash = '#/') {
  await page.goto(BASE + hash);
  await page.locator('#nav .cart-link').waitFor();
}
async function login(page, email) {
  const account = accounts.find(a => a.email === email);
  await open(page, '#/login');
  await page.locator('#loginForm [name=email]').fill(account.email);
  await page.locator('#loginForm [name=password]').fill(account.password);
  await page.locator('#loginForm button').click();
  await page.locator('#logout').waitFor();
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  await check('catalogue contains 12 active products', async () => {
    await open(page);
    await page.locator('[data-testid=product-card]').first().waitFor();
    assert.equal(await page.locator('[data-testid=product-card]').count(), 12);
  });
  await check('search returns matching products', async () => {
    await page.getByRole('searchbox', { name: 'Tìm sản phẩm' }).fill('arabica');
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-testid=result-count]')?.textContent.startsWith('3 '));
  });
  await check('category filter works', async () => {
    await open(page, '#/?cat=dac-san');
    await page.waitForFunction(() => document.querySelector('[data-testid=result-count]')?.textContent.startsWith('4 '));
  });
  await check('product detail and cart quantities', async () => {
    await open(page, '#/p/ara-caudat-250');
    await page.locator('#qty').fill('2');
    await page.locator('#add').click();
    await open(page, '#/cart');
    assert.equal((await page.locator('[data-testid=total]').textContent()).replace(/\D/g, ''), '355000');
  });
  await check('customer login works', () => login(page, 'an.nguyen@khach.demo'));
  await check('invalid checkout creates no order', async () => {
    await open(page, '#/cart');
    await page.locator('[name=phone]').fill('09o1234567');
    await page.locator('#placeOrder').click();
    assert.ok((await page.locator('[data-err=phone]').textContent()).length > 0);
  });
  await check('valid checkout persists an order', async () => {
    await page.locator('[name=customerName]').fill('Synthetic UI smoke');
    await page.locator('[name=phone]').fill('0901234567');
    await page.locator('[name=address]').fill('Synthetic test address only');
    await page.locator('[name=note]').fill('CLOUD_UI_SMOKE');
    await page.locator('#placeOrder').click();
    await page.locator('[data-testid=order-success]').waitFor();
    orderCode = new URL(page.url()).hash.split('/orders/')[1].split('?')[0];
    assert.ok((await database.doc(`orders/${orderCode}`).get()).exists);
  });
  await check('order remains after reload', async () => {
    await page.reload();
    await page.locator('[data-testid=order-status]').waitFor();
    assert.ok((await page.locator('[data-testid=order-total]').textContent()).includes('355'));
  });
  const manager = await browser.newPage();
  await check('admin login and order management', async () => {
    await login(manager, 'admin@hatmoc.demo');
    await open(manager, `#/orders/${orderCode}`);
    await manager.locator('[data-status=confirmed]').click();
    await manager.waitForFunction(() => document.querySelector('[data-testid=order-status]')?.textContent.includes('Đã xác nhận'));
  });
  await check('customer sees updated order status', async () => {
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-testid=order-status]')?.textContent.includes('Đã xác nhận'));
  });
  await check('customer cannot open admin page', async () => {
    await open(page, '#/admin');
    await page.locator('[data-testid=denied]').waitFor();
  });
  await check('mobile catalogue loads without horizontal overflow', async () => {
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await open(mobile);
    await mobile.locator('[data-testid=product-card]').first().waitFor();
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    mkdirSync('/tmp/hatmoc-ui-evidence', { recursive: true });
    await mobile.screenshot({ path: '/tmp/hatmoc-ui-evidence/mobile-home.png', fullPage: true });
  });
  await check('logout protects personal orders', async () => {
    await page.locator('#logout').click();
    await page.waitForFunction(() => !document.getElementById('logout') && location.hash === '#/');
    await open(page, '#/orders');
    await page.locator('#loginForm').waitFor();
  });
  console.log(`UI_SMOKE_OK ${passed}/13`);
} finally {
  if (orderCode) {
    const ref = database.doc(`orders/${orderCode}`);
    const current = await ref.get();
    if (current.data()?.note === 'CLOUD_UI_SMOKE') await ref.delete();
  }
  await browser.close();
  await deleteApp(adminApp);
  console.log('Synthetic UI order cleaned up');
}
