export const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n) + ' đ';
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtTime = (ts) => {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
};
export const STATUS = {
  pending: { label: 'Chờ xác nhận', cls: 'st-pending' },
  confirmed: { label: 'Đã xác nhận', cls: 'st-confirmed' },
  shipping: { label: 'Đang giao', cls: 'st-shipping' },
  completed: { label: 'Hoàn thành', cls: 'st-completed' },
  cancelled: { label: 'Đã hủy', cls: 'st-cancelled' },
};
// Bước tiếp theo hợp lệ mà quản trị viên được chọn
export const NEXT_STATUS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipping', 'cancelled'],
  shipping: ['completed'],
  completed: [],
  cancelled: [],
};
export function newOrderCode() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HM-${ymd}-${rnd}`;
}
