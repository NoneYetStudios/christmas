/**
 * Shared configuration, game registry, workshop progression tiers, and achievements.
 */

export const STF_ARCADE_URL = 'https://arcade.stabthefinger.com/';

export const GAMES = {
  ornament_drop: {
    id: 'ornament_drop',
    title: 'The Great Ornament Drop',
    station: 'Decorating Station',
    href: 'ornament-drop.html',
    genre: 'Physics Arcade',
    icon: '🎄',
    accent: '#ef4444',
    shortDesc: 'Hang baubles, candy canes, and festive stars on a swaying evergreen without tipping the tree!',
    desktopControls: 'Move Mouse or ←/→ / A/D to aim · Click, Space, or ↓ to drop',
    mobileControls: 'Drag on tree or tap ◄/► to aim · Tap tree or DROP button',
  },
  sleigh_ride: {
    id: 'sleigh_ride',
    title: 'The Great Sleigh Ride',
    station: 'Delivery Station',
    href: 'sleigh-ride.html',
    genre: 'Arcade Action',
    icon: '🛷',
    accent: '#22c55e',
    shortDesc: 'Pilot Santa’s sleigh across snowy rooftops! Drop Presents on Nice homes and Coal on Naughty ones.',
    desktopControls: '↑/↓ or W/S (or Mouse) to steer · Space/Z/Left-Click: Present · Shift/X/Right-Click: Coal',
    mobileControls: 'Hold ▲/▼ to steer · Tap 🎁 PRESENT (Nice) or 🪨 COAL (Naughty)',
  },
  christmas_tangle: {
    id: 'christmas_tangle',
    title: 'The Great Christmas Tangle',
    station: 'Electrical Station',
    href: 'christmas-tangle.html',
    genre: 'Puzzle',
    icon: '💡',
    accent: '#f59e0b',
    shortDesc: 'Untangle crossed holiday light strands until zero wires overlap and watch the workshop circuits shine!',
    desktopControls: 'Drag bulbs with Mouse · Or Tab/Q/E to select + Arrows/WASD to move · H for Hint',
    mobileControls: 'Drag light nodes cleanly with your finger · Tap 💡 HINT or ↺ RE-CENTER anytime',
  },
};

export const GAME_IDS = ['ornament_drop', 'sleigh_ride', 'christmas_tangle'];

export const ELF_NAME_EXAMPLES = [
  'JingleBeard',
  'TinselToes',
  'PeppermintPip',
  'SnowballSam',
  'CocoaSpark',
  'HollyTwinkle',
  'GingerSnap',
  'FrostySprout',
  'BellsMcGee',
  'SugarPlum',
];

export const WORKSHOP_TIERS = [
  {
    tier: 0,
    minCheer: 0,
    title: 'Cozy Rookie Bench',
    icon: '🪵',
    unlockLabel: 'Warm Hearth & Sapling',
    description: 'Your first evening in Santa’s Workshop! Play any station to earn Cheer and deck the halls.',
  },
  {
    tier: 1,
    minCheer: 1500,
    title: 'Twinkling Timber Hall',
    icon: '✨',
    unlockLabel: 'Rafter Fairy Lights',
    description: 'Warm multicolored string lights now drape across the workshop beams!',
  },
  {
    tier: 2,
    minCheer: 4000,
    title: 'Evergreen Wonder Room',
    icon: '🎄',
    unlockLabel: 'Grand Workshop Tree',
    description: 'The tiny sapling grows into a tall, glowing centerpiece tree.',
  },
  {
    tier: 3,
    minCheer: 8000,
    title: 'Gift-Wrapped Grotto',
    icon: '🎁',
    unlockLabel: 'Presents & Hearth Wreath',
    description: 'Colorful presents pile beneath the tree and an evergreen wreath adorns the chimney!',
  },
  {
    tier: 4,
    minCheer: 14000,
    title: 'Clockwork Toyland',
    icon: '🚂',
    unlockLabel: 'Toy Train & Stockings',
    description: 'A miniature wooden train circles the tree while stockings and a snowglobe grace the hearth.',
  },
  {
    tier: 5,
    minCheer: 22000,
    title: 'Aurora North Pole',
    icon: '🌌',
    unlockLabel: 'Northern Lights Window',
    description: 'The northern lights shimmer outside the frosted window and golden sparkles fill the air.',
  },
  {
    tier: 6,
    minCheer: 32000,
    title: 'Master Elf Wonderland',
    icon: '👑',
    unlockLabel: 'Royal Banner & Flying Sleigh',
    description: 'Santa’s sleigh glides past the moonlit window under a shimmering Master Elf banner!',
  },
];

export const STATION_THRESHOLDS = [
  { tier: 0, minScore: 0, label: 'Apprentice' },
  { tier: 1, minScore: 1500, label: 'Trimmed' },
  { tier: 2, minScore: 4500, label: 'Festive' },
  { tier: 3, minScore: 9000, label: 'Masterwork' },
];

export const ACHIEVEMENTS = [
  {
    id: 'first_shift',
    title: 'First Shift on the Clock',
    desc: 'Finish your first game in any workshop station.',
    icon: '🧝',
    check: (p) => totalGamesPlayed(p) >= 1,
  },
  {
    id: 'all_stations',
    title: 'Jack of All Toys',
    desc: 'Play at least one round at all three workshop stations.',
    icon: '🛠️',
    check: (p) => GAME_IDS.every((g) => (p.games[g]?.plays || 0) >= 1),
  },
  {
    id: 'ornament_apprentice',
    title: 'Steady Hands',
    desc: 'Place 12+ ornaments in a single Ornament Drop run.',
    icon: '🔮',
    check: (p) => (p.games.ornament_drop?.bestMeta?.ornaments || 0) >= 12 || (p.games.ornament_drop?.bestScore || 0) >= 2500,
  },
  {
    id: 'ornament_master',
    title: 'Tree Whisperer',
    desc: 'Score 5,000+ points in The Great Ornament Drop.',
    icon: '🎄',
    check: (p) => (p.games.ornament_drop?.bestScore || 0) >= 5000,
  },
  {
    id: 'sleigh_streak',
    title: 'Chimney Sniper',
    desc: 'Reach a 6+ delivery streak in The Great Sleigh Ride.',
    icon: '🎯',
    check: (p) => (p.games.sleigh_ride?.bestMeta?.max_combo || 0) >= 6 || (p.games.sleigh_ride?.bestScore || 0) >= 3000,
  },
  {
    id: 'sleigh_master',
    title: 'Midnight Ace Pilot',
    desc: 'Score 6,000+ points in The Great Sleigh Ride.',
    icon: '🛷',
    check: (p) => (p.games.sleigh_ride?.bestScore || 0) >= 6000,
  },
  {
    id: 'tangle_spark',
    title: 'Wire Untangler',
    desc: 'Clear 3+ light circuits in one Christmas Tangle session.',
    icon: '💡',
    check: (p) => (p.games.christmas_tangle?.bestMeta?.levels || 0) >= 3 || (p.games.christmas_tangle?.bestScore || 0) >= 2500,
  },
  {
    id: 'tangle_master',
    title: 'Master Electrician',
    desc: 'Score 6,000+ points in The Great Christmas Tangle.',
    icon: '⚡',
    check: (p) => (p.games.christmas_tangle?.bestScore || 0) >= 6000,
  },
  {
    id: 'workshop_tier_3',
    title: 'Decked the Halls',
    desc: 'Reach Workshop Tier 3 (Gift-Wrapped Grotto).',
    icon: '🎁',
    check: (p) => p.workshopTier >= 3,
  },
  {
    id: 'workshop_tier_6',
    title: 'Head Elf of the North Pole',
    desc: 'Reach Workshop Tier 6 (Master Elf Wonderland).',
    icon: '👑',
    check: (p) => p.workshopTier >= 6,
  },
  {
    id: 'dedicated_elf',
    title: 'Overtime Hero',
    desc: 'Complete 15 total games across the workshop.',
    icon: '☕',
    check: (p) => totalGamesPlayed(p) >= 15,
  },
  {
    id: 'holiday_legend',
    title: '20k Cheer Club',
    desc: 'Earn 20,000+ total Workshop Cheer.',
    icon: '🌟',
    check: (p) => computeCheerPointsFromProfile(p) >= 20000,
  },
];

export function totalGamesPlayed(profile) {
  return GAME_IDS.reduce((sum, id) => sum + (profile?.games?.[id]?.plays || 0), 0);
}

export function computeCheerPointsFromProfile(profile) {
  let bestSum = 0;
  let playBonus = 0;
  for (const id of GAME_IDS) {
    const g = profile?.games?.[id];
    if (!g) continue;
    bestSum += g.bestScore || 0;
    playBonus += Math.min(2500, (g.plays || 0) * 180);
  }
  const achBonus = (profile?.achievements?.length || 0) * 350;
  return bestSum + playBonus + achBonus;
}
