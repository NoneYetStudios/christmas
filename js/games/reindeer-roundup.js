import { loadProfile } from '../shared/storage.js';
import { AudioManager } from '../shared/audio.js';
import { initArcadeNav } from '../shared/nav.js';
import {
  FloatingTextSystem,
  ParticleSystem,
  clamp,
  formatScore,
  initSnowfall,
  randRange,
} from '../shared/fx.js';
import { bindHoldButton, getCanvasPoint } from '../shared/input.js';
import { createGameShell } from '../shared/game-shell.js';
import { isAnyModalOpen } from '../shared/modal.js';

initSnowfall(document.getElementById('snowBg'), { density: 48, speed: 0.75 });

const NAMED_DEFS = {
  rudolph: {
    id: 'rudolph',
    name: 'Rudolph',
    color: '#92400e',
    coat: '#b45309',
    noseColor: '#ef4444',
    r: 22,
    speedMult: 1.42,
    points: 450,
    tagColor: '#fda4af',
  },
  dasher: {
    id: 'dasher',
    name: 'Dasher',
    color: '#78350f',
    coat: '#a16207',
    scarfColor: '#e2e8f0',
    r: 22,
    speedMult: 1.24,
    points: 420,
    tagColor: '#bae6fd',
  },
  prancer: {
    id: 'prancer',
    name: 'Prancer',
    color: '#854d0e',
    coat: '#ca8a04',
    scarfColor: '#facc15',
    r: 21,
    speedMult: 1.2,
    points: 400,
    tagColor: '#fde68a',
  },
  comet: {
    id: 'comet',
    name: 'Comet',
    color: '#475569',
    coat: '#64748b',
    scarfColor: '#38bdf8',
    r: 23,
    speedMult: 1.18,
    points: 480,
    tagColor: '#7dd3fc',
  },
  blitzen: {
    id: 'blitzen',
    name: 'Blitzen',
    color: '#5c2d16',
    coat: '#7c2d12',
    scarfColor: '#f59e0b',
    r: 26,
    speedMult: 1.14,
    points: 520,
    tagColor: '#fbbf24',
  },
};

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">BEST</span><span class="hud-stat-val" id="hudBest">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">ROUND</span><span class="hud-stat-val mint" id="hudRound">1</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">LEFT</span><span class="hud-stat-val ice" id="hudLeft">0/0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">TIME</span><span class="hud-stat-val crimson" id="hudTime">00:36</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');
const btnLasso = document.getElementById('btnLasso');
const btnDash = document.getElementById('btnDash');
const btnGadget = document.getElementById('btnGadget');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'reindeer_roundup',
  statsHtml,
  onOpenHelp: () => shell?.openHowToModal(),
  onTogglePause: () => shell?.togglePause(),
});

const particles = new ParticleSystem();
const popups = new FloatingTextSystem();

const keys = { up: false, down: false, left: false, right: false };

const game = {
  w: 800,
  h: 520,
  margin: 16,
  paddock: { x: 260, y: 18, w: 280, h: 105, gateX1: 330, gateX2: 470, gateY: 123 },
  score: 0,
  best: loadProfile().games.reindeer_roundup?.bestScore || 0,
  round: 1,
  roundsCleared: 0,
  capturedTotal: 0,
  namedCaptured: 0,
  roundTotal: 0,
  roundCaptured: 0,
  combo: 0,
  maxCombo: 0,
  comboTimer: 0,
  multiHerdCount: 0,
  multiHerdTimer: 0,
  timeLeft: 36,
  elapsed: 0,
  roundClearTimer: 0,
  escapeBannerTimer: 0,
  pickupSpawnTimer: 6,
  elf: {
    x: 400,
    y: 360,
    r: 13,
    vx: 0,
    vy: 0,
    facingX: 0,
    facingY: -1,
    dashTimer: 0,
    dashCooldown: 0,
    cocoaTimer: 0,
    goldenLassoTimer: 0,
    lassoCooldown: 0,
    heldGadget: null, // 'fence' | 'treats' | null
    stepTimer: 0,
  },
  reindeer: [],
  obstacles: [],
  pickups: [],
  fences: [],
  treats: [],
  tracks: [],
  whistleRings: [],
  lassoFx: [],
  joystick: { active: false, pointerId: null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0 },
  mouseHold: { active: false, x: 0, y: 0 },
  uidSeq: 1,
};

function computeYardGeom(w, h) {
  game.w = w;
  game.h = h;
  const m = 16;
  game.margin = m;
  const padW = clamp(w * 0.36, 148, 290);
  const padH = clamp(h * 0.21, 86, 120);
  const padX = (w - padW) * 0.5;
  const padY = m + 2;
  const gateW = clamp(padW * 0.56, 86, 156);
  const gateX1 = (w - gateW) * 0.5;
  const gateX2 = gateX1 + gateW;
  game.paddock = { x: padX, y: padY, w: padW, h: padH, gateX1, gateX2, gateY: padY + padH };

  // Keep elf safely inside bounds on resize
  game.elf.x = clamp(game.elf.x, m + 16, w - m - 16);
  game.elf.y = clamp(game.elf.y, m + 16, h - m - 16);
}

function buildObstaclesForRound(roundNum) {
  const obs = [];
  const count = clamp(1 + roundNum, 2, 7);
  const { w, h, margin, paddock } = game;
  const minY = paddock.gateY + 46;
  const maxY = h - margin - 42;
  const minX = margin + 44;
  const maxX = w - margin - 44;

  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 25; attempt++) {
      const ox = randRange(minX, Math.max(minX + 10, maxX));
      const oy = randRange(minY, Math.max(minY + 10, maxY));
      const r = i % 2 === 0 ? 22 : 20;
      // Avoid paddock funnel corridor and elf start position
      if (oy < paddock.gateY + 70 && Math.abs(ox - w * 0.5) < 95) continue;
      if (Math.hypot(ox - w * 0.5, oy - h * 0.72) < 75) continue;
      if (obs.some((o) => Math.hypot(o.x - ox, o.y - oy) < o.r + r + 48)) continue;
      obs.push({
        x: ox,
        y: oy,
        r,
        type: i % 2 === 0 ? 'hay' : 'crate',
      });
      break;
    }
  }
  game.obstacles = obs;
}

function makeReindeer(specialKey = null, idx = 0, total = 2) {
  const pad = game.paddock;
  const def = specialKey ? NAMED_DEFS[specialKey] : null;
  const spread = total > 1 ? ((idx / (total - 1)) - 0.5) * (pad.gateX2 - pad.gateX1 - 38) : 0;
  const startX = clamp((pad.gateX1 + pad.gateX2) * 0.5 + spread, pad.x + 26, pad.x + pad.w - 26);
  const startY = pad.y + pad.h * 0.52;
  const burstAng = Math.PI * 0.5 + randRange(-0.55, 0.55);
  const burstSpeed = randRange(210, 290);

  return {
    uid: game.uidSeq++,
    specialKey,
    name: def ? def.name : null,
    color: def ? def.color : '#854d27',
    coat: def ? def.coat : '#9a5b2f',
    noseColor: def ? def.noseColor : '#3b2218',
    scarfColor: def ? def.scarfColor : '#d92b3a',
    tagColor: def ? def.tagColor : '#fde68a',
    r: def ? def.r : 21,
    speedMult: (def ? def.speedMult : 1.0) * (1 + Math.min(0.38, (game.round - 1) * 0.045)),
    points: def ? def.points : 200,
    x: startX,
    y: startY,
    vx: Math.cos(burstAng) * burstSpeed,
    vy: Math.sin(burstAng) * burstSpeed,
    facing: burstAng,
    escapeTimer: 0.95,
    roamAngle: burstAng,
    roamTimer: randRange(1.0, 2.2),
    pauseTimer: 0,
    panicTimer: 0.95,
    jukeCooldown: randRange(1.0, 2.2),
    cometTimer: randRange(2.5, 4.5),
    lassoedTimer: 0,
    goldenLassoed: false,
    hopPhase: Math.random() * Math.PI * 2,
    trackTimer: 0,
  };
}

function buildRoundRoster(roundNum) {
  const count = clamp(1 + roundNum, 2, 9);
  const specials = [];
  if (roundNum >= 2) specials.push('rudolph');
  if (roundNum >= 3) specials.push('dasher');
  if (roundNum >= 4) specials.push('prancer');
  if (roundNum >= 5) specials.push('comet');
  if (roundNum >= 6) specials.push('blitzen');

  const chosenSpecials = [];
  if (specials.length > 0) {
    // Guarantee the newest unlocked named reindeer appears, plus 1-2 extra named buddies in high rounds
    chosenSpecials.push(specials[specials.length - 1]);
    const extraCount = roundNum >= 6 ? 2 : roundNum >= 4 ? 1 : 0;
    for (let i = 0; i < extraCount && chosenSpecials.length < count - 1; i++) {
      const cand = specials[Math.floor(Math.random() * (specials.length - 1))];
      if (!chosenSpecials.includes(cand)) chosenSpecials.push(cand);
    }
  }

  const herd = [];
  for (let i = 0; i < count; i++) {
    const sp = i < chosenSpecials.length ? chosenSpecials[i] : null;
    herd.push(makeReindeer(sp, i, count));
  }
  return herd;
}

function startRound(roundNum) {
  game.round = roundNum;
  game.roundCaptured = 0;
  game.fences = [];
  game.treats = [];
  game.pickups = [];
  game.elf.x = game.w * 0.5;
  game.elf.y = clamp(game.h * 0.74, game.paddock.gateY + 90, game.h - game.margin - 26);
  game.elf.vx = 0;
  game.elf.vy = 0;

  buildObstaclesForRound(roundNum);
  game.reindeer = buildRoundRoster(roundNum);
  game.roundTotal = game.reindeer.length;
  game.escapeBannerTimer = 2.0;
  game.pickupSpawnTimer = 4.0;
  AudioManager.play('stampede');
  syncHud();
}

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudBest', formatScore(Math.max(game.best, game.score)));
  nav.setStat('hudRound', String(game.round));
  const remaining = game.reindeer.length;
  nav.setStat('hudLeft', `${game.roundCaptured}/${game.roundTotal}`);
  const secs = Math.max(0, Math.ceil(game.timeLeft));
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  nav.setStat('hudTime', `${mm}:${ss}`);

  if (btnLasso) {
    btnLasso.textContent = game.elf.goldenLassoTimer > 0 ? '🌟 GOLD LASSO' : '🪢 LASSO';
    btnLasso.disabled = game.elf.lassoCooldown > 0 && remaining === 0;
  }
  if (btnDash) {
    btnDash.disabled = game.elf.dashCooldown > 0;
    btnDash.textContent = game.elf.dashCooldown > 0 ? `📢 ${game.elf.dashCooldown.toFixed(1)}s` : '📢 DASH';
  }
  if (btnGadget) {
    const g = game.elf.heldGadget;
    btnGadget.disabled = !g;
    btnGadget.textContent = g === 'fence' ? '🍬 FENCE' : g === 'treats' ? '🥕 TREATS' : '🎁 GADGET';
  }
}

function resetGame({ width, height }) {
  computeYardGeom(width, height);
  game.score = 0;
  game.best = loadProfile().games.reindeer_roundup?.bestScore || 0;
  game.round = 1;
  game.roundsCleared = 0;
  game.capturedTotal = 0;
  game.namedCaptured = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.comboTimer = 0;
  game.multiHerdCount = 0;
  game.multiHerdTimer = 0;
  game.timeLeft = 36;
  game.elapsed = 0;
  game.roundClearTimer = 0;
  game.tracks = [];
  game.whistleRings = [];
  game.lassoFx = [];
  game.elf.dashTimer = 0;
  game.elf.dashCooldown = 0;
  game.elf.cocoaTimer = 0;
  game.elf.goldenLassoTimer = 0;
  game.elf.lassoCooldown = 0;
  game.elf.heldGadget = null;
  game.joystick.active = false;
  game.mouseHold.active = false;
  particles.items.length = 0;
  popups.items.length = 0;

  startRound(1);
}

function spawnYardPickup() {
  if (game.pickups.length >= 2) return;
  const types = ['golden_lasso', 'cocoa', 'fence', 'treats'];
  const type = types[Math.floor(Math.random() * types.length)];
  const { w, h, margin, paddock, obstacles } = game;

  for (let attempt = 0; attempt < 20; attempt++) {
    const px = randRange(margin + 36, w - margin - 36);
    const py = randRange(paddock.gateY + 40, h - margin - 36);
    if (obstacles.some((o) => Math.hypot(o.x - px, o.y - py) < o.r + 30)) continue;
    game.pickups.push({ type, x: px, y: py, r: 16, life: 13, bob: Math.random() * 6 });
    break;
  }
}

function triggerLasso() {
  if (!shell || shell.getState() !== 'playing' || game.roundClearTimer > 0) return;
  if (game.elf.lassoCooldown > 0) return;

  const isGolden = game.elf.goldenLassoTimer > 0;
  const maxRange = isGolden ? 225 : 138;
  const maxCatches = isGolden ? 2 : 1;

  // Find nearest un-lassoed reindeer in range
  const candidates = game.reindeer
    .filter((r) => r.lassoedTimer <= 0 && r.escapeTimer <= 0)
    .map((r) => ({ r, dist: Math.hypot(r.x - game.elf.x, r.y - game.elf.y) }))
    .filter((item) => item.dist <= maxRange)
    .sort((a, b) => a.dist - b.dist);

  AudioManager.play('lassoThrow');
  if (candidates.length === 0) {
    game.elf.lassoCooldown = 0.65;
    const tx = game.elf.x + game.elf.facingX * 80;
    const ty = game.elf.y + game.elf.facingY * 80;
    game.lassoFx.push({ x1: game.elf.x, y1: game.elf.y, x2: tx, y2: ty, color: isGolden ? '#fde047' : '#d97706', life: 0.18 });
    popups.add(game.elf.x, game.elf.y - 24, 'Missed!', { color: '#cbd5e1', size: 12, life: 0.55 });
    return;
  }

  let caught = 0;
  for (const c of candidates) {
    if (caught >= maxCatches) break;
    c.r.lassoedTimer = isGolden ? 5.5 : 3.4;
    c.r.goldenLassoed = isGolden;
    game.lassoFx.push({ x1: game.elf.x, y1: game.elf.y, x2: c.r.x, y2: c.r.y, color: isGolden ? '#fde047' : '#f59e0b', life: 0.25 });
    particles.burst(c.r.x, c.r.y, { count: 10, colors: [isGolden ? '#fde047' : '#f59e0b', '#ffffff'], speedMax: 120 });
    caught += 1;
  }
  game.elf.lassoCooldown = 0.9;
  AudioManager.play('lassoCatch');
  popups.add(game.elf.x, game.elf.y - 28, isGolden ? '🌟 GOLDEN LASSO!' : '🪢 LASSOED!', {
    color: '#fde047',
    size: 15,
    life: 0.9,
  });
}

function triggerWhistleDash() {
  if (!shell || shell.getState() !== 'playing' || game.roundClearTimer > 0) return;
  if (game.elf.dashCooldown > 0) return;

  game.elf.dashTimer = 0.55;
  game.elf.dashCooldown = 2.8;
  AudioManager.play('whistleDash');
  game.whistleRings.push({ x: game.elf.x, y: game.elf.y, r: 16, maxR: 165, life: 0.4, maxLife: 0.4 });
  particles.burst(game.elf.x, game.elf.y, { count: 12, colors: ['#7dd3fc', '#ffffff'], speedMax: 140 });

  // Whistle shockwave startles & shooes nearby reindeer away from elf
  for (const rd of game.reindeer) {
    const dx = rd.x - game.elf.x;
    const dy = rd.y - game.elf.y;
    const d = Math.hypot(dx, dy);
    if (d < 165 && d > 0.1) {
      rd.panicTimer = Math.max(rd.panicTimer, 1.5);
      rd.pauseTimer = 0;
      const push = 240;
      rd.vx += (dx / d) * push;
      rd.vy += (dy / d) * push;
    }
  }
  syncHud();
}

function deployGadget() {
  if (!shell || shell.getState() !== 'playing' || game.roundClearTimer > 0) return;
  const g = game.elf.heldGadget;
  if (!g) return;

  if (g === 'fence') {
    const angle = Math.atan2(game.elf.facingY, game.elf.facingX) + Math.PI * 0.5;
    const fx = clamp(game.elf.x + game.elf.facingX * 36, game.margin + 40, game.w - game.margin - 40);
    const fy = clamp(game.elf.y + game.elf.facingY * 36, game.paddock.gateY + 26, game.h - game.margin - 30);
    game.fences.push({
      x1: fx - Math.cos(angle) * 44,
      y1: fy - Math.sin(angle) * 44,
      x2: fx + Math.cos(angle) * 44,
      y2: fy + Math.sin(angle) * 44,
      cx: fx,
      cy: fy,
      life: 12,
    });
    AudioManager.play('paperFold');
    popups.add(fx, fy - 18, '🍬 CANDY CANE FENCE!', { color: '#fda4af', size: 14 });
  } else if (g === 'treats') {
    game.treats.push({
      x: game.elf.x,
      y: game.elf.y,
      r: 18,
      life: 7.5,
    });
    AudioManager.play('treatDrop');
    popups.add(game.elf.x, game.elf.y - 22, '🥕 REINDEER TREATS!', { color: '#86efac', size: 14 });
  }

  game.elf.heldGadget = null;
  syncHud();
}

function captureReindeer(rd) {
  game.roundCaptured += 1;
  game.capturedTotal += 1;
  if (rd.specialKey) game.namedCaptured += 1;

  game.combo += 1;
  game.comboTimer = 4.8;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;

  // Multi-herd rapid capture window
  if (game.multiHerdTimer > 0) {
    game.multiHerdCount += 1;
  } else {
    game.multiHerdCount = 1;
  }
  game.multiHerdTimer = 1.9;

  const mult = 1 + Math.min(10, game.combo - 1) * 0.2;
  const goldBonus = rd.goldenLassoed ? 150 : 0;
  const gained = Math.round((rd.points + goldBonus) * mult);
  game.score += gained;

  let multiBonus = 0;
  let multiLabel = '';
  if (game.multiHerdCount === 2) {
    multiBonus = 250;
    multiLabel = 'DOUBLE HERD! +250';
  } else if (game.multiHerdCount === 3) {
    multiBonus = 600;
    multiLabel = 'TRIPLE HERD! +600';
  } else if (game.multiHerdCount >= 4) {
    multiBonus = 1000;
    multiLabel = 'STAMPEDE CLEAR! +1,000';
  }
  game.score += multiBonus;

  const timeBonus = rd.specialKey ? 3.5 : 2.5;
  game.timeLeft = Math.min(48, game.timeLeft + timeBonus);

  AudioManager.play('reindeerCapture', { combo: game.combo });
  const pad = game.paddock;
  const tag = rd.name ? `🦌 ${rd.name.toUpperCase()}! ` : '🦌 ';
  popups.add(rd.x, pad.y + pad.h * 0.65, `${tag}+${formatScore(gained)}`, {
    color: rd.tagColor || '#fde047',
    size: rd.name ? 18 : 15,
    life: 1.15,
  });
  if (multiLabel) {
    popups.add(pad.x + pad.w * 0.5, pad.gateY + 26, multiLabel, { color: '#fde047', size: 17, life: 1.35 });
  }
  particles.burst(rd.x, rd.y, {
    count: rd.name ? 22 : 14,
    colors: ['#fde047', '#4ade80', '#ef4444', '#ffffff'],
    speedMax: 185,
    shape: 'rect',
  });

  if (game.reindeer.length === 0) {
    // Round Cleared!
    game.roundsCleared += 1;
    const roundBonus = 300 * game.round + Math.round(game.timeLeft * 15);
    game.score += roundBonus;
    game.roundClearTimer = 1.65;
    AudioManager.play('milestone');
    popups.add(game.w * 0.5, game.h * 0.45, `🎉 ROUND ${game.round} CLEAR! +${formatScore(roundBonus)}`, {
      color: '#fde047',
      size: 21,
      life: 1.6,
    });
  }
  syncHud();
}

function resolveCircleObstacle(entity, ox, oy, or) {
  const dx = entity.x - ox;
  const dy = entity.y - oy;
  const dist = Math.hypot(dx, dy);
  const minDist = entity.r + or;
  if (dist < minDist && dist > 0.001) {
    const nx = dx / dist;
    const ny = dy / dist;
    entity.x = ox + nx * minDist;
    entity.y = oy + ny * minDist;
    // Slide velocity along tangent
    const vn = entity.vx * nx + entity.vy * ny;
    if (vn < 0) {
      entity.vx -= vn * nx * 1.15;
      entity.vy -= vn * ny * 1.15;
    }
  }
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return { dist: Math.hypot(px - x1, py - y1), cx: x1, cy: y1 };
  const t = clamp(((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2, 0, 1);
  const cx = x1 + t * (x2 - x1);
  const cy = y1 + t * (y2 - y1);
  return { dist: Math.hypot(px - cx, py - cy), cx, cy };
}

function enforceYardAndPaddockWalls(entity) {
  const { w, h, margin, paddock } = game;
  const minX = margin + entity.r;
  const maxX = w - margin - entity.r;
  const minY = margin + entity.r;
  const maxY = h - margin - entity.r;

  if (entity.x < minX) { entity.x = minX; if (entity.vx < 0) entity.vx *= -0.6; }
  if (entity.x > maxX) { entity.x = maxX; if (entity.vx > 0) entity.vx *= -0.6; }
  if (entity.y < minY) { entity.y = minY; if (entity.vy < 0) entity.vy *= -0.6; }
  if (entity.y > maxY) { entity.y = maxY; if (entity.vy > 0) entity.vy *= -0.6; }

  // Paddock side, top, and gate-lip walls block both Elf and Reindeer, leaving only the southern gate open
  const wallThick = 8;
  const segments = [
    [paddock.x, paddock.y, paddock.x, paddock.gateY],
    [paddock.x + paddock.w, paddock.y, paddock.x + paddock.w, paddock.gateY],
    [paddock.x, paddock.y, paddock.x + paddock.w, paddock.y],
    [paddock.x, paddock.gateY, paddock.gateX1, paddock.gateY],
    [paddock.gateX2, paddock.gateY, paddock.x + paddock.w, paddock.gateY],
  ];
  for (const [x1, y1, x2, y2] of segments) {
    const hit = distToSegment(entity.x, entity.y, x1, y1, x2, y2);
    if (hit.dist < entity.r + wallThick) {
      const nx = (entity.x - hit.cx) / Math.max(0.01, hit.dist);
      const ny = (entity.y - hit.cy) / Math.max(0.01, hit.dist);
      entity.x = hit.cx + nx * (entity.r + wallThick);
      entity.y = hit.cy + ny * (entity.r + wallThick);
      const vn = entity.vx * nx + entity.vy * ny;
      if (vn < 0) {
        entity.vx -= vn * nx * 1.2;
        entity.vy -= vn * ny * 1.2;
      }
    }
  }
}

function updateGame(dt, w, h) {
  computeYardGeom(w, h);
  game.elapsed += dt;
  particles.update(dt);
  popups.update(dt);

  for (let i = game.tracks.length - 1; i >= 0; i--) {
    game.tracks[i].life -= dt;
    if (game.tracks[i].life <= 0) game.tracks.splice(i, 1);
  }
  for (let i = game.whistleRings.length - 1; i >= 0; i--) {
    const wr = game.whistleRings[i];
    wr.life -= dt;
    wr.r = wr.maxR * (1 - wr.life / wr.maxLife);
    if (wr.life <= 0) game.whistleRings.splice(i, 1);
  }
  for (let i = game.lassoFx.length - 1; i >= 0; i--) {
    game.lassoFx[i].life -= dt;
    if (game.lassoFx[i].life <= 0) game.lassoFx.splice(i, 1);
  }

  if (game.escapeBannerTimer > 0) game.escapeBannerTimer = Math.max(0, game.escapeBannerTimer - dt);

  if (game.roundClearTimer > 0) {
    game.roundClearTimer -= dt;
    if (game.roundClearTimer <= 0) {
      const nextRound = game.round + 1;
      const addTime = clamp(34 - nextRound * 1.1, 22, 34);
      game.timeLeft = Math.min(48, game.timeLeft + addTime);
      startRound(nextRound);
    }
    return;
  }

  // Countdown timer
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    syncHud();
    shell.finishRun({
      score: game.score,
      headline: 'Santa’s Sleigh Returned!',
      reason: `You rounded up ${game.capturedTotal} reindeer across ${game.roundsCleared} completed ${game.roundsCleared === 1 ? 'round' : 'rounds'}!`,
      stats: [
        { label: 'Reindeer Caught', value: String(game.capturedTotal) },
        { label: 'Rounds Cleared', value: String(game.roundsCleared) },
        { label: 'Named Reindeer', value: String(game.namedCaptured) },
        { label: 'Max Combo', value: `x${game.maxCombo}` },
      ],
      meta: {
        captured: game.capturedTotal,
        rounds: game.roundsCleared,
        max_combo: game.maxCombo,
        named_captured: game.namedCaptured,
      },
      celebrate: game.roundsCleared >= 2,
    });
    return;
  }

  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }
  if (game.multiHerdTimer > 0) {
    game.multiHerdTimer -= dt;
    if (game.multiHerdTimer <= 0) game.multiHerdCount = 0;
  }

  // Spawn pickups
  game.pickupSpawnTimer -= dt;
  if (game.pickupSpawnTimer <= 0) {
    game.pickupSpawnTimer = randRange(7.5, 11.5);
    spawnYardPickup();
  }
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    game.pickups[i].life -= dt;
    game.pickups[i].bob += dt * 4;
    if (game.pickups[i].life <= 0) game.pickups.splice(i, 1);
  }
  for (let i = game.fences.length - 1; i >= 0; i--) {
    game.fences[i].life -= dt;
    if (game.fences[i].life <= 0) game.fences.splice(i, 1);
  }
  for (let i = game.treats.length - 1; i >= 0; i--) {
    game.treats[i].life -= dt;
    if (game.treats[i].life <= 0) game.treats.splice(i, 1);
  }

  // Update Elf movement
  const elf = game.elf;
  elf.dashTimer = Math.max(0, elf.dashTimer - dt);
  elf.dashCooldown = Math.max(0, elf.dashCooldown - dt);
  elf.cocoaTimer = Math.max(0, elf.cocoaTimer - dt);
  elf.goldenLassoTimer = Math.max(0, elf.goldenLassoTimer - dt);
  elf.lassoCooldown = Math.max(0, elf.lassoCooldown - dt);

  let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

  if (ix === 0 && iy === 0 && game.joystick.active) {
    ix = game.joystick.dx;
    iy = game.joystick.dy;
  } else if (ix === 0 && iy === 0 && game.mouseHold.active) {
    const mdx = game.mouseHold.x - elf.x;
    const mdy = game.mouseHold.y - elf.y;
    const md = Math.hypot(mdx, mdy);
    if (md > 12) {
      ix = mdx / md;
      iy = mdy / md;
    }
  }

  const mag = Math.hypot(ix, iy);
  if (mag > 1) { ix /= mag; iy /= mag; }

  let elfSpeed = 240;
  if (elf.cocoaTimer > 0) elfSpeed = 315;
  if (elf.dashTimer > 0) elfSpeed = 385;

  elf.vx = ix * elfSpeed;
  elf.vy = iy * elfSpeed;
  if (mag > 0.15) {
    elf.facingX = ix / Math.max(0.01, mag);
    elf.facingY = iy / Math.max(0.01, mag);
    elf.stepTimer += dt;
    if (elf.stepTimer >= 0.16) {
      elf.stepTimer = 0;
      game.tracks.push({ x: elf.x, y: elf.y + 8, r: 2.5, life: 1.5, color: 'rgba(148, 163, 184, 0.38)' });
    }
  }

  elf.x += elf.vx * dt;
  elf.y += elf.vy * dt;
  for (const obs of game.obstacles) {
    resolveCircleObstacle(elf, obs.x, obs.y, obs.r);
  }
  enforceYardAndPaddockWalls(elf);

  // Collect Pickups
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const p = game.pickups[i];
    if (Math.hypot(p.x - elf.x, p.y - elf.y) <= p.r + elf.r + 6) {
      game.pickups.splice(i, 1);
      AudioManager.play('unlock');
      if (p.type === 'golden_lasso') {
        elf.goldenLassoTimer = 8.0;
        popups.add(p.x, p.y - 16, '🌟 GOLDEN LASSO (8s)!', { color: '#fde047', size: 15 });
      } else if (p.type === 'cocoa') {
        elf.cocoaTimer = 7.0;
        popups.add(p.x, p.y - 16, '☕ TURBO COCOA (7s)!', { color: '#fdba74', size: 15 });
      } else {
        elf.heldGadget = p.type;
        popups.add(p.x, p.y - 16, p.type === 'fence' ? '🍬 GOT CANDY FENCE!' : '🥕 GOT REINDEER TREATS!', {
          color: '#86efac',
          size: 14,
        });
      }
      particles.burst(p.x, p.y, { count: 14, colors: ['#fde047', '#4ade80', '#ffffff'], speedMax: 140 });
    }
  }

  // Update Reindeer AI & Physics
  const pad = game.paddock;
  const gateCx = (pad.gateX1 + pad.gateX2) * 0.5;

  for (let i = game.reindeer.length - 1; i >= 0; i--) {
    const rd = game.reindeer[i];
    rd.hopPhase += dt * (rd.specialKey === 'prancer' ? 14 : 9);
    if (rd.escapeTimer > 0) rd.escapeTimer = Math.max(0, rd.escapeTimer - dt);
    if (rd.panicTimer > 0) rd.panicTimer = Math.max(0, rd.panicTimer - dt);

    // Comet periodic startle pulse
    if (rd.specialKey === 'comet' && rd.escapeTimer <= 0 && rd.lassoedTimer <= 0) {
      rd.cometTimer -= dt;
      if (rd.cometTimer <= 0) {
        rd.cometTimer = randRange(3.8, 5.5);
        game.whistleRings.push({ x: rd.x, y: rd.y, r: 12, maxR: 130, life: 0.45, maxLife: 0.45, color: '#7dd3fc' });
        for (const other of game.reindeer) {
          if (other.uid !== rd.uid && Math.hypot(other.x - rd.x, other.y - rd.y) < 135) {
            other.panicTimer = 1.6;
            other.pauseTimer = 0;
          }
        }
      }
    }

    let ax = 0;
    let ay = 0;

    if (rd.escapeTimer > 0) {
      // Burst straight out of the gate at round start!
      ax = rd.vx * 0.6;
      ay = Math.abs(rd.vy) * 0.7;
    } else if (rd.lassoedTimer > 0) {
      rd.lassoedTimer -= dt;
      // Tow toward Elf, biased smoothly toward paddock gate if Elf is near paddock
      const dx = elf.x - rd.x;
      const dy = elf.y - rd.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 46) {
        const pull = 440;
        ax += (dx / dist) * pull;
        ay += (dy / dist) * pull;
      }
      // Subtle assist toward paddock gate if close to gate
      const gd = Math.hypot(gateCx - rd.x, pad.gateY - rd.y);
      if (gd < 130) {
        ax += ((gateCx - rd.x) / Math.max(1, gd)) * 180;
        ay += ((pad.gateY - 30 - rd.y) / Math.max(1, gd)) * 180;
      }
    } else {
      // Check Reindeer Treats lure first
      let nearestTreat = null;
      let treatDist = 220;
      for (const tr of game.treats) {
        const td = Math.hypot(tr.x - rd.x, tr.y - rd.y);
        if (td < treatDist) {
          treatDist = td;
          nearestTreat = tr;
        }
      }

      const edx = rd.x - elf.x;
      const edy = rd.y - elf.y;
      const elfDist = Math.hypot(edx, edy);
      const fleeRadius = rd.specialKey === 'rudolph' ? 165 : 138;

      if (elfDist < fleeRadius && elfDist > 0.01) {
        rd.pauseTimer = 0;
        const fleeStrength = (1 - elfDist / fleeRadius) * 440 + 180;
        let fx = (edx / elfDist) * fleeStrength;
        let fy = (edy / elfDist) * fleeStrength;

        // Dasher sideways juke!
        if (rd.specialKey === 'dasher') {
          rd.jukeCooldown -= dt;
          if (rd.jukeCooldown <= 0 && elfDist < 115) {
            rd.jukeCooldown = randRange(1.1, 1.9);
            const side = Math.random() < 0.5 ? -1 : 1;
            rd.vx += (-edy / elfDist) * side * 260;
            rd.vy += (edx / elfDist) * side * 260;
            particles.burst(rd.x, rd.y, { count: 7, colors: ['#e2e8f0', '#7dd3fc'], speedMax: 120 });
          }
        }
        ax += fx;
        ay += fy;
        if (elfDist < 76) rd.panicTimer = Math.max(rd.panicTimer, 0.9);
      } else if (nearestTreat && treatDist > 22) {
        ax += ((nearestTreat.x - rd.x) / treatDist) * 260;
        ay += ((nearestTreat.y - rd.y) / treatDist) * 260;
      } else {
        // Roam or occasional pause
        if (rd.pauseTimer > 0) {
          rd.pauseTimer -= dt;
        } else {
          rd.roamTimer -= dt;
          if (rd.roamTimer <= 0) {
            if (Math.random() < 0.16 && rd.panicTimer <= 0) {
              rd.pauseTimer = randRange(0.45, 1.1);
              rd.roamTimer = randRange(1.0, 2.0);
            } else {
              const turnSpan = rd.specialKey === 'prancer' ? 2.6 : 1.5;
              rd.roamAngle += randRange(-turnSpan, turnSpan);
              rd.roamTimer = rd.specialKey === 'prancer' ? randRange(0.45, 0.95) : randRange(1.1, 2.3);
            }
          }
          const roamSpeed = rd.panicTimer > 0 ? 220 : 120;
          ax += Math.cos(rd.roamAngle) * roamSpeed;
          ay += Math.sin(rd.roamAngle) * roamSpeed;
        }
      }

      // Herd flocking + Panic Contagion
      for (let j = 0; j < game.reindeer.length; j++) {
        if (i === j) continue;
        const other = game.reindeer[j];
        const dx = other.x - rd.x;
        const dy = other.y - rd.y;
        const d = Math.hypot(dx, dy);
        if (d < 46 && d > 0.01) {
          // Soft separation so big reindeer don't stack on top of each other
          ax -= (dx / d) * 140;
          ay -= (dy / d) * 140;
        } else if (d < 120 && d > 46 && rd.panicTimer <= 0) {
          // Loose herd cohesion
          ax += (dx / d) * 40;
          ay += (dy / d) * 40;
        }
        if (d < 72 && other.panicTimer > 0.35 && rd.panicTimer <= 0) {
          rd.panicTimer = 1.2;
          rd.pauseTimer = 0;
        }
      }

      // Soft wall & corner repulsion so reindeer stay lively and don't get stuck in corners
      const padEdge = 52;
      if (rd.x < game.margin + padEdge) ax += 190;
      if (rd.x > w - game.margin - padEdge) ax -= 190;
      if (rd.y < game.margin + padEdge && (rd.x < pad.x || rd.x > pad.x + pad.w)) ay += 190;
      if (rd.y > h - game.margin - padEdge) ay -= 190;
    }

    // Integrate velocity & clamp max speed
    rd.vx = rd.vx * Math.pow(0.18, dt) + ax * dt;
    rd.vy = rd.vy * Math.pow(0.18, dt) + ay * dt;
    const maxSpd = (rd.panicTimer > 0 ? 255 : 185) * rd.speedMult * (rd.lassoedTimer > 0 ? 1.35 : 1);
    const curSpd = Math.hypot(rd.vx, rd.vy);
    if (curSpd > maxSpd) {
      rd.vx = (rd.vx / curSpd) * maxSpd;
      rd.vy = (rd.vy / curSpd) * maxSpd;
    }

    rd.x += rd.vx * dt;
    rd.y += rd.vy * dt;
    if (curSpd > 14) {
      rd.facing = Math.atan2(rd.vy, rd.vx);
      rd.trackTimer += dt;
      if (rd.trackTimer >= 0.22) {
        rd.trackTimer = 0;
        game.tracks.push({ x: rd.x, y: rd.y + rd.r * 0.65, r: 3.2, life: 1.6, color: 'rgba(100, 116, 139, 0.35)' });
      }
    }

    // Collide with Hay Bales & Crates
    for (const obs of game.obstacles) {
      resolveCircleObstacle(rd, obs.x, obs.y, obs.r);
    }

    // Collide with temporary Candy Cane Fences (Blitzen smashes right through!)
    for (let fIdx = game.fences.length - 1; fIdx >= 0; fIdx--) {
      const f = game.fences[fIdx];
      const fHit = distToSegment(rd.x, rd.y, f.x1, f.y1, f.x2, f.y2);
      if (fHit.dist < rd.r + 7) {
        if (rd.specialKey === 'blitzen') {
          game.fences.splice(fIdx, 1);
          AudioManager.play('fenceBreak');
          popups.add(f.cx, f.cy - 18, '💥 BLITZEN SMASH!', { color: '#fbbf24', size: 14 });
          particles.burst(f.cx, f.cy, { count: 16, colors: ['#ef4444', '#ffffff', '#fbbf24'], speedMax: 160, shape: 'rect' });
        } else {
          const nx = (rd.x - fHit.cx) / Math.max(0.01, fHit.dist);
          const ny = (rd.y - fHit.cy) / Math.max(0.01, fHit.dist);
          rd.x = fHit.cx + nx * (rd.r + 7);
          rd.y = fHit.cy + ny * (rd.r + 7);
          const vn = rd.vx * nx + rd.vy * ny;
          if (vn < 0) { rd.vx -= vn * nx * 1.3; rd.vy -= vn * ny * 1.3; }
        }
      }
    }

    enforceYardAndPaddockWalls(rd);

    // Check Paddock Capture (only after opening escape stampede finishes)
    if (
      rd.escapeTimer <= 0 &&
      rd.x > pad.x + rd.r * 0.45 &&
      rd.x < pad.x + pad.w - rd.r * 0.45 &&
      rd.y < pad.gateY - rd.r * 0.35 &&
      rd.y > pad.y + rd.r * 0.4
    ) {
      game.reindeer.splice(i, 1);
      captureReindeer(rd);
    }
  }

  syncHud();
}

function drawElf(ctx, elf) {
  ctx.save();
  ctx.translate(elf.x, elf.y);

  // Cocoa or Golden Lasso aura
  if (elf.goldenLassoTimer > 0) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, elf.r + 7 + Math.sin(game.elapsed * 8) * 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (elf.cocoaTimer > 0) {
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, elf.r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 9, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fluttering scarf behind movement
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-elf.facingX * 14, -elf.facingY * 14 + Math.sin(game.elapsed * 12) * 2.5);
  ctx.stroke();

  // Elf tunic & shoulders
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(0, 2, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head & festive pointed elf hat
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, -3, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.moveTo(-8, -5);
  ctx.lineTo(8, -5);
  ctx.lineTo(2, -19);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(2, -19, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawReindeer(ctx, rd) {
  const hop = Math.abs(Math.sin(rd.hopPhase)) * (rd.specialKey === 'prancer' ? 6 : 2.5);
  ctx.save();
  ctx.translate(rd.x, rd.y);

  // Lasso rope to Elf if lassoed
  if (rd.lassoedTimer > 0) {
    ctx.save();
    ctx.strokeStyle = rd.goldenLassoed ? '#fde047' : '#f59e0b';
    ctx.lineWidth = rd.goldenLassoed ? 3.5 : 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(game.elf.x - rd.x, game.elf.y - rd.y);
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, rd.r * 0.65, rd.r * 0.9, rd.r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -hop);

  // Body (big bulky oval rotated along movement/facing)
  ctx.save();
  ctx.rotate(rd.facing);
  ctx.fillStyle = rd.color;
  ctx.beginPath();
  ctx.ellipse(-2, 0, rd.r * 0.92, rd.r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rd.specialKey === 'blitzen' ? '#fbbf24' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = rd.specialKey === 'blitzen' ? 2.5 : 1.5;
  ctx.stroke();

  // Collar / scarf
  ctx.fillStyle = rd.scarfColor;
  ctx.fillRect(rd.r * 0.25, -rd.r * 0.44, 6, rd.r * 0.88);

  // Head
  ctx.fillStyle = rd.coat;
  ctx.beginPath();
  ctx.ellipse(rd.r * 0.66, 0, rd.r * 0.46, rd.r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Antlers
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(rd.r * 0.45, -rd.r * 0.26);
  ctx.lineTo(rd.r * 0.22, -rd.r * 0.82);
  ctx.moveTo(rd.r * 0.32, -rd.r * 0.56);
  ctx.lineTo(rd.r * 0.54, -rd.r * 0.72);
  ctx.moveTo(rd.r * 0.45, rd.r * 0.26);
  ctx.lineTo(rd.r * 0.22, rd.r * 0.82);
  ctx.moveTo(rd.r * 0.32, rd.r * 0.56);
  ctx.lineTo(rd.r * 0.54, rd.r * 0.72);
  ctx.stroke();

  // Eyes & Nose
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(rd.r * 0.76, -4, 2, 0, Math.PI * 2);
  ctx.arc(rd.r * 0.76, 4, 2, 0, Math.PI * 2);
  ctx.fill();

  if (rd.specialKey === 'rudolph') {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.38)';
    ctx.beginPath();
    ctx.arc(rd.r * 1.08, 0, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = rd.noseColor;
  ctx.beginPath();
  ctx.arc(rd.r * 1.06, 0, rd.specialKey === 'rudolph' ? 4.4 : 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Name badge or Panic '!'
  if (rd.name) {
    ctx.fillStyle = 'rgba(8, 21, 27, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-30, -rd.r - 19, 60, 15, 7);
    ctx.fill();
    ctx.fillStyle = rd.tagColor;
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rd.name, 0, -rd.r - 11.5);
  } else if (rd.panicTimer > 0) {
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -rd.r - 8);
  }

  ctx.restore();
}

function renderGame(ctx, w, h) {
  const { margin, paddock } = game;

  // Snowy North Pole Workshop Yard
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#cfe8f7');
  bg.addColorStop(1, '#e8f4fb');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle snow drifts
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.ellipse(w * 0.22, h * 0.45, 95, 45, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.78, h * 0.68, 115, 55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Perimeter Wooden Rail Fence
  ctx.strokeStyle = '#6c3e26';
  ctx.lineWidth = 6;
  ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
  ctx.fillStyle = '#facc15';
  [
    [margin, margin],
    [w - margin, margin],
    [margin, h - margin],
    [w - margin, h - margin],
  ].forEach(([lx, ly]) => {
    ctx.beginPath();
    ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Top-Center Reindeer Paddock
  ctx.save();
  ctx.fillStyle = '#e7c98f';
  ctx.beginPath();
  ctx.roundRect(paddock.x, paddock.y, paddock.w, paddock.h, 10);
  ctx.fill();

  // Hay texture lines inside paddock
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.25)';
  ctx.lineWidth = 2;
  for (let hx = paddock.x + 18; hx < paddock.x + paddock.w - 18; hx += 28) {
    ctx.beginPath();
    ctx.moveTo(hx, paddock.y + 18);
    ctx.lineTo(hx + 10, paddock.y + 32);
    ctx.stroke();
  }

  // Solid Paddock Walls + Open Southern Gate
  ctx.strokeStyle = '#5c3626';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(paddock.gateX1, paddock.gateY);
  ctx.lineTo(paddock.x, paddock.gateY);
  ctx.lineTo(paddock.x, paddock.y);
  ctx.lineTo(paddock.x + paddock.w, paddock.y);
  ctx.lineTo(paddock.x + paddock.w, paddock.gateY);
  ctx.lineTo(paddock.gateX2, paddock.gateY);
  ctx.stroke();

  // Candy-cane gate posts
  [paddock.gateX1, paddock.gateX2].forEach((gx) => {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(gx, paddock.gateY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  // Paddock Sign
  ctx.fillStyle = 'rgba(59, 34, 24, 0.9)';
  ctx.beginPath();
  ctx.roundRect(w * 0.5 - 66, paddock.y + 8, 132, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 11px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🦌 PADDOCK GATE ▼', w * 0.5, paddock.y + 19);
  ctx.restore();

  // Snow Footprints & Hoofprints
  for (const tr of game.tracks) {
    ctx.fillStyle = tr.color;
    ctx.globalAlpha = clamp(tr.life / 1.5, 0, 1);
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Treats & Temporary Candy Cane Fences
  for (const tr of game.treats) {
    ctx.save();
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🥕', tr.x, tr.y + 1);
    ctx.restore();
  }

  for (const f of game.fences) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x1, f.y1);
    ctx.lineTo(f.x2, f.y2);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Yard Obstacles (Hay Bales & Toy Crates)
  for (const obs of game.obstacles) {
    ctx.save();
    if (obs.type === 'hay') {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#7c3f23';
      ctx.beginPath();
      ctx.roundRect(obs.x - obs.r, obs.y - obs.r, obs.r * 2, obs.r * 2, 6);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(obs.x - obs.r + 4, obs.y - obs.r + 4);
      ctx.lineTo(obs.x + obs.r - 4, obs.y + obs.r - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Yard Pickups
  for (const p of game.pickups) {
    const by = p.y + Math.sin(p.bob) * 3;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 21, 27, 0.85)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, by, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icon = p.type === 'golden_lasso' ? '🌟' : p.type === 'cocoa' ? '☕' : p.type === 'fence' ? '🍬' : '🥕';
    ctx.fillText(icon, p.x, by + 1);
    ctx.restore();
  }

  // Whistle shockwave rings & lasso lines
  for (const wr of game.whistleRings) {
    ctx.save();
    ctx.globalAlpha = clamp(wr.life / wr.maxLife, 0, 1);
    ctx.strokeStyle = wr.color || '#7dd3fc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wr.x, wr.y, wr.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const lf of game.lassoFx) {
    ctx.save();
    ctx.globalAlpha = clamp(lf.life / 0.25, 0, 1);
    ctx.strokeStyle = lf.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lf.x1, lf.y1);
    ctx.lineTo(lf.x2, lf.y2);
    ctx.stroke();
    ctx.restore();
  }

  // Reindeer & Elf
  for (const rd of game.reindeer) drawReindeer(ctx, rd);
  drawElf(ctx, game.elf);

  // Floating Virtual Joystick (when dragging on touch/canvas)
  if (game.joystick.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 21, 27, 0.28)';
    ctx.strokeStyle = 'rgba(247, 201, 72, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(game.joystick.ox, game.joystick.oy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(247, 201, 72, 0.8)';
    ctx.beginPath();
    ctx.arc(game.joystick.cx, game.joystick.cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Opening Escape Stampede Banner
  if (game.escapeBannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(game.escapeBannerTimer, 0, 1);
    ctx.fillStyle = 'rgba(153, 27, 38, 0.92)';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    const bw = Math.min(w - 24, 340);
    ctx.beginPath();
    ctx.roundRect((w - bw) * 0.5, h * 0.36, bw, 36, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🚨 ROUND ${game.round}: REINDEER ESCAPED!`, w * 0.5, h * 0.36 + 18);
    ctx.restore();
  }

  particles.draw(ctx);
  popups.draw(ctx);
}

// Desktop & Mobile Pointer Controls (Virtual Joystick on touch, Hold-Steer / Right-Click Lasso on mouse)
canvas.addEventListener('pointerdown', (e) => {
  if (!shell || shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);

  if (e.pointerType === 'mouse' && e.button === 2) {
    triggerLasso();
    return;
  }

  if (e.pointerType !== 'mouse') {
    game.joystick = {
      active: true,
      pointerId: e.pointerId,
      ox: pt.x,
      oy: pt.y,
      cx: pt.x,
      cy: pt.y,
      dx: 0,
      dy: 0,
    };
  } else {
    game.mouseHold = { active: true, x: pt.x, y: pt.y };
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!shell || shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);

  if (game.joystick.active && e.pointerId === game.joystick.pointerId) {
    const dx = pt.x - game.joystick.ox;
    const dy = pt.y - game.joystick.oy;
    const maxR = 42;
    const d = Math.hypot(dx, dy);
    const clampedD = Math.min(maxR, d);
    const ang = Math.atan2(dy, dx);
    game.joystick.cx = game.joystick.ox + Math.cos(ang) * clampedD;
    game.joystick.cy = game.joystick.oy + Math.sin(ang) * clampedD;
    game.joystick.dx = d > 6 ? Math.cos(ang) * (clampedD / maxR) : 0;
    game.joystick.dy = d > 6 ? Math.sin(ang) * (clampedD / maxR) : 0;
  } else if (game.mouseHold.active && e.pointerType === 'mouse') {
    game.mouseHold.x = pt.x;
    game.mouseHold.y = pt.y;
  }
});

const stopPointer = (e) => {
  if (game.joystick.active && e.pointerId === game.joystick.pointerId) {
    game.joystick.active = false;
    game.joystick.dx = 0;
    game.joystick.dy = 0;
  }
  if (e.pointerType === 'mouse') {
    game.mouseHold.active = false;
  }
};

canvas.addEventListener('pointerup', stopPointer);
canvas.addEventListener('pointercancel', stopPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (isAnyModalOpen() || !shell || shell.getState() !== 'playing') return;

  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); keys.up = true; }
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); keys.down = true; }
  else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keys.left = true; }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keys.right = true; }
  else if (e.key === ' ') { e.preventDefault(); triggerLasso(); }
  else if (e.key === 'Shift' || e.key === 'e' || e.key === 'E') { e.preventDefault(); triggerWhistleDash(); }
  else if (e.key === 'g' || e.key === 'G' || e.key === 'q' || e.key === 'Q') { e.preventDefault(); deployGadget(); }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
  else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

bindHoldButton(btnLasso, () => triggerLasso(), () => {});
bindHoldButton(btnDash, () => triggerWhistleDash(), () => {});
bindHoldButton(btnGadget, () => deployGadget(), () => {});

shell = createGameShell({
  gameId: 'reindeer_roundup',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Buddy forgot to latch the paddock gate! Herd the runaway reindeer back inside before Santa’s sleigh returns!</p>
    <ul>
      <li><strong>Herd &amp; Steer:</strong> Get behind reindeer to push them toward the top <strong>Paddock Gate</strong> — watch out for contagious stampedes!</li>
      <li><strong>🪢 Lasso (Space / Right-Click):</strong> Catch a nearby reindeer and tow it straight into the paddock.</li>
      <li><strong>📢 Whistle Dash (Shift / E):</strong> Burst forward and shoo nearby reindeer away from you.</li>
      <li><strong>Named Reindeer:</strong> Look out for speedy <strong>Rudolph</strong>, juking <strong>Dasher</strong>, zig-zagging <strong>Prancer</strong>, startling <strong>Comet</strong>, and fence-smashing <strong>Blitzen</strong>!</li>
      <li><strong>Yard Powerups:</strong> Grab 🌟 Golden Lasso, ☕ Turbo Cocoa, 🍬 Candy Cane Fences, and 🥕 Reindeer Treats (<strong>G</strong> to drop).</li>
    </ul>
  `,
  onStart: resetGame,
  onResize: (w, h) => computeYardGeom(w, h),
  onUpdate: (dt, w, h) => updateGame(dt, w, h),
  onRender: (ctx, w, h) => renderGame(ctx, w, h),
});
