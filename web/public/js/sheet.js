// The one place anything is added or edited: a panel that opens over whatever page you are on.
import { assessmentsFor, clamp, orderedModules, termCalendar, totalWeight } from './calc.js';
import { WEEKDAYS, addDays, dateForTermWeek, shortDate, today, weekdayIndex } from './dates.js';
import { DEFAULT_SCALE_ID, SCALES } from './grades.js';
import { html } from './html.js';
import { COLOURS, PRIORITIES, nextOrder, upsert } from './model.js';
import { edit, state } from './sync.js';
import {
  ICONS, editable, field, icon, moduleOptions, options, parseNumber, percent, segmented,
} from './ui.js';

export const COLLECTION = { module: 'modules', assessment: 'assessments', task: 'tasks' };
const LABEL = { module: 'Module', assessment: 'Assessment', task: 'Task' };
export const kindOf = (id) => Object.keys(COLLECTION).find((kind) => state[COLLECTION[kind]].some((item) => item.id === id));

const dialog = document.getElementById('sheet');
let open = null; // The form being shown: { kind, id }, with id null when adding. `guess` is a module nobody chose.
let untouched = '';

// ---- Fields --------------------------------------------------------------

const input = (name, value, placeholder, attributes = '') => html`
  <input type="text" name="${name}" value="${value}" placeholder="${placeholder}" autocomplete="off" ${attributes}>`;
const numeric = (name, value, placeholder) => input(name, value, placeholder, html`inputmode="decimal"`);
const notes = (name, value) => field('Notes', html`<textarea name="${name}" rows="3">${value}</textarea>`, 'full');
const link = (value) => field('Link', input('url', value, 'brightspace.ucd.ie/...', html`inputmode="url" autocapitalize="none"`), 'full');
const checkbox = (name, label, checked) => html`
  <label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
const choices = (name, label, entries, selected) => html`
  <fieldset class="field full"><legend>${label}</legend><div class="segmented">
    ${entries.map(([value, text]) => html`<label><input type="radio" name="${name}" value="${value}" ${value === selected ? 'checked' : ''}><span>${text}</span></label>`)}
  </div></fieldset>`;
const extra = (label, open_, content) => html`<details class="extra full" ${open_ ? 'open' : ''}><summary>${label}</summary><div class="form-grid">${content}</div></details>`;

function due(values) {
  const term = termCalendar(state);
  const last = Math.max(term.lastWeek, Number(values.termWeek) || 0);
  const quick = [['Today', today()], ['Tomorrow', addDays(today(), 1)], ['In a week', addDays(today(), 7)], ['No date', '']];
  return html`
    <fieldset class="field full due-field"><legend>Due</legend>
      <div class="segmented">${[['date', 'Date'], ['week', 'Term week']].map(([value, text]) => html`
        <label><input type="radio" name="dueMode" value="${value}" ${value === values.dueMode ? 'checked' : ''}><span>${text}</span></label>`)}</div>
      <div class="by-date"><input type="date" name="dueDate" value="${values.dueDate}" aria-label="Due date">
        <div class="chips">${quick.map(([text, date]) => html`<button type="button" data-action="quick-date" data-date="${date}">${text}</button>`)}</div></div>
      <div class="by-week">
        <select name="termWeek" aria-label="Term week">${options(Array.from({ length: last }, (_, i) => [i + 1, `Week ${i + 1} (${shortDate(term.startOfWeek(i + 1))})`]), values.termWeek)}</select>
        <select name="weekday" aria-label="Weekday">${options(WEEKDAYS.map((day, i) => [i, day]), values.weekday)}</select></div>
    </fieldset>`;
}
const dueValues = (item) => ({
  dueMode: item?.termWeek ? 'week' : 'date',
  dueDate: item?.dueDate ?? '',
  termWeek: item?.termWeek ?? clamp(termCalendar(state).weekOf(today()), 1, 16),
  weekday: item?.termWeek && item.dueDate ? weekdayIndex(item.dueDate) : 0,
});

// ---- Forms ---------------------------------------------------------------

const FORMS = {
  task: {
    values: (t) => ({
      title: t?.title ?? '', moduleId: t?.moduleId ?? '', priority: t?.priority ?? 'Normal', description: t?.description ?? '',
      url: t?.url ?? '', buttonText: t?.buttonText ?? 'Open', completed: t?.completed ?? false, ...dueValues(t),
    }),
    fields: (v, adding) => html`
      ${field('Title', input('title', v.title, 'Finish Scala assignment', html`autofocus`), 'full')}
      ${field('Module', html`<select name="moduleId">${moduleOptions(v.moduleId, true)}</select>`, 'full')}
      ${due(v)}
      ${choices('priority', 'Priority', [...PRIORITIES].reverse().map((p) => [p, p]), v.priority)}
      ${extra('Notes and link', v.description || v.url, html`${notes('description', v.description)}${link(v.url)}
        ${field('Name for the link', input('buttonText', v.buttonText, 'Open Brightspace'), 'full')}`)}
      ${!adding && checkbox('completed', 'Done', v.completed)}`,
    read: (v, existing) => ({
      ...v, title: required(v.title, 'Give the task a title.'), ...readDue(v),
      displayOrder: existing?.displayOrder ?? nextOrder(state.tasks),
    }),
  },
  assessment: {
    values: (a) => ({
      moduleId: a?.moduleId ?? orderedModules(state)[0]?.id ?? '', name: a?.name ?? '', weight: editable(a?.weight), grade: editable(a?.grade),
      completed: a?.completed ?? false, finalExam: a?.finalExam ?? false, notes: a?.notes ?? '', url: a?.url ?? '', ...dueValues(a),
    }),
    fields: (v, adding) => html`
      ${field('Module', html`<select name="moduleId">${moduleOptions(v.moduleId, false)}</select>`, 'full')}
      ${field('Name', input('name', v.name, 'Assignment 1', html`autofocus`), 'full')}
      ${field('Weight %', numeric('weight', v.weight, '20'))}
      ${field('Grade %', numeric('grade', v.grade, 'When you have it'))}
      ${due(v)}
      ${checkbox('finalExam', 'Final exam', v.finalExam)}
      ${!adding && checkbox('completed', 'Done', v.completed)}
      ${extra('Notes and link', v.notes || v.url, html`${notes('notes', v.notes)}${link(v.url)}`)}`,
    read: (v, existing) => {
      const grade = readPercent(v.grade, 'The grade', true);
      const isNew = grade !== null && grade !== (existing?.grade ?? null);
      return {
        ...v, name: required(v.name, 'Give the assessment a name.'), weight: readPercent(v.weight, 'The weight'), grade,
        completed: Boolean(v.completed) || isNew, // A grade only arrives once the work is done.
        ...readDue(v),
      };
    },
  },
  module: {
    values: (m) => ({
      name: m?.name ?? '', moduleCode: m?.moduleCode ?? '', credits: editable(m?.credits ?? 5),
      colour: m?.colour ?? COLOURS[state.modules.length % COLOURS.length].hex, passGrade: editable(m?.passGrade ?? 40),
      gradeScaleId: m?.gradeScaleId ?? DEFAULT_SCALE_ID, semester: m?.semester ?? '', academicYear: m?.academicYear ?? '', description: m?.description ?? '',
    }),
    fields: (v) => html`
      ${field('Name', input('name', v.name, 'Software Engineering', html`autofocus`), 'full')}
      ${field('Code', input('moduleCode', v.moduleCode, 'COMP20010', html`autocapitalize="characters"`))}
      ${field('Credits', numeric('credits', v.credits, '5'))}
      <fieldset class="field full"><legend>Colour</legend><div class="swatches">
        ${[...COLOURS, ...(COLOURS.some(({ hex }) => hex === v.colour) ? [] : [{ name: 'Current', hex: v.colour }])].map(({ name, hex }) => html`
          <label style="--swatch:${hex}" title="${name}"><input type="radio" name="colour" value="${hex}" aria-label="${name}" ${hex === v.colour ? 'checked' : ''}></label>`)}
      </div></fieldset>
      ${field('Grade scale', html`<select name="gradeScaleId">${options(SCALES.map((s) => [s.id, s.name]), v.gradeScaleId)}</select>`)}
      ${field('Pass mark %', numeric('passGrade', v.passGrade, '40'))}
      ${extra('Semester and notes', v.semester || v.academicYear || v.description, html`
        ${field('Semester', input('semester', v.semester, 'Autumn'))}${field('Academic year', input('academicYear', v.academicYear, '2026/27'))}
        ${notes('description', v.description)}`)}`,
    read: (v, existing) => ({
      ...v, name: required(v.name, 'Give the module a name.'), passGrade: readPercent(v.passGrade, 'The pass mark'), credits: readCredits(v.credits),
      displayOrder: existing?.displayOrder ?? nextOrder(state.modules),
    }),
  },
};

class FormError extends Error {}
function required(value, message) {
  if (!value.trim()) throw new FormError(message);
  return value.trim();
}
function readPercent(raw, label, blankAllowed = false) {
  const value = parseNumber(raw);
  if (value === null && blankAllowed) return null;
  if (value === null || !(value >= 0 && value <= 100)) throw new FormError(`${label} must be a number from 0 to 100.`);
  return value;
}
function readCredits(raw) {
  const value = parseNumber(raw);
  if (!(value > 0)) throw new FormError('Credits must be a number above zero.');
  return value;
}
function readDue(v) {
  if (v.dueMode !== 'week') return { dueDate: v.dueDate || null, termWeek: null };
  const termWeek = Number(v.termWeek);
  return { dueDate: dateForTermWeek(termWeek, Number(v.weekday)), termWeek };
}

// ---- Opening and closing -------------------------------------------------

function formValues() {
  const form = dialog.querySelector('form');
  const values = Object.fromEntries(new FormData(form));
  form.querySelectorAll('input[type=checkbox]').forEach((box) => { values[box.name] = box.checked; });
  return values;
}

function show(kind, id, values, guess = null) {
  open = { kind, id, guess };
  const adding = !id;
  const toast = dialog.querySelector('#toast'); // It sits in here while the panel is open, so keep it from being replaced.
  if (toast) document.body.append(toast);
  const kinds = [['task', 'Task'], ...(state.modules.length ? [['assessment', 'Assessment']] : []), ['module', 'Module']];
  dialog.innerHTML = html`
    <form data-form="${kind}" novalidate>
      <div class="sheet-head"><h2 id="sheet-title">${adding ? 'Add' : `Edit ${LABEL[kind].toLowerCase()}`}</h2>
        <button type="button" class="icon-button" data-action="close-sheet" aria-label="Close">${icon(ICONS.close)}</button></div>
      <div class="sheet-body">
        ${adding && segmented('What to add', 'add-kind', kinds, kind)}
        <div class="form-grid">${FORMS[kind].fields(values, adding)}</div>
      </div>
      <div class="sheet-foot">
        <p class="form-error" role="alert"></p>
        <div class="actions">
          <button class="primary" name="then" value="close">${adding ? `Add ${LABEL[kind].toLowerCase()}` : 'Save'}</button>
          ${adding ? kind !== 'module' && html`<button name="then" value="another">Add another</button>`
          : html`<button type="button" class="danger" data-action="delete" data-id="${id}">Delete</button>`}
        </div>
      </div>
    </form>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.sheet-body').scrollTop = 0;
  untouched = JSON.stringify(formValues());
}

export function openAdd(kind, moduleId) {
  const values = FORMS[kind].values();
  if (moduleId && kind !== 'module') show(kind, null, { ...values, moduleId });
  else show(kind, null, values, values.moduleId);
}
export function openEdit(id) {
  const kind = kindOf(id);
  if (kind) show(kind, id, FORMS[kind].values(state[COLLECTION[kind]].find((item) => item.id === id)));
}

/** Changes what is being added, carrying over whatever still applies. */
export function switchKind(kind) {
  const from = formValues();
  const name = from.title ?? from.name ?? '';
  const chosen = from.moduleId !== open.guess && from.moduleId;
  const blank = FORMS[kind].values();
  const kept = Object.fromEntries(Object.entries(from).filter(([key]) => key in blank && key !== 'moduleId'));
  show(kind, null, { ...blank, ...kept, title: name, name, moduleId: chosen || blank.moduleId }, chosen ? null : blank.moduleId);
  untouched = name ? '' : untouched;
}

export function closeSheet({ force = false } = {}) {
  if (!dialog.open) return;
  if (!force && JSON.stringify(formValues()) !== untouched && !confirm('Close without saving what you typed?')) return;
  open = null;
  dialog.close();
}
dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeSheet(); }); // Escape, or Back on Android.

/** Saves the form. Returns null if something needs fixing, which it explains in the form itself. */
export function saveSheet(another) {
  const { kind, id } = open;
  const existing = state[COLLECTION[kind]].find((item) => item.id === id);
  let item;
  try {
    item = FORMS[kind].read(formValues(), existing);
  } catch (error) {
    if (!(error instanceof FormError)) throw error;
    dialog.querySelector('.form-error').textContent = error.message;
    return null;
  }
  const saved = { ...item, id: id ?? crypto.randomUUID() };
  edit((draft) => upsert(draft, COLLECTION[kind], saved));
  if (another) {
    const { moduleId, dueMode, priority } = item;
    show(kind, null, { ...FORMS[kind].values(), moduleId, dueMode, ...(priority && { priority }) });
    dialog.querySelector('[autofocus]').focus();
  } else closeSheet({ force: true });
  const total = kind === 'assessment' ? totalWeight(assessmentsFor(state, item.moduleId)) : 0;
  return {
    kind, id: saved.id, added: !id,
    message: total > 100.01 ? `Saved, but this module's weights now add up to ${percent(total)}.` : `${item.name ?? item.title} ${id ? 'saved' : 'added'}.`,
  };
}
