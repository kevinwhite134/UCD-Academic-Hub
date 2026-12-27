// View state for this device, and the small pieces of markup shared between pages.
import { clamp, creditShare, displayName, moduleById, orderedModules } from './calc.js';
import { formatDate } from './dates.js';
import { html } from './html.js';
import { state } from './sync.js';

const PREFS_KEY = 'hub-prefs';
export const prefs = { theme: 'dark', gpaPoints: false, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
export function setPref(key, value) {
  prefs[key] = value;
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export const view = {
  calendar: { week: null, moduleId: null, focusId: null },
  gpa: { subjects: null, mode: 'percentage' },
};

// ---- Numbers -------------------------------------------------------------

const formatter = (minimum, maximum) => {
  const format = new Intl.NumberFormat('en', {
    minimumFractionDigits: minimum, maximumFractionDigits: maximum, useGrouping: false, roundingMode: 'halfEven',
  });
  return (value) => format.format(value);
};
export const decimal = formatter(0, 1);
export const point = formatter(1, 1);
export const gpaText = formatter(2, 2);
/** A number for an edit box: unlike decimal(), it never rounds away what was entered. */
export const editable = (value) => (value === null || value === undefined ? '' : String(Number(value.toFixed(6))));
export const percent = (value) => `${decimal(value)}%`;

/** A module percentage, or its worth in GPA x100 points when that display is on. */
export const moduleValue = (value, moduleId) => (prefs.gpaPoints
  ? decimal(value * 4.2 * creditShare(state, moduleId))
  : percent(value));
const compact = (value) => (Math.abs(value) >= 10 ? `${Math.round(value)}%` : percent(value));
export const calendarModuleValue = (value, moduleId) => (prefs.gpaPoints ? moduleValue(value, moduleId) : compact(value));
export const calendarTermValue = (value) => (prefs.gpaPoints ? decimal(value * 4.2) : compact(value));

/** Returns a number, null for blank, or NaN when it is not a plain number. */
export function parseNumber(raw) {
  const value = raw.trim();
  if (!value) return null;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
}

// ---- Modules -------------------------------------------------------------

export const moduleName = (id) => {
  if (!id) return 'General';
  const module = moduleById(state, id);
  return module ? displayName(module) : 'Missing module';
};
export const moduleColour = (id) => moduleById(state, id)?.colour ?? '#5d6e78';

// ---- Markup --------------------------------------------------------------

/** Only web links are ever opened; anything without a scheme is treated as https. */
export function linkTarget(url) {
  if (!url) return null;
  try {
    const target = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`);
    return ['http:', 'https:'].includes(target.protocol) ? target.href : null;
  } catch {
    return null;
  }
}
export const openLink = (url, label = 'Open') => {
  const href = linkTarget(url);
  return href && html`<a class="button small" href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
};

export const colourRule = (colour) => html`<span class="colour-rule" style="background:${colour}"></span>`;

const STATUS_CLASS = {
  'Already Passed': 'good', 'On Track': 'track', 'At Risk': 'risk', 'Mathematically Impossible': 'critical',
  Critical: 'critical', High: 'risk', Normal: 'track', Low: 'track', Completed: 'good',
};
export const statusPill = (label, status = label) => html`<span class="pill status-${STATUS_CLASS[status]}">${label}</span>`;

export const icon = (path) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
export const ICONS = { add: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6' };

/** `add` names what the Add button should offer first; null leaves the button out. */
export const pageHeader = (title, subtitle, add = 'assessment') => html`
  <header class="page-header"><div><h1>${title}</h1>${subtitle && html`<p>${subtitle}</p>`}</div>
    ${add && html`<button class="primary add" data-action="add" data-kind="${add}">${icon(ICONS.add)}Add</button>`}</header>`;

export const emptyHub = () => html`
  <section class="panel empty-state">
    <h2>No modules yet</h2>
    <p class="muted">Bring in the data file from the desktop app, or start by adding a module here.</p>
    <div class="actions">
      <button class="primary" data-action="import">Import desktop data</button>
      <button data-action="add" data-kind="module">Add a module</button>
    </div>
  </section>`;

/** Progress ring: a grey arc for completed weight, a coloured arc for marks secured, a tick at the pass mark. */
export function ring({ size, stroke, completed = 0, secured, colour, pass = null, text, caption = '' }) {
  const centre = size / 2;
  const radius = centre - stroke / 2 - (pass === null ? 1 : 5);
  const length = 2 * Math.PI * radius;
  const arc = (value, className, style = '') => value > 0 && html`
    <circle class="${className}" style="${style}" cx="${centre}" cy="${centre}" r="${radius}" stroke-width="${stroke}"
      stroke-dasharray="${clamp(value, 0, 100) / 100 * length} ${length}" transform="rotate(-90 ${centre} ${centre})"/>`;
  return html`
    <svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="ring-track" cx="${centre}" cy="${centre}" r="${radius}" stroke-width="${stroke}"/>
      ${arc(completed, 'ring-completed')}
      ${arc(secured, 'ring-secured', `stroke:${colour}`)}
      ${pass !== null && html`<line class="ring-pass" style="stroke:${colour}" x1="${centre}" x2="${centre}"
        y1="${centre - radius - stroke / 2 - 2}" y2="${centre - radius + stroke / 2 + 2}"
        transform="rotate(${clamp(pass, 0, 100) * 3.6} ${centre} ${centre})"/>`}
      <text x="${centre}" y="${caption ? centre - size * 0.03 : centre}" font-size="${size * 0.19}">${text}</text>
      ${caption && html`<text class="ring-caption" x="${centre}" y="${centre + size * 0.15}" font-size="${size * 0.1}">${caption}</text>`}
    </svg>`;
}

export const field = (label, control, className = '') => html`
  <label class="field ${className}"><span>${label}</span>${control}</label>`;

export const options = (entries, selected) => entries.map(([value, label]) => html`
  <option value="${value}" ${String(value) === String(selected ?? '') ? 'selected' : ''}>${label}</option>`);

export const segmented = (label, action, entries, selected) => html`
  <div class="segmented" role="group" aria-label="${label}">
    ${entries.map(([value, text]) => html`<button type="button" data-action="${action}" data-value="${value}" aria-pressed="${value === selected}">${text}</button>`)}
  </div>`;
export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

export const moduleOptions = (selected, general) => options([
  ...(general ? [['', 'General']] : []),
  ...orderedModules(state).map((module) => [module.id, displayName(module)]),
], selected);

export const deadlineRow = (item, relative) => html`
  <div class="list-row">
    ${colourRule(moduleColour(item.moduleId))}
    <button class="row-link" data-action="show-deadline" data-id="${item.id}">
      <strong>${moduleName(item.moduleId)} - ${item.title}</strong>
      <span class="muted">${item.type}${item.priority && ` | ${item.priority}`}</span>
    </button>
    <span class="pill date-pill">${formatDate(item.dueDate)} | ${relative}</span>
    ${openLink(item.url)}
  </div>`;
