# Song Đấu

Game đấu bài hai người chạy trên trình duyệt, theo luật thời Fusion và Synchro. Game do người hâm mộ tự làm, không chính thức và không liên quan đến Konami. Không dùng tranh, khung bài hay logo gốc.

- Trang chơi: `index.html` (một file duy nhất, không cần cài gì).
- Người tạo phòng gửi link mời; bạn bè mở link là vào phòng, không cần tài khoản.
- Ván đấu chạy trên máy của chủ phòng, nên chủ phòng cần giữ trang mở. Tin nhắn giữa hai máy được mã hóa bằng khóa nằm trong link mời và đi qua các máy chuyển tiếp MQTT công cộng.

Dành cho người sửa mã: `src/` là luật chơi, bài và giao diện; `art/` là hình vẽ; `node tools/build.mjs` ghép tất cả thành `dist/index.html`; `node tools/sim.mjs 50` cho máy đấu với máy.

## Tỷ lệ thắng khi máy đấu với máy

28.000 ván, mỗi cặp 1.000 ván, đổi lượt đi trước. Người thật chơi sẽ khác, đây chỉ là số tham khảo.

| Bộ bài | Tỷ lệ thắng |
|---|---|
| Blue-Eyes White Dragon | 50,5% |
| Dark Magician | 50,0% |
| Red-Eyes Black Dragon | 50,1% |
| Elemental HERO | 48,9% |
| Cyber Dragon | 50,9% |
| Junk Warrior & Stardust Dragon | 48,2% |
| Red Dragon Archfiend | 51,9% |
| Blackwing | 49,5% |
