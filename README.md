# Song Đấu

Game đấu bài hai người chạy trên trình duyệt, theo luật thời Fusion và Synchro. Game do người hâm mộ tự làm, không chính thức và không liên quan đến Konami. Không dùng tranh, khung bài hay logo gốc.

- Trang chơi: `index.html` (một file duy nhất, không cần cài gì).
- Người tạo phòng gửi link mời; bạn bè mở link là vào phòng, không cần tài khoản.
- Ván đấu chạy trên máy của chủ phòng, nên chủ phòng cần giữ trang mở. Tin nhắn giữa hai máy được mã hóa bằng khóa nằm trong link mời và đi qua các máy chuyển tiếp MQTT công cộng.

Dành cho người sửa mã: `src/` là luật chơi, bài và giao diện; `art/` là hình vẽ; `node tools/build.mjs` ghép tất cả thành `dist/index.html`; `node tools/sim.mjs 50` cho máy đấu với máy.
