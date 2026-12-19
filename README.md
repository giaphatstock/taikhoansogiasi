# HỆ THỐNG TÀI KHOẢN SỐ GIÁ SỈ

Nền tảng thương mại điện tử bán tài khoản số, phần mềm bản quyền, AI & giải trí chuẩn Enterprise (Next.js 16, React 19, TypeScript strict, Tailwind CSS v4, Supabase, Vercel, VietQR, PDF/Excel Báo giá, Telegram Admin Bot Webhook).

- **Production URL:** https://taikhoansogiasi.vercel.app
- **Hỗ trợ Zalo:** [0764894250](https://zalo.me/0764894250)

---

## Tính năng chính

- **Storefront tốc độ cao:** Tìm kiếm realtime có debounce, giỏ hàng slide-over, Flash Sale đếm ngược, chọn gói biến thể cập nhật giá & % tiết kiệm tức thì, Responsive 100%.
- **Thanh toán VietQR & Ticket tự động:** Tạo mã Ticket `TK-YYYYMMDD-XXXX`, mã QR ngân hàng động (`img.vietqr.io`), copy nhanh STK/Số tiền/Nội dung CK, xác nhận chuyển khoản bắn cảnh báo Telegram tức thì, cam kết xử lý 24h & liên hệ Zalo `0764894250`.
- **Tra cứu đơn hàng:** Khách tra cứu bằng `Mã Ticket + Email` hoặc xem lịch sử đơn nếu đã đăng nhập.
- **Admin Panel (`/admin`) & RBAC (`super_admin`, `admin`, `staff`, `customer`):**
  - Dashboard doanh thu + biểu đồ 7 ngày.
  - Quản lý Sản phẩm & **Cập nhật giá nhanh hàng loạt (Inline / Bulk Price Update)** + upload ảnh lên Supabase Storage.
  - Quản lý Ticket Đơn hàng (lọc, đổi trạng thái, ghi chú nội bộ).
  - **Hệ thống Báo giá / Hóa đơn:** Chia sẻ Link Web đẹp (`/bao-gia/[quote_code]`), xuất **PDF** (`pdf-lib` nhúng font **Be Vietnam Pro** đầy đủ tiếng Việt có dấu), xuất **Excel (.xlsx)** (`exceljs`).
  - Phân quyền tài khoản & cài đặt VietQR / Thông tin công ty.
- **Telegram Admin Bot (Webhook):** Whitelist `TELEGRAM_ADMIN_IDS`, xác thực `X-Telegram-Bot-Api-Secret-Token`, nhận thông báo đơn mới kèm nút xử lý nhanh, tạo báo giá nhanh `/baogia` (gửi trực tiếp PDF/Excel/Link Web), tìm & sửa giá/tồn kho `/tim`, `/setgia`.

---

## 1. Thiết lập Supabase (Database, Storage, Auth)

### Bước 1: Chạy Migration & Seed Data
**Cách A — Qua Supabase CLI:**
```bash
supabase login
supabase init
supabase link --project-ref ccuqxjfaazcuwtaiadze
supabase db push
supabase db query -f supabase/seed.sql
```

**Cách B — Qua Supabase Dashboard (SQL Editor):**
1. Mở [Supabase Dashboard](https://supabase.com/dashboard/project/ccuqxjfaazcuwtaiadze) → **SQL Editor**.
2. Chạy toàn bộ nội dung file `supabase/migrations/001_init.sql`.
3. Chạy tiếp toàn bộ nội dung file `supabase/seed.sql`.

### Bước 2: Cấu hình Authentication (Email & Password)
- Hệ thống hiện dùng **Email + Mật khẩu** (nút Google & Facebook hiển thị trạng thái *Coming Soon*).
- Vào **Authentication → Providers → Email**: tắt **Confirm email** nếu bạn muốn tài khoản đăng ký xong đăng nhập và truy cập `/admin` ngay lập tức.
- Vào **Authentication → URL Configuration**: đặt **Site URL** là `https://taikhoansogiasi.vercel.app` và thêm vào **Redirect URLs**.

### Bước 3: Nâng quyền tài khoản đầu tiên lên `super_admin`
Sau khi đăng ký tài khoản tại `/dang-ky`, mở **SQL Editor** trên Supabase và chạy câu lệnh sau (thay bằng email của bạn):

```sql
UPDATE public.profiles SET role = 'super_admin' WHERE email = 'email_cua_ban@gmail.com';
```

Sau đó đăng xuất / tải lại trang để truy cập `/admin`.

---

## 2. Cấu hình Biến môi trường (`.env.local` & Vercel)

Sao chép `.env.example` thành `.env.local` và điền đầy đủ:

| Biến | Mô tả |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ccuqxjfaazcuwtaiadze.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key từ Supabase |
| `NEXT_PUBLIC_SITE_URL` | Domain production (VD: `https://taikhoansogiasi.vercel.app`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Bắt buộc trên server** (lấy tại Supabase → Settings → API Keys → `service_role`) |
| `TELEGRAM_BOT_TOKEN` | Token bot từ `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | Chuỗi bí mật tự tạo (VD: 32 ký tự ngẫu nhiên) |
| `TELEGRAM_ADMIN_IDS` | Telegram User ID của Admin, phân tách bằng dấu phẩy (lấy qua `@userinfobot`) |

> **Quan trọng:** Thêm đầy đủ các biến trên vào **Vercel Dashboard → Project Settings → Environment Variables** rồi Redeploy.

---

## 3. Kích hoạt Telegram Bot Webhook

Sau khi đã điền 3 biến Telegram trên Vercel và deploy thành công, chạy lệnh sau để đăng ký Webhook (thay `<BOT_TOKEN>` và `<WEBHOOK_SECRET>`):

```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://taikhoansogiasi.vercel.app/api/telegram/webhook",
    "secret_token": "<WEBHOOK_SECRET>"
  }'
```

Kiểm tra trạng thái webhook:
```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo"
```

---

## 4. Chạy Local Development

Yêu cầu **Node.js >= 24**:

```bash
npm install
npm run dev
```

Kiểm tra chất lượng code trước khi deploy:
```bash
npm run check
```
