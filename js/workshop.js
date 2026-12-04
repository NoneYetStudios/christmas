import {
  ACHIEVEMENTS,
  ELF_RANKS,
  GAMES,
  GAME_IDS,
  STATION_THRESHOLDS,
  STATION_UPGRADES,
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
const elfRankBadgesEl = document.getElementById('elfRankBadges');
const sceneCanvas = document.getElementById('workshopScene');

const maxTier = WORKSHOP_TIERS[WORKSHOP_TIERS.length - 1].tier;
const sceneParticles = new ParticleSystem();
let summaryCache = null;
let activeStationId = null;

function buildStationArtworkSvg(id) {
  switch (id) {
    case 'ornament_drop':
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <defs><linearGradient id="artTreeBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f2f26"/><stop offset="1" stop-color="#0a1c22"/></linearGradient></defs>
        <rect width="320" height="76" fill="url(#artTreeBg)"/>
        <circle cx="52" cy="18" r="2" fill="#fde68a" opacity="0.7"/><circle cx="270" cy="22" r="2" fill="#7dd3fc" opacity="0.7"/>
        <polygon points="160,8 122,42 198,42" fill="#166534"/><polygon points="160,24 112,66 208,66" fill="#14532d"/>
        <polygon points="160,4 163,11 170,11 164,15 166,22 160,18 154,22 156,15 150,11 157,11" fill="#f7c948"/>
        <circle cx="144" cy="36" r="5" fill="#ef4444"/><circle cx="176" cy="40" r="5" fill="#f7c948"/><circle cx="136" cy="56" r="5.5" fill="#38bdf8"/><circle cx="182" cy="57" r="5.5" fill="#c084fc"/>
        <rect x="152" y="65" width="16" height="10" fill="#7c2d12"/>
      </svg>`;
    case 'sleigh_ride':
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <defs><linearGradient id="artSkyBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#091a2e"/><stop offset="1" stop-color="#13334c"/></linearGradient></defs>
        <rect width="320" height="76" fill="url(#artSkyBg)"/>
        <circle cx="272" cy="22" r="12" fill="#fef3c7" opacity="0.9"/>
        <circle cx="48" cy="16" r="1.5" fill="#fff"/><circle cx="135" cy="14" r="1.8" fill="#fde68a"/><circle cx="210" cy="26" r="1.4" fill="#fff"/>
        <path d="M90 36 L142 36 L152 24 L138 24 L132 30 L96 30 Z" fill="#b91c1c"/>
        <path d="M84 40 Q120 46 158 38" stroke="#f7c948" stroke-width="2.5" fill="none"/>
        <rect x="64" y="54" width="38" height="22" fill="#92400e"/><polygon points="60,54 83,42 106,54" fill="#7f1d1d"/>
        <rect x="210" y="52" width="44" height="24" fill="#334155"/><polygon points="206,52 232,40 258,52" fill="#312e81"/>
        <rect x="0" y="70" width="320" height="6" fill="#dbeafe"/>
      </svg>`;
    case 'christmas_tangle':
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <rect width="320" height="76" fill="#0d2229"/>
        <path d="M26 52 Q95 14 165 44 T294 26" stroke="#22c55e" stroke-width="3" fill="none"/>
        <path d="M26 26 Q98 62 175 24 T294 52" stroke="#f7c948" stroke-width="3" fill="none"/>
        <circle cx="52" cy="40" r="6" fill="#ef4444"/><circle cx="116" cy="30" r="6" fill="#f7c948"/>
        <circle cx="165" cy="44" r="6" fill="#38bdf8"/><circle cx="222" cy="36" r="6" fill="#4ade80"/><circle cx="274" cy="39" r="6" fill="#c084fc"/>
      </svg>`;
    case 'reindeer_roundup':
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <defs><linearGradient id="artStableBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f2338"/><stop offset="1" stop-color="#1b3a36"/></linearGradient></defs>
        <rect width="320" height="76" fill="url(#artStableBg)"/>
        <circle cx="48" cy="18" r="1.6" fill="#fde68a"/><circle cx="276" cy="16" r="1.8" fill="#ffffff"/>
        <rect x="0" y="54" width="320" height="22" fill="#dbeafe"/>
        <rect x="26" y="42" width="36" height="20" rx="3" fill="#d97706" stroke="#fde68a" stroke-width="1.5"/>
        <rect x="254" y="40" width="42" height="22" rx="3" fill="#b45309" stroke="#fde68a" stroke-width="1.5"/>
        <rect x="74" y="46" width="172" height="6" fill="#7c3f23"/><rect x="86" y="38" width="8" height="26" fill="#5c3626"/><rect x="226" y="38" width="8" height="26" fill="#5c3626"/>
        <ellipse cx="160" cy="48" rx="18" ry="12" fill="#854d27"/><circle cx="174" cy="34" r="10" fill="#9a5b2f"/>
        <path d="M170 25 L164 12 M167 18 L160 16 M178 25 L184 12 M181 18 L188 16" stroke="#fde68a" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="183" cy="34" r="3.6" fill="#ef4444"/>
      </svg>`;
    case 'cookie_rush':
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <rect width="320" height="76" fill="#2b1911"/>
        <rect x="24" y="54" width="272" height="12" rx="4" fill="#5c3626"/>
        <polygon points="84,12 62,48 106,48" fill="#16a34a" stroke="#d97706" stroke-width="3"/>
        <circle cx="84" cy="12" r="4" fill="#f7c948"/><circle cx="78" cy="34" r="2.5" fill="#ef4444"/><circle cx="91" cy="40" r="2.5" fill="#fde68a"/>
        <circle cx="160" cy="34" r="20" fill="#b45309" stroke="#f8fafc" stroke-width="3"/>
        <circle cx="154" cy="28" r="2.5" fill="#38bdf8"/><circle cx="166" cy="31" r="2.5" fill="#38bdf8"/><circle cx="160" cy="41" r="2.5" fill="#38bdf8"/>
        <circle cx="236" cy="24" r="9" fill="#d97706"/><rect x="224" y="33" width="24" height="19" rx="6" fill="#d97706"/>
        <circle cx="236" cy="41" r="2.5" fill="#ef4444"/><circle cx="236" cy="48" r="2.5" fill="#22c55e"/>
      </svg>`;
    case 'present_stack':
    default:
      return `<svg viewBox="0 0 320 76" aria-hidden="true">
        <rect width="320" height="76" fill="#171630"/>
        <rect x="64" y="42" width="32" height="26" rx="3" fill="#ef4444"/><rect x="76" y="42" width="8" height="26" fill="#f7c948"/>
        <rect x="98" y="42" width="32" height="26" rx="3" fill="#22c55e"/><rect x="110" y="42" width="8" height="26" fill="#fdf8ef"/>
        <rect x="98" y="14" width="32" height="26" rx="3" fill="#38bdf8"/><rect x="110" y="14" width="8" height="26" fill="#fde68a"/>
        <rect x="148" y="42" width="58" height="26" rx="3" fill="#a855f7"/><rect x="172" y="42" width="10" height="26" fill="#f7c948"/>
        <rect x="220" y="34" width="36" height="34" rx="4" fill="#f59e0b" stroke="#fef08a" stroke-width="2"/>
        <polygon points="238,14 241,21 248,21 242,25 244,32 238,28 232,32 234,25 228,21 235,21" fill="#fde047"/>
      </svg>`;
  }
}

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
    tierNextHintEl.textContent = 'Maximum Workshop Tier reached — Eternal North Pole Starlight!';
  }

  if (elfRankBadgesEl) {
    const nextRankNote = progress.nextElfRank
      ? `Next promotion: ${progress.nextElfRank.title} at ${formatScore(progress.nextElfRank.minCheer)} Cheer`
      : 'Top Elfdom Rank achieved!';
    elfRankBadgesEl.innerHTML = `
      <span class="elf-rank-pill" title="${escapeHtml(nextRankNote)}">${progress.elfRank.icon} Lv.${progress.elfLevel} · ${escapeHtml(progress.elfRank.title)}</span>
      <span class="elf-rank-pill is-spec" title="Earned from your strongest workshop station">${progress.specialization.icon} ${escapeHtml(progress.specialization.title)}</span>
    `;
  }

  workshopPillsEl.innerHTML = WORKSHOP_TIERS.slice(1).map((t) => {
    const unlocked = profile.workshopTier >= t.tier;
    return `<span class="ws-pill ${unlocked ? '' : 'locked'}">${unlocked ? '✓' : '🔒'} ${escapeHtml(t.unlockLabel)}</span>`;
  }).join('');

  const achCount = profile.achievements.length;
  progressSummaryCopyEl.textContent =
    `Tier ${progress.currentTier.tier}/${maxTier} (${progress.currentTier.title}) · ${achCount}/${ACHIEVEMENTS.length} Badges unlocked on this device.`;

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

      <div class="station-art">${buildStationArtworkSvg(id)}</div>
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
        <small>Elf Rank &amp; Level</small>
        <strong>${progress.elfRank.icon} Lv.${progress.elfLevel} · ${escapeHtml(progress.elfRank.title)}</strong>
      </div>
      <div class="ws-summary-tile">
        <small>Specialization</small>
        <strong>${progress.specialization.icon} ${escapeHtml(progress.specialization.title)}</strong>
      </div>
      <div class="ws-summary-tile">
        <small>Workshop Tier</small>
        <strong>Tier ${progress.currentTier.tier} / ${maxTier}</strong>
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

    <div class="lb-section-title">Elfdom Ranks &amp; Promotions</div>
    <div class="ws-station-upgrades-grid">
      ${ELF_RANKS.map((r) => {
        const unlocked = progress.cheerPoints >= r.minCheer;
        return `
          <div class="ws-tier-row ${unlocked ? 'unlocked' : 'locked'}">
            <div class="ws-badge-icon">${unlocked ? r.icon : '🔒'}</div>
            <div style="flex:1 1 auto;">
              <strong style="font-size:0.86rem;">Rank ${r.rank}: ${escapeHtml(r.title)}</strong>
              <div style="font-size:0.77rem;color:var(--muted);">${escapeHtml(r.perk)}</div>
            </div>
            <div style="font-family:var(--font-mono);font-size:0.76rem;color:var(--gold);">
              ${formatScore(r.minCheer)}
            </div>
          </div>
        `;
      }).join('')}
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

    <div class="lb-section-title">Station Visual Unlocks</div>
    <div class="ws-station-upgrades-grid">
      ${GAME_IDS.map((id) => {
        const g = GAMES[id];
        const sTier = profile.stationTiers[id] || 0;
        const upgrades = STATION_UPGRADES[id] || [];
        return `
          <div class="ws-station-upgrade-card">
            <div class="ws-station-upgrade-head">
              <span>${g.icon} ${escapeHtml(g.station)}</span>
              <span style="font-size:0.74rem;color:var(--gold);">${'★'.repeat(sTier + 1)}${'☆'.repeat(3 - sTier)}</span>
            </div>
            <div class="ws-station-upgrade-pills">
              ${upgrades.map((label, idx) => {
                const unlocked = sTier >= idx + 1;
                return `<span class="ws-pill ${unlocked ? '' : 'locked'}">${unlocked ? '✓' : '🔒'} ${escapeHtml(label)}</span>`;
              }).join('')}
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
      const cx = ((rect.left + rect.width * 0.5 - canvasRect.left) / canvasRect.width) * 1200;
      const cy = ((rect.top + rect.height * 0.5 - canvasRect.top) / canvasRect.height) * 620;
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
  const W = 1200;
  const H = 620;

  const windowSnow = Array.from({ length: 36 }, (_, idx) => ({
    win: idx % 2,
    rx: (Math.random() - 0.5) * 90,
    y: 95 + Math.random() * 170,
    r: 1.4 + Math.random() * 2.0,
    vy: 18 + Math.random() * 24,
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

  function drawWoodenSign(cx, cy, label, isActive, pulse, chainHeight = 12) {
    ctx.save();
    const w = Math.max(150, label.length * 8.4 + 30);
    const h = 27;
    const x = cx - w * 0.5;
    const y = cy - h * 0.5;

    if (chainHeight > 0) {
      ctx.strokeStyle = isActive ? '#fde047' : '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 18, y);
      ctx.lineTo(x + 18, y - chainHeight);
      ctx.moveTo(x + w - 18, y);
      ctx.lineTo(x + w - 18, y - chainHeight);
      ctx.stroke();
    }

    ctx.shadowColor = isActive ? 'rgba(247, 201, 72, 0.88)' : `rgba(247, 201, 72, ${0.22 + pulse * 0.16})`;
    ctx.shadowBlur = isActive ? 18 : 8;

    const wood = ctx.createLinearGradient(x, y, x, y + h);
    wood.addColorStop(0, isActive ? '#6c3e26' : '#532e1c');
    wood.addColorStop(1, isActive ? '#472716' : '#351b10');
    ctx.fillStyle = wood;
    ctx.strokeStyle = isActive ? '#fde047' : 'rgba(247, 201, 72, 0.62)';
    ctx.lineWidth = isActive ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    ctx.arc(x + 9, cy, 2.2, 0, Math.PI * 2);
    ctx.arc(x + w - 9, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isActive ? '#fef08a' : '#fdf8ef';
    ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  function drawStationGlow(cx, cy, rx, ry, isActive, pulse, colorRgb = '247, 201, 72') {
    ctx.save();
    const alpha = isActive ? 0.36 : 0.08 + pulse * 0.06;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(rx, ry));
    grad.addColorStop(0, `rgba(${colorRgb}, ${alpha})`);
    grad.addColorStop(1, `rgba(${colorRgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawArchedWindow(cx, t, dt, tier, winIdx) {
    const rw = 52;
    const topY = 136;
    const botY = 278;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - rw, botY);
    ctx.lineTo(cx - rw, topY);
    ctx.arc(cx, topY, rw, Math.PI, 0, false);
    ctx.lineTo(cx + rw, botY);
    ctx.closePath();
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, topY - rw, 0, botY);
    skyGrad.addColorStop(0, '#071a2b');
    skyGrad.addColorStop(1, '#123952');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(cx - rw, topY - rw, rw * 2, botY - (topY - rw));

    if (tier >= 5) {
      const aurGrad = ctx.createLinearGradient(cx - rw, topY - 25, cx + rw, topY + 45);
      aurGrad.addColorStop(0, 'rgba(52, 211, 153, 0.38)');
      aurGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.32)');
      aurGrad.addColorStop(1, 'rgba(167, 139, 250, 0.3)');
      ctx.fillStyle = aurGrad;
      ctx.beginPath();
      ctx.moveTo(cx - rw, topY + 12);
      for (let x = cx - rw; x <= cx + rw; x += 14) {
        ctx.lineTo(x, topY - 8 + Math.sin(t * 1.5 + x * 0.04) * 10);
      }
      ctx.lineTo(cx + rw, topY + 42);
      ctx.lineTo(cx - rw, topY + 42);
      ctx.closePath();
      ctx.fill();
    }

    if (winIdx === 1) {
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(cx + 18, topY - 4, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tier >= 6) {
      const span = 520;
      const sx = 340 + ((t * 52) % span);
      const sy = topY + 6 + Math.sin(t * 2.4) * 5;
      ctx.fillStyle = '#091119';
      ctx.fillRect(sx - 14, sy, 18, 7);
      ctx.beginPath();
      ctx.arc(sx + 12, sy + 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(sx + 16, sy + 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const f of windowSnow) {
      if (f.win !== winIdx) continue;
      f.y += f.vy * dt;
      if (f.y > botY) f.y = topY - rw + 6;
      ctx.beginPath();
      ctx.arc(cx + f.rx, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.ellipse(cx - 18, botY + 4, 48, 22, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, botY + 4, 48, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#5c3626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - rw, botY);
    ctx.lineTo(cx - rw, topY);
    ctx.arc(cx, topY, rw, Math.PI, 0, false);
    ctx.lineTo(cx + rw, botY);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, topY - rw);
    ctx.lineTo(cx, botY);
    ctx.moveTo(cx - rw, topY + 46);
    ctx.lineTo(cx + rw, topY + 46);
    ctx.stroke();
  }

  function drawGiftBox(x, y, w, h, boxCol, ribCol) {
    ctx.fillStyle = boxCol;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.fillStyle = ribCol;
    ctx.fillRect(x + w * 0.42, y, w * 0.16, h);
    ctx.fillRect(x, y + h * 0.4, w, h * 0.18);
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
    const sTiers = profile.stationTiers || {};
    sceneParticles.update(dt);

    // Warm timber cabin backdrop
    const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
    wallGrad.addColorStop(0, '#27150f');
    wallGrad.addColorStop(0.55, '#3b2218');
    wallGrad.addColorStop(1, '#24140e');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle timber plank lines
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (let y = 52; y < 525; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Vertical structural timber posts separating the 3 alcoves
    ctx.fillStyle = '#47281b';
    ctx.fillRect(390, 50, 16, 246);
    ctx.fillRect(794, 50, 16, 246);

    // Twin Arched North Pole Windows flanking the Bakery Loft
    drawArchedWindow(398, t, dt, tier, 0);
    drawArchedWindow(802, t, dt, tier, 1);

    // Upper Loft Mezzanine Floor & Wooden Balustrade (y = 292..314)
    const loftGrad = ctx.createLinearGradient(0, 290, 0, 314);
    loftGrad.addColorStop(0, '#6a3d27');
    loftGrad.addColorStop(1, '#3b2115');
    ctx.fillStyle = loftGrad;
    ctx.fillRect(0, 290, W, 24);
    ctx.fillStyle = 'rgba(247, 201, 72, 0.25)';
    ctx.fillRect(0, 290, W, 2);

    // Balcony posts & railing
    ctx.fillStyle = '#532e1c';
    ctx.fillRect(0, 272, W, 6);
    for (let rx = 28; rx < W; rx += 56) {
      ctx.fillRect(rx, 276, 8, 16);
    }

    // Tier 7+: Golden Loft Garland along mezzanine railing
    if (tier >= 7) {
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 294);
      for (let x = 0; x <= W; x += 120) {
        ctx.quadraticCurveTo(x + 60, 314, x + 120, 294);
      }
      ctx.stroke();
      for (let x = 60; x < W; x += 120) {
        ctx.fillStyle = '#f7c948';
        ctx.beginPath();
        ctx.arc(x, 304, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Main Wooden Floor (lower level)
    const floorGrad = ctx.createLinearGradient(0, 522, 0, H);
    floorGrad.addColorStop(0, '#593321');
    floorGrad.addColorStop(1, '#341c11');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 522, W, H - 522);

    // Warm Crimson-and-Gold Rug under centerpiece tree
    ctx.fillStyle = '#8b1e2b';
    ctx.beginPath();
    ctx.ellipse(600, 566, 210, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f7c948';
    ctx.lineWidth = 3;
    ctx.stroke();

    // =========================================================
    // UPPER LEVEL STATIONS (y ~ 70..290)
    // =========================================================

    // 1) UPPER-LEFT: Reindeer Stable -> The Great Reindeer Roundup (cx = 204)
    const stableActive = activeStationId === 'reindeer_roundup';
    const stablePulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 0.4);
    const stableTier = sTiers.reindeer_roundup || 0;
    drawStationGlow(204, 198, 155, 105, stableActive, stablePulse, '217, 119, 6');

    ctx.save();
    if (stableActive) {
      ctx.translate(204, 200);
      ctx.scale(1.035, 1.035);
      ctx.translate(-204, -200);
    }
    // Cozy timber stable stall backdrop & sloped roof trim
    ctx.fillStyle = '#47281b';
    ctx.beginPath();
    ctx.roundRect(74, 116, 260, 174, [14, 14, 4, 4]);
    ctx.fill();
    ctx.strokeStyle = stableActive ? '#fde047' : '#7c4d35';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Dark interior stall doorway
    ctx.fillStyle = '#1c0f0a';
    ctx.beginPath();
    ctx.roundRect(142, 134, 124, 112, [16, 16, 0, 0]);
    ctx.fill();

    // Warm hay floor inside stall
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(144, 232, 120, 14);

    // Peeking Reindeer inside the stable stall!
    const bob = Math.sin(t * 3.1) * 2;
    ctx.save();
    ctx.translate(204, 194 + bob);
    // Antlers
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, -18);
    ctx.lineTo(-22, -38);
    ctx.moveTo(-17, -28);
    ctx.lineTo(-27, -29);
    ctx.moveTo(11, -18);
    ctx.lineTo(22, -38);
    ctx.moveTo(17, -28);
    ctx.lineTo(27, -29);
    ctx.stroke();
    // Ears & Head
    ctx.fillStyle = '#9a5b2f';
    ctx.beginPath();
    ctx.ellipse(-16, -12, 7, 4, -0.4, 0, Math.PI * 2);
    ctx.ellipse(16, -12, 7, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#854d27';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    // Eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-6, -4, 2.3, 0, Math.PI * 2);
    ctx.arc(6, -4, 2.3, 0, Math.PI * 2);
    ctx.fill();
    // Glowing red nose
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Lower Dutch stable door & paddock fence rails
    ctx.fillStyle = '#6c3e26';
    ctx.fillRect(142, 212, 124, 76);
    ctx.strokeStyle = '#3f1e18';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(142, 212, 124, 76);

    // Paddock fence rails flanking stall
    ctx.fillStyle = '#7c4d35';
    ctx.fillRect(58, 224, 84, 9);
    ctx.fillRect(58, 250, 84, 9);
    ctx.fillRect(266, 224, 84, 9);
    ctx.fillRect(266, 250, 84, 9);
    [66, 102, 302, 338].forEach((px) => {
      ctx.fillStyle = '#5c3626';
      ctx.fillRect(px, 210, 10, 78);
    });

    // Reindeer Stable Unlocks (Tiers 1, 2, 3)
    if (stableTier >= 1) {
      // Fresh Hay Bales stacked beside paddock
      ctx.fillStyle = '#d97706';
      ctx.fillRect(70, 256, 48, 30);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(82, 234, 40, 24);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(70, 256, 48, 30);
    }
    if (stableTier >= 2) {
      // Glowing Paddock Lanterns & Wreath
      [96, 312].forEach((lx) => {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(lx, 174, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.beginPath();
        ctx.arc(lx, 174, 16, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.strokeStyle = '#1e7c4d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(204, 118, 13, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (stableTier >= 3) {
      // Golden Antler Trophy & Candy-Cane Gate Posts
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(204, 246, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(197, 238);
      ctx.lineTo(189, 224);
      ctx.moveTo(211, 238);
      ctx.lineTo(219, 224);
      ctx.stroke();
      // Candy-cane gate posts
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(136, 208, 9, 80);
      ctx.fillRect(263, 208, 9, 80);
    }
    ctx.restore();

    // 2) UPPER-CENTER: Bakery Station -> The Great Cookie Rush (cx = 600)
    const bakeActive = activeStationId === 'cookie_rush';
    const bakePulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 1.4);
    const bakeTier = sTiers.cookie_rush || 0;
    drawStationGlow(600, 198, 165, 105, bakeActive, bakePulse, '245, 158, 11');

    ctx.save();
    if (bakeActive) {
      ctx.translate(600, 200);
      ctx.scale(1.035, 1.035);
      ctx.translate(-600, -200);
    }
    // Warm brick bakery oven arch behind table
    ctx.fillStyle = '#6b2f24';
    ctx.beginPath();
    ctx.roundRect(530, 114, 140, 104, [60, 60, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#1c0c09';
    ctx.beginPath();
    ctx.roundRect(558, 144, 84, 70, [40, 40, 0, 0]);
    ctx.fill();
    // Oven glow
    const ovenGlow = 0.75 + 0.25 * Math.sin(t * 7);
    ctx.fillStyle = `rgba(251, 146, 60, ${ovenGlow})`;
    ctx.beginPath();
    ctx.ellipse(600, 198, 30, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden Baking Table
    ctx.fillStyle = '#532e1c';
    ctx.fillRect(466, 224, 268, 66);
    ctx.fillStyle = '#855238';
    ctx.fillRect(456, 214, 288, 14);

    // Frosting bowls & cookies on baking board
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(548, 204, 104, 10);
    // Tree cookie + Snowflake cookie
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.moveTo(576, 178);
    ctx.lineTo(560, 204);
    ctx.lineTo(592, 204);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(624, 193, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Bakery Station Unlocks (Tiers 1, 2, 3)
    if (bakeTier >= 1) {
      // Extra warm cookie tray on left
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(476, 205, 56, 9);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(492, 199, 6, 0, Math.PI * 2);
      ctx.arc(514, 199, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (bakeTier >= 2) {
      // Candy cane glass jar
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.5;
      ctx.fillRect(486, 168, 24, 34);
      ctx.strokeRect(486, 168, 24, 34);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(494, 198);
      ctx.lineTo(494, 160);
      ctx.moveTo(503, 198);
      ctx.lineTo(503, 162);
      ctx.stroke();
    }
    if (bakeTier >= 3) {
      // Frosted Gingerbread House on right
      ctx.fillStyle = '#9a4f1b';
      ctx.fillRect(674, 178, 46, 36);
      ctx.fillStyle = '#fdf8ef';
      ctx.beginPath();
      ctx.moveTo(668, 178);
      ctx.lineTo(697, 154);
      ctx.lineTo(726, 178);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(691, 194, 12, 20);
    }
    ctx.restore();

    // 3) UPPER-RIGHT: Stacking Station -> The Great Present Stack (cx = 996)
    const stackActive = activeStationId === 'present_stack';
    const stackPulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 2.5);
    const stackTier = sTiers.present_stack || 0;
    drawStationGlow(996, 198, 155, 105, stackActive, stackPulse, '168, 85, 247');

    ctx.save();
    if (stackActive) {
      ctx.translate(996, 200);
      ctx.scale(1.035, 1.035);
      ctx.translate(-996, -200);
    }
    // Loading frame / gantry behind pallets
    ctx.strokeStyle = '#7c4d35';
    ctx.lineWidth = 6;
    ctx.strokeRect(878, 114, 236, 174);
    ctx.fillStyle = '#4a2b1c';
    ctx.fillRect(866, 266, 260, 24);

    // Base colorful stacked presents
    drawGiftBox(912, 224, 52, 42, '#ef4444', '#f7c948');
    drawGiftBox(968, 220, 56, 46, '#22c55e', '#fdf8ef');
    drawGiftBox(942, 182, 48, 38, '#38bdf8', '#fde68a');

    // Stacking Station Unlocks (Tiers 1, 2, 3)
    if (stackTier >= 1) {
      // Delivery crates on right
      ctx.fillStyle = '#92400e';
      ctx.fillRect(1034, 222, 54, 44);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.strokeRect(1034, 222, 54, 44);
      ctx.beginPath();
      ctx.moveTo(1034, 222);
      ctx.lineTo(1088, 266);
      ctx.stroke();
    }
    if (stackTier >= 2) {
      // Higher present pile
      drawGiftBox(1036, 186, 48, 36, '#a855f7', '#f7c948');
      drawGiftBox(886, 186, 46, 38, '#ec4899', '#fdf8ef');
    }
    if (stackTier >= 3) {
      // Golden Santa Crate & star topper
      drawGiftBox(946, 142, 42, 40, '#f59e0b', '#fef08a');
      drawStar(967, 130, 5, 12, 5, '#fde047');
    }
    ctx.restore();

    // =========================================================
    // LOWER LEVEL STATIONS (y ~ 326..590)
    // =========================================================

    // 4) LOWER-LEFT: Brick Hearth Fireplace (Delivery Station -> The Great Sleigh Ride, cx = 204)
    const fpActive = activeStationId === 'sleigh_ride';
    const fpPulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    const sleighTier = sTiers.sleigh_ride || 0;
    drawStationGlow(204, 442, 155, 125, fpActive, fpPulse, '251, 146, 60');

    ctx.save();
    if (fpActive) {
      ctx.translate(204, 446);
      ctx.scale(1.035, 1.035);
      ctx.translate(-204, -446);
    }
    ctx.fillStyle = '#5b2822';
    ctx.fillRect(110, 355, 188, 178);
    ctx.fillStyle = '#3f1e18';
    ctx.fillRect(98, 343, 212, 20);
    ctx.fillStyle = '#150b09';
    ctx.beginPath();
    ctx.roundRect(144, 412, 120, 121, [50, 50, 0, 0]);
    ctx.fill();

    // Flickering flames
    const flicker = Math.sin(t * 11) * 4;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(204, 504, 38, 24 + flicker * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(204, 507, 22, 16 - flicker * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tier 3+ or station tier >= 1: Holly Wreath & Lanterns
    if (tier >= 3 || sleighTier >= 1) {
      ctx.strokeStyle = '#1e7c4d';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(204, 382, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(204, 362, 5, 0, Math.PI * 2);
      ctx.arc(188, 392, 3.5, 0, Math.PI * 2);
      ctx.arc(220, 392, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tier 4+ or station tier >= 2: Stockings & Mantle Snowglobe
    if (tier >= 4 || sleighTier >= 2) {
      const stockColors = ['#ef4444', '#22c55e', '#d92b3a'];
      stockColors.forEach((col, i) => {
        const sx = 136 + i * 56;
        ctx.fillStyle = col;
        ctx.fillRect(sx, 364, 16, 28);
        ctx.fillRect(sx, 384, 24, 10);
        ctx.fillStyle = '#fdf8ef';
        ctx.fillRect(sx - 2, 362, 20, 7);
      });
      ctx.fillStyle = '#92400e';
      ctx.fillRect(268, 331, 22, 12);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      ctx.beginPath();
      ctx.arc(279, 322, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5) LOWER-RIGHT: Electrical Workbench (Electrical Station -> The Great Christmas Tangle, cx = 996)
    const wbActive = activeStationId === 'christmas_tangle';
    const wbPulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 2.1);
    const tangleTier = sTiers.christmas_tangle || 0;
    drawStationGlow(996, 444, 155, 115, wbActive, wbPulse, '125, 211, 252');

    ctx.save();
    if (wbActive) {
      ctx.translate(996, 448);
      ctx.scale(1.035, 1.035);
      ctx.translate(-996, -448);
    }
    ctx.fillStyle = tangleTier >= 2 ? '#0f2933' : '#14332d';
    ctx.strokeStyle = wbActive ? '#fde047' : tangleTier >= 2 ? '#38bdf8' : '#5c3626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(896, 355, 200, 82, 8);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(914, 378);
    ctx.bezierCurveTo(956, 420, 1016, 360, 1078, 408);
    ctx.stroke();
    ctx.strokeStyle = '#f7c948';
    ctx.beginPath();
    ctx.moveTo(914, 412);
    ctx.bezierCurveTo(971, 364, 1026, 422, 1078, 376);
    ctx.stroke();

    // Electrical Station Tier 1+: Spare Bulb Jar on bench
    if (tangleTier >= 1) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.3)';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.5;
      ctx.fillRect(884, 406, 20, 30);
      ctx.strokeRect(884, 406, 20, 30);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(894, 422, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Electrical Station Tier 3+: Rainbow Test Grid glow
    if (tangleTier >= 3) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(914, 395);
      ctx.bezierCurveTo(960, 355, 1030, 435, 1078, 392);
      ctx.stroke();
    }

    ctx.fillStyle = '#4a2b1c';
    ctx.fillRect(886, 446, 220, 88);
    ctx.fillStyle = '#6c402a';
    ctx.fillRect(876, 436, 240, 16);
    for (let i = 0; i < 4; i++) {
      const bx = 931 + i * 44;
      const by = 420 + Math.sin(t * 3 + i) * 3;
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

    // 6) LOWER-CENTER: Central Workshop Christmas Tree (Decorating Station -> The Great Ornament Drop, cx = 600)
    const treeActive = activeStationId === 'ornament_drop';
    const treePulse = 0.5 + 0.5 * Math.sin(t * 2.2 + 1.05);
    drawStationGlow(600, 448, 165, 130, treeActive, treePulse, '74, 222, 128');

    const treeScale = (0.50 + Math.min(8, tier) * 0.042) * (1 + pointerBounce * 0.03) * (treeActive ? 1.04 : 1);
    const treeBaseX = 600;
    const treeBaseY = 556;
    ctx.save();
    ctx.translate(treeBaseX, treeBaseY);
    ctx.scale(treeScale, treeScale);

    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(-26, -24, 52, 26);
    ctx.fillStyle = '#f7c948';
    ctx.fillRect(-30, -28, 60, 7);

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

    drawStar(0, -308, 5, tier >= 2 ? 22 : 14, tier >= 2 ? 10 : 6, '#f7c948');
    ctx.restore();

    // Tier 3+: Presents under tree
    if (tier >= 3) {
      const gifts = [
        [478, 534, 42, 32, '#ef4444', '#f7c948'],
        [682, 530, 44, 34, '#22c55e', '#fdf8ef'],
        [524, 542, 32, 26, '#38bdf8', '#f7c948'],
      ];
      if (tier >= 5) gifts.push([646, 542, 34, 26, '#a855f7', '#fde68a']);
      for (const [gx, gy, gw, gh, gc, gr] of gifts) {
        drawGiftBox(gx, gy, gw, gh, gc, gr);
      }
    }

    // Tier 4+: Animated miniature wooden toy train circling the tree base
    if (tier >= 4) {
      const angle = t * 1.1;
      const tx = 600 + Math.cos(angle) * 150;
      const ty = 568 + Math.sin(angle) * 16;
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(tx - 14, ty - 13, 28, 13);
      ctx.fillStyle = '#f7c948';
      ctx.fillRect(tx - 9, ty - 19, 9, 7);
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(tx - 7, ty + 1, 3.8, 0, Math.PI * 2);
      ctx.arc(tx + 7, ty + 1, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tier 1+: Rafter Fairy Lights
    if (tier >= 1) {
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      for (let x = 0; x <= W; x += 150) {
        ctx.quadraticCurveTo(x + 75, 56, x + 150, 22);
      }
      ctx.stroke();

      const bulbColors = ['#ff4d5a', '#f7c948', '#4ade80', '#7dd3fc'];
      for (let i = 0; i < 25; i++) {
        const bx = 24 + i * 48;
        const local = (bx % 150) / 150;
        const by = 22 + Math.sin(local * Math.PI) * 19;
        const pulse = 0.65 + 0.35 * Math.sin(t * 4 + i);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = bulbColors[i % bulbColors.length];
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Tier 6+: Royal Master Elf Workshop Banner (top center)
    if (tier >= 6) {
      ctx.fillStyle = 'rgba(153, 27, 38, 0.94)';
      ctx.strokeStyle = '#f7c948';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - 165, 10, 330, 28, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 13px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bannerTxt = tier >= 10
        ? '🌟 ETERNAL NORTH POLE STARLIGHT 🌟'
        : tier >= 8
          ? '🎅 NORTH POLE EMPORIUM GALA 🎅'
          : '👑 MASTER ELF WONDERLAND 👑';
      ctx.fillText(bannerTxt, W * 0.5, 24);
    }

    // Tier 8+: Warm Gala Lanterns hanging from mezzanine posts
    if (tier >= 8) {
      [398, 802].forEach((lx, idx) => {
        const glow = 0.65 + 0.35 * Math.sin(t * 3.5 + idx);
        ctx.fillStyle = `rgba(250, 204, 21, ${0.22 * glow})`;
        ctx.beginPath();
        ctx.arc(lx, 324, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(lx - 5, 314, 10, 14);
      });
    }

    // Tier 9+: Crystal Icicle Trim along mezzanine edge
    if (tier >= 9) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
      for (let ix = 32; ix < W; ix += 46) {
        const ih = 10 + ((ix * 7) % 9);
        ctx.beginPath();
        ctx.moveTo(ix - 5, 314);
        ctx.lineTo(ix + 5, 314);
        ctx.lineTo(ix, 314 + ih);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Tier 10+: Golden Starlight Canopy sparkles
    if (tier >= 10) {
      drawStar(W * 0.5 - 185, 24, 5, 11, 5, '#fde047');
      drawStar(W * 0.5 + 185, 24, 5, 11, 5, '#fde047');
    }

    // Elf Rank 3+: Animated Helper Elf strolling happily along the mezzanine!
    const elfProg = getWorkshopProgress(profile);
    if (elfProg.elfRank.rank >= 3) {
      const ex = 435 + ((Math.sin(t * 0.55) * 0.5 + 0.5) * 330);
      const ey = 282 - Math.abs(Math.sin(t * 6)) * 3;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(-7, -14, 14, 14);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -19, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = elfProg.elfRank.rank >= 8 ? '#facc15' : '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(-7, -22);
      ctx.lineTo(7, -22);
      ctx.lineTo(0, -33);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Wooden Hanging Station Signs (all 6 stations clearly labeled)
    drawWoodenSign(204, 62, '🦌 Reindeer Stable', stableActive, stablePulse, 14);
    drawWoodenSign(600, tier >= 6 ? 62 : 56, '🍪 Bakery Station', bakeActive, bakePulse, 12);
    drawWoodenSign(996, 62, '🎁 Stacking Station', stackActive, stackPulse, 14);

    drawWoodenSign(204, 326, '🛷 Delivery Station', fpActive, fpPulse, 10);
    drawWoodenSign(600, 326, '🎄 Decorating Station', treeActive, treePulse, 10);
    drawWoodenSign(996, 326, '💡 Electrical Station', wbActive, wbPulse, 10);

    // Subtle ambient sparkles around all 6 stations
    if (!reducedMotion && Math.random() < 0.22) {
      const spots = [
        [204 + (Math.random() - 0.5) * 190, 125 + Math.random() * 130],
        [600 + (Math.random() - 0.5) * 190, 125 + Math.random() * 130],
        [996 + (Math.random() - 0.5) * 190, 125 + Math.random() * 130],
        [204 + (Math.random() - 0.5) * 170, 370 + Math.random() * 140],
        [600 + (Math.random() - 0.5) * 170, 370 + Math.random() * 150],
        [996 + (Math.random() - 0.5) * 170, 370 + Math.random() * 130],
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
