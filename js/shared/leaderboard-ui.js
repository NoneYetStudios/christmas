import { GAMES, GAME_IDS } from './config.js';
import { fetchGameLeaderboard, fetchArcadeStats } from './api.js';
import { getElfName } from './storage.js';
import { createElfEditButton, formatElfTitle, onElfNameChange } from './elf-name.js';
import { openModal } from './modal.js';
import { AudioManager } from './audio.js';
import { escapeHtml, formatRelativeTime, formatScore } from './fx.js';

function rankBadge(rank) {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

export function renderMiniLeaderboard(container, topEntries = [], currentElfName = '') {
  if (!container) return;
  const selfKey = currentElfName.trim().toLowerCase();
  if (!topEntries || topEntries.length === 0) {
    container.innerHTML = `
      <div class="mini-board-title">Top Elves</div>
      <div style="font-size:0.8rem;color:var(--dim);">No scores posted yet — claim #1!</div>
    `;
    return;
  }

  const rowsHtml = topEntries.slice(0, 3).map((row) => {
    const isSelf = selfKey && row.elf_name.toLowerCase() === selfKey;
    return `
      <div class="mini-board-row ${isSelf ? 'is-self' : ''}">
        <span>${rankBadge(row.rank)} ${escapeHtml(row.elf_name)}</span>
        <span class="mini-board-score">${formatScore(row.score)}</span>
      </div>
    `;
  }).join('');

  container.innerHTML = `<div class="mini-board-title">Top Elves</div>${rowsHtml}`;
}

export function openLeaderboardModal({ activeGame = 'ornament_drop' } = {}) {
  const container = document.createElement('div');
  let currentElf = getElfName();
  let selfKey = currentElf.trim().toLowerCase();

  const tabsHtml = [
    ...GAME_IDS.map((id) => `<button type="button" class="lb-tab" data-tab="${id}">${GAMES[id].icon} ${escapeHtml(GAMES[id].title.replace('The Great ', ''))}</button>`),
    `<button type="button" class="lb-tab" data-tab="overall">🌟 North Pole Overall</button>`,
  ].join('');

  container.innerHTML = `
    <div class="lb-tabs" role="tablist">${tabsHtml}</div>
    <div id="lbContent"><div class="lb-loading">Checking Santa’s Nice List Ledger...</div></div>
  `;

  const contentEl = container.querySelector('#lbContent');
  const tabBtns = Array.from(container.querySelectorAll('.lb-tab'));
  let selectedTab = activeGame;

  async function loadTab(tabId) {
    selectedTab = tabId;
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
    contentEl.innerHTML = `<div class="lb-loading">Loading scores from the North Pole ledger...</div>`;

    try {
      if (tabId === 'overall') {
        const data = await fetchArcadeStats();
        const leaders = data.overall_leaders || [];
        const rows = leaders.length
          ? `<table class="lb-table">
              <thead><tr><th>Rank</th><th>Elf</th><th class="col-score">Combined Best</th><th class="col-time">Runs</th></tr></thead>
              <tbody>
                ${leaders.map((row) => {
                  const isSelf = selfKey && row.elf_name.toLowerCase() === selfKey;
                  return `
                    <tr class="${isSelf ? 'is-self' : ''}">
                      <td class="col-rank">${rankBadge(row.rank)}</td>
                      <td>${escapeHtml(row.elf_name)}${isSelf ? ' <small>(You)</small>' : ''}</td>
                      <td class="col-score">${formatScore(row.combined_score)}</td>
                      <td class="col-time">${row.total_submissions}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>`
          : `<div class="lb-empty">No combined records yet. Play any station to put your Elf Name on the board!</div>`;

        contentEl.innerHTML = `
          <div class="lb-player-banner">
            <span>🎄 Total Workshop Runs: <strong>${formatScore(data.totals?.total_runs || 0)}</strong></span>
            <span>🧝 Registered Elves: <strong>${formatScore(data.totals?.total_players || 0)}</strong></span>
          </div>
          <div class="lb-section-title">Top 10 Combined Best Scores (All 3 Stations)</div>
          ${rows}
        `;
        return;
      }

      const data = await fetchGameLeaderboard(tabId, currentElf, 10, 10);
      const top = data.top || [];
      const recent = data.recent || [];
      const player = data.player;

      const playerBanner = player
        ? `<div class="lb-player-banner">
             <span class="elf-name-with-edit">🧝 <strong id="lbBannerElf">${escapeHtml(formatElfTitle(player.elf_name))}</strong> — Rank <strong>#${player.rank}</strong> of ${player.total_players}</span>
             <span>Personal Best: <strong>${formatScore(player.best_score)}</strong> (${player.games_played} ${player.games_played === 1 ? 'run' : 'runs'})</span>
           </div>`
        : currentElf
          ? `<div class="lb-player-banner">
               <span class="elf-name-with-edit">🧝 <strong id="lbBannerElf">${escapeHtml(formatElfTitle(currentElf))}</strong> — Not ranked yet in ${escapeHtml(GAMES[tabId].title)}.</span>
               <span>Play a round to claim your rank!</span>
             </div>`
          : '';

      const topHtml = top.length
        ? `<table class="lb-table">
            <thead><tr><th>Rank</th><th>Elf Name</th><th class="col-score">Best Score</th><th class="col-time">Set</th></tr></thead>
            <tbody>
              ${top.map((row) => {
                const isSelf = selfKey && row.elf_name.toLowerCase() === selfKey;
                return `
                  <tr class="${isSelf ? 'is-self' : ''}">
                    <td class="col-rank">${rankBadge(row.rank)}</td>
                    <td>${escapeHtml(row.elf_name)}${isSelf ? ' <small>(You)</small>' : ''}</td>
                    <td class="col-score">${formatScore(row.score)}</td>
                    <td class="col-time">${formatRelativeTime(row.timestamp)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>`
        : `<div class="lb-empty">No scores recorded yet for ${escapeHtml(GAMES[tabId].title)}. Be the first elf on the board!</div>`;

      const recentHtml = recent.length
        ? `<div class="lb-recent-list">
            ${recent.map((r) => {
              const isSelf = selfKey && r.elf_name.toLowerCase() === selfKey;
              return `
                <div class="lb-recent-item ${isSelf ? 'is-self' : ''}">
                  <span><strong>${escapeHtml(r.elf_name)}</strong> · ${formatRelativeTime(r.timestamp)}</span>
                  <span class="mini-board-score">${formatScore(r.score)}</span>
                </div>
              `;
            }).join('')}
          </div>`
        : `<div class="lb-empty">No recent runs yet.</div>`;

      contentEl.innerHTML = `
        ${playerBanner}
        <div class="lb-section-title">Top 10 High Scores</div>
        ${topHtml}
        <div class="lb-section-title">Recent Scores</div>
        ${recentHtml}
      `;
      const bannerElf = contentEl.querySelector('#lbBannerElf');
      if (bannerElf) {
        bannerElf.insertAdjacentElement('afterend', createElfEditButton());
      }
    } catch (err) {
      contentEl.innerHTML = `
        <div class="lb-error">
          <div>Could not load North Pole leaderboard (${escapeHtml(err.message)}).</div>
          <button id="lbRetryBtn" class="btn-pine btn-sm" type="button" style="margin-top:10px;">Retry</button>
        </div>
      `;
      contentEl.querySelector('#lbRetryBtn')?.addEventListener('click', () => loadTab(selectedTab));
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      AudioManager.play('click');
      loadTab(btn.dataset.tab);
    });
  });

  const unsubElf = onElfNameChange((newName) => {
    currentElf = newName;
    selfKey = currentElf.trim().toLowerCase();
    loadTab(selectedTab);
  });

  openModal({
    id: 'leaderboard-modal',
    title: '🏆 North Pole Leaderboards',
    subtitle: 'Top 10 high scores, personal ranks, and recent workshop runs',
    content: container,
    size: 'lg',
    onClose: () => unsubElf(),
  });

  AudioManager.play('modal');
  loadTab(activeGame);
}
