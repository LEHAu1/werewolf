/**
 * ActionGuard — Per-room idempotency guard cho các action one-shot
 *
 * Tại sao cần:
 *   Node.js single-threaded nên không có true race condition.
 *   Nhưng vẫn có "logical race" khi:
 *     1. Client double-submit (retry, double-click, network glitch)
 *     2. Timer fire + manual trigger cùng tick event loop
 *     3. Phase transition chưa commit nhưng action mới đã arrive
 *
 * Giải pháp: flag-based guard gắn vào room object.
 *   - Không dùng async lock (không cần — không có await trong handlers)
 *   - Không dùng queue (overkill cho single-threaded)
 *   - Chỉ cần: check-then-set trong cùng 1 synchronous block
 *
 * Pattern:
 *   if (!guard.acquire(room, 'action_name')) return callback({ error: 'duplicate' });
 *   // ... xử lý ...
 *   guard.release(room, 'action_name'); // nếu action có thể lặp lại
 *   // hoặc không release nếu one-shot
 */

/**
 * Acquire một action lock trên room.
 * @param {object} room
 * @param {string} key - tên action, ví dụ 'resolve_day', 'start_game'
 * @returns {boolean} true nếu acquire thành công, false nếu đã bị lock
 */
function acquire(room, key) {
  if (!room._locks) room._locks = {};
  if (room._locks[key]) return false;
  room._locks[key] = true;
  return true;
}

/**
 * Release lock — dùng cho action có thể lặp lại (ví dụ vote)
 */
function release(room, key) {
  if (room._locks) delete room._locks[key];
}

/**
 * Check không acquire — chỉ kiểm tra
 */
function isLocked(room, key) {
  return !!(room._locks?.[key]);
}

/**
 * Clear tất cả lock của room (dùng khi reset phase)
 */
function clearAll(room) {
  room._locks = {};
}

module.exports = { acquire, release, isLocked, clearAll };
