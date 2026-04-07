/**
 * Game Service — Core game logic (pure functions, no socket/IO)
 */

const { shuffle } = require('../utils/shuffle');
const { ROLES, WOLF_ROLES, WIN_CONDITIONS, PHASES } = require('../constants');

/**
 * Assign roles to players
 * Validates that role count matches player count
 * @param {Player[]} players
 * @param {string[]} configuredRoles - ['Werewolf', 'Werewolf', 'Seer', 'Villager', ...]
 * @returns {{ success: boolean, assignments?: Map<playerId, role>, error?: string }}
 */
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

  return { success: true, assignments };
}

/**
 * Check win condition
 * @param {Room} room
 * @returns {{ winner: string, reason: string }|null} null if game continues
 */
function checkWinCondition(room) {
  const alive = room.players.filter((p) => p.alive);

  // Lovers win: only lovers remain (exactly 2 alive and they are lovers)
  if (room.lovers.length === 2) {
    const [l1, l2] = room.lovers;
    const lover1 = alive.find((p) => p.id === l1);
    const lover2 = alive.find((p) => p.id === l2);
    if (alive.length === 2 && lover1 && lover2) {
      return {
        winner: WIN_CONDITIONS.LOVERS,
        reason: 'Cặp đôi là 2 người cuối cùng còn sống!',
      };
    }
  }

  const aliveWolves = alive.filter((p) => WOLF_ROLES.has(p.role));
  const aliveVillagers = alive.filter((p) => !WOLF_ROLES.has(p.role));

  // All wolves dead → village wins
  if (aliveWolves.length === 0) {
    return {
      winner: WIN_CONDITIONS.VILLAGE,
      reason: 'Tất cả Ma Sói đã bị tiêu diệt! Dân làng chiến thắng!',
    };
  }

  // Wolves ≥ villagers → wolves win
  if (aliveWolves.length >= aliveVillagers.length) {
    return {
      winner: WIN_CONDITIONS.WOLF,
      reason: 'Ma Sói đã chiếm đa số! Ma Sói chiến thắng!',
    };
  }

  return null;
}

/**
 * Resolve night actions — compute who dies/survives
 * @param {Room} room
 * @returns {{ killed: Player[], saved: Player[], witchKilled: Player|null }}
 */
function resolveNight(room) {
  const { nightActions, lovers } = room;
  const result = { killed: [], saved: [], witchKilled: null };

  // 1. Guard protection
  const guardProtectedId = nightActions.guardProtected;

  // 2. Wolf target
  let wolfTarget = nightActions.wolfTarget;
  if (wolfTarget) {
    const target = room.players.find((p) => p.id === wolfTarget);
    if (target && target.alive) {
      // Guard saved?
      if (target.id === guardProtectedId) {
        result.saved.push(target);
        wolfTarget = null; // No kill
      }
      // Witch saved?
      else if (nightActions.witchSaved) {
        result.saved.push(target);
        wolfTarget = null;
      } else {
        // Player dies
        target.alive = false;
        result.killed.push(target);
      }
    }
  }

  // 3. Witch kill
  const witchKillTarget = nightActions.witchKillTarget;
  if (witchKillTarget) {
    const target = room.players.find((p) => p.id === witchKillTarget);
    if (target && target.alive) {
      target.alive = false;
      result.witchKilled = target;
      result.killed.push(target);
    }
  }

  // 4. Lover chain reaction — if one lover dies, other dies too
  const deadIds = new Set(result.killed.map((p) => p.id));
  if (lovers.length === 2) {
    const [l1, l2] = lovers;
    if (deadIds.has(l1) && !deadIds.has(l2)) {
      const otherLover = room.players.find((p) => p.id === l2 && p.alive);
      if (otherLover) {
        otherLover.alive = false;
        result.killed.push(otherLover);
      }
    } else if (deadIds.has(l2) && !deadIds.has(l1)) {
      const otherLover = room.players.find((p) => p.id === l1 && p.alive);
      if (otherLover) {
        otherLover.alive = false;
        result.killed.push(otherLover);
      }
    }
  }

  return result;
}

/**
 * Tally day votes — returns the player to execute (or null if tie)
 * @param {Object} votes - { voterId: targetId }
 * @param {Player[]} alivePlayers
 * @returns {string|null} playerId to execute, or null for tie/no vote
 */
function tallyVotes(votes, alivePlayers) {
  const aliveIds = new Set(alivePlayers.map((p) => p.id));
  const tally = {};

  for (const [voterId, targetId] of Object.entries(votes)) {
    // Only count votes from alive players to alive targets
    if (!aliveIds.has(voterId) || !aliveIds.has(targetId)) continue;
    tally[targetId] = (tally[targetId] || 0) + 1;
  }

  if (Object.keys(tally).length === 0) return null;

  const maxVotes = Math.max(...Object.values(tally));
  const topCandidates = Object.keys(tally).filter((id) => tally[id] === maxVotes);

  // Tie → no execution
  if (topCandidates.length > 1) return null;

  return topCandidates[0];
}

/**
 * Resolve wolf votes — majority determines target
 * @param {Object} wolfVotes - { wolfId: targetId }
 * @param {Player[]} wolves - alive wolves
 * @returns {string|null} targetId
 */
function resolveWolfVotes(wolfVotes, wolves) {
  const wolfIds = new Set(wolves.map((w) => w.id));
  const tally = {};

  for (const [voterId, targetId] of Object.entries(wolfVotes)) {
    if (!wolfIds.has(voterId)) continue;
    tally[targetId] = (tally[targetId] || 0) + 1;
  }

  if (Object.keys(tally).length === 0) return null;

  // Most voted target
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Get public-safe player info (no role revealed)
 * @param {Player[]} players
 * @param {string} requestingPlayerId - include role only for this player
 * @returns {object[]}
 */
function getPlayerPublicInfo(players, requestingPlayerId) {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    alive: p.alive,
    isHost: p.isHost,
    role: p.id === requestingPlayerId ? p.role : (p.alive ? null : p.role), // Reveal role of dead players
  }));
}

/**
 * Generate default roles for N players (balanced)
 * @param {number} count
 * @returns {string[]}
 */
function generateDefaultRoles(count) {
  const roles = [];
  // 1 wolf per 4 players, at least 1
  const wolfCount = Math.max(1, Math.floor(count / 4));
  for (let i = 0; i < wolfCount; i++) roles.push(ROLES.WEREWOLF);

  // Special roles
  if (count >= 5) roles.push(ROLES.SEER);
  if (count >= 6) roles.push(ROLES.WITCH);
  if (count >= 7) roles.push(ROLES.GUARD);
  if (count >= 9) roles.push(ROLES.CUPID);

  // Fill rest with villagers
  while (roles.length < count) roles.push(ROLES.VILLAGER);

  return roles;
}

module.exports = {
  assignRoles,
  checkWinCondition,
  resolveNight,
  tallyVotes,
  resolveWolfVotes,
  getPlayerPublicInfo,
  generateDefaultRoles,
};
