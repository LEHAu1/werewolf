/**
 * Chat Handler — send_message
 * Manages multi-channel chat: public, wolf, lover, ghost
 */

const roomService = require('../services/roomService');
const { EVENTS, CHAT_CHANNELS, PHASES, ROLES, WOLF_ROLES } = require('../constants');

/**
 * Register chat event handlers
 */
function registerChatHandlers(socket, io) {
  /**
   * send_message
   * Payload: { channel: 'public'|'wolf'|'lover'|'ghost', text }
   */
  socket.on(EVENTS.SEND_MESSAGE, (payload) => {
    try {
      const { channel, text } = payload || {};
      const roomId = socket.data?.roomId;

      if (!roomId || !text?.trim()) return;

      const room = roomService.getRoom(roomId);
      if (!room) return;

      const player = roomService.getPlayer(room, socket.id);
      if (!player) return;

      const trimmed = text.trim().slice(0, 500); // Cap at 500 chars

      // ─── Validate channel access ───────────────────────────────────────────
      const validChannel = validateChannelAccess(player, room, channel);
      if (!validChannel.allowed) {
        socket.emit(EVENTS.ERROR, { message: validChannel.reason });
        return;
      }

      const message = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        playerId: player.id,
        playerName: player.name,
        text: trimmed,
        channel,
        timestamp: Date.now(),
      };

      // Store in room chat history
      room.chats[channel].push(message);

      // ─── Broadcast to appropriate audience ────────────────────────────────
      broadcastMessage(io, room, message, channel);
    } catch (err) {
      console.error('[Chat] send_message error:', err);
    }
  });
}

/**
 * Validate if player can send on given channel
 */
function validateChannelAccess(player, room, channel) {
  switch (channel) {
    case CHAT_CHANNELS.PUBLIC:
      // Only alive players in day phase, OR ghost chat from dead players
      if (!player.alive) {
        return { allowed: false, reason: 'Người chết không thể chat công khai' };
      }
      if (room.phase !== PHASES.DAY && room.phase !== PHASES.WAITING) {
        return { allowed: false, reason: 'Chỉ được chat ban ngày' };
      }
      return { allowed: true };

    case CHAT_CHANNELS.WOLF:
      // Only alive wolves, during any phase
      if (!WOLF_ROLES.has(player.role)) {
        return { allowed: false, reason: 'Chỉ Ma Sói mới có thể dùng kênh này' };
      }
      if (!player.alive) {
        return { allowed: false, reason: 'Ma Sói đã chết không thể chat kênh sói' };
      }
      return { allowed: true };

    case CHAT_CHANNELS.LOVER:
      // Only lovers
      if (!room.lovers.includes(player.id)) {
        return { allowed: false, reason: 'Bạn không phải là tình nhân' };
      }
      return { allowed: true };

    case CHAT_CHANNELS.GHOST:
      // Only dead players
      if (player.alive) {
        return { allowed: false, reason: 'Kênh ma chỉ dành cho người chết' };
      }
      return { allowed: true };

    default:
      return { allowed: false, reason: 'Kênh chat không hợp lệ' };
  }
}

/**
 * Send message to appropriate sockets based on channel
 */
function broadcastMessage(io, room, message, channel) {
  switch (channel) {
    case CHAT_CHANNELS.PUBLIC:
      // All players in room see public chat
      io.to(room.id).emit(EVENTS.NEW_MESSAGE, message);
      break;

    case CHAT_CHANNELS.WOLF:
      // Only wolves in room see wolf chat
      room.players
        .filter((p) => WOLF_ROLES.has(p.role))
        .forEach((wolf) => {
          io.to(wolf.socketId).emit(EVENTS.NEW_MESSAGE, message);
        });
      break;

    case CHAT_CHANNELS.LOVER:
      // Only the 2 lovers see lover chat
      room.lovers.forEach((loverId) => {
        io.to(loverId).emit(EVENTS.NEW_MESSAGE, message);
      });
      break;

    case CHAT_CHANNELS.GHOST:
      // Only dead players see ghost chat
      room.players
        .filter((p) => !p.alive)
        .forEach((ghost) => {
          io.to(ghost.socketId).emit(EVENTS.NEW_MESSAGE, message);
        });
      break;
  }
}

module.exports = { registerChatHandlers, broadcastMessage };
