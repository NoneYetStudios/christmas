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
  reindeer_roundup: {
    id: 'reindeer_roundup',
    title: 'The Great Reindeer Roundup',
    station: 'Reindeer Stable',
    href: 'reindeer-roundup.html',
    genre: 'Arcade Herding',
    icon: '🦌',
    accent: '#d97706',
    shortDesc: 'Buddy left the paddock gate open! Sprint around Santa’s snowy yard to herd runaway reindeer back before Santa returns!',
    desktopControls: 'WASD / Arrows (or hold Mouse) to run · Space / Right-Click: Lasso · Shift / E: Whistle Dash · G: Use Gadget',
    mobileControls: 'Drag anywhere on the snowy yard (virtual joystick) to run · Tap 🪢 LASSO, 📢 DASH, or 🎁 GADGET',
  },
  cookie_rush: {
    id: 'cookie_rush',
    title: 'The Great Cookie Rush',
    station: 'Bakery Station',
    href: 'cookie-rush.html',
    genre: 'Pattern Rush',
    icon: '🍪',
    accent: '#d97706',
    shortDesc: 'Match elf bakery tickets fast! Choose the right cookie cutout, frosting, sprinkles, and holiday topper.',
    desktopControls: 'Click ingredients or press 1–4 · ←/→ switch steps · Enter/Space serves · Backspace undoes · H peeks memory tickets',
    mobileControls: 'Tap ingredient tabs & buttons · Tap SERVE ORDER to deliver · Use UNDO, PEEK, or CLEAR anytime',
  },
  present_stack: {
    id: 'present_stack',
    title: 'The Great Present Stack',
    station: 'Stacking Station',
    href: 'present-stack.html',
    genre: 'Falling Block Puzzle',
    icon: '🎁',
    accent: '#a855f7',
    shortDesc: 'Position and rotate falling Christmas presents, stockings, candy canes, and toy trains to clear festive rows!',
    desktopControls: '←/→ or A/D move · ↑/W/X rotate CW · Z rotate CCW · ↓/S soft drop · Space hard drop · C/Shift hold crate',
    mobileControls: 'Use touch deck buttons or swipe left/right to move, tap board to rotate, swipe down to drop',
  },
};

export const GAME_IDS = [
  'ornament_drop',
  'sleigh_ride',
  'christmas_tangle',
  'reindeer_roundup',
  'cookie_rush',
  'present_stack',
];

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
  {
    tier: 7,
    minCheer: 45000,
    title: 'Grand Bakery & Ribbon Loft',
    icon: '🍪',
    unlockLabel: 'Festive Loft Garland',
    description: 'Golden ribbons, gingerbread accents, and warm lanterns adorn the expanded upper mezzanine!',
  },
  {
    tier: 8,
    minCheer: 62000,
    title: 'Santa’s Legendary Emporium',
    icon: '🎅',
    unlockLabel: 'Grand North Pole Gala',
    description: 'All six workshop stations sparkle in peak holiday glory under a shower of North Pole stardust!',
  },
  {
    tier: 9,
    minCheer: 82000,
    title: 'Crystal Snowglobe Sanctuary',
    icon: '❄️',
    unlockLabel: 'Crystal Icicle Trim',
    description: 'Glistening frost icicles hang along the rafters and balcony in a shimmering winter glow!',
  },
  {
    tier: 10,
    minCheer: 105000,
    title: 'Eternal North Pole Starlight',
    icon: '🌟',
    unlockLabel: 'Golden Starlight Canopy',
    description: 'A radiant North Pole Star crest crowns the rafters while golden stardust drifts through the hall!',
  },
];

export const ELF_RANKS = [
  { rank: 1, minCheer: 0, title: 'Apprentice Sweeper', icon: '🧹', perk: 'Fresh green elf tunic & workshop badge' },
  { rank: 2, minCheer: 1000, title: 'Ribbon Tier', icon: '🎀', perk: 'Unlocked crisp ribbon-tying badge' },
  { rank: 3, minCheer: 3000, title: 'Bell Polisher', icon: '🔔', perk: 'Helper Elf now strolls the workshop!' },
  { rank: 4, minCheer: 6500, title: 'Toywright', icon: '🔨', perk: 'Mastery of basic North Pole crafts' },
  { rank: 5, minCheer: 11500, title: 'Sugar Alchemist', icon: '🍪', perk: 'Honored baker & toy-bench artisan' },
  { rank: 6, minCheer: 18000, title: 'Stable Captain', icon: '🦌', perk: 'Trusted with Santa’s reindeer herd' },
  { rank: 7, minCheer: 26000, title: 'Sleigh Navigator', icon: '🛷', perk: 'Cleared for midnight rooftop runs' },
  { rank: 8, minCheer: 36000, title: 'Circuit Maestro', icon: '⚡', perk: 'Helper Elf wears a golden star hat!' },
  { rank: 9, minCheer: 50000, title: 'Senior Workshop Foreman', icon: '🎖️', perk: 'Oversees all six workshop stations' },
  { rank: 10, minCheer: 72000, title: 'Grand Arch-Elf of the North Pole', icon: '👑', perk: 'Highest honor in Santa’s Elfdom!' },
];

export const ELF_SPECIALIZATIONS = {
  ornament_drop: { title: 'Master Tree Decorator', icon: '🎄' },
  sleigh_ride: { title: 'Midnight Sleigh Ace', icon: '🛷' },
  christmas_tangle: { title: 'North Pole Sparksmith', icon: '💡' },
  reindeer_roundup: { title: 'Chief Reindeer Wrangler', icon: '🦌' },
  cookie_rush: { title: 'Royal Gingerbread Chef', icon: '🍪' },
  present_stack: { title: 'Master Cargo Architect', icon: '🎁' },
  polymath: { title: 'Grand Toymaker Polymath', icon: '🌟' },
  rookie: { title: 'Workshop Newcomer', icon: '🧝' },
};

export const STATION_THRESHOLDS = [
  { tier: 0, minScore: 0, label: 'Apprentice' },
  { tier: 1, minScore: 1500, label: 'Trimmed' },
  { tier: 2, minScore: 4500, label: 'Festive' },
  { tier: 3, minScore: 9000, label: 'Masterwork' },
];

export const STATION_UPGRADES = {
  ornament_drop: ['Tinsel Garland', 'Glowing Baubles', 'Starlight Crown'],
  sleigh_ride: ['Hearth Lanterns', 'Cozy Toy Sack', 'Golden Sleigh Bells'],
  christmas_tangle: ['Spare Bulb Jar', 'Neon Circuit Panel', 'Rainbow Test Grid'],
  reindeer_roundup: ['Fresh Hay Bales', 'Paddock Lanterns', 'Golden Antler Trophy'],
  cookie_rush: ['Warm Cookie Trays', 'Candy Cane Jars', 'Gingerbread House'],
  present_stack: ['Delivery Crates', 'Present Piles', 'Festive Santa Crate'],
};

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
    desc: 'Play at least one round at three different workshop stations.',
    icon: '🛠️',
    check: (p) => GAME_IDS.filter((g) => (p.games[g]?.plays || 0) >= 1).length >= 3,
  },
  {
    id: 'all_six_stations',
    title: 'Full Workshop Tour',
    desc: 'Play at least one round at all six workshop stations.',
    icon: '🏠',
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
    id: 'reindeer_herder',
    title: 'Swift Herder',
    desc: 'Capture 12+ reindeer in a single Reindeer Roundup run.',
    icon: '🦌',
    check: (p) => (p.games.reindeer_roundup?.bestMeta?.captured || 0) >= 12 || (p.games.reindeer_roundup?.bestScore || 0) >= 2500,
  },
  {
    id: 'reindeer_master',
    title: 'North Pole Wrangler',
    desc: 'Score 6,000+ points in The Great Reindeer Roundup.',
    icon: '🤠',
    check: (p) => (p.games.reindeer_roundup?.bestScore || 0) >= 6000,
  },
  {
    id: 'cookie_rush_streak',
    title: 'Sweet Streak',
    desc: 'Complete 8+ orders in a single Cookie Rush shift.',
    icon: '🍪',
    check: (p) => (p.games.cookie_rush?.bestMeta?.orders || 0) >= 8 || (p.games.cookie_rush?.bestScore || 0) >= 2500,
  },
  {
    id: 'cookie_rush_master',
    title: 'Master Baker Elf',
    desc: 'Score 6,000+ points in The Great Cookie Rush.',
    icon: '🧁',
    check: (p) => (p.games.cookie_rush?.bestScore || 0) >= 6000,
  },
  {
    id: 'present_stack_lines',
    title: 'Tidy Sleigh Cargo',
    desc: 'Clear 12+ rows in a single Present Stack run.',
    icon: '🎁',
    check: (p) => (p.games.present_stack?.bestMeta?.lines || 0) >= 12 || (p.games.present_stack?.bestScore || 0) >= 2500,
  },
  {
    id: 'present_stack_master',
    title: 'Stacking Savant',
    desc: 'Score 6,000+ points in The Great Present Stack.',
    icon: '🌟',
    check: (p) => (p.games.present_stack?.bestScore || 0) >= 6000,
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
  {
    id: 'elf_rank_7',
    title: 'Sleigh Navigator',
    desc: 'Earn a promotion to Elf Rank 7 (26,000+ Cheer).',
    icon: '🧭',
    check: (p) => computeCheerPointsFromProfile(p) >= 26000,
  },
  {
    id: 'workshop_tier_10',
    title: 'Starlight Legend',
    desc: 'Reach Workshop Tier 10 (Eternal North Pole Starlight).',
    icon: '🌠',
    check: (p) => p.workshopTier >= 10,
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

export function computeElfProgression(profile) {
  const cheerPoints = computeCheerPointsFromProfile(profile);
  const elfLevel = 1 + Math.floor(cheerPoints / 2200);
  let currentRank = ELF_RANKS[0];
  let nextRank = null;
  for (let i = 0; i < ELF_RANKS.length; i++) {
    if (cheerPoints >= ELF_RANKS[i].minCheer) {
      currentRank = ELF_RANKS[i];
      nextRank = ELF_RANKS[i + 1] || null;
    }
  }

  let playedStations = 0;
  let strongStations = 0;
  let topId = null;
  let topScore = 0;
  for (const id of GAME_IDS) {
    const g = profile?.games?.[id];
    if (!g) continue;
    if ((g.plays || 0) > 0) playedStations += 1;
    if ((g.bestScore || 0) >= 2500) strongStations += 1;
    if ((g.bestScore || 0) > topScore) {
      topScore = g.bestScore || 0;
      topId = id;
    }
  }

  let specialization = ELF_SPECIALIZATIONS.rookie;
  if (strongStations >= 4) {
    specialization = ELF_SPECIALIZATIONS.polymath;
  } else if (topId && topScore > 0) {
    specialization = ELF_SPECIALIZATIONS[topId] || ELF_SPECIALIZATIONS.rookie;
  } else if (playedStations > 0) {
    const firstPlayed = GAME_IDS.find((id) => (profile?.games?.[id]?.plays || 0) > 0);
    if (firstPlayed) specialization = ELF_SPECIALIZATIONS[firstPlayed];
  }

  return {
    cheerPoints,
    elfLevel,
    currentRank,
    nextRank,
    specialization,
  };
}
