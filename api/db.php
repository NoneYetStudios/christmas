<?php
/**
 * The Great Christmas Mini Arcade — Shared SQLite Database & Validation Helper (PHP 7.4+/8.x)
 */

@ini_set('display_errors', '0');
@ini_set('html_errors', '0');
error_reporting(E_ALL);

const CMA_DB_PATH = __DIR__ . '/../data/christmas_arcade.sqlite';
const CMA_MIN_SUBMIT_GAP = 3;          // minimum seconds between accepted submissions per IP
const CMA_WINDOW_SECONDS = 600;        // sliding window duration (10 min)
const CMA_WINDOW_MAX_SUBMITS = 25;     // max submissions per IP per window
const CMA_MAX_HISTORY_PER_GAME = 2000; // recent run history retained per game

const CMA_GAMES = [
    'ornament_drop' => [
        'display_name' => 'The Great Ornament Drop',
        'station_name' => 'Decorating Station',
        'genre' => 'Physics Arcade',
        'max_plausible_score' => 250000,
    ],
    'sleigh_ride' => [
        'display_name' => 'The Great Sleigh Ride',
        'station_name' => 'Delivery Station',
        'genre' => 'Arcade Action',
        'max_plausible_score' => 250000,
    ],
    'christmas_tangle' => [
        'display_name' => 'The Great Christmas Tangle',
        'station_name' => 'Electrical Station',
        'genre' => 'Puzzle',
        'max_plausible_score' => 250000,
    ],
    'reindeer_roundup' => [
        'display_name' => 'The Great Reindeer Roundup',
        'station_name' => 'Reindeer Stable',
        'genre' => 'Arcade Herding',
        'max_plausible_score' => 250000,
    ],
    'cookie_rush' => [
        'display_name' => 'The Great Cookie Rush',
        'station_name' => 'Bakery Station',
        'genre' => 'Pattern Rush',
        'max_plausible_score' => 250000,
    ],
    'present_stack' => [
        'display_name' => 'The Great Present Stack',
        'station_name' => 'Stacking Station',
        'genre' => 'Falling Block Puzzle',
        'max_plausible_score' => 250000,
    ],
];

function cma_json(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function cma_db(): PDO
{
    if (!extension_loaded('pdo_sqlite')) {
        cma_json(['ok' => false, 'error' => 'Server is missing the pdo_sqlite PHP extension.'], 500);
    }

    $dir = dirname(CMA_DB_PATH);
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    if (!file_exists($dir . '/.htaccess')) {
        @file_put_contents(
            $dir . '/.htaccess',
            "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
        );
    }

    try {
        $pdo = new PDO('sqlite:' . CMA_DB_PATH);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA busy_timeout = 5000');
        @$pdo->exec('PRAGMA journal_mode = WAL');
        @$pdo->exec('PRAGMA synchronous = NORMAL');

        cma_init_schema($pdo);
        return $pdo;
    } catch (Throwable $e) {
        cma_json(['ok' => false, 'error' => 'Leaderboard database unavailable. Is data/ writable?'], 500);
    }

    return new PDO('sqlite::memory:'); // unreachable
}

function cma_init_schema(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS arcade_meta (
            meta_key TEXT PRIMARY KEY,
            meta_value TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS games (
            game_id TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            station_name TEXT NOT NULL,
            genre TEXT NOT NULL,
            max_plausible_score INTEGER NOT NULL,
            active INTEGER NOT NULL DEFAULT 1,
            created_at INTEGER NOT NULL
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS players (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            elf_name TEXT NOT NULL,
            elf_key TEXT NOT NULL UNIQUE,
            first_seen_at INTEGER NOT NULL,
            last_seen_at INTEGER NOT NULL,
            total_submissions INTEGER NOT NULL DEFAULT 0,
            total_score_earned INTEGER NOT NULL DEFAULT 0,
            best_combined_score INTEGER NOT NULL DEFAULT 0,
            meta_json TEXT NOT NULL DEFAULT \'{}\'
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_id INTEGER NOT NULL,
            elf_name TEXT NOT NULL,
            elf_key TEXT NOT NULL,
            game_id TEXT NOT NULL,
            score INTEGER NOT NULL,
            duration_sec INTEGER NOT NULL DEFAULT 0,
            run_meta_json TEXT NOT NULL DEFAULT \'{}\',
            submission_hash TEXT NOT NULL DEFAULT \'\',
            created_at INTEGER NOT NULL,
            FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
            FOREIGN KEY (game_id) REFERENCES games(game_id)
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS player_game_stats (
            player_id INTEGER NOT NULL,
            elf_name TEXT NOT NULL,
            elf_key TEXT NOT NULL,
            game_id TEXT NOT NULL,
            best_score INTEGER NOT NULL DEFAULT 0,
            best_score_at INTEGER NOT NULL DEFAULT 0,
            best_meta_json TEXT NOT NULL DEFAULT \'{}\',
            games_played INTEGER NOT NULL DEFAULT 0,
            total_score INTEGER NOT NULL DEFAULT 0,
            total_duration_sec INTEGER NOT NULL DEFAULT 0,
            last_score INTEGER NOT NULL DEFAULT 0,
            last_played_at INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (player_id, game_id),
            FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
            FOREIGN KEY (game_id) REFERENCES games(game_id)
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS game_statistics (
            game_id TEXT PRIMARY KEY,
            total_runs INTEGER NOT NULL DEFAULT 0,
            total_score INTEGER NOT NULL DEFAULT 0,
            highest_score INTEGER NOT NULL DEFAULT 0,
            highest_elf_name TEXT NOT NULL DEFAULT \'\',
            total_duration_sec INTEGER NOT NULL DEFAULT 0,
            updated_at INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (game_id) REFERENCES games(game_id)
        )'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS rate_limits (
            ip_hash TEXT PRIMARY KEY,
            last_submit_at INTEGER NOT NULL,
            window_start_at INTEGER NOT NULL,
            window_count INTEGER NOT NULL DEFAULT 1
        )'
    );

    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_scores_game_score ON scores (game_id, score DESC, created_at ASC, id ASC)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_scores_game_recent ON scores (game_id, created_at DESC, id DESC)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_scores_dedupe ON scores (elf_key, game_id, submission_hash, created_at DESC)');
    $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_pgs_key_game ON player_game_stats (elf_key, game_id)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_pgs_rank ON player_game_stats (game_id, best_score DESC, best_score_at ASC, player_id ASC)');
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_players_combined ON players (best_combined_score DESC, last_seen_at ASC, id ASC)');

    $now = time();
    $seedGame = $pdo->prepare(
        'INSERT OR IGNORE INTO games (game_id, display_name, station_name, genre, max_plausible_score, active, created_at)
         VALUES (:id, :dn, :sn, :gr, :mx, 1, :ts)'
    );
    $seedStats = $pdo->prepare(
        'INSERT OR IGNORE INTO game_statistics (game_id, total_runs, total_score, highest_score, highest_elf_name, total_duration_sec, updated_at)
         VALUES (:id, 0, 0, 0, \'\', 0, :ts)'
    );
    foreach (CMA_GAMES as $gid => $meta) {
        $seedGame->execute([
            ':id' => $gid,
            ':dn' => $meta['display_name'],
            ':sn' => $meta['station_name'],
            ':gr' => $meta['genre'],
            ':mx' => $meta['max_plausible_score'],
            ':ts' => $now,
        ]);
        $seedStats->execute([':id' => $gid, ':ts' => $now]);
    }

    $verSt = $pdo->prepare('SELECT meta_value FROM arcade_meta WHERE meta_key = :k LIMIT 1');
    $verSt->execute([':k' => 'schema_version']);
    $currentVer = (int) ($verSt->fetchColumn() ?: 0);
    if ($currentVer < 3) {
        // Retire gift_wrap softly without deleting any historical scores
        $pdo->prepare('UPDATE games SET active = 0 WHERE game_id = :gid')
            ->execute([':gid' => 'gift_wrap']);
        $pdo->prepare('INSERT OR REPLACE INTO arcade_meta (meta_key, meta_value, updated_at) VALUES (:k, :v, :ts)')
            ->execute([':k' => 'schema_version', ':v' => '3', ':ts' => $now]);
    }
}

function cma_int_range($val, int $min, int $max): ?int
{
    if (is_int($val)) {
        return ($val >= $min && $val <= $max) ? $val : null;
    }
    if (is_float($val) && is_finite($val) && floor($val) == $val) {
        $iv = (int) $val;
        return ($iv >= $min && $iv <= $max) ? $iv : null;
    }
    if (is_string($val) && preg_match('/^-?\d{1,12}$/', trim($val))) {
        $iv = (int) trim($val);
        return ($iv >= $min && $iv <= $max) ? $iv : null;
    }
    return null;
}

function cma_normalize_leet(string $s): string
{
    $map = [
        '0' => 'o',
        '1' => 'i',
        '3' => 'e',
        '4' => 'a',
        '5' => 's',
        '7' => 't',
        '@' => 'a',
        '$' => 's',
    ];
    $lower = strtolower($s);
    $mapped = strtr($lower, $map);
    return preg_replace('/[^a-z]/', '', $mapped) ?? '';
}

function cma_contains_profanity(string $name): bool
{
    $bannedSubstrings = [
        'fuck', 'fuk', 'fuq', 'fcuk', 'phuck', 'phuk', 'fvck',
        'shit', 'shyt', 'bullshit',
        'bitch', 'biatch', 'biotch',
        'asshole', 'azzhole', 'butthole',
        'cunt', 'kunt', 'cvnt',
        'cocksuck', 'dickhead', 'dikhead',
        'pussy', 'whore', 'skank', 'bastard', 'wanker', 'bollock', 'bellend', 'knobhead',
        'douche', 'faggot', 'fagot', 'nigger', 'nigga', 'niglet', 'niqqa',
        'chink', 'wetback', 'raghead', 'towelhead', 'tranny', 'shemale',
        'retard', 'hitler', 'gestapo', 'nazi',
        'porno', 'penis', 'vagina', 'scrotum', 'blowjob', 'handjob', 'rimjob', 'jerkoff', 'jackoff',
    ];

    $bannedTokens = [
        'ass', 'cum', 'fag', 'kike', 'spic', 'slut', 'twat', 'jizz', 'porn',
        'dick', 'cock', 'cawk', 'tits', 'tit', 'boob', 'clit', 'anus', 'piss',
        'sex', 'anal', 'rape', 'milf', 'thot',
    ];

    $collapsedAll = cma_normalize_leet($name);
    $dedupedAll = preg_replace('/(.)\1{2,}/', '$1$1', $collapsedAll) ?? $collapsedAll;
    $singleAll = preg_replace('/(.)\1+/', '$1', $collapsedAll) ?? $collapsedAll;

    foreach ($bannedSubstrings as $bad) {
        if (
            strpos($collapsedAll, $bad) !== false ||
            strpos($dedupedAll, $bad) !== false ||
            strpos($singleAll, $bad) !== false
        ) {
            return true;
        }
    }

    // Split on spaces, underscores, hyphens, apostrophes, digits, and CamelCase boundaries
    $split = preg_replace('/([a-z])([A-Z])/', '$1 $2', $name) ?? $name;
    $rawTokens = preg_split('/[\s_\-\'0-9]+/', $split) ?: [];
    foreach ($rawTokens as $tok) {
        if ($tok === '') {
            continue;
        }
        $norm = cma_normalize_leet($tok);
        $single = preg_replace('/(.)\1+/', '$1', $norm) ?? $norm;
        if (in_array($norm, $bannedTokens, true) || in_array($single, $bannedTokens, true)) {
            return true;
        }
    }

    return false;
}

/**
 * Validate & normalize an Elf Name.
 * Rules: 2-18 chars, starts/ends with letter or digit, allows letters, digits, spaces, _, -, '.
 */
function cma_validate_elf_name($raw): array
{
    if (!is_string($raw)) {
        return ['ok' => false, 'name' => '', 'key' => '', 'error' => 'Elf name is required.'];
    }
    $clean = trim((string) preg_replace('/\s+/', ' ', $raw));
    $len = strlen($clean);
    if ($len < 2 || $len > 18) {
        return ['ok' => false, 'name' => '', 'key' => '', 'error' => 'Elf name must be 2 to 18 characters.'];
    }
    if (!preg_match('/^[A-Za-z0-9](?:[A-Za-z0-9 _\'-]{0,16}[A-Za-z0-9])?$/', $clean)) {
        return ['ok' => false, 'name' => '', 'key' => '', 'error' => "Use letters, numbers, spaces, or _ - ' starting & ending with a letter/number."];
    }
    if (cma_contains_profanity($clean)) {
        return ['ok' => false, 'name' => '', 'key' => '', 'error' => 'Please choose a family-friendly North Pole elf name.'];
    }
    return [
        'ok' => true,
        'name' => $clean,
        'key' => strtolower($clean),
        'error' => null,
    ];
}

function cma_fetch_top(PDO $pdo, string $gameId, int $limit = 10): array
{
    $st = $pdo->prepare(
        'SELECT elf_name, elf_key, best_score, best_score_at, games_played, best_meta_json
         FROM player_game_stats
         WHERE game_id = :g AND best_score > 0
         ORDER BY best_score DESC, best_score_at ASC, player_id ASC
         LIMIT :lim'
    );
    $st->bindValue(':g', $gameId, PDO::PARAM_STR);
    $st->bindValue(':lim', $limit, PDO::PARAM_INT);
    $st->execute();

    $rows = [];
    $rank = 1;
    foreach ($st->fetchAll() as $r) {
        $meta = json_decode((string) $r['best_meta_json'], true);
        $rows[] = [
            'rank' => $rank++,
            'elf_name' => $r['elf_name'],
            'score' => (int) $r['best_score'],
            'timestamp' => (int) $r['best_score_at'],
            'games_played' => (int) $r['games_played'],
            'meta' => is_array($meta) ? $meta : [],
        ];
    }
    return $rows;
}

function cma_fetch_recent(PDO $pdo, string $gameId, int $limit = 10): array
{
    $st = $pdo->prepare(
        'SELECT elf_name, score, duration_sec, run_meta_json, created_at
         FROM scores
         WHERE game_id = :g
         ORDER BY created_at DESC, id DESC
         LIMIT :lim'
    );
    $st->bindValue(':g', $gameId, PDO::PARAM_STR);
    $st->bindValue(':lim', $limit, PDO::PARAM_INT);
    $st->execute();

    $rows = [];
    foreach ($st->fetchAll() as $r) {
        $meta = json_decode((string) $r['run_meta_json'], true);
        $rows[] = [
            'elf_name' => $r['elf_name'],
            'score' => (int) $r['score'],
            'duration_sec' => (int) $r['duration_sec'],
            'timestamp' => (int) $r['created_at'],
            'meta' => is_array($meta) ? $meta : [],
        ];
    }
    return $rows;
}

function cma_fetch_player_rank(PDO $pdo, string $gameId, ?string $elfKey): ?array
{
    if ($elfKey === null || $elfKey === '') {
        return null;
    }

    $st = $pdo->prepare(
        'SELECT player_id, elf_name, best_score, best_score_at, games_played
         FROM player_game_stats
         WHERE game_id = :g AND elf_key = :k AND best_score > 0
         LIMIT 1'
    );
    $st->execute([':g' => $gameId, ':k' => $elfKey]);
    $self = $st->fetch();
    if (!$self) {
        return null;
    }

    $betterSt = $pdo->prepare(
        'SELECT COUNT(*)
         FROM player_game_stats
         WHERE game_id = :g AND best_score > 0
           AND (
             best_score > :s
             OR (best_score = :s2 AND best_score_at < :ts)
             OR (best_score = :s3 AND best_score_at = :ts2 AND player_id < :pid)
           )'
    );
    $betterSt->execute([
        ':g' => $gameId,
        ':s' => (int) $self['best_score'],
        ':s2' => (int) $self['best_score'],
        ':ts' => (int) $self['best_score_at'],
        ':s3' => (int) $self['best_score'],
        ':ts2' => (int) $self['best_score_at'],
        ':pid' => (int) $self['player_id'],
    ]);
    $rank = (int) $betterSt->fetchColumn() + 1;

    $totalSt = $pdo->prepare('SELECT COUNT(*) FROM player_game_stats WHERE game_id = :g AND best_score > 0');
    $totalSt->execute([':g' => $gameId]);
    $totalPlayers = (int) $totalSt->fetchColumn();

    return [
        'rank' => $rank,
        'elf_name' => $self['elf_name'],
        'best_score' => (int) $self['best_score'],
        'games_played' => (int) $self['games_played'],
        'total_players' => $totalPlayers,
    ];
}

function cma_fetch_game_stats(PDO $pdo, string $gameId): array
{
    $st = $pdo->prepare('SELECT total_runs, total_score, highest_score, highest_elf_name, total_duration_sec FROM game_statistics WHERE game_id = :g');
    $st->execute([':g' => $gameId]);
    $row = $st->fetch() ?: [];

    $pCountSt = $pdo->prepare('SELECT COUNT(*) FROM player_game_stats WHERE game_id = :g AND best_score > 0');
    $pCountSt->execute([':g' => $gameId]);
    $totalPlayers = (int) $pCountSt->fetchColumn();

    return [
        'total_runs' => (int) ($row['total_runs'] ?? 0),
        'total_players' => $totalPlayers,
        'total_score' => (int) ($row['total_score'] ?? 0),
        'highest_score' => (int) ($row['highest_score'] ?? 0),
        'highest_elf_name' => (string) ($row['highest_elf_name'] ?? ''),
        'total_duration_sec' => (int) ($row['total_duration_sec'] ?? 0),
    ];
}
