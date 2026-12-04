import {
  ACHIEVEMENTS,
  GAME_IDS,
  STATION_THRESHOLDS,
  WORKSHOP_TIERS,
  computeCheerPointsFromProfile,
  computeElfProgression,
} from './config.js';

const STORAGE_KEY = 'stf_christmas_arcade_v1';
let memoryFallback = null;

function defaultGameEntry() {
  return {
    bestScore: 0,
    plays: 0,
    totalScore: 0,
    lastScore: 0,
    lastPlayedAt: 0,
    bestMeta: {},
  };
}

function defaultProfile() {
  return {
    version: 1,
    elfName: '',
    createdAt: Date.now(),
    settings: {
      musicEnabled: true,
      sfxEnabled: true,
      snowEnabled: true,
    },
    games: Object.fromEntries(GAME_IDS.map((id) => [id, defaultGameEntry()])),
    achievements: [],
    workshopTier: 0,
    stationTiers: Object.fromEntries(GAME_IDS.map((id) => [id, 0])),
  };
}

function normalizeProfile(raw) {
  const base = defaultProfile();
  if (!raw || typeof raw !== 'object') return base;

  base.elfName = typeof raw.elfName === 'string' ? raw.elfName.trim() : '';
  base.createdAt = Number(raw.createdAt) || base.createdAt;
  if (raw.settings && typeof raw.settings === 'object') {
    if (typeof raw.settings.musicEnabled === 'boolean') base.settings.musicEnabled = raw.settings.musicEnabled;
    if (typeof raw.settings.sfxEnabled === 'boolean') base.settings.sfxEnabled = raw.settings.sfxEnabled;
    if (typeof raw.settings.snowEnabled === 'boolean') base.settings.snowEnabled = raw.settings.snowEnabled;
  }

  for (const id of GAME_IDS) {
    const src = raw.games?.[id];
    if (src && typeof src === 'object') {
      base.games[id] = {
        bestScore: Math.max(0, Math.floor(Number(src.bestScore) || 0)),
        plays: Math.max(0, Math.floor(Number(src.plays) || 0)),
        totalScore: Math.max(0, Math.floor(Number(src.totalScore) || 0)),
        lastScore: Math.max(0, Math.floor(Number(src.lastScore) || 0)),
        lastPlayedAt: Math.max(0, Math.floor(Number(src.lastPlayedAt) || 0)),
        bestMeta: src.bestMeta && typeof src.bestMeta === 'object' ? { ...src.bestMeta } : {},
      };
    }
  }

  if (Array.isArray(raw.achievements)) {
    base.achievements = raw.achievements.filter((a) => typeof a === 'string');
  }

  recalculateProgression(base);
  return base;
}

export function recalculateProgression(profile) {
  for (const id of GAME_IDS) {
    const score = profile.games[id]?.bestScore || 0;
    let sTier = 0;
    for (const st of STATION_THRESHOLDS) {
      if (score >= st.minScore) sTier = st.tier;
    }
    profile.stationTiers[id] = sTier;
  }

  // Evaluate achievements twice so tier-linked achievements stay consistent
  for (let pass = 0; pass < 2; pass++) {
    const cheer = computeCheerPointsFromProfile(profile);
    let wTier = 0;
    for (const wt of WORKSHOP_TIERS) {
      if (cheer >= wt.minCheer) wTier = wt.tier;
    }
    profile.workshopTier = wTier;

    for (const ach of ACHIEVEMENTS) {
      if (!profile.achievements.includes(ach.id) && ach.check(profile)) {
        profile.achievements.push(ach.id);
      }
    }
  }

  return profile;
}

export function loadProfile() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return memoryFallback ? normalizeProfile(memoryFallback) : defaultProfile();
    }
    return normalizeProfile(JSON.parse(raw));
  } catch {
    return memoryFallback ? normalizeProfile(memoryFallback) : defaultProfile();
  }
}

export function saveProfile(profile) {
  const normalized = normalizeProfile(profile);
  memoryFallback = normalized;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota/private-mode write restrictions
  }
  return normalized;
}

export function getElfName() {
  return loadProfile().elfName;
}

export function setElfName(name) {
  const p = loadProfile();
  p.elfName = name;
  return saveProfile(p);
}

export function updateSettings(partial) {
  const p = loadProfile();
  p.settings = { ...p.settings, ...partial };
  return saveProfile(p);
}

export function getWorkshopProgress(profile = loadProfile()) {
  const elfProg = computeElfProgression(profile);
  const cheerPoints = elfProg.cheerPoints;
  const currentTierObj = WORKSHOP_TIERS.find((t) => t.tier === profile.workshopTier) || WORKSHOP_TIERS[0];
  const nextTierObj = WORKSHOP_TIERS.find((t) => t.tier === profile.workshopTier + 1) || null;
  let pct = 100;
  if (nextTierObj) {
    const span = Math.max(1, nextTierObj.minCheer - currentTierObj.minCheer);
    pct = Math.max(0, Math.min(100, Math.round(((cheerPoints - currentTierObj.minCheer) / span) * 100)));
  }
  return {
    cheerPoints,
    currentTier: currentTierObj,
    nextTier: nextTierObj,
    progressPct: pct,
    elfLevel: elfProg.elfLevel,
    elfRank: elfProg.currentRank,
    nextElfRank: elfProg.nextRank,
    specialization: elfProg.specialization,
  };
}

export function recordGameResult(gameId, score, meta = {}) {
  const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
  const profile = loadProfile();
  const prevTier = profile.workshopTier;
  const prevAchSet = new Set(profile.achievements);
  const entry = profile.games[gameId] || defaultGameEntry();
  const previousBest = entry.bestScore;
  const isNewBest = cleanScore > previousBest;

  entry.plays += 1;
  entry.lastScore = cleanScore;
  entry.lastPlayedAt = Date.now();
  entry.totalScore += cleanScore;
  if (isNewBest) {
    entry.bestScore = cleanScore;
    entry.bestMeta = { ...meta };
  } else {
    // Track peak sub-metrics across runs for milestone achievements
    for (const key of ['ornaments', 'max_combo', 'levels', 'deliveries', 'captured', 'rounds', 'named_captured', 'perfects', 'orders', 'lines', 'pieces', 'specials']) {
      if (typeof meta[key] === 'number' && meta[key] > (entry.bestMeta[key] || 0)) {
        entry.bestMeta[key] = meta[key];
      }
    }
  }

  profile.games[gameId] = entry;
  recalculateProgression(profile);
  const saved = saveProfile(profile);

  const newAchievements = ACHIEVEMENTS.filter((a) => !prevAchSet.has(a.id) && saved.achievements.includes(a.id));
  const progress = getWorkshopProgress(saved);

  return {
    profile: saved,
    isNewBest,
    previousBest,
    newAchievements,
    tierUp: saved.workshopTier > prevTier,
    prevTier,
    newTier: progress.currentTier,
    cheerPoints: progress.cheerPoints,
    nextTier: progress.nextTier,
  };
}
