<?php
/**
 * POST api/submit_score.php
 * Body: {"game":"ornament_drop","elf_name":"JingleBeard","score":4200,"duration_sec":78,"run_id":"...","meta":{...}}
 */
require __DIR__ . '/db.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Allow: POST');
    cma_json(['ok' => false, 'error' => 'Method not allowed.'], 405);
}

$raw = file_get_contents('php://input', false, null, 0, 8192);
$in = [];
if ($raw !== false && $raw !== '') {
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        $in = $decoded;
    }
}
if (!$in && !empty($_POST)) {
    $in = $_POST;
}

$game = is_string($in['game'] ?? null) ? trim($in['game']) : '';
if (!array_key_exists($game, CMA_GAMES)) {
    cma_json(['ok' => false, 'error' => 'Unknown game identifier.'], 422);
}

$nameCheck = cma_validate_elf_name($in['elf_name'] ?? ($in['player_name'] ?? null));
if (!$nameCheck['ok']) {
    cma_json(['ok' => false, 'error' => $nameCheck['error']], 422);
}
$elfName = $nameCheck['name'];
$elfKey = $nameCheck['key'];

$maxPlausible = (int) CMA_GAMES[$game]['max_plausible_score'];
$score = cma_int_range($in['score'] ?? null, 1, $maxPlausible);
if ($score === null) {
    cma_json(['ok' => false, 'error' => 'Score must be a positive whole number within plausible limits.'], 422);
}

$durationSec = cma_int_range($in['duration_sec'] ?? ($in['duration'] ?? 15), 1, 7200);
if ($durationSec === null) {
    cma_json(['ok' => false, 'error' => 'Run duration is out of range.'], 422);
}

$runIdRaw = $in['run_id'] ?? '';
$runId = is_string($runIdRaw) ? preg_replace('/[^A-Za-z0-9_-]/', '', substr($runIdRaw, 0, 48)) : '';

$metaRaw = is_array($in['meta'] ?? null) ? $in['meta'] : [];
$cleanMeta = [];

if ($game === 'ornament_drop') {
    $ornaments = cma_int_range($metaRaw['ornaments'] ?? 0, 0, 400);
    $maxCombo = cma_int_range($metaRaw['max_combo'] ?? 0, 0, 400);
    $milestones = cma_int_range($metaRaw['milestones'] ?? 0, 0, 60);
    $balanced = cma_int_range($metaRaw['balanced'] ?? 0, 0, 400);
    if ($ornaments === null || $maxCombo === null || $milestones === null || $balanced === null) {
        cma_json(['ok' => false, 'error' => 'Invalid Ornament Drop run metadata.'], 422);
    }
    $cap = max(5000, $ornaments * 2500 + $milestones * 1500 + 5000);
    if ($score > $cap || $score > $durationSec * 3000 + 6000) {
        cma_json(['ok' => false, 'error' => 'Submitted Ornament Drop score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'ornaments' => $ornaments,
        'max_combo' => $maxCombo,
        'milestones' => $milestones,
        'balanced' => $balanced,
    ];
} elseif ($game === 'sleigh_ride') {
    $deliveries = cma_int_range($metaRaw['deliveries'] ?? 0, 0, 600);
    $perfects = cma_int_range($metaRaw['perfects'] ?? 0, 0, 600);
    $maxCombo = cma_int_range($metaRaw['max_combo'] ?? 0, 0, 600);
    $wave = cma_int_range($metaRaw['wave'] ?? 1, 1, 100);
    if ($deliveries === null || $perfects === null || $maxCombo === null || $wave === null || $perfects > $deliveries) {
        cma_json(['ok' => false, 'error' => 'Invalid Sleigh Ride run metadata.'], 422);
    }
    $cap = max(5000, $deliveries * 2500 + $perfects * 2500 + 6000);
    if ($score > $cap || $score > $durationSec * 4500 + 8000) {
        cma_json(['ok' => false, 'error' => 'Submitted Sleigh Ride score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'deliveries' => $deliveries,
        'perfects' => $perfects,
        'max_combo' => $maxCombo,
        'wave' => $wave,
    ];
} elseif ($game === 'christmas_tangle') {
    $levels = cma_int_range($metaRaw['levels'] ?? 0, 0, 100);
    $moves = cma_int_range($metaRaw['moves'] ?? 0, 0, 6000);
    $bestLevel = cma_int_range($metaRaw['best_level'] ?? 1, 1, 100);
    if ($levels === null || $moves === null || $bestLevel === null) {
        cma_json(['ok' => false, 'error' => 'Invalid Christmas Tangle run metadata.'], 422);
    }
    $cap = max(5000, $levels * 9000 + 6000);
    if ($score > $cap || $score > $durationSec * 4500 + 8000) {
        cma_json(['ok' => false, 'error' => 'Submitted Christmas Tangle score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'levels' => $levels,
        'moves' => $moves,
        'best_level' => $bestLevel,
    ];
} elseif ($game === 'reindeer_roundup') {
    $captured = cma_int_range($metaRaw['captured'] ?? 0, 0, 1000);
    $rounds = cma_int_range($metaRaw['rounds'] ?? 0, 0, 100);
    $maxCombo = cma_int_range($metaRaw['max_combo'] ?? 0, 0, 250);
    $namedCaptured = cma_int_range($metaRaw['named_captured'] ?? 0, 0, 500);
    if ($captured === null || $rounds === null || $maxCombo === null || $namedCaptured === null || $namedCaptured > $captured) {
        cma_json(['ok' => false, 'error' => 'Invalid Reindeer Roundup run metadata.'], 422);
    }
    $cap = max(8000, $captured * 1800 + $rounds * 2800 + $namedCaptured * 1200 + 8000);
    if ($score > $cap || $score > $durationSec * 4500 + 8000) {
        cma_json(['ok' => false, 'error' => 'Submitted Reindeer Roundup score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'captured' => $captured,
        'rounds' => $rounds,
        'max_combo' => $maxCombo,
        'named_captured' => $namedCaptured,
    ];
} elseif ($game === 'cookie_rush') {
    $orders = cma_int_range($metaRaw['orders'] ?? 0, 0, 400);
    $perfects = cma_int_range($metaRaw['perfects'] ?? 0, 0, 400);
    $maxCombo = cma_int_range($metaRaw['max_combo'] ?? 0, 0, 400);
    $level = cma_int_range($metaRaw['level'] ?? 1, 1, 100);
    if ($orders === null || $perfects === null || $maxCombo === null || $level === null || $perfects > $orders) {
        cma_json(['ok' => false, 'error' => 'Invalid Cookie Rush run metadata.'], 422);
    }
    $cap = max(6000, $orders * 3000 + $perfects * 1500 + 6000);
    if ($score > $cap || $score > $durationSec * 4500 + 8000) {
        cma_json(['ok' => false, 'error' => 'Submitted Cookie Rush score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'orders' => $orders,
        'perfects' => $perfects,
        'max_combo' => $maxCombo,
        'level' => $level,
    ];
} elseif ($game === 'present_stack') {
    $lines = cma_int_range($metaRaw['lines'] ?? 0, 0, 1000);
    $pieces = cma_int_range($metaRaw['pieces'] ?? 0, 0, 3000);
    $maxCombo = cma_int_range($metaRaw['max_combo'] ?? 0, 0, 200);
    $level = cma_int_range($metaRaw['level'] ?? 1, 1, 100);
    $specials = cma_int_range($metaRaw['specials'] ?? 0, 0, 200);
    if ($lines === null || $pieces === null || $maxCombo === null || $level === null || $specials === null) {
        cma_json(['ok' => false, 'error' => 'Invalid Present Stack run metadata.'], 422);
    }
    $cap = max(6000, $lines * 3500 + $pieces * 450 + $specials * 1500 + 6000);
    if ($score > $cap || $score > $durationSec * 4500 + 8000) {
        cma_json(['ok' => false, 'error' => 'Submitted Present Stack score failed plausibility validation.'], 422);
    }
    $cleanMeta = [
        'lines' => $lines,
        'pieces' => $pieces,
        'max_combo' => $maxCombo,
        'level' => $level,
        'specials' => $specials,
    ];
}

$metaJson = json_encode($cleanMeta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($metaJson === false || strlen($metaJson) > 512) {
    $metaJson = '{}';
}

$now = time();
$subHash = hash('sha256', $elfKey . '|' . $game . '|' . $score . '|' . $durationSec . '|' . $runId);

try {
    $pdo = cma_db();

    // Check duplicate submission BEFORE updating rate limit so accidental double-clicks are harmless
    $dupSt = $pdo->prepare(
        'SELECT id FROM scores
         WHERE elf_key = :k AND game_id = :g
           AND (
             (submission_hash = :h AND created_at >= :t120)
             OR (score = :s AND duration_sec = :d AND created_at >= :t15)
           )
         LIMIT 1'
    );
    $dupSt->execute([
        ':k' => $elfKey,
        ':g' => $game,
        ':h' => $subHash,
        ':t120' => $now - 120,
        ':s' => $score,
        ':d' => $durationSec,
        ':t15' => $now - 15,
    ]);
    if ($dupSt->fetch()) {
        $playerRank = cma_fetch_player_rank($pdo, $game, $elfKey);
        cma_json([
            'ok' => true,
            'status' => 'duplicate',
            'is_new_best' => false,
            'game' => $game,
            'elf_name' => $elfName,
            'score' => $score,
            'personal_best' => $playerRank ? $playerRank['best_score'] : $score,
            'player' => $playerRank,
            'top' => cma_fetch_top($pdo, $game, 10),
            'recent' => cma_fetch_recent($pdo, $game, 10),
        ]);
    }

    // Per-IP rate limit check
    $ipHash = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . '|christmas_arcade_v1');
    $pdo->exec('DELETE FROM rate_limits WHERE window_start_at < ' . ($now - 7200));

    $rlSt = $pdo->prepare('SELECT last_submit_at, window_start_at, window_count FROM rate_limits WHERE ip_hash = :h');
    $rlSt->execute([':h' => $ipHash]);
    $rl = $rlSt->fetch();
    if ($rl) {
        $lastAt = (int) $rl['last_submit_at'];
        $winStart = (int) $rl['window_start_at'];
        $winCount = (int) $rl['window_count'];
        if (($now - $lastAt) < CMA_MIN_SUBMIT_GAP) {
            cma_json(['ok' => false, 'error' => 'Easy there, speedy elf! Wait a few seconds between submissions.'], 429);
        }
        if (($now - $winStart) <= CMA_WINDOW_SECONDS && $winCount >= CMA_WINDOW_MAX_SUBMITS) {
            cma_json(['ok' => false, 'error' => 'Too many submissions in a short time. Please take a cocoa break and try again soon.'], 429);
        }
        $nextWinStart = (($now - $winStart) > CMA_WINDOW_SECONDS) ? $now : $winStart;
        $nextWinCount = (($now - $winStart) > CMA_WINDOW_SECONDS) ? 1 : ($winCount + 1);
    } else {
        $nextWinStart = $now;
        $nextWinCount = 1;
    }

    $pdo->beginTransaction();

    $pdo->prepare(
        'INSERT OR REPLACE INTO rate_limits (ip_hash, last_submit_at, window_start_at, window_count)
         VALUES (:h, :last, :ws, :wc)'
    )->execute([
        ':h' => $ipHash,
        ':last' => $now,
        ':ws' => $nextWinStart,
        ':wc' => $nextWinCount,
    ]);

    // Upsert player
    $pSt = $pdo->prepare('SELECT id FROM players WHERE elf_key = :k LIMIT 1');
    $pSt->execute([':k' => $elfKey]);
    $pRow = $pSt->fetch();
    if ($pRow) {
        $playerId = (int) $pRow['id'];
        $pdo->prepare(
            'UPDATE players
             SET elf_name = :n,
                 last_seen_at = :ts,
                 total_submissions = total_submissions + 1,
                 total_score_earned = total_score_earned + :sc
             WHERE id = :id'
        )->execute([
            ':n' => $elfName,
            ':ts' => $now,
            ':sc' => $score,
            ':id' => $playerId,
        ]);
    } else {
        $pdo->prepare(
            'INSERT INTO players (elf_name, elf_key, first_seen_at, last_seen_at, total_submissions, total_score_earned, best_combined_score, meta_json)
             VALUES (:n, :k, :ts, :ts2, 1, :sc, 0, \'{}\')'
        )->execute([
            ':n' => $elfName,
            ':k' => $elfKey,
            ':ts' => $now,
            ':ts2' => $now,
            ':sc' => $score,
        ]);
        $playerId = (int) $pdo->lastInsertId();
    }

    // Insert run into scores history
    $pdo->prepare(
        'INSERT INTO scores (player_id, elf_name, elf_key, game_id, score, duration_sec, run_meta_json, submission_hash, created_at)
         VALUES (:pid, :n, :k, :g, :sc, :dur, :meta, :hash, :ts)'
    )->execute([
        ':pid' => $playerId,
        ':n' => $elfName,
        ':k' => $elfKey,
        ':g' => $game,
        ':sc' => $score,
        ':dur' => $durationSec,
        ':meta' => $metaJson,
        ':hash' => $subHash,
        ':ts' => $now,
    ]);

    // Upsert player_game_stats
    $pgsSt = $pdo->prepare(
        'SELECT best_score FROM player_game_stats WHERE player_id = :pid AND game_id = :g LIMIT 1'
    );
    $pgsSt->execute([':pid' => $playerId, ':g' => $game]);
    $existingPgs = $pgsSt->fetch();

    $isNewBest = false;
    if (!$existingPgs) {
        $isNewBest = true;
        $personalBest = $score;
        $pdo->prepare(
            'INSERT INTO player_game_stats (
                player_id, elf_name, elf_key, game_id,
                best_score, best_score_at, best_meta_json,
                games_played, total_score, total_duration_sec, last_score, last_played_at
             ) VALUES (:pid, :n, :k, :g, :bs, :bsa, :bmeta, 1, :ts, :td, :ls, :lpa)'
        )->execute([
            ':pid' => $playerId,
            ':n' => $elfName,
            ':k' => $elfKey,
            ':g' => $game,
            ':bs' => $score,
            ':bsa' => $now,
            ':bmeta' => $metaJson,
            ':ts' => $score,
            ':td' => $durationSec,
            ':ls' => $score,
            ':lpa' => $now,
        ]);
    } else {
        $prevBest = (int) $existingPgs['best_score'];
        if ($score > $prevBest) {
            $isNewBest = true;
            $personalBest = $score;
            $pdo->prepare(
                'UPDATE player_game_stats
                 SET elf_name = :n,
                     best_score = :bs,
                     best_score_at = :bsa,
                     best_meta_json = :bmeta,
                     games_played = games_played + 1,
                     total_score = total_score + :sc,
                     total_duration_sec = total_duration_sec + :dur,
                     last_score = :ls,
                     last_played_at = :lpa
                 WHERE player_id = :pid AND game_id = :g'
            )->execute([
                ':n' => $elfName,
                ':bs' => $score,
                ':bsa' => $now,
                ':bmeta' => $metaJson,
                ':sc' => $score,
                ':dur' => $durationSec,
                ':ls' => $score,
                ':lpa' => $now,
                ':pid' => $playerId,
                ':g' => $game,
            ]);
        } else {
            $personalBest = $prevBest;
            $pdo->prepare(
                'UPDATE player_game_stats
                 SET elf_name = :n,
                     games_played = games_played + 1,
                     total_score = total_score + :sc,
                     total_duration_sec = total_duration_sec + :dur,
                     last_score = :ls,
                     last_played_at = :lpa
                 WHERE player_id = :pid AND game_id = :g'
            )->execute([
                ':n' => $elfName,
                ':sc' => $score,
                ':dur' => $durationSec,
                ':ls' => $score,
                ':lpa' => $now,
                ':pid' => $playerId,
                ':g' => $game,
            ]);
        }
    }

    // Recompute combined best score across all active games for this player
    $combSt = $pdo->prepare(
        'SELECT COALESCE(SUM(pgs.best_score), 0)
         FROM player_game_stats pgs
         JOIN games g ON g.game_id = pgs.game_id
         WHERE pgs.player_id = :pid AND g.active = 1'
    );
    $combSt->execute([':pid' => $playerId]);
    $combinedBest = (int) $combSt->fetchColumn();
    $pdo->prepare('UPDATE players SET best_combined_score = :cb WHERE id = :pid')
        ->execute([':cb' => $combinedBest, ':pid' => $playerId]);

    // Update aggregate game_statistics
    $gsSt = $pdo->prepare('SELECT highest_score FROM game_statistics WHERE game_id = :g');
    $gsSt->execute([':g' => $game]);
    $currHigh = (int) ($gsSt->fetchColumn() ?: 0);
    if ($score > $currHigh) {
        $pdo->prepare(
            'UPDATE game_statistics
             SET total_runs = total_runs + 1,
                 total_score = total_score + :sc,
                 highest_score = :hs,
                 highest_elf_name = :hn,
                 total_duration_sec = total_duration_sec + :dur,
                 updated_at = :ts
             WHERE game_id = :g'
        )->execute([
            ':sc' => $score,
            ':hs' => $score,
            ':hn' => $elfName,
            ':dur' => $durationSec,
            ':ts' => $now,
            ':g' => $game,
        ]);
    } else {
        $pdo->prepare(
            'UPDATE game_statistics
             SET total_runs = total_runs + 1,
                 total_score = total_score + :sc,
                 total_duration_sec = total_duration_sec + :dur,
                 updated_at = :ts
             WHERE game_id = :g'
        )->execute([
            ':sc' => $score,
            ':dur' => $durationSec,
            ':ts' => $now,
            ':g' => $game,
        ]);
    }

    // Prune older run logs per game beyond retention cap
    $prune = $pdo->prepare(
        'DELETE FROM scores
         WHERE game_id = :g
           AND id NOT IN (
             SELECT id FROM scores
             WHERE game_id = :g2
             ORDER BY created_at DESC, id DESC
             LIMIT :lim
           )'
    );
    $prune->bindValue(':g', $game, PDO::PARAM_STR);
    $prune->bindValue(':g2', $game, PDO::PARAM_STR);
    $prune->bindValue(':lim', CMA_MAX_HISTORY_PER_GAME, PDO::PARAM_INT);
    $prune->execute();

    $pdo->commit();

    $playerRank = cma_fetch_player_rank($pdo, $game, $elfKey);
    cma_json([
        'ok' => true,
        'status' => $isNewBest ? 'new_best' : 'recorded',
        'is_new_best' => $isNewBest,
        'game' => $game,
        'elf_name' => $elfName,
        'score' => $score,
        'personal_best' => $personalBest,
        'player' => $playerRank,
        'top' => cma_fetch_top($pdo, $game, 10),
        'recent' => cma_fetch_recent($pdo, $game, 10),
    ]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    cma_json(['ok' => false, 'error' => 'Could not save your score right now. Please try again.'], 500);
}
