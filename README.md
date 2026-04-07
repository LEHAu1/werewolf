# 🐺 Ma Sói Online — Realtime Werewolf Game

> Trò chơi Ma Sói multiplayer realtime 100% WebSocket — hỗ trợ chơi qua Internet (production-ready)

## 📁 Project Structure

```
werewolf/
├── server/                  # Backend Node.js + Socket.io
│   ├── index.js             # Entry point (production-ready)
│   ├── constants.js         # Game constants
│   ├── .env.example         # Mẫu biến môi trường backend
│   ├── utils/shuffle.js     # Fisher-Yates shuffle
│   ├── services/
│   │   ├── roomService.js   # In-memory room store
│   │   └── gameService.js   # Game logic (pure functions)
│   └── handlers/
│       ├── roomHandler.js   # create_room, join_room
│       ├── gameHandler.js   # start_game, night/day loop
│       ├── nightHandler.js  # wolf_vote, seer_check, etc.
│       ├── dayHandler.js    # vote_player
│       └── chatHandler.js   # send_message (multi-channel)
│
└── client/                  # Frontend React + Vite
    ├── .env.example         # Mẫu biến môi trường frontend
    └── src/
        ├── socket.js        # Socket.io singleton (hỗ trợ VITE_BACKEND_URL)
        ├── store/gameStore.js # Zustand global state
        ├── pages/
        │   ├── HomePage.jsx    # Create/Join room
        │   ├── LobbyPage.jsx   # Waiting room
        │   └── GamePage.jsx    # Main game screen
        └── components/
            ├── RoleBadge.jsx
            ├── PlayerList.jsx
            ├── ChatBox.jsx
            ├── VotePanel.jsx
            ├── NightPanel.jsx
            ├── PhaseOverlay.jsx
            └── ResultModal.jsx
```

---

## 🚀 Chạy local (development)

### Yêu cầu
- Node.js 18+
- npm 9+

### 1. Cài dependencies

```bash
# Root (backend)
npm install

# Frontend
cd client && npm install
```

### 2. Chạy backend (Terminal 1)

```bash
npm run dev
# hoặc: node server/index.js
```

Server chạy tại: `http://localhost:3001`

### 3. Chạy frontend (Terminal 2)

```bash
cd client
npm run dev
```

Frontend chạy tại: `http://localhost:5173`

> Khi chạy local không cần set ENV gì thêm — backend mặc định cho phép `http://localhost:5173`, frontend mặc định kết nối relative URL (cùng server).

---

## ☁️ Deploy production

### Backend — Render / Railway

1. Push repo lên GitHub.
2. Tạo **Web Service** trên [Render](https://render.com) hoặc [Railway](https://railway.app), trỏ vào repo.
3. Cấu hình:
   - Build command: `npm install`
   - Start command: `npm start`
   - Runtime: Node
4. Thêm biến môi trường:

| Biến | Giá trị |
|------|---------|
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | `https://your-frontend.vercel.app` |
| `ADDITIONAL_ORIGINS` | *(tuỳ chọn)* thêm domain khác, cách nhau bằng dấu phẩy |

5. Deploy → Render/Railway cấp domain dạng `https://masoi-server.onrender.com`.

Kiểm tra backend hoạt động:
```
GET https://masoi-server.onrender.com/api/health
→ { "status": "ok", ... }
```

### Frontend — Vercel / Netlify

1. Import repo vào [Vercel](https://vercel.com) hoặc [Netlify](https://netlify.com), chọn thư mục `client` làm root.
2. Thêm biến môi trường:

| Biến | Giá trị |
|------|---------|
| `VITE_BACKEND_URL` | `https://masoi-server.onrender.com` |

3. Deploy.

> Quan trọng: cả frontend lẫn backend đều phải dùng **HTTPS** để WebSocket hoạt động (`wss://`).

---

## 🔌 CORS & Kết nối

Backend đọc danh sách origin được phép từ ENV:

```
FRONTEND_URL=https://your-frontend.vercel.app
ADDITIONAL_ORIGINS=https://preview.vercel.app,https://another-domain.com
```

Frontend kết nối qua `VITE_BACKEND_URL` (Vite env):

```js
// client/src/socket.js
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || '';
const socket = io(BACKEND_URL, { withCredentials: true, ... });
```

Nếu `VITE_BACKEND_URL` không được set, socket kết nối relative URL — phù hợp khi serve frontend từ cùng server backend.

---

## 🎮 Cách chơi

### Tạo phòng (Host)
1. Mở URL frontend
2. Chọn tab **"✨ Tạo phòng"**
3. Điền tên phòng, tên của bạn
4. Cấu hình số lượng mỗi role (tối thiểu 4 người)
5. Nhấn **"Tạo phòng"** → nhận mã phòng

### Mời bạn bè
- Chia sẻ URL frontend + mã phòng
- Hoặc chia sẻ link trực tiếp: `https://your-frontend.vercel.app/room/[MÃ_PHÒNG]`

### Trong game

| Phase | Ai làm gì |
|-------|-----------|
| **Đêm** | Wolf vote giết, Seer xem role, Witch dùng bình, Guard bảo vệ, Cupid ghép đôi (đêm 1) |
| **Ngày** | Tất cả chat, bỏ phiếu treo cổ 1 người |

---

## 🔌 Socket Events

| Event | Hướng | Mô tả |
|-------|-------|-------|
| `create_room` | Client→Server | Tạo phòng mới |
| `join_room` | Client→Server | Vào phòng |
| `start_game` | Client→Server | Bắt đầu game (host only) |
| `assign_role` | Server→Client | Nhận role bí mật |
| `night_started` | Server→All | Đêm bắt đầu |
| `wolf_vote` | Client→Server | Sói vote giết |
| `seer_check` | Client→Server | Tiên tri soi |
| `cupid_select` | Client→Server | Chọn cặp đôi |
| `witch_action` | Client→Server | Dùng bình |
| `guard_protect` | Client→Server | Bảo vệ |
| `day_started` | Server→All | Ngày bắt đầu + thông báo chết |
| `vote_player` | Client→Server | Bỏ phiếu treo cổ |
| `end_game` | Server→All | Kết thúc game |
| `send_message` | Client→Server | Gửi chat |
| `new_message` | Server→Clients | Nhận chat |

---

## 🎭 Roles

| Role | Icon | Khả năng |
|------|------|----------|
| Werewolf | 🐺 | Mỗi đêm cùng vote giết 1 người |
| Seer | 🔮 | Xem bản chất 1 người mỗi đêm |
| Witch | 🧙‍♀️ | 1 bình cứu + 1 bình độc (cả game) |
| Guard | 🛡️ | Bảo vệ 1 người khỏi sói mỗi đêm |
| Cupid | 💘 | Đêm đầu ghép 2 người thành tình nhân |
| Hunter | 🏹 | Khi chết kéo 1 người cùng chết |
| Villager | 👨‍🌾 | Vote ban ngày |

---

## 🏆 Điều kiện thắng

| Điều kiện | Người thắng |
|-----------|-------------|
| Tất cả Ma Sói chết | 🌾 Dân làng |
| Số Sói ≥ số Dân | 🐺 Ma Sói |
| 2 người cuối là tình nhân | 💕 Cặp đôi |

---

## 🔐 Bảo mật

- Server không bao giờ gửi toàn bộ roles xuống client
- Mỗi socket chỉ nhận data của chính nó
- Wolf chat chỉ gửi đến wolves
- Seer result chỉ gửi đến seer
- CORS chỉ cho phép đúng domain frontend (không dùng `*` trong production)
- Toàn bộ game logic validate ở server

---

## ⚙️ Config

Sửa `server/constants.js` để thay đổi:
- `PHASE_DURATION.NIGHT` — thời gian đêm (ms)
- `PHASE_DURATION.DAY` — thời gian ngày (ms)
- `MIN_PLAYERS` — số người tối thiểu
