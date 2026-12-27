// Keeps this device's copy in localStorage and merges it with the shared copy on the server.
import { cleanState, emptyState, mergeStates, sameState } from './model.js';

const STATE_KEY = 'hub-state';
const UNSAVED_KEY = 'hub-unsaved';
const SAVE_DELAY = 800;
const RETRY_DELAY = 30000;
const PULL_GAP = 5000;
const KEEPALIVE_LIMIT = 60000;

const listeners = { change: () => {}, status: () => {}, signedOut: () => {} };
export const on = (event, listener) => { listeners[event] = listener; };

function load() {
  try {
    return cleanState(JSON.parse(localStorage.getItem(STATE_KEY)));
  } catch {
    return emptyState();
  }
}

export let state = load();
export let status = 'idle';
export const hasLocalCopy = () => localStorage.getItem(STATE_KEY) !== null;
export const hasUnsaved = () => localStorage.getItem(UNSAVED_KEY) !== null;

let enabled = false;
let running = null;
let timer = null;
let lastPull = 0;

function setStatus(next) {
  status = next;
  listeners.status(next);
}
const store = () => localStorage.setItem(STATE_KEY, JSON.stringify(state));

function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(sync, delay);
}

/** Applies an edit on this device straight away, then shares it shortly afterwards. */
export function edit(change) {
  change(state);
  localStorage.setItem(UNSAVED_KEY, crypto.randomUUID());
  store();
  setStatus('saving');
  schedule(SAVE_DELAY);
}

async function exchange() {
  const unsaved = localStorage.getItem(UNSAVED_KEY);
  setStatus(unsaved ? 'saving' : 'checking');
  let response;
  try {
    const body = unsaved && JSON.stringify({ state });
    response = await fetch('/api/sync', body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < KEEPALIVE_LIMIT }
      : undefined);
  } catch {
    setStatus('offline');
    if (unsaved) schedule(RETRY_DELAY);
    return;
  }
  const reply = await response.json().catch(() => null);
  if (!enabled) return;
  if (response.status === 401) {
    enabled = false;
    listeners.signedOut();
    return;
  }
  if (!response.ok || !reply) {
    setStatus('error');
    schedule(RETRY_DELAY);
    return;
  }
  lastPull = Date.now();
  const merged = mergeStates(state, cleanState(reply.state));
  const changed = !sameState(state, merged);
  state = merged;
  store();
  // Keep the marker if something else was edited while this request was in flight.
  if (localStorage.getItem(UNSAVED_KEY) === unsaved) localStorage.removeItem(UNSAVED_KEY);
  if (changed) listeners.change();
  if (hasUnsaved()) schedule(SAVE_DELAY);
  else setStatus('synced');
}

export async function sync() {
  clearTimeout(timer);
  if (!enabled) return;
  running ??= exchange().catch((error) => {
    console.error(error);
    setStatus('error');
  }).finally(() => { running = null; });
  await running;
}

export function start() {
  enabled = true;
  return sync();
}

/** Forgets this device's copy. The shared copy is untouched. */
export function forget() {
  enabled = false;
  clearTimeout(timer);
  localStorage.removeItem(STATE_KEY);
  localStorage.removeItem(UNSAVED_KEY);
  state = emptyState();
}

// Other devices' edits are picked up whenever this one comes back into view. There is deliberately no
// background polling: a tab left open all month would use up the free storage allowance.
const pull = () => {
  if (document.visibilityState === 'visible' && (hasUnsaved() || Date.now() - lastPull > PULL_GAP)) sync();
};
window.addEventListener('focus', pull);
window.addEventListener('online', pull);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') pull();
  else if (hasUnsaved()) sync();
});
// Another tab on this device saved something.
window.addEventListener('storage', (event) => {
  if (event.key !== STATE_KEY || !event.newValue || !enabled) return;
  const merged = mergeStates(state, load());
  if (sameState(state, merged)) return;
  state = merged;
  listeners.change();
});
