/**
 * Game Handler — start_game, start_night, start_day, end_game
 * Orchestrates the main game loop
 */

const roomService = require('../services/roomService');
const gameService = require('../services/gameService');
const { EVENTS, PHASES, ROLES, WOLF_ROLES, PHASE_DURATION, WIN_CONDITIONS, MIN_PLAYERS } = require('../constants');

/**
 * Register game lifecycle handlers
 */
function registerGameHandlers(socket, io) {
  /**
   * start_game — Host only
   */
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

      // Use configured roles or auto-generate
      let roles = room.configuredRoles;
      if (!roles || roles.length === 0) {
        roles = gameService.generateDefaultRoles(room.players.length);
      }

      // Validate role count
      if (roles.length !== room.players.length) {
        // Auto-adjust: pad with villagers or trim
        while (roles.length < room.players.length) roles.push(ROLES.VILLAGER);
        roles = roles.slice(0, room.players.length);
      }

      // Assign roles
      const assignResult = gameService.assignRoles(room.players, roles);
      if (!assignResult.success) {
        return callback?.({ success: false, error: assignResult.error });
      }

      room.phase = PHASES.NIGHT;
      room.round = 1;

      callback?.({ success: true });

      // Broadcast game started (without roles)
      io.to(roomId).emit(EVENTS.GAME_STARTED, {
        playerCount: room.players.length,
        roles: roles, // Just role names list (not who has what)
      });

      // Send each player their secret role individually
      room.players.forEach((player) => {
        const roleInfo = getRoleInfo(player.role, room);
        io.to(player.socketId).emit(EVENTS.ASSIGN_ROLE, {
          role: player.role,
          ...roleInfo,
        });
      });

      console.log(`[Game] Started in ${roomId} — ${room.players.length} players`);

      // Start first night after a delay (let players read their roles)
      setTimeout(() => {
        startNight(io, room);
      }, PHASE_DURATION.TRANSITION + 2000);
    } catch (err) {
      console.error('[Game] start_game error:', err);
      callback?.({ success: false, error: 'Lỗi server' });
    }
  });
}

/**
 * Start Night Phase
 */
function startNight(io, room) {
  roomService.resetNightActions(room);
  room.phase = PHASES.NIGHT;

  const alivePlayers = roomService.getAlivePlayers(room);

  // Public broadcast
  io.to(room.id).emit(EVENTS.NIGHT_STARTED, {
    round: room.round,
    alivePlayers: alivePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
    })),
  });

  // Send role-specific info
  // Wolves: see each other
  const aliveWolves = alivePlayers.filter((p) => WOLF_ROLES.has(p.role));
  aliveWolves.forEach((wolf) => {
    io.to(wolf.socketId).emit('wolf_info', {
      wolves: aliveWolves.map((w) => ({ id: w.id, name: w.name })),
      targets: alivePlayers
        .filter((p) => !WOLF_ROLES.has(p.role))
        .map((p) => ({ id: p.id, name: p.name })),
    });
  });

  // Seer: list of alive targets
  const seer = alivePlayers.find((p) => p.role === ROLES.SEER);
  if (seer) {
    io.to(seer.socketId).emit('seer_turn', {
      targets: alivePlayers
        .filter((p) => p.id !== seer.id)
        .map((p) => ({ id: p.id, name: p.name })),
    });
  }

  // Cupid: only on first night
  if (room.round === 1) {
    const cupid = alivePlayers.find((p) => p.role === ROLES.CUPID);
    if (cupid && !room.nightActions.cupidDone) {
      io.to(cupid.socketId).emit('cupid_turn', {
        players: alivePlayers
          .filter((p) => p.id !== cupid.id)
          .map((p) => ({ id: p.id, name: p.name })),
      });
    }
  }

  // Witch: sees wolf target (if they have potions left)
  const witch = alivePlayers.find((p) => p.role === ROLES.WITCH);
  if (witch) {
    const hasSavePotion = !room.nightActions.witchSaved;
    const hasKillPotion = !room.nightActions.witchKilled;
    // Wait for wolf votes before showing witch info
    // We'll emit witch info after night timeout is approaching
    setTimeout(() => {
      io.to(witch.socketId).emit('witch_turn', {
        wolfTarget: room.nightActions.wolfTarget,
        wolfTargetName: room.nightActions.wolfTarget
          ? roomService.getPlayer(room, room.nightActions.wolfTarget)?.name
          : null,
        hasSavePotion,
        hasKillPotion,
        targets: alivePlayers.map((p) => ({ id: p.id, name: p.name })),
      });
    }, PHASE_DURATION.NIGHT - 15000); // 15s before night ends
  }

  // Guard: list of targets
  const guard = alivePlayers.find((p) => p.role === ROLES.GUARD);
  if (guard) {
    io.to(guard.socketId).emit('guard_turn', {
      targets: alivePlayers
        .filter((p) => p.id !== guard.id)
        .map((p) => ({ id: p.id, name: p.name })),
    });
  }

  // Timer countdown broadcast
  startPhaseTimer(io, room, PHASE_DURATION.NIGHT, () => {
    startDay(io, room);
  });

  console.log(`[Game] Night ${room.round} started in ${room.id}`);
}

/**
 * Start Day Phase — resolve night, announce deaths
 */
function startDay(io, room) {
  if (room.phase !== PHASES.NIGHT) return;
  room.phase = PHASES.DAY;

  // Resolve night actions
  const nightResult = gameService.resolveNight(room);

  // Build death announcements
  const deaths = nightResult.killed.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
  }));

  // Check win condition
  const win = gameService.checkWinCondition(room);
  if (win) {
    endGame(io, room, win);
    return;
  }

  const alivePlayers = roomService.getAlivePlayers(room);

  io.to(room.id).emit(EVENTS.DAY_STARTED, {
    round: room.round,
    deaths,
    alivePlayers: alivePlayers.map((p) => ({ id: p.id, name: p.name, alive: p.alive })),
    saved: nightResult.saved.map((p) => ({ id: p.id, name: p.name })),
  });

  console.log(
    `[Game] Day ${room.round} started in ${room.id} — Deaths: ${deaths.map((d) => d.name).join(', ') || 'none'}`
  );

  // Day discussion + vote timer
  startPhaseTimer(io, room, PHASE_DURATION.DAY, () => {
    resolveDay(io, room);
  });
}

/**
 * Resolve day votes — execute player
 */
function resolveDay(io, room) {
  if (room.phase !== PHASES.DAY) return;

  const alivePlayers = roomService.getAlivePlayers(room);
  const executeId = gameService.tallyVotes(room.dayVotes, alivePlayers);

  let executed = null;
  if (executeId) {
    const player = roomService.getPlayer(room, executeId);
    if (player && player.alive) {
      player.alive = false;
      executed = { id: player.id, name: player.name, role: player.role };

      // Lover chain reaction
      if (room.lovers.includes(player.id)) {
        const otherId = room.lovers.find((id) => id !== player.id);
        const other = roomService.getPlayer(room, otherId);
        if (other?.alive) {
          other.alive = false;
          io.to(room.id).emit('lover_died', {
            died: { id: other.id, name: other.name, role: other.role },
            reason: `${player.name} chết, tình nhân ${other.name} cũng qua đời...`,
          });
        }
      }
    }
  }

  io.to(room.id).emit(EVENTS.PLAYER_EXECUTED, {
    executed,
    noExecution: !executed,
    votes: buildPublicVoteSummary(room.dayVotes, alivePlayers),
  });

  // Check win condition
  const win = gameService.checkWinCondition(room);
  if (win) {
    setTimeout(() => endGame(io, room, win), 2000);
    return;
  }

  // Next round
  room.round++;
  setTimeout(() => startNight(io, room), PHASE_DURATION.TRANSITION + 2000);
}

/**
 * End game — broadcast full results
 */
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

function getRoleInfo(role, room) {
  const roleData = {
    description: ROLE_DESCRIPTIONS[role] || 'Người dân làng bình thường.',
    team: WOLF_ROLES.has(role) ? 'wolf' : 'village',
  };

  // Wolf: see fellow wolves
  if (WOLF_ROLES.has(role)) {
    const wolves = room.players.filter((p) => WOLF_ROLES.has(p.role));
    roleData.teammates = wolves.map((w) => ({ id: w.id, name: w.name }));
  }

  return roleData;
}

const ROLE_DESCRIPTIONS = {
  Werewolf: 'Bạn là Ma Sói! Mỗi đêm bầu chọn một người dân để giết.',
  Seer: 'Bạn là Tiên Tri! Mỗi đêm có thể xem bản chất thật của một người.',
  Witch: 'Bạn là Phù Thủy! Có 1 bình cứu và 1 bình độc dùng trong suốt game.',
  Guard: 'Bạn là Hiệp Sĩ! Mỗi đêm bảo vệ một người khỏi Ma Sói.',
  Cupid: 'Bạn là Thần Tình Yêu! Đêm đầu tiên chọn 2 người thành đôi tình nhân.',
  Hunter: 'Bạn là Thợ Săn! Khi chết, bạn có thể kéo theo một người cùng chết.',
  Villager: 'Bạn là Dân Làng! Hãy tìm ra Ma Sói thông qua thảo luận và bỏ phiếu.',
};

function buildPublicVoteSummary(votes, alivePlayers) {
  const playerMap = Object.fromEntries(alivePlayers.map((p) => [p.id, p.name]));
  const tally = {};
  for (const targetId of Object.values(votes)) {
    if (playerMap[targetId]) {
      tally[targetId] = (tally[targetId] || 0) + 1;
    }
  }
  return Object.entries(tally).map(([id, count]) => ({ id, name: playerMap[id], count }));
}

function determineWinner(player, winCondition, room) {
  const { winner } = winCondition;
  if (winner === WIN_CONDITIONS.LOVERS) {
    return room.lovers.includes(player.id);
  }
  if (winner === WIN_CONDITIONS.WOLF) {
    return WOLF_ROLES.has(player.role);
  }
  if (winner === WIN_CONDITIONS.VILLAGE) {
    return !WOLF_ROLES.has(player.role);
  }
  return false;
}

function startPhaseTimer(io, room, duration, onEnd) {
  // Clear any existing timer
  if (room.timers.phase) {
    clearTimeout(room.timers.phase);
    clearInterval(room.timers.countdown);
  }

  let remaining = Math.floor(duration / 1000);

  // Broadcast countdown every second
  room.timers.countdown = setInterval(() => {
    remaining--;
    io.to(room.id).emit(EVENTS.PHASE_TIMER, { remaining });
    if (remaining <= 0) {
      clearInterval(room.timers.countdown);
    }
  }, 1000);

  // End-of-phase callback
  room.timers.phase = setTimeout(() => {
    clearInterval(room.timers.countdown);
    onEnd();
  }, duration);
}

module.exports = {
  registerGameHandlers,
  startNight,
  startDay,
  endGame,
};
