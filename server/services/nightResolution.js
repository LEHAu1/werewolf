/**
 * Night Resolution Engine — Event-driven pipeline
 *
 * Kiến trúc:
 *   - Mỗi "effect" là 1 object { type, priority, data }
 *   - Pipeline gồm các Handler, mỗi handler xử lý 1 loại effect
 *   - Thêm role mới = đăng ký handler mới, không sửa code cũ
 *
 * Flow:
 *   1. buildEffectQueue(room)  → tạo danh sách effect từ nightActions
 *   2. runPipeline(ctx)        → chạy từng handler theo priority
 *   3. Mỗi handler có thể:
 *        - kill / save / curse / swap player trong ctx
 *        - emit thêm effect mới vào queue (ví dụ: lover chain)
 *        - set ctx.earlyWin để kết thúc sớm
 */

const { ROLES, WOLF_ROLES, WIN_CONDITIONS } = require('../constants');

// ─── Effect Types ─────────────────────────────────────────────────────────────
const FX = {
  SWAP_ROLES:   'SWAP_ROLES',    // Mad Scientist
  WOLF_ATTACK:  'WOLF_ATTACK',   // Sói tấn công
  GUARD_SHIELD: 'GUARD_SHIELD',  // Bảo vệ đánh dấu shield
  WITCH_SAVE:   'WITCH_SAVE',    // Phù thủy cứu
  WOLF_CURSE:   'WOLF_CURSE',    // Sói nguyền
  WITCH_POISON: 'WITCH_POISON',  // Phù thủy đầu độc
  ANGEL_CHECK:  'ANGEL_CHECK',   // Thiên sứ check early win
  LOVER_CHAIN:  'LOVER_CHAIN',   // Cặp đôi chết theo
};

// Priority thấp hơn = chạy trước
const PRIORITY = {
  [FX.SWAP_ROLES]:   10,
  [FX.WOLF_ATTACK]:  20,
  [FX.GUARD_SHIELD]: 30,
  [FX.WITCH_SAVE]:   40,
  [FX.WOLF_CURSE]:   50,
  [FX.WITCH_POISON]: 60,
  [FX.ANGEL_CHECK]:  70,
  [FX.LOVER_CHAIN]:  80,
};

// ─── Context ──────────────────────────────────────────────────────────────────
/**
 * Shared mutable context đi qua toàn bộ pipeline
 * @typedef {object} ResolutionContext
 */
function createContext(room) {
  return {
    room,
    players: room.players,       // reference — mutations có hiệu lực ngay
    deadThisNight: new Set(),     // Set<playerId> — tránh double-kill
    shieldedId: null,             // playerId được guard bảo vệ
    wolfSaved: false,             // witch đã dùng save potion chưa
    wolfTargetId: null,           // resolved wolf target
    queue: [],                    // effect queue — handlers có thể push thêm

    // Result
    result: {
      killed: [],
      saved: [],
      cursed: null,
      swapped: null,
      witchKilled: null,
      angelWin: null,
    },
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getPlayer(ctx, id) {
  return ctx.players.find((p) => p.id === id);
}

/**
 * Kill a player — idempotent, tránh double-kill
 */
function killPlayer(ctx, player) {
  if (!player || !player.alive || ctx.deadThisNight.has(player.id)) return false;
  player.alive = false;
  ctx.deadThisNight.add(player.id);
  ctx.result.killed.push(player);
  return true;
}

// ─── Effect Handlers ──────────────────────────────────────────────────────────
// Mỗi handler là hàm (ctx, effect) => void
// Để thêm role mới: tạo handler mới + đăng ký vào HANDLERS

const HANDLERS = {

  /**
   * Mad Scientist: hoán đổi role 2 người trước mọi thứ
   * Role mới có hiệu lực ngay trong đêm này (curse check dùng role mới)
   */
  [FX.SWAP_ROLES]: (ctx, fx) => {
    const { player1Id, player2Id } = fx.data;
    const p1 = getPlayer(ctx, player1Id);
    const p2 = getPlayer(ctx, player2Id);
    if (!p1?.alive || !p2?.alive) return;

    const tmp = p1.role;
    p1.role = p2.role;
    p2.role = tmp;

    // Cập nhật chiefId nếu Trưởng Làng bị swap
    if (ctx.room.chiefId === player1Id) ctx.room.chiefId = player2Id;
    else if (ctx.room.chiefId === player2Id) ctx.room.chiefId = player1Id;

    ctx.result.swapped = {
      player1: { id: p1.id, name: p1.name, newRole: p1.role },
      player2: { id: p2.id, name: p2.name, newRole: p2.role },
    };
  },

  /**
   * Wolf attack: ghi nhận wolf target vào context
   * Chưa kill — để GUARD_SHIELD và WITCH_SAVE check trước
   */
  [FX.WOLF_ATTACK]: (ctx, fx) => {
    const target = getPlayer(ctx, fx.data.targetId);
    if (target?.alive) {
      ctx.wolfTargetId = target.id;
    }
  },

  /**
   * Guard shield: đánh dấu shieldedId
   * Chặn wolf kill. KHÔNG chặn witch poison.
   */
  [FX.GUARD_SHIELD]: (ctx, fx) => {
    ctx.shieldedId = fx.data.targetId;
  },

  /**
   * Witch save: đánh dấu wolfSaved
   * Hủy wolf kill. KHÔNG hủy witch poison.
   */
  [FX.WITCH_SAVE]: (ctx) => {
    ctx.wolfSaved = true;
  },

  /**
   * Wolf curse: nếu wolf target === curse target → biến thành sói thay vì chết
   * Chỉ kích hoạt nếu target KHÔNG được cứu (guard/witch save)
   */
  [FX.WOLF_CURSE]: (ctx, fx) => {
    const { curseTargetId } = fx.data;
    if (!ctx.wolfTargetId || ctx.wolfTargetId !== curseTargetId) return;

    const target = getPlayer(ctx, ctx.wolfTargetId);
    if (!target?.alive) return;

    // Nếu target được cứu → curse không kích hoạt
    if (ctx.shieldedId === ctx.wolfTargetId || ctx.wolfSaved) return;

    // Curse kích hoạt: target trở thành Sói
    target.role = ROLES.WEREWOLF;
    ctx.result.cursed = target;
    // Mất role cũ → nếu là Trưởng Làng thì xóa chiefId
    if (ctx.room.chiefId === target.id) ctx.room.chiefId = null;
    // Đánh dấu wolf target đã được "xử lý" bằng curse → không kill
    ctx.wolfTargetId = null;
  },

  /**
   * Apply wolf kill: thực sự kill wolf target
   * Chạy sau GUARD, WITCH_SAVE, WOLF_CURSE — nếu wolfTargetId vẫn còn thì kill
   *
   * NOTE: handler này không có effect riêng trong queue,
   * nó được gọi ngầm sau WOLF_CURSE bằng cách check ctx.wolfTargetId
   * → xem buildEffectQueue: WOLF_ATTACK tự emit APPLY_WOLF_KILL sau curse
   */
  ['APPLY_WOLF_KILL']: (ctx) => {
    if (!ctx.wolfTargetId) return; // đã bị curse hoặc không có target

    const target = getPlayer(ctx, ctx.wolfTargetId);
    if (!target?.alive) return;

    if (ctx.shieldedId === ctx.wolfTargetId || ctx.wolfSaved) {
      // Target được cứu
      ctx.result.saved.push(target);
    } else {
      killPlayer(ctx, target);
    }
  },

  /**
   * Witch poison: giết thêm 1 người
   * Không bị guard chặn. Bỏ qua nếu target đã chết.
   */
  [FX.WITCH_POISON]: (ctx, fx) => {
    const target = getPlayer(ctx, fx.data.targetId);
    if (!target?.alive) return; // đã chết do wolf → bỏ qua (không double-kill)
    if (killPlayer(ctx, target)) {
      ctx.result.witchKilled = target;
    }
  },

  /**
   * Angel check: nếu Angel bị giết đêm 1 → early win
   * Chạy sau tất cả kill, trước lover chain
   */
  [FX.ANGEL_CHECK]: (ctx) => {
    if (ctx.room.round !== 1 || ctx.room.angelWon) return;

    for (const dead of ctx.result.killed) {
      if (dead.role !== ROLES.ANGEL) continue;
      ctx.room.angelWon = true;
      ctx.result.angelWin = {
        winner: WIN_CONDITIONS.ANGEL,
        reason: `${dead.name} là Thiên Sứ và đã hoàn thành sứ mệnh!`,
        angelId: dead.id,
      };
      return;
    }

    // Angel sống qua đêm 1 → trở thành Dân Làng
    const angel = ctx.players.find((p) => p.role === ROLES.ANGEL && p.alive);
    if (angel) angel.role = ROLES.VILLAGER;
  },

  /**
   * Lover chain: nếu 1 trong cặp đôi chết → người kia chết theo
   * Dùng snapshot deadThisNight tại thời điểm này để tránh vòng lặp
   */
  [FX.LOVER_CHAIN]: (ctx, fx) => {
    const { lovers } = fx.data;
    if (lovers.length !== 2) return;

    const [l1, l2] = lovers;
    const l1Dead = ctx.deadThisNight.has(l1);
    const l2Dead = ctx.deadThisNight.has(l2);

    if (l1Dead && !l2Dead) {
      killPlayer(ctx, getPlayer(ctx, l2));
    } else if (l2Dead && !l1Dead) {
      killPlayer(ctx, getPlayer(ctx, l1));
    }
    // Cả 2 đều chết cùng đêm → không cần làm gì thêm
  },
};

// ─── Build Effect Queue ───────────────────────────────────────────────────────
/**
 * Chuyển nightActions của room thành danh sách effect có priority
 * Để thêm role mới: thêm điều kiện push effect ở đây
 */
function buildEffectQueue(room) {
  const { nightActions, lovers } = room;
  const queue = [];

  const push = (type, data = {}) =>
    queue.push({ type, priority: PRIORITY[type] ?? 99, data });

  // Mad Scientist
  if (nightActions.madScientistSwap) {
    push(FX.SWAP_ROLES, nightActions.madScientistSwap);
  }

  // Wolf attack
  if (nightActions.wolfTarget) {
    push(FX.WOLF_ATTACK, { targetId: nightActions.wolfTarget });
  }

  // Guard shield
  if (nightActions.guardProtected) {
    push(FX.GUARD_SHIELD, { targetId: nightActions.guardProtected });
  }

  // Witch save
  if (nightActions.witchSaved) {
    push(FX.WITCH_SAVE, {});
  }

  // Wolf curse
  if (nightActions.wolfCurseTarget) {
    push(FX.WOLF_CURSE, { curseTargetId: nightActions.wolfCurseTarget });
  }

  // Apply wolf kill (chạy sau curse, priority 55 — giữa WOLF_CURSE=50 và WITCH_POISON=60)
  if (nightActions.wolfTarget) {
    queue.push({ type: 'APPLY_WOLF_KILL', priority: 55, data: {} });
  }

  // Witch poison
  if (nightActions.witchKillTarget) {
    push(FX.WITCH_POISON, { targetId: nightActions.witchKillTarget });
  }

  // Angel check (luôn có — handler tự check round)
  push(FX.ANGEL_CHECK, {});

  // Lover chain
  if (lovers.length === 2) {
    push(FX.LOVER_CHAIN, { lovers });
  }

  // Sắp xếp theo priority
  return queue.sort((a, b) => a.priority - b.priority);
}

// ─── Run Pipeline ─────────────────────────────────────────────────────────────
/**
 * Chạy toàn bộ effect queue qua handlers
 * Handlers có thể push thêm effect vào ctx.queue trong lúc chạy
 */
function runPipeline(ctx) {
  // Merge queue từ buildEffectQueue vào ctx.queue
  while (ctx.queue.length > 0) {
    // Lấy effect có priority thấp nhất (đã sort, nhưng handler có thể push thêm)
    ctx.queue.sort((a, b) => a.priority - b.priority);
    const fx = ctx.queue.shift();

    const handler = HANDLERS[fx.type];
    if (!handler) {
      console.warn(`[NightResolution] No handler for effect: ${fx.type}`);
      continue;
    }

    handler(ctx, fx);

    // Nếu có early win → dừng pipeline
    if (ctx.result.angelWin) break;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────
/**
 * Main entry point — thay thế resolveNight trong gameService
 * @param {Room} room
 * @returns {ResolutionResult}
 */
function resolveNight(room) {
  const ctx = createContext(room);
  ctx.queue = buildEffectQueue(room);
  runPipeline(ctx);
  return ctx.result;
}

/**
 * Đăng ký handler mới từ bên ngoài (dùng khi thêm role mới)
 * @param {string} effectType - tên effect (nên thêm vào FX object)
 * @param {number} priority
 * @param {Function} handler - (ctx, fx) => void
 */
function registerHandler(effectType, priority, handler) {
  PRIORITY[effectType] = priority;
  HANDLERS[effectType] = handler;
}

/**
 * Tạo effect để push vào queue từ handler khác (dùng trong handler động)
 */
function createEffect(type, data = {}) {
  return { type, priority: PRIORITY[type] ?? 99, data };
}

module.exports = {
  resolveNight,
  registerHandler,
  createEffect,
  FX,
  PRIORITY,
  // Export internals cho testing
  buildEffectQueue,
  runPipeline,
  createContext,
};
