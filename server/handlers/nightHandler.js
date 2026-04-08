/**
 * Night Handler — wolf_vote, seer_check, cupid_select, witch_action, guard_protect, swap_roles
 *
 * BUG FIXES:
 *   BUG-03: Seer không còn double-inform (chỉ emit qua socket event, không trả result trong callback)
 *   BUG-04: Thêm alias 'seer_investigate' → seer_check logic
 *   BUG-05: Thêm 'witch_save', 'witch_kill', 'witch_skip' → witch_action logic
 *   BUG-06: Thêm 'cupid_link' với {loverIds} → cupid_select logic
 *   BUG-07: Emit witch_turn khi wolf votes resolve thay vì setTimeout cố định
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, ROLES, WOLF_ROLES, PHASES } = require('../constants');
const guard = require('../utils/actionGuard');

function registerNightHandlers(socket, io) {

  // ─── Wolf Vote ─────────────────────────────────────────────────────────────
  socket.on(EVENTS.WOLF_VOTE, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_WOLF) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Ma Sói' });
      }

      const voter = roomService.getPlayer(room, socket.id);
      if (!voter || !voter.alive || !WOLF_ROLES.has(voter.role)) {
        return callback?.({ success: false, error: 'Không có quyền vote' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive || WOLF_ROLES.has(target.role)) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      room.nightActions.wolfVotes[socket.id] = targetId;

      const aliveWolves = roomService.getAlivePlayers(room).filter((p) => WOLF_ROLES.has(p.role));
      const voteCount = Object.keys(room.nightActions.wolfVotes).length;

      // Broadcast vote update chỉ cho sói
      aliveWolves.forEach((wolf) => {
        io.to(wolf.socketId).emit(EVENTS.VOTE_UPDATE, {
          context: 'wolf_night',
          votes: room.nightActions.wolfVotes,
          votedCount: voteCount,
          totalWolves: aliveWolves.length,
        });
      });

      callback?.({ success: true });

      // Khi tất cả sói đã vote → resolve target
      if (voteCount >= aliveWolves.length) {
        const resolvedTarget = gameService.resolveWolfVotes(room.nightActions.wolfVotes, aliveWolves);
        room.nightActions.wolfTarget = resolvedTarget;

        aliveWolves.forEach((wolf) => {
          io.to(wolf.socketId).emit('wolf_vote_resolved', {
            targetId: resolvedTarget,
            targetName: resolvedTarget ? roomService.getPlayer(room, resolvedTarget)?.name : null,
          });
        });

        // Với mô hình Sequential Phase mới, ta không gọi emitWitchTurnIfNeeded ở đây.
        // Engine (nextPhase) sẽ tự động chuyển sang SEER -> GUARD -> WITCH.
      }
    } catch (err) {
      console.error('[Night] wolf_vote error:', err);
    }
  });

  // ─── Seer Check ───────────────────────────────────────────────────────────
  // BUG-03 FIX: Kết quả chỉ gửi qua socket.emit(SEER_RESULT), không trả trong callback
  // BUG-04 FIX: Hỗ trợ cả 'seer_check' (server-side) lẫn 'seer_investigate' (client alias)
  const handleSeerCheck = (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_SEER) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Tiên Tri' });
      }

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

      // Gửi kết quả qua event — GamePage.jsx đã có socket.on('seer_result', ...)
      socket.emit(EVENTS.SEER_RESULT, {
        targetId: target.id,
        targetName: target.name,
        role: target.role,  // BUG-03: Tiên tri chỉ biết sói/không sói, nhưng gửi role thực
        isWolf,             // client hiển thị isWolf, không hiển thị role cụ thể
      });

      // Callback chỉ báo success/fail, không lặp lại result
      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] seer_check error:', err);
    }
  };

  socket.on(EVENTS.SEER_CHECK, handleSeerCheck);
  socket.on('seer_investigate', handleSeerCheck); // BUG-04: alias cho client cũ

  // ─── Cupid Select ─────────────────────────────────────────────────────────
  // BUG-06 FIX: Hỗ trợ cả payload {lover1Id, lover2Id} lẫn {loverIds: [id1, id2]}
  const handleCupidSelect = (payload, callback) => {
    try {
      // Normalize payload
      let lover1Id = payload?.lover1Id;
      let lover2Id = payload?.lover2Id;
      if (!lover1Id && Array.isArray(payload?.loverIds) && payload.loverIds.length === 2) {
        [lover1Id, lover2Id] = payload.loverIds;
      }

      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_CUPID) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Thần Tình Yêu' });
      }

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
      // Không cho ghép 2 Sói — quá OP
      if (WOLF_ROLES.has(l1.role) && WOLF_ROLES.has(l2.role)) {
        return callback?.({ success: false, error: 'Không thể ghép 2 Ma Sói thành tình nhân' });
      }

      room.lovers = [lover1Id, lover2Id];
      room.nightActions.cupidDone = true;

      // Cập nhật thuộc tính trên player object để dễ quản lý & sync
      l1.isLover = true;
      l1.loverId = l2.id;
      l2.isLover = true;
      l2.loverId = l1.id;

      // Cho tham gia socket room riêng để chat
      const loverRoomId = `lover:${roomId}`;
      const l1Socket = io.sockets.sockets.get(l1.socketId);
      const l2Socket = io.sockets.sockets.get(l2.socketId);
      l1Socket?.join(loverRoomId);
      l2Socket?.join(loverRoomId);

      io.to(l1.socketId).emit('you_are_lovers', { partnerId: l2.id, partnerName: l2.name });
      io.to(l2.socketId).emit('you_are_lovers', { partnerId: l1.id, partnerName: l1.name });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] cupid_select error:', err);
    }
  };

  socket.on(EVENTS.CUPID_SELECT, handleCupidSelect);
  socket.on('cupid_link', handleCupidSelect); // BUG-06: alias

  // ─── Witch Action ─────────────────────────────────────────────────────────
  // BUG-05 FIX: Hỗ trợ cả 'witch_action' (unified) lẫn 'witch_save', 'witch_kill', 'witch_skip'
  const handleWitchAction = (payload, callback) => {
    try {
      const { action, targetId } = payload || {}; // action: 'save' | 'kill' | 'skip'
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_WITCH) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Phù Thủy' });
      }

      const witch = roomService.getPlayer(room, socket.id);
      if (!witch || !witch.alive || witch.role !== ROLES.WITCH) {
        return callback?.({ success: false, error: 'Bạn không phải Phù Thủy' });
      }

      if (action === 'save') {
        if (room.nightActions.witchSaved) {
          return callback?.({ success: false, error: 'Đã dùng bình cứu rồi (hết game)' });
        }
        if (room.nightActions.witchActedThisNight) {
          return callback?.({ success: false, error: 'Chỉ được dùng 1 bình mỗi đêm' });
        }
        if (!guard.acquire(room, 'witch_save')) {
          return callback?.({ success: false, error: 'Đang xử lý...' });
        }
        room.nightActions.witchSaved = true;
        room.nightActions.witchActedThisNight = true;
        callback?.({ success: true, action: 'saved' });

      } else if (action === 'kill') {
        if (room.nightActions.witchKilled) {
          return callback?.({ success: false, error: 'Đã dùng bình độc rồi (hết game)' });
        }
        if (room.nightActions.witchActedThisNight) {
          return callback?.({ success: false, error: 'Chỉ được dùng 1 bình mỗi đêm' });
        }
        if (!guard.acquire(room, 'witch_kill')) {
          return callback?.({ success: false, error: 'Đang xử lý...' });
        }
        const target = roomService.getPlayer(room, targetId);
        if (!target?.alive) {
          guard.release(room, 'witch_kill');
          return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
        }
        // Witch không được tự đầu độc bản thân (rule chuẩn)
        if (target.id === witch.id) {
          guard.release(room, 'witch_kill');
          return callback?.({ success: false, error: 'Không thể tự đầu độc bản thân' });
        }
        room.nightActions.witchKilled = true;
        room.nightActions.witchKillTarget = targetId;
        room.nightActions.witchActedThisNight = true;
        callback?.({ success: true, action: 'killed' });

      } else {
        // skip — witch chọn không dùng đêm nay
        callback?.({ success: true, action: 'skipped' });
      }
    } catch (err) {
      console.error('[Night] witch_action error:', err);
    }
  };

  socket.on(EVENTS.WITCH_ACTION, handleWitchAction);
  // BUG-05 FIX: aliases cho client emit riêng lẻ
  socket.on('witch_save', (payload, cb) => handleWitchAction({ ...payload, action: 'save' }, cb));
  socket.on('witch_kill', (payload, cb) => handleWitchAction({ ...payload, action: 'kill' }, cb));
  socket.on('witch_skip', (payload, cb) => handleWitchAction({ ...payload, action: 'skip' }, cb));

  // ─── Guard Protect ────────────────────────────────────────────────────────
  socket.on(EVENTS.GUARD_PROTECT, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_GUARD) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Bảo Vệ' });
      }

      const guardPlayer = roomService.getPlayer(room, socket.id);
      if (!guardPlayer || !guardPlayer.alive || guardPlayer.role !== ROLES.GUARD) {
        return callback?.({ success: false, error: 'Bạn không phải Bảo Vệ' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target?.alive) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      // Cannot protect same person 2 nights in a row
      if (targetId === room.nightActions.guardLastProtected) {
        return callback?.({ success: false, error: 'Không thể bảo vệ cùng 1 người 2 đêm liên tiếp' });
      }

      room.nightActions.guardProtected = targetId;
      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] guard_protect error:', err);
    }
  });

  // ─── Wolf Curse ───────────────────────────────────────────────────────────
  socket.on(EVENTS.WOLF_CURSE, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_WOLF_CURSE) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Sói Nguyền' });
      }

      const curser = roomService.getPlayer(room, socket.id);
      if (!curser || !curser.alive || curser.role !== ROLES.WOLF_CURSE) {
        return callback?.({ success: false, error: 'Bạn không phải Sói Nguyền' });
      }
      if (room.nightActions.wolfCurseDone) {
        return callback?.({ success: false, error: 'Sói Nguyền chỉ dùng 1 lần' });
      }

      const target = roomService.getPlayer(room, targetId);
      if (!target || !target.alive || WOLF_ROLES.has(target.role)) {
        return callback?.({ success: false, error: 'Mục tiêu không hợp lệ' });
      }

      room.nightActions.wolfCurseDone = true;
      room.nightActions.wolfCurseTarget = targetId;
      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] wolf_curse error:', err);
    }
  });

  // ─── Mad Scientist: Swap Roles ────────────────────────────────────────────
  socket.on(EVENTS.SWAP_ROLES, (payload, callback) => {
    try {
      const { player1Id, player2Id } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);
      if (!room || room.subPhase !== PHASES.NIGHT_MAD_SCIENTIST) {
        return callback?.({ success: false, error: 'Chưa đến lượt của Bác Học Điên' });
      }

      const scientist = roomService.getPlayer(room, socket.id);
      if (!scientist || !scientist.alive || scientist.role !== ROLES.MAD_SCIENTIST) {
        return callback?.({ success: false, error: 'Bạn không phải Bác Học Điên' });
      }
      if (room.nightActions.madScientistDone) {
        return callback?.({ success: false, error: 'Bác Học Điên chỉ dùng 1 lần' });
      }
      if (!player1Id || !player2Id || player1Id === player2Id) {
        return callback?.({ success: false, error: 'Chọn 2 người khác nhau' });
      }

      const p1 = roomService.getPlayer(room, player1Id);
      const p2 = roomService.getPlayer(room, player2Id);
      if (!p1?.alive || !p2?.alive) {
        return callback?.({ success: false, error: 'Người chơi không hợp lệ' });
      }

      room.nightActions.madScientistDone = true;
      room.nightActions.madScientistSwap = { player1Id, player2Id };
      callback?.({ success: true });
    } catch (err) {
      console.error('[Night] swap_roles error:', err);
    }
  });
}

// ─── Helper: Emit witch_turn khi wolfTarget đã resolve ───────────────────────
/**
 * BUG-07 FIX: Gọi sau khi wolf vote resolve HOẶC từ fallback setTimeout trong startNight.
 * Có flag witchTurnSent để tránh gửi 2 lần.
 *
 * @param {SocketIO.Server} io
 * @param {Room} room
 */
function emitWitchTurnIfNeeded(io, room) {
  if (room.nightActions.witchTurnSent) return; // đã gửi rồi

  const alivePlayers = roomService.getAlivePlayers(room);
  const witch = alivePlayers.find((p) => p.role === ROLES.WITCH);
  if (!witch) return; // không có phù thủy

  // Chưa dùng cả 2 bình thì mới cần turn
  const hasSavePotion = !room.nightActions.witchSaved;
  const hasKillPotion = !room.nightActions.witchKilled;
  if (!hasSavePotion && !hasKillPotion) return;

  room.nightActions.witchTurnSent = true;

  io.to(witch.socketId).emit('witch_turn', {
    wolfTarget: room.nightActions.wolfTarget,
    wolfTargetName: room.nightActions.wolfTarget
      ? roomService.getPlayer(room, room.nightActions.wolfTarget)?.name
      : null,
    hasSavePotion,
    hasKillPotion,
    targets: alivePlayers.map((p) => ({ id: p.id, name: p.name })),
  });
}

module.exports = { registerNightHandlers, emitWitchTurnIfNeeded };
