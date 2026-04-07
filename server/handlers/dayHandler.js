/**
 * Day Handler — vote_player, execute_vote
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, PHASES, WOLF_ROLES } = require('../constants');

/**
 * Register day action handlers
 */
function registerDayHandlers(socket, io) {
  /**
   * vote_player — cast a vote to execute someone
   * Payload: { targetId }
   */
  socket.on(EVENTS.VOTE_PLAYER, (payload, callback) => {
    try {
      const { targetId } = payload || {};
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room || room.phase !== PHASES.DAY) {
        return callback?.({ success: false, error: 'Không phải ban ngày' });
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

      // Record vote (last vote counts if player changes mind)
      room.dayVotes[socket.id] = targetId;

      // Broadcast vote summary (without showing who voted for whom — just tally)
      const alivePlayers = roomService.getAlivePlayers(room);
      const voteSummary = buildVoteSummary(room.dayVotes, alivePlayers);

      io.to(roomId).emit(EVENTS.VOTE_UPDATE, {
        context: 'day_vote',
        summary: voteSummary,
        totalVoters: alivePlayers.length,
        votedCount: Object.keys(room.dayVotes).length,
        myVote: targetId, // Only send this to the voter
      });

      // Also send voter-specific data privately
      socket.emit(EVENTS.VOTE_UPDATE, {
        context: 'day_vote',
        summary: voteSummary,
        totalVoters: alivePlayers.length,
        votedCount: Object.keys(room.dayVotes).length,
        myVote: targetId,
      });

      callback?.({ success: true });
    } catch (err) {
      console.error('[Day] vote_player error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });
}

/**
 * Build a public vote tally (name → count) without revealing who voted whom
 */
function buildVoteSummary(votes, alivePlayers) {
  const tally = {};
  const aliveIds = new Set(alivePlayers.map((p) => p.id));
  const playerMap = Object.fromEntries(alivePlayers.map((p) => [p.id, p.name]));

  for (const [, targetId] of Object.entries(votes)) {
    if (!aliveIds.has(targetId)) continue;
    if (!tally[targetId]) tally[targetId] = { name: playerMap[targetId], count: 0 };
    tally[targetId].count++;
  }

  return Object.entries(tally)
    .map(([id, { name, count }]) => ({ id, name, count }))
    .sort((a, b) => b.count - a.count);
}

module.exports = { registerDayHandlers, buildVoteSummary };
