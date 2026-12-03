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

initSnowfall(document.getElementById('snowBg'), { density: 50, speed: 0.75 });

const ORNAMENT_TYPES = [
  { id: 'bauble', label: 'Classic Bauble', r: 15, mass: 1.0, points: 100, color: '#ef4444', shape: 'circle', unlockAt: 0 },
  { id: 'bell', label: 'Mini Gold Bell', r: 13, mass: 0.75, points: 110, color: '#f7c948', shape: 'bell', unlockAt: 0 },
  { id: 'cane', label: 'Candy Cane', r: 15, mass: 1.1, points: 130, color: '#f43f5e', shape: 'cane', unlockAt: 3 },
  { id: 'star', label: 'Gingerbread Star', r: 16, mass: 1.25, points: 150, color: '#d97706', shape: 'star', unlockAt: 5 },
  { id: 'gift', label: 'Heavy Gift Box', r: 17, mass: 1.85, points: 180, color: '#22c55e', shape: 'box', unlockAt: 7 },
  { id: 'jumbo', label: 'Jumbo Glitter Globe', r: 21, mass: 2.1, points: 220, color: '#38bdf8', shape: 'circle', unlockAt: 10 },
  { id: 'icicle', label: 'Slippery Icicle', r: 13, mass: 1.15, points: 160, color: '#bae6fd', shape: 'icicle', unlockAt: 12 },
];

const SPECIAL_TYPES = [
  { id: 'gold_star', label: 'Golden Star (+Stability)', r: 17, mass: 0.9, points: 350, color: '#fde047', shape: 'star', special: 'stabilize' },
  { id: 'pinecone', label: 'Counterweight Cone', r: 16, mass: 2.3, points: 260, color: '#a16207', shape: 'cone', special: 'counter' },
  { id: 'feather', label: 'Feather Snowflake', r: 14, mass: 0.35, points: 240, color: '#e0f2fe', shape: 'snowflake', special: 'feather' },
];

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">BEST</span><span class="hud-stat-val" id="hudBest">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">ORNAMENTS</span><span class="hud-stat-val mint" id="hudCount">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">COMBO</span><span class="hud-stat-val ice" id="hudCombo">x1</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">STABILITY</span><span class="hud-stat-val crimson" id="hudStability">100%</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'ornament_drop',
  statsHtml,
  onOpenHelp: () => shell?.openHowToModal(),
  onTogglePause: () => shell?.togglePause(),
});

const particles = new ParticleSystem();
const popups = new FloatingTextSystem();

const keys = { left: false, right: false };
let touchLeft = false;
let touchRight = false;

const game = {
  w: 800,
  h: 520,
  score: 0,
  best: loadProfile().games.ornament_drop?.bestScore || 0,
  ornamentsPlaced: 0,
  combo: 0,
  maxCombo: 0,
  milestones: 0,
  balancedCount: 0,
  stability: 100,
  theta: 0,
  omega: 0,
  maxTiltRad: (28 * Math.PI) / 180,
  treeBaseX: 400,
  treeBaseY: 470,
  treeHeight: 330,
  treeMaxHalfW: 138,
  dropperX: 400,
  dropperY: 48,
  dropperSwayPhase: 0,
  dropCooldown: 0,
  held: null,
  next: null,
  falling: [],
  attached: [],
  fallenBroken: [],
  windForce: 0,
  windTimer: 7,
  windActiveTimer: 0,
  creakCooldown: 0,
  elapsed: 0,
};

function computeTreeGeom(w, h) {
  game.w = w;
  game.h = h;
  game.treeBaseX = w * 0.5;
  game.treeBaseY = h - 38;
  game.treeHeight = clamp(h * 0.68, 220, 410);
  game.treeMaxHalfW = clamp(Math.min(w * 0.36, game.treeHeight * 0.65), 102, 245);
  game.dropperY = 44;
  game.dropperX = clamp(game.dropperX, game.treeBaseX - game.treeMaxHalfW - 24, game.treeBaseX + game.treeMaxHalfW + 24);
}

function pickOrnamentType() {
  if (game.ornamentsPlaced > 0 && game.ornamentsPlaced % 5 === 0) {
    return { ...SPECIAL_TYPES[Math.floor(Math.random() * SPECIAL_TYPES.length)] };
  }
  const unlocked = ORNAMENT_TYPES.filter((o) => game.ornamentsPlaced >= o.unlockAt);
  const chosen = unlocked[Math.floor(Math.random() * unlocked.length)];
  const palette = ['#ef4444', '#f7c948', '#38bdf8', '#c084fc', '#fb7185', '#4ade80'];
  const color = chosen.id === 'bauble' || chosen.id === 'jumbo'
    ? palette[Math.floor(Math.random() * palette.length)]
    : chosen.color;
  return { ...chosen, color };
}

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudBest', formatScore(Math.max(game.best, game.score)));
  nav.setStat('hudCount', String(game.ornamentsPlaced));
  nav.setStat('hudCombo', `x${Math.min(5, 1 + Math.floor(game.combo / 2))}`);
  nav.setStat('hudStability', `${Math.round(clamp(game.stability, 0, 100))}%`);
}

function resetGame({ width, height }) {
  computeTreeGeom(width, height);
  game.score = 0;
  game.best = loadProfile().games.ornament_drop?.bestScore || 0;
  game.ornamentsPlaced = 0;
  game.combo = 0;
  game.maxCombo = 0;
  game.milestones = 0;
  game.balancedCount = 0;
  game.stability = 100;
  game.theta = 0;
  game.omega = 0;
  game.dropperX = game.treeBaseX;
  game.dropperSwayPhase = 0;
  game.dropCooldown = 0;
  game.falling = [];
  game.attached = [];
  game.fallenBroken = [];
  game.windForce = 0;
  game.windTimer = 8;
  game.windActiveTimer = 0;
  game.elapsed = 0;
  particles.items.length = 0;
  popups.items.length = 0;

  game.held = pickOrnamentType();
  game.next = pickOrnamentType();
  syncHud();
}

function treeHalfWidthAtLocalY(localY) {
  // localY goes from 0 (base) to -treeHeight (tip)
  const hFrac = clamp(-localY / game.treeHeight, 0, 1);
  if (hFrac < 0.08 || hFrac > 0.99) return 0;
  // 4-tier evergreen scalloped profile
  const tierMod = 1 + 0.14 * Math.sin(hFrac * Math.PI * 8);
  return game.treeMaxHalfW * (1 - hFrac * 0.92) * clamp(tierMod, 0.78, 1.12);
}

function worldToTreeLocal(wx, wy) {
  const dx = wx - game.treeBaseX;
  const dy = wy - game.treeBaseY;
  const c = Math.cos(-game.theta);
  const s = Math.sin(-game.theta);
  return {
    lx: dx * c - dy * s,
    ly: dx * s + dy * c,
  };
}

function treeLocalToWorld(lx, ly) {
  const c = Math.cos(game.theta);
  const s = Math.sin(game.theta);
  return {
    wx: game.treeBaseX + lx * c - ly * s,
    wy: game.treeBaseY + lx * s + ly * c,
  };
}

function dropHeldOrnament() {
  if (!shell || shell.getState() !== 'playing') return;
  if (!game.held || game.dropCooldown > 0 || game.falling.length >= 4) return;

  const orb = game.held;
  game.falling.push({
    ...orb,
    x: game.dropperX,
    y: game.dropperY + 26,
    vx: 0,
    vy: 60,
    rot: 0,
    vrot: randRange(-1.8, 1.8),
    bounces: 0,
  });
  game.held = game.next;
  game.next = pickOrnamentType();
  game.dropCooldown = 0.34;
  AudioManager.play('click');
}

function netTreeTorque() {
  let torque = 0;
  for (const o of game.attached) {
    const worldOffset = o.lx * Math.cos(game.theta) - o.ly * 0.25 * Math.sin(game.theta);
    torque += o.mass * worldOffset;
  }
  return torque;
}

function updateGame(dt) {
  game.elapsed += dt;
  game.dropCooldown = Math.max(0, game.dropCooldown - dt);
  game.creakCooldown = Math.max(0, game.creakCooldown - dt);
  particles.update(dt);
  popups.update(dt);

  // Move dropper via keyboard or touch buttons
  const moveDir = (keys.right || touchRight ? 1 : 0) - (keys.left || touchLeft ? 1 : 0);
  if (moveDir !== 0) {
    game.dropperX += moveDir * 330 * dt;
  }

  // Gentle overhead sway after 7 ornaments
  let swayOffset = 0;
  if (game.ornamentsPlaced >= 7) {
    game.dropperSwayPhase += dt * (1.3 + Math.min(1.6, (game.ornamentsPlaced - 7) * 0.08));
    swayOffset = Math.sin(game.dropperSwayPhase) * Math.min(34, (game.ornamentsPlaced - 5) * 2.4);
  }
  const minX = game.treeBaseX - game.treeMaxHalfW - 22;
  const maxX = game.treeBaseX + game.treeMaxHalfW + 22;
  game.dropperX = clamp(game.dropperX + swayOffset * dt * 1.4, minX, maxX);

  // Periodic Workshop Draft after 10 ornaments
  if (game.ornamentsPlaced >= 10) {
    if (game.windActiveTimer > 0) {
      game.windActiveTimer -= dt;
      if (game.windActiveTimer <= 0) game.windForce = 0;
    } else {
      game.windTimer -= dt;
      if (game.windTimer <= 0) {
        game.windForce = (Math.random() < 0.5 ? -1 : 1) * randRange(0.35, 0.62);
        game.windActiveTimer = 2.8;
        game.windTimer = randRange(6, 10);
        popups.add(game.treeBaseX, 110, game.windForce > 0 ? '💨 Draft →' : '← Draft 💨', { color: '#7dd3fc', size: 15 });
      }
    }
  }

  // Angular spring physics for tree sway
  const torque = netTreeTorque();
  const restoringK = 4.2;
  const torqueScale = 0.0048;
  const angularAccel = torque * torqueScale + game.windForce - restoringK * game.theta - 2.2 * game.omega;
  game.omega += angularAccel * dt;
  game.theta += game.omega * dt;

  // Stability drain when leaning past half-tilt (no free passive regen)
  const leanRatio = Math.abs(game.theta) / game.maxTiltRad;
  if (leanRatio > 0.52) {
    game.stability -= (leanRatio - 0.5) * 38 * dt;
    if (game.creakCooldown <= 0) {
      AudioManager.play('treeCreak');
      game.creakCooldown = 0.65;
    }
  }

  // Update falling ornaments
  for (let i = game.falling.length - 1; i >= 0; i--) {
    const f = game.falling[i];
    f.vy += 680 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.rot += f.vrot * dt;

    // Collide with already placed ornaments
    let collidedThisStep = false;
    for (const placed of game.attached) {
      const pw = treeLocalToWorld(placed.lx, placed.ly);
      const dx = f.x - pw.wx;
      const dy = f.y - pw.wy;
      const minDist = f.r + placed.r - 2;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist && distSq >= 0) {
        collidedThisStep = true;
        const dist = Math.max(0.01, Math.sqrt(distSq));
        let nx = dx / dist;
        let ny = dy / dist;
        if (Math.abs(nx) < 0.25) {
          const side = dx > 0.5 ? 1 : dx < -0.5 ? -1 : (Math.random() < 0.5 ? 1 : -1);
          nx = side * 0.32;
          ny = -Math.sqrt(1 - nx * nx);
        }
        f.x = pw.wx + nx * (minDist + 1.5);
        f.y = pw.wy + ny * (minDist + 1.5);
        const dot = f.vx * nx + f.vy * ny;
        if (dot < 0) {
          f.vx = clamp((f.vx - 1.15 * dot * nx) * 0.48, -90, 90);
          f.vy = Math.max(-55, (f.vy - 1.15 * dot * ny) * 0.45);
          f.vrot += nx * 4;
          f.bounces = (f.bounces || 0) + 1;
          game.omega += placed.lx * 0.0007;
          AudioManager.play('nodeDrop');
          particles.burst(pw.wx, pw.wy, { count: 6, colors: ['#fde68a', '#ffffff'], speedMax: 90 });
        }
      }
    }

    // Check catch on tree branches (allow catching after bouncing as long as it's inside tree silhouette)
    const local = worldToTreeLocal(f.x, f.y);
    const halfW = treeHalfWidthAtLocalY(local.ly);
    if (halfW > 0 && Math.abs(local.lx) <= halfW + f.r * 0.48) {
      // Only skip catch on a steep outer-rim graze; inner bounces catch cleanly!
      const nearEdge = !collidedThisStep && Math.abs(local.lx) > halfW - 2 && Math.abs(f.vx) > 120;
      if (!nearEdge && (!collidedThisStep || f.bounces >= 2)) {
        const prevTorque = torque;
        const newOrn = {
          ...f,
          lx: clamp(local.lx, -halfW + 4, halfW - 4),
          ly: local.ly,
          wobble: 1,
        };
        game.attached.push(newOrn);
        game.falling.splice(i, 1);

        game.ornamentsPlaced += 1;
        game.combo += 1;
        game.maxCombo = Math.max(game.maxCombo, game.combo);

        const nextTorque = netTreeTorque();
        const isCounterbalance = Math.abs(nextTorque) < Math.abs(prevTorque) && Math.abs(prevTorque) > 40;
        const isCentered = Math.abs(newOrn.lx) < halfW * 0.34;
        const mult = Math.min(5, 1 + Math.floor((game.combo - 1) / 2));

        let gained = f.points * mult;
        let bonusTag = '';
        if (isCounterbalance) {
          gained += 250;
          game.balancedCount += 1;
          bonusTag = 'COUNTERBALANCE +250!';
        } else if (isCentered) {
          gained += 120;
          game.balancedCount += 1;
          bonusTag = 'BALANCED +120!';
        }

        if (f.special === 'stabilize') {
          game.stability = Math.min(100, game.stability + 12);
          AudioManager.play('ornamentGold');
        } else {
          AudioManager.play('ornamentPlace', { combo: game.combo });
        }

        game.omega += (newOrn.lx * newOrn.mass) * 0.0018;
        game.score += gained;

        const wPos = treeLocalToWorld(newOrn.lx, newOrn.ly);
        particles.burst(wPos.wx, wPos.wy, {
          count: f.special ? 22 : 12,
          colors: [f.color, '#f7c948', '#ffffff'],
        });
        popups.add(wPos.wx, wPos.wy - 12, `+${gained}${bonusTag ? ' ' + bonusTag : ''}`, {
          color: bonusTag ? '#6ee7b7' : '#fde68a',
          size: bonusTag ? 17 : 15,
        });

        // Milestone every 5 ornaments!
        if (game.ornamentsPlaced % 5 === 0) {
          game.milestones += 1;
          game.score += 500;
          game.stability = Math.min(100, game.stability + 10);
          AudioManager.play('milestone');
          popups.add(game.treeBaseX, game.treeBaseY - game.treeHeight - 16, '✨ MILESTONE +500! ✨', {
            color: '#f7c948',
            size: 20,
            life: 1.4,
          });
          particles.burst(game.treeBaseX, game.treeBaseY - game.treeHeight * 0.6, {
            count: 30,
            colors: ['#f7c948', '#ef4444', '#4ade80', '#7dd3fc'],
            speedMax: 230,
          });
        }
        continue;
      }
    }

    // Floor miss
    if (f.y + f.r >= game.treeBaseY + 10) {
      game.falling.splice(i, 1);
      game.combo = 0;
      game.stability -= 25;
      game.fallenBroken.push({ x: f.x, y: game.treeBaseY + 6, color: f.color, life: 1.2 });
      AudioManager.play('ornamentMiss');
      particles.burst(f.x, game.treeBaseY + 2, { count: 14, colors: [f.color, '#fca5a5'], speedMax: 140 });
      popups.add(f.x, game.treeBaseY - 20, 'SMASH! -25% Stability', { color: '#fda4af', size: 15 });
    }
  }

  for (let i = game.fallenBroken.length - 1; i >= 0; i--) {
    game.fallenBroken[i].life -= dt;
    if (game.fallenBroken[i].life <= 0) game.fallenBroken.splice(i, 1);
  }

  syncHud();

  // Check failure
  if (Math.abs(game.theta) >= game.maxTiltRad || game.stability <= 0) {
    const tipped = Math.abs(game.theta) >= game.maxTiltRad;
    shell.finishRun({
      score: game.score,
      headline: tipped ? 'Timber! The Tree Tipped!' : 'Stability Lost!',
      reason: tipped
        ? `The evergreen leaned past ${Math.round((game.maxTiltRad * 180) / Math.PI)}° after ${game.ornamentsPlaced} ornaments!`
        : 'Too many ornaments shattered on the workshop floor!',
      stats: [
        { label: 'Ornaments Placed', value: String(game.ornamentsPlaced) },
        { label: 'Best Combo', value: `${game.maxCombo}x` },
        { label: 'Balanced Drops', value: String(game.balancedCount) },
        { label: 'Milestones', value: String(game.milestones) },
      ],
      meta: {
        ornaments: game.ornamentsPlaced,
        max_combo: game.maxCombo,
        milestones: game.milestones,
        balanced: game.balancedCount,
      },
    });
  }
}

function drawOrnamentShape(ctx, orb, x, y, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Gold hook cap
  ctx.fillStyle = '#f7c948';
  ctx.fillRect(-4, -orb.r - 3, 8, 5);

  if (orb.shape === 'star') {
    ctx.beginPath();
    let ang = -Math.PI / 2;
    const step = Math.PI / 5;
    for (let i = 0; i < 5; i++) {
      ctx.lineTo(Math.cos(ang) * orb.r, Math.sin(ang) * orb.r);
      ang += step;
      ctx.lineTo(Math.cos(ang) * (orb.r * 0.46), Math.sin(ang) * (orb.r * 0.46));
      ang += step;
    }
    ctx.closePath();
    ctx.fillStyle = orb.color;
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (orb.shape === 'box') {
    const s = orb.r * 1.55;
    ctx.fillStyle = orb.color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(-3, -s / 2, 6, s);
    ctx.fillRect(-s / 2, -3, s, 6);
  } else if (orb.shape === 'bell') {
    ctx.fillStyle = orb.color;
    ctx.beginPath();
    ctx.moveTo(-orb.r * 0.75, orb.r * 0.65);
    ctx.quadraticCurveTo(-orb.r * 0.6, -orb.r * 0.9, 0, -orb.r * 0.95);
    ctx.quadraticCurveTo(orb.r * 0.6, -orb.r * 0.9, orb.r * 0.75, orb.r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(0, orb.r * 0.7, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (orb.shape === 'cane') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -3, orb.r * 0.45, Math.PI, 0, false);
    ctx.lineTo(orb.r * 0.45, orb.r * 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (orb.shape === 'icicle') {
    ctx.fillStyle = orb.color;
    ctx.beginPath();
    ctx.moveTo(-orb.r * 0.45, -orb.r * 0.8);
    ctx.lineTo(orb.r * 0.45, -orb.r * 0.8);
    ctx.lineTo(0, orb.r * 1.15);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = orb.color;
    ctx.beginPath();
    ctx.arc(0, 0, orb.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.arc(-orb.r * 0.3, -orb.r * 0.3, orb.r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderGame(ctx, w, h, state) {
  // Cozy workshop backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a1c24');
  bg.addColorStop(0.75, '#132b2d');
  bg.addColorStop(1, '#26150f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle floor
  ctx.fillStyle = '#3d2216';
  ctx.fillRect(0, game.treeBaseY + 6, w, h - game.treeBaseY);
  ctx.fillStyle = 'rgba(247, 201, 72, 0.28)';
  ctx.fillRect(0, game.treeBaseY + 6, w, 2);

  // Balance Gauge Arc below stand
  const tiltRatio = clamp(game.theta / game.maxTiltRad, -1, 1);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(game.treeBaseX, game.treeBaseY + 22, 74, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  const indicatorAngle = Math.PI * 1.5 + tiltRatio * (Math.PI * 0.35);
  ctx.fillStyle = Math.abs(tiltRatio) > 0.7 ? '#ef4444' : '#4ade80';
  ctx.beginPath();
  ctx.arc(
    game.treeBaseX + Math.cos(indicatorAngle) * 74,
    game.treeBaseY + 22 + Math.sin(indicatorAngle) * 74,
    6,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();

  // Draw swaying tree
  ctx.save();
  ctx.translate(game.treeBaseX, game.treeBaseY);
  ctx.rotate(game.theta);

  // Trunk & stand
  ctx.fillStyle = '#5c3626';
  ctx.fillRect(-16, -24, 32, 26);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(-34, -4, 68, 12);

  // 4 layered evergreen cones
  const tiers = [
    [1.0, 0.08, 0.44, '#14532d'],
    [0.82, 0.30, 0.64, '#166534'],
    [0.64, 0.50, 0.82, '#15803d'],
    [0.44, 0.70, 0.99, '#16a34a'],
  ];
  for (const [wRatio, bFrac, tFrac, col] of tiers) {
    const hw = game.treeMaxHalfW * wRatio;
    const by = -game.treeHeight * bFrac;
    const ty = -game.treeHeight * tFrac;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-hw, by);
    ctx.lineTo(hw, by);
    ctx.lineTo(0, ty);
    ctx.closePath();
    ctx.fill();
  }

  // Milestone garland lights lit up the tree
  if (game.milestones > 0) {
    const bulbCols = ['#f7c948', '#ef4444', '#7dd3fc', '#4ade80'];
    const bands = Math.min(4, game.milestones);
    for (let b = 0; b < bands; b++) {
      const ly = -game.treeHeight * (0.2 + b * 0.18);
      const hw = treeHalfWidthAtLocalY(ly);
      for (let k = -2; k <= 2; k++) {
        const bx = (k / 2.4) * hw;
        ctx.fillStyle = bulbCols[(b + k + 4) % bulbCols.length];
        ctx.beginPath();
        ctx.arc(bx, ly + Math.abs(k) * 3, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Tree topper star
  drawOrnamentShape(ctx, { r: 16, color: '#f7c948', shape: 'star' }, 0, -game.treeHeight - 6, 0);

  // Attached ornaments
  for (const o of game.attached) {
    drawOrnamentShape(ctx, o, o.lx, o.ly, o.rot * 0.15);
  }
  ctx.restore();

  // Falling ornaments
  for (const f of game.falling) {
    drawOrnamentShape(ctx, f, f.x, f.y, f.rot);
  }

  // Dropper hook & aim guide
  if (state === 'playing' && game.held) {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.35)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(game.dropperX, game.dropperY + 28);
    ctx.lineTo(game.dropperX, game.treeBaseY - 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // Overhead rail & hook
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(game.dropperX, 0);
    ctx.lineTo(game.dropperX, game.dropperY);
    ctx.stroke();
    drawOrnamentShape(ctx, game.held, game.dropperX, game.dropperY + 18, 0);
    ctx.restore();
  }

  // NEXT ornament preview pill (top right)
  if (game.next && state === 'playing') {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 21, 27, 0.78)';
    ctx.strokeStyle = 'rgba(247, 201, 72, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(w - 134, 12, 120, 56, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b8cfd6';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillText('NEXT', w - 120, 29);
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText(game.next.label.slice(0, 13), w - 120, 58);
    drawOrnamentShape(ctx, { ...game.next, r: 11 }, w - 34, 34, 0);
    ctx.restore();
  }

  // Stability Bar (top left)
  ctx.save();
  ctx.fillStyle = 'rgba(8, 21, 27, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 160, 30, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(22, 24, 144, 10);
  const stPct = clamp(game.stability / 100, 0, 1);
  ctx.fillStyle = stPct > 0.5 ? '#22c55e' : stPct > 0.25 ? '#f59e0b' : '#ef4444';
  ctx.fillRect(22, 24, 144 * stPct, 10);
  ctx.fillStyle = '#fdf8ef';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.fillText(`STABILITY ${Math.round(game.stability)}%`, 22, 21);
  ctx.restore();

  particles.draw(ctx);
  popups.draw(ctx);
}

// Desktop & Touch Pointer Inputs on Canvas
let pointerDownX = 0;
let pointerMoved = false;

canvas.addEventListener('pointerdown', (e) => {
  if (shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  pointerDownX = pt.x;
  pointerMoved = false;
  game.dropperX = clamp(pt.x, game.treeBaseX - game.treeMaxHalfW - 22, game.treeBaseX + game.treeMaxHalfW + 22);
});

canvas.addEventListener('pointermove', (e) => {
  if (shell.getState() !== 'playing') return;
  const pt = getCanvasPoint(canvas, e.clientX, e.clientY);
  if (e.pointerType === 'mouse' || e.buttons > 0) {
    if (Math.abs(pt.x - pointerDownX) > 10) pointerMoved = true;
    game.dropperX = clamp(pt.x, game.treeBaseX - game.treeMaxHalfW - 22, game.treeBaseX + game.treeMaxHalfW + 22);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (shell.getState() !== 'playing') return;
  if (e.pointerType !== 'mouse' && pointerMoved) return;
  dropHeldOrnament();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
    if (shell.getState() === 'playing') {
      e.preventDefault();
      dropHeldOrnament();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});

bindHoldButton(document.getElementById('btnLeft'), () => { touchLeft = true; }, () => { touchLeft = false; });
bindHoldButton(document.getElementById('btnRight'), () => { touchRight = true; }, () => { touchRight = false; });
bindHoldButton(document.getElementById('btnDrop'), () => dropHeldOrnament(), () => {});

shell = createGameShell({
  gameId: 'ornament_drop',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Decorate the swaying workshop evergreen without tipping it over!</p>
    <ul>
      <li><strong>Balance Matters:</strong> Placing ornaments on the heavy side increases lean; placing on the opposite side earns <strong>Counterbalance (+250)</strong> bonuses.</li>
      <li><strong>Milestones:</strong> Every 5 ornaments lights a new garland row, restores +15% Stability, and awards <strong>+500</strong>!</li>
      <li><strong>Watch Out:</strong> If the tree leans past 28° or Stability hits 0%, the round ends.</li>
    </ul>
  `,
  onStart: resetGame,
  onResize: (w, h) => computeTreeGeom(w, h),
  onUpdate: (dt) => updateGame(dt),
  onRender: (ctx, w, h, state) => renderGame(ctx, w, h, state),
});
