/**
 * Game Handler — start_game, start_night, start_day, end_game
 * Orchestrates the main game loop
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, PHASES, ROLES, WOLF_ROLES, PHASE_DURATION, WIN_CONDITIONS, MIN_PLAYERS } = require('../constants');
const actionGuard = require('../utils/actionGuard');
const { emitWitchTurnIfNeeded } = require('./nightHandler');
// handleLoverChain import — lazy (circular dep safe) trong resolveDay
function requireDayHandler() { return require('./dayHandler'); }function registerGameHandlers(socket, io) {
  socket.on(EVENTS.START_GAME, (payload, callback) => {
    try {
      const roomId = socket.data?.roomId;
      const room = roomService.getRoom(roomId);

      if (!room) return callback?.({ success: false, error: 'Phòng không tồn tại' });
      if (room.hostId !== socket.id) return callback?.({ success: false, error: 'Chỉ host mới được bắt đầu game' });
      if (room.phase !== PHASES.WAITING) return callback?.({ success: false, error: 'Game đã bắt đầu' });
      if (room.players.length < MIN_PLAYERS) {
        return callback?.({ success: false, error: `Cần ít nhất ${MIN_PLAYERS} người chơi` });
      }

      // Guard: ngăn double-click start_game
      if (!actionGuard.acquire(room, 'start_game')) {
        return callback?.({ success: false, error: 'Game đang được khởi động' });
      }

      let roles = room.configuredRoles;
      if (!roles || roles.length === 0) {
        roles = gameService.generateDefaultRoles(room.players.length);
      }

      if (roles.length !== room.players.length) {
        while (roles.length < room.players.length) roles.push(ROLES.VILLAGER);
        roles = roles.slice(0, room.players.length);
      }

      const assignResult = gameService.assignRoles(room.players, roles);
      if (!assignResult.success) {
        return callback?.({ success: false, error: assignResult.error });
      }

      room.phase = PHASES.NIGHT;
      io.to(roomId).emit(EVENTS.GAME_STARTED, {
        playerCount: room.players.length,
        roles,
      });

      room.players.forEach((player) => {
        const roleInfo = getRoleInfo(player.role, room);
        io.to(player.socketId).emit(EVENTS.ASSIGN_ROLE, {
          role: player.role,
          ...roleInfo,
        });
      });

      console.log(`[Game] Started in ${roomId} — ${room.players.length} players`);

      // Khởi động vòng lặp phase
      room.round = 1;
      nextPhase(io, room);
    } catch (err) {
      console.error('[Game] start_game error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });
}

/**
 * BỘ ĐIỀU PHỐI PHASE TRUNG TÂM (Engine Core)
 * Chuyển sang phase tiếp theo dựa trên logic game
 */
function nextPhase(io, room) {
  const prevPhase = room.subPhase || PHASES.WAITING;
  let next = null;

  // Xác định phase tiếp theo
  switch (prevPhase) {
    case PHASES.WAITING:
      next = PHASES.NIGHT_CUPID;
      break;

    // --- NIGHT LOOP ---
    case PHASES.NIGHT_CUPID:
      next = PHASES.NIGHT_MAD_SCIENTIST;
      break;
    case PHASES.NIGHT_MAD_SCIENTIST:
      next = PHASES.NIGHT_WOLF;
      break;
    case PHASES.NIGHT_WOLF:
      next = PHASES.NIGHT_SEER;
      break;
    case PHASES.NIGHT_SEER:
      next = PHASES.NIGHT_GUARD;
      break;
    case PHASES.NIGHT_GUARD:
      next = PHASES.NIGHT_WITCH;
      break;
    case PHASES.NIGHT_WITCH:
      next = PHASES.NIGHT_WOLF_CURSE;
      break;
    case PHASES.NIGHT_WOLF_CURSE:
      next = PHASES.NIGHT_RESOLVE;
      break;
    case PHASES.NIGHT_RESOLVE:
      next = PHASES.DAY_ANNOUNCE;
      break;

    // --- DAY LOOP ---
    case PHASES.DAY_ANNOUNCE:
      // Round 1 Day 1 morning: Bầu Mayor
      if (room.round === 1) {
        next = PHASES.DAY_MAYOR_VOTING;
      } else {
        next = PHASES.DAY_DISCUSSION;
      }
      break;
    
    case PHASES.DAY_MAYOR_VOTING:
      next = PHASES.DAY_DISCUSSION;
      break;
    case PHASES.DAY_DISCUSSION:
      next = PHASES.DAY_VOTING;
      break;
    case PHASES.DAY_VOTING:
      next = PHASES.DAY_RESOLVE;
      break;
    case PHASES.DAY_RESOLVE:
      room.round++;
      roomService.resetNightActions(room);
      room.actionQueue = []; // Reset queue cho đêm mới
      next = PHASES.NIGHT_CUPID; // Vòng lại đêm (Cupid/Scientist sẽ tự skip ở round > 1)
      break;

    default:
      next = PHASES.ENDED;
  }

  // Cập nhật state
  room.subPhase = next;
  room.phase = next.startsWith('night') ? PHASES.NIGHT : PHASES.DAY;
  if (next === PHASES.ENDED) room.phase = PHASES.ENDED;

  // Xử lý logic đặc thù cho từng Phase (Auto-skip nếu không cần thiết)
  if (shouldSkipPhase(room, next)) {
    return nextPhase(io, room);
  }

  // Resolve ngay lập tức nếu là phase xử lý logic (không cần timer)
  if (next === PHASES.NIGHT_RESOLVE) {
    return resolveNightActions(io, room);
  }
  if (next === PHASES.DAY_MAYOR_VOTING) {
    // Không skip phase này vì đây là phase bầu chọn, trừ khi chỉ có 1 người alive (không thể)
  }
  if (next === PHASES.DAY_RESOLVE) {
    return resolveDayResolve(io, room);
  }

  // Start Timer cho Phase hiện tại
  const duration = room.config.durations[next] || 30000;
  startPhaseTimer(io, room, duration, () => {
    if (next === PHASES.DAY_MAYOR_VOTING) {
      resolveMayorVoting(io, room);
    } else {
      nextPhase(io, room);
    }
  });

  // Thông báo cụ thể cho từng Role (vẫn giữ các event đặc thù cho turn-based actions)
  notifyPhaseStart(io, room);

  // Xử lý Hunter nếu có
  if (room.hunterPending) {
    const hunter = roomService.getPlayer(room, room.hunterPending);
    if (hunter) {
      io.to(hunter.socketId).emit('hunter_turn', {
        targets: alivePlayers.map(p => ({ id: p.id, name: p.name }))
      });
    }
  }

  console.log(`[Phase] ${room.id} -> ${next} (Round ${room.round})`);
}

/**
 * Helper để kiểm tra và kích hoạt Hunter nếu họ vừa chết
 */
function triggerHunterIfNeeded(io, room, deadPlayers) {
  const hunter = deadPlayers.find(p => p.role === ROLES.HUNTER);
  if (hunter) {
    room.hunterPending = hunter.id;
    // Notify hunter through nextPhase -> notifyPhaseStart or direct emit
    // Ở đây ta set state, event sẽ được gửi ở notifyPhaseStart của phase tiếp theo
  }
}

/**
 * Xử lý khi Trưởng Làng chết: Cho phép truyền chức trong 20s
 */
function triggerMayorSuccession(io, room, deadPlayers) {
  const mayor = deadPlayers.find(p => p.isMayor);
  if (!mayor) return false;

  console.log(`[Game] Mayor ${mayor.name} died in ${room.id}. Waiting for succession...`);
  
  // Thông báo Mayor chọn người kế nhiệm
  io.to(mayor.socketId).emit('chief_must_transfer', {
    alivePlayers: roomService.getAlivePlayers(room).map(p => ({ id: p.id, name: p.name }))
  });

  // Tạm dừng phase controller trong 20 giây để Mayor truyền chức
  // Nếu Mayor truyền chức sớm, handler chief_transfer sẽ gọi nextPhase.
  // Nếu hết 20s không chọn, timer này sẽ tự động chuyển phase.
  room.timers.mayorSuccession = setTimeout(() => {
    if (!room.timers.mayorSuccession) return; // Đã truyền chức xong
    console.log(`[Game] Mayor succession timeout in ${room.id} — title lost.`);
    mayor.isMayor = false;
    room.timers.mayorSuccession = null;
    nextPhase(io, room);
  }, 20000);

  return true;
}

/**
 * Gửi event notify cho các role tương ứng khi đến lượt
 */
function notifyPhaseStart(io, room) {
  const alivePlayers = roomService.getAlivePlayers(room);

  switch (room.subPhase) {
    case PHASES.NIGHT_CUPID:
      const cupid = alivePlayers.find(p => p.role === ROLES.CUPID);
      if (cupid) {
        io.to(cupid.socketId).emit('cupid_turn', {
          players: alivePlayers.filter(p => p.id !== cupid.id).map(p => ({ id: p.id, name: p.name }))
        });
      }
      break;

    case PHASES.NIGHT_MAD_SCIENTIST:
      const scientist = alivePlayers.find(p => p.role === ROLES.MAD_SCIENTIST);
      if (scientist) {
        io.to(scientist.socketId).emit('mad_scientist_turn', {
          players: alivePlayers.filter(p => p.id !== scientist.id).map(p => ({ id: p.id, name: p.name }))
        });
      }
      break;

    case PHASES.NIGHT_WOLF:
      const aliveWolves = alivePlayers.filter(p => WOLF_ROLES.has(p.role));
      aliveWolves.forEach(wolf => {
        io.to(wolf.socketId).emit('wolf_info', {
          wolves: aliveWolves.map(w => ({ id: w.id, name: w.name, role: w.role })),
          targets: alivePlayers.filter(p => !WOLF_ROLES.has(p.role)).map(p => ({ id: p.id, name: p.name })),
        });
      });
      break;

    case PHASES.NIGHT_SEER:
      const seer = alivePlayers.find(p => p.role === ROLES.SEER);
      if (seer) {
        io.to(seer.socketId).emit('seer_turn', {
          targets: alivePlayers.filter(p => p.id !== seer.id).map(p => ({ id: p.id, name: p.name })),
        });
      }
      break;

    case PHASES.NIGHT_GUARD:
      const guard = alivePlayers.find(p => p.role === ROLES.GUARD);
      if (guard) {
        io.to(guard.socketId).emit('guard_turn', {
          targets: alivePlayers.map(p => ({ id: p.id, name: p.name })),
          lastProtected: room.nightActions.guardLastProtected
        });
      }
      break;

    case PHASES.NIGHT_WITCH:
      const witch = alivePlayers.find(p => p.role === ROLES.WITCH);
      if (witch) {
        io.to(witch.socketId).emit('witch_turn', {
          wolfTarget: room.nightActions.wolfTarget,
          wolfTargetName: room.nightActions.wolfTarget ? roomService.getPlayer(room, room.nightActions.wolfTarget)?.name : null,
          hasSavePotion: !room.nightActions.witchSaved,
          hasKillPotion: !room.nightActions.witchKilled,
          targets: alivePlayers.map(p => ({ id: p.id, name: p.name }))
        });
      }
      break;

    case PHASES.NIGHT_WOLF_CURSE:
      const curser = alivePlayers.find(p => p.role === ROLES.WOLF_CURSE);
      if (curser && !room.nightActions.wolfCurseDone) {
        io.to(curser.socketId).emit('curse_turn', {
          targets: alivePlayers.filter(p => !WOLF_ROLES.has(p.role)).map(p => ({ id: p.id, name: p.name }))
        });
      }
      break;

    case PHASES.DAY_ANNOUNCE:
      const result = room.lastNightResult || { killed: [], saved: [], cursed: null, swapped: null };
      io.to(room.id).emit('night_result', {
        deaths: result.killed.map(p => ({ id: p.id, name: p.name, role: p.role })),
        saved: result.saved.map(p => ({ id: p.id, name: p.name })),
        cursed: result.cursed ? { id: result.cursed.id, name: result.cursed.name } : null,
        swapped: result.swapped
      });
      break;
    
    case PHASES.DAY_MAYOR_VOTING:
      io.to(room.id).emit('mayor_voting_started', {
        candidates: alivePlayers.map(p => ({ id: p.id, name: p.name }))
      });
      break;

    case PHASES.DAY_VOTING:
      io.to(room.id).emit('voting_started', {
        totalVoters: alivePlayers.length
      });
      break;
  }
}

/**
 * Xử lý kết quả bầu Trưởng Làng
 */
function resolveMayorVoting(io, room) {
  const alivePlayers = roomService.getAlivePlayers(room);
  const mayorId = gameService.tallyVotes(room.mayorVotes, alivePlayers);
  
  if (mayorId) {
    const player = roomService.getPlayer(room, mayorId);
    if (player) {
      player.isMayor = true;
      io.to(room.id).emit('mayor_elected', { id: player.id, name: player.name });
    }
  }

  // Clear mayorVotes sau khi bầu xong
  room.mayorVotes = {};
  setTimeout(() => nextPhase(io, room), 3000);
}

/**
 * Kiểm tra xem có nên bỏ qua một phase không (role chết, round không khớp...)
 */
function shouldSkipPhase(room, phase) {
  const alivePlayers = roomService.getAlivePlayers(room);

  switch (phase) {
    case PHASES.NIGHT_CUPID:
      if (room.round !== 1) return true;
      return !alivePlayers.some(p => p.role === ROLES.CUPID);
    
    case PHASES.NIGHT_MAD_SCIENTIST:
      if (room.round !== 1) return true;
      return !alivePlayers.some(p => p.role === ROLES.MAD_SCIENTIST);

    case PHASES.NIGHT_WOLF:
      return !alivePlayers.some(p => WOLF_ROLES.has(p.role));

    case PHASES.NIGHT_SEER:
      return !alivePlayers.some(p => p.role === ROLES.SEER);

    case PHASES.NIGHT_GUARD:
      return !alivePlayers.some(p => p.role === ROLES.GUARD);

    case PHASES.NIGHT_WITCH:
      return !alivePlayers.some(p => p.role === ROLES.WITCH);

    case PHASES.NIGHT_WOLF_CURSE:
      const curser = alivePlayers.find(p => p.role === ROLES.WOLF_CURSE);
      return !curser || room.nightActions.wolfCurseDone;

    default:
      return false;
  }
}

/**
 * Xử lý tập trung Action Queue ban đêm
 */
function resolveNightActions(io, room) {
  console.log(`[Game] Resolving Night ${room.round} actions...`);
  
  const result = gameService.resolveNight(room);
  room.lastNightResult = result;

  // Step 9: Trigger Hunter if died in night
  triggerHunterIfNeeded(io, room, result.killed);

  // Step 10 & 11: Check Angel & Win Condition
  if (result.angelWin) {
    return endGame(io, room, result.angelWin);
  }

  const win = gameService.checkWinCondition(room);
  if (win) {
    return setTimeout(() => endGame(io, room, win), 1500);
  }

  // 15-20s cho Mayor truyền chức nếu Mayor chết
  if (triggerMayorSuccession(io, room, result.killed)) {
    return; // Dừng dã, chờ truyền chức hoặc timeout
  }

  // Tự động chuyển sang DAY_ANNOUNCE
  setTimeout(() => nextPhase(io, room), 1000);
}

/**
 * Xử lý kết quả Vote ban ngày
 */
function resolveDayResolve(io, room) {
  const alivePlayers = roomService.getAlivePlayers(room);
  const executeId = gameService.tallyVotes(room.dayVotes, alivePlayers, room.chiefId);
  
  let executed = null;
  if (executeId) {
    const player = roomService.getPlayer(room, executeId);
    if (player && player.alive) {
      // Angel check
      const angelWin = gameService.checkAngelWin(room, player, 'day');
      if (angelWin) {
        player.alive = false;
        io.to(room.id).emit(EVENTS.PLAYER_EXECUTED, { executed: player, angelWin: true });
        return endGame(io, room, angelWin);
      }
      
      player.alive = false;
      executed = { id: player.id, name: player.name, role: player.role };
      
      // Step 5: Trigger Hunter / Lover Chain
      requireDayHandler().handleLoverChain(io, room, room.id, player.id);
      triggerHunterIfNeeded(io, room, [player]);
    }
  }

  io.to(room.id).emit(EVENTS.PLAYER_EXECUTED, {
    executed,
    noExecution: !executed,
    votes: room.dayVotes
  });

  // Check win condition
  const win = gameService.checkWinCondition(room);
  if (win) {
    return setTimeout(() => endGame(io, room, win), 2000);
  }

  // Mayor succession check
  if (executed) {
    const deadPlayer = roomService.getPlayer(room, executed.id);
    if (deadPlayer && triggerMayorSuccession(io, room, [deadPlayer])) {
      return; 
    }
  }

  // Chuyển sang Next Phase (Night 1 của round tiếp theo)
  setTimeout(() => nextPhase(io, room), 3000);
}


function endGame(io, room, winCondition) {
  room.phase = PHASES.ENDED;
  roomService.clearRoomTimers(room);

  const fullResults = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    alive: p.alive,
    isWinner: determineWinner(p, winCondition, room),
  }));

  io.to(room.id).emit(EVENTS.END_GAME, {
    winner: winCondition.winner,
    reason: winCondition.reason,
    players: fullResults,
    lovers: room.lovers,
    rounds: room.round,
  });

  console.log(`[Game] Ended in ${room.id} — Winner: ${winCondition.winner}`);
}


// ─── Helpers ──────────────────────────────────────────────────────────────────

function startPhaseTimer(io, room, duration, onTimeout) {
  roomService.clearRoomTimers(room);
  room.endsAt = Date.now() + duration;

  // Emit room_state ngay lập tức để sync timer
  emitRoomState(io, room);

  // Thêm interval 1s để sync timeLeft
  room.timers.stateSync = setInterval(() => {
    emitRoomState(io, room);
  }, 1000);

  room.timers.phase = setTimeout(() => {
    clearInterval(room.timers.stateSync);
    room.timers.stateSync = null;
    onTimeout();
  }, duration);
}

/**
 * emitRoomState — SINGLE SOURCE OF TRUTH
 * Gửi toàn bộ trạng thái phòng cho từng người chơi (đã lọc info)
 */
function emitRoomState(io, room) {
  if (!room) return;
  room.players.forEach((player) => {
    if (!player.socketId) return;

    // Tailored Players list (Reveal rules)
    const tailoredPlayers = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      isHost: p.isHost,
      isMayor: p.isMayor,
      // Chỉ hiện role của bản thân, của đồng đội Sói, hoặc của người đã chết
      role: (p.id === player.id || !p.alive || (WOLF_ROLES.has(player.role) && WOLF_ROLES.has(p.role))) 
        ? p.role 
        : null
    }));

    const state = {
      id: room.id,
      name: room.name,
      phase: room.phase,
      subPhase: room.subPhase,
      round: room.round,
      gameStarted: room.phase !== PHASES.WAITING,
      hostId: room.hostId,
      chiefId: room.chiefId,
      endsAt: room.endsAt,
      timeLeft: room.endsAt ? Math.max(0, Math.ceil((room.endsAt - Date.now()) / 1000)) : null,
      players: tailoredPlayers,
      myPlayer: {
        id: player.id,
        name: player.name,
        role: player.role,
        alive: player.alive,
        isHost: player.isHost,
        isLover: player.isLover,
        partnerName: player.loverId ? room.players.find(lp => lp.id === player.loverId)?.name : null
      },
      lastNightResult: room.subPhase === PHASES.DAY_ANNOUNCE ? room.lastNightResult : undefined,
    };

    io.to(player.socketId).emit('room_state', state);
  });
}

function getRoleInfo(role, room) {
  const roleData = {
    description: ROLE_DESCRIPTIONS[role] || 'Người dân làng bình thường.',
    team: WOLF_ROLES.has(role) ? 'wolf' : (role === ROLES.ANGEL ? 'third-party' : 'village'),
  };

  if (WOLF_ROLES.has(role)) {
    const wolves = room.players.filter((p) => WOLF_ROLES.has(p.role));
    roleData.teammates = wolves.map((w) => ({ id: w.id, name: w.name }));
  }

  return roleData;
}

const ROLE_DESCRIPTIONS = {
  Werewolf:     'Bạn là Ma Sói! Mỗi đêm bầu chọn một người dân để giết.',
  WolfCurse:    'Bạn là Sói Nguyền! Một lần trong game, nguyền 1 người — nếu sói giết họ đêm đó, họ trở thành sói thay vì chết.',
  Seer:         'Bạn là Tiên Tri! Mỗi đêm xem bản chất (sói/không sói) của một người.',
  Witch:        'Bạn là Phù Thủy! Có 1 bình cứu và 1 bình độc dùng trong suốt game.',
  Guard:        'Bạn là Hiệp Sĩ! Mỗi đêm bảo vệ một người khỏi Ma Sói. Không bảo vệ cùng 1 người 2 đêm liên tiếp.',
  Cupid:        'Bạn là Thần Tình Yêu! Đêm đầu tiên chọn 2 người thành đôi tình nhân.',
  Hunter:       'Bạn là Thợ Săn! Khi chết, bạn kéo theo một người cùng chết.',
  Villager:     'Bạn là Dân Làng! Hãy tìm ra Ma Sói qua thảo luận và bỏ phiếu.',
  MadScientist: 'Bạn là Bác Học Điên! Một lần trong game, hoán đổi role của 2 người bất kỳ.',
  VillageChief: 'Bạn là Trưởng Làng! Phiếu bầu của bạn có giá trị gấp đôi. Khi chết, truyền quyền cho người khác.',
  Angel:        'Bạn là Thiên Sứ! Thắng nếu bị giết đêm đầu hoặc bị treo cổ ngày đầu. Nếu sống qua ngày 1, bạn trở thành Dân Làng.',
};

function buildPublicVoteSummary(votes, alivePlayers) {
  const playerMap = Object.fromEntries(alivePlayers.map((p) => [p.id, p.name]));
  const tally = {};
  for (const [voterId, targetId] of Object.entries(votes)) {
    if (playerMap[targetId]) {
      const voter = alivePlayers.find(p => p.id === voterId);
      const weight = voter?.isMayor ? 2 : 1;
      tally[targetId] = (tally[targetId] || 0) + weight;
    }
  }
  return Object.entries(tally).map(([id, count]) => ({ id, name: playerMap[id], count }));
}

function determineWinner(player, winCondition, room) {
  const { winner } = winCondition;
  if (winner === WIN_CONDITIONS.ANGEL) return player.id === winCondition.angelId;
  if (winner === WIN_CONDITIONS.LOVERS) return room.lovers.includes(player.id);
  if (winner === WIN_CONDITIONS.WOLF) return WOLF_ROLES.has(player.role);
  if (winner === WIN_CONDITIONS.VILLAGE) return !WOLF_ROLES.has(player.role) && player.role !== ROLES.ANGEL;
  return false;
}

function startPhaseTimer(io, room, duration, onEnd) {
  if (room.timers.phase) {
    clearTimeout(room.timers.phase);
    clearInterval(room.timers.countdown);
  }

  const startedAt = Date.now();
  const endsAt = startedAt + duration;

  io.to(room.id).emit(EVENTS.PHASE_TIMER, {
    endsAt,
    duration,
  });

  const WARN_AT = [30, 10];
  room.timers.warnTimeouts = WARN_AT.map((sec) => {
    const delay = duration - sec * 1000;
    if (delay <= 0) return null;
    return setTimeout(() => {
      if (room.phase === 'ended') return;
      io.to(room.id).emit(EVENTS.PHASE_TIMER, { endsAt, remaining: sec, warning: true });
    }, delay);
  }).filter(Boolean);

  room.timers.phase = setTimeout(() => {
    room.timers.warnTimeouts?.forEach(clearTimeout);
    onEnd();
  }, duration);
}

/**
 * BUG-09 FIX: Hunter Timeout
 * Khi hunter chết và cần bắn, bắt đầu 30s countdown.
 * Nếu hunter không phản hồi, tự động skip + check win + tiếp tục game.
 * @param {SocketIO.Server} io
 * @param {Room} room
 */
function triggerHunterTimeout(io, room) {
  if (room.timers.hunterTimeout) clearTimeout(room.timers.hunterTimeout);

  room.timers.hunterTimeout = setTimeout(() => {
    if (!room.hunterPending) return; // hunter đã bắn trước đó

    console.log(`[Game] Hunter timeout in ${room.id} — auto-skip`);
    room.hunterPending = null;

    // Check win sau khi bỏ qua hunter shot
    const win = gameService.checkWinCondition(room);
    if (win) {
      endGame(io, room, win);
      return;
    }

    // Chỉ tiếp tục round mới nếu ĐANG trong resolveDay context (phase = ENDED tạm)
    // Nếu đang trong startDay context, DAY_STARTED sẽ được emit tiếp theo
    // Check: nếu round không tăng thì chúng ta đang trong startDay → game flow tự tiếp tục
    // Nếu cần tiếp tục round mới (từ resolveDay), cần advance
    if (room._hunterFromResolveDay) {
      delete room._hunterFromResolveDay;
      room.round++;
      roomService.resetNightActions(room);
      room.actionQueue = [];
      setTimeout(() => nextPhase(io, room), PHASE_DURATION.TRANSITION + 2000);
    }
  }, 30000);
}

module.exports = { registerGameHandlers, nextPhase, endGame, triggerHunterTimeout };
