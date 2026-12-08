// Kiểm tra dữ liệu đặt hàng phía trình duyệt (v1.1 – thêm sau ca kiểm thử TC06).
// Firestore Rules vẫn kiểm tra lại ở máy chủ; phần này giúp khách thấy lỗi ngay dưới ô nhập.
export function validateCheckout(f) {
  const e = {};
  const phone = (f.phone || '').replace(/[\s.]/g, '');
  if ((f.customerName || '').trim().length < 2) e.customerName = 'Vui lòng nhập họ tên người nhận.';
  if (!phone) e.phone = 'Vui lòng nhập số điện thoại.';
  else if (!/^0\d{9}$/.test(phone)) e.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0 (VD: 0901234567).';
  if ((f.address || '').trim().length < 10) e.address = 'Địa chỉ cần ít nhất 10 ký tự (số nhà, đường, phường, quận).';
  f.phone = phone;
  return e;
}
