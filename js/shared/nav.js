import { STF_ARCADE_URL } from './config.js';
import { getElfName } from './storage.js';
import { AudioManager } from './audio.js';
import { formatElfTitle, onElfNameChange, openElfNameModal } from './elf-name.js';
import { openLeaderboardModal } from './leaderboard-ui.js';
import { escapeHtml } from './fx.js';

const BULB_CLASSES = ['c-red', 'c-gold', 'c-green', 'c-ice'];

function buildGarlandHtml(count = 22) {
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `<span class="garland-bulb ${BULB_CLASSES[i % BULB_CLASSES.length]}" style="animation-delay:${(i * 0.17).toFixed(2)}s"></span>`;
  }
  return html;
}

/**
 * Hydrates the shared top arcade header.
 * Strictly enforces:
 * - mode === 'hub': upper-left "STF Arcade" button linking to STF_ARCADE_URL
 * - mode === 'game': upper-left "← Back" button linking ONLY to index.html (never STF Arcade)
 */
export function initArcadeNav({
  headerEl,
  mode = 'hub',
  gameId = 'ornament_drop',
  statsHtml = '',
  onOpenHelp = null,
  onTogglePause = null,
  onOpenWorkshop = null,
  onElfChanged = null,
}) {
  if (!headerEl) return null;

  const leftNavHtml = mode === 'hub'
    ? `<a class="nav-stf" href="${STF_ARCADE_URL}" title="Return to STF Arcade">🎄 STF Arcade</a>`
    : `<a class="nav-back" href="index.html" title="Back to Santa’s Workshop">← Back</a>`;

  const centerHtml = mode === 'hub'
    ? `<div class="hud-stat">
         <span class="hud-stat-lbl">SEASONAL EVENT</span>
         <span class="hud-stat-val gold">SANTA’S WORKSHOP</span>
       </div>`
    : statsHtml;

  const rightHtml = mode === 'hub'
    ? `
      <button id="navElfBtn" class="chip-btn is-elf" type="button" title="Update Elf Name">🧝 <span id="navElfLabel">Elf</span> <span aria-hidden="true" style="opacity:0.85;">✏</span></button>
      <button id="navWorkshopBtn" class="chip-btn" type="button" title="Workshop Upgrades & Achievements">🎁 <span class="chip-label">Workshop</span></button>
      <button id="navBoardBtn" class="chip-btn" type="button" title="View Leaderboards">🏆 <span class="chip-label">Scores</span></button>
      <button id="navMusicBtn" class="chip-btn" type="button" title="Toggle Holiday Music">🎵 <span class="chip-label">Music</span></button>
      <button id="navSfxBtn" class="chip-btn" type="button" title="Toggle Sound Effects">🔊 <span class="chip-label">SFX</span></button>
    `
    : `
      <button id="navElfBtn" class="chip-btn is-elf" type="button" title="Update Elf Name">🧝 <span id="navElfLabel">Elf</span> <span aria-hidden="true" style="opacity:0.85;">✏</span></button>
      <button id="navBoardBtn" class="chip-btn" type="button" title="Leaderboard">🏆 <span class="chip-label">Scores</span></button>
      <button id="navHelpBtn" class="chip-btn" type="button" title="How to Play (?)">❔</button>
      <button id="navMusicBtn" class="chip-btn" type="button" title="Toggle Music">🎵</button>
      <button id="navSfxBtn" class="chip-btn" type="button" title="Toggle SFX (M)">🔊</button>
      <button id="navPauseBtn" class="chip-btn" type="button" title="Pause (P / Esc)">❚❚</button>
    `;

  headerEl.className = 'arcade-header';
  headerEl.innerHTML = `
    <div class="arcade-hud">
      <div class="hud-left">${leftNavHtml}</div>
      <div class="hud-center" id="hudCenter">${centerHtml}</div>
      <div class="hud-right">${rightHtml}</div>
    </div>
    <div class="lights-garland" aria-hidden="true">${buildGarlandHtml(24)}</div>
  `;

  const musicBtn = headerEl.querySelector('#navMusicBtn');
  const sfxBtn = headerEl.querySelector('#navSfxBtn');
  const boardBtn = headerEl.querySelector('#navBoardBtn');
  const elfBtn = headerEl.querySelector('#navElfBtn');
  const elfLabel = headerEl.querySelector('#navElfLabel');
  const workshopBtn = headerEl.querySelector('#navWorkshopBtn');
  const helpBtn = headerEl.querySelector('#navHelpBtn');
  const pauseBtn = headerEl.querySelector('#navPauseBtn');

  function syncAudioButtons({ musicEnabled, sfxEnabled }) {
    if (musicBtn) {
      musicBtn.classList.toggle('is-off', !musicEnabled);
      musicBtn.setAttribute('aria-pressed', String(musicEnabled));
      musicBtn.innerHTML = mode === 'hub'
        ? `${musicEnabled ? '🎵' : '🔇'} <span class="chip-label">Music: ${musicEnabled ? 'ON' : 'OFF'}</span>`
        : (musicEnabled ? '🎵' : '🎵✕');
    }
    if (sfxBtn) {
      sfxBtn.classList.toggle('is-off', !sfxEnabled);
      sfxBtn.setAttribute('aria-pressed', String(sfxEnabled));
      sfxBtn.innerHTML = mode === 'hub'
        ? `${sfxEnabled ? '🔊' : '🔈'} <span class="chip-label">SFX: ${sfxEnabled ? 'ON' : 'OFF'}</span>`
        : (sfxEnabled ? '🔊' : '🔇');
    }
  }

  function syncElfLabel() {
    if (!elfLabel) return;
    const name = getElfName();
    elfLabel.textContent = name ? formatElfTitle(name) : 'Choose Elf';
  }

  syncAudioButtons({ musicEnabled: AudioManager.musicEnabled, sfxEnabled: AudioManager.sfxEnabled });
  syncElfLabel();

  const unsubAudio = AudioManager.onChange(syncAudioButtons);
  const unsubElf = onElfNameChange((newName) => {
    syncElfLabel();
    if (typeof onElfChanged === 'function') onElfChanged(newName);
  });

  musicBtn?.addEventListener('click', () => AudioManager.toggleMusic());
  sfxBtn?.addEventListener('click', () => AudioManager.toggleSfx());
  boardBtn?.addEventListener('click', () => {
    AudioManager.play('click');
    openLeaderboardModal({ activeGame: gameId });
  });

  elfBtn?.addEventListener('click', () => {
    AudioManager.play('click');
    openElfNameModal({
      isFirstVisit: !getElfName(),
      onSaved: (newName) => {
        syncElfLabel();
        if (typeof onElfChanged === 'function') onElfChanged(newName);
      },
    });
  });

  workshopBtn?.addEventListener('click', () => {
    AudioManager.play('click');
    if (typeof onOpenWorkshop === 'function') onOpenWorkshop();
  });

  helpBtn?.addEventListener('click', () => {
    AudioManager.play('click');
    if (typeof onOpenHelp === 'function') onOpenHelp();
  });

  pauseBtn?.addEventListener('click', () => {
    AudioManager.play('click');
    if (typeof onTogglePause === 'function') onTogglePause();
  });

  return {
    syncElfLabel,
    destroy: () => {
      unsubAudio();
      unsubElf();
    },
    setStat(id, value) {
      const el = headerEl.querySelector(`#${id}`);
      if (el) el.textContent = value;
    },
  };
}
