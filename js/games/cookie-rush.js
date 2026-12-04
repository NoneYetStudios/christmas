import { loadProfile } from '../shared/storage.js';
import { AudioManager } from '../shared/audio.js';
import { initArcadeNav } from '../shared/nav.js';
import {
  FloatingTextSystem,
  ParticleSystem,
  clamp,
  formatScore,
  initSnowfall,
} from '../shared/fx.js';
import { getCanvasPoint } from '../shared/input.js';
import { createGameShell } from '../shared/game-shell.js';
import { isAnyModalOpen } from '../shared/modal.js';

initSnowfall(document.getElementById('snowBg'), { density: 42, speed: 0.7 });

const SHAPES = [
  { id: 'tree', label: 'Tree Cookie', short: 'Tree', dough: '#b45309' },
  { id: 'snowflake', label: 'Snowflake', short: 'Snowflake', dough: '#c27834' },
  { id: 'star', label: 'Star Cookie', short: 'Star', dough: '#ca8a04' },
  { id: 'gingerbread', label: 'Gingerbread', short: 'Gingerbrd', dough: '#9a4f1b' },
];

const FROSTINGS = [
  { id: 'green', label: 'Green Mint', short: 'Green', color: '#22c55e', rim: '#15803d' },
  { id: 'white', label: 'Snow White', short: 'White', color: '#f8fafc', rim: '#cbd5e1' },
  { id: 'red', label: 'Berry Red', short: 'Red', color: '#ef4444', rim: '#b91c1c' },
  { id: 'gold', label: 'Cocoa Gold', short: 'Gold', color: '#f59e0b', rim: '#b45309' },
];

const SPRINKLES = [
  { id: 'red_sprinkles', label: 'Red Sprinkles', short: 'Red Sprk', colors: ['#ef4444', '#dc2626'] },
  { id: 'blue_sugar', label: 'Blue Sugar', short: 'Blue Sugar', colors: ['#38bdf8', '#e0f2fe'] },
  { id: 'rainbow', label: 'Confetti Mix', short: 'Confetti', colors: ['#ef4444', '#f7c948', '#4ade80', '#c084fc'] },
  { id: 'peppermint', label: 'Peppermint', short: 'Mint Bits', colors: ['#ef4444', '#ffffff'] },
];

const TOPPERS = [
  { id: 'yellow_star', label: 'Yellow Star', short: 'Yel. Star', color: '#fde047' },
  { id: 'candy_cane', label: 'Candy Cane', short: 'Cane', color: '#ef4444' },
  { id: 'holly', label: 'Holly Berry', short: 'Holly', color: '#16a34a' },
  { id: 'sugar_bow', label: 'Sugar Bow', short: 'Bow', color: '#ec4899' },
];

const CATEGORIES = [
  { key: 'shape', title: '1. SHAPE', items: SHAPES },
  { key: 'frosting', title: '2. FROSTING', items: FROSTINGS },
  { key: 'sprinkles', title: '3. SPRINKLES', items: SPRINKLES },
  { key: 'topper', title: '4. TOPPER', items: TOPPERS },
];

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">BEST</span><span class="hud-stat-val" id="hudBest">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">ORDERS</span><span class="hud-stat-val mint" id="hudOrders">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">STREAK</span><span class="hud-stat-val ice" id="hudStreak">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">SPIRIT</span><span class="hud-stat-val crimson" id="hudHearts">♥♥♥♥♥</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');
const btnUndo = document.getElementById('btnUndo');
const btnPeek = document.getElementById('btnPeek');
const btnClear = document.getElementById('btnClear');
const btnServe = document.getElementById('btnServe');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'cookie_rush',
  statsHtml,
  onOpenHelp: () => shell?.openHowToModal(),
  onTogglePause: () => shell?.togglePause(),
});

const particles = new ParticleSystem();
const popups = new FloatingTextSystem();

const game = {
  w: 800,
  h: 520,
  score: 0,
  best: loadProfile().games.cookie_rush?.bestScore || 0,
  ordersDone: 0,
  perfects: 0,
  streak: 0,
  maxCombo: 0,
  level: 1,
  hearts: 5,
  maxHearts: 5,
  orders: [],
  focusedOrderIdx: 0,
  activeTab: 0,
  history: [],
  tray: { shape: null, frosting: null, sprinkles: null, topper: null },
  trayPopAnim: 0,
  spawnCooldown: 0,
  shakeTimer: 0,
  orderIdSeq: 1,
  ticketRects: [],
  tabRects: [],
  optionRects: [],
  trayRect: null,
};

function maxSimultaneousOrders(level) {
  if (level <= 1) return 1;
  if (level <= 3) return 2;
  return 3;
}

function createOrder() {
  const lvl = game.level;
  const includeTopper = lvl >= 2 ? (lvl >= 3 || Math.random() < 0.6) : false;
  const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)].id;
  const frosting = FROSTINGS[Math.floor(Math.random() * FROSTINGS.length)].id;
  const sprinkles = SPRINKLES[Math.floor(Math.random() * SPRINKLES.length)].id;
  const topper = includeTopper ? TOPPERS[Math.floor(Math.random() * TOPPERS.length)].id : null;

  const memoryEnabled = lvl >= 3;
  const previewDur = memoryEnabled ? clamp(4.6 - (lvl - 3) * 0.35, 2.5, 4.6) : 999;
  const maxTime = clamp(21 - (lvl - 1) * 1.4, 11.5, 21);

  return {
    uid: game.orderIdSeq++,
    elfName: ['Pip', 'Tinsel', 'Mochi', 'Holly', 'Bramble', 'Nutmeg'][Math.floor(Math.random() * 6)],
    spec: { shape, frosting, sprinkles, topper },
    timeLeft: maxTime,
    maxTime,
    memoryEnabled,
    previewLeft: previewDur,
    peekTimer: 0,
    peeked: false,
  };
}

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudBest', formatScore(Math.max(game.best, game.score)));
  nav.setStat('hudOrders', String(game.ordersDone));
  nav.setStat('hudStreak', String(game.streak));
  const h = Math.max(0, game.hearts);
  nav.setStat('hudHearts', '♥'.repeat(h) + '♡'.repeat(game.maxHearts - h));

  if (btnPeek) {
    const focused = game.orders[game.focusedOrderIdx];
    const canPeek = Boolean(focused && focused.memoryEnabled && focused.previewLeft <= 0 && focused.peekTimer <= 0);
    btnPeek.disabled = !canPeek;
  }
  if (btnUndo) btnUndo.disabled = game.history.length === 0;
}

function resetGame({ width, height }) {
  game.w = width;
  game.h = height;
  game.score = 0;
  game.best = loadProfile().games.cookie_rush?.bestScore || 0;
  game.ordersDone = 0;
  game.perfects = 0;
  game.streak = 0;
  game.maxCombo = 0;
  game.level = 1;
  game.hearts = 5;
  game.orders = [createOrder()];
  game.focusedOrderIdx = 0;
  game.activeTab = 0;
  game.history = [];
  game.tray = { shape: null, frosting: null, sprinkles: null, topper: null };
  game.trayPopAnim = 0;
  game.spawnCooldown = 0;
  game.shakeTimer = 0;
  particles.items.length = 0;
  popups.items.length = 0;
  syncHud();
}

function clearTray() {
  game.tray = { shape: null, frosting: null, sprinkles: null, topper: null };
  game.history = [];
  game.activeTab = 0;
  syncHud();
}

function undoTray() {
  if (!shell || shell.getState() !== 'playing') return;
  const prev = game.history.pop();
  if (!prev) return;
  game.tray = { ...prev };
  AudioManager.play('click');
  syncHud();
}

function peekFocusedOrder() {
  if (!shell || shell.getState() !== 'playing') return;
  const target = game.orders[game.focusedOrderIdx] || game.orders.find((o) => o.memoryEnabled && o.previewLeft <= 0);
  if (!target || !target.memoryEnabled || target.previewLeft > 0) return;
  target.peekTimer = 1.7;
  target.peeked = true;
  AudioManager.play('click');
  syncHud();
}

function pickIngredient(catIdx, itemIdx) {
  if (!shell || shell.getState() !== 'playing') return;
  const cat = CATEGORIES[catIdx];
  const item = cat?.items[itemIdx];
  if (!cat || !item) return;

  if (cat.key !== 'shape' && !game.tray.shape) {
    // Auto-helpful feedback if player didn't pick cookie shape yet
    popups.add(game.w * 0.5, game.h * 0.5, 'Pick a Cookie Shape first!', { color: '#fde68a', size: 15 });
    game.activeTab = 0;
    AudioManager.play('click');
    return;
  }

  game.history.push({ ...game.tray });
  game.tray[cat.key] = item.id;
  game.trayPopAnim = 1;

  if (cat.key === 'sprinkles') AudioManager.play('sprinklePop');
  else AudioManager.play('frostSquirt');

  // Auto-advance to next unfilled step for effortless flow
  if (cat.key === 'shape' && !game.tray.frosting) game.activeTab = 1;
  else if (cat.key === 'frosting' && !game.tray.sprinkles) game.activeTab = 2;
  else if (cat.key === 'sprinkles' && !game.tray.topper) {
    const focused = game.orders[game.focusedOrderIdx] || game.orders[0];
    if (focused?.spec?.topper) game.activeTab = 3;
  }

  syncHud();
}

function orderMatchesTray(spec, tray) {
  return (
    spec.shape === tray.shape &&
    spec.frosting === tray.frosting &&
    spec.sprinkles === tray.sprinkles &&
    (spec.topper || null) === (tray.topper || null)
  );
}

function describeMismatch(spec, tray) {
  if (spec.shape !== tray.shape) return 'Wrong Cookie Shape!';
  if (spec.frosting !== tray.frosting) return 'Wrong Frosting Color!';
  if (spec.sprinkles !== tray.sprinkles) return 'Wrong Sprinkles!';
  if (spec.topper && !tray.topper) return 'Missing Cookie Topper!';
  if (!spec.topper && tray.topper) return 'No Topper Requested!';
  if (spec.topper !== tray.topper) return 'Wrong Topper!';
  return 'Order Mismatch!';
}

function loseSpirit(reason, x, y) {
  game.hearts -= 1;
  game.streak = 0;
  game.shakeTimer = 0.32;
  AudioManager.play('wrongHit');
  popups.add(x, y, reason, { color: '#fda4af', size: 17, life: 1.3 });
  particles.burst(x, y, { count: 14, colors: ['#ef4444', '#94a3b8'], speedMax: 150 });
  if (game.hearts <= 0) {
    syncHud();
    endRun('Bakery Rush Overwhelmed!');
    return true;
  }
  return false;
}

function serveTray() {
  if (!shell || shell.getState() !== 'playing') return;
  const trayCx = game.w * 0.5;
  const trayCy = game.h * 0.48;

  if (!game.tray.shape) {
    popups.add(trayCx, trayCy - 45, 'Bake a cookie first!', { color: '#fde68a', size: 15 });
    return;
  }

  const matchIdx = game.orders.findIndex((o) => orderMatchesTray(o.spec, game.tray));
  if (matchIdx >= 0) {
    const ord = game.orders[matchIdx];
    game.orders.splice(matchIdx, 1);
    game.focusedOrderIdx = clamp(game.focusedOrderIdx, 0, Math.max(0, game.orders.length - 1));

    game.ordersDone += 1;
    game.perfects += 1;
    game.streak += 1;
    if (game.streak > game.maxCombo) game.maxCombo = game.streak;

    const nextLevel = 1 + Math.floor(game.ordersDone / 4);
    if (nextLevel > game.level) {
      game.level = nextLevel;
      popups.add(game.w * 0.5, 110, `🍪 LEVEL ${game.level}!`, { color: '#7dd3fc', size: 21, life: 1.4 });
      AudioManager.play('milestone');
    }

    const base = ord.spec.topper ? 450 : 300;
    const speedBonus = Math.round((ord.timeLeft / ord.maxTime) * 250);
    const memBonus = ord.memoryEnabled && ord.previewLeft <= 0 && !ord.peeked ? 200 : 0;
    const mult = 1 + Math.min(5, game.streak - 1) * 0.2;
    const gained = Math.round((base + speedBonus + memBonus) * mult);
    game.score += gained;

    if (game.perfects % 8 === 0 && game.hearts < game.maxHearts) {
      game.hearts += 1;
      popups.add(trayCx, trayCy - 86, '+1 SPIRIT ♥', { color: '#86efac', size: 16 });
    }

    AudioManager.play('orderServe');
    popups.add(
      trayCx,
      trayCy - 52,
      `${memBonus > 0 ? '🧠 MEMORY ' : ''}+${formatScore(gained)}`,
      { color: memBonus > 0 ? '#fde047' : '#86efac', size: 19, life: 1.2 }
    );
    particles.burst(trayCx, trayCy, {
      count: 24,
      colors: ['#f7c948', '#4ade80', '#ec4899', '#ffffff'],
      speedMax: 195,
      shape: 'rect',
    });

    clearTray();
    if (game.orders.length === 0) {
      game.orders.push(createOrder());
      game.spawnCooldown = 1.8;
    }
    syncHud();
    return;
  }

  // Wrong serve — compare against focused order for clear feedback
  const focused = game.orders[game.focusedOrderIdx] || game.orders[0];
  const msg = focused ? describeMismatch(focused.spec, game.tray) : 'No Matching Order!';
  clearTray();
  loseSpirit(msg, trayCx, trayCy - 45);
  syncHud();
}

function endRun(headline) {
  shell.finishRun({
    score: game.score,
    headline,
    reason: `You served ${game.ordersDone} freshly decorated ${game.ordersDone === 1 ? 'cookie' : 'cookies'} up to Level ${game.level}!`,
    stats: [
      { label: 'Orders Filled', value: String(game.ordersDone) },
      { label: 'Best Streak', value: String(game.maxCombo) },
      { label: 'Bakery Level', value: String(game.level) },
      { label: 'Peak Spirit', value: `${Math.max(0, game.hearts)}/5` },
    ],
    meta: {
      orders: game.ordersDone,
      perfects: game.perfects,
      max_combo: game.maxCombo,
      level: game.level,
    },
    celebrate: game.ordersDone >= 8,
  });
}

function updateGame(dt, w, h) {
  game.w = w;
  game.h = h;
  game.shakeTimer = Math.max(0, game.shakeTimer - dt);
  game.trayPopAnim = Math.max(0, game.trayPopAnim - dt * 5);
  particles.update(dt);
  popups.update(dt);

  for (let i = game.orders.length - 1; i >= 0; i--) {
    const ord = game.orders[i];
    ord.timeLeft -= dt;
    if (ord.memoryEnabled && ord.previewLeft > 0) {
      ord.previewLeft = Math.max(0, ord.previewLeft - dt);
    }
    if (ord.peekTimer > 0) {
      ord.peekTimer = Math.max(0, ord.peekTimer - dt);
    }
    if (ord.timeLeft <= 0) {
      game.orders.splice(i, 1);
      game.focusedOrderIdx = clamp(game.focusedOrderIdx, 0, Math.max(0, game.orders.length - 1));
      if (loseSpirit(`${ord.elfName}’s Order Expired!`, w * 0.5, 118)) {
        return;
      }
    }
  }

  const targetCount = maxSimultaneousOrders(game.level);
  if (game.orders.length < targetCount) {
    game.spawnCooldown -= dt;
    if (game.orders.length === 0 || game.spawnCooldown <= 0) {
      game.orders.push(createOrder());
      game.spawnCooldown = clamp(4.2 - game.level * 0.35, 1.8, 4.2);
    }
  }
  syncHud();
}

function drawCookieShapePath(ctx, shapeId, r) {
  ctx.beginPath();
  if (shapeId === 'tree') {
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 0.45, -r * 0.25);
    ctx.lineTo(r * 0.26, -r * 0.25);
    ctx.lineTo(r * 0.72, r * 0.32);
    ctx.lineTo(r * 0.44, r * 0.32);
    ctx.lineTo(r * 0.88, r * 0.88);
    ctx.lineTo(-r * 0.88, r * 0.88);
    ctx.lineTo(-r * 0.44, r * 0.32);
    ctx.lineTo(-r * 0.72, r * 0.32);
    ctx.lineTo(-r * 0.26, -r * 0.25);
    ctx.lineTo(-r * 0.45, -r * 0.25);
    ctx.closePath();
  } else if (shapeId === 'star') {
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 1.02 : r * 0.46;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else if (shapeId === 'snowflake') {
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      const rad = i % 2 === 0 ? r * 0.96 : r * 0.66;
      const x = Math.cos(ang) * rad;
      const y = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else {
    // Gingerbread man silhouette (clean rounded badge)
    ctx.arc(0, -r * 0.45, r * 0.38, Math.PI * 0.85, Math.PI * 2.15, false);
    ctx.lineTo(r * 0.85, -r * 0.08);
    ctx.lineTo(r * 0.85, r * 0.22);
    ctx.lineTo(r * 0.38, r * 0.22);
    ctx.lineTo(r * 0.56, r * 0.92);
    ctx.lineTo(r * 0.14, r * 0.92);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-r * 0.14, r * 0.92);
    ctx.lineTo(-r * 0.56, r * 0.92);
    ctx.lineTo(-r * 0.38, r * 0.22);
    ctx.lineTo(-r * 0.85, r * 0.22);
    ctx.lineTo(-r * 0.85, -r * 0.08);
    ctx.closePath();
  }
}

function drawDecoratedCookie(ctx, cx, cy, r, spec, scale = 1) {
  if (!spec.shape) return;
  const shapeObj = SHAPES.find((s) => s.id === spec.shape) || SHAPES[0];
  const frostObj = FROSTINGS.find((f) => f.id === spec.frosting);
  const sprkObj = SPRINKLES.find((s) => s.id === spec.sprinkles);
  const topObj = TOPPERS.find((t) => t.id === spec.topper);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Baked Cookie Base
  drawCookieShapePath(ctx, spec.shape, r);
  ctx.fillStyle = shapeObj.dough;
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.stroke();

  // Frosting Layer
  if (frostObj) {
    ctx.save();
    ctx.scale(0.84, 0.84);
    drawCookieShapePath(ctx, spec.shape, r);
    ctx.fillStyle = frostObj.color;
    ctx.fill();
    ctx.strokeStyle = frostObj.rim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Sprinkles Layer
  if (sprkObj) {
    const offsets = [
      [-0.28, -0.15, 0.4], [0.24, -0.2, -0.5], [0.02, 0.08, 0.8],
      [-0.32, 0.3, -0.3], [0.28, 0.34, 0.6], [-0.08, 0.44, -0.7],
      [0.14, -0.45, 0.2], [-0.15, -0.38, -0.2],
    ];
    offsets.forEach(([ox, oy, rot], i) => {
      ctx.save();
      ctx.translate(ox * r, oy * r);
      ctx.rotate(rot);
      ctx.fillStyle = sprkObj.colors[i % sprkObj.colors.length];
      if (sprkObj.id === 'blue_sugar') {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(2, r * 0.065), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-r * 0.09, -r * 0.035, r * 0.18, r * 0.07);
      }
      ctx.restore();
    });
  }

  // Topper Layer
  if (topObj) {
    ctx.save();
    ctx.translate(0, -r * 0.42);
    if (topObj.id === 'yellow_star') {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 0.26 : r * 0.12;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (topObj.id === 'candy_cane') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(3, r * 0.12);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.34);
      ctx.lineTo(0, -r * 0.04);
      ctx.arc(r * 0.12, -r * 0.04, r * 0.12, Math.PI, 0, false);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (topObj.id === 'holly') {
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(-r * 0.15, 0, r * 0.18, r * 0.09, -0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.15, 0, r * 0.18, r * 0.09, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-r * 0.04, r * 0.04, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.05, r * 0.05, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.ellipse(-r * 0.15, 0, r * 0.15, r * 0.1, -0.2, 0, Math.PI * 2);
      ctx.ellipse(r * 0.15, 0, r * 0.15, r * 0.1, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function getLabel(list, id) {
  return list.find((item) => item.id === id)?.short || '';
}

function renderGame(ctx, w, h) {
  ctx.save();
  if (game.shakeTimer > 0) {
    ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
  }

  // Warm bakery wood background
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2a1610');
  bg.addColorStop(0.58, '#381e15');
  bg.addColorStop(1, '#152529');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 1) Top Order Tickets Rail
  const ticketCount = Math.max(1, game.orders.length);
  const ticketGap = 10;
  const maxTicketW = clamp((w - 28 - (ticketCount - 1) * ticketGap) / ticketCount, 128, 280);
  const totalTicketsW = ticketCount * maxTicketW + (ticketCount - 1) * ticketGap;
  const startTicketX = (w - totalTicketsW) * 0.5;
  const ticketH = 98;
  const ticketY = 10;

  game.ticketRects = [];
  game.orders.forEach((ord, idx) => {
    const tx = startTicketX + idx * (maxTicketW + ticketGap);
    const isFocused = idx === game.focusedOrderIdx;
    const isHidden = ord.memoryEnabled && ord.previewLeft <= 0 && ord.peekTimer <= 0;

    ctx.save();
    ctx.fillStyle = isHidden ? 'rgba(30, 41, 59, 0.94)' : 'rgba(253, 248, 239, 0.95)';
    ctx.strokeStyle = isFocused ? '#f7c948' : 'rgba(247, 201, 72, 0.45)';
    ctx.lineWidth = isFocused ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(tx, ticketY, maxTicketW, ticketH, 12);
    ctx.fill();
    ctx.stroke();

    if (isHidden) {
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🧠 ${ord.elfName}’s Memory Order`, tx + maxTicketW * 0.5, ticketY + 34);
      ctx.fillStyle = '#b8cfd6';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('Tap ticket or PEEK to check', tx + maxTicketW * 0.5, ticketY + 56);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(`+200 Memory Bonus · ${ord.timeLeft.toFixed(0)}s`, tx + maxTicketW * 0.5, ticketY + 74);
    } else {
      // Mini preview cookie on left of ticket
      drawDecoratedCookie(ctx, tx + 32, ticketY + 46, 22, ord.spec, 1);

      ctx.fillStyle = '#3b2218';
      ctx.font = '800 12px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${ord.elfName}’s Order`, tx + 62, ticketY + 21);

      ctx.fillStyle = '#475569';
      ctx.font = '700 11px system-ui, sans-serif';
      const lines = [
        `${getLabel(SHAPES, ord.spec.shape)} · ${getLabel(FROSTINGS, ord.spec.frosting)}`,
        `${getLabel(SPRINKLES, ord.spec.sprinkles)}${ord.spec.topper ? ` + ${getLabel(TOPPERS, ord.spec.topper)}` : ''}`,
      ];
      ctx.fillText(lines[0], tx + 62, ticketY + 41);
      ctx.fillText(lines[1], tx + 62, ticketY + 58);

      if (ord.memoryEnabled && ord.previewLeft > 0) {
        ctx.fillStyle = '#d92b3a';
        ctx.font = '800 10px system-ui, sans-serif';
        ctx.fillText(`Memorize! ${ord.previewLeft.toFixed(1)}s`, tx + 62, ticketY + 76);
      } else {
        ctx.fillStyle = '#15803d';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.fillText(`${ord.timeLeft.toFixed(1)}s left`, tx + 62, ticketY + 76);
      }
    }

    // Countdown bar at bottom of ticket
    const tFrac = clamp(ord.timeLeft / ord.maxTime, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(tx + 8, ticketY + ticketH - 9, maxTicketW - 16, 5);
    ctx.fillStyle = tFrac > 0.45 ? '#22c55e' : tFrac > 0.22 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(tx + 8, ticketY + ticketH - 9, (maxTicketW - 16) * tFrac, 5);
    ctx.restore();

    game.ticketRects.push({ idx, x: tx, y: ticketY, w: maxTicketW, h: ticketH });
  });

  // 2) Center Bakery Cutting Board & Live Cookie
  const dockH = 122;
  const boardTop = ticketY + ticketH + 12;
  const boardBottom = h - dockH - 12;
  const boardCy = (boardTop + boardBottom) * 0.5;
  const boardCx = w * 0.5;
  const boardW = clamp(w * (w < 520 ? 0.72 : 0.55), 240, 360);
  const boardH = clamp(boardBottom - boardTop - 8, 120, 215);

  ctx.save();
  ctx.fillStyle = '#6a3d27';
  ctx.strokeStyle = '#9a6042';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(boardCx - boardW * 0.5, boardCy - boardH * 0.5, boardW, boardH, 20);
  ctx.fill();
  ctx.stroke();

  // Parchment sheet on board
  ctx.fillStyle = '#fdf6e7';
  ctx.beginPath();
  ctx.roundRect(boardCx - boardW * 0.44, boardCy - boardH * 0.42, boardW * 0.88, boardH * 0.84, 12);
  ctx.fill();
  ctx.restore();

  game.trayRect = {
    x: boardCx - boardW * 0.5,
    y: boardCy - boardH * 0.5,
    w: boardW,
    h: boardH,
  };

  if (game.tray.shape) {
    const cookieR = clamp(Math.min(boardW, boardH) * 0.33, 42, 74);
    const popScale = 1 + game.trayPopAnim * 0.1;
    drawDecoratedCookie(ctx, boardCx, boardCy, cookieR, game.tray, popScale);
  } else {
    ctx.save();
    ctx.fillStyle = '#78350f';
    ctx.font = `800 ${w < 480 ? 12 : 14}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    if (w < 480) {
      ctx.fillText('Pick a Cookie Shape', boardCx, boardCy - 6);
      ctx.fillText('below to begin!', boardCx, boardCy + 12);
    } else {
      ctx.fillText('Pick a Cookie Shape below to begin!', boardCx, boardCy + 4);
    }
    ctx.restore();
  }

  // 3) Bottom Ingredient Dock (4 step tabs + 4 large ingredient buttons)
  const dockY = h - dockH;
  ctx.fillStyle = 'rgba(8, 21, 27, 0.9)';
  ctx.fillRect(0, dockY, w, dockH);
  ctx.strokeStyle = 'rgba(247, 201, 72, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, dockY);
  ctx.lineTo(w, dockY);
  ctx.stroke();

  // Step tabs
  const tabGap = 8;
  const tabW = clamp((w - 28 - tabGap * 3) / 4, 72, 180);
  const tabsStartX = (w - (tabW * 4 + tabGap * 3)) * 0.5;
  game.tabRects = [];
  CATEGORIES.forEach((cat, idx) => {
    const rx = tabsStartX + idx * (tabW + tabGap);
    const ry = dockY + 8;
    const isActive = idx === game.activeTab;
    const isDone = Boolean(game.tray[cat.key]);

    ctx.save();
    ctx.fillStyle = isActive ? '#b91c1c' : isDone ? 'rgba(30, 124, 77, 0.45)' : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = isActive ? '#f7c948' : isDone ? '#4ade80' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = isActive ? 2 : 1.2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, tabW, 28, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fdf8ef';
    ctx.font = `800 ${tabW < 92 ? 9.5 : 11}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = `${isDone ? '✓ ' : ''}${cat.title}`;
    ctx.fillText(label, rx + tabW * 0.5, ry + 14.5);
    ctx.restore();

    game.tabRects.push({ idx, x: rx, y: ry, w: tabW, h: 28 });
  });

  // 4 Ingredient Option Buttons
  const activeCat = CATEGORIES[game.activeTab];
  const optGap = 8;
  const optW = clamp((w - 28 - optGap * 3) / 4, 72, 180);
  const optsStartX = (w - (optW * 4 + optGap * 3)) * 0.5;
  const optY = dockY + 44;
  const optH = 68;
  game.optionRects = [];

  activeCat.items.forEach((item, idx) => {
    const ox = optsStartX + idx * (optW + optGap);
    const selected = game.tray[activeCat.key] === item.id;

    ctx.save();
    ctx.fillStyle = selected ? 'rgba(247, 201, 72, 0.24)' : 'rgba(22, 48, 53, 0.92)';
    ctx.strokeStyle = selected ? '#fde047' : 'rgba(247, 201, 72, 0.35)';
    ctx.lineWidth = selected ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.roundRect(ox, optY, optW, optH, 11);
    ctx.fill();
    ctx.stroke();

    // Mini visual preview inside button
    const iconX = ox + optW * 0.5;
    const iconY = optY + 24;
    if (activeCat.key === 'shape') {
      ctx.save();
      ctx.translate(iconX, iconY);
      drawCookieShapePath(ctx, item.id, 14);
      ctx.fillStyle = item.dough;
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    } else if (activeCat.key === 'frosting') {
      ctx.fillStyle = item.color;
      ctx.strokeStyle = item.rim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(iconX, iconY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (activeCat.key === 'sprinkles') {
      item.colors.forEach((c, ci) => {
        ctx.fillStyle = c;
        ctx.fillRect(iconX - 14 + ci * 8, iconY - 5 + (ci % 2) * 6, 7, 4);
      });
    } else {
      drawDecoratedCookie(ctx, iconX, iconY + 6, 15, { shape: 'star', frosting: 'white', sprinkles: null, topper: item.id }, 1);
    }

    ctx.fillStyle = '#fdf8ef';
    ctx.font = `800 ${optW < 92 ? 10 : 11}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${idx + 1}. ${item.short}`, ox + optW * 0.5, optY + 54);
    ctx.restore();

    game.optionRects.push({ idx, x: ox, y: optY, w: optW, h: optH });
  });

  particles.draw(ctx);
  popups.draw(ctx);
  ctx.restore();
}

function hitRect(pt, r) {
  return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!shell || shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);

  for (const r of game.ticketRects) {
    if (hitRect(pt, r)) {
      game.focusedOrderIdx = r.idx;
      const ord = game.orders[r.idx];
      if (ord && ord.memoryEnabled && ord.previewLeft <= 0) {
        ord.peekTimer = 1.7;
        ord.peeked = true;
      }
      AudioManager.play('click');
      syncHud();
      return;
    }
  }

  for (const r of game.tabRects) {
    if (hitRect(pt, r)) {
      game.activeTab = r.idx;
      AudioManager.play('click');
      return;
    }
  }

  for (const r of game.optionRects) {
    if (hitRect(pt, r)) {
      pickIngredient(game.activeTab, r.idx);
      return;
    }
  }

  if (game.trayRect && hitRect(pt, game.trayRect) && game.tray.shape) {
    serveTray();
  }
});

window.addEventListener('keydown', (e) => {
  if (isAnyModalOpen() || !shell || shell.getState() !== 'playing') return;

  if (['1', '2', '3', '4'].includes(e.key)) {
    pickIngredient(game.activeTab, Number(e.key) - 1);
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'q' || e.key === 'Q') {
    e.preventDefault();
    game.activeTab = (game.activeTab + 3) % 4;
    AudioManager.play('click');
  } else if (e.key === 'ArrowRight' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    game.activeTab = (game.activeTab + 1) % 4;
    AudioManager.play('click');
  } else if (e.key === 'Tab') {
    e.preventDefault();
    if (game.orders.length > 0) {
      game.focusedOrderIdx = (game.focusedOrderIdx + 1) % game.orders.length;
      AudioManager.play('click');
      syncHud();
    }
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    undoTray();
  } else if (e.key === 'c' || e.key === 'C') {
    AudioManager.play('click');
    clearTray();
  } else if (e.key === 'h' || e.key === 'H') {
    peekFocusedOrder();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    serveTray();
  }
});

btnUndo?.addEventListener('click', undoTray);
btnPeek?.addEventListener('click', peekFocusedOrder);
btnClear?.addEventListener('click', () => {
  if (!shell || shell.getState() !== 'playing') return;
  AudioManager.play('click');
  clearTray();
});
btnServe?.addEventListener('click', serveTray);

shell = createGameShell({
  gameId: 'cookie_rush',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Decorate festive cookie orders fast at Santa’s Bakery Station!</p>
    <ul>
      <li><strong>Match the Ticket:</strong> Pick the exact Cookie Shape, Frosting, Sprinkles, and Topper (if listed).</li>
      <li><strong>Auto-Advance:</strong> Choosing an ingredient automatically advances to the next step — hit <strong>SERVE ORDER</strong> (or <strong>Enter</strong>) when ready!</li>
      <li><strong>Memory Rush (Level 3+):</strong> Tickets flip after a short preview! Deliver from memory for a <strong>+200 Memory Bonus</strong>, or tap <strong>PEEK</strong> to check again.</li>
      <li><strong>Watch Out:</strong> Serving a mismatched cookie or letting a ticket expire costs 1 Spirit ♥.</li>
    </ul>
  `,
  onStart: resetGame,
  onResize: (w, h) => { game.w = w; game.h = h; },
  onUpdate: (dt, w, h) => updateGame(dt, w, h),
  onRender: (ctx, w, h) => renderGame(ctx, w, h),
});
