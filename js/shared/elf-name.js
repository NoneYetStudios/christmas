import { ELF_NAME_EXAMPLES } from './config.js';
import { getElfName, setElfName } from './storage.js';
import { openModal, closeModal } from './modal.js';
import { AudioManager } from './audio.js';

const BANNED_SUBSTRINGS = [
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

const BANNED_TOKENS = new Set([
  'ass', 'cum', 'fag', 'kike', 'spic', 'slut', 'twat', 'jizz', 'porn',
  'dick', 'cock', 'cawk', 'tits', 'tit', 'boob', 'clit', 'anus', 'piss',
  'sex', 'anal', 'rape', 'milf', 'thot',
]);

function normalizeLeet(str) {
  return str
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
}

function containsProfanity(name) {
  const collapsed = normalizeLeet(name);
  const deduped = collapsed.replace(/(.)\1{2,}/g, '$1$1');
  const single = collapsed.replace(/(.)\1+/g, '$1');

  for (const bad of BANNED_SUBSTRINGS) {
    if (collapsed.includes(bad) || deduped.includes(bad) || single.includes(bad)) {
      return true;
    }
  }

  const split = name.replace(/([a-z])([A-Z])/g, '$1 $2');
  const tokens = split.split(/[\s_\-'0-9]+/).filter(Boolean);
  for (const tok of tokens) {
    const norm = normalizeLeet(tok);
    const tokSingle = norm.replace(/(.)\1+/g, '$1');
    if (BANNED_TOKENS.has(norm) || BANNED_TOKENS.has(tokSingle)) {
      return true;
    }
  }
  return false;
}

export function validateElfName(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, name: '', error: 'Please enter an Elf Name.' };
  }
  const clean = raw.trim().replace(/\s+/g, ' ');
  if (clean.length < 2 || clean.length > 18) {
    return { ok: false, name: '', error: 'Elf name must be 2 to 18 characters.' };
  }
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9 _'-]{0,16}[A-Za-z0-9])?$/.test(clean)) {
    return {
      ok: false,
      name: '',
      error: "Use letters, numbers, spaces, or _ - ' (start and end with a letter or number).",
    };
  }
  if (containsProfanity(clean)) {
    return { ok: false, name: '', error: 'Please pick a family-friendly North Pole elf name.' };
  }
  return { ok: true, name: clean, error: null };
}

export function formatElfTitle(name) {
  const clean = (name || '').trim();
  if (!clean) return 'Elf Apprentice';
  return /^elf\s+/i.test(clean) ? clean : `Elf ${clean}`;
}

const elfChangeListeners = new Set();

export function onElfNameChange(fn) {
  if (typeof fn !== 'function') return () => {};
  elfChangeListeners.add(fn);
  return () => elfChangeListeners.delete(fn);
}

function emitElfNameChange(name) {
  for (const fn of elfChangeListeners) {
    try { fn(name); } catch {}
  }
  window.dispatchEvent(new CustomEvent('cma:elf-changed', { detail: { name } }));
}

export function createElfEditButton(onUpdated = null) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'elf-edit-inline';
  btn.setAttribute('aria-label', 'Update Elf Name');
  btn.title = 'Update Elf Name';
  btn.textContent = '✏';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    AudioManager.play('click');
    openElfNameModal({
      isFirstVisit: false,
      onSaved: (newName) => {
        if (typeof onUpdated === 'function') onUpdated(newName);
      },
    });
  });
  return btn;
}

export function generateRandomElfName() {
  const idx = Math.floor(Math.random() * ELF_NAME_EXAMPLES.length);
  return ELF_NAME_EXAMPLES[idx];
}

export function openElfNameModal({ isFirstVisit = false, onSaved = null } = {}) {
  const existing = getElfName();
  const wrap = document.createElement('div');

  wrap.innerHTML = `
    <div class="elf-hero-badge">
      <div class="elf-hero-icon" aria-hidden="true">🧝</div>
      <div>
        <strong>${isFirstVisit ? 'Welcome, Elf!' : 'Update Elf Name'}</strong>
        <div style="font-size:0.86rem;color:var(--muted);">
          ${isFirstVisit
            ? 'Choose Your Elf Name to enter Santa’s Workshop and post scores on the North Pole leaderboards.'
            : 'Choose the Elf Name displayed on leaderboards and throughout Santa’s Workshop.'}
        </div>
      </div>
    </div>

    <form id="elfNameForm" novalidate>
      <label for="elfNameInput" style="font-weight:800;font-size:0.9rem;color:var(--gold-soft);">
        ${isFirstVisit ? 'Choose Your Elf Name' : 'Elf Name'}
      </label>
      <div class="elf-input-row">
        <input
          id="elfNameInput"
          class="elf-input"
          type="text"
          maxlength="18"
          autocomplete="nickname"
          placeholder="e.g. JingleBeard"
          value="${existing.replace(/"/g, '&quot;')}"
        />
        <button id="elfRandomBtn" class="btn-pine btn-sm" type="button" title="Suggest a random elf name">🎲 Inspire</button>
      </div>
      <div id="elfNameFeedback" class="elf-feedback"></div>

      <div class="elf-chips-label">Inspiration from the Toy Bench</div>
      <div class="elf-chip-grid" id="elfChipGrid"></div>

      <p class="elf-privacy-note">
        Stored locally on this device — no accounts, no passwords, no email required.
      </p>

      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        ${isFirstVisit ? '' : '<button id="elfCancelBtn" class="btn-ghost" type="button">Cancel</button>'}
        <button id="elfSaveBtn" class="btn-festive" type="submit">
          ${isFirstVisit ? '🎄 Enter Santa’s Workshop' : 'Save'}
        </button>
      </div>
    </form>
  `;

  const chipGrid = wrap.querySelector('#elfChipGrid');
  const input = wrap.querySelector('#elfNameInput');
  const feedback = wrap.querySelector('#elfNameFeedback');
  const form = wrap.querySelector('#elfNameForm');
  const randomBtn = wrap.querySelector('#elfRandomBtn');
  const cancelBtn = wrap.querySelector('#elfCancelBtn');

  for (const sample of ELF_NAME_EXAMPLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'elf-chip';
    btn.textContent = sample;
    btn.addEventListener('click', () => {
      AudioManager.play('click');
      input.value = sample;
      updateLiveFeedback();
      input.focus();
    });
    chipGrid.appendChild(btn);
  }

  function updateLiveFeedback() {
    const val = input.value.trim();
    if (!val) {
      feedback.textContent = '';
      feedback.className = 'elf-feedback';
      return;
    }
    const res = validateElfName(val);
    if (res.ok) {
      feedback.textContent = `Ready! You’ll be known as ${formatElfTitle(res.name)}.`;
      feedback.className = 'elf-feedback is-ok';
    } else {
      feedback.textContent = res.error;
      feedback.className = 'elf-feedback is-error';
    }
  }

  input.addEventListener('input', updateLiveFeedback);

  randomBtn.addEventListener('click', () => {
    AudioManager.play('click');
    let next = generateRandomElfName();
    if (next === input.value.trim()) {
      next = ELF_NAME_EXAMPLES[(ELF_NAME_EXAMPLES.indexOf(next) + 1) % ELF_NAME_EXAMPLES.length];
    }
    input.value = next;
    updateLiveFeedback();
  });

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => closeModal('elf-name-modal'));
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = validateElfName(input.value);
    if (!res.ok) {
      feedback.textContent = res.error;
      feedback.className = 'elf-feedback is-error';
      input.focus();
      return;
    }
    setElfName(res.name);
    AudioManager.play('unlock');
    closeModal('elf-name-modal');
    emitElfNameChange(res.name);
    if (typeof onSaved === 'function') {
      onSaved(res.name);
    }
  });

  openModal({
    id: 'elf-name-modal',
    title: isFirstVisit ? 'Welcome, Elf!' : 'Update Elf Name',
    subtitle: isFirstVisit
      ? 'Santa’s Workshop is warming up the cocoa.'
      : 'Choose the Elf Name displayed on leaderboards and throughout Santa’s Workshop.',
    content: wrap,
    size: 'sm',
    closable: !isFirstVisit,
  });

  updateLiveFeedback();
}

export function ensureElfName(onReady) {
  const existing = getElfName();
  if (existing) {
    if (typeof onReady === 'function') onReady(existing, false);
    return existing;
  }
  openElfNameModal({
    isFirstVisit: true,
    onSaved: (name) => {
      if (typeof onReady === 'function') onReady(name, true);
    },
  });
  return '';
}
