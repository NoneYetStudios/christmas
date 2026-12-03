<?php
/**
 * GET api/leaderboard.php
 * - ?game=ornament_drop|sleigh_ride|christmas_tangle[&elf_name=...][&limit=10][&recent_limit=10]
 * - ?summary=1[&elf_name=...]
 */
require __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    cma_json(['ok' => false, 'error' => 'Method not allowed.'], 405);
}

$elfKey = null;
if (isset($_GET['elf_name']) && is_string($_GET['elf_name']) && trim($_GET['elf_name']) !== '') {
    $check = cma_validate_elf_name($_GET['elf_name']);
    if ($check['ok']) {
        $elfKey = $check['key'];
    }
}

$isSummary = isset($_GET['summary']) && $_GET['summary'] === '1';

try {
    $pdo = cma_db();

    if ($isSummary) {
        $gamesPayload = [];
        foreach (array_keys(CMA_GAMES) as $gid) {
            $gamesPayload[$gid] = [
                'top' => cma_fetch_top($pdo, $gid, 3),
                'recent' => cma_fetch_recent($pdo, $gid, 4),
                'player' => cma_fetch_player_rank($pdo, $gid, $elfKey),
                'stats' => cma_fetch_game_stats($pdo, $gid),
            ];
        }

        $recentSt = $pdo->query(
            'SELECT elf_name, game_id, score, duration_sec, created_at
             FROM scores
             ORDER BY created_at DESC, id DESC
             LIMIT 8'
        );
        $globalRecent = [];
        foreach ($recentSt->fetchAll() as $r) {
            $globalRecent[] = [
                'elf_name' => $r['elf_name'],
                'game' => $r['game_id'],
                'score' => (int) $r['score'],
                'duration_sec' => (int) $r['duration_sec'],
                'timestamp' => (int) $r['created_at'],
            ];
        }

        cma_json([
            'ok' => true,
            'games' => $gamesPayload,
            'global_recent' => $globalRecent,
        ]);
    }

    $game = isset($_GET['game']) && is_string($_GET['game']) ? trim($_GET['game']) : '';
    if (!array_key_exists($game, CMA_GAMES)) {
        cma_json(['ok' => false, 'error' => 'Unknown or missing game parameter.'], 422);
    }

    $limit = 10;
    if (isset($_GET['limit']) && is_string($_GET['limit']) && ctype_digit($_GET['limit'])) {
        $limit = max(1, min(25, (int) $_GET['limit']));
    }

    $recentLimit = 10;
    if (isset($_GET['recent_limit']) && is_string($_GET['recent_limit']) && ctype_digit($_GET['recent_limit'])) {
        $recentLimit = max(1, min(20, (int) $_GET['recent_limit']));
    }

    cma_json([
        'ok' => true,
        'game' => $game,
        'top' => cma_fetch_top($pdo, $game, $limit),
        'recent' => cma_fetch_recent($pdo, $game, $recentLimit),
        'player' => cma_fetch_player_rank($pdo, $game, $elfKey),
        'stats' => cma_fetch_game_stats($pdo, $game),
    ]);
} catch (Throwable $e) {
    cma_json(['ok' => false, 'error' => 'Could not load leaderboard data.'], 500);
}
