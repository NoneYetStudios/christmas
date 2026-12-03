/**
 * Accessible reusable modal dialog manager.
 */

const openStack = [];

function ensureEscapeListener() {
  if (ensureEscapeListener.bound) return;
  ensureEscapeListener.bound = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || openStack.length === 0) return;
    const top = openStack[openStack.length - 1];
    if (top.closable) {
      e.preventDefault();
      closeModal(top.id);
    }
  });
}

export function openModal({
  id = 'cma-modal',
  title = '',
  subtitle = '',
  content = '',
  size = 'md',
  closable = true,
  onClose = null,
}) {
  ensureEscapeListener();
  closeModal(id, true);

  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const backdrop = document.createElement('div');
  backdrop.className = 'cma-modal-backdrop';
  backdrop.dataset.modalId = id;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const dialog = document.createElement('div');
  dialog.className = `cma-modal size-${size}`;

  const header = document.createElement('div');
  header.className = 'cma-modal-header';

  const titleWrap = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.className = 'cma-modal-title';
  h2.textContent = title;
  titleWrap.appendChild(h2);

  if (subtitle) {
    const sub = document.createElement('p');
    sub.className = 'cma-modal-subtitle';
    sub.textContent = subtitle;
    titleWrap.appendChild(sub);
  }

  header.appendChild(titleWrap);

  if (closable) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cma-modal-close';
    closeBtn.setAttribute('aria-label', 'Close dialog');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => closeModal(id));
    header.appendChild(closeBtn);
  }

  const body = document.createElement('div');
  body.className = 'cma-modal-body';
  if (typeof content === 'string') {
    body.innerHTML = content;
  } else if (content instanceof Node) {
    body.appendChild(content);
  }

  dialog.appendChild(header);
  dialog.appendChild(body);
  backdrop.appendChild(dialog);

  if (closable) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeModal(id);
      }
    });
  }

  document.body.appendChild(backdrop);
  const entry = { id, backdrop, body, dialog, closable, onClose, prevFocus };
  openStack.push(entry);

  const focusTarget = dialog.querySelector('input, button, [tabindex]') || dialog;
  if (focusTarget instanceof HTMLElement) {
    requestAnimationFrame(() => focusTarget.focus({ preventScroll: true }));
  }

  return entry;
}

export function closeModal(id, silent = false) {
  const idx = openStack.findIndex((item) => item.id === id);
  if (idx === -1) return false;
  const [entry] = openStack.splice(idx, 1);
  entry.backdrop.remove();
  if (!silent && typeof entry.onClose === 'function') {
    entry.onClose();
  }
  if (entry.prevFocus && document.contains(entry.prevFocus)) {
    entry.prevFocus.focus({ preventScroll: true });
  }
  return true;
}

export function isAnyModalOpen() {
  return openStack.length > 0;
}
