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

initSnowfall(document.getElementById('snowBg'), { density: 42, speed: 0.7 });

const STRAND_COLORS = ['#ef4444', '#22c55e', '#f7c948', '#38bdf8', '#c084fc'];

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">LEVEL</span><span class="hud-stat-val mint" id="hudLevel">1</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">CROSSINGS</span><span class="hud-stat-val crimson" id="hudCrossings">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">MOVES</span><span class="hud-stat-val" id="hudMoves">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">TIME</span><span class="hud-stat-val ice" id="hudTime">01:30</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');
const btnHint = document.getElementById('btnHint');
const btnRecenter = document.getElementById('btnRecenter');
const btnFinish = document.getElementById('btnFinish');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'christmas_tangle',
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
  best: loadProfile().games.christmas_tangle?.bestScore || 0,
  level: 1,
  levelsCleared: 0,
  totalMoves: 0,
  levelMoves: 0,
  levelElapsed: 0,
  timeLeft: 90,
  noHintStreak: 0,
  usedHintThisLevel: false,
  nodes: [],        // { id, nx, ny, sx, sy, color } normalized [0..1]
  edges: [],        // { a, b, color }
  crossings: [],    // { x, y, e1, e2 } in canvas coords
  crossingEdges: new Set(),
  dragIndex: -1,
  selectedIndex: 0,
  hintNodeIndex: -1,
  hintTimer: 0,
  solvedBannerTimer: 0,
  lastCrossingCount: 0,
};

function ccw(ax, ay, bx, by, cx, cy) {
  return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = ccw(ax, ay, cx, cy, dx, dy);
  const d2 = ccw(bx, by, cx, cy, dx, dy);
  const d3 = ccw(ax, ay, bx, by, cx, cy);
  const d4 = ccw(ax, ay, bx, by, dx, dy);
  if (d1 !== d2 && d3 !== d4) {
    // Compute exact intersection point
    const a1 = by - ay;
    const b1 = ax - bx;
    const c1 = a1 * ax + b1 * ay;
    const a2 = dy - cy;
    const b2 = cx - dx;
    const c2 = a2 * cx + b2 * cy;
    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-6) return { x: (ax + bx) * 0.5, y: (ay + by) * 0.5 };
    return {
      x: (b2 * c1 - b1 * c2) / det,
      y: (a1 * c2 - a2 * c1) / det,
    };
  }
  return null;
}

function countCrossingsForLayout(points, edges) {
  let count = 0;
  for (let i = 0; i < edges.length; i++) {
    const e1 = edges[i];
    const p1 = points[e1.a];
    const p2 = points[e1.b];
    for (let j = i + 1; j < edges.length; j++) {
      const e2 = edges[j];
      if (e1.a === e2.a || e1.a === e2.b || e1.b === e2.a || e1.b === e2.b) continue;
      if (segmentsIntersect(p1.x, p1.y, p2.x, p2.y, points[e2.a].x, points[e2.a].y, points[e2.b].x, points[e2.b].y)) {
        count++;
      }
    }
  }
  return count;
}

/**
 * Generate a guaranteed-solvable planar puzzle scaled to the current level.
 */
function buildLevel(levelNum) {
  const nodeCount = clamp(5 + levelNum, 6, 17);
  const solvedPts = [];

  if (nodeCount <= 9) {
    // Center + outer wreath ring
    solvedPts.push({ x: 0.5, y: 0.5 });
    const ringCount = nodeCount - 1;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2 - Math.PI / 2;
      solvedPts.push({
        x: 0.5 + Math.cos(a) * 0.34,
        y: 0.5 + Math.sin(a) * 0.34,
      });
    }
  } else {
    // Inner ring + outer festive star/wreath ring
    const innerCount = Math.max(4, Math.floor(nodeCount * 0.38));
    const outerCount = nodeCount - innerCount;
    for (let i = 0; i < innerCount; i++) {
      const a = (i / innerCount) * Math.PI * 2 - Math.PI / 2;
      solvedPts.push({ x: 0.5 + Math.cos(a) * 0.17, y: 0.5 + Math.sin(a) * 0.17 });
    }
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 - Math.PI / 2 + 0.14;
      solvedPts.push({ x: 0.5 + Math.cos(a) * 0.37, y: 0.5 + Math.sin(a) * 0.37 });
    }
  }

  // Candidate edges sorted by shortest length in solved layout -> greedily add if planar (0 crossings)
  const candidates = [];
  for (let i = 0; i < nodeCount; i++) {
    for (let j = i + 1; j < nodeCount; j++) {
      const dx = solvedPts[i].x - solvedPts[j].x;
      const dy = solvedPts[i].y - solvedPts[j].y;
      candidates.push({ a: i, b: j, dist: dx * dx + dy * dy });
    }
  }
  candidates.sort((u, v) => u.dist - v.dist);

  const edges = [];
  const targetEdges = Math.min(nodeCount * 2 + Math.floor(levelNum * 0.7), Math.floor((nodeCount * 3 - 6) * 0.85));

  for (const cand of candidates) {
    if (edges.length >= targetEdges) break;
    const p1 = solvedPts[cand.a];
    const p2 = solvedPts[cand.b];
    let crosses = false;
    for (const existing of edges) {
      if (cand.a === existing.a || cand.a === existing.b || cand.b === existing.a || cand.b === existing.b) continue;
      if (segmentsIntersect(p1.x, p1.y, p2.x, p2.y, solvedPts[existing.a].x, solvedPts[existing.a].y, solvedPts[existing.b].x, solvedPts[existing.b].y)) {
        crosses = true;
        break;
      }
    }
    if (!crosses) {
      edges.push({
        a: cand.a,
        b: cand.b,
        color: STRAND_COLORS[edges.length % STRAND_COLORS.length],
      });
    }
  }

  // Scramble node positions onto clean ring slots maximizing crossings
  const slots = [];
  for (let i = 0; i < nodeCount; i++) {
    const a = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? 0.36 : 0.29;
    slots.push({
      x: 0.5 + Math.cos(a) * rad,
      y: 0.5 + Math.sin(a) * rad,
    });
  }

  let bestPerm = solvedPts.map((_, i) => i);
  let bestCross = -1;
  for (let attempt = 0; attempt < 30; attempt++) {
    const perm = slots.map((_, i) => i);
    for (let i = perm.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    const trialPts = perm.map((slotIdx) => slots[slotIdx]);
    const c = countCrossingsForLayout(trialPts, edges);
    if (c > bestCross) {
      bestCross = c;
      bestPerm = perm;
    }
  }

  game.nodes = solvedPts.map((sp, i) => ({
    id: i,
    nx: slots[bestPerm[i]].x,
    ny: slots[bestPerm[i]].y,
    sx: sp.x,
    sy: sp.y,
    color: STRAND_COLORS[i % STRAND_COLORS.length],
  }));
  game.edges = edges;
  game.levelMoves = 0;
  game.levelElapsed = 0;
  game.usedHintThisLevel = false;
  game.hintNodeIndex = -1;
  game.hintTimer = 0;
  game.dragIndex = -1;
  game.selectedIndex = 0;
  recomputeCrossings(false);
}

function toCanvasXY(node) {
  const padX = Math.max(42, game.w * 0.08);
  const padY = Math.max(42, game.h * 0.1);
  return {
    x: padX + node.nx * (game.w - padX * 2),
    y: padY + node.ny * (game.h - padY * 2),
  };
}

function fromCanvasXY(cx, cy) {
  const padX = Math.max(42, game.w * 0.08);
  const padY = Math.max(42, game.h * 0.1);
  return {
    nx: clamp((cx - padX) / Math.max(1, game.w - padX * 2), 0.03, 0.97),
    ny: clamp((cy - padY) / Math.max(1, game.h - padY * 2), 0.03, 0.97),
  };
}

function recomputeCrossings(playChime = true) {
  const pts = game.nodes.map(toCanvasXY);
  const crosses = [];
  const edgeFlags = new Set();

  for (let i = 0; i < game.edges.length; i++) {
    const e1 = game.edges[i];
    const p1 = pts[e1.a];
    const p2 = pts[e1.b];
    for (let j = i + 1; j < game.edges.length; j++) {
      const e2 = game.edges[j];
      if (e1.a === e2.a || e1.a === e2.b || e1.b === e2.a || e1.b === e2.b) continue;
      const hit = segmentsIntersect(p1.x, p1.y, p2.x, p2.y, pts[e2.a].x, pts[e2.a].y, pts[e2.b].x, pts[e2.b].y);
      if (hit) {
        crosses.push({ x: hit.x, y: hit.y, e1: i, e2: j });
        edgeFlags.add(i);
        edgeFlags.add(j);
      }
    }
  }

  if (playChime && crosses.length < game.lastCrossingCount && crosses.length > 0) {
    AudioManager.play('crossingDrop', { step: game.lastCrossingCount - crosses.length });
  }
  game.lastCrossingCount = crosses.length;
  game.crossings = crosses;
  game.crossingEdges = edgeFlags;
  syncHud();
}

function handleLevelSolved() {
  if (game.solvedBannerTimer > 0) return;
  game.solvedBannerTimer = 1.45;
  game.levelsCleared += 1;
  btnFinish.disabled = false;

  if (!game.usedHintThisLevel) game.noHintStreak = Math.min(3, game.noHintStreak + 1);
  else game.noHintStreak = 0;

  const basePts = 450 + game.level * 180;
  const speedBonus = Math.max(0, Math.round((45 - game.levelElapsed) * 14));
  const effBonus = Math.max(0, Math.round((game.nodes.length * 2 - game.levelMoves) * 28));
  const streakMult = 1 + game.noHintStreak * 0.15;
  const gained = Math.round((basePts + speedBonus + effBonus) * streakMult);
  game.score += gained;

  const timeBonus = Math.min(45, 26 + game.level * 2);
  game.timeLeft = Math.min(150, game.timeLeft + timeBonus);

  AudioManager.play('puzzleSolved');
  particles.burst(game.w * 0.5, game.h * 0.45, {
    count: 42,
    colors: ['#f7c948', '#4ade80', '#ef4444', '#7dd3fc', '#ffffff'],
    speedMax: 260,
  });
  popups.add(game.w * 0.5, game.h * 0.42, `CIRCUIT LIT! +${gained} (+${timeBonus}s)`, {
    color: '#6ee7b7',
    size: 20,
    life: 1.4,
  });
  syncHud();
}

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudLevel', String(game.level));
  nav.setStat('hudCrossings', String(game.crossings.length));
  nav.setStat('hudMoves', String(game.totalMoves));
  const sec = Math.max(0, Math.ceil(game.timeLeft));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  nav.setStat('hudTime', `${mm}:${ss}`);
}

function resetGame({ width, height }) {
  game.w = width;
  game.h = height;
  game.score = 0;
  game.best = loadProfile().games.christmas_tangle?.bestScore || 0;
  game.level = 1;
  game.levelsCleared = 0;
  game.totalMoves = 0;
  game.timeLeft = 90;
  game.noHintStreak = 0;
  game.solvedBannerTimer = 0;
  btnFinish.disabled = true;
  particles.items.length = 0;
  popups.items.length = 0;
  buildLevel(1);
  syncHud();
}

function updateGame(dt, w, h) {
  game.w = w;
  game.h = h;
  particles.update(dt);
  popups.update(dt);

  if (game.hintTimer > 0) {
    game.hintTimer -= dt;
    if (game.hintTimer <= 0) game.hintNodeIndex = -1;
  }

  if (game.solvedBannerTimer > 0) {
    game.solvedBannerTimer -= dt;
    if (game.solvedBannerTimer <= 0) {
      game.level += 1;
      buildLevel(game.level);
    }
    return;
  }

  game.levelElapsed += dt;
  game.timeLeft -= dt;
  syncHud();

  if (game.timeLeft <= 0) {
    finishSession('Power Timer Expired!', `You illuminated ${game.levelsCleared} holiday light ${game.levelsCleared === 1 ? 'circuit' : 'circuits'}!`);
  }
}

function finishSession(headline, reason) {
  shell.finishRun({
    score: game.score,
    headline,
    reason,
    celebrate: game.levelsCleared >= 1,
    stats: [
      { label: 'Circuits Cleared', value: String(game.levelsCleared) },
      { label: 'Highest Level', value: String(game.level) },
      { label: 'Total Moves', value: String(game.totalMoves) },
      { label: 'Personal Best', value: formatScore(Math.max(game.best, game.score)) },
    ],
    meta: {
      levels: game.levelsCleared,
      moves: game.totalMoves,
      best_level: game.level,
    },
  });
}

function renderGame(ctx, w, h) {
  // Evergreen workshop pegboard backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  bg.addColorStop(0, '#13312b');
  bg.addColorStop(1, '#071416');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle pegboard holes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let x = 28; x < w; x += 34) {
    for (let y = 28; y < h; y += 34) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const pts = game.nodes.map(toCanvasXY);
  const solved = game.crossings.length === 0;
  const t = performance.now() / 1000;

  // Draw light strands
  for (let i = 0; i < game.edges.length; i++) {
    const e = game.edges[i];
    const p1 = pts[e.a];
    const p2 = pts[e.b];
    const isCrossed = game.crossingEdges.has(i);
    const isGrabbed = e.a === game.dragIndex || e.b === game.dragIndex;

    ctx.save();
    ctx.lineCap = 'round';
    if (solved) {
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 4.5;
    } else if (isCrossed) {
      ctx.strokeStyle = isGrabbed ? '#fbbf24' : '#ef4444';
      ctx.lineWidth = isGrabbed ? 4.2 : 3.2;
    } else {
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = isGrabbed ? '#fde047' : '#4ade80';
      ctx.lineWidth = isGrabbed ? 4 : 3.2;
    }
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // Mini festive bulbs along uncrossed / solved strands
    if (!isCrossed || solved) {
      const steps = 3;
      for (let s = 1; s < steps; s++) {
        const bx = p1.x + ((p2.x - p1.x) * s) / steps;
        const by = p1.y + ((p2.y - p1.y) * s) / steps;
        ctx.fillStyle = solved ? STRAND_COLORS[(i + s) % STRAND_COLORS.length] : '#fde68a';
        ctx.beginPath();
        ctx.arc(bx, by, solved ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Animated crossing spark markers
  for (const c of game.crossings) {
    const pulse = 5 + Math.sin(t * 10) * 1.6;
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, pulse + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Hint target halo (shows solved location for the hinted node!)
  if (game.hintNodeIndex >= 0 && game.hintTimer > 0) {
    const hn = game.nodes[game.hintNodeIndex];
    const targetXY = toCanvasXY({ nx: hn.sx, ny: hn.sy });
    ctx.save();
    ctx.strokeStyle = '#fde047';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetXY.x, targetXY.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Light Nodes (Bulbs / Plugs)
  for (let i = 0; i < game.nodes.length; i++) {
    const n = game.nodes[i];
    const p = pts[i];
    const isActive = i === game.dragIndex || i === game.selectedIndex;
    const isHinted = i === game.hintNodeIndex && game.hintTimer > 0;
    const r = isActive ? 16 : 13;

    ctx.save();
    if (solved || isHinted || isActive) {
      ctx.shadowColor = isHinted ? '#fde047' : n.color;
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = n.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isActive ? '#ffffff' : '#fde68a';
    ctx.lineWidth = isActive ? 3 : 1.6;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(p.x - r * 0.28, p.y - r * 0.28, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Compact status badge inside canvas
  ctx.save();
  ctx.fillStyle = 'rgba(7, 20, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 220, 28, 9);
  ctx.fill();
  ctx.fillStyle = solved ? '#6ee7b7' : '#fde68a';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    solved ? '✨ ALL STRANDS UNTANGLED!' : `Level ${game.level} · ${game.crossings.length} Crossings Left`,
    22,
    26
  );
  ctx.restore();

  particles.draw(ctx);
  popups.draw(ctx);
}

// Dragging & Pointer Logic
function findNodeAt(cx, cy) {
  const pts = game.nodes.map(toCanvasXY);
  let best = -1;
  let bestDist = 32 * 32; // generous touch hit radius
  for (let i = 0; i < pts.length; i++) {
    const dx = pts[i].x - cx;
    const dy = pts[i].y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      best = i;
    }
  }
  return best;
}

canvas.addEventListener('pointerdown', (e) => {
  if (shell.getState() !== 'playing' || game.solvedBannerTimer > 0) return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  const idx = findNodeAt(pt.x, pt.y);
  if (idx >= 0) {
    game.dragIndex = idx;
    game.selectedIndex = idx;
    if (typeof canvas.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    }
    AudioManager.play('nodeGrab');
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (shell.getState() !== 'playing' || game.dragIndex < 0 || game.solvedBannerTimer > 0) return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  const norm = fromCanvasXY(pt.x, pt.y);
  game.nodes[game.dragIndex].nx = norm.nx;
  game.nodes[game.dragIndex].ny = norm.ny;
  recomputeCrossings(true);
});

function releaseDrag() {
  if (game.dragIndex < 0) return;
  const idx = game.dragIndex;
  game.dragIndex = -1;
  game.levelMoves += 1;
  game.totalMoves += 1;

  // Soft anti-overlap nudge so two nodes don't sit directly on top of each other
  const cur = game.nodes[idx];
  for (let i = 0; i < game.nodes.length; i++) {
    if (i === idx) continue;
    const other = game.nodes[i];
    const dx = cur.nx - other.nx;
    const dy = cur.ny - other.ny;
    if (dx * dx + dy * dy < 0.002) {
      cur.nx = clamp(cur.nx + 0.04, 0.05, 0.95);
      cur.ny = clamp(cur.ny + 0.04, 0.05, 0.95);
    }
  }

  AudioManager.play('nodeDrop');
  recomputeCrossings(true);
  if (game.crossings.length === 0) {
    handleLevelSolved();
  }
}

canvas.addEventListener('pointerup', releaseDrag);
canvas.addEventListener('pointercancel', releaseDrag);

// Action buttons (Hint, Re-center, Finish & Save)
function triggerHint() {
  if (shell.getState() !== 'playing' || game.solvedBannerTimer > 0 || game.crossings.length === 0) return;
  // Find node belonging to the most crossing edges
  const counts = new Array(game.nodes.length).fill(0);
  for (const eIdx of game.crossingEdges) {
    const e = game.edges[eIdx];
    counts[e.a]++;
    counts[e.b]++;
  }
  let bestIdx = 0;
  let bestCount = -1;
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] > bestCount) {
      bestCount = counts[i];
      bestIdx = i;
    }
  }
  game.usedHintThisLevel = true;
  game.hintNodeIndex = bestIdx;
  game.hintTimer = 2.8;
  // Gently nudge node 45% toward its solved position
  const n = game.nodes[bestIdx];
  n.nx = n.nx + (n.sx - n.nx) * 0.45;
  n.ny = n.ny + (n.sy - n.ny) * 0.45;
  AudioManager.play('click');
  recomputeCrossings(true);
  if (game.crossings.length === 0) {
    handleLevelSolved();
  }
}

btnHint?.addEventListener('click', triggerHint);
btnRecenter?.addEventListener('click', () => {
  if (shell.getState() !== 'playing') return;
  for (const n of game.nodes) {
    n.nx = clamp(n.nx, 0.08, 0.92);
    n.ny = clamp(n.ny, 0.08, 0.92);
  }
  AudioManager.play('click');
  recomputeCrossings(false);
});
btnFinish?.addEventListener('click', () => {
  if (shell.getState() !== 'playing' || game.levelsCleared < 1) return;
  finishSession(
    'Circuits Saved!',
    `Elf power locked in after clearing ${game.levelsCleared} ${game.levelsCleared === 1 ? 'level' : 'levels'}!`
  );
});

// Keyboard support
window.addEventListener('keydown', (e) => {
  if (shell.getState() !== 'playing' || game.solvedBannerTimer > 0) return;
  if (e.key === 'Tab' || e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    const dir = e.key === 'q' || e.key === 'Q' ? -1 : 1;
    game.selectedIndex = (game.selectedIndex + dir + game.nodes.length) % game.nodes.length;
    AudioManager.play('click');
    return;
  }
  if (e.key === 'h' || e.key === 'H') {
    triggerHint();
    return;
  }
  const n = game.nodes[game.selectedIndex];
  if (!n) return;
  const step = 0.04;
  let moved = false;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { n.nx = clamp(n.nx - step, 0.04, 0.96); moved = true; }
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { n.nx = clamp(n.nx + step, 0.04, 0.96); moved = true; }
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { n.ny = clamp(n.ny - step, 0.04, 0.96); moved = true; }
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { n.ny = clamp(n.ny + step, 0.04, 0.96); moved = true; }
  if (moved) {
    e.preventDefault();
    game.levelMoves += 1;
    game.totalMoves += 1;
    recomputeCrossings(true);
    if (game.crossings.length === 0) handleLevelSolved();
  }
});

shell = createGameShell({
  gameId: 'christmas_tangle',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Untangle Santa’s workshop electrical circuits so no light strands cross each other!</p>
    <ul>
      <li><strong>Red Strands:</strong> Currently crossing another wire (look for bright yellow sparks at intersections).</li>
      <li><strong>Green Strands:</strong> Clear and untangled! When crossings hit <strong>0</strong>, all bulbs light up!</li>
      <li><strong>Scoring &amp; Time:</strong> Faster clears and fewer moves earn bigger bonuses and add extra time to the clock.</li>
      <li><strong>Finish &amp; Save:</strong> Once you clear 1+ circuit, tap <strong>FINISH &amp; SAVE</strong> anytime to bank your score, or keep climbing!</li>
    </ul>
  `,
  onStart: resetGame,
  onUpdate: (dt, w, h) => updateGame(dt, w, h),
  onRender: (ctx, w, h) => renderGame(ctx, w, h),
});
