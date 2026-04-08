/**
 * logicTests.js — Unit tests cho các kịch bản role và xử lý xung đột
 */
const { createMockRoom, createMockIo, createMockPlayer } = require('./mockEngine');
const gameService = require('../server/services/gameService');
const { ROLES, PHASES } = require('../server/constants');

const assert = (condition, message) => {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    process.exit(1);
  }
  console.log(`✅ PASSED: ${message}`);
};

/**
 * Test: Sói giết người bình thường
 */
function testWolfKill() {
  const room = createMockRoom(4);
  room.players[0].role = ROLES.WEREWOLF;
  room.players[1].role = ROLES.VILLAGER;
  
  // Giả lập action của sói
  room.nightActions.wolfTarget = 'p2';
  
  const result = gameService.resolveNight(room);
  
  assert(result.killed.length === 1, 'Sói phải giết được 1 người');
  assert(result.killed[0].id === 'p2', 'Người bị giết phải là p2');
}

/**
 * Test: Sự bảo vệ của Bảo vệ (Guard)
 */
function testGuardProtection() {
  const room = createMockRoom(4);
  room.players[0].role = ROLES.WEREWOLF;
  room.players[1].role = ROLES.VILLAGER;
  room.players[2].role = ROLES.GUARD;
  
  room.nightActions.wolfTarget = 'p2';
  room.nightActions.guardProtected = 'p2'; // Bảo vệ p2
  
  const result = gameService.resolveNight(room);
  
  assert(result.killed.length === 0, 'Bảo vệ phải chặn được sói');
  assert(result.saved.some(p => p.id === 'p2'), 'p2 phải nằm trong danh xãnh được cứu');
}

/**
 * Test: Phù thủy cứu người
 */
function testWitchSave() {
  const room = createMockRoom(4);
  room.players[0].role = ROLES.WEREWOLF;
  room.players[1].role = ROLES.VILLAGER;
  room.players[2].role = ROLES.WITCH;
  
  room.nightActions.wolfTarget = 'p2';
  room.nightActions.witchSaved = true; // Phù thủy dùng bình cứu
  
  const result = gameService.resolveNight(room);
  
  assert(result.killed.length === 0, 'Phù thủy phải cứu được người');
}

/**
 * Test: Cupid chết chùm
 */
function testCupidBond() {
  const room = createMockRoom(6);
  room.players[0].role = ROLES.WEREWOLF;
  room.players[1].role = ROLES.VILLAGER; // p2
  room.players[2].role = ROLES.VILLAGER; // p3
  
  room.lovers = ['p2', 'p3'];
  room.nightActions.wolfTarget = 'p2';
  
  const result = gameService.resolveNight(room);
  
  assert(result.killed.length === 2, 'Cả 2 tình nhân phải chết');
  assert(result.killed.some(p => p.id === 'p3'), 'p3 phải chết theo p2');
}

/**
 * Test: Sói nguyền (Wolf Curse)
 */
function testWolfCurse() {
  const room = createMockRoom(4);
  room.players[0].role = ROLES.WEREWOLF;
  room.players[1].role = ROLES.VILLAGER;
  room.players[2].role = ROLES.WOLF_CURSE;
  
  room.nightActions.wolfTarget = 'p2';
  room.nightActions.wolfCurseTarget = 'p2'; // Nguyền p2
  
  const result = gameService.resolveNight(room);
  
  assert(result.killed.length === 0, 'Người bị nguyền không được chết');
  assert(room.players.find(p => p.id === 'p2').role === ROLES.WEREWOLF, 'p2 phải trở thành Sói');
}

/**
 * Test: Voting và Trưởng làng (Mayor weight)
 */
function testVotingWeights() {
  const votes = {
    'p1': 'p3', // p1 là host/voter bình thường
    'p2': 'p4', // p2 sẽ là Mayor
  };
  
  const players = [
    createMockPlayer('p1', 'Voter 1'),
    createMockPlayer('p2', 'Mayor'),
    createMockPlayer('p3', 'Target A'),
    createMockPlayer('p4', 'Target B'),
  ];
  
  players[1].isMayor = true; // Set p2 làm Mayor
  
  // Case A: Mayor vote cho p4 -> p4 phải có 2 phiếu. p3 có 1 phiếu.
  const winner = gameService.tallyVotes(votes, players, 'p2');
  assert(winner === 'p4', 'Mayor (2 phiếu) phải thắng Voter 1 (1 phiếu)');
}

// Chạy tất cả test
console.log('--- BẮT ĐẦU UNIT TESTS LOGIC ---');
try {
  testWolfKill();
  testGuardProtection();
  testWitchSave();
  testCupidBond();
  testWolfCurse();
  testVotingWeights();
  console.log('--- TẤT CẢ UNIT TESTS HOÀN THÀNH ---');
} catch (e) {
  console.error('Test suite failed with error:', e);
  process.exit(1);
}
