# FreeQuiz

Ứng dụng tạo và làm quiz (trắc nghiệm, đúng/sai, trả lời ngắn) chạy được theo 3 kiểu:
- **Electron** (app desktop)
- **Cloudflare Workers** (web deploy)
- **Web local** (Node dev server)

Dữ liệu quiz, người dùng và yêu thích được lưu thật trên **Turso** qua API `/api/*`. Token Turso chỉ nằm ở phía server (`src/`), không đưa vào file tĩnh `public/`.

## Cấu trúc

- `public/` — giao diện web (HTML/CSS/JS), dùng chung cho cả 3 chế độ
- `src/libsql.mjs` — client Turso dùng `fetch` (chạy được cả Worker lẫn Node)
- `src/api.mjs` — API dùng chung: auth, quiz, yêu thích
- `src/samples.mjs` — bộ quiz mẫu được seed vào DB lần đầu
- `scripts/dev-server.mjs` — server local (static + API), Electron cũng dùng server này
- `src/worker.js` — Cloudflare Worker (static + API)
- `wrangler.jsonc` — cấu hình deploy Cloudflare
- `.env.local` — `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (local dev; **không commit**)

## Chạy web local (có Turso)

```bash
npm install
npm run web
```
Mở: http://localhost:8765

Wrangler và `scripts/dev-server.mjs` tự đọc `.env.local`, nên không cần export biến thủ công.

## Chạy Electron

```bash
npm install
npm run start
```
Electron khởi động một local server ẩn trong main process rồi tải `http://127.0.0.1:<port>` — nhờ đó dùng chung API Turso.

## Chạy Cloudflare Workers (local/dev)

```bash
npm install
npm run dev:worker
```

Wrangler đọc `.env.local` cho môi trường dev.

## Deploy lên Cloudflare Workers

Cần set secrets trên Cloudflare (không đẩy token lên repo):

```bash
npx wrangler login
npx wrangler secret put TURSO_DATABASE_URL
npx wrangler secret put TURSO_AUTH_TOKEN
npm run deploy
```

## Tài khoản & phân quyền

- **Khách**: xem + tạo quiz (quiz tạo trong phiên hiện tại).
- **Người dùng**: đăng ký bằng email → nhập mã xác thực demo (API trả mã trực tiếp vì chưa có dịch vụ gửi email), sau đó xem + tạo + yêu thích.
- **Quản trị viên**: `admin` / `admin123` (được seed tự động), xem + tạo + xóa mọi quiz.

## Import/export

Định dạng JSON `freequiz-v1`; có thể tải file mẫu trong trang "Tạo Quiz". Ảnh dùng URL hoặc chuỗi `data:image/...`.
