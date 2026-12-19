# ChessCoach VN — Full-Stack Edition

Nền tảng phân tích lối chơi cờ vua từ **Chess.com Public Data API**, nâng cấp lên kiến trúc **Next.js 15 Full-Stack + TypeScript + PostgreSQL (Prisma) + Auth**.

Bản tĩnh ban đầu được lưu giữ trong thư mục [`legacy/`](./legacy) để tham khảo.

## Các nâng cấp chính ở Giai đoạn 1

1. **Kiến trúc Full-Stack chuyên nghiệp**
   - Next.js 15 (App Router) + TypeScript + Tailwind CSS.
   - Backend proxy `/api/chess/analyze` kèm cache TTL trên server, `User-Agent` chuẩn Chess.com API và retry/backoff khi gặp `429`/`5xx`.
   - Tách riêng lõi xử lý cờ vua thành các module rõ ràng trong `src/lib/chess/` (`types.ts`, `elo-tiers.ts`, `openings.ts`, `parser.ts`, `analytics.ts`, `chesscom-api.ts`).

2. **Phân hóa đánh giá theo bậc Elo (Elo-Tier Differentiated Evaluation)**
   - Cấu hình 5 bậc trình độ riêng biệt trong `src/lib/chess/elo-tiers.ts`:
     - `< 800` (Nền tảng)
     - `800 – 1499` (Phát triển)
     - `1500 – 1799` (Nâng cao)
     - `1800 – 1999` (Chuyên sâu)
     - `2000+` (Cao thủ)
   - Mỗi bậc có **ngưỡng cảnh báo riêng** (thua sớm `<20` nước, timeout, time trouble, lệch màu quân, tụt phong độ Tilt, mục tiêu Accuracy), **trọng số chấm điểm Radar 5 chiều riêng**, và **lộ trình luyện tập riêng**.
   - Có bộ chọn **So sánh chuẩn Elo** ngay trên giao diện để đối chiếu cùng 1 người chơi dưới tiêu chuẩn các bậc khác nhau.

3. **Đăng nhập / Đăng ký & Database PostgreSQL**
   - Prisma schema (`prisma/schema.prisma`): `User`, `Session`, `LinkedAccount`, `AnalysisReport`, `TrainingTask`.
   - Auth bảo mật với `bcryptjs` + JWT HTTP-only session cookie (`jose`) lưu phiên trong DB (`/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`).
   - Trang **Bảng điều khiển** (`/dashboard`) quản lý username Chess.com liên kết, mục tiêu Elo và lịch sử báo cáo đã lưu.

4. **Sẵn sàng lên Google (SEO)**
   - Dynamic metadata & Open Graph cho từng trang và trang chia sẻ `/player/[username]`.
   - `src/app/sitemap.ts` (`/sitemap.xml`) và `src/app/robots.ts` (`/robots.txt`).

## Chạy ở môi trường local

1. Cài dependencies:
   ```bash
   npm install
   ```
2. Cấu hình file `.env` (dựa trên `.env.example`):
   - `DATABASE_URL`: chuỗi kết nối PostgreSQL (Neon, Supabase hoặc PostgreSQL local).
   - `AUTH_SECRET`: chuỗi bí mật >= 32 ký tự.
   - `NEXT_PUBLIC_SITE_URL`: URL website (ví dụ `http://localhost:3000` khi dev).
3. Đồng bộ schema lên PostgreSQL:
   ```bash
   npm run db:generate
   npm run db:push
   ```
4. Chạy dev server:
   ```bash
   npm run dev
   ```

## Đưa website lên Google (Deploy Production)

1. Tạo PostgreSQL miễn phí trên **Neon** hoặc **Supabase**, lấy `DATABASE_URL`.
2. Đẩy code lên GitHub và import vào **Vercel**.
3. Khai báo biến môi trường trên Vercel: `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL` (domain thật của bạn).
4. Chạy `npx prisma db push` với `DATABASE_URL` production.
5. Vào **Google Search Console**, xác minh domain và gửi sitemap: `https://<domain-cua-ban>/sitemap.xml`.
