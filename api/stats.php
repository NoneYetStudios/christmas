<?php
/**
 * GET api/stats.php
 * Returns per-game aggregate statistics and North Pole combined-score leaders.
 */
require __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    cma_json(['ok' => false, 'error' => 'Method not allowed.'], 405);
}

try {
    $pdo = cma_db();

    $games = [];
    $totalRuns = 0;
    $totalScore = 0;
    foreach (CMA_GAMES as $gid => $meta) {
        $st = cma_fetch_game_stats($pdo, $gid);
        $totalRuns += $st['total_runs'];
        $totalScore += $st['total_score'];
        $games[$gid] = array_merge([
            'game_id' => $gid,
            'display_name' => $meta['display_name'],
            'station_name' => $meta['station_name'],
            'genre' => $meta['genre'],
        ], $st);
    }

    $totalPlayers = (int) $pdo->query('SELECT COUNT(*) FROM players WHERE total_submissions > 0')->fetchColumn();

    $leadersSt = $pdo->query(
        'SELECT elf_name, best_combined_score, total_submissions, last_seen_at
         FROM players
         WHERE best_combined_score > 0
         ORDER BY best_combined_score DESC, last_seen_at ASC, id ASC
         LIMIT 10'
    );
    $leaders = [];
    $rank = 1;
    foreach ($leadersSt->fetchAll() as $row) {
        $leaders[] = [
            'rank' => $rank++,
            'elf_name' => $row['elf_name'],
            'combined_score' => (int) $row['best_combined_score'],
            'total_submissions' => (int) $row['total_submissions'],
            'last_seen_at' => (int) $row['last_seen_at'],
        ];
    }

    cma_json([
        'ok' => true,
        'games' => $games,
        'overall_leaders' => $leaders,
        'totals' => [
            'total_runs' => $totalRuns,
            'total_players' => $totalPlayers,
            'total_score' => $totalScore,
        ],
    ]);
} catch (Throwable $e) {
    cma_json(['ok' => false, 'error' => 'Could not load arcade statistics.'], 500);
}
