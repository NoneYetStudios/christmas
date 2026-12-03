/**
 * Shared animation, particle, floating popup, toast, and math helpers.
 */

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateRunId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `run_${Date.now().toString(36)}_${rand}`;
}

export function formatScore(n) {
  return Math.max(0, Math.floor(Number(n) || 0)).toLocaleString('en-US');
}

export function formatRelativeTime(unixSec) {
  if (!unixSec) return '';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - Number(unixSec));
  if (diff < 45) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Ambient background snowfall canvas controller.
 */
export function initSnowfall(canvas, { density = 65, speed = 1 } = {}) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = window.innerWidth;
  let h = window.innerHeight;
  const flakes = [];

  function resetSize() {
    w = window.innerWidth;
    h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeFlake(randomY = true) {
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -10,
      r: randRange(1.2, 3.6),
      vy: randRange(18, 48) * speed,
      vx: randRange(-12, 14),
      phase: Math.random() * Math.PI * 2,
      alpha: randRange(0.28, 0.78),
    };
  }

  resetSize();
  const count = reducedMotion ? Math.min(25, density) : density;
  for (let i = 0; i < count; i++) flakes.push(makeFlake(true));

  function drawStatic() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      ctx.fillStyle = `rgba(255, 252, 244, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (reducedMotion) {
    drawStatic();
    window.addEventListener('resize', resetSize);
    return () => window.removeEventListener('resize', resetSize);
  }

  let rafId = 0;
  let last = performance.now();

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.phase += dt * 1.4;
      f.x += (f.vx + Math.sin(f.phase) * 14) * dt;
      f.y += f.vy * dt;
      if (f.y > h + 10) {
        f.y = -8;
        f.x = Math.random() * w;
      }
      if (f.x < -10) f.x = w + 8;
      if (f.x > w + 10) f.x = -8;
      ctx.fillStyle = `rgba(255, 252, 244, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  window.addEventListener('resize', resetSize);
  rafId = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resetSize);
  };
}

/**
 * Reusable canvas particle burst system.
 */
export class ParticleSystem {
  constructor() {
    this.items = [];
  }

  burst(x, y, {
    count = 16,
    colors = ['#f7c948', '#ef4444', '#4ade80', '#ffffff'],
    speedMin = 40,
    speedMax = 180,
    gravity = 240,
    lifeMin = 0.45,
    lifeMax = 0.95,
    sizeMin = 2.5,
    sizeMax = 6,
    shape = 'circle',
  } = {}) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(speedMin, speedMax);
      const life = randRange(lifeMin, lifeMax);
      this.items.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        gravity,
        life,
        maxLife: life,
        size: randRange(sizeMin, sizeMax),
        color: colors[i % colors.length],
        shape,
        rot: Math.random() * Math.PI * 2,
        vrot: randRange(-6, 6),
      });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  draw(ctx) {
    for (const p of this.items) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'rect') {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

/**
 * Reusable canvas floating score/status popups.
 */
export class FloatingTextSystem {
  constructor() {
    this.items = [];
  }

  add(x, y, text, { color = '#fde68a', size = 18, life = 1.05, vy = -46 } = {}) {
    this.items.push({ x, y, text, color, size, life, maxLife: life, vy });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.97;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.items) {
      const alpha = clamp(f.life / (f.maxLife * 0.45), 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${f.size}px "Trebuchet MS", system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(7, 17, 22, 0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }
}

function ensureToastStack() {
  let stack = document.getElementById('cmaToastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'cmaToastStack';
    stack.className = 'cma-toast-stack';
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  return stack;
}

export function showToast(title, body = '', icon = '🎄', durationMs = 4200) {
  const stack = ensureToastStack();
  const toast = document.createElement('div');
  toast.className = 'cma-toast';
  toast.innerHTML = `
    <div class="cma-toast-icon" aria-hidden="true">${escapeHtml(icon)}</div>
    <div>
      <div class="cma-toast-title">${escapeHtml(title)}</div>
      ${body ? `<div class="cma-toast-body">${escapeHtml(body)}</div>` : ''}
    </div>
  `;
  stack.appendChild(toast);
  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    window.setTimeout(() => toast.remove(), 260);
  }, durationMs);
}
