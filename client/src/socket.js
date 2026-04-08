/**
 * Socket.io client singleton
 * Ensures only one connection throughout the app lifecycle
 *
 * Optimizations:
 *   - autoConnect: false — kết nối thủ công khi cần
 *   - Idempotency guard: tránh duplicate event handler khi component re-mount
 *   - Reconnect: tự động rejoin room + request sync_state
 *   - Timer: dùng endsAt timestamp thay vì countdown từ server
 */
import { io } from 'socket.io-client';
import useGameStore from './store/gameStore';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || '';

const socket = io(BACKEND_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,  // cap delay tối đa 5s
  reconnectionAttempts: 10,
  transports: ['websocket', 'polling'],
  withCredentials: true,
});

// ─── Idempotency guard ────────────────────────────────────────────────────────
// Tránh đăng ký cùng 1 listener nhiều lần khi component re-mount
const _registeredListeners = new Set();

/**
 * Đăng ký listener một lần duy nhất — safe khi gọi nhiều lần
 * @param {string} event
 * @param {Function} handler
 */
export function onOnce(event, handler) {
  const key = `${event}:${handler.name || handler.toString().slice(0, 40)}`;
  if (_registeredListeners.has(key)) return;
  _registeredListeners.add(key);
  socket.on(event, handler);
}

/**
 * Hủy listener và xóa khỏi guard
 */
export function offListener(event, handler) {
  const key = `${event}:${handler.name || handler.toString().slice(0, 40)}`;
  _registeredListeners.delete(key);
  socket.off(event, handler);
}

// ─── Auto-rejoin on reconnect ─────────────────────────────────────────────────
// Khi socket reconnect, tự động rejoin room nếu có thông tin lưu trong sessionStorage
socket.on('connect', () => {
  const saved = getSavedSession();
  if (!saved) return;

  // Rejoin với tên cũ — server sẽ nhận ra và gửi room_state
  socket.emit('join_room', { roomId: saved.roomId, playerName: saved.playerName },
    (res) => {
      if (!res?.success) {
        clearSavedSession();
      }
    }
  );
});

socket.on('disconnect', (reason) => {
  // 'io server disconnect' = server chủ động ngắt → không reconnect
  if (reason === 'io server disconnect') {
    clearSavedSession();
  }
});

// ─── Global State Sync ────────────────────────────────────────────────────────
// SINGLE SOURCE OF TRUTH: Toàn bộ state game từ server
socket.on('room_state', (data) => {
  useGameStore.getState().syncRoomState(data);
});

// ─── Session persistence ──────────────────────────────────────────────────────
export function saveSession(roomId, playerName) {
  try {
    sessionStorage.setItem('masoi_session', JSON.stringify({ roomId, playerName }));
  } catch (_) { /* ignore */ }
}

export function clearSavedSession() {
  try { sessionStorage.removeItem('masoi_session'); } catch (_) { /* ignore */ }
}

function getSavedSession() {
  try {
    const raw = sessionStorage.getItem('masoi_session');
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

// ─── Phase timer helper ───────────────────────────────────────────────────────
/**
 * Tính remaining seconds từ endsAt timestamp (server gửi 1 lần)
 * Client tự chạy countdown local — không phụ thuộc server emit mỗi giây
 *
 * @param {number} endsAt - epoch ms
 * @param {Function} onTick - (remaining: number) => void
 * @param {Function} onEnd - () => void
 * @returns {Function} cancel — gọi để dừng timer
 */
export function startLocalTimer(endsAt, onTick, onEnd) {
  let rafId;

  function tick() {
    const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
    onTick(remaining);
    if (remaining <= 0) {
      onEnd?.();
      return;
    }
    // Dùng setTimeout thay vì rAF để không bị throttle khi tab ẩn
    rafId = setTimeout(tick, 500);
  }

  tick();
  return () => clearTimeout(rafId);
}

// ─── emitWhenConnected ────────────────────────────────────────────────────────
/**
 * Connect (nếu chưa) rồi emit — fix race condition trên mobile
 */
export function emitWhenConnected(event, data, callback) {
  if (socket.connected) {
    socket.emit(event, data, callback);
    return;
  }
  socket.once('connect', () => socket.emit(event, data, callback));
  socket.connect();
}

// ─── Dev logging ──────────────────────────────────────────────────────────────
if (import.meta.env.DEV) {
  socket.onAny((event, ...args) => console.log(`[Socket ←] ${event}`, args));
  socket.onAnyOutgoing((event, ...args) => console.log(`[Socket →] ${event}`, args));
}

export default socket;
