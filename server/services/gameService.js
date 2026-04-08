/**
 * Game Service — Core game logic (pure functions, no socket/IO)
 */

const { shuffle } = require('../utils/shuffle');
const { ROLES, WOLF_ROLES, WIN_CONDITIONS } = require('../constants');
const { resolveNight } = require('./nightResolution');

function assignRoles(players, configuredRoles) {
  if (players.length !== configuredRoles.length) {
    return {
      success: false,
      error: `Số role (${configuredRoles.length}) không khớp số người chơi (${players.length})`,
    };
  }

  const shuffledRoles = shuffle(configuredRoles);
  const assignments = new Map();

  players.forEach((player, index) => {
    player.role = shuffledRoles[index];
    assignments.set(player.id, shuffledRoles[index]);
  });

  players.forEach((player, index) => {
    player.role = shuffledRoles[index];
    assignments.set(player.id, shuffledRoles[index]);
  });

  return { success: true, assignments };
}

function checkWinCondition(room) {
  const alive = room.players.filter((p) => p.alive);

  // Lovers win: only 2 alive and both are lovers
  if (room.lovers.length === 2) {
    const [l1, l2] = room.lovers;
    const lover1 = alive.find((p) => p.id === l1);
    const lover2 = alive.find((p) => p.id === l2);
    
    // Nếu cả 2 đều sống và chỉ còn họ, họ thắng ngay lập tức (bất kể phe)
    if (alive.length === 2 && lover1 && lover2) {
      return { winner: WIN_CONDITIONS.LOVERS, reason: 'Cặp đôi là 2 người cuối cùng còn sống!' };
    }
  }

  // Exclude Angel from wolf/village count — Angel is third-party
  const aliveWolves = alive.filter((p) => WOLF_ROLES.has(p.role));
  const aliveVillagers = alive.filter((p) => !WOLF_ROLES.has(p.role) && p.role !== ROLES.ANGEL);

  if (aliveWolves.length === 0) {
    return { winner: WIN_CONDITIONS.VILLAGE, reason: 'Tất cả Ma Sói đã bị tiêu diệt! Dân làng chiến thắng!' };
  }

  if (aliveWolves.length >= aliveVillagers.length) {
    return { winner: WIN_CONDITIONS.WOLF, reason: 'Ma Sói đã chiếm đa số! Ma Sói chiến thắng!' };
  }

  return null;
}

/**
 * resolveNight — re-exported từ nightResolution engine
 * Giữ lại để các file khác import từ gameService không bị break
 */
// (đã import ở trên, re-export qua module.exports bên dưới)


/**
 * Tally day votes — Village Chief counts as 2 votes
 * Returns playerId to execute or null on tie
 */
function tallyVotes(votes, alivePlayers) {
  if (!votes) return null;
  const aliveIds = new Set(alivePlayers.map((p) => p.id));
  const tally = {};

  for (const [voterId, targetId] of Object.entries(votes)) {
    if (!aliveIds.has(voterId) || !aliveIds.has(targetId)) continue;
    const voter = alivePlayers.find(p => p.id === voterId);
    const weight = voter?.isMayor ? 2 : 1;
    tally[targetId] = (tally[targetId] || 0) + weight;
  }

  if (Object.keys(tally).length === 0) return null;

  const maxVotes = Math.max(...Object.values(tally));
  const topCandidates = Object.keys(tally).filter((id) => tally[id] === maxVotes);

  // BUG FIX: Nếu hòa phiếu, chọn ngẫu nhiên 1 người chết theo yêu cầu user
  if (topCandidates.length > 1) {
    const randomIndex = Math.floor(Math.random() * topCandidates.length);
    return topCandidates[randomIndex];
  }

  return topCandidates[0];
}

function resolveWolfVotes(wolfVotes, wolves) {
  const wolfIds = new Set(wolves.map((w) => w.id));
  const tally = {};

  for (const [voterId, targetId] of Object.entries(wolfVotes)) {
    if (!wolfIds.has(voterId)) continue;
    tally[targetId] = (tally[targetId] || 0) + 1;
  }

  if (Object.keys(tally).length === 0) return null;
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
}

function getPlayerPublicInfo(players, requestingPlayerId) {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    alive: p.alive,
    isHost: p.isHost,
    role: p.id === requestingPlayerId ? p.role : (p.alive ? null : p.role),
  }));
}

/**
 * Check if Angel wins (killed night 1 or executed day 1)
 * Returns win object or null. Must be called BEFORE marking angel as dead.
 * @param {Room} room
 * @param {Player} dyingPlayer
 * @param {'night'|'day'} context
 */
function checkAngelWin(room, dyingPlayer, context) {
  if (dyingPlayer.role !== ROLES.ANGEL || room.angelWon) return null;
  if (room.round === 1) {
    room.angelWon = true;
    return {
      winner: WIN_CONDITIONS.ANGEL,
      reason: `${dyingPlayer.name} là Thiên Sứ và đã hoàn thành sứ mệnh!`,
      angelId: dyingPlayer.id,
    };
  }
  // Angel failed — becomes Villager
  dyingPlayer.role = ROLES.VILLAGER;
  return null;
}

function generateDefaultRoles(count) {
  const roles = [];

  // Tỉ lệ Sói: 22-28% — tối thiểu 1, tối đa 1 per 4 người
  const wolfCount = count <= 6 ? 1 : count <= 11 ? 2 : count <= 14 ? 3 : 4;
  for (let i = 0; i < wolfCount; i++) roles.push(ROLES.WEREWOLF);

  // Special roles theo ngưỡng người chơi
  if (count >= 6)  roles.push(ROLES.SEER);
  if (count >= 7)  roles.push(ROLES.WITCH);
  if (count >= 8)  roles.push(ROLES.GUARD);
  if (count >= 9)  roles.push(ROLES.HUNTER);
  if (count >= 10) roles.push(ROLES.CUPID);

  // Fill với Villager
  while (roles.length < count) roles.push(ROLES.VILLAGER);
  return roles;
}

module.exports = {
  assignRoles,
  checkWinCondition,
  checkAngelWin,
  resolveNight,   // từ nightResolution engine
  tallyVotes,
  resolveWolfVotes,
  getPlayerPublicInfo,
  generateDefaultRoles,
};
