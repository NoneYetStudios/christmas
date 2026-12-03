/**
 * Shared client for the SQLite-backed PHP leaderboard and statistics API.
 */

const inFlightSubmissions = new Set();

async function requestJson(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok === false) {
      const msg = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = data;
      throw err;
    }
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchLeaderboardSummary(elfName = '') {
  const params = new URLSearchParams({ summary: '1' });
  if (elfName) params.set('elf_name', elfName);
  return requestJson(`api/leaderboard.php?${params.toString()}`);
}

export async function fetchGameLeaderboard(gameId, elfName = '', limit = 10, recentLimit = 10) {
  const params = new URLSearchParams({
    game: gameId,
    limit: String(limit),
    recent_limit: String(recentLimit),
  });
  if (elfName) params.set('elf_name', elfName);
  return requestJson(`api/leaderboard.php?${params.toString()}`);
}

export async function fetchArcadeStats() {
  return requestJson('api/stats.php');
}

export async function submitGameScore({ game, elfName, score, durationSec, runId, meta = {} }) {
  const dedupeKey = `${game}:${runId}`;
  if (inFlightSubmissions.has(dedupeKey)) {
    throw new Error('Submission already in progress.');
  }
  inFlightSubmissions.add(dedupeKey);
  try {
    return await requestJson('api/submit_score.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        game,
        elf_name: elfName,
        score: Math.floor(score),
        duration_sec: Math.max(1, Math.floor(durationSec || 1)),
        run_id: runId,
        meta,
      }),
    });
  } finally {
    inFlightSubmissions.delete(dedupeKey);
  }
}
