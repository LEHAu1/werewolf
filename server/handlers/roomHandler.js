/**
 * Room Handler — create_room, join_room, leave_room, sync_state
 *
 * Reconnect strategy:
 *   - Khi disconnect: đánh dấu player.socketId = null, KHÔNG xóa ngay
 *   - Sau RECONNECT_GRACE_MS không reconnect: mới xóa player
 *   - Khi reconnect (join_room với tên đã có): restore socketId + gửi sync_state
 */

const roomService = require('../services/roomService');
const { EVENTS, PHASES } = require('../constants');
const { emitRoomState } = require('./gameHandler');

// Thời gian chờ reconnect trước khi xóa player (ms)
const RECONNECT_GRACE_MS = 30_000;

function registerRoomHandlers(socket, io) {
  // ─── create_room ──────────────────────────────────────────────────────────
  socket.on(EVENTS.CREATE_ROOM, (payload, callback) => {
    try {
      const { roomName, maxPlayers, roles, playerName } = payload || {};

      if (!roomName?.trim()) {
        return callback?.({ success: false, error: 'Tên phòng không được để trống' });
      }
      if (!roles || roles.length < 4) {
        return callback?.({ success: false, error: 'Cần ít nhất 4 roles để tạo phòng' });
      }

      const { roomId, room } = roomService.createRoom(socket.id, {
        roomName: roomName.trim(),
        maxPlayers,
        roles,
      });

      const joinResult = roomService.addPlayer(roomId, {
        id: socket.id,
        name: playerName?.trim() || 'Host',
      });

      if (!joinResult.success) {
        return callback?.({ success: false, error: joinResult.error });
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = joinResult.player.name;

      callback?.({
        success: true,
        roomId,
        roomName: room.name,
        joinLink: `/room/${roomId}`,
        player: joinResult.player,
      });

      console.log(`[Room] Created: ${roomId} by ${socket.id}`);
    } catch (err) {
      console.error('[Room] create_room error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });

  // ─── join_room ────────────────────────────────────────────────────────────
  socket.on(EVENTS.JOIN_ROOM, (payload, callback) => {
    try {
      const { roomId, playerName } = payload || {};

      if (!roomId || !playerName?.trim()) {
        return callback?.({ success: false, error: 'Thiếu roomId hoặc tên người chơi' });
      }

      const room = roomService.getRoom(roomId);
      if (!room) {
        return callback?.({ success: false, error: 'Phòng không tồn tại hoặc đã đóng' });
      }

      const trimmedName = playerName.trim();

      // ── Reconnect: tìm player cũ theo tên (game đang chạy) ───────────────
      const existingPlayer = room.players.find(
        (p) => p.name.toLowerCase() === trimmedName.toLowerCase() && !p.socketId
      );

      if (existingPlayer && room.phase !== PHASES.WAITING) {
        // Restore socket
        existingPlayer.socketId = socket.id;
        existingPlayer.id = socket.id; // id = socketId trong hệ thống này

        // Hủy grace timer nếu có
        if (room.timers[`dc_${existingPlayer.name}`]) {
          clearTimeout(room.timers[`dc_${existingPlayer.name}`]);
          delete room.timers[`dc_${existingPlayer.name}`];
        }

        socket.join(roomId);
        // Rejoin lover chat room if isLover
        if (existingPlayer.isLover) {
          socket.join(`lover:${roomId}`);
        }
        socket.data.roomId = roomId;
        socket.data.playerName = trimmedName;

        // Gửi Room State cho chính người này
        emitRoomState(io, room);

        // Thông báo cho room biết player đã quay lại (Optional - room_state sẽ tự hiện player online)
        socket.to(roomId).emit('player_reconnected', {
          playerId: socket.id,
          playerName: existingPlayer.name,
        });

        console.log(`[Room] ${trimmedName} reconnected to ${roomId}`);
        return;
      }

      // ── Join mới ──────────────────────────────────────────────────────────
      const result = roomService.addPlayer(roomId, { id: socket.id, name: trimmedName });
      if (!result.success) {
        return callback?.({ success: false, error: result.error });
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = trimmedName;

      // Broadcast room_state cho toàn bộ phòng để cập nhật list player
      emitRoomState(io, room);

      console.log(`[Room] ${trimmedName} joined ${roomId}`);
    } catch (err) {
      console.error('[Room] join_room error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });

  // ─── leave_room (explicit) ────────────────────────────────────────────────
  socket.on(EVENTS.LEAVE_ROOM, () => {
    handleLeave(socket, io, true);
  });

  // ─── disconnect ───────────────────────────────────────────────────────────
  socket.on('disconnect', (reason) => {
    const roomId = socket.data?.roomId;
    const room = roomId ? roomService.getRoom(roomId) : null;

    // Game đang chạy → grace period, không xóa ngay
    if (room && room.phase !== PHASES.WAITING && room.phase !== PHASES.ENDED) {
      handleGracefulDisconnect(socket, io, room);
    } else {
      handleLeave(socket, io, true);
    }

    console.log(`[Room] ${socket.data?.playerName} disconnected (${reason})`);
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Disconnect trong lúc game chạy:
 * - Đánh dấu socketId = null (player vẫn còn trong game)
 * - Sau RECONNECT_GRACE_MS không reconnect → xóa hẳn
 */
function handleGracefulDisconnect(socket, io, room) {
  const player = roomService.getPlayer(room, socket.id);
  if (!player) return;

  // Đánh dấu offline nhưng không xóa
  player.socketId = null;

  io.to(room.id).emit('player_disconnected', {
    playerId: player.id,
    playerName: player.name,
    gracePeriod: RECONNECT_GRACE_MS,
  });

  // Grace timer: nếu không reconnect thì xóa
  room.timers[`dc_${player.name}`] = setTimeout(() => {
    // Kiểm tra lại — có thể đã reconnect trong lúc chờ
    if (player.socketId) return;

    roomService.removePlayer(room.id, player.id);
    const updatedRoom = roomService.getRoom(room.id);

    io.to(room.id).emit(EVENTS.PLAYER_LEFT, {
      playerId: player.id,
      playerName: player.name,
      newHostId: updatedRoom?.hostId,
    });

    console.log(`[Room] ${player.name} removed after grace period`);
  }, RECONNECT_GRACE_MS);
}

/**
 * Rời phòng hoàn toàn (lobby hoặc explicit leave)
 */
function handleLeave(socket, io, removeFromRoom = true) {
  const roomId = socket.data?.roomId;
  if (!roomId) return;

  const room = roomService.getRoom(roomId);
  if (!room) return;

  const player = roomService.getPlayer(room, socket.id);
  if (!player) return;

  if (removeFromRoom) {
    roomService.removePlayer(roomId, socket.id);
  }

  const updatedRoom = roomService.getRoom(roomId);
  socket.leave(roomId);
  socket.data.roomId = null;

  if (updatedRoom) {
    emitRoomState(io, updatedRoom);
  }

  console.log(`[Room] ${player.name} left ${roomId}`);
}

module.exports = { registerRoomHandlers };
