/**
 * Room Handler — create_room, join_room, leave_room
 */

const roomService = require('../services/roomService');
const { EVENTS, MIN_PLAYERS } = require('../constants');

/**
 * Register room-related socket event handlers
 * @param {Socket} socket
 * @param {Server} io
 */
function registerRoomHandlers(socket, io) {
  /**
   * create_room
   * Payload: { roomName, maxPlayers, roles[] }
   */
  socket.on(EVENTS.CREATE_ROOM, (payload, callback) => {
    try {
      const { roomName, maxPlayers, roles } = payload || {};

      if (!roomName || !roomName.trim()) {
        return callback?.({ success: false, error: 'Tên phòng không được để trống' });
      }

      if (!roles || roles.length < MIN_PLAYERS) {
        return callback?.({
          success: false,
          error: `Cần ít nhất ${MIN_PLAYERS} roles để tạo phòng`,
        });
      }

      const { roomId, room } = roomService.createRoom(socket.id, {
        roomName: roomName.trim(),
        maxPlayers,
        roles,
      });

      // Host automatically joins their room
      const joinResult = roomService.addPlayer(roomId, {
        id: socket.id,
        name: payload.playerName || 'Host',
      });

      if (!joinResult.success) {
        return callback?.({ success: false, error: joinResult.error });
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = payload.playerName || 'Host';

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

  /**
   * join_room
   * Payload: { roomId, playerName }
   */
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

      const result = roomService.addPlayer(roomId, {
        id: socket.id,
        name: playerName.trim(),
      });

      if (!result.success) {
        return callback?.({ success: false, error: result.error });
      }

      socket.join(roomId);
      socket.data.roomId = roomId;
      socket.data.playerName = playerName.trim();

      // Notify new player of current room state
      callback?.({
        success: true,
        room: {
          id: room.id,
          name: room.name,
          phase: room.phase,
          hostId: room.hostId,
          players: room.players.map((p) => ({
            id: p.id,
            name: p.name,
            alive: p.alive,
            isHost: p.isHost,
          })),
        },
        player: result.player,
      });

      // Broadcast to others in room
      socket.to(roomId).emit(EVENTS.PLAYER_JOINED, {
        player: {
          id: result.player.id,
          name: result.player.name,
          alive: result.player.alive,
          isHost: result.player.isHost,
        },
      });

      console.log(`[Room] ${playerName} joined ${roomId}`);
    } catch (err) {
      console.error('[Room] join_room error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });

  /**
   * leave_room
   */
  socket.on(EVENTS.LEAVE_ROOM, () => {
    handleDisconnect(socket, io);
  });

  /**
   * Handle disconnect (same logic as leave_room)
   */
  socket.on('disconnect', () => {
    handleDisconnect(socket, io);
  });
}

/**
 * Handle player leaving a room (from disconnect or explicit leave)
 */
function handleDisconnect(socket, io) {
  const roomId = socket.data?.roomId;
  if (!roomId) return;

  const room = roomService.getRoom(roomId);
  if (!room) return;

  const player = roomService.getPlayer(room, socket.id);
  if (!player) return;

  console.log(`[Room] ${player.name} left ${roomId}`);

  roomService.removePlayer(roomId, socket.id);
  socket.leave(roomId);

  // Check if room still exists after removal
  const updatedRoom = roomService.getRoom(roomId);

  io.to(roomId).emit(EVENTS.PLAYER_LEFT, {
    playerId: socket.id,
    playerName: player.name,
    newHostId: updatedRoom?.hostId,
  });
}

module.exports = { registerRoomHandlers };
