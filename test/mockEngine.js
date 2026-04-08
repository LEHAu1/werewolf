/**
 * Mock Engine — Tiện ích giả lập môi trường Server Ma Sói để testing
 */
const { PHASES, ROLES, CHAT_CHANNELS } = require('../server/constants');

/**
 * Giả lập IO của Socket.io
 */
const createMockIo = () => {
  const events = [];
  return {
    to: (target) => ({
      emit: (event, payload) => {
        events.push({ target, event, payload });
      }
    }),
    emit: (event, payload) => {
      events.push({ target: 'all', event, payload });
    },
    getEvents: () => events,
    clearEvents: () => { events.length = 0; }
  };
};

/**
 * Giả lập 1 Player
 */
const createMockPlayer = (id, name, role = ROLES.VILLAGER) => ({
  id,
  socketId: id,
  name,
  role,
  alive: true,
  isMayor: false,
  isHost: id === 'p1',
});

/**
 * Giả lập 1 Room hoàn chỉnh
 */
const createMockRoom = (playerCount = 10) => {
  const players = [];
  for (let i = 1; i <= playerCount; i++) {
    players.push(createMockPlayer(`p${i}`, `Player ${i}`));
  }

  return {
    id: 'TEST_ROOM',
    name: 'Test Room',
    hostId: 'p1',
    maxPlayers: playerCount,
    configuredRoles: [],
    players,
    phase: PHASES.WAITING,
    subPhase: null,
    round: 0,
    endsAt: null,
    actionQueue: [],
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
    timers: {},
    config: {
      durations: {}
    },
    lovers: [],
    chiefId: null,
    dayVotes: {},
    mayorVotes: {},
    chats: {
      [CHAT_CHANNELS.PUBLIC]: [],
      [CHAT_CHANNELS.WOLF]: [],
      [CHAT_CHANNELS.LOVER]: [],
      [CHAT_CHANNELS.GHOST]: [],
    }
  };
};

module.exports = {
  createMockIo,
  createMockPlayer,
  createMockRoom
};
