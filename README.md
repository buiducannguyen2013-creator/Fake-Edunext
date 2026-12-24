# Web học Toán 8 (KNTT)
Không cần cài gì trên máy.

## 1. Supabase (trang web, dự án lvoprdyfrlsrbltnakqp)
1. Authentication > Sign In / Providers: bật **Anonymous sign-ins**.
2. SQL Editor: dán toàn bộ `supabase/schema.sql`, Run (một lần).
3. Edge Functions > Deploy a new function > Via Editor: đặt tên `tutor`, dán `supabase/functions/tutor/index.ts`, Deploy. Trong cài đặt function, tắt "Verify JWT" (function tự kiểm tra người dùng).
4. Edge Functions > Secrets: thêm `GEMINI_API_KEY` (thay API KEY HERE bằng key thật, chỉ nhập ở đây) và `GEMINI_MODEL` = `gemini-3.5-flash-lite`.

## 2. GitHub
1. Tạo repository, giải nén zip, tải **toàn bộ nội dung bên trong** thư mục `toan8` lên nhánh `main` (gồm cả thư mục ẩn `.github`; trên Windows bật "Hidden items").
2. Settings > Pages > Source: **GitHub Actions**.
3. Tab Actions > Deploy > Run workflow. Xong sẽ có địa chỉ web.

## Dùng dòng lệnh (không bắt buộc)
    npx supabase login
    npx supabase link --project-ref lvoprdyfrlsrbltnakqp
    npx supabase functions deploy tutor

## Lưu ý
- Publishable key được phép công khai. KHÔNG đưa Gemini key, secret key hay mật khẩu database lên GitHub.
