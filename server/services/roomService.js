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
  do {
    roomId = generateRoomId();
  } while (rooms.has(roomId));

  const room = {
    id: roomId,
    name: config.roomName || `Phòng ${roomId}`,
    hostId: hostSocketId,
    maxPlayers: Math.min(config.maxPlayers || 8, 20),
    configuredRoles: config.roles || [],
    players: [],
    // State Machine
    phase: PHASES.WAITING,
    subPhase: null, // cụ thể lượt của ai (night_wolf, day_discussion...)
    endsAt: null,   // timestamp kết thúc phase
    actionQueue: [], // lưu trữ actions ban đêm để xử lý tập trung
    
    // Configurable durations (ms)
    config: {
      durations: {
        [PHASES.NIGHT_CUPID]: 20000,
        [PHASES.NIGHT_MAD_SCIENTIST]: 20000,
        [PHASES.NIGHT_WOLF]: 30000,
        [PHASES.NIGHT_SEER]: 20000,
        [PHASES.NIGHT_GUARD]: 20000,
        [PHASES.NIGHT_WITCH]: 30000,
        [PHASES.NIGHT_WOLF_CURSE]: 20000,
        [PHASES.DAY_ANNOUNCE]: 10000,
        [PHASES.DAY_DISCUSSION]: 120000,
        [PHASES.DAY_VOTING]: 45000,
        [PHASES.DAY_MAYOR_VOTING]: 30000, // Thêm duration cho bầu Mayor
      }
    },

    // Night action tracking (Legacy compatibility & persistent storage)
    nightActions: {
      wolfVotes: {},
      wolfTarget: null,
      seerChecked: false,
      witchSaved: false,
      witchKilled: false,
      witchKillTarget: null,
      witchActedThisNight: false,
      witchTurnSent: false,
      guardProtected: null,
      guardLastProtected: null,
      cupidDone: false,
      madScientistDone: false,
      madScientistSwap: null,
      wolfCurseDone: false,
      wolfCurseTarget: null,
    },

    lovers: [],
    chiefId: null,
    angelWon: false,
    dayVotes: {},
    mayorVotes: {},
    hunterPending: null,

    chats: {
      [CHAT_CHANNELS.PUBLIC]: [],
      [CHAT_CHANNELS.WOLF]: [],
      [CHAT_CHANNELS.LOVER]: [],
      [CHAT_CHANNELS.GHOST]: [],
    },

    timers: {},
    createdAt: Date.now(),
  };

  rooms.set(roomId, room);
  return { roomId, room };
}

function getRoom(roomId) {
  return rooms.get(roomId);
}

function addPlayer(roomId, playerData) {
  const room = rooms.get(roomId);
  if (!room) return { success: false, error: 'Phòng không tồn tại' };
  if (room.phase !== PHASES.WAITING) return { success: false, error: 'Game đã bắt đầu' };
  if (room.players.length >= room.maxPlayers) return { success: false, error: 'Phòng đã đầy' };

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
    isMayor: false, // Thêm thuộc tính isMayor
    socketId: playerData.id,
  };

  room.players.push(player);
  return { success: true, player };
}

function removePlayer(roomId, playerId) {
  const room = rooms.get(roomId);
  if (!room) return;

  room.players = room.players.filter((p) => p.id !== playerId);

  if (room.players.length === 0) {
    clearRoomTimers(room);
    rooms.delete(roomId);
    return;
  }

  if (playerId === room.hostId && room.phase === PHASES.WAITING) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
  }
}

function getPlayer(room, playerId) {
  return room.players.find((p) => p.id === playerId);
}

function getAlivePlayers(room) {
  return room.players.filter((p) => p.alive);
}

function updateRoom(roomId, patch) {
  const room = rooms.get(roomId);
  if (!room) return;
  Object.assign(room, patch);
}

function findPlayerRoom(socketId) {
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.socketId === socketId);
    if (player) return { room, player };
  }
  return null;
}

function clearRoomTimers(room) {
  for (const [key, timer] of Object.entries(room.timers)) {
    if (key === 'warnTimeouts' && Array.isArray(timer)) {
      timer.forEach(clearTimeout);
    } else {
      clearTimeout(timer);
      clearInterval(timer);
    }
  }
  room.timers = {};
}

function resetNightActions(room) {
  const prev = room.nightActions;
  room.nightActions = {
    wolfVotes: {},
    wolfTarget: null,
    seerChecked: false,
    // Bình cứu/độc: persist chỉ khi đã THỰC SỰ dùng cả game (không phải mỗi đêm)
    witchSaved:  prev.witchSaved,   // true khi đã dùng bình cứu (mãi mãi)
    witchKilled: prev.witchKilled,  // true khi đã dùng bình độc (mãi mãi)
    witchKillTarget: null,
    witchActedThisNight: false,     // BUG-02 FIX: reset mỗi đêm
    witchTurnSent: false,           // reset để emit witch_turn đêm mới
    guardProtected: null,
    guardLastProtected: prev.guardProtected, // nhớ đêm trước để chặn bảo vệ liên tiếp
    cupidDone: prev.cupidDone,           // persists: Cupid chỉ ghép 1 lần
    madScientistDone: prev.madScientistDone, // persists: Mad Scientist chỉ swap 1 lần
    madScientistSwap: null,
    wolfCurseDone: prev.wolfCurseDone,   // persists: Sói nguyền chỉ dùng 1 lần
    wolfCurseTarget: null,               // reset mỗi đêm
  };
  room.dayVotes = {};
  room.mayorVotes = {}; // Reset phiếu bầu Mayor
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
