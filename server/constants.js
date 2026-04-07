/**
 * Game Constants — Ma Sói
 * Central source of truth for all game enumerations
 */

// ─── Roles ────────────────────────────────────────────────────────────────────
const ROLES = {
  WEREWOLF: 'Werewolf',
  SEER: 'Seer',
  WITCH: 'Witch',
  GUARD: 'Guard',
  CUPID: 'Cupid',
  HUNTER: 'Hunter',
  VILLAGER: 'Villager',
};

// Which roles are "wolf team" for win condition checking
const WOLF_ROLES = new Set([ROLES.WEREWOLF]);

// Roles with special night actions
const NIGHT_ACTION_ROLES = new Set([
  ROLES.WEREWOLF,
  ROLES.SEER,
  ROLES.WITCH,
  ROLES.GUARD,
  ROLES.CUPID,
]);

// ─── Phases ───────────────────────────────────────────────────────────────────
const PHASES = {
  WAITING: 'waiting',  // Before game starts
  NIGHT: 'night',
  DAY: 'day',
  ENDED: 'ended',
};

// ─── Socket Events ────────────────────────────────────────────────────────────
const EVENTS = {
  // Room management
  CREATE_ROOM: 'create_room',
  ROOM_CREATED: 'room_created',
  JOIN_ROOM: 'join_room',
  PLAYER_JOINED: 'player_joined',
  PLAYER_LEFT: 'player_left',
  LEAVE_ROOM: 'leave_room',

  // Game lifecycle
  START_GAME: 'start_game',
  GAME_STARTED: 'game_started',
  ASSIGN_ROLE: 'assign_role',

  // Phase transitions
  START_NIGHT: 'start_night',
  NIGHT_STARTED: 'night_started',
  START_DAY: 'start_day',
  DAY_STARTED: 'day_started',

  // Night actions
  WOLF_VOTE: 'wolf_vote',
  SEER_CHECK: 'seer_check',
  SEER_RESULT: 'seer_result',
  CUPID_SELECT: 'cupid_select',
  WITCH_ACTION: 'witch_action',
  GUARD_PROTECT: 'guard_protect',
  NIGHT_RESULT: 'night_result',

  // Day actions
  VOTE_PLAYER: 'vote_player',
  VOTE_UPDATE: 'vote_update',
  PLAYER_EXECUTED: 'player_executed',

  // Chat
  SEND_MESSAGE: 'send_message',
  NEW_MESSAGE: 'new_message',

  // End game
  END_GAME: 'end_game',

  // Timer
  PHASE_TIMER: 'phase_timer',

  // Errors
  ERROR: 'game_error',
};

// ─── Chat Channels ────────────────────────────────────────────────────────────
const CHAT_CHANNELS = {
  PUBLIC: 'public',
  WOLF: 'wolf',
  LOVER: 'lover',
  GHOST: 'ghost',
};

// ─── Win Conditions ───────────────────────────────────────────────────────────
const WIN_CONDITIONS = {
  VILLAGE: 'village',
  WOLF: 'wolf',
  LOVERS: 'lovers',
};

// ─── Phase Durations (ms) ─────────────────────────────────────────────────────
const PHASE_DURATION = {
  NIGHT: 45000,   // 45 seconds
  DAY: 120000,    // 2 minutes
  VOTE: 30000,    // 30 seconds
  TRANSITION: 3000, // 3 seconds for phase animation
};

// ─── Min Players ──────────────────────────────────────────────────────────────
const MIN_PLAYERS = 4;
const MAX_PLAYERS = 20;

module.exports = {
  ROLES,
  WOLF_ROLES,
  NIGHT_ACTION_ROLES,
  PHASES,
  EVENTS,
  CHAT_CHANNELS,
  WIN_CONDITIONS,
  PHASE_DURATION,
  MIN_PLAYERS,
  MAX_PLAYERS,
};
