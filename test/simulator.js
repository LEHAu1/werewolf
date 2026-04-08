/**
 * simulator.js — Giả lập 100 ván đấu Ma Sói tự động với Bots
 */
const { createMockRoom, createMockIo } = require('./mockEngine');
const gameService = require('../server/services/gameService');
const { PHASES, ROLES } = require('../server/constants');

// Mocking io globally for the simulator
const io = createMockIo();

/**
 * Lớp điều khiển Bot Player
 */
class GameBot {
  constructor(player, room) {
    this.player = player;
    this.room = room;
  }

  // Quyết định hành động ban đêm
  actNight() {
    if (!this.player.alive) return;

    const aliveOthers = this.room.players.filter(p => p.id !== this.player.id && p.alive);
    if (aliveOthers.length === 0) return;

    const target = aliveOthers[Math.floor(Math.random() * aliveOthers.length)];

    switch (this.player.role) {
      case ROLES.WEREWOLF:
        this.room.nightActions.wolfTarget = target.id;
        break;
      case ROLES.SEER:
        this.room.nightActions.seerChecked = true;
        break;
      case ROLES.GUARD:
        this.room.nightActions.guardProtected = target.id;
        break;
      case ROLES.WITCH:
        // Ngẫu nhiên cứu hoặc giết
        if (Math.random() > 0.5 && !this.room.nightActions.witchSaved) {
          this.room.nightActions.witchSaved = true;
        } else if (Math.random() > 0.8) {
          this.room.nightActions.witchKilled = true;
          this.room.nightActions.witchKillTarget = target.id;
        }
        break;
      case ROLES.CUPID:
        if (!this.room.nightActions.cupidDone) {
          this.room.lovers = [this.player.id, target.id];
          this.room.nightActions.cupidDone = true;
        }
        break;
      case ROLES.WOLF_CURSE:
        if (Math.random() > 0.7) this.room.nightActions.wolfCurseTarget = target.id;
        break;
    }
  }

  // Quyết định vote ban ngày
  actVote() {
    if (!this.player.alive) return;
    const aliveOthers = this.room.players.filter(p => p.id !== this.player.id && p.alive);
    const target = aliveOthers[Math.floor(Math.random() * aliveOthers.length)];
    if (target) {
      this.room.dayVotes[this.player.id] = target.id;
    }
  }
}

/**
 * Chạy 1 ván đấu
 */
function runOneGame(gameId) {
  const room = createMockRoom(12);
  
  // Gán Roles đa dạng
  const roles = [
    ROLES.WEREWOLF, ROLES.WEREWOLF, ROLES.WOLF_CURSE,
    ROLES.SEER, ROLES.GUARD, ROLES.WITCH, ROLES.HUNTER, ROLES.CUPID, ROLES.ANGEL,
    ROLES.MAD_SCIENTIST, ROLES.VILLAGER, ROLES.VILLAGER
  ];
  room.players.forEach((p, i) => p.role = roles[i]);

  const bots = room.players.map(p => new GameBot(p, room));
  let round = 1;
  let winner = null;

  while (!winner && round < 50) { // Giới hạn 50 rounds tránh loop vô tận
    // --- NIGHT ---
    // Bots act
    bots.forEach(bot => bot.actNight());
    
    // Resolve Night
    const nightResult = gameService.resolveNight(room);
    
    // Check Win
    winner = gameService.checkWinCondition(room);
    if (winner) break;

    // --- DAY ---
    // Bots vote
    room.dayVotes = {};
    bots.forEach(bot => bot.actVote());
    
    // Tally Votes
    const executedId = gameService.tallyVotes(room.dayVotes, room.players.filter(p => p.alive));
    if (executedId) {
      const executed = room.players.find(p => p.id === executedId);
      if (executed) {
        executed.alive = false;
        // Check Hunter trigger
        if (executed.role === ROLES.HUNTER) {
           const target = room.players.find(p => p.alive && p.id !== executed.id);
           if (target) target.alive = false;
        }
      }
    }

    winner = gameService.checkWinCondition(room);
    round++;
  }

  return { winner: winner?.winner || 'TIE', rounds: round };
}

/**
 * Chạy giả lập 100 ván
 */
function startSimulation(count = 100) {
  console.log(`--- BẮT ĐẦU GIẢ LẬP ${count} VÁN ĐẤU ---`);
  const stats = { village: 0, wolf: 0, lovers: 0, angel: 0, tie: 0 };
  const totalRounds = [];

  for (let i = 1; i <= count; i++) {
    const result = runOneGame(i);
    if (result.winner === 'village') stats.village++;
    else if (result.winner === 'wolf') stats.wolf++;
    else if (result.winner === 'lovers') stats.lovers++;
    else if (result.winner === 'angel') stats.angel++;
    else stats.tie++;
    
    totalRounds.push(result.rounds);
    if (i % 20 === 0) console.log(`Đã chạy ${i} ván...`);
  }

  const avgRounds = (totalRounds.reduce((a, b) => a + b, 0) / count).toFixed(1);

  console.log('\n--- KẾT QUẢ GIẢ LẬP ---');
  console.table({
    'Số ván': count,
    'Dân làng thắng': stats.village,
    'Ma sói thắng': stats.wolf,
    'Tình nhân thắng': stats.lovers,
    'Thiên sứ thắng': stats.angel,
    'Hòa/Lỗi': stats.tie,
    'Vòng đời TB': avgRounds
  });
}

startSimulation(100);
