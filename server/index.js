/**
 * Server Entry Point — Ma Sói Realtime Game
 * Express + Socket.io (Production Ready)
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const cors = require('cors');
const os = require('os');

const { registerRoomHandlers } = require('./handlers/roomHandler');
const { registerGameHandlers } = require('./handlers/gameHandler');
const { registerNightHandlers } = require('./handlers/nightHandler');
const { registerDayHandlers } = require('./handlers/dayHandler');
const { registerChatHandlers } = require('./handlers/chatHandler');
const { rooms } = require('./services/roomService');

// ─── Config từ ENV ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
const HOST = '0.0.0.0';

// Domain frontend thực tế (VD: https://your-frontend.vercel.app)
// Nếu chưa set ENV thì fallback về localhost cho dev.
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const ADDITIONAL_ORIGINS = process.env.ADDITIONAL_ORIGINS
  ? process.env.ADDITIONAL_ORIGINS.split(',').map((o) => o.trim())
  : [];
const allowedOrigins = [FRONTEND_URL, ...ADDITIONAL_ORIGINS].filter(Boolean);

// ─── App Setup ────────────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);

// Socket.io với CORS phù hợp production
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  }),
);
app.use(express.json());

// ─── REST API ─────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    rooms: rooms.size,
    time: new Date().toISOString(),
    env: process.env.NODE_ENV || 'development',
  });
});

app.get('/api/room/:roomId', (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) return res.status(404).json({ error: 'Phòng không tồn tại' });
  res.json({
    id: room.id,
    name: room.name,
    phase: room.phase,
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
  });
});

// ─── Serve React build (tuỳ chọn) ────────────────────────────────────────────
const clientBuildPath = path.join(__dirname, '../client/dist');
app.use(express.static(clientBuildPath));

// Express 5 dùng pattern '/*' thay cho '{*splat}'
app.get('/*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(clientBuildPath, 'index.html'), (err) => {
    if (err) {
      res.status(200).json({ message: 'Client running separately in dev mode' });
    }
  });
});

// ─── Socket.io Connection Handler ────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[Socket] Connected: ${socket.id}`);

  registerRoomHandlers(socket, io);
  registerGameHandlers(socket, io);
  registerNightHandlers(socket, io);
  registerDayHandlers(socket, io);
  registerChatHandlers(socket, io);

  socket.on('disconnect', (reason) => {
    console.log(`[Socket] Disconnected: ${socket.id} — ${reason}`);
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
server.listen(PORT, HOST, () => {
  const networkInterfaces = os.networkInterfaces();
  const localIp = Object.values(networkInterfaces)
    .flat()
    .find((iface) => iface.family === 'IPv4' && !iface.internal)?.address;

  console.log('\n🐺 Ma Sói Game Server Running!');
  console.log(`   Local:   http://localhost:${PORT}`);
  if (localIp) {
    console.log(`   Network: http://${localIp}:${PORT}`);
  }
  console.log(`   FRONTEND_URL allowed: ${allowedOrigins.join(', ')}`);
  console.log('\nReady for connections...\n');
});

module.exports = { app, server, io };
