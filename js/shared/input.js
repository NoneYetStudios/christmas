/**
 * Unified desktop & mobile Pointer/Touch/Keyboard input helpers.
 */

export function isCoarsePointer() {
  return window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && window.innerWidth <= 920);
}

/**
 * Bind an arcade hold button safely across multi-touch pointers and mouse.
 */
export function bindHoldButton(el, onDown, onUp) {
  if (!el) return () => {};
  const activePointers = new Set();

  const handleDown = (e) => {
    e.preventDefault();
    if (typeof el.setPointerCapture === 'function' && e.pointerId !== undefined) {
      try { el.setPointerCapture(e.pointerId); } catch {}
    }
    const wasEmpty = activePointers.size === 0;
    activePointers.add(e.pointerId ?? 'mouse');
    el.classList.add('is-active');
    if (wasEmpty && typeof onDown === 'function') onDown(e);
  };

  const handleUp = (e) => {
    activePointers.delete(e.pointerId ?? 'mouse');
    if (activePointers.size === 0) {
      el.classList.remove('is-active');
      if (typeof onUp === 'function') onUp(e);
    }
  };

  const preventCtx = (e) => e.preventDefault();

  el.addEventListener('pointerdown', handleDown);
  el.addEventListener('pointerup', handleUp);
  el.addEventListener('pointercancel', handleUp);
  el.addEventListener('lostpointercapture', handleUp);
  el.addEventListener('contextmenu', preventCtx);

  return () => {
    el.removeEventListener('pointerdown', handleDown);
    el.removeEventListener('pointerup', handleUp);
    el.removeEventListener('pointercancel', handleUp);
    el.removeEventListener('lostpointercapture', handleUp);
    el.removeEventListener('contextmenu', preventCtx);
  };
}

/**
 * Convert clientX/clientY to logical canvas coordinates (CSS pixels).
 */
export function getCanvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };
}
