import { GAMES } from './config.js';
import { getElfName, loadProfile, recordGameResult } from './storage.js';
import { createElfEditButton, ensureElfName, formatElfTitle, onElfNameChange } from './elf-name.js';
import { AudioManager } from './audio.js';
import { submitGameScore } from './api.js';
import { openLeaderboardModal } from './leaderboard-ui.js';
import { openModal, isAnyModalOpen } from './modal.js';
import { escapeHtml, formatScore, generateRunId, showToast } from './fx.js';

/**
 * Shared arcade game lifecycle shell:
 * - DPR-aware canvas resize handling
 * - Clamped dt requestAnimationFrame loop
 * - Start / How-To / Pause / Game-Over screens
 * - Local workshop progression + SQLite score submission
 */
export function createGameShell({
  gameId,
  canvas,
  overlayEl,
  howToHtml = '',
  onStart,
  onUpdate,
  onRender,
  onResize = null,
}) {
  const gameInfo = GAMES[gameId];
  const ctx = canvas.getContext('2d');
  let state = 'start'; // 'start' | 'playing' | 'paused' | 'gameover'
  let width = 800;
  let height = 520;
  let rafId = 0;
  let lastTime = performance.now();
  let runStartMs = 0;
  let runPausedSec = 0;
  let pauseStartMs = 0;
  let currentRunId = '';

  function resizeCanvas() {
    const stage = canvas.parentElement;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    width = Math.max(280, Math.floor(rect.width));
    height = Math.max(220, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (typeof onResize === 'function') {
      onResize(width, height);
    }
  }

  const ro = new ResizeObserver(() => resizeCanvas());
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function renderStartScreen() {
    state = 'start';
    const profile = loadProfile();
    const best = profile.games[gameId]?.bestScore || 0;
    const elfName = getElfName();

    overlayEl.classList.remove('hidden');
    overlayEl.innerHTML = `
      <div class="overlay-card">
        <div class="overlay-kicker">${escapeHtml(gameInfo.station)} · ${escapeHtml(gameInfo.genre)}</div>
        <h1 class="overlay-title">${gameInfo.icon} ${escapeHtml(gameInfo.title)}</h1>
        <p class="overlay-desc">${escapeHtml(gameInfo.shortDesc)}</p>

        <div class="overlay-stats-grid">
          <div class="overlay-stat-box">
            <small>Elf On Duty</small>
            <strong class="elf-name-with-edit" id="shellStartElfSlot">${escapeHtml(elfName ? formatElfTitle(elfName) : 'Guest Elf')}</strong>
          </div>
          <div class="overlay-stat-box">
            <small>Personal Best</small>
            <strong>${formatScore(best)}</strong>
          </div>
        </div>

        <div class="overlay-controls">
          <div><strong>Desktop:</strong> ${escapeHtml(gameInfo.desktopControls)}</div>
          <div style="margin-top:4px;"><strong>Mobile:</strong> ${escapeHtml(gameInfo.mobileControls)}</div>
        </div>

        <div class="overlay-actions">
          <button id="shellStartBtn" class="btn-festive" type="button">▶ Start Playing</button>
          <button id="shellBoardBtn" class="btn-pine" type="button">🏆 Leaderboard</button>
          <button id="shellHelpBtn" class="btn-ghost" type="button">❔ Rules</button>
        </div>
      </div>
    `;

    const startElfSlot = overlayEl.querySelector('#shellStartElfSlot');
    if (startElfSlot) {
      startElfSlot.appendChild(createElfEditButton());
    }

    overlayEl.querySelector('#shellStartBtn')?.addEventListener('click', () => startNewRun());
    overlayEl.querySelector('#shellBoardBtn')?.addEventListener('click', () => {
      AudioManager.play('click');
      openLeaderboardModal({ activeGame: gameId });
    });
    overlayEl.querySelector('#shellHelpBtn')?.addEventListener('click', () => {
      AudioManager.play('click');
      openHowToModal();
    });
  }

  function renderPauseScreen() {
    overlayEl.classList.remove('hidden');
    overlayEl.innerHTML = `
      <div class="overlay-card">
        <div class="overlay-kicker">Cocoa Break</div>
        <h2 class="overlay-title">Game Paused</h2>
        <p class="overlay-desc">Take a sip of hot cocoa! Ready to resume at ${escapeHtml(gameInfo.station)}?</p>
        <div class="overlay-actions">
          <button id="shellResumeBtn" class="btn-festive" type="button">▶ Resume</button>
          <button id="shellRestartBtn" class="btn-pine" type="button">↺ Restart</button>
          <a class="btn-ghost" href="index.html">← Workshop</a>
        </div>
      </div>
    `;
    overlayEl.querySelector('#shellResumeBtn')?.addEventListener('click', () => setPaused(false));
    overlayEl.querySelector('#shellRestartBtn')?.addEventListener('click', () => startNewRun());
  }

  function openHowToModal() {
    if (state === 'playing') {
      setPaused(true);
    }
    const content = document.createElement('div');
    content.innerHTML = howToHtml || `
      <p>${escapeHtml(gameInfo.shortDesc)}</p>
      <p><strong>Desktop:</strong> ${escapeHtml(gameInfo.desktopControls)}</p>
      <p><strong>Mobile:</strong> ${escapeHtml(gameInfo.mobileControls)}</p>
    `;
    openModal({
      id: 'how-to-modal',
      title: `${gameInfo.icon} How to Play — ${gameInfo.title}`,
      subtitle: gameInfo.station,
      content,
      size: 'md',
    });
  }

  function startNewRun() {
    ensureElfName(() => {
      AudioManager.play('click');
      state = 'playing';
      runStartMs = performance.now();
      runPausedSec = 0;
      pauseStartMs = 0;
      currentRunId = generateRunId();
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
      if (typeof onStart === 'function') {
        onStart({ width, height });
      }
    });
  }

  function setPaused(paused) {
    if (state !== 'playing' && state !== 'paused') return;
    if (paused && state === 'playing') {
      state = 'paused';
      pauseStartMs = performance.now();
      renderPauseScreen();
    } else if (!paused && state === 'paused') {
      if (pauseStartMs > 0) {
        runPausedSec += (performance.now() - pauseStartMs) / 1000;
        pauseStartMs = 0;
      }
      state = 'playing';
      overlayEl.classList.add('hidden');
      overlayEl.innerHTML = '';
    }
  }

  function togglePause() {
    if (state === 'playing') setPaused(true);
    else if (state === 'paused') setPaused(false);
  }

  async function finishRun({
    score = 0,
    headline = 'Shift Complete!',
    reason = '',
    stats = [],
    meta = {},
    celebrate = false,
  }) {
    if (state === 'gameover') return;
    state = 'gameover';
    const cleanScore = Math.max(0, Math.floor(score));
    const rawElapsed = (performance.now() - runStartMs) / 1000 - runPausedSec;
    const durationSec = Math.max(1, Math.round(rawElapsed));

    const progression = recordGameResult(gameId, cleanScore, meta);
    if (progression.isNewBest && cleanScore > 0) {
      AudioManager.play('highScore');
    } else if (celebrate) {
      AudioManager.play('puzzleSolved');
    } else {
      AudioManager.play('gameOver');
    }

    for (const ach of progression.newAchievements) {
      showToast(`Achievement Unlocked: ${ach.title}`, ach.desc, ach.icon);
    }
    if (progression.tierUp) {
      showToast(
        `Workshop Upgraded to Tier ${progression.newTier.tier}!`,
        `${progression.newTier.title}: ${progression.newTier.unlockLabel}`,
        progression.newTier.icon,
        5200
      );
    }

    const statsHtml = stats.map((st) => `
      <div class="overlay-stat-box">
        <small>${escapeHtml(st.label)}</small>
        <strong>${escapeHtml(st.value)}</strong>
      </div>
    `).join('');

    const unlockNotes = [];
    if (progression.isNewBest && cleanScore > 0) {
      unlockNotes.push('🎉 New Personal Best!');
    }
    if (progression.tierUp) {
      unlockNotes.push(`${progression.newTier.icon} Workshop upgraded to ${progression.newTier.title}!`);
    }
    if (progression.newAchievements.length > 0) {
      unlockNotes.push(`🏅 Unlocked ${progression.newAchievements.map((a) => a.title).join(', ')}`);
    }

    overlayEl.classList.remove('hidden');
    overlayEl.innerHTML = `
      <div class="overlay-card">
        <div class="overlay-kicker">${escapeHtml(gameInfo.station)}</div>
        <h2 class="overlay-title">${escapeHtml(headline)}</h2>
        ${reason ? `<p class="overlay-desc">${escapeHtml(reason)}</p>` : ''}

        <div class="overlay-stats-grid">
          <div class="overlay-stat-box">
            <small>Final Score</small>
            <strong>${formatScore(cleanScore)}</strong>
          </div>
          <div class="overlay-stat-box">
            <small>Personal Best</small>
            <strong>${formatScore(progression.profile.games[gameId]?.bestScore || cleanScore)}</strong>
          </div>
          ${statsHtml}
        </div>

        ${unlockNotes.length ? `<div class="overlay-status-box">${unlockNotes.map(escapeHtml).join('<br>')}</div>` : ''}
        <div class="overlay-status-box" style="display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;background:rgba(255,255,255,0.06);border-color:rgba(247,201,72,0.28);color:var(--snow);">
          <span>Submitting as: <strong class="elf-name-with-edit" id="shellOverElfSlot">${escapeHtml(formatElfTitle(getElfName() || 'GuestElf'))}</strong></span>
        </div>
        <div id="shellSubmitStatus" class="overlay-status-box">
          ${cleanScore > 0 ? 'Saving score to the North Pole Leaderboard...' : 'Score 1+ points to post onto the North Pole Leaderboard.'}
        </div>

        <div class="overlay-actions">
          <button id="shellAgainBtn" class="btn-festive" type="button">▶ Play Again</button>
          <button id="shellBoardBtn" class="btn-pine" type="button">🏆 Leaderboard</button>
          <a class="btn-ghost" href="index.html">← Workshop</a>
        </div>
      </div>
    `;

    const statusEl = overlayEl.querySelector('#shellSubmitStatus');
    const attemptSubmit = async () => {
      if (cleanScore <= 0 || !statusEl) return;
      const elfName = getElfName() || 'GuestElf';
      try {
        const res = await submitGameScore({
          game: gameId,
          elfName,
          score: cleanScore,
          durationSec,
          runId: currentRunId,
          meta,
        });
        statusEl.classList.remove('is-warn');
        const rankTxt = res.player ? `Rank #${res.player.rank} of ${res.player.total_players} Elves` : 'Score recorded';
        statusEl.textContent = res.is_new_best
          ? `🌟 Saved to North Pole Leaderboard! New Best — ${rankTxt}!`
          : `✅ Saved to North Pole Leaderboard (${rankTxt}).`;
      } catch (err) {
        statusEl.classList.add('is-warn');
        statusEl.innerHTML = `Could not reach leaderboard (${escapeHtml(err.message)}). <button id="shellRetrySubmit" class="btn-ghost btn-sm" type="button" style="margin-left:6px;">Retry</button>`;
        statusEl.querySelector('#shellRetrySubmit')?.addEventListener('click', () => {
          statusEl.classList.remove('is-warn');
          statusEl.textContent = 'Retrying submission...';
          attemptSubmit();
        });
      }
    };

    const overElfSlot = overlayEl.querySelector('#shellOverElfSlot');
    if (overElfSlot) {
      overElfSlot.appendChild(createElfEditButton(() => {
        if (cleanScore > 0 && statusEl) {
          currentRunId = generateRunId();
          statusEl.classList.remove('is-warn');
          statusEl.textContent = `Submitting score as ${formatElfTitle(getElfName())}...`;
          attemptSubmit();
        }
      }));
    }

    overlayEl.querySelector('#shellAgainBtn')?.addEventListener('click', () => startNewRun());
    overlayEl.querySelector('#shellBoardBtn')?.addEventListener('click', () => {
      AudioManager.play('click');
      openLeaderboardModal({ activeGame: gameId });
    });

    if (cleanScore > 0) {
      attemptSubmit();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (isAnyModalOpen()) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (state === 'playing' || state === 'paused') {
        e.preventDefault();
        togglePause();
      }
    } else if (e.key === 'm' || e.key === 'M') {
      AudioManager.toggleSfx();
    } else if (e.key === '?') {
      openHowToModal();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') {
      setPaused(true);
    }
  });

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (state === 'playing' && !isAnyModalOpen()) {
      if (typeof onUpdate === 'function') {
        onUpdate(dt, width, height);
      }
    }
    if (typeof onRender === 'function') {
      onRender(ctx, width, height, state, dt);
    }
  }

  const unsubElf = onElfNameChange((newName) => {
    const startSlot = overlayEl.querySelector('#shellStartElfSlot');
    if (startSlot && startSlot.firstChild) {
      startSlot.firstChild.textContent = formatElfTitle(newName);
    }
    const overSlot = overlayEl.querySelector('#shellOverElfSlot');
    if (overSlot && overSlot.firstChild) {
      overSlot.firstChild.textContent = formatElfTitle(newName);
    }
  });

  rafId = requestAnimationFrame(loop);
  renderStartScreen();

  return {
    getState: () => state,
    getSize: () => ({ width, height }),
    startNewRun,
    setPaused,
    togglePause,
    openHowToModal,
    finishRun,
    destroy: () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      unsubElf();
      window.removeEventListener('resize', resizeCanvas);
    },
  };
}
