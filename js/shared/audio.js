import { loadProfile, updateSettings } from './storage.js';

/**
 * Festive Web Audio synthesizer with strict autoplay compliance.
 * AudioContext is created/resumed only after a user gesture.
 */

const PLAYLIST = [
  {
    title: 'Jingle Bells',
    notes: [
      [76, 0.26], [76, 0.26], [76, 0.52],
      [76, 0.26], [76, 0.26], [76, 0.52],
      [76, 0.26], [79, 0.26], [72, 0.39], [74, 0.13], [76, 0.78], [null, 0.16],
      [77, 0.26], [77, 0.26], [77, 0.39], [77, 0.13],
      [77, 0.26], [76, 0.26], [76, 0.26], [76, 0.13], [76, 0.13],
      [76, 0.26], [74, 0.26], [74, 0.26], [76, 0.26], [74, 0.52], [79, 0.52], [null, 0.16],
      [76, 0.26], [76, 0.26], [76, 0.52],
      [76, 0.26], [76, 0.26], [76, 0.52],
      [76, 0.26], [79, 0.26], [72, 0.39], [74, 0.13], [76, 0.78], [null, 0.16],
      [77, 0.26], [77, 0.26], [77, 0.39], [77, 0.13],
      [77, 0.26], [76, 0.26], [76, 0.26], [76, 0.13], [76, 0.13],
      [79, 0.26], [79, 0.26], [77, 0.26], [74, 0.26], [72, 0.78], [null, 0.55],
    ],
  },
  {
    title: 'Deck the Halls',
    notes: [
      [79, 0.51], [77, 0.17], [76, 0.34], [74, 0.34],
      [72, 0.34], [74, 0.34], [76, 0.34], [72, 0.34],
      [74, 0.17], [76, 0.17], [77, 0.17], [74, 0.17], [76, 0.51], [74, 0.17], [72, 0.34], [71, 0.34], [72, 0.68], [null, 0.22],
      [79, 0.51], [77, 0.17], [76, 0.34], [74, 0.34],
      [72, 0.34], [74, 0.34], [76, 0.34], [72, 0.34],
      [74, 0.17], [76, 0.17], [77, 0.17], [74, 0.17], [76, 0.51], [74, 0.17], [72, 0.34], [71, 0.34], [72, 0.72], [null, 0.55],
    ],
  },
  {
    title: 'Joy to the World',
    notes: [
      [84, 0.42], [83, 0.31], [81, 0.11], [79, 0.63], [77, 0.21], [76, 0.42], [74, 0.42], [72, 0.63], [null, 0.21],
      [79, 0.21], [81, 0.63], [81, 0.21], [83, 0.63], [83, 0.21], [84, 0.72], [null, 0.21],
      [84, 0.21], [84, 0.21], [83, 0.21], [81, 0.21], [79, 0.31], [79, 0.11], [77, 0.21], [76, 0.21],
      [84, 0.21], [84, 0.21], [83, 0.21], [81, 0.21], [79, 0.31], [79, 0.11], [77, 0.21], [76, 0.21],
      [76, 0.21], [76, 0.21], [76, 0.21], [76, 0.21], [76, 0.11], [77, 0.11], [79, 0.58],
      [77, 0.11], [76, 0.11], [74, 0.21], [74, 0.21], [74, 0.21], [74, 0.11], [76, 0.11], [77, 0.58],
      [76, 0.11], [74, 0.11], [72, 0.22], [84, 0.26], [81, 0.42], [79, 0.21], [77, 0.11], [76, 0.21], [77, 0.21], [76, 0.21], [74, 0.31], [72, 0.74], [null, 0.55],
    ],
  },
  {
    title: 'We Wish You a Merry Christmas',
    notes: [
      [67, 0.32], [72, 0.32], [72, 0.16], [74, 0.16], [72, 0.16], [71, 0.16],
      [69, 0.32], [69, 0.32], [69, 0.32], [74, 0.32],
      [74, 0.16], [76, 0.16], [74, 0.16], [72, 0.16], [71, 0.32], [67, 0.32],
      [67, 0.32], [76, 0.32], [76, 0.16], [77, 0.16], [76, 0.16], [74, 0.16],
      [72, 0.32], [69, 0.32], [67, 0.16], [67, 0.16], [69, 0.32], [74, 0.32],
      [71, 0.32], [72, 0.68], [null, 0.55],
    ],
  },
];

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class ChristmasAudioManager {
  constructor() {
    const profile = loadProfile();
    this.musicEnabled = profile.settings.musicEnabled !== false;
    this.sfxEnabled = profile.settings.sfxEnabled !== false;
    this.ctx = null;
    this.unlocked = false;
    this.musicTimer = null;
    this.nextNoteTime = 0;
    this.trackIndex = Math.floor(Math.random() * PLAYLIST.length);
    this.melodyIndex = 0;
    this.listeners = new Set();
    this._bindUnlockListeners();
  }

  _bindUnlockListeners() {
    const unlock = () => {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      if (this.musicEnabled && !this.musicTimer) {
        this._startMusicLoop();
      }
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._stopMusicLoop();
      } else if (this.unlocked && this.musicEnabled) {
        this._startMusicLoop();
      }
    });
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) {
      fn({ musicEnabled: this.musicEnabled, sfxEnabled: this.sfxEnabled });
    }
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    updateSettings({ musicEnabled: this.musicEnabled });
    if (this.musicEnabled) {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.unlocked = true;
      this._startMusicLoop();
    } else {
      this._stopMusicLoop();
    }
    this._emit();
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    updateSettings({ sfxEnabled: this.sfxEnabled });
    if (this.sfxEnabled) {
      this.unlocked = true;
      this.play('click');
    }
    this._emit();
    return this.sfxEnabled;
  }

  _startMusicLoop() {
    if (this.musicTimer || !this.musicEnabled || !this.unlocked || document.hidden) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    this.nextNoteTime = ctx.currentTime + 0.08;

    const schedule = () => {
      if (!this.musicEnabled || document.hidden) {
        this._stopMusicLoop();
        return;
      }
      if (ctx.state !== 'running') return;
      if (this.nextNoteTime < ctx.currentTime) {
        this.nextNoteTime = ctx.currentTime + 0.02;
      }
      while (this.nextNoteTime < ctx.currentTime + 0.16) {
        const track = PLAYLIST[this.trackIndex % PLAYLIST.length];
        const [midi, dur] = track.notes[this.melodyIndex];
        this.melodyIndex += 1;
        if (this.melodyIndex >= track.notes.length) {
          this.melodyIndex = 0;
          this.trackIndex = (this.trackIndex + 1) % PLAYLIST.length;
        }
        if (midi !== null) {
          this._playMusicNote(midiToFreq(midi), dur * 0.88, this.nextNoteTime);
        }
        this.nextNoteTime += dur;
      }
    };

    this.musicTimer = window.setInterval(schedule, 40);
  }

  _stopMusicLoop() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  _playMusicNote(freq, dur, startTime = null) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = startTime ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.032, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  _tone({ freq = 440, freqEnd = null, dur = 0.14, type = 'sine', vol = 0.12, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxEnabled) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  play(name, opts = {}) {
    if (!this.sfxEnabled) return;
    switch (name) {
      case 'click':
        this._tone({ freq: 620, freqEnd: 820, dur: 0.07, type: 'triangle', vol: 0.09 });
        break;
      case 'modal':
        this._tone({ freq: 523, dur: 0.08, type: 'sine', vol: 0.08 });
        this._tone({ freq: 659, dur: 0.1, type: 'sine', vol: 0.08, delay: 0.05 });
        break;
      case 'unlock':
        [523, 659, 784, 1046].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.11, delay: i * 0.07 });
        });
        break;
      case 'ornamentPlace':
        this._tone({ freq: 540 + (opts.combo || 0) * 35, freqEnd: 780 + (opts.combo || 0) * 40, dur: 0.13, type: 'triangle', vol: 0.13 });
        break;
      case 'ornamentGold':
        [784, 988, 1175].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.12, delay: i * 0.055 });
        });
        break;
      case 'ornamentMiss':
        this._tone({ freq: 300, freqEnd: 110, dur: 0.24, type: 'sawtooth', vol: 0.11 });
        break;
      case 'treeCreak':
        this._tone({ freq: 165, freqEnd: 120, dur: 0.12, type: 'triangle', vol: 0.09 });
        break;
      case 'milestone':
        [587, 740, 880, 1175].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.13, delay: i * 0.065 });
        });
        break;
      case 'presentDrop':
        this._tone({ freq: 660, freqEnd: 440, dur: 0.1, type: 'sine', vol: 0.09 });
        break;
      case 'coalDrop':
        this._tone({ freq: 240, freqEnd: 140, dur: 0.11, type: 'triangle', vol: 0.1 });
        break;
      case 'niceHit':
      case 'naughtyHit':
        this._tone({ freq: 523, dur: 0.09, type: 'triangle', vol: 0.11 });
        this._tone({ freq: 784, dur: 0.13, type: 'triangle', vol: 0.12, delay: 0.06 });
        break;
      case 'perfectHit':
        [659, 880, 1046].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.12, delay: i * 0.045 });
        });
        break;
      case 'wrongHit':
        this._tone({ freq: 210, freqEnd: 120, dur: 0.22, type: 'sawtooth', vol: 0.12 });
        break;
      case 'roofBump':
        this._tone({ freq: 150, freqEnd: 95, dur: 0.1, type: 'square', vol: 0.07 });
        break;
      case 'nodeGrab':
        this._tone({ freq: 480, dur: 0.05, type: 'sine', vol: 0.08 });
        break;
      case 'nodeDrop':
        this._tone({ freq: 390, dur: 0.06, type: 'triangle', vol: 0.07 });
        break;
      case 'crossingDrop':
        this._tone({ freq: 580 + Math.min(8, opts.step || 0) * 55, dur: 0.09, type: 'sine', vol: 0.1 });
        break;
      case 'puzzleSolved':
        [523, 659, 784, 1046, 1318].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.12, delay: i * 0.06 });
        });
        break;
      case 'paperSnip':
        this._tone({ freq: 920, freqEnd: 1380, dur: 0.08, type: 'triangle', vol: 0.09 });
        break;
      case 'paperFold':
        this._tone({ freq: 340, freqEnd: 510, dur: 0.09, type: 'sine', vol: 0.09 });
        break;
      case 'tapeSnap':
        this._tone({ freq: 720, freqEnd: 960, dur: 0.06, type: 'square', vol: 0.05 });
        this._tone({ freq: 1080, dur: 0.07, type: 'sine', vol: 0.08, delay: 0.04 });
        break;
      case 'ribbonTie':
        [587, 740, 880, 1175].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.11, delay: i * 0.045 });
        });
        break;
      case 'frostSquirt':
        this._tone({ freq: 420, freqEnd: 640, dur: 0.09, type: 'sine', vol: 0.09 });
        break;
      case 'sprinklePop':
        this._tone({ freq: 880, dur: 0.045, type: 'triangle', vol: 0.08 });
        this._tone({ freq: 1120, dur: 0.05, type: 'triangle', vol: 0.07, delay: 0.03 });
        break;
      case 'orderServe':
        [659, 784, 988, 1318].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.13, type: 'triangle', vol: 0.11, delay: i * 0.045 });
        });
        break;
      case 'blockMove':
        this._tone({ freq: 320, dur: 0.035, type: 'triangle', vol: 0.05 });
        break;
      case 'blockRotate':
        this._tone({ freq: 480, freqEnd: 620, dur: 0.055, type: 'sine', vol: 0.07 });
        break;
      case 'blockLock':
        this._tone({ freq: 210, freqEnd: 150, dur: 0.07, type: 'triangle', vol: 0.08 });
        break;
      case 'lineClear':
        [523, 659, 784, 1046].slice(0, Math.max(2, Math.min(4, opts.lines || 2))).forEach((f, i) => {
          this._tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.11, delay: i * 0.045 });
        });
        break;
      case 'specialClear':
        [587, 784, 988, 1175, 1568].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.12, delay: i * 0.05 });
        });
        break;
      case 'lassoThrow':
        this._tone({ freq: 380, freqEnd: 760, dur: 0.11, type: 'triangle', vol: 0.09 });
        break;
      case 'lassoCatch':
        this._tone({ freq: 587, dur: 0.07, type: 'triangle', vol: 0.11 });
        this._tone({ freq: 880, dur: 0.1, type: 'sine', vol: 0.11, delay: 0.045 });
        break;
      case 'reindeerCapture': {
        const pitch = Math.min(8, opts.combo || 0) * 45;
        this._tone({ freq: 659 + pitch, dur: 0.09, type: 'triangle', vol: 0.11 });
        this._tone({ freq: 988 + pitch, dur: 0.14, type: 'sine', vol: 0.12, delay: 0.05 });
        break;
      }
      case 'whistleDash':
        this._tone({ freq: 920, freqEnd: 1380, dur: 0.12, type: 'sine', vol: 0.09 });
        this._tone({ freq: 1180, freqEnd: 1560, dur: 0.09, type: 'sine', vol: 0.08, delay: 0.06 });
        break;
      case 'stampede':
        this._tone({ freq: 155, freqEnd: 95, dur: 0.11, type: 'triangle', vol: 0.1 });
        this._tone({ freq: 135, freqEnd: 85, dur: 0.12, type: 'triangle', vol: 0.09, delay: 0.07 });
        break;
      case 'fenceBreak':
        this._tone({ freq: 320, freqEnd: 120, dur: 0.14, type: 'sawtooth', vol: 0.1 });
        break;
      case 'treatDrop':
        this._tone({ freq: 523, dur: 0.08, type: 'sine', vol: 0.09 });
        this._tone({ freq: 784, dur: 0.11, type: 'sine', vol: 0.1, delay: 0.05 });
        break;
      case 'highScore':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.13, delay: i * 0.075 });
        });
        break;
      case 'gameOver':
        [392, 349, 311, 261].forEach((f, i) => {
          this._tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.11, delay: i * 0.1 });
        });
        break;
      default:
        this._tone({ freq: 520, dur: 0.08 });
    }
  }
}

export const AudioManager = new ChristmasAudioManager();
