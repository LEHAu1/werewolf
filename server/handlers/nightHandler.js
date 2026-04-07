/**
 * Night Handler — wolf_vote, seer_check, cupid_select, witch_action, guard_protect
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, ROLES, WOLF_ROLES, PHASES } = require('../constants');

/**
 * Register night action handlers
 */
function registerNightHandlers(socket, io) {
  // ─── Wolf Vote ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.WOLF_VOTE, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.phase !== PHASES.NIGHT) return callback?.({ success: false });

      const voter = roomService.getPlayer(room, socket.id);
      if (!voter || !voter.alive || !WOLF_ROLES.has(voter.role)) {
        return callback?.({ success: false, error: 'Không có quyền vote' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive || WOLF_ROLES.has(target.role)) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      room.nightActions.wolfVotes[socket.id] = targetId;

      // Broadcast current wolf votes to all wolves (without showing targets to others)
      const aliveWolves = roomService.getAlivePlayers(room).filter((p) => WOLF_ROLES.has(p.role));
      const voteCount = Object.keys(room.nightActions.wolfVotes).length;

      aliveWolves.forEach((wolf) => {
        io.to(wolf.socketId).emit(EVENTS.VOTE_UPDATE, {
          context: 'wolf_night',
          votes: room.nightActions.wolfVotes,
          votedCount: voteCount,
          totalWolves: aliveWolves.length,
        });
      });

      callback?.({ success: true });

      // Auto-resolve if all wolves voted
      if (voteCount >= aliveWolves.length) {
        const resolvedTarget = gameService.resolveWolfVotes(room.nightActions.wolfVotes, aliveWolves);
        room.nightActions.wolfTarget = resolvedTarget;
        aliveWolves.forEach((wolf) => {
          io.to(wolf.socketId).emit('wolf_vote_resolved', {
            targetId: resolvedTarget,
            targetName: resolvedTarget
              ? roomService.getPlayer(room, resolvedTarget)?.name
              : null,
          });
        });
      }
    } catch (err) {
      console.error('[Night] wolf_vote error:', err);
    }
  });

  // ─── Seer Check ───────────────────────────────────────────────────────────
  socket.on(EVENTS.SEER_CHECK, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.phase !== PHASES.NIGHT) return callback?.({ success: false });

      const seer = roomService.getPlayer(room, socket.id);
      if (!seer || !seer.alive || seer.role !== ROLES.SEER) {
        return callback?.({ success: false, error: 'Bạn không phải Tiên tri' });
      }

      if (room.nightActions.seerChecked) {
        return callback?.({ success: false, error: 'Đã dùng khả năng đêm nay' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive || target.id === seer.id) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      room.nightActions.seerChecked = true;

      const isWolf = WOLF_ROLES.has(target.role);
      socket.emit(EVENTS.SEER_RESULT, {
        targetId: target.id,
        targetName: target.name,
        role: target.role,
        isWolf,
      });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] seer_check error:', err);
    }
  });

  // ─── Cupid Select ─────────────────────────────────────────────────────────
  socket.on(EVENTS.CUPID_SELECT, (payload, callback) => {
    try {
      const { lover1Id, lover2Id } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.phase !== PHASES.NIGHT) return callback?.({ success: false });

      const cupid = roomService.getPlayer(room, socket.id);
      if (!cupid || !cupid.alive || cupid.role !== ROLES.CUPID) {
        return callback?.({ success: false, error: 'Bạn không phải Thần Tình Yêu' });
      }

      if (room.nightActions.cupidDone || room.lovers.length > 0) {
        return callback?.({ success: false, error: 'Thần Tình Yêu chỉ được chọn 1 lần' });
      }

      if (!lover1Id || !lover2Id || lover1Id === lover2Id) {
        return callback?.({ success: false, error: 'Chọn 2 người khác nhau' });
      }

      const l1 = roomService.getPlayer(room, lover1Id);
      const l2 = roomService.getPlayer(room, lover2Id);
      if (!l1?.alive || !l2?.alive) {
        return callback?.({ success: false, error: 'Người chơi không hợp lệ' });
      }

      room.lovers = [lover1Id, lover2Id];
      room.nightActions.cupidDone = true;

      // Notify the lovers about each other (privately)
      io.to(l1.socketId).emit('you_are_lovers', { partnerId: l2.id, partnerName: l2.name });
      io.to(l2.socketId).emit('you_are_lovers', { partnerId: l1.id, partnerName: l1.name });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] cupid_select error:', err);
    }
  });

  // ─── Witch Action ─────────────────────────────────────────────────────────
  socket.on(EVENTS.WITCH_ACTION, (payload, callback) => {
    try {
      const { action, targetId } = payload || {}; // action: 'save' | 'kill' | 'skip'
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.phase !== PHASES.NIGHT) return callback?.({ success: false });

      const witch = roomService.getPlayer(room, socket.id);
      if (!witch || !witch.alive || witch.role !== ROLES.WITCH) {
        return callback?.({ success: false, error: 'Bạn không phải Phù Thủy' });
      }

      if (action === 'save') {
        if (room.nightActions.witchSaved) {
          return callback?.({ success: false, error: 'Đã dùng bình cứu rồi' });
        }
        room.nightActions.witchSaved = true;
        callback?.({ success: true, action: 'saved' });
      } else if (action === 'kill') {
        if (room.nightActions.witchKilled) {
          return callback?.({ success: false, error: 'Đã dùng bình độc rồi' });
        }
        const target = roomService.getPlayer(room, targetId);
        if (!target?.alive) return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
        room.nightActions.witchKilled = true;
        room.nightActions.witchKillTarget = targetId;
        callback?.({ success: true, action: 'killed' });
      } else {
        // skip
        callback?.({ success: true, action: 'skipped' });
      }
    } catch (err) {
      console.error('[Night] witch_action error:', err);
    }
  });

  // ─── Guard Protect ────────────────────────────────────────────────────────
  socket.on(EVENTS.GUARD_PROTECT, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.phase !== PHASES.NIGHT) return callback?.({ success: false });

      const guard = roomService.getPlayer(room, socket.id);
      if (!guard || !guard.alive || guard.role !== ROLES.GUARD) {
        return callback?.({ success: false, error: 'Bạn không phải Bảo Vệ' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target?.alive) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      room.nightActions.guardProtected = targetId;
      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] guard_protect error:', err);
    }
  });
}

module.exports = { registerNightHandlers };
