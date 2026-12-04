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
import { bindHoldButton, getCanvasPoint } from '../shared/input.js';
import { createGameShell } from '../shared/game-shell.js';
import { isAnyModalOpen } from '../shared/modal.js';

initSnowfall(document.getElementById('snowBg'), { density: 42, speed: 0.7 });

const COLS = 10;
const ROWS = 20;

const COLOR_FAMILIES = {
  red: { id: 'red', label: 'Red', color: '#e11d48', accent: '#fde68a' },
  green: { id: 'green', label: 'Green', color: '#16a34a', accent: '#fdf8ef' },
  blue: { id: 'blue', label: 'Blue', color: '#0284c7', accent: '#e0f2fe' },
  gold: { id: 'gold', label: 'Gold', color: '#d97706', accent: '#fef08a' },
  purple: { id: 'purple', label: 'Purple', color: '#9333ea', accent: '#f3e8ff' },
};
const COLOR_KEYS = Object.keys(COLOR_FAMILIES);

const UNIQUE_PIECES = {
  evergreen: {
    id: 'evergreen',
    label: 'Evergreen Tree',
    color: '#16a34a',
    accent: '#fde68a',
    theme: 'tree',
    unique: true,
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 1, 0],
    ],
  },
  sleigh: {
    id: 'sleigh',
    label: 'Santa Sleigh',
    color: '#e11d48',
    accent: '#fde68a',
    theme: 'sleigh',
    unique: true,
    matrix: [
      [1, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  toy_chest: {
    id: 'toy_chest',
    label: 'Toy Chest',
    color: '#d97706',
    accent: '#fef08a',
    theme: 'gift',
    unique: true,
    matrix: [
      [1, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  },
};

const STANDARD_PIECES = {
  train: {
    id: 'train',
    label: 'Toy Train',
    color: '#ef4444',
    accent: '#fde68a',
    theme: 'train',
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  },
  crate: {
    id: 'crate',
    label: 'Gift Crate',
    color: '#22c55e',
    accent: '#fdf8ef',
    theme: 'gift',
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  tree: {
    id: 'tree',
    label: 'Tree Cluster',
    color: '#10b981',
    accent: '#f7c948',
    theme: 'tree',
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  stocking: {
    id: 'stocking',
    label: 'Stocking',
    color: '#e11d48',
    accent: '#ffffff',
    theme: 'stocking',
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  cane: {
    id: 'cane',
    label: 'Candy Cane',
    color: '#f43f5e',
    accent: '#ffffff',
    theme: 'cane',
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
  ribbon: {
    id: 'ribbon',
    label: 'Frost Ribbon',
    color: '#0ea5e9',
    accent: '#e0f2fe',
    theme: 'gift',
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
  },
  garland: {
    id: 'garland',
    label: 'Gold Garland',
    color: '#f59e0b',
    accent: '#fef08a',
    theme: 'garland',
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
  },
};

const SPECIAL_PIECES = {
  christmas_star: {
    id: 'christmas_star',
    label: 'Christmas Star (2x Row)',
    color: '#fde047',
    accent: '#ffffff',
    theme: 'star',
    special: true,
    matrix: [[1]],
  },
  golden_present: {
    id: 'golden_present',
    label: 'Golden Present (+400/cell)',
    color: '#f59e0b',
    accent: '#fef08a',
    theme: 'golden',
    special: true,
    matrix: [
      [1, 1],
      [1, 1],
    ],
  },
  santa_crate: {
    id: 'santa_crate',
    label: 'Santa Crate (Express Clear)',
    color: '#dc2626',
    accent: '#f7c948',
    theme: 'santa',
    special: true,
    matrix: [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
  },
};

const ALL_DEFS = { ...STANDARD_PIECES, ...UNIQUE_PIECES, ...SPECIAL_PIECES };
const STANDARD_KEYS = Object.keys(STANDARD_PIECES);
const UNIQUE_KEYS = Object.keys(UNIQUE_PIECES);
const SPECIAL_KEYS = Object.keys(SPECIAL_PIECES);

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">BEST</span><span class="hud-stat-val" id="hudBest">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">LINES</span><span class="hud-stat-val mint" id="hudLines">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">LEVEL</span><span class="hud-stat-val ice" id="hudLevel">1</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">COMBO</span><span class="hud-stat-val crimson" id="hudCombo">x0</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'present_stack',
  statsHtml,
  onOpenHelp: () => shell?.openHowToModal(),
  onTogglePause: () => shell?.togglePause(),
});

const particles = new ParticleSystem();
const popups = new FloatingTextSystem();

const keys = { left: false, right: false, down: false };
let touchLeft = false;
let touchRight = false;
let touchDown = false;

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

const game = {
  w: 800,
  h: 520,
  score: 0,
  best: loadProfile().games.present_stack?.bestScore || 0,
  lines: 0,
  piecesCount: 0,
  specialsUsed: 0,
  level: 1,
  combo: 0,
  maxCombo: 0,
  b2b: false,
  board: createEmptyBoard(),
  bag: [],
  queue: [],
  holdItem: null,
  holdUsed: false,
  active: null,
  dropTimer: 0,
  lockTimer: 0,
  lockResets: 0,
  dasDir: 0,
  dasTimer: 0,
  arrTimer: 0,
  clearingRows: [],
  clearFlashTimer: 0,
  elapsed: 0,
  survivalTick: 30,
  piecesUntilSpecial: 8,
  piecesUntilUnique: 6,
  order: null,
  orderCooldown: 0,
  giftMatches: 0,
  ribbonChains: 0,
  geom: { bx: 0, by: 0, cell: 22, bw: 220, bh: 440, compact: false },
};

function cloneMatrix(m) {
  return m.map((row) => row.slice());
}

function rotateMatrix(m, dir = 1) {
  const n = m.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dir > 0) out[c][n - 1 - r] = m[r][c];
      else out[n - 1 - c][r] = m[r][c];
    }
  }
  return out;
}

function refillBag() {
  const bag = STANDARD_KEYS.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  game.bag.push(...bag);
}

function pullNextItem() {
  game.piecesUntilSpecial -= 1;
  if (game.piecesUntilSpecial <= 0) {
    game.piecesUntilSpecial = 8 + Math.floor(Math.random() * 4);
    const key = SPECIAL_KEYS[Math.floor(Math.random() * SPECIAL_KEYS.length)];
    return { key, colorFamily: null, ribbonDir: null };
  }

  let key = null;
  game.piecesUntilUnique -= 1;
  if (game.piecesUntilUnique <= 0) {
    game.piecesUntilUnique = 6 + Math.floor(Math.random() * 3);
    key = UNIQUE_KEYS[Math.floor(Math.random() * UNIQUE_KEYS.length)];
  } else {
    if (game.bag.length === 0) refillBag();
    key = game.bag.shift();
  }

  const colorFamily = COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
  const ribbonRoll = Math.random();
  const ribbonDir = ribbonRoll < 0.38 ? 'H' : ribbonRoll < 0.76 ? 'V' : null;
  return { key, colorFamily, ribbonDir };
}

function ensureQueue() {
  while (game.queue.length < 4) {
    game.queue.push(pullNextItem());
  }
}

function gravityInterval() {
  return clamp(0.82 - (game.level - 1) * 0.052, 0.1, 0.82);
}

function computeBoardGeom(w, h) {
  game.w = w;
  game.h = h;
  const compact = w < 540;
  const orderBand = 34;
  const sideReserve = compact ? 108 : 260;
  const maxCellW = Math.floor((w - sideReserve) / COLS);
  const maxCellH = Math.floor((h - orderBand - 20) / ROWS);
  const cell = clamp(Math.min(maxCellW, maxCellH), 13, 28);
  const bw = cell * COLS;
  const bh = cell * ROWS;
  const bx = compact ? Math.max(12, Math.floor((w - bw - 88) * 0.5)) : Math.floor((w - bw) * 0.5);
  const by = orderBand + Math.floor((h - orderBand - bh) * 0.5);
  game.geom = { bx, by, cell, bw, bh, compact };
}

function collides(matrix, px, py) {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (!matrix[r][c]) continue;
      const gx = px + c;
      const gy = py + r;
      if (gx < 0 || gx >= COLS || gy >= ROWS) return true;
      if (gy >= 0 && game.board[gy][gx]) return true;
    }
  }
  return false;
}

function createWorkshopOrder() {
  const colKey = COLOR_KEYS[Math.floor(Math.random() * COLOR_KEYS.length)];
  const colLabel = COLOR_FAMILIES[colKey].label;
  const pool = [
    { type: 'color_cells', color: colKey, target: 12, progress: 0, reward: 550, label: `Deliver 12 ${colLabel} Presents` },
    { type: 'train_pieces', target: 4, progress: 0, reward: 600, label: 'Place 4 Toy Train Pieces' },
    { type: 'santa_crates', target: 2, progress: 0, reward: 750, label: 'Use 2 Santa Crates' },
    { type: 'ribbon_chains', target: 3, progress: 0, reward: 700, label: 'Create 3 Ribbon Chains' },
    { type: 'gift_matches', target: 3, progress: 0, reward: 650, label: 'Trigger 3 Gift Matches' },
  ];
  return pool[Math.floor(Math.random() * pool.length)];
}

function advanceOrder(type, amount = 1, color = null) {
  const ord = game.order;
  if (!ord || amount <= 0) return;
  if (ord.type !== type) return;
  if (type === 'color_cells' && ord.color !== color) return;

  ord.progress = Math.min(ord.target, ord.progress + amount);
  if (ord.progress >= ord.target) {
    const bonus = ord.reward + game.level * 50;
    game.score += bonus;
    const { bx, bw, by } = game.geom;
    AudioManager.play('milestone');
    popups.add(bx + bw * 0.5, by + 32, `📜 ORDER COMPLETE! +${bonus}`, { color: '#fde047', size: 17, life: 1.4 });
    particles.burst(bx + bw * 0.5, by + 32, {
      count: 22,
      colors: ['#fde047', '#4ade80', '#ffffff'],
      speedMax: 180,
      shape: 'rect',
    });
    game.order = null;
    game.orderCooldown = 2.2;
  }
}

function spawnPiece(itemOverride = null) {
  ensureQueue();
  const item = itemOverride || game.queue.shift();
  ensureQueue();
  const def = ALL_DEFS[item.key];
  const colorObj = item.colorFamily ? COLOR_FAMILIES[item.colorFamily] : null;
  const activeDef = colorObj
    ? { ...def, color: colorObj.color, accent: colorObj.accent, colorFamily: item.colorFamily, ribbonDir: item.ribbonDir }
    : { ...def, colorFamily: null, ribbonDir: null };

  const matrix = cloneMatrix(def.matrix);
  const x = Math.floor((COLS - matrix[0].length) / 2);
  let y = 0;
  // Offset empty top row if matrix starts blank
  if (matrix[0].every((v) => v === 0)) y = -1;

  game.active = {
    key: item.key,
    item,
    def: activeDef,
    matrix,
    x,
    y,
  };
  game.dropTimer = 0;
  game.lockTimer = 0;
  game.lockResets = 0;
  game.holdUsed = false;

  if (collides(matrix, x, y)) {
    endRun('Cargo Bay Full!');
  }
}

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudBest', formatScore(Math.max(game.best, game.score)));
  nav.setStat('hudLines', String(game.lines));
  nav.setStat('hudLevel', String(game.level));
  nav.setStat('hudCombo', `x${game.combo}`);
}

function resetGame({ width, height }) {
  computeBoardGeom(width, height);
  game.score = 0;
  game.best = loadProfile().games.present_stack?.bestScore || 0;
  game.lines = 0;
  game.piecesCount = 0;
  game.specialsUsed = 0;
  game.level = 1;
  game.combo = 0;
  game.maxCombo = 0;
  game.b2b = false;
  game.board = createEmptyBoard();
  game.bag = [];
  game.queue = [];
  game.holdItem = null;
  game.holdUsed = false;
  game.clearingRows = [];
  game.clearFlashTimer = 0;
  game.elapsed = 0;
  game.survivalTick = 30;
  game.piecesUntilSpecial = 7;
  game.piecesUntilUnique = 5;
  game.order = createWorkshopOrder();
  game.orderCooldown = 0;
  game.giftMatches = 0;
  game.ribbonChains = 0;
  particles.items.length = 0;
  popups.items.length = 0;
  spawnPiece();
  syncHud();
}

function endRun(headline) {
  shell.finishRun({
    score: game.score,
    headline,
    reason: `You stacked ${game.piecesCount} festive pieces and cleared ${game.lines} ${game.lines === 1 ? 'row' : 'rows'}!`,
    stats: [
      { label: 'Rows Cleared', value: String(game.lines) },
      { label: 'Cargo Level', value: String(game.level) },
      { label: 'Max Combo', value: String(game.maxCombo) },
      { label: 'Specials Used', value: String(game.specialsUsed) },
    ],
    meta: {
      lines: game.lines,
      pieces: game.piecesCount,
      max_combo: game.maxCombo,
      level: game.level,
      specials: game.specialsUsed,
    },
    celebrate: game.lines >= 12,
  });
}

function tryMove(dx, dy) {
  const act = game.active;
  if (!act || game.clearFlashTimer > 0) return false;
  if (!collides(act.matrix, act.x + dx, act.y + dy)) {
    act.x += dx;
    act.y += dy;
    if (dx !== 0) {
      AudioManager.play('blockMove');
      if (collides(act.matrix, act.x, act.y + 1) && game.lockResets < 10) {
        game.lockTimer = 0;
        game.lockResets += 1;
      }
    }
    return true;
  }
  return false;
}

function tryRotate(dir = 1) {
  const act = game.active;
  if (!act || game.clearFlashTimer > 0) return false;
  if (act.matrix.length <= 1 || act.key === 'crate' || act.key === 'golden_present') return false;

  const rotated = rotateMatrix(act.matrix, dir);
  const kicks = [0, -1, 1, -2, 2];
  for (const kx of kicks) {
    if (!collides(rotated, act.x + kx, act.y)) {
      act.matrix = rotated;
      act.x += kx;
      AudioManager.play('blockRotate');
      if (collides(act.matrix, act.x, act.y + 1) && game.lockResets < 10) {
        game.lockTimer = 0;
        game.lockResets += 1;
      }
      return true;
    }
  }
  return false;
}

function holdCurrentPiece() {
  if (!shell || shell.getState() !== 'playing' || !game.active || game.holdUsed || game.clearFlashTimer > 0) return;
  const curItem = game.active.item;
  const prevHold = game.holdItem;
  game.holdItem = curItem;
  AudioManager.play('click');
  spawnPiece(prevHold || null);
  game.holdUsed = true;
  syncHud();
}

function getGhostY() {
  const act = game.active;
  if (!act) return 0;
  let gy = act.y;
  while (!collides(act.matrix, act.x, gy + 1)) {
    gy += 1;
  }
  return gy;
}

function hardDrop() {
  if (!shell || shell.getState() !== 'playing' || !game.active || game.clearFlashTimer > 0) return;
  const gy = getGhostY();
  const dist = Math.max(0, gy - game.active.y);
  game.active.y = gy;
  game.score += dist * 2;
  lockActivePiece();
}

function evaluateGiftMatchesAndRibbons(placedCoords, act) {
  if (!placedCoords.length) return;
  const { bx, by, cell, bw } = game.geom;
  let bonusTotal = 0;

  // 1) Gift Matching: connected 4-way clusters of same colorFamily (3+ and 5+ tiers)
  if (act.def.colorFamily) {
    const colKey = act.def.colorFamily;
    const visited = new Set();
    const placedSet = new Set(placedCoords.map(([r, c]) => `${r},${c}`));
    let bestCluster = [];

    for (const [sr, sc] of placedCoords) {
      const startKey = `${sr},${sc}`;
      if (visited.has(startKey)) continue;
      const queue = [[sr, sc]];
      const comp = [];
      visited.add(startKey);
      while (queue.length > 0) {
        const [r, c] = queue.shift();
        comp.push([r, c]);
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
          const nKey = `${nr},${nc}`;
          if (visited.has(nKey)) continue;
          const neighbor = game.board[nr][nc];
          if (neighbor && neighbor.colorFamily === colKey) {
            visited.add(nKey);
            queue.push([nr, nc]);
          }
        }
      }
      if (comp.length >= 3 && comp.length > bestCluster.length) {
        // Ensure cluster grew beyond just the newly placed cells if piece itself has >=3 cells,
        // or reward any 3+ match where at least 1 cell was already on the board (or 5+ unique piece)
        const touchesExisting = comp.some(([r, c]) => !placedSet.has(`${r},${c}`));
        if (touchesExisting || comp.length >= 5) {
          bestCluster = comp;
        }
      }
    }

    if (bestCluster.length >= 3) {
      const sz = bestCluster.length;
      const matchPts = sz >= 5 ? 260 + sz * 40 : 100 + sz * 25;
      bonusTotal += matchPts;
      game.giftMatches += 1;
      advanceOrder('gift_matches', 1);
      const [ar, ac] = bestCluster[0];
      const colLabel = COLOR_FAMILIES[colKey].label.toUpperCase();
      popups.add(
        bx + ac * cell + cell * 0.5,
        by + ar * cell,
        sz >= 5 ? `🎁 ${sz}x ${colLabel} CLUSTER! +${matchPts}` : `🎁 ${sz}x ${colLabel} MATCH! +${matchPts}`,
        { color: COLOR_FAMILIES[colKey].accent, size: sz >= 5 ? 16 : 14, life: 1.15 }
      );
      particles.burst(bx + ac * cell + cell * 0.5, by + ar * cell, {
        count: sz >= 5 ? 16 : 9,
        colors: [COLOR_FAMILIES[colKey].color, '#fde68a', '#ffffff'],
        speedMax: 130,
      });
    }
  }

  // 2) Ribbon Chains: contiguous H or V runs of length >= 4
  const rDir = act.def.ribbonDir;
  if (rDir === 'H' || rDir === 'V') {
    const seenLines = new Set();
    let bestChain = 0;
    let anchor = placedCoords[0];

    for (const [sr, sc] of placedCoords) {
      if (rDir === 'H') {
        if (seenLines.has(`H:${sr}`)) continue;
        seenLines.add(`H:${sr}`);
        let left = sc;
        while (left > 0 && game.board[sr][left - 1]?.ribbonDir === 'H') left -= 1;
        let right = sc;
        while (right < COLS - 1 && game.board[sr][right + 1]?.ribbonDir === 'H') right += 1;
        const len = right - left + 1;
        if (len >= 4 && len > bestChain) {
          bestChain = len;
          anchor = [sr, Math.floor((left + right) * 0.5)];
        }
      } else {
        if (seenLines.has(`V:${sc}`)) continue;
        seenLines.add(`V:${sc}`);
        let top = sr;
        while (top > 0 && game.board[top - 1][sc]?.ribbonDir === 'V') top -= 1;
        let bot = sr;
        while (bot < ROWS - 1 && game.board[bot + 1][sc]?.ribbonDir === 'V') bot += 1;
        const len = bot - top + 1;
        if (len >= 4 && len > bestChain) {
          bestChain = len;
          anchor = [Math.floor((top + bot) * 0.5), sc];
        }
      }
    }

    if (bestChain >= 4) {
      const chainPts = bestChain >= 7 ? 650 + (bestChain - 7) * 120 : bestChain >= 5 ? 380 : 180;
      bonusTotal += chainPts;
      game.ribbonChains += 1;
      advanceOrder('ribbon_chains', 1);
      popups.add(
        bx + bw * 0.5,
        by + anchor[0] * cell - 14,
        `🎗️ ${bestChain}-RIBBON CHAIN! +${chainPts}`,
        { color: '#fde047', size: bestChain >= 6 ? 17 : 15, life: 1.2 }
      );
    }
  }

  if (bonusTotal > 0) {
    game.score += bonusTotal;
    AudioManager.play('ornamentGold');
  }
}

function lockActivePiece() {
  const act = game.active;
  if (!act) return;
  game.piecesCount += 1;
  if (act.def.special) game.specialsUsed += 1;

  let landedRow = ROWS - 1;
  let overflowed = false;
  const placedCoords = [];
  for (let r = 0; r < act.matrix.length; r++) {
    for (let c = 0; c < act.matrix[r].length; c++) {
      if (!act.matrix[r][c]) continue;
      const gx = act.x + c;
      const gy = act.y + r;
      if (gy < 0) {
        overflowed = true;
        continue;
      }
      landedRow = Math.min(landedRow, gy);
      placedCoords.push([gy, gx]);
      game.board[gy][gx] = {
        key: act.key,
        color: act.def.color,
        accent: act.def.accent,
        theme: act.def.theme,
        special: Boolean(act.def.special),
        colorFamily: act.def.colorFamily || null,
        ribbonDir: act.def.ribbonDir || null,
      };
    }
  }

  if (overflowed) {
    endRun('Cargo Bay Overflowed!');
    return;
  }

  if (act.key === 'train') advanceOrder('train_pieces', 1);
  if (act.def.colorFamily) advanceOrder('color_cells', placedCoords.length, act.def.colorFamily);
  if (act.key === 'santa_crate') advanceOrder('santa_crates', 1);

  evaluateGiftMatchesAndRibbons(placedCoords, act);

  // Santa Crate triggers an immediate Express Row Clear!
  if (act.key === 'santa_crate') {
    const targetRow = clamp(landedRow, 0, ROWS - 1);
    const { bx, by, cell, bw } = game.geom;
    game.board.splice(targetRow, 1);
    game.board.unshift(Array(COLS).fill(null));
    game.lines += 1;
    game.combo += 1;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    const bonus = 450 + game.level * 50;
    game.score += bonus;
    AudioManager.play('specialClear');
    popups.add(bx + bw * 0.5, by + targetRow * cell, `🎅 SANTA EXPRESS! +${bonus}`, { color: '#fde047', size: 17 });
    particles.burst(bx + bw * 0.5, by + targetRow * cell, {
      count: 24,
      colors: ['#fde047', '#ef4444', '#ffffff'],
      speedMax: 210,
      shape: 'rect',
    });
    updateLevelFromLines();
    game.active = null;
    spawnPiece();
    syncHud();
    return;
  }

  // Check completed rows
  const fullRows = [];
  for (let r = 0; r < ROWS; r++) {
    if (game.board[r].every((cell) => cell !== null)) {
      fullRows.push(r);
    }
  }

  if (fullRows.length > 0) {
    game.clearingRows = fullRows;
    game.clearFlashTimer = 0.17;
    game.active = null;
    AudioManager.play('lineClear', { lines: fullRows.length });
  } else {
    game.combo = 0;
    AudioManager.play('blockLock');
    game.active = null;
    spawnPiece();
  }
  syncHud();
}

function updateLevelFromLines() {
  const nextLvl = 1 + Math.floor(game.lines / 8);
  if (nextLvl > game.level) {
    game.level = nextLvl;
    const { bx, bw, by } = game.geom;
    popups.add(bx + bw * 0.5, by + 56, `🎁 LEVEL ${game.level}!`, { color: '#7dd3fc', size: 20, life: 1.3 });
    AudioManager.play('milestone');
  }
}

function finalizeRowClears() {
  const rows = game.clearingRows;
  let starMult = 1;
  let goldenCells = 0;

  for (const r of rows) {
    for (let c = 0; c < COLS; c++) {
      const cell = game.board[r][c];
      if (!cell) continue;
      if (cell.key === 'christmas_star') starMult = 2;
      if (cell.key === 'golden_present') goldenCells += 1;
    }
  }

  const rowSet = new Set(rows);
  const kept = game.board.filter((_, idx) => !rowSet.has(idx));
  while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));
  game.board = kept;

  const cleared = rows.length;
  game.lines += cleared;
  game.combo += 1;
  if (game.combo > game.maxCombo) game.maxCombo = game.combo;

  const baseTable = [0, 150, 350, 650, 1200];
  const basePts = (baseTable[cleared] || 1200) * game.level;
  const comboPts = game.combo > 1 ? (game.combo - 1) * 100 * game.level : 0;
  const b2bPts = cleared >= 4 && game.b2b ? 250 : 0;
  game.b2b = cleared >= 4;
  const goldenPts = goldenCells * 400;

  // Perfect clear check
  const isBoardEmpty = game.board.every((row) => row.every((cell) => cell === null));
  const perfectPts = isBoardEmpty ? 1500 : 0;

  const gained = (basePts + comboPts + b2bPts + goldenPts + perfectPts) * starMult;
  game.score += gained;

  const { bx, by, cell, bw } = game.geom;
  const cy = by + rows[0] * cell;
  if (starMult > 1 || goldenPts > 0 || perfectPts > 0) {
    AudioManager.play('specialClear');
  }
  const tag = perfectPts > 0
    ? '✨ PERFECT CLEAR! '
    : starMult > 1
      ? '⭐ 2x STAR! '
      : cleared === 4
        ? '🎄 SLEIGH QUAD! '
        : '';
  popups.add(bx + bw * 0.5, cy, `${tag}+${formatScore(gained)}`, {
    color: cleared >= 3 || starMult > 1 ? '#fde047' : '#86efac',
    size: cleared >= 3 ? 19 : 16,
    life: 1.2,
  });
  particles.burst(bx + bw * 0.5, cy, {
    count: 14 + cleared * 6,
    colors: ['#f7c948', '#ef4444', '#4ade80', '#7dd3fc'],
    speedMax: 190,
    shape: 'rect',
  });

  game.clearingRows = [];
  updateLevelFromLines();
  spawnPiece();
  syncHud();
}

function updateGame(dt, w, h) {
  computeBoardGeom(w, h);
  game.elapsed += dt;
  if (game.elapsed >= game.survivalTick) {
    game.survivalTick += 30;
    game.score += 50;
    syncHud();
  }
  if (!game.order) {
    game.orderCooldown -= dt;
    if (game.orderCooldown <= 0) {
      game.order = createWorkshopOrder();
    }
  }
  particles.update(dt);
  popups.update(dt);

  if (game.clearFlashTimer > 0) {
    game.clearFlashTimer -= dt;
    if (game.clearFlashTimer <= 0) {
      finalizeRowClears();
    }
    return;
  }

  // Horizontal DAS / ARR
  const dir = (keys.right || touchRight ? 1 : 0) - (keys.left || touchLeft ? 1 : 0);
  if (dir !== 0) {
    if (dir !== game.dasDir) {
      game.dasDir = dir;
      game.dasTimer = 0.15;
      game.arrTimer = 0;
      tryMove(dir, 0);
    } else {
      game.dasTimer -= dt;
      if (game.dasTimer <= 0) {
        game.arrTimer -= dt;
        if (game.arrTimer <= 0) {
          game.arrTimer = 0.045;
          tryMove(dir, 0);
        }
      }
    }
  } else {
    game.dasDir = 0;
  }

  const act = game.active;
  if (!act) return;

  const isSoft = keys.down || touchDown;
  const interval = isSoft ? Math.min(0.055, gravityInterval() * 0.2) : gravityInterval();
  game.dropTimer += dt;
  while (game.dropTimer >= interval) {
    game.dropTimer -= interval;
    if (tryMove(0, 1)) {
      if (isSoft) {
        game.score += 1;
        syncHud();
      }
      game.lockTimer = 0;
    } else {
      break;
    }
  }

  // Lock delay when resting on stack/floor
  if (collides(act.matrix, act.x, act.y + 1)) {
    game.lockTimer += dt;
    if (game.lockTimer >= 0.48) {
      lockActivePiece();
    }
  } else {
    game.lockTimer = 0;
  }
}

function drawFestiveCell(ctx, x, y, size, cell, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = cell.color;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, size - 2, size - 2, Math.max(3, size * 0.18));
  ctx.fill();

  // Festive pattern & Ribbon direction inside cell
  ctx.fillStyle = cell.accent;
  if (cell.ribbonDir === 'H') {
    const rw = Math.max(3, size * 0.24);
    ctx.fillRect(x + 1, y + (size - rw) * 0.5, size - 2, rw);
  } else if (cell.ribbonDir === 'V') {
    const rw = Math.max(3, size * 0.24);
    ctx.fillRect(x + (size - rw) * 0.5, y + 1, rw, size - 2);
  } else if (cell.theme === 'gift' || cell.theme === 'golden' || cell.theme === 'santa') {
    const rw = Math.max(2, size * 0.18);
    ctx.fillRect(x + (size - rw) * 0.5, y + 2, rw, size - 4);
    ctx.fillRect(x + 2, y + (size - rw) * 0.5, size - 4, rw);
  } else if (cell.theme === 'cane') {
    ctx.fillRect(x + 3, y + size * 0.25, size - 6, Math.max(2, size * 0.18));
    ctx.fillRect(x + 3, y + size * 0.62, size - 6, Math.max(2, size * 0.18));
  } else if (cell.theme === 'star') {
    ctx.beginPath();
    ctx.arc(x + size * 0.5, y + size * 0.5, size * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.globalAlpha = alpha * 0.45;
    ctx.beginPath();
    ctx.arc(x + size * 0.35, y + size * 0.35, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = alpha * 0.55;
  ctx.strokeStyle = cell.special ? '#fef08a' : 'rgba(255,255,255,0.38)';
  ctx.lineWidth = cell.special ? 1.8 : 1;
  ctx.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
  ctx.restore();
}

function drawMiniPiece(ctx, item, cx, cy, cellSize) {
  if (!item) return;
  const baseDef = ALL_DEFS[item.key];
  const colorObj = item.colorFamily ? COLOR_FAMILIES[item.colorFamily] : null;
  const def = colorObj
    ? { ...baseDef, color: colorObj.color, accent: colorObj.accent, ribbonDir: item.ribbonDir }
    : baseDef;
  const m = baseDef.matrix;
  // Find bounding box of filled cells
  let minR = 9, maxR = -1, minC = 9, maxC = -1;
  for (let r = 0; r < m.length; r++) {
    for (let c = 0; c < m[r].length; c++) {
      if (m[r][c]) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }
  const pw = (maxC - minC + 1) * cellSize;
  const ph = (maxR - minR + 1) * cellSize;
  const ox = cx - pw * 0.5;
  const oy = cy - ph * 0.5;
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      if (m[r][c]) {
        drawFestiveCell(ctx, ox + (c - minC) * cellSize, oy + (r - minR) * cellSize, cellSize, def, 1);
      }
    }
  }
}

function renderGame(ctx, w, h) {
  const { bx, by, cell, bw, bh, compact } = game.geom;

  // Stacking loft backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#13162a');
  bg.addColorStop(0.55, '#1d1c33');
  bg.addColorStop(1, '#102026');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Cargo Bay Board Container
  ctx.save();
  ctx.fillStyle = 'rgba(7, 14, 22, 0.92)';
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(bx - 4, by - 4, bw + 8, bh + 8, 10);
  ctx.fill();
  ctx.stroke();

  // Subtle Grid Lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(bx + c * cell, by);
    ctx.lineTo(bx + c * cell, by + bh);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(bx, by + r * cell);
    ctx.lineTo(bx + bw, by + r * cell);
    ctx.stroke();
  }

  // Locked Board Cells
  const flashSet = new Set(game.clearingRows);
  for (let r = 0; r < ROWS; r++) {
    if (!game.board[r]) continue;
    const flashing = flashSet.has(r);
    for (let c = 0; c < COLS; c++) {
      const cellData = game.board[r][c];
      if (!cellData) continue;
      if (flashing) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(bx + c * cell + 1, by + r * cell + 1, cell - 2, cell - 2);
      } else {
        drawFestiveCell(ctx, bx + c * cell, by + r * cell, cell, cellData, 1);
      }
    }
  }

  // Ghost Piece & Active Falling Piece
  const act = game.active;
  if (act) {
    const gy = getGhostY();
    for (let r = 0; r < act.matrix.length; r++) {
      for (let c = 0; c < act.matrix[r].length; c++) {
        if (!act.matrix[r][c]) continue;
        const drawR = gy + r;
        if (drawR >= 0) {
          drawFestiveCell(ctx, bx + (act.x + c) * cell, by + drawR * cell, cell, act.def, 0.22);
        }
      }
    }
    for (let r = 0; r < act.matrix.length; r++) {
      for (let c = 0; c < act.matrix[r].length; c++) {
        if (!act.matrix[r][c]) continue;
        const drawR = act.y + r;
        if (drawR >= 0) {
          drawFestiveCell(ctx, bx + (act.x + c) * cell, by + drawR * cell, cell, act.def, 1);
        }
      }
    }
  }
  ctx.restore();

  // Optional Workshop Order Banner at top
  if (game.order) {
    const ord = game.order;
    const pillW = Math.min(w - 20, 360);
    const pillX = (w - pillW) * 0.5;
    const pillY = 6;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 21, 27, 0.88)';
    ctx.strokeStyle = 'rgba(247, 201, 72, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, 24, 999);
    ctx.fill();
    ctx.stroke();

    const pct = clamp(ord.progress / ord.target, 0, 1);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
    ctx.beginPath();
    ctx.roundRect(pillX + 2, pillY + 2, (pillW - 4) * pct, 20, 999);
    ctx.fill();

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`📜 ${ord.label} (${ord.progress}/${ord.target})`, w * 0.5, pillY + 12.5);
    ctx.restore();
  }

  // Side Panels (Hold & Next Queue)
  const panelW = compact ? 74 : 112;
  const nextX = bx + bw + 12;
  const miniCell = compact ? 11 : 15;

  // NEXT Panel (always on right of board)
  ctx.save();
  ctx.fillStyle = 'rgba(8, 21, 27, 0.85)';
  ctx.strokeStyle = 'rgba(247, 201, 72, 0.45)';
  ctx.lineWidth = 2;
  const nextH = compact ? 196 : 246;
  ctx.beginPath();
  ctx.roundRect(nextX, by, panelW, nextH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEXT', nextX + panelW * 0.5, by + 18);

  game.queue.slice(0, 3).forEach((qItem, idx) => {
    const slotY = by + 56 + idx * (compact ? 52 : 66);
    if (ALL_DEFS[qItem.key].special) {
      ctx.fillStyle = 'rgba(247, 201, 72, 0.16)';
      ctx.beginPath();
      ctx.roundRect(nextX + 8, slotY - 22, panelW - 16, 44, 8);
      ctx.fill();
    }
    drawMiniPiece(ctx, qItem, nextX + panelW * 0.5, slotY, miniCell);
  });

  // HOLD Panel (left on desktop/tablet, below NEXT on narrow phones)
  const holdX = compact ? nextX : bx - panelW - 12;
  const holdY = compact ? by + nextH + 10 : by;
  const holdH = compact ? 78 : 96;
  ctx.fillStyle = 'rgba(8, 21, 27, 0.85)';
  ctx.strokeStyle = game.holdUsed ? 'rgba(184, 207, 214, 0.25)' : 'rgba(247, 201, 72, 0.45)';
  ctx.beginPath();
  ctx.roundRect(holdX, holdY, panelW, holdH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.fillText('HOLD', holdX + panelW * 0.5, holdY + 18);
  if (game.holdItem) {
    drawMiniPiece(ctx, game.holdItem, holdX + panelW * 0.5, holdY + holdH * 0.58, miniCell);
  }
  ctx.restore();

  particles.draw(ctx);
  popups.draw(ctx);
}

// Desktop Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (isAnyModalOpen() || !shell || shell.getState() !== 'playing') return;

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    e.preventDefault();
    keys.left = true;
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    e.preventDefault();
    keys.right = true;
  } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
    e.preventDefault();
    keys.down = true;
  } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'x' || e.key === 'X') {
    e.preventDefault();
    tryRotate(1);
  } else if (e.key === 'z' || e.key === 'Z') {
    e.preventDefault();
    tryRotate(-1);
  } else if (e.key === ' ') {
    e.preventDefault();
    hardDrop();
  } else if (e.key === 'c' || e.key === 'C' || e.key === 'Shift') {
    e.preventDefault();
    holdCurrentPiece();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
});

// Touch/Swipe Canvas Gestures (in addition to touch-deck buttons)
let swipeStart = null;
let swipeLastColX = 0;
let swipeMoved = false;

canvas.addEventListener('pointerdown', (e) => {
  if (!shell || shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  swipeStart = { x: pt.x, y: pt.y, time: performance.now() };
  swipeLastColX = pt.x;
  swipeMoved = false;
});

canvas.addEventListener('pointermove', (e) => {
  if (!shell || shell.getState() !== 'playing' || !swipeStart) return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  const stepX = Math.max(18, game.geom.cell * 0.9);
  while (pt.x - swipeLastColX >= stepX) {
    tryMove(1, 0);
    swipeLastColX += stepX;
    swipeMoved = true;
  }
  while (swipeLastColX - pt.x >= stepX) {
    tryMove(-1, 0);
    swipeLastColX -= stepX;
    swipeMoved = true;
  }
  if (pt.y - swipeStart.y > game.geom.cell * 1.4) {
    tryMove(0, 1);
    swipeStart.y = pt.y;
    swipeMoved = true;
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (!shell || shell.getState() !== 'playing' || !swipeStart) return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  const dt = performance.now() - swipeStart.time;
  const dy = pt.y - swipeStart.y;
  const dx = pt.x - swipeStart.x;
  if (dy > 55 && dt < 240 && Math.abs(dy) > Math.abs(dx)) {
    hardDrop();
  } else if (!swipeMoved && Math.hypot(dx, dy) < 12) {
    tryRotate(1);
  }
  swipeStart = null;
});

canvas.addEventListener('pointercancel', () => { swipeStart = null; });

bindHoldButton(document.getElementById('btnLeft'), () => { touchLeft = true; }, () => { touchLeft = false; });
bindHoldButton(document.getElementById('btnRight'), () => { touchRight = true; }, () => { touchRight = false; });
bindHoldButton(document.getElementById('btnSoft'), () => { touchDown = true; }, () => { touchDown = false; });
bindHoldButton(document.getElementById('btnRotate'), () => tryRotate(1), () => {});
bindHoldButton(document.getElementById('btnHard'), () => hardDrop(), () => {});
bindHoldButton(document.getElementById('btnHold'), () => holdCurrentPiece(), () => {});

shell = createGameShell({
  gameId: 'present_stack',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Stack festive presents, toy trains, candy canes, and stockings inside Santa’s Cargo Bay!</p>
    <ul>
      <li><strong>Clear Rows &amp; Combos:</strong> Complete horizontal rows to score big and build consecutive Combo multipliers.</li>
      <li><strong>Gift Matching:</strong> Connect <strong>3+</strong> (or <strong>5+</strong>) touching presents of the same color family (Red, Green, Blue, Gold, Purple) for bonus Cheer!</li>
      <li><strong>Ribbon Chains:</strong> Link <strong>4+</strong> horizontal or vertical ribbon bands in a straight line for big Ribbon Chain bonuses!</li>
      <li><strong>Workshop Orders:</strong> Complete optional orders at the top for extra score bonuses.</li>
      <li><strong>Special Bonus Pieces:</strong> ⭐ Christmas Star (2× row), 🎁 Golden Present (+400/cell), 🎅 Santa Crate (instant row clear).</li>
    </ul>
  `,
  onStart: resetGame,
  onResize: (w, h) => computeBoardGeom(w, h),
  onUpdate: (dt, w, h) => updateGame(dt, w, h),
  onRender: (ctx, w, h) => renderGame(ctx, w, h),
});
