# The Great Christmas Mini Arcade

Seasonal STF Arcade release for **christmas.stabthefinger.com**.

Players begin inside **Santa’s Workshop** (an interactive hub world that grows more festive locally as they earn Cheer) and can launch any of three holiday arcade games directly from the workshop stations or station cards:

1. **Decorating Station** → *The Great Ornament Drop* (`ornament-drop.html`)
2. **Delivery Station** → *The Great Sleigh Ride* (`sleigh-ride.html`)
3. **Electrical Station** → *The Great Christmas Tangle* (`christmas-tangle.html`)

## Deploying to JetHost (or Any Standard PHP Hosting)

No Node.js, npm, Composer, build step, or external database service is required.

### 1. Hosting Requirements
- **PHP 7.4+** (PHP 8.x recommended) with **`pdo_sqlite`** enabled (enabled by default on standard cPanel / JetHost PHP; verify in **Select PHP Version** if needed).
- **Apache / LiteSpeed** with `.htaccess` support (protects `data/`, `api/db.php`, and `.sqlite*` files).
- **Writable `data/` folder** (standard `0755` permissions allow PHP to create `data/christmas_arcade.sqlite` automatically on the first leaderboard request).

### 2. Files to Upload
Upload the entire contents of this directory to the document root for `christmas.stabthefinger.com` (for example via cPanel File Manager, SFTP, or Git):

- `index.html`, `ornament-drop.html`, `sleigh-ride.html`, `christmas-tangle.html`
- `.htaccess` (make sure hidden dotfiles are shown/uploaded!)
- `api/` (`db.php`, `leaderboard.php`, `submit_score.php`, `stats.php`, `.htaccess`)
- `assets/` (`favicon.svg`)
- `css/` (`theme.css`, `components.css`, `workshop.css`, `games.css`)
- `data/` (`.htaccess`, `.gitkeep` — **do not** upload local test `.sqlite*` files if you want a fresh production leaderboard)
- `js/` (`workshop.js`, `shared/*`, `games/*`)

### 3. Post-Upload Smoke Check
1. Visit `https://christmas.stabthefinger.com/` — enter an Elf Name and confirm the Workshop Hub loads cleanly.
2. Open `https://christmas.stabthefinger.com/api/leaderboard.php?summary=1` — should return `{"ok":true,...}` JSON and automatically initialize `data/christmas_arcade.sqlite`.
3. Verify `https://christmas.stabthefinger.com/data/christmas_arcade.sqlite` returns `403 Forbidden` (confirming `.htaccess` protection is active).

## Running Locally

From the project folder, start PHP’s built-in web server with SQLite enabled:

```pwsh
cd c:\dev\sites\stabthefinger\christmas
php -d extension=pdo_sqlite -d extension=sqlite3 -S 127.0.0.1:8080
```

Then open **http://127.0.0.1:8080/** in your browser.

## Project Structure
- `index.html` & `js/workshop.js` — Interactive Santa’s Workshop Hub (`STF Arcade` link in top-left)
- `ornament-drop.html` & `js/games/ornament-drop.js` — Physics arcade tree-decorating game
- `sleigh-ride.html` & `js/games/sleigh-ride.js` — Side-scrolling sleigh delivery action game
- `christmas-tangle.html` & `js/games/christmas-tangle.js` — Planar light-strand untangling puzzle
- `api/` — SQLite PDO leaderboard & statistics endpoints (`leaderboard.php`, `submit_score.php`, `stats.php`)
- `css/` — Shared festive theme, components, workshop, and game layouts
- `js/shared/` — Reusable framework modules (`config.js`, `storage.js`, `elf-name.js`, `audio.js`, `api.js`, `modal.js`, `leaderboard-ui.js`, `nav.js`, `fx.js`, `input.js`, `game-shell.js`)
