import {
  ACHIEVEMENTS,
  GAMES,
  GAME_IDS,
  STATION_THRESHOLDS,
  WORKSHOP_TIERS,
} from './shared/config.js';
import { getElfName, getWorkshopProgress, loadProfile } from './shared/storage.js';
import { createElfEditButton, ensureElfName, formatElfTitle } from './shared/elf-name.js';
import { AudioManager } from './shared/audio.js';
import { fetchLeaderboardSummary } from './shared/api.js';
import { initArcadeNav } from './shared/nav.js';
import { openLeaderboardModal, renderMiniLeaderboard } from './shared/leaderboard-ui.js';
import { openModal } from './shared/modal.js';
import {
  ParticleSystem,
  escapeHtml,
  formatRelativeTime,
  formatScore,
  initSnowfall,
} from './shared/fx.js';

initSnowfall(document.getElementById('snowBg'), { density: 70, speed: 0.9 });

const headerEl = document.getElementById('arcadeHeader');
const heroGreetingEl = document.getElementById('heroGreeting');
const heroSubtitleEl = document.getElementById('heroSubtitle');
const tierBadgeTextEl = document.getElementById('tierBadgeText');
const cheerPointsTextEl = document.getElementById('cheerPointsText');
const cheerMeterBarEl = document.getElementById('cheerMeterBar');
const cheerMeterFillEl = document.getElementById('cheerMeterFill');
const tierNextHintEl = document.getElementById('tierNextHint');
const workshopPillsEl = document.getElementById('workshopPills');
const stationsGridEl = document.getElementById('stationsGrid');
const globalActivityFeedEl = document.getElementById('globalActivityFeed');
const progressSummaryCopyEl = document.getElementById('progressSummaryCopy');
const sceneCanvas = document.getElementById('workshopScene');

const sceneParticles = new ParticleSystem();
let summaryCache = null;
let activeStationId = null;

function launchStationGame(gameId, sourceEl = null) {
  const game = GAMES[gameId];
  if (!game) return;
  AudioManager.play('click');
  if (sourceEl) {
    sourceEl.classList.add('is-tapped');
  }
  window.setTimeout(() => {
    window.location.href = game.href;
  }, 90);
}

function setActiveStation(gameId) {
  activeStationId = gameId || null;
  document.querySelectorAll('.station-card[data-game]').forEach((card) => {
    card.classList.toggle('is-station-active', card.dataset.game === activeStationId);
  });
}

const nav = initArcadeNav({
  headerEl,
  mode: 'hub',
  gameId: 'ornament_drop',
  onOpenWorkshop: openWorkshopProgressModal,
  onElfChanged: () => {
    refreshGreetingAndProgress();
    loadWorkshopSummary();
  },
});

function refreshGreetingAndProgress() {
  const profile = loadProfile();
  const elfName = profile.elfName;
  const progress = getWorkshopProgress(profile);

  if (elfName) {
    heroGreetingEl.innerHTML = '';
    heroGreetingEl.appendChild(document.createTextNode(`Welcome Back, ${formatElfTitle(elfName)}! `));
    heroGreetingEl.appendChild(createElfEditButton());
    heroSubtitleEl.textContent = `Ready for tonight’s shift? Choose a workshop station to earn Cheer and expand your festive hall.`;
  } else {
    heroGreetingEl.textContent = 'Welcome, Elf!';
    heroSubtitleEl.textContent = 'Choose Your Elf Name to personalize your workshop and post to the North Pole leaderboards.';
  }

  tierBadgeTextEl.textContent = `${progress.currentTier.icon} Tier ${progress.currentTier.tier} · ${progress.currentTier.title}`;
  cheerPointsTextEl.textContent = `${formatScore(progress.cheerPoints)} Cheer`;
  cheerMeterFillEl.style.width = `${progress.progressPct}%`;
  cheerMeterBarEl.setAttribute('aria-valuenow', String(progress.progressPct));

  if (progress.nextTier) {
    const needed = Math.max(0, progress.nextTier.minCheer - progress.cheerPoints);
    tierNextHintEl.textContent = `Next unlock: ${progress.nextTier.unlockLabel} (${formatScore(needed)} Cheer to go)`;
  } else {
    tierNextHintEl.textContent = 'Maximum Workshop Tier reached — Master Elf Wonderland!';
  }

  workshopPillsEl.innerHTML = WORKSHOP_TIERS.slice(1).map((t) => {
    const unlocked = profile.workshopTier >= t.tier;
    return `<span class="ws-pill ${unlocked ? '' : 'locked'}">${unlocked ? '✓' : '🔒'} ${escapeHtml(t.unlockLabel)}</span>`;
  }).join('');

  const achCount = profile.achievements.length;
  progressSummaryCopyEl.textContent =
    `Tier ${progress.currentTier.tier}/6 (${progress.currentTier.title}) · ${achCount}/${ACHIEVEMENTS.length} Badges unlocked on this device.`;

  renderStationCards(profile);
}

function renderStationCards(profile = loadProfile()) {
  stationsGridEl.innerHTML = '';

  for (const id of GAME_IDS) {
    const game = GAMES[id];
    const localStats = profile.games[id] || { bestScore: 0, plays: 0 };
    const sTier = profile.stationTiers[id] || 0;
    const tierInfo = STATION_THRESHOLDS[sTier] || STATION_THRESHOLDS[0];
    const stars = '★'.repeat(sTier + 1) + '☆'.repeat(3 - sTier);

    const card = document.createElement('article');
    card.className = 'station-card';
    card.dataset.game = id;
    card.innerHTML = `
      <div class="station-head">
        <div>
          <div class="station-kicker">${escapeHtml(game.station)}</div>
          <h2 class="station-title">${escapeHtml(game.title)}</h2>
        </div>
        <div class="station-emblem" aria-hidden="true">${game.icon}</div>
      </div>

      <div class="station-meta-row">
        <span class="station-tag">${escapeHtml(game.genre)}</span>
        <span class="station-tier-stars" title="Station upgrade level">${stars} ${escapeHtml(tierInfo.label)}</span>
      </div>

      <p class="station-desc">${escapeHtml(game.shortDesc)}</p>

      <div class="station-personal">
        <span>Your Best: <strong>${formatScore(localStats.bestScore)}</strong></span>
        <span style="color:var(--dim);">${localStats.plays} ${localStats.plays === 1 ? 'play' : 'plays'}</span>
      </div>

      <div class="mini-board" id="miniBoard-${id}">
        <div class="mini-board-title">Top Elves</div>
        <div style="font-size:0.8rem;color:var(--dim);">Loading North Pole scores...</div>
      </div>

      <div class="station-actions">
        <a class="btn-festive" href="${game.href}" data-launch="${id}">▶ Play Station</a>
        <button class="btn-pine btn-sm" type="button" data-board="${id}">🏆 Scores</button>
      </div>
    `;

    card.addEventListener('pointerenter', () => setActiveStation(id));
    card.addEventListener('pointerleave', () => {
      if (activeStationId === id) setActiveStation(null);
    });
    card.querySelector(`[data-launch="${id}"]`)?.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      launchStationGame(id);
    });
    card.querySelector(`[data-board="${id}"]`)?.addEventListener('click', () => {
      AudioManager.play('click');
      openLeaderboardModal({ activeGame: id });
    });

    stationsGridEl.appendChild(card);

    if (summaryCache?.games?.[id]) {
      renderMiniLeaderboard(
        card.querySelector(`#miniBoard-${id}`),
        summaryCache.games[id].top,
        profile.elfName
      );
    }
  }
}

async function loadWorkshopSummary() {
  const elfName = getElfName();
  try {
    const data = await fetchLeaderboardSummary(elfName);
    summaryCache = data;

    for (const id of GAME_IDS) {
      const miniEl = document.getElementById(`miniBoard-${id}`);
      if (miniEl && data.games?.[id]) {
        renderMiniLeaderboard(miniEl, data.games[id].top, elfName);
      }
    }

    const recent = data.global_recent || [];
    if (recent.length === 0) {
      globalActivityFeedEl.innerHTML = `<div style="color:var(--dim);font-size:0.86rem;">No runs posted yet tonight. Be the first elf to clock in!</div>`;
    } else {
      globalActivityFeedEl.innerHTML = recent.slice(0, 6).map((item) => {
        const g = GAMES[item.game];
        return `
          <div class="activity-item">
            <span>
              <strong>${escapeHtml(item.elf_name)}</strong>
              <span class="activity-game-pill">${g ? `${g.icon} ${escapeHtml(g.title.replace('The Great ', ''))}` : escapeHtml(item.game)}</span>
            </span>
            <span class="mini-board-score">${formatScore(item.score)} <small style="color:var(--dim);font-weight:500;">${formatRelativeTime(item.timestamp)}</small></span>
          </div>
        `;
      }).join('');
    }
  } catch {
    globalActivityFeedEl.innerHTML = `<div style="color:var(--dim);font-size:0.86rem;">North Pole scoreboard offline right now — local progress is still saved!</div>`;
    for (const id of GAME_IDS) {
      const miniEl = document.getElementById(`miniBoard-${id}`);
      if (miniEl) renderMiniLeaderboard(miniEl, [], elfName);
    }
  }
}

function openWorkshopProgressModal() {
  const profile = loadProfile();
  const progress = getWorkshopProgress(profile);

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="ws-progress-summary">
      <div class="ws-summary-tile">
        <small>Elf On Duty</small>
        <strong class="elf-name-with-edit" id="wsModalElfSlot">${escapeHtml(formatElfTitle(profile.elfName))}</strong>
      </div>
      <div class="ws-summary-tile">
        <small>Workshop Tier</small>
        <strong>Tier ${progress.currentTier.tier} / 6</strong>
      </div>
      <div class="ws-summary-tile">
        <small>Total Cheer</small>
        <strong>${formatScore(progress.cheerPoints)}</strong>
      </div>
      <div class="ws-summary-tile">
        <small>Badges</small>
        <strong>${profile.achievements.length} / ${ACHIEVEMENTS.length}</strong>
      </div>
    </div>

    <div class="lb-section-title">Workshop Visual Upgrades</div>
    <div class="ws-tiers-list">
      ${WORKSHOP_TIERS.map((t) => {
        const unlocked = profile.workshopTier >= t.tier;
        return `
          <div class="ws-tier-row ${unlocked ? 'unlocked' : 'locked'}">
            <div class="ws-badge-icon">${unlocked ? t.icon : '🔒'}</div>
            <div style="flex:1 1 auto;">
              <strong>Tier ${t.tier}: ${escapeHtml(t.title)} — ${escapeHtml(t.unlockLabel)}</strong>
              <div style="font-size:0.82rem;color:var(--muted);">${escapeHtml(t.description)}</div>
            </div>
            <div style="font-family:var(--font-mono);font-size:0.8rem;color:var(--gold);">
              ${formatScore(t.minCheer)} Cheer
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <div class="lb-section-title">Local Elf Achievements</div>
    <div class="ws-achievements-grid">
      ${ACHIEVEMENTS.map((a) => {
        const unlocked = profile.achievements.includes(a.id);
        return `
          <div class="ws-ach-card ${unlocked ? 'unlocked' : 'locked'}">
            <div class="ws-badge-icon">${unlocked ? a.icon : '⬜'}</div>
            <div>
              <strong style="font-size:0.88rem;">${escapeHtml(a.title)}</strong>
              <div style="font-size:0.78rem;color:var(--muted);">${escapeHtml(a.desc)}</div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  AudioManager.play('modal');
  const modalElfSlot = wrap.querySelector('#wsModalElfSlot');
  if (modalElfSlot) {
    modalElfSlot.appendChild(createElfEditButton((newName) => {
      modalElfSlot.firstChild.textContent = formatElfTitle(newName);
    }));
  }
  openModal({
    id: 'workshop-progress-modal',
    title: '🎁 Santa’s Workshop Upgrades & Badges',
    subtitle: 'Personal workshop progression saved locally on this device',
    content: wrap,
    size: 'lg',
  });
}

document.getElementById('openWorkshopModalBtn')?.addEventListener('click', () => {
  AudioManager.play('click');
  openWorkshopProgressModal();
});

document.getElementById('openOverallBoardBtn')?.addEventListener('click', () => {
  AudioManager.play('click');
  openLeaderboardModal({ activeGame: 'overall' });
});

/* ---------- Workshop Hotspot Wiring ---------- */
function bindWorkshopHotspots() {
  const hotspots = document.querySelectorAll('.ws-hotspot[data-station]');
  hotspots.forEach((btn) => {
    const stationId = btn.dataset.station;
    btn.addEventListener('pointerenter', () => setActiveStation(stationId));
    btn.addEventListener('pointerleave', () => {
      if (activeStationId === stationId) setActiveStation(null);
    });
    btn.addEventListener('focus', () => setActiveStation(stationId));
    btn.addEventListener('blur', () => {
      if (activeStationId === stationId) setActiveStation(null);
    });
    btn.addEventListener('click', () => {
      const rect = btn.getBoundingClientRect();
      const canvasRect = sceneCanvas.getBoundingClientRect();
      const cx = ((rect.left + rect.width * 0.5 - canvasRect.left) / canvasRect.width) * 1160;
      const cy = ((rect.top + rect.height * 0.5 - canvasRect.top) / canvasRect.height) * 450;
      sceneParticles.burst(cx, cy, {
        count: 24,
        colors: ['#f7c948', '#ff4d5a', '#4ade80', '#7dd3fc', '#ffffff'],
        speedMin: 45,
        speedMax: 185,
        gravity: 140,
      });
      launchStationGame(stationId, btn);
    });
  });
}

/* ---------- Interactive Animated Santa's Workshop Panorama Canvas ---------- */
function startWorkshopScene() {
  if (!sceneCanvas) return;
  bindWorkshopHotspots();
  const ctx = sceneCanvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = 1160;
  const H = 450;

  const windowSnow = Array.from({ length: 34 }, () => ({
    x: 420 + Math.random() * 320,
    y: 45 + Math.random() * 210,
    r: 1.5 + Math.random() * 2.2,
    vy: 18 + Math.random() * 25,
  }));

  let pointerBounce = 0;

  sceneCanvas.addEventListener('pointerdown', (e) => {
    const rect = sceneCanvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    AudioManager.play('ornamentPlace', { combo: 2 });
    pointerBounce = 1;
    sceneParticles.burst(x, y, {
      count: 20,
      colors: ['#f7c948', '#ff4d5a', '#4ade80', '#7dd3fc', '#ffffff'],
      speedMin: 40,
      speedMax: 165,
      gravity: 160,
    });
  });

  function drawStar(cx, cy, spikes, outerR, innerR, color) {
    ctx.save();
    ctx.beginPath();
    let rot = -Math.PI / 2;
    const step = Math.PI / spikes;
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawWoodenSign(cx, cy, label, isActive, pulse) {
    ctx.save();
    const w = Math.max(146, label.length * 8.6 + 32);
    const h = 28;
    const x = cx - w * 0.5;
    const y = cy - h * 0.5;

    // Brass hanging chains
    ctx.strokeStyle = isActive ? '#fde047' : '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 18, y);
    ctx.lineTo(x + 18, y - 12);
    ctx.moveTo(x + w - 18, y);
    ctx.lineTo(x + w - 18, y - 12);
    ctx.stroke();

    // Subtle warm glow behind plaque
    ctx.shadowColor = isActive ? 'rgba(247, 201, 72, 0.85)' : `rgba(247, 201, 72, ${0.22 + pulse * 0.16})`;
    ctx.shadowBlur = isActive ? 18 : 8;

    // Carved wooden board
    const wood = ctx.createLinearGradient(x, y, x, y + h);
    wood.addColorStop(0, isActive ? '#6c3e26' : '#532e1c');
    wood.addColorStop(1, isActive ? '#472716' : '#351b10');
    ctx.fillStyle = wood;
    ctx.strokeStyle = isActive ? '#fde047' : 'rgba(247, 201, 72, 0.6)';
    ctx.lineWidth = isActive ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    // Brass corner rivets
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    ctx.arc(x + 9, cy, 2.2, 0, Math.PI * 2);
    ctx.arc(x + w - 9, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Painted workshop lettering
    ctx.fillStyle = isActive ? '#fef08a' : '#fdf8ef';
    ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  function drawStationGlow(cx, cy, rx, ry, isActive, pulse, colorRgb = '247, 201, 72') {
    ctx.save();
    const alpha = isActive ? 0.36 : 0.08 + pulse * 0.07;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(${colorRgb}, ${alpha})`);
    grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = reducedMotion ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    pointerBounce = Math.max(0, pointerBounce - dt * 2.4);

    const profile = loadProfile();
    const tier = profile.workshopTier;
    sceneParticles.update(dt);

    // Timber cabin backdrop
    const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
    wallGrad.addColorStop(0, '#2a1811');
    wallGrad.addColorStop(0.75, '#3b2218');
    wallGrad.addColorStop(1, '#24140e');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle timber plank lines
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (let y = 55; y < 340; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Wooden floor
    const floorGrad = ctx.createLinearGradient(0, 335, 0, H);
    floorGrad.addColorStop(0, '#593321');
    floorGrad.addColorStop(1, '#341c11');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 335, W, H - 335);

    // Warm rug under centerpiece
    ctx.fillStyle = '#8b1e2b';
    ctx.beginPath();
    ctx.ellipse(W * 0.5, 392, 235, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Arched North Pole Window (center-back)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(430, 260);
    ctx.lineTo(430, 125);
    ctx.arc(580, 125, 150, Math.PI, 0, false);
    ctx.lineTo(730, 260);
    ctx.closePath();
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, 0, 0, 260);
    skyGrad.addColorStop(0, '#071a2b');
    skyGrad.addColorStop(1, '#123952');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(430, 0, 300, 270);

    // Tier 5+: Shimmering Aurora Borealis
    if (tier >= 5) {
      const aurGrad = ctx.createLinearGradient(430, 30, 730, 150);
      aurGrad.addColorStop(0, 'rgba(52, 211, 153, 0.35)');
      aurGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.32)');
      aurGrad.addColorStop(1, 'rgba(167, 139, 250, 0.28)');
      ctx.fillStyle = aurGrad;
      ctx.beginPath();
      ctx.moveTo(430, 95);
      for (let x = 430; x <= 730; x += 25) {
        ctx.lineTo(x, 70 + Math.sin(t * 1.4 + x * 0.03) * 16);
      }
      ctx.lineTo(730, 145);
      ctx.lineTo(430, 145);
      ctx.closePath();
      ctx.fill();
    }

    // Moon
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(655, 76, 22, 0, Math.PI * 2);
    ctx.fill();

    // Tier 6: Flying Santa Sleigh silhouette across moonlit window
    if (tier >= 6) {
      const sx = 430 + ((t * 48) % 340) - 20;
      const sy = 88 + Math.sin(t * 2.4) * 7;
      ctx.fillStyle = '#091119';
      ctx.fillRect(sx - 18, sy, 22, 9);
      ctx.beginPath();
      ctx.arc(sx + 16, sy + 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(sx + 21, sy + 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Window snowfall
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const f of windowSnow) {
      f.y += f.vy * dt;
      if (f.y > 265) f.y = 10;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Snowy hills outside window
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.ellipse(510, 265, 115, 36, 0, 0, Math.PI * 2);
    ctx.ellipse(650, 265, 115, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Window wooden mullions
    ctx.strokeStyle = '#5c3626';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(430, 260);
    ctx.lineTo(430, 125);
    ctx.arc(580, 125, 150, Math.PI, 0, false);
    ctx.lineTo(730, 260);
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(580, -25);
    ctx.lineTo(580, 260);
    ctx.moveTo(430, 150);
    ctx.lineTo(730, 150);
    ctx.stroke();

    // Left Brick Hearth Fireplace (Delivery Station -> The Great Sleigh Ride)
    const fpActive = activeStationId === 'sleigh_ride';
    const fpPulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    drawStationGlow(152, 240, 145, 130, fpActive, fpPulse, '251, 146, 60');

    ctx.save();
    if (fpActive) {
      ctx.translate(152, 245);
      ctx.scale(1.035, 1.035);
      ctx.translate(-152, -245);
    }
    ctx.fillStyle = '#5b2822';
    ctx.fillRect(58, 150, 188, 195);
    ctx.fillStyle = '#3f1e18';
    ctx.fillRect(46, 138, 212, 20);
    ctx.fillStyle = '#150b09';
    ctx.beginPath();
    ctx.roundRect(92, 215, 120, 130, [50, 50, 0, 0]);
    ctx.fill();

    // Flickering fireplace flames
    const flicker = Math.sin(t * 11) * 4;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(152, 315, 38, 24 + flicker * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(152, 318, 22, 16 - flicker * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tier 3+: Holly Wreath above hearth
    if (tier >= 3) {
      ctx.strokeStyle = '#1e7c4d';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(152, 102, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(152, 74, 6, 0, Math.PI * 2);
      ctx.arc(130, 114, 4, 0, Math.PI * 2);
      ctx.arc(174, 114, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tier 4+: Stockings & Mantle Snowglobe
    if (tier >= 4) {
      const stockColors = ['#ef4444', '#22c55e', '#d92b3a'];
      stockColors.forEach((col, i) => {
        const sx = 86 + i * 56;
        ctx.fillStyle = col;
        ctx.fillRect(sx, 160, 18, 32);
        ctx.fillRect(sx, 182, 26, 12);
        ctx.fillStyle = '#fdf8ef';
        ctx.fillRect(sx - 2, 158, 22, 8);
      });
      // Snowglobe on mantle
      ctx.fillStyle = '#92400e';
      ctx.fillRect(218, 126, 22, 12);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.beginPath();
      ctx.arc(229, 116, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Right Electrical Workbench / Light Station (Electrical Station -> The Great Christmas Tangle)
    const wbActive = activeStationId === 'christmas_tangle';
    const wbPulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 2.1);
    drawStationGlow(1000, 250, 155, 115, wbActive, wbPulse, '125, 211, 252');

    ctx.save();
    if (wbActive) {
      ctx.translate(1000, 255);
      ctx.scale(1.035, 1.035);
      ctx.translate(-1000, -255);
    }
    // Electrical pegboard panel behind bench with tangled/lit holiday light strands
    ctx.fillStyle = '#14332d';
    ctx.strokeStyle = wbActive ? '#fde047' : '#5c3626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(900, 155, 200, 82, 8);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(918, 178);
    ctx.bezierCurveTo(960, 220, 1020, 160, 1082, 208);
    ctx.stroke();
    ctx.strokeStyle = '#f7c948';
    ctx.beginPath();
    ctx.moveTo(918, 212);
    ctx.bezierCurveTo(975, 164, 1030, 222, 1082, 176);
    ctx.stroke();

    // Bench body
    ctx.fillStyle = '#4a2b1c';
    ctx.fillRect(890, 250, 220, 95);
    ctx.fillStyle = '#6c402a';
    ctx.fillRect(880, 240, 240, 16);
    // Glowing electrical bulbs on bench & pegboard
    for (let i = 0; i < 4; i++) {
      const bx = 935 + i * 44;
      const by = 224 + Math.sin(t * 3 + i) * 3;
      const bulbCol = ['#ef4444', '#f7c948', '#4ade80', '#7dd3fc'][i];
      ctx.fillStyle = bulbCol;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(bx - 2, by - 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Central Workshop Christmas Tree (Decorating Station -> The Great Ornament Drop)
    const treeActive = activeStationId === 'ornament_drop';
    const treePulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 1.05);
    drawStationGlow(W * 0.5, 250, 165, 155, treeActive, treePulse, '74, 222, 128');

    const treeScale = (0.58 + Math.min(6, tier) * 0.085) * (1 + pointerBounce * 0.03) * (treeActive ? 1.04 : 1);
    const treeBaseX = W * 0.5;
    const treeBaseY = 368;
    ctx.save();
    ctx.translate(treeBaseX, treeBaseY);
    ctx.scale(treeScale, treeScale);

    // Tree pot / stand
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(-26, -24, 52, 26);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(-30, -28, 60, 7);

    // 4 evergreen tiers
    const tiers = [
      [-115, -24, 115, -24, 0, -130, '#14532d'],
      [-92, -92, 92, -92, 0, -195, '#166534'],
      [-70, -155, 70, -155, 0, -252, '#15803d'],
      [-45, -212, 45, -212, 0, -295, '#16a34a'],
    ];
    for (const [x1, y1, x2, y2, x3, y3, col] of tiers) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    }

    // Ornaments on tree (more appear with higher tier)
    const orbCoords = [
      [-55, -52, '#ef4444'], [48, -48, '#f7c948'], [0, -76, '#7dd3fc'],
      [-42, -118, '#f7c948'], [38, -114, '#ef4444'], [-10, -142, '#c084fc'],
      [-26, -176, '#ef4444'], [26, -174, '#f7c948'], [0, -225, '#7dd3fc'],
    ];
    const showOrbs = Math.min(orbCoords.length, 3 + tier);
    for (let i = 0; i < showOrbs; i++) {
      const [ox, oy, ocol] = orbCoords[i];
      ctx.fillStyle = ocol;
      ctx.beginPath();
      ctx.arc(ox, oy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(ox - 2.5, oy - 2.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Star topper (Tier 2+ glowing)
    drawStar(0, -308, 5, tier >= 2 ? 22 : 14, tier >= 2 ? 10 : 6, '#f7c948');
    ctx.restore();

    // Tier 3+: Presents under tree
    if (tier >= 3) {
      const gifts = [
        [455, 344, 44, 34, '#ef4444', '#f7c948'],
        [668, 340, 48, 38, '#22c55e', '#fdf8ef'],
        [505, 355, 34, 28, '#38bdf8', '#f7c948'],
      ];
      if (tier >= 5) gifts.push([630, 354, 36, 28, '#a855f7', '#fde68a']);
      for (const [gx, gy, gw, gh, gc, gr] of gifts) {
        ctx.fillStyle = gc;
        ctx.fillRect(gx, gy, gw, gh);
        ctx.fillStyle = gr;
        ctx.fillRect(gx + gw * 0.42, gy, gw * 0.16, gh);
        ctx.fillRect(gx, gy + gh * 0.4, gw, gh * 0.18);
      }
    }

    // Tier 4+: Animated miniature wooden toy train circling the tree base
    if (tier >= 4) {
      const angle = t * 1.1;
      const tx = W * 0.5 + Math.cos(angle) * 165;
      const ty = 392 + Math.sin(angle) * 20;
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(tx - 15, ty - 14, 30, 14);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(tx - 10, ty - 20, 10, 8);
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(tx - 8, ty + 1, 4, 0, Math.PI * 2);
      ctx.arc(tx + 8, ty + 1, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tier 1+: Rafter Fairy Lights
    if (tier >= 1) {
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      for (let x = 0; x <= W; x += 145) {
        ctx.quadraticCurveTo(x + 72.5, 62, x + 145, 26);
      }
      ctx.stroke();

      const bulbColors = ['#ff4d5a', '#f7c948', '#4ade80', '#7dd3fc'];
      for (let i = 0; i < 24; i++) {
        const bx = 26 + i * 48;
        const local = (bx % 145) / 145;
        const by = 26 + Math.sin(local * Math.PI) * 20;
        const pulse = 0.65 + 0.35 * Math.sin(t * 4 + i);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = bulbColors[i % bulbColors.length];
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Tier 6: Royal Master Elf Workshop Banner
    if (tier >= 6) {
      ctx.fillStyle = 'rgba(153, 27, 38, 0.92)';
      ctx.strokeStyle = '#f7c948';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 165, 16, 330, 32, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑 MASTER ELF WONDERLAND 👑', W * 0.5, 32);
    }

    // Wooden Hanging Station Signs (Option A — warm workshop plaques)
    drawWoodenSign(152, 48, 'Delivery Station', fpActive, fpPulse);
    drawWoodenSign(W * 0.5, tier >= 6 ? 68 : 48, 'Decorating Station', treeActive, treePulse);
    drawWoodenSign(1000, 124, 'Electrical Station', wbActive, wbPulse);

    // Subtle ambient sparkles around stations so interactivity is discoverable on mobile
    if (!reducedMotion && Math.random() < 0.14) {
      const spots = [
        [152 + (Math.random() - 0.5) * 140, 180 + Math.random() * 140],
        [W * 0.5 + (Math.random() - 0.5) * 150, 140 + Math.random() * 180],
        [1000 + (Math.random() - 0.5) * 160, 175 + Math.random() * 110],
      ];
      const [sx, sy] = spots[Math.floor(Math.random() * spots.length)];
      sceneParticles.burst(sx, sy, {
        count: 1,
        colors: ['#fde68a', '#ffffff'],
        speedMin: 8,
        speedMax: 24,
        gravity: -28,
        lifeMin: 0.7,
        lifeMax: 1.2,
        sizeMin: 2,
        sizeMax: 3.5,
      });
    }

    sceneParticles.draw(ctx);
  }

  requestAnimationFrame(frame);
}

refreshGreetingAndProgress();
startWorkshopScene();
ensureElfName(() => {
  nav.syncElfLabel();
  refreshGreetingAndProgress();
  loadWorkshopSummary();
});
loadWorkshopSummary();
