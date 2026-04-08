/**
 * Game Constants — Ma Sói
 * Central source of truth for all game enumerations
 */

// ─── Roles ────────────────────────────────────────────────────────────────────
const ROLES = {
  WEREWOLF: 'Werewolf',
  WOLF_CURSE: 'WolfCurse',      // Sói nguyền
  SEER: 'Seer',
  WITCH: 'Witch',
  GUARD: 'Guard',
  CUPID: 'Cupid',
  HUNTER: 'Hunter',
  VILLAGER: 'Villager',
  MAD_SCIENTIST: 'MadScientist',
  VILLAGE_CHIEF: 'VillageChief',
  ANGEL: 'Angel',               // Thiên sứ — phe thứ 3
};

// Which roles are "wolf team" for win condition checking
const WOLF_ROLES = new Set([ROLES.WEREWOLF, ROLES.WOLF_CURSE]);

// Roles with special night actions
const NIGHT_ACTION_ROLES = new Set([
  ROLES.WEREWOLF,
  ROLES.WOLF_CURSE,
  ROLES.SEER,
  ROLES.WITCH,
  ROLES.GUARD,
  ROLES.CUPID,
  ROLES.MAD_SCIENTIST,
]);

// ─── Phases ───────────────────────────────────────────────────────────────────
const PHASES = {
  WAITING: 'waiting',
  NIGHT: 'night',
  DAY: 'day',
  // Night
  NIGHT_CUPID: 'night_cupid',
  NIGHT_MAD_SCIENTIST: 'night_mad_scientist',
  NIGHT_WOLF: 'night_wolf',
  NIGHT_SEER: 'night_seer',
  NIGHT_GUARD: 'night_guard',
  NIGHT_WITCH: 'night_witch',
  NIGHT_WOLF_CURSE: 'night_wolf_curse',
  NIGHT_RESOLVE: 'night_resolve',
  // Day
  DAY_ANNOUNCE: 'day_announce',
  DAY_DISCUSSION: 'day_discussion',
  DAY_VOTING: 'day_voting',
  DAY_MAYOR_VOTING: 'day_mayor_voting', // Phase bầu Trưởng Làng
  DAY_RESOLVE: 'day_resolve',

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
  WOLF_CURSE: 'wolf_curse',         // Sói nguyền biến target thành sói
  SEER_CHECK: 'seer_check',
  SEER_RESULT: 'seer_result',
  CUPID_SELECT: 'cupid_select',
  WITCH_ACTION: 'witch_action',
  GUARD_PROTECT: 'guard_protect',
  SWAP_ROLES: 'swap_roles',         // Mad Scientist
  NIGHT_RESULT: 'night_result',

  // Day actions
  VOTE_PLAYER: 'vote_player',
  VOTE_UPDATE: 'vote_update',
  PLAYER_EXECUTED: 'player_executed',
  HUNTER_TARGET: 'hunter_target',   // Hunter death trigger
  CHIEF_TRANSFER: 'chief_transfer', // Village Chief transfers power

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
  ANGEL: 'angel',   // Thiên sứ thắng sớm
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
