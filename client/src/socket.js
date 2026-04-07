/**
 * Socket.io client singleton
 * Ensures only one connection throughout the app lifecycle
 */
import { io } from 'socket.io-client';

// Dùng env nếu có (Vite), fallback về relative URL (khi serve cùng server)
// hoặc localhost cho dev.
const BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL || '';

const socket = io(BACKEND_URL, {
  autoConnect: false, // Manual connect when needed
  reconnection: true,
  reconnectionDelay: 1000,
  reconnectionAttempts: 10,
  transports: ['websocket', 'polling'],
  withCredentials: true,
});

// Development logging
if (import.meta.env.DEV) {
  socket.onAny((event, ...args) => {
    console.log(`[Socket ←] ${event}`, args);
  });
  socket.onAnyOutgoing((event, ...args) => {
    console.log(`[Socket →] ${event}`, args);
  });
}

/**
 * Connect (if not already) then emit — fixes race condition on mobile
 * where socket.connect() is async but emit fires immediately after.
 * @param {string} event
 * @param {any} data
 * @param {Function} callback
 */
export function emitWhenConnected(event, data, callback) {
  if (socket.connected) {
    socket.emit(event, data, callback);
    return;
  }
  socket.once('connect', () => {
    socket.emit(event, data, callback);
  });
  socket.connect();
}

export default socket;
