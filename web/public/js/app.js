import { displayName, orderedModules, orderedTasks, termCalendar } from './calc.js';
import { calendarPage, revealWeek } from './calendar.js';
import { dashboardPage } from './dashboard.js';
import { addSubject, gpaBreakdown, gpaPage, gpaResults } from './gpa.js';
import { html } from './html.js';
import { modulesPage, tasksPage } from './manage.js';
import { cleanState, isEmpty, move, remove, removeModule, upsert } from './model.js';
import { readDesktopFile, writeDesktopFile } from './properties.js';
import { COLLECTION, closeSheet, kindOf, openAdd, openEdit, saveSheet, switchKind } from './sheet.js';
import * as sync from './sync.js';
import { icon, parseNumber, plural, prefs, setPref, view } from './ui.js';

const $ = (id) => document.getElementById(id);

const PAGES = {
  calendar: { title: 'Calendar', render: calendarPage, icon: icon('M4 6h16v14H4zM4 10h16M8 3v4M16 3v4') },
  dashboard: { title: 'Dashboard', render: dashboardPage, icon: icon('M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z') },
  gpa: { title: 'GPA Calculator', short: 'GPA', render: gpaPage, icon: icon('M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01') },
  modules: { title: 'Modules', render: modulesPage, icon: icon('M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10') },
  tasks: { title: 'Tasks', render: tasksPage, icon: icon('M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8M4 20h4') },
};
const STATUS = {
  idle: 'Not synced yet', checking: 'Checking for changes...', saving: 'Saving...', synced: 'Saved and up to date',
  offline: 'Offline. Changes are kept on this device', error: 'Could not save. Trying again soon',
};

const currentPage = () => (location.hash.slice(1) in PAGES ? location.hash.slice(1) : 'calendar');

// ---- Rendering -----------------------------------------------------------

let shellShown = false;
let refreshWaiting = false;
let pointerDown = false;

function applyTheme() {
  document.documentElement.dataset.theme = prefs.theme;
  document.querySelector('meta[name=theme-color]').content = prefs.theme === 'dark' ? '#121212' : '#f5f5f7';
}

function renderShell() {
  $('app').innerHTML = html`
    <aside class="sidebar">
      <div class="brand"><img src="/icons/logo.png" alt="" width="40" height="58">
        <div><strong>UCD Academic Hub</strong><span class="sync-status"></span></div></div>
      <nav aria-label="Pages">
        ${Object.entries(PAGES).map(([id, page]) => html`
          <a href="#${id}" data-page="${id}">${page.icon}<span class="long">${page.title}</span><span class="short">${page.short ?? page.title}</span></a>`)}
      </nav>
      <button class="settings-button" data-action="settings" aria-label="Settings">
        ${icon('M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6')}<span>Settings</span></button>
    </aside>
    <main id="main"></main>`;
  shellShown = true;
  showStatus();
}

function render() {
  if (!shellShown) renderShell();
  refreshWaiting = false;
  const page = currentPage();
  document.title = `${PAGES[page].title} - UCD Academic Hub`;
  document.querySelectorAll('[data-page]').forEach((link) => {
    if (link.dataset.page === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const scroll = window.scrollY;
  const before = $('timeline') && { left: $('timeline').scrollLeft, width: $('timeline').scrollWidth };
  $('main').innerHTML = PAGES[page].render();
  if (before && $('timeline')) {
    // Stay put, unless weeks have been added and the old position now points somewhere else.
    if ($('timeline').scrollWidth === before.width) $('timeline').scrollLeft = before.left;
    else revealWeek();
  }
  window.scrollTo(0, scroll);
}

/** Refreshes once it cannot interrupt typing, or swallow a tap that is part-way through. */
function refreshSoon() {
  refreshWaiting = true;
  setTimeout(() => {
    if (!refreshWaiting || pointerDown || !shellShown) return;
    if (document.activeElement?.matches('main input:not([type=checkbox], [type=radio]), main textarea, main select')) return;
    render();
  }, 80);
}
document.addEventListener('pointerdown', () => { pointerDown = true; });
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, () => {
    pointerDown = false;
    if (refreshWaiting) refreshSoon();
  });
}
document.addEventListener('focusout', () => { if (refreshWaiting) refreshSoon(); });

function goTo(page) {
  if (currentPage() === page) render();
  else location.hash = page; // Triggers hashchange, which renders.
}

const smooth = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const scrollToElement = (id) => $(id)?.scrollIntoView({ behavior: smooth(), block: 'start' });

let afterNavigation = null;
window.addEventListener('hashchange', () => {
  if (!shellShown) return;
  $('settings').close();
  closeSheet({ force: true });
  render();
  window.scrollTo(0, 0);
  if (currentPage() === 'calendar') revealWeek();
  afterNavigation?.();
  afterNavigation = null;
});

let toastTimer;
let undoChange = null;
/** A short message, with a way to take the change back when `undo` is given. */
function toast(message, undo = null) {
  undoChange = undo;
  $('toast').innerHTML = html`<span>${message}</span>${undo && html`<button data-action="undo">Undo</button>`}`;
  ($('sheet').open ? $('sheet') : document.body).append($('toast')); // An open panel would otherwise hide it.
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), undo ? 7000 : 4500);
}

function showStatus() {
  document.querySelectorAll('.sync-status').forEach((element) => {
    element.textContent = STATUS[sync.status];
    element.dataset.status = sync.status;
  });
}

function renderSettings() {
  $('settings').innerHTML = html`
    <h2>Settings</h2>
    <p class="sync-status"></p>
    <div class="settings-group">
      <button data-action="theme">${prefs.theme === 'dark' ? 'Use light theme' : 'Use dark theme'}</button>
      <button data-action="gpa-points" aria-pressed="${prefs.gpaPoints}">GPA x100 values: ${prefs.gpaPoints ? 'on' : 'off'}</button>
    </div>
    <div class="settings-group">
      <button data-action="import">Import desktop data</button>
      <button data-action="backup">Download a backup</button>
    </div>
    <p class="muted">The desktop app keeps its data in your user folder, at .ucd-academic-hub\\academic-hub.properties.
      Backups use the same format, so the desktop app can open them.</p>
    <div class="settings-group">
      <button class="danger" data-action="sign-out">Sign out</button>
      <button class="primary" data-action="close-settings">Done</button>
    </div>`;
  showStatus();
}

// ---- Signing in ----------------------------------------------------------

function renderSignIn({ configured, note = '' }) {
  shellShown = false;
  $('settings').close();
  closeSheet({ force: true });
  $('app').innerHTML = html`
    <main class="sign-in"><form class="panel" data-form="sign-in" data-create="${configured ? '' : 'yes'}">
      <img src="/icons/logo.png" alt="" width="48" height="70">
      <h1>UCD Academic Hub</h1>
      <p class="muted">${note || (configured
        ? 'Enter your password to open your hub on this device.'
        : 'Choose a password. You will use it on each of your devices, and anyone who has it can see your grades.')}</p>
      <input type="text" name="username" value="Academic Hub" autocomplete="username" hidden>
      <label class="field"><span>${configured ? 'Password' : 'New password (at least 10 characters)'}</span>
        <input type="password" name="password" required ${configured ? '' : html`minlength="10"`}
          autocomplete="${configured ? 'current-password' : 'new-password'}"></label>
      ${!configured && html`<label class="field"><span>Type it again</span>
        <input type="password" name="repeat" required autocomplete="new-password"></label>`}
      <p class="form-error" role="alert"></p>
      <button class="primary">${configured ? 'Sign in' : 'Set password'}</button>
    </form></main>`;
}

async function signIn(form) {
  const { password, repeat } = Object.fromEntries(new FormData(form));
  const create = form.dataset.create === 'yes';
  const fail = (message) => { form.querySelector('.form-error').textContent = message; };
  if (create && password !== repeat) return fail('Those two passwords do not match.');
  const button = form.querySelector('button');
  button.disabled = true;
  try {
    const response = await fetch('/api/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, create }),
    });
    if (response.ok) return open();
    const { error } = await response.json();
    if (response.status === 409) renderSignIn({ configured: true, note: error });
    else fail(error);
  } catch {
    fail('Could not reach the server. Check your connection and try again.');
  } finally {
    button.disabled = false;
  }
}

function open() {
  render();
  if (currentPage() === 'calendar') revealWeek();
  sync.start();
}

async function signOut() {
  if (sync.hasUnsaved()) await sync.sync();
  if (sync.hasUnsaved() && !confirm('Some changes on this device have not been saved to the server yet. Sign out and lose them?')) return;
  try {
    await fetch('/api/session', { method: 'DELETE' });
  } catch {
    return toast('You need to be online to sign out.');
  }
  sync.forget();
  location.hash = '';
  renderSignIn({ configured: true });
}

// ---- Import and backup ---------------------------------------------------

async function importFile(file) {
  let incoming;
  try {
    incoming = cleanState(readDesktopFile(await file.text()));
  } catch (error) {
    return toast(error.message);
  }
  const counts = `${incoming.modules.length} modules, ${incoming.assessments.length} assessments and ${incoming.tasks.length} tasks`;
  if (!isEmpty(sync.state) && !confirm(`Import ${counts}? Anything already here that is also in the file will be replaced by the file's version.`)) return;
  sync.edit((state) => {
    for (const key of ['modules', 'assessments', 'tasks']) incoming[key].forEach((item) => upsert(state, key, item));
  });
  $('settings').close();
  render();
  toast(`Imported ${counts}.`);
}

function downloadBackup() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([writeDesktopFile(sync.state)], { type: 'text/plain' }));
  link.download = 'academic-hub.properties';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

// ---- Actions -------------------------------------------------------------

/** Makes a change that can be taken back, by keeping the items as they were. */
function undoable(message, before, change) {
  const kept = structuredClone(before);
  sync.edit(change);
  render();
  toast(message, () => {
    sync.edit((state) => kept.forEach(([key, item]) => upsert(state, key, item)));
    render();
  });
}

function deleteItem(id) {
  const kind = kindOf(id);
  if (!kind) return;
  const item = find(COLLECTION[kind], id);
  const inside = kind !== 'module' ? [] : ['assessments', 'tasks'].flatMap((key) => sync.state[key]
    .filter((entry) => entry.moduleId === id).map((entry) => [key, entry]));
  const count = (key) => inside.filter(([collection]) => collection === key).length;
  if (inside.length && !confirm(`Delete "${displayName(item)}" with its ${plural(count('assessments'), 'assessment')} and ${plural(count('tasks'), 'task')}?`)) return;
  closeSheet({ force: true });
  undoable(`${item.name ?? item.title} deleted.`, [[COLLECTION[kind], item], ...inside],
    (state) => (kind === 'module' ? removeModule(state, id) : remove(state, COLLECTION[kind], id)));
}

const find = (key, id) => sync.state[key].find((item) => item.id === id);

const ACTIONS = {
  week({ week }) {
    Object.assign(view.calendar, { week: Number(week), moduleId: null, focusId: null });
    render();
  },
  'calendar-module'({ id }) {
    Object.assign(view.calendar, { moduleId: id, focusId: null });
    render();
  },
  'show-deadline'({ id }) {
    const item = find('assessments', id) ?? find('tasks', id);
    if (!item) return;
    Object.assign(view.calendar, { week: item.dueDate && termCalendar(sync.state).weekOf(item.dueDate), moduleId: null, focusId: id });
    const reveal = () => { revealWeek(); scrollToElement('calendar-detail'); };
    if (currentPage() === 'calendar') { render(); reveal(); } else { afterNavigation = reveal; goTo('calendar'); }
  },
  jump: ({ id }) => scrollToElement(`module-${id}`),
  add: ({ kind, module }) => openAdd(kind === 'assessment' && !sync.state.modules.length ? 'module' : kind, module),
  'add-kind': ({ value }) => switchKind(value),
  edit: ({ id }) => openEdit(id),
  delete: ({ id }) => deleteItem(id),
  'close-sheet': () => closeSheet(),
  'quick-date'({ date }) { $('sheet').querySelector('[name=dueDate]').value = date; },
  move({ kind, id, offset }) {
    sync.edit((state) => move(state, COLLECTION[kind], (kind === 'module' ? orderedModules : orderedTasks)(state), id, Number(offset)));
    render();
  },
  undo() { $('toast').classList.remove('visible'); undoChange?.(); undoChange = null; },
  'gpa-add'() { addSubject(); render(); },
  'gpa-remove'({ index }) { view.gpa.subjects.splice(Number(index), 1); render(); },
  'gpa-mode'({ value }) { view.gpa.mode = value; render(); },
  'gpa-scale'({ index, value }) { view.gpa.subjects[index].scaleId = value; render(); },
  'gpa-suffix'({ index, value }) { view.gpa.subjects[index].suffix = value; render(); },
  settings() { renderSettings(); $('settings').showModal(); },
  'close-settings': () => $('settings').close(),
  theme() { setPref('theme', prefs.theme === 'dark' ? 'light' : 'dark'); applyTheme(); renderSettings(); },
  'gpa-points'() { setPref('gpaPoints', !prefs.gpaPoints); render(); renderSettings(); },
  import: () => $('import-file').click(),
  backup: downloadBackup,
  'sign-out': signOut,
};

const CHANGES = {
  'complete-task'(box) {
    const task = find('tasks', box.dataset.id);
    undoable(`${task.title} ${box.checked ? 'done' : 'reopened'}.`, [['tasks', task]],
      (state) => upsert(state, 'tasks', { ...task, completed: box.checked }));
  },
  complete(box) {
    const assessment = find('assessments', box.dataset.id);
    sync.edit((state) => upsert(state, 'assessments', { ...assessment, completed: box.checked }));
    render();
    document.querySelector(`[data-change=grade][data-id="${assessment.id}"]`)?.focus();
  },
  grade(input) {
    const assessment = find('assessments', input.dataset.id);
    const grade = parseNumber(input.value);
    if (grade !== null && !(grade >= 0 && grade <= 100)) {
      input.value = assessment.grade ?? '';
      toast('A grade must be a number between 0 and 100.');
      return;
    }
    sync.edit((state) => upsert(state, 'assessments', { ...assessment, grade }));
    refreshSoon();
  },
  'gpa-base'(select) { view.gpa.subjects[select.dataset.index].base = select.value; render(); },
};

document.addEventListener('click', (event) => {
  if (event.target === $('settings')) return $('settings').close(); // The backdrop.
  if (event.target === $('sheet')) return closeSheet();
  const target = event.target.closest('[data-action]');
  if (target) ACTIONS[target.dataset.action](target.dataset);
});
document.addEventListener('change', (event) => {
  const { target } = event;
  if (target.id === 'import-file') {
    if (target.files[0]) importFile(target.files[0]);
    target.value = '';
  } else if (target.dataset.change) CHANGES[target.dataset.change](target);
});
document.addEventListener('input', ({ target }) => {
  if (target.dataset.input === 'gpa-percentage') {
    view.gpa.subjects[target.dataset.index].percentage = target.value;
    $('gpa-results').innerHTML = gpaResults();
    $('gpa-breakdown').innerHTML = gpaBreakdown();
  }
});
document.addEventListener('keydown', ({ key, target }) => {
  if (key === 'Enter' && target.dataset?.change === 'grade') target.blur();
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.dataset.form === 'sign-in') return signIn(event.target);
  const saved = saveSheet(event.submitter?.value === 'another');
  if (!saved) return;
  render();
  toast(saved.message);
});

// ---- Start ---------------------------------------------------------------

sync.on('change', refreshSoon);
sync.on('status', showStatus);
sync.on('signedOut', () => renderSignIn({ configured: true, note: 'Please sign in again to keep syncing.' }));

applyTheme();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);

// A device that is already signed in opens straight from its own copy, then catches up with the server.
if (sync.hasLocalCopy()) open();
else {
  try {
    const session = await (await fetch('/api/session')).json();
    if (session.signedIn) open();
    else renderSignIn(session);
  } catch {
    $('app').innerHTML = html`<main class="sign-in"><div class="panel"><h1>UCD Academic Hub</h1>
      <p>Could not reach the server. Check your connection, then reload.</p></div></main>`;
  }
}
