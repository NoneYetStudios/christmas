# 🎄 The Great Christmas Mini Arcade

A festive STF Arcade seasonal event where players help prepare Santa's Workshop for Christmas through three unique holiday mini-games, shared workshop progression, and SQLite-powered leaderboards.

Live Site: https://christmas.stabthefinger.com

---

## 🎁 Welcome to Santa's Workshop

Players begin as an elf in Santa's Workshop and earn **Christmas Cheer** by completing challenges across three distinct arcade experiences.

As Cheer is earned, the workshop becomes increasingly festive with unlockable decorations, upgrades, and visual enhancements stored locally in the browser.

Choose your station:

### 🎄 Decorating Station
**The Great Ornament Drop**

Hang ornaments, candy canes, and festive stars on a swaying Christmas tree without tipping it over.

- Physics arcade gameplay
- Combo scoring
- Tree stability management
- Mobile and desktop support

---

### 🛷 Delivery Station
**The Great Sleigh Ride**

Pilot Santa's sleigh across snowy rooftops.

Deliver Presents to Nice homes and Coal to Naughty homes while maintaining streaks and perfect chimney accuracy.

- Fast-paced arcade action
- Combo multipliers
- Increasing weather difficulty
- Mobile and desktop support

---

### 💡 Electrical Station
**The Great Christmas Tangle**

Untangle crossed strands of holiday lights and illuminate Santa's Workshop.

- Puzzle gameplay
- Progressive difficulty
- Speed and efficiency scoring
- Mobile and desktop support

---

## ✨ Features

- Interactive Santa's Workshop hub
- Three complete holiday mini-games
- SQLite-powered leaderboards
- Shared Christmas Cheer progression system
- Local workshop upgrades and unlocks
- Elf identity system
- Mobile-friendly gameplay
- Keyboard, mouse, and touch support
- Festive audio and visual effects
- No accounts required

---

## 🚀 Deployment

The Great Christmas Mini Arcade is designed for standard PHP hosting.

Requirements:

- PHP 7.4+ (PHP 8.x recommended)
- PDO SQLite enabled
- Apache or LiteSpeed
- Writable data folder for SQLite database creation

No build process required.

No Node.js required.

No npm required.

No external database server required.

Simply upload the project files to the document root of:

```text
christmas.stabthefinger.com
```

The leaderboard database will automatically initialize on first use.

---

## 💻 Local Development

Start PHP's built-in server:

```bash
php -S 127.0.0.1:8080
```

Then browse to:

```text
http://127.0.0.1:8080
```

---

## 🏆 Leaderboards

Each game maintains its own leaderboard:

- The Great Ornament Drop
- The Great Sleigh Ride
- The Great Christmas Tangle

Scores are stored in SQLite and displayed throughout the workshop experience.

---

## 📁 Project Overview

### Hub

- Santa's Workshop
- Interactive station navigation
- Local progression and unlocks

### Games

- The Great Ornament Drop
- The Great Sleigh Ride
- The Great Christmas Tangle

### Backend

- PHP
- SQLite
- REST-style leaderboard APIs

### Frontend

- HTML
- CSS
- Vanilla JavaScript

---

## 🎮 STF Arcade

The Great Christmas Mini Arcade is part of the STF Arcade collection.

Visit STF Arcade to discover additional games, seasonal events, and arcade experiments.

---

## License

MIT License © 2026 Anthony Moore / None Yet Studios

Part of the STF Arcade collection.
