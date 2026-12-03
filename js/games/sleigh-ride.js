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

initSnowfall(document.getElementById('snowBg'), { density: 42, speed: 0.7 });

const statsHtml = `
  <div class="hud-stat"><span class="hud-stat-lbl">SCORE</span><span class="hud-stat-val gold" id="hudScore">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">BEST</span><span class="hud-stat-val" id="hudBest">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">STREAK</span><span class="hud-stat-val mint" id="hudStreak">0</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">WAVE</span><span class="hud-stat-val ice" id="hudWave">1</span></div>
  <div class="hud-stat"><span class="hud-stat-lbl">SPIRIT</span><span class="hud-stat-val crimson" id="hudHearts">♥♥♥♥♥</span></div>
`;

const headerEl = document.getElementById('arcadeHeader');
const canvas = document.getElementById('gameCanvas');
const overlayEl = document.getElementById('gameOverlay');

let shell = null;
const nav = initArcadeNav({
  headerEl,
  mode: 'game',
  gameId: 'sleigh_ride',
  statsHtml,
  onOpenHelp: () => shell?.openHowToModal(),
  onTogglePause: () => shell?.togglePause(),
});

const particles = new ParticleSystem();
const popups = new FloatingTextSystem();

const keys = { up: false, down: false };
let touchUp = false;
let touchDown = false;
let mouseTargetY = null;

const game = {
  w: 800,
  h: 520,
  score: 0,
  best: loadProfile().games.sleigh_ride?.bestScore || 0,
  hearts: 5,
  maxHearts: 5,
  streak: 0,
  maxCombo: 0,
  deliveries: 0,
  perfects: 0,
  wave: 1,
  scrollSpeed: 195,
  sleighX: 150,
  sleighY: 130,
  sleighVy: 0,
  sleighTilt: 0,
  invulnTimer: 0,
  dropCooldown: 0,
  windX: 0,
  targetWindX: 0,
  windChangeTimer: 9,
  stormActive: false,
  stormTimer: 18,
  spawnTimer: 1.0,
  houseCounter: 0,
  elapsed: 0,
  houses: [],
  drops: [],
  stars: Array.from({ length: 45 }, () => ({ x: Math.random(), y: Math.random() * 0.6, r: randRange(0.9, 2.2), p: Math.random() * 6 })),
  stormFlakes: Array.from({ length: 65 }, () => ({ x: Math.random() * 1000, y: Math.random() * 600, s: randRange(1.5, 3.5) })),
};

function syncHud() {
  nav.setStat('hudScore', formatScore(game.score));
  nav.setStat('hudBest', formatScore(Math.max(game.best, game.score)));
  nav.setStat('hudStreak', String(game.streak));
  nav.setStat('hudWave', String(game.wave));
  const h = Math.max(0, game.hearts);
  nav.setStat('hudHearts', '♥'.repeat(h) + '♡'.repeat(game.maxHearts - h));
}

function resetGame({ width, height }) {
  game.w = width;
  game.h = height;
  game.score = 0;
  game.best = loadProfile().games.sleigh_ride?.bestScore || 0;
  game.hearts = 5;
  game.streak = 0;
  game.maxCombo = 0;
  game.deliveries = 0;
  game.perfects = 0;
  game.wave = 1;
  game.scrollSpeed = 195;
  game.sleighX = clamp(width * 0.2, 110, 210);
  game.sleighY = Math.max(85, height * 0.25);
  game.sleighVy = 0;
  game.sleighTilt = 0;
  game.invulnTimer = 0;
  game.dropCooldown = 0;
  game.windX = 0;
  game.targetWindX = 0;
  game.windChangeTimer = 8;
  game.stormActive = false;
  game.stormTimer = 18;
  game.spawnTimer = 0.7;
  game.houseCounter = 0;
  game.elapsed = 0;
  game.houses = [];
  game.drops = [];
  particles.items.length = 0;
  popups.items.length = 0;
  mouseTargetY = null;
  spawnHouse(width + 60);
  syncHud();
}

function spawnHouse(xPos) {
  game.houseCounter += 1;
  const groundY = game.h - 28;
  const width = randRange(112, 152);
  const maxHeight = Math.min(game.h * 0.44, 108 + game.wave * 15);
  const bodyH = randRange(74, Math.max(84, maxHeight));
  const roofH = randRange(34, 48);
  const alignment = Math.random() < 0.56 ? 'nice' : 'naughty';
  const golden = game.houseCounter % 7 === 0;
  const movingChimney = game.wave >= 5 && Math.random() < 0.4;
  const chimneyRelX = randRange(width * 0.22, width * 0.78);

  game.houses.push({
    x: xPos,
    w: width,
    bodyH,
    roofH,
    groundY,
    topY: groundY - bodyH,
    alignment,
    golden,
    chimneyRelX,
    chimneyBaseX: chimneyRelX,
    chimneyPhase: Math.random() * Math.PI * 2,
    movingChimney,
    chimneyW: 30,
    chimneyH: 26,
    delivered: false,
    outcome: null,
    outcomeTimer: 0,
    roofColor: alignment === 'nice' ? '#7f1d1d' : '#312e81',
    wallColor: alignment === 'nice' ? '#b45309' : '#334155',
  });
}

function dropItem(kind) {
  if (!shell || shell.getState() !== 'playing') return;
  if (game.dropCooldown > 0) return;

  game.dropCooldown = 0.24;
  game.drops.push({
    kind, // 'present' | 'coal'
    x: game.sleighX - 6,
    y: game.sleighY + 14,
    vx: 65,
    vy: 50,
    rot: 0,
    vrot: randRange(-3.5, 3.5),
    r: 12,
  });
  AudioManager.play(kind === 'present' ? 'presentDrop' : 'coalDrop');
}

function applyWrongPenalty(x, y, label) {
  game.hearts -= 1;
  game.streak = 0;
  game.score = Math.max(0, game.score - 50);
  AudioManager.play('wrongHit');
  popups.add(x, y, label, { color: '#fda4af', size: 16 });
  particles.burst(x, y, { count: 14, colors: ['#ef4444', '#94a3b8'], speedMax: 150 });
}

function updateGame(dt, w, h) {
  game.w = w;
  game.h = h;
  game.elapsed += dt;
  game.dropCooldown = Math.max(0, game.dropCooldown - dt);
  game.invulnTimer = Math.max(0, game.invulnTimer - dt);
  particles.update(dt);
  popups.update(dt);

  // Wave progression every 18 seconds
  const nextWave = 1 + Math.floor(game.elapsed / 18);
  if (nextWave > game.wave) {
    game.wave = nextWave;
    popups.add(w * 0.5, 84, `❄️ WAVE ${game.wave}! ❄️`, { color: '#7dd3fc', size: 22, life: 1.4 });
    AudioManager.play('milestone');
  }
  game.scrollSpeed = 195 + Math.min(200, (game.wave - 1) * 26);

  // Wind gusts from Wave 3+
  if (game.wave >= 3) {
    game.windChangeTimer -= dt;
    if (game.windChangeTimer <= 0) {
      const mag = randRange(50, 125 + Math.min(80, game.wave * 10));
      game.targetWindX = (Math.random() < 0.5 ? -1 : 1) * mag;
      game.windChangeTimer = randRange(6, 10);
    }
  } else {
    game.targetWindX = 0;
  }
  game.windX += (game.targetWindX - game.windX) * Math.min(1, dt * 1.8);

  // Snowstorms from Wave 4+
  if (game.wave >= 4) {
    game.stormTimer -= dt;
    if (game.stormTimer <= 0) {
      game.stormActive = !game.stormActive;
      game.stormTimer = game.stormActive ? 9 : 14;
      if (game.stormActive) {
        popups.add(w * 0.5, 114, '🌨️ BLIZZARD! +50% BONUS 🌨️', { color: '#bae6fd', size: 17 });
      }
    }
  }

  // Sleigh altitude control
  const dir = (keys.down || touchDown ? 1 : 0) - (keys.up || touchUp ? 1 : 0);
  if (dir !== 0) {
    mouseTargetY = null;
    game.sleighVy += dir * 980 * dt;
  } else if (mouseTargetY !== null) {
    const diff = mouseTargetY - game.sleighY;
    game.sleighVy = clamp(diff * 7, -300, 300);
  } else {
    game.sleighVy *= Math.pow(0.06, dt);
  }
  game.sleighVy = clamp(game.sleighVy, -320, 320);
  game.sleighY = clamp(game.sleighY + game.sleighVy * dt, 58, h - 125);
  game.sleighTilt = clamp(game.sleighVy / 450, -0.32, 0.32);

  // Sleigh stardust trail
  if (Math.random() < 0.45) {
    particles.items.push({
      x: game.sleighX - 28,
      y: game.sleighY + randRange(-4, 8),
      vx: -game.scrollSpeed * 0.6,
      vy: randRange(-12, 12),
      gravity: 0,
      life: 0.35,
      maxLife: 0.35,
      size: randRange(2, 4),
      color: '#fde68a',
      shape: 'circle',
      rot: 0,
      vrot: 0,
    });
  }

  // Spawn houses
  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    spawnHouse(w + 55);
    const gapTime = clamp(2.15 - (game.wave - 1) * 0.14, 0.92, 2.2);
    game.spawnTimer = randRange(gapTime * 0.85, gapTime * 1.15);
  }

  // Update houses & check sleigh roof collision
  for (let i = game.houses.length - 1; i >= 0; i--) {
    const house = game.houses[i];
    house.x -= game.scrollSpeed * dt;
    if (house.movingChimney) {
      house.chimneyPhase += dt * 2.4;
      house.chimneyRelX = clamp(
        house.chimneyBaseX + Math.sin(house.chimneyPhase) * (house.w * 0.25),
        22,
        house.w - 22
      );
    }

    // Sleigh colliding with chimney/roof
    if (
      game.invulnTimer <= 0 &&
      game.sleighX + 26 > house.x + 8 &&
      game.sleighX - 24 < house.x + house.w - 8 &&
      game.sleighY + 14 > house.topY - house.roofH * 0.65
    ) {
      game.hearts -= 1;
      game.streak = 0;
      game.invulnTimer = 1.4;
      game.sleighY = Math.max(58, house.topY - house.roofH - 26);
      AudioManager.play('roofBump');
      popups.add(game.sleighX, game.sleighY - 24, 'ROOF BUMP! -1 ♥', { color: '#fda4af', size: 16 });
      particles.burst(game.sleighX, game.sleighY + 12, { count: 14, colors: ['#ffffff', '#fca5a5'] });
    }

    // Missed house scrolling off left
    if (house.x + house.w < -10) {
      if (!house.delivered) {
        game.hearts -= 1;
        game.streak = 0;
        AudioManager.play('wrongHit');
        popups.add(85, h - 135, 'MISSED HOUSE! -1 ♥', { color: '#fda4af', size: 15 });
      }
      game.houses.splice(i, 1);
    }
  }

  // Update falling drops
  for (let i = game.drops.length - 1; i >= 0; i--) {
    const d = game.drops[i];
    d.vx += game.windX * 0.9 * dt;
    d.vy += 580 * dt;
    d.x += (d.vx - game.scrollSpeed * 0.35) * dt;
    d.y += d.vy * dt;
    d.rot += d.vrot * dt;

    let hit = false;
    for (const house of game.houses) {
      const chimCenterX = house.x + house.chimneyRelX;
      const chimTopY = house.topY - house.roofH * 0.6 - house.chimneyH;

      // Chimney direct hit check
      if (
        Math.abs(d.x - chimCenterX) <= house.chimneyW * 0.8 + d.r &&
        d.y + d.r >= chimTopY &&
        d.y - d.r <= chimTopY + house.chimneyH + 14
      ) {
        hit = true;
        if (!house.delivered) {
          house.delivered = true;
          const expected = house.alignment === 'nice' ? 'present' : 'coal';
          if (d.kind === expected) {
            game.streak += 1;
            game.maxCombo = Math.max(game.maxCombo, game.streak);
            game.deliveries += 1;
            game.perfects += 1;
            const mult = Math.min(5, 1 + Math.floor((game.streak - 1) / 3));
            let pts = 300 * mult;
            if (house.golden) pts *= 2;
            if (game.stormActive) pts = Math.round(pts * 1.5);
            game.score += pts;
            house.outcome = 'PERFECT!';
            AudioManager.play('perfectHit');
            popups.add(chimCenterX, chimTopY - 12, `PERFECT! +${pts}`, { color: '#f7c948', size: 18 });
            particles.burst(chimCenterX, chimTopY, { count: 22, colors: ['#f7c948', '#4ade80', '#ffffff'], speedMax: 190 });
            if (game.streak > 0 && game.streak % 10 === 0 && game.hearts < game.maxHearts) {
              game.hearts += 1;
              popups.add(game.sleighX, game.sleighY - 26, '10 STREAK! +1 ♥', { color: '#6ee7b7', size: 17 });
            }
          } else {
            house.outcome = 'WRONG!';
            applyWrongPenalty(chimCenterX, chimTopY - 12, d.kind === 'present' ? 'NAUGHTY HOUSE!' : 'NICE HOUSE!');
          }
        } else {
          applyWrongPenalty(chimCenterX, chimTopY - 12, 'EXTRA DROP! -1 ♥');
        }
        break;
      }

      // Roof hit check
      if (
        d.x >= house.x - 4 &&
        d.x <= house.x + house.w + 4 &&
        d.y + d.r >= house.topY - house.roofH * 0.5 &&
        d.y <= house.groundY
      ) {
        hit = true;
        if (!house.delivered) {
          house.delivered = true;
          const expected = house.alignment === 'nice' ? 'present' : 'coal';
          if (d.kind === expected) {
            game.streak += 1;
            game.maxCombo = Math.max(game.maxCombo, game.streak);
            game.deliveries += 1;
            const mult = Math.min(5, 1 + Math.floor((game.streak - 1) / 3));
            let pts = 150 * mult;
            if (house.golden) pts *= 2;
            if (game.stormActive) pts = Math.round(pts * 1.5);
            game.score += pts;
            house.outcome = 'GOOD!';
            AudioManager.play(d.kind === 'present' ? 'niceHit' : 'naughtyHit');
            popups.add(d.x, house.topY - 24, `DELIVERED +${pts}`, { color: '#86efac', size: 16 });
            particles.burst(d.x, house.topY - 14, { count: 14, colors: ['#4ade80', '#fde68a'] });
          } else {
            house.outcome = 'WRONG!';
            applyWrongPenalty(d.x, house.topY - 24, 'WRONG ITEM! -1 ♥');
          }
        } else {
          applyWrongPenalty(d.x, house.topY - 24, 'EXTRA DROP! -1 ♥');
        }
        break;
      }
    }

    if (hit) {
      game.drops.splice(i, 1);
      continue;
    }

    // Wasted gift hitting the snowy ground or flying offscreen
    if (d.y + d.r >= h - 30) {
      applyWrongPenalty(clamp(d.x, 45, w - 45), h - 44, 'WASTED! -1 ♥');
      game.drops.splice(i, 1);
      continue;
    }

    if (d.x < -40 || d.x > w + 40) {
      applyWrongPenalty(clamp(d.x, 45, w - 45), clamp(d.y, 60, h - 44), 'WASTED! -1 ♥');
      game.drops.splice(i, 1);
    }
  }

  // Storm snow animation
  for (const sf of game.stormFlakes) {
    sf.x += (-game.scrollSpeed * 0.7 + game.windX * 1.3) * dt;
    sf.y += (game.stormActive ? 220 : 75) * dt;
    if (sf.y > h) { sf.y = -6; sf.x = Math.random() * w; }
    if (sf.x < -10) sf.x = w + 6;
    if (sf.x > w + 10) sf.x = -6;
  }

  syncHud();

  if (game.hearts <= 0) {
    shell.finishRun({
      score: game.score,
      headline: 'Sleigh Grounded!',
      reason: `Santa reached Wave ${game.wave} with ${game.deliveries} deliveries!`,
      stats: [
        { label: 'Deliveries', value: String(game.deliveries) },
        { label: 'Perfect Chimneys', value: String(game.perfects) },
        { label: 'Best Streak', value: String(game.maxCombo) },
        { label: 'Wave Reached', value: String(game.wave) },
      ],
      meta: {
        deliveries: game.deliveries,
        perfects: game.perfects,
        max_combo: game.maxCombo,
        wave: game.wave,
      },
    });
  }
}

function renderGame(ctx, w, h, state) {
  // Night sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, game.stormActive ? '#0f1c2e' : '#061224');
  sky.addColorStop(0.7, '#112a42');
  sky.addColorStop(1, '#1e3a52');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Twinkling stars
  const t = performance.now() / 1000;
  for (const s of game.stars) {
    const a = 0.4 + 0.45 * Math.sin(t * 2 + s.p);
    ctx.fillStyle = `rgba(255,253,240,${a})`;
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Moon
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(w - 86, 66, 28, 0, Math.PI * 2);
  ctx.fill();

  // Distant snowy hills
  ctx.fillStyle = '#153147';
  ctx.beginPath();
  ctx.moveTo(0, h - 28);
  for (let x = 0; x <= w; x += 60) {
    ctx.lineTo(x, h - 85 - Math.sin((x + t * 28) * 0.012) * 24);
  }
  ctx.lineTo(w, h - 28);
  ctx.closePath();
  ctx.fill();

  // Snowy ground
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, h - 30, w, 30);

  // Houses
  for (const house of game.houses) {
    const isNice = house.alignment === 'nice';
    // Chimney
    const cx = house.x + house.chimneyRelX - house.chimneyW / 2;
    const cy = house.topY - house.roofH * 0.6 - house.chimneyH;
    ctx.fillStyle = house.golden ? '#eab308' : '#7c2d12';
    ctx.fillRect(cx, cy, house.chimneyW, house.chimneyH + 14);
    ctx.fillStyle = '#fdf8ef';
    ctx.fillRect(cx - 3, cy - 3, house.chimneyW + 6, 6);

    // Pitched Roof
    ctx.fillStyle = house.roofColor;
    ctx.beginPath();
    ctx.moveTo(house.x - 10, house.topY);
    ctx.lineTo(house.x + house.w / 2, house.topY - house.roofH);
    ctx.lineTo(house.x + house.w + 10, house.topY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.stroke();

    // House walls
    ctx.fillStyle = house.wallColor;
    ctx.fillRect(house.x, house.topY, house.w, house.bodyH);

    // Windows
    ctx.fillStyle = isNice ? '#fde047' : '#64748b';
    ctx.fillRect(house.x + 16, house.topY + 16, 24, 24);
    ctx.fillRect(house.x + house.w - 40, house.topY + 16, 24, 24);

    // Clear NICE / NAUGHTY Banner
    ctx.save();
    ctx.fillStyle = isNice ? '#15803d' : '#991b1b';
    ctx.strokeStyle = isNice ? '#86efac' : '#fca5a5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(house.x + 10, house.topY + house.bodyH - 30, house.w - 20, 22, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isNice ? '★ NICE' : '✖ NAUGHTY', house.x + house.w / 2, house.topY + house.bodyH - 19);
    ctx.restore();
  }

  // Subtle drop preview arc from sleigh
  if (state === 'playing') {
    ctx.save();
    ctx.fillStyle = 'rgba(253, 230, 138, 0.35)';
    let px = game.sleighX - 6;
    let py = game.sleighY + 14;
    let pvx = 65;
    let pvy = 50;
    const stepDt = 0.08;
    for (let s = 0; s < 10; s++) {
      pvx += game.windX * 0.9 * stepDt;
      pvy += 580 * stepDt;
      px += (pvx - game.scrollSpeed * 0.35) * stepDt;
      py += pvy * stepDt;
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Drops (Present / Coal)
  for (const d of game.drops) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    if (d.kind === 'present') {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-11, -11, 22, 22);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(-3, -11, 6, 22);
      ctx.fillRect(-11, -3, 22, 6);
    } else {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-11, 4);
      ctx.lineTo(-7, -10);
      ctx.lineTo(6, -11);
      ctx.lineTo(12, 2);
      ctx.lineTo(4, 11);
      ctx.lineTo(-9, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Santa's Sleigh & Reindeer
  const blink = game.invulnTimer > 0 && Math.floor(game.invulnTimer * 14) % 2 === 0;
  if (!blink) {
    ctx.save();
    ctx.translate(game.sleighX, game.sleighY);
    ctx.rotate(game.sleighTilt);

    // Reins
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(22, -2);
    ctx.lineTo(54, -4);
    ctx.stroke();

    // Reindeer + glowing red nose
    ctx.fillStyle = '#92400e';
    ctx.fillRect(48, -9, 18, 11);
    ctx.fillRect(62, -16, 8, 9);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(72, -12, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Sleigh runners & body
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-28, 12);
    ctx.lineTo(24, 12);
    ctx.quadraticCurveTo(32, 12, 30, 4);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(-26, -6, 48, 16, 6);
    ctx.fill();

    // Santa hat & beard
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(-4, -12, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-11, -15);
    ctx.lineTo(3, -15);
    ctx.lineTo(-7, -25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-8, -25, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Storm snow overlay
  ctx.fillStyle = game.stormActive ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.35)';
  for (const sf of game.stormFlakes) {
    ctx.beginPath();
    ctx.arc(sf.x, sf.y, sf.s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wind indicator pill (top right)
  if (state === 'playing') {
    const wVal = Math.round(game.windX);
    const windText = Math.abs(wVal) < 12 ? 'WIND: CALM' : `WIND ${wVal > 0 ? '→' : '←'} ${Math.abs(wVal)}`;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 21, 27, 0.78)';
    ctx.strokeStyle = game.stormActive ? '#7dd3fc' : 'rgba(247, 201, 72, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(w - 142, 12, 128, 30, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fdf8ef';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.stormActive ? `🌨️ ${windText}` : windText, w - 78, 27);
    ctx.restore();
  }

  particles.draw(ctx);
  popups.draw(ctx);
}

// Desktop + Touch Inputs
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
    keys.up = true;
    if (shell.getState() === 'playing') e.preventDefault();
  }
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
    keys.down = true;
    if (shell.getState() === 'playing') e.preventDefault();
  }
  if (e.key === ' ' || e.key === 'z' || e.key === 'Z' || e.key === 'j' || e.key === 'J' || e.key === 'ArrowLeft') {
    if (shell.getState() === 'playing') {
      e.preventDefault();
      dropItem('present');
    }
  }
  if (e.key === 'Shift' || e.key === 'x' || e.key === 'X' || e.key === 'k' || e.key === 'K' || e.key === 'ArrowRight') {
    if (shell.getState() === 'playing') {
      e.preventDefault();
      dropItem('coal');
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
});

canvas.addEventListener('pointermove', (e) => {
  if (shell.getState() !== 'playing') return;
  if (e.pointerType === 'mouse' || e.buttons > 0) {
    mouseTargetY = getCanvasPoint(canvas, e.clientX, e.clientY).y;
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (shell.getState() !== 'playing') return;
  if (e.pointerType === 'mouse') {
    if (e.button === 2) dropItem('coal');
    else dropItem('present');
  } else {
    mouseTargetY = getCanvasPoint(canvas, e.clientX, e.clientY).y;
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

bindHoldButton(document.getElementById('btnUp'), () => { touchUp = true; }, () => { touchUp = false; });
bindHoldButton(document.getElementById('btnDown'), () => { touchDown = true; }, () => { touchDown = false; });
bindHoldButton(document.getElementById('btnPresent'), () => dropItem('present'), () => {});
bindHoldButton(document.getElementById('btnCoal'), () => dropItem('coal'), () => {});

shell = createGameShell({
  gameId: 'sleigh_ride',
  canvas,
  overlayEl,
  howToHtml: `
    <p>Guide Santa’s sleigh across snowy rooftops and deliver the right package to every chimney!</p>
    <ul>
      <li><strong>Nice Houses (★ NICE):</strong> Drop <strong>Presents 🎁</strong>.</li>
      <li><strong>Naughty Houses (✖ NAUGHTY):</strong> Drop <strong>Coal 🪨</strong>.</li>
      <li><strong>Chimney Bullseyes:</strong> Direct chimney hits earn <strong>2× points (300 base)</strong> and build your multiplier!</li>
      <li><strong>No Waste:</strong> One gift per house! Extra drops on already-delivered homes or wasted drops hitting the ground cost <strong>-50 pts &amp; -1 ♥</strong>.</li>
      <li><strong>Watch the Wind &amp; Roofs:</strong> Wind bends drop trajectories from Wave 3+, and hitting 10 streaks restores +1 Spirit Heart!</li>
    </ul>
  `,
  onStart: resetGame,
  onUpdate: (dt, w, h) => updateGame(dt, w, h),
  onRender: (ctx, w, h, state) => renderGame(ctx, w, h, state),
});
