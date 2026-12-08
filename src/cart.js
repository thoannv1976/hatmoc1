// Giỏ hàng lưu ở trình duyệt (localStorage); đơn hàng chỉ ghi vào Firestore khi khách đặt.
const KEY = 'hm_cart_v1';
export const SHIPPING_FEE = 25000;
export const FREE_SHIP_FROM = 500000;

export const getCart = () => JSON.parse(localStorage.getItem(KEY) || '[]');
const save = (c) => { localStorage.setItem(KEY, JSON.stringify(c)); window.dispatchEvent(new Event('cart')); };

export function addToCart(p, qty = 1) {
  const c = getCart();
  const it = c.find((i) => i.productId === p.id);
  if (it) it.qty = Math.min(it.qty + qty, 20);
  else c.push({ productId: p.id, name: p.name, unit: p.unit, price: p.price, image: p.image, qty });
  save(c);
}
export function setQty(id, qty) {
  let c = getCart();
  if (qty <= 0) c = c.filter((i) => i.productId !== id);
  else c.forEach((i) => { if (i.productId === id) i.qty = Math.min(qty, 20); });
  save(c);
}
export const clearCart = () => save([]);
export function totals(c = getCart()) {
  const subtotal = c.reduce((s, i) => s + i.price * i.qty, 0);
  const shippingFee = subtotal === 0 || subtotal >= FREE_SHIP_FROM ? 0 : SHIPPING_FEE;
  return { count: c.reduce((s, i) => s + i.qty, 0), subtotal, shippingFee, total: subtotal + shippingFee };
}
