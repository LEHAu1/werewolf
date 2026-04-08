/**
 * Day Handler — vote_player, hunter_target, chief_transfer
 *
 * BUG FIXES:
 *   BUG-09: hunter_target advance round khi hunter fired từ resolveDay context
 *   BUG-10: Lover chain dùng Set để chặn double-kill
 *   BUG-12: voterMap không broadcast toàn bộ cho phòng (information leak)
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, PHASES, ROLES, PHASE_DURATION } = require('../constants');
const guard = require('../utils/actionGuard');

function registerDayHandlers(socket, io) {

  // ─── Vote Player ──────────────────────────────────────────────────────────
  socket.on(EVENTS.VOTE_PLAYER, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room || room.subPhase !== PHASES.DAY_VOTING) {
        return callback?.({ success: false, error: 'Chưa đến giai đoạn bỏ phiếu' });
      }

      const voter = roomService.getPlayer(room, socket.id);
      if (!voter || !voter.alive) {
        return callback?.({ success: false, error: 'Người chết không thể vote' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      if (targetId === socket.id) {
        return callback?.({ success: false, error: 'Không thể vote bản thân' });
      }

      room.dayVotes[socket.id] = targetId;

      const alivePlayers = roomService.getAlivePlayers(room);
      const voteSummary = buildVoteSummary(room.dayVotes, alivePlayers, room.chiefId);

      // BUG-12 FIX: Chỉ broadcast summary (không lộ ai vote ai)
      // voterMap đã bị xóa — privacy: mỗi người chỉ biết vote của bản thân
      io.to(roomId).emit(EVENTS.VOTE_UPDATE, {
        context: 'day_vote',
        summary: voteSummary,
        totalVoters: alivePlayers.length,
        votedCount: Object.keys(room.dayVotes).length,
      });

      // Gửi riêng cho voter biết họ đã vote ai (chỉ mình họ thấy)
      socket.emit(EVENTS.VOTE_UPDATE, {
        context: 'day_vote_mine',
        myVote: targetId,
      });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Day] vote_player error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });

  // ─── Vote Mayor ──────────────────────────────────────────────────────────
  socket.on('vote_mayor', (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room || room.subPhase !== PHASES.DAY_MAYOR_VOTING) {
        return callback?.({ success: false, error: 'Chưa đến giai đoạn bầu Trưởng Làng' });
      }

      const voter = roomService.getPlayer(room, socket.id);
      if (!voter || !voter.alive) return callback?.({ success: false });

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive) return callback?.({ success: false });

      room.mayorVotes[socket.id] = targetId;

      io.to(roomId).emit('mayor_vote_update', {
        votedCount: Object.keys(room.mayorVotes).length,
        totalVoters: roomService.getAlivePlayers(room).length
      });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Day] vote_mayor error:', err);
    }
  });

  // ─── Hunter Target (death trigger) ───────────────────────────────────────
  // Hunter chết → bắn 1 người theo. Gọi độc lập khi hunter đã chết.
  socket.on(EVENTS.HUNTER_TARGET, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room) return callback?.({ success: false, error: 'Phòng không tồn tại' });

      const hunter = roomService.getPlayer(room, socket.id);
      if (!hunter || hunter.role !== ROLES.HUNTER || room.hunterPending !== hunter.id) {
        return callback?.({ success: false, error: 'Không có quyền thực hiện' });
      }

      // Guard: ngăn hunter bắn 2 lần (double-click hoặc network retry)
      if (!guard.acquire(room, `hunter_shot_${hunter.id}`)) {
        return callback?.({ success: false, error: 'Đã thực hiện rồi' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive) {
        guard.release(room, `hunter_shot_${hunter.id}`);
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      // BUG-09 FIX: Clear hunter timeout vì hunter đã bắn đúng giờ
      if (room.timers.hunterTimeout) {
        clearTimeout(room.timers.hunterTimeout);
        room.timers.hunterTimeout = null;
      }

      room.hunterPending = null;
      target.alive = false;

      io.to(roomId).emit('hunter_shot', {
        hunterId: hunter.id,
        hunterName: hunter.name,
        targetId: target.id,
        targetName: target.name,
        targetRole: target.role,
      });

      // BUG-10 FIX: Lover chain — dùng Set deadNow để tránh double-kill/double-emit
      handleLoverChain(io, room, roomId, target.id);

      callback?.({ success: true });

      // Check win sau khi hunter bắn + lover chain có thể đã ảnh hưởng
      const win = gameService.checkWinCondition(room);
      if (win) {
        setTimeout(() => endGame(io, room, win), 1500);
        return;
      }

      // Với hệ thống Phase Engine mới, Hunter bắn xong game sẽ tự động tiếp tục
      // hoặc chờ timeout của phase hiện tại (nếu hunter bắn sớm).
      // Win check đã có ở trên.
    } catch (err) {
      console.error('[Day] hunter_target error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });

  // ─── Village Chief Transfer ───────────────────────────────────────────────
  socket.on(EVENTS.CHIEF_TRANSFER, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room) return callback?.({ success: false, error: 'Phòng không tồn tại' });

      const chief = roomService.getPlayer(room, socket.id);
      if (!chief || !chief.isMayor) {
        return callback?.({ success: false, error: 'Bạn không phải Trưởng Làng' });
      }
      if (chief.alive) {
        return callback?.({ success: false, error: 'Trưởng Làng chưa chết' });
      }

      // Guard: ngăn transfer 2 lần
      if (!guard.acquire(room, 'chief_transfer')) {
        return callback?.({ success: false, error: 'Đã chuyển quyền rồi' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive) {
        guard.release(room, 'chief_transfer');
        return callback?.({ success: false, error: 'Người nhận quyền không hợp lệ' });
      }

      // Transfer: player mới nhận chức Mayor
      chief.isMayor = false;
      target.isMayor = true;

      // Xóa succession timer nếu có (Mayor đã truyền chức thành công)
      if (room.timers.mayorSuccession) {
        clearTimeout(room.timers.mayorSuccession);
        room.timers.mayorSuccession = null;
      }

      io.to(roomId).emit('chief_transferred', {
        fromId: chief.id,
        fromName: chief.name,
        toId: target.id,
        toName: target.name,
      });

      // Advance game loop sau khi truyền chức xong
      const { nextPhase } = require('./gameHandler');
      setTimeout(() => nextPhase(io, room), 2000);

      callback?.({ success: true });
    } catch (err) {
      console.error('[Day] chief_transfer error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * BUG-10 FIX: Lover chain với idempotency guard
 * Dùng Set deadInChain để chặn:
 *   - Double-kill nếu cả 2 tình nhân chết cùng lúc
 *   - Double-emit 'lover_died'
 *
 * @param {SocketIO.Server} io
 * @param {Room} room
 * @param {string} roomId
 * @param {string} diedPlayerId - người vừa chết gây trigger chain
 */
function handleLoverChain(io, room, roomId, diedPlayerId) {
  if (!room.lovers.includes(diedPlayerId)) return;

  const otherId = room.lovers.find((id) => id !== diedPlayerId);
  if (!otherId) return;

  const other = roomService.getPlayer(room, otherId);
  // BUG-10: Check alive trước để tránh double-kill và double-emit
  if (!other || !other.alive) return;

  other.alive = false;

  const died = roomService.getPlayer(room, diedPlayerId);
  io.to(roomId).emit('lover_died', {
    died: { id: other.id, name: other.name, role: other.role },
    reason: `${died?.name || 'Tình nhân'} chết, ${other.name} cũng qua đời vì tình yêu...`,
  });
}

/**
 * Build vote tally — Village Chief counts as 2 votes
 */
function buildVoteSummary(votes, alivePlayers) {
  const tally = {};
  const aliveIds = new Set(alivePlayers.map((p) => p.id));
  const playerMap = Object.fromEntries(alivePlayers.map((p) => [p.id, p.name]));

  for (const [voterId, targetId] of Object.entries(votes)) {
    if (!aliveIds.has(targetId)) continue;
    const voter = alivePlayers.find(p => p.id === voterId);
    const weight = voter?.isMayor ? 2 : 1;
    if (!tally[targetId]) tally[targetId] = { name: playerMap[targetId], count: 0 };
    tally[targetId].count += weight;
  }

  return Object.entries(tally)
    .map(([id, { name, count }]) => ({ id, name, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * endGame helper — lazy-import để tránh circular dependency với gameHandler
 */
function endGame(io, room, winCondition) {
  const { endGame: _endGame } = require('./gameHandler');
  _endGame(io, room, winCondition);
}

module.exports = { registerDayHandlers, buildVoteSummary, handleLoverChain };
