# Hạt Mộc Order – web app đặt hàng (bài mẫu ECOM OCT 2026)

> **Bản demo học tập.** "Hạt Mộc" là doanh nghiệp giả định. Toàn bộ sản phẩm, giá và tài khoản là dữ liệu demo.
> Thanh toán là COD mô phỏng, không thu tiền thật.

**Phiên bản bàn giao:** v1.1.0 · **Nhóm:** Group 05 – ECOM OCT 2026

## 1. Mục đích
Cho khách hàng của một cửa hàng cà phê rang xay & đặc sản Tây Nguyên xem sản phẩm, đặt mua online và theo dõi trạng thái đơn;
cho chủ cửa hàng quản lý sản phẩm và xử lý đơn ở một nơi thay vì ghi chép tin nhắn Zalo/Facebook.

## 2. Công nghệ
| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Giao diện | HTML + JavaScript thuần, build bằng Vite | Ít khái niệm, cả nhóm đọc và sửa được |
| Đăng nhập | Firebase Authentication (email/mật khẩu) | Không tự lưu mật khẩu |
| Dữ liệu | Cloud Firestore | Đề bài đề xuất; truy vấn theo người dùng đơn giản |
| Phân quyền | `firestore.rules` | Quyền kiểm tra ở máy chủ, không chỉ ẩn nút |
| Chạy app | Google Cloud Run (container Nginx) | URL công khai, trả phí theo lượt dùng |
| Công cụ AI hỗ trợ code | Claude Code | Xem nhật ký AI trong báo cáo |

## 3. Cấu trúc thư mục
```
index.html               Khung trang, banner "bản demo học tập"
src/main.js              Router và toàn bộ màn hình (khách + quản trị)
src/firebase.js          Kết nối Firebase / Emulator
src/cart.js              Giỏ hàng (localStorage), phí giao hàng
src/validate.js          Kiểm tra dữ liệu đặt hàng (v1.1)
src/format.js            Định dạng tiền, trạng thái đơn, mã đơn
src/styles.css           Giao diện, ưu tiên điện thoại
firestore.rules          Quy tắc phân quyền
firestore.indexes.json   Chỉ mục truy vấn đơn hàng
scripts/seed-data.json   Dữ liệu demo: 3 danh mục, 13 sản phẩm (1 đang ẩn), 3 tài khoản
scripts/seed.mjs         Tạo dữ liệu demo (Emulator hoặc dự án thật)
scripts/make-images.mjs  Sinh ảnh minh họa SVG cho sản phẩm
tests/rules.test.mjs     12 ca kiểm thử phân quyền (yêu cầu trực tiếp tới Firestore)
tests/e2e.mjs            14 ca kiểm thử chức năng trên trình duyệt + chụp ảnh minh chứng
Dockerfile, docker/      Đóng gói cho Cloud Run
```

## 4. Mô hình dữ liệu (Firestore)
| Collection | Trường chính | Ai đọc / ghi |
|---|---|---|
| `categories/{id}` | name, order | Mọi người đọc · admin ghi |
| `products/{id}` | name, categoryId, price (int, VND), unit, description, image, active, featured | Khách đọc sản phẩm `active == true` · admin đọc/ghi tất cả · không xóa cứng |
| `users/{uid}` | email, displayName, role (`customer`/`admin`) | Chủ tài khoản và admin đọc · khách tự tạo với role `customer`, không tự đổi role |
| `orders/{code}` | code, userId, customerName, phone, address, note, items[], subtotal, shippingFee, total, paymentMethod=`COD`, status, statusHistory[], createdAt | Khách đọc đơn của mình, tạo đơn đứng tên mình, tự hủy đơn `pending` · admin đọc tất cả, đổi trạng thái |

Trạng thái đơn: `pending` (Chờ xác nhận) → `confirmed` → `shipping` → `completed`; có thể `cancelled` khi chưa giao.

## 5. Chạy trên máy bằng Firebase Emulator (không cần dự án thật)
Yêu cầu: Node.js 20+, Java 17+ (cho Firestore Emulator).
```bash
npm install
cp .env.example .env.local          # giữ VITE_USE_EMULATOR=true
npm run emulators                    # cửa sổ 1: bật Auth + Firestore Emulator (UI: http://127.0.0.1:4000)
npm run seed:emulator                # cửa sổ 2: tạo dữ liệu demo
npm run dev                          # mở http://localhost:5173
```
Tài khoản demo trên Emulator: `admin@hatmoc.demo`, `an.nguyen@khach.demo`, `binh.tran@khach.demo`.
Mật khẩu Emulator là giá trị mặc định trong `scripts/seed.mjs`; trên dự án thật, mật khẩu do nhóm đặt qua biến `DEMO_PASSWORD` và gửi riêng cho giảng viên.

## 6. Kiểm thử
```bash
npm run test:rules                   # 12 ca phân quyền, tự bật/tắt Emulator
# Kiểm thử chức năng: Emulator đang chạy + đã seed, app đang chạy bằng `npm run build && npm run preview`
BASE_URL=http://127.0.0.1:4173 CHROME="<đường dẫn Chrome>" npm run test:e2e
```
Kết quả và ảnh minh chứng được ghi vào thư mục `evidence/`.

## 7. Triển khai lên Google Cloud
1. **Firebase:** tạo dự án → bật Authentication (Email/Password) → tạo Cloud Firestore (khu vực `asia-southeast1`) → thêm Web app để lấy cấu hình.
2. **Quy tắc và chỉ mục:** `npx firebase-tools login` rồi `npm run deploy:rules -- --project <project-id>`.
3. **Dữ liệu demo:** `gcloud auth application-default login`, đặt biến `DEMO_PASSWORD`, chạy `npm run seed -- --project <project-id>`.
4. **Cloud Run** (cần bật billing; đặt cảnh báo ngân sách trong Billing > Budgets & alerts, cảnh báo không tự dừng chi tiêu):
   ```bash
   gcloud run deploy hatmoc-order --source . --region asia-southeast1 --allow-unauthenticated \
     --set-env-vars VITE_FIREBASE_API_KEY=...,VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com,VITE_FIREBASE_PROJECT_ID=<project-id>,VITE_FIREBASE_APP_ID=...
   ```
5. **Tên miền được phép:** thêm tên miền `*.run.app` mà Cloud Run cấp vào Firebase Authentication > Settings > Authorized domains.
6. Mở URL từ một trình duyệt khác (ẩn danh), đăng nhập bằng tài khoản khách, đặt thử một đơn, tải lại trang để kiểm tra.

> Cấu hình web của Firebase (apiKey, projectId…) là định danh công khai, không phải khóa bí mật; dữ liệu được bảo vệ bằng `firestore.rules`.
> Không commit `.env.local`, file service account hay mật khẩu tài khoản demo.

## 8. Hạn chế đã biết (v1.1.0)
- Giá trong đơn do trình duyệt gửi lên; Rules kiểm tra `total = subtotal + shippingFee` nhưng không đối chiếu từng giá với bảng `products`.
  Quản trị viên kiểm tra khi xác nhận đơn. Hướng cải tiến: tạo đơn qua Cloud Function đọc giá từ máy chủ.
- Không có thanh toán online, không tích hợp đơn vị vận chuyển (giao nhận quản lý bằng trạng thái đơn).
- Bảng quản trị trên điện thoại phải cuộn ngang; quản trị viên nên dùng máy tính.
- Ảnh sản phẩm là ảnh minh họa SVG; chưa có chức năng tải ảnh lên.
- Không quản lý tồn kho.

## 9. Lịch sử phiên bản
| Phiên bản | Nội dung |
|---|---|
| v0.1 (tuần 2) | Trang danh mục đọc dữ liệu từ Firestore, triển khai Cloud Run lần đầu |
| v1.0 (tuần 3–4) | Luồng đặt hàng đầy đủ, quản trị đơn và sản phẩm, Rules phân quyền |
| v1.1 (tuần 5) | Sửa lỗi TC06 (báo lỗi tại ô nhập SĐT/địa chỉ); thêm thanh giỏ hàng cố định trên điện thoại sau dùng thử |
