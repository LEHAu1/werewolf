/**
 * Room Service — In-memory room/player store
 * All game rooms live here while the server is running
 */

const { generateRoomId } = require('../utils/shuffle');
const { PHASES, CHAT_CHANNELS } = require('../constants');

// In-memory store: Map<roomId, Room>
const rooms = new Map();

/**
 * Create a new game room
 * @param {string} hostSocketId
 * @param {object} config - { roomName, maxPlayers, roles[] }
 * @returns {{ roomId: string, room: Room }}
 */
function createRoom(hostSocketId, config) {
  let roomId;
  // Ensure unique ID
  do {
    roomId = generateRoomId();
  } while (rooms.has(roomId));

  const room = {
    id: roomId,
    name: config.roomName || `Phòng ${roomId}`,
    hostId: hostSocketId,
    maxPlayers: Math.min(config.maxPlayers || 8, 20),
    configuredRoles: config.roles || [], // Roles chosen by host
    players: [],
    phase: PHASES.WAITING,
    round: 0,

    // Night action tracking
    nightActions: {
      wolfVotes: {},    // { voterId: targetId }
      wolfTarget: null, // resolved target
      seerChecked: false,
      witchSaved: false,  // used save potion
      witchKilled: false, // used kill potion
      witchKillTarget: null,
      guardProtected: null,
      cupidDone: false,
    },

    lovers: [],  // [playerId, playerId]

    // Day vote tracking
    dayVotes: {}, // { voterId: targetId }

    chats: {
      [CHAT_CHANNELS.PUBLIC]: [],
      [CHAT_CHANNELS.WOLF]: [],
      [CHAT_CHANNELS.LOVER]: [],
      [CHAT_CHANNELS.GHOST]: [],
    },

    // Timer references (so they can be cleared)
    timers: {},

    createdAt: Date.now(),
  };

  rooms.set(roomId, room);
  return { roomId, room };
}

/**
 * Get a room by ID
 * @param {string} roomId
 * @returns {Room|undefined}
 */
function getRoom(roomId) {
  return rooms.get(roomId);
}

/**
 * Add player to room
 * @param {string} roomId
 * @param {{ id: string, name: string }} playerData
 * @returns {{ success: boolean, error?: string }}
 */
function addPlayer(roomId, playerData) {
  const room = rooms.get(roomId);
  if (!room) return { success: false, error: 'Phòng không tồn tại' };
  if (room.phase !== PHASES.WAITING) return { success: false, error: 'Game đã bắt đầu' };
  if (room.players.length >= room.maxPlayers) return { success: false, error: 'Phòng đã đầy' };

  // Check duplicate name
  const nameTaken = room.players.some(
    (p) => p.name.toLowerCase() === playerData.name.toLowerCase()
  );
  if (nameTaken) return { success: false, error: 'Tên đã được sử dụng trong phòng này' };

  const player = {
    id: playerData.id,
    name: playerData.name,
    role: null,
    alive: true,
    isHost: playerData.id === room.hostId,
    socketId: playerData.id,
  };

  room.players.push(player);
  return { success: true, player };
}

/**
 * Remove player from room
 * @param {string} roomId
 * @param {string} playerId
 */
function removePlayer(roomId, playerId) {
  const room = rooms.get(roomId);
  if (!room) return;

  room.players = room.players.filter((p) => p.id !== playerId);

  // If room is empty, delete it
  if (room.players.length === 0) {
    clearRoomTimers(room);
    rooms.delete(roomId);
    return;
  }

  // If host left and game hasn't started, reassign host
  if (playerId === room.hostId && room.phase === PHASES.WAITING) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
  }
}

/**
 * Get player in room
 */
function getPlayer(room, playerId) {
  return room.players.find((p) => p.id === playerId);
}

/**
 * Get all alive players
 */
function getAlivePlayers(room) {
  return room.players.filter((p) => p.alive);
}

/**
 * Update room properties
 * @param {string} roomId
 * @param {object} patch
 */
function updateRoom(roomId, patch) {
  const room = rooms.get(roomId);
  if (!room) return;
  Object.assign(room, patch);
}

/**
 * Find room by socket ID (player in it)
 * @param {string} socketId
 * @returns {{ room: Room, player: Player }|null}
 */
function findPlayerRoom(socketId) {
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.socketId === socketId);
    if (player) return { room, player };
  }
  return null;
}

/**
 * Clear all timers for a room
 */
function clearRoomTimers(room) {
  for (const timer of Object.values(room.timers)) {
    clearTimeout(timer);
    clearInterval(timer);
  }
  room.timers = {};
}

/**
 * Reset night actions for a new round
 */
function resetNightActions(room) {
  room.nightActions = {
    wolfVotes: {},
    wolfTarget: null,
    seerChecked: false,
    witchSaved: false,
    witchKilled: false,
    witchKillTarget: null,
    guardProtected: null,
    cupidDone: room.nightActions.cupidDone, // Cupid only acts once
  };
  room.dayVotes = {};
}

module.exports = {
  rooms,
  createRoom,
  getRoom,
  addPlayer,
  removePlayer,
  getPlayer,
  getAlivePlayers,
  updateRoom,
  findPlayerRoom,
  clearRoomTimers,
  resetNightActions,
};
