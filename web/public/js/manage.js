// The Modules and Tasks pages: forms, ordering and the assessment breakdown.
import {
  assessmentsFor, clamp, displayName, earnedContribution, moduleById, orderedModules, orderedTasks, termCalendar, totalWeight,
} from './calc.js';
import { WEEKDAYS, dateForTermWeek, formatDate, today, weekdayIndex } from './dates.js';
import { DEFAULT_SCALE_ID, SCALES } from './grades.js';
import { html } from './html.js';
import { COLOURS, PRIORITIES, nextOrder, upsert } from './model.js';
import { edit, state } from './sync.js';
import {
  colourRule, editable, field, moduleColour, moduleName, moduleOptions, moduleValue, openLink, options, pageHeader,
  parseNumber, percent, statusPill, view, wide,
} from './ui.js';

export const COLLECTION = { module: 'modules', assessment: 'assessments', task: 'tasks' };
const LABEL = { module: 'Module', assessment: 'Assessment', task: 'Task' };
const editingItem = (kind) => state[COLLECTION[kind]].find((item) => item.id === view.editing[kind]);

// ---- Forms ---------------------------------------------------------------

const input = (name, value, placeholder, attributes = '') => html`
  <input type="text" name="${name}" value="${value}" placeholder="${placeholder}" autocomplete="off" ${attributes}>`;
const numeric = (name, value, placeholder) => html`
  <input type="text" inputmode="decimal" name="${name}" value="${value}" placeholder="${placeholder}" autocomplete="off">`;
const urlInput = (value) => html`
  <input type="text" inputmode="url" autocapitalize="none" name="url" value="${value}" placeholder="https://..." autocomplete="off">`;
const notesInput = (name, value, placeholder) => html`<textarea name="${name}" rows="3" placeholder="${placeholder}">${value}</textarea>`;
const checkbox = (name, label, checked) => html`
  <label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
const select = (name, content) => html`<select name="${name}">${content}</select>`;

function schedule(values) {
  const term = termCalendar(state);
  const last = Math.max(term.lastWeek, Number(values.termWeek) || 0);
  const byWeek = values.dueMode === 'week';
  return html`
    ${field('Schedule by', select('dueMode', options([['date', 'Exact date'], ['week', 'Term week']], values.dueMode)))}
    ${byWeek ? html`
      ${field('Term week', select('termWeek', options(Array.from({ length: last }, (_, i) => [i + 1, i + 1]), values.termWeek)))}
      ${field('Weekday', select('weekday', options(WEEKDAYS.map((day, i) => [i, day]), values.weekday)))}`
    : field('Exact date', html`<input type="date" name="dueDate" value="${values.dueDate}">`)}`;
}

const scheduleValues = (item) => ({
  dueMode: item?.termWeek ? 'week' : 'date',
  dueDate: item?.dueDate ?? '',
  termWeek: item?.termWeek ?? clamp(termCalendar(state).weekOf(today()), 1, 16),
  weekday: item?.termWeek && item.dueDate ? weekdayIndex(item.dueDate) : 0,
});

const FORMS = {
  module: {
    values: (m) => ({
      name: m?.name ?? '', moduleCode: m?.moduleCode ?? '', description: m?.description ?? '',
      colour: m?.colour ?? COLOURS[state.modules.length % COLOURS.length].hex, passGrade: editable(m?.passGrade ?? 40),
      gradeScaleId: m?.gradeScaleId ?? DEFAULT_SCALE_ID, credits: editable(m?.credits ?? 5),
      semester: m?.semester ?? '', academicYear: m?.academicYear ?? '',
    }),
    fields: (v) => html`
      ${field('Name', input('name', v.name, 'Software Engineering'), 'full')}
      ${field('Code', input('moduleCode', v.moduleCode, 'COMP20010', html`autocapitalize="characters"`))}
      ${field('Credits', numeric('credits', v.credits, '5'))}
      <fieldset class="field full"><legend>Colour</legend><div class="swatches">
        ${COLOURS.map(({ name, hex }) => html`<label style="--swatch:${hex}" title="${name}">
          <input type="radio" name="colour" value="${hex}" aria-label="${name}" ${hex === v.colour ? 'checked' : ''}></label>`)}
      </div></fieldset>
      ${field('Pass grade %', numeric('passGrade', v.passGrade, '40'))}
      ${field('Grade scale', select('gradeScaleId', options(SCALES.map((s) => [s.id, s.name]), v.gradeScaleId)))}
      ${field('Semester', input('semester', v.semester, 'Autumn'))}
      ${field('Academic year', input('academicYear', v.academicYear, '2026/27'))}
      ${field('Description', notesInput('description', v.description, 'Module notes'), 'full')}`,
    read: (v, existing) => ({
      ...v,
      name: required(v.name, 'Add a module name before saving.'),
      passGrade: readPercent(v.passGrade, 'Pass grade'),
      credits: readCredits(v.credits),
      displayOrder: existing?.displayOrder ?? nextOrder(state.modules),
    }),
  },
  assessment: {
    values: (a) => ({
      moduleId: a?.moduleId ?? orderedModules(state)[0]?.id ?? '', name: a?.name ?? '', weight: editable(a?.weight),
      grade: editable(a?.grade), completed: a?.completed ?? false, finalExam: a?.finalExam ?? false,
      notes: a?.notes ?? '', url: a?.url ?? '', ...scheduleValues(a),
    }),
    fields: (v) => html`
      ${field('Module', select('moduleId', moduleOptions(v.moduleId, false)), 'full')}
      ${field('Name', input('name', v.name, 'Assignment 1'), 'full')}
      ${field('Weight %', numeric('weight', v.weight, '20'))}
      ${field('Grade %', numeric('grade', v.grade, '75'))}
      ${schedule(v)}
      <div class="checks full">${checkbox('completed', 'Completed', v.completed)}${checkbox('finalExam', 'Final exam', v.finalExam)}</div>
      ${field('Notes', notesInput('notes', v.notes, 'Optional notes'), 'full')}
      ${field('URL', urlInput(v.url), 'full')}`,
    read: (v) => {
      const name = required(v.name, 'Add an assessment name before saving.');
      const weight = readPercent(v.weight, 'Assessment weight');
      const grade = readPercent(v.grade, 'Assessment grade', true);
      if (v.completed && grade === null) {
        throw new FormError('Completed assessments need a grade so the secured mark can be calculated.');
      }
      return { ...v, name, weight, grade, ...readSchedule(v) };
    },
  },
  task: {
    values: (t) => ({
      moduleId: t?.moduleId ?? '', title: t?.title ?? '', description: t?.description ?? '', priority: t?.priority ?? 'Normal',
      completed: t?.completed ?? false, url: t?.url ?? '', buttonText: t?.buttonText ?? 'Open', ...scheduleValues(t),
    }),
    fields: (v) => html`
      ${field('Title', input('title', v.title, 'Finish Scala Assignment'), 'full')}
      ${field('Module', select('moduleId', moduleOptions(v.moduleId, true)))}
      ${field('Priority', select('priority', options(PRIORITIES.map((p) => [p, p]), v.priority)))}
      ${schedule(v)}
      ${field('Description', notesInput('description', v.description, 'Task notes'), 'full')}
      ${field('URL', urlInput(v.url))}
      ${field('Button label', input('buttonText', v.buttonText, 'Open Brightspace'))}
      <div class="checks full">${checkbox('completed', 'Completed', v.completed)}</div>`,
    read: (v, existing) => ({
      ...v,
      title: required(v.title, 'Add a task title before saving.'),
      ...readSchedule(v),
      displayOrder: existing?.displayOrder ?? nextOrder(state.tasks),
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
  if (value === null || Number.isNaN(value)) throw new FormError(`Enter ${label.toLowerCase()} as a number.`);
  if (value < 0 || value > 100) throw new FormError(`${label} must be between 0 and 100.`);
  return value;
}
function readCredits(raw) {
  const value = parseNumber(raw);
  if (!(value > 0)) throw new FormError('Enter a credit value above zero.');
  return value;
}
function readSchedule(v) {
  if (v.dueMode !== 'week') return { dueDate: v.dueDate || null, termWeek: null };
  const termWeek = Number(v.termWeek);
  return { dueDate: dateForTermWeek(termWeek, Number(v.weekday)), termWeek };
}

const formValues = (kind) => ({ ...FORMS[kind].values(editingItem(kind)), ...view.drafts[kind] });

export function keepDraft(form) {
  const values = Object.fromEntries(new FormData(form));
  form.querySelectorAll('input[type=checkbox]').forEach((box) => { values[box.name] = box.checked; });
  view.drafts[form.dataset.form] = { ...view.drafts[form.dataset.form], ...values };
}

export function closeForm(kind) {
  view.editing[kind] = null;
  delete view.drafts[kind];
}

/** Saves a form. Returns { message } once saved, or { error } explaining what needs fixing. */
export function saveForm(kind) {
  const existing = editingItem(kind);
  let item;
  try {
    item = FORMS[kind].read(formValues(kind), existing);
  } catch (error) {
    if (error instanceof FormError) return { error: error.message };
    throw error;
  }
  edit((draft) => upsert(draft, COLLECTION[kind], { ...item, id: existing?.id ?? crypto.randomUUID() }));
  closeForm(kind);
  if (kind === 'assessment') {
    const total = totalWeight(assessmentsFor(state, item.moduleId));
    if (total > 100.01) return { message: `Saved, but this module now has ${percent(total)} total assessment weight.` };
  }
  return { message: `${LABEL[kind]} ${existing ? 'updated' : 'added'}.` };
}

function formPanel(kind) {
  const editing = editingItem(kind);
  const title = `${editing ? 'Edit' : 'Add'} ${LABEL[kind]}`;
  if (kind === 'assessment' && !state.modules.length) return null;
  const open = wide.matches || editing || view.drafts[kind];
  return html`
    <details class="panel form-panel" id="form-${kind}" ${open ? 'open' : ''}>
      <summary><h2>${title}</h2></summary>
      <form data-form="${kind}" novalidate>
        <div class="form-grid">${FORMS[kind].fields(formValues(kind))}</div>
        <p class="form-error" role="alert"></p>
        <div class="actions">
          <button class="primary">${editing ? 'Update' : 'Add'} ${LABEL[kind]}</button>
          ${editing && html`<button type="button" data-action="cancel" data-kind="${kind}">Cancel</button>`}
        </div>
      </form>
    </details>`;
}

// ---- Lists ---------------------------------------------------------------

const orderButtons = (kind, item, index, count) => html`
  <button class="small" data-action="move" data-kind="${kind}" data-id="${item.id}" data-offset="-1" ${index === 0 ? 'disabled' : ''}>Up</button>
  <button class="small" data-action="move" data-kind="${kind}" data-id="${item.id}" data-offset="1" ${index === count - 1 ? 'disabled' : ''}>Down</button>`;
const editButtons = (kind, item) => html`
  <button class="small" data-action="edit" data-kind="${kind}" data-id="${item.id}">Edit</button>
  <button class="small danger" data-action="delete" data-kind="${kind}" data-id="${item.id}">Delete</button>`;

const moduleRow = (module, index, modules) => html`
  <div class="list-row">
    ${colourRule(module.colour)}
    <div class="row-text">
      <strong>${displayName(module)}</strong>
      <span class="muted">${[module.semester, module.academicYear].filter(Boolean).join(' - ')}</span>
    </div>
    <div class="row-actions">${orderButtons('module', module, index, modules.length)}${editButtons('module', module)}</div>
  </div>`;

const assessmentRow = (a) => html`
  <div class="list-row">
    <div class="row-text">
      <strong>${a.name} ${a.finalExam && html`<span class="tag final">FINAL</span>`}</strong>
      <span class="muted">${moduleValue(a.weight, a.moduleId)} weight | ${a.completed ? 'Completed' : 'Remaining'}
        | Grade: ${a.grade === null ? '-' : percent(a.grade)} | Earned: ${moduleValue(earnedContribution(a), a.moduleId)}</span>
    </div>
    <span class="pill date-pill">${formatDate(a.dueDate)}</span>
    <div class="row-actions">${openLink(a.url)}${editButtons('assessment', a)}</div>
  </div>`;

function moduleBreakdown(module) {
  const assessments = assessmentsFor(state, module.id);
  const total = totalWeight(assessments);
  return html`
    <div class="breakdown">
      <div class="breakdown-title">${colourRule(module.colour)}
        <div><h3>${displayName(module)}</h3>
          <span class="${Math.abs(total - 100) < 0.01 ? 'ok' : 'warning'}">Total weight: ${moduleValue(total, module.id)}</span></div>
      </div>
      ${assessments.length ? assessments.map(assessmentRow) : html`<p class="muted">No assessments yet.</p>`}
    </div>`;
}

const taskRow = (task, index, tasks) => html`
  <div class="list-row">
    ${colourRule(moduleColour(task.moduleId))}
    <div class="row-text">
      <strong>${task.title}</strong>
      <span class="muted">${moduleName(task.moduleId)} | ${task.priority} | Due: ${formatDate(task.dueDate)}</span>
      ${task.description && html`<span>${task.description}</span>`}
    </div>
    ${task.completed ? statusPill('Completed') : statusPill('Open', task.priority)}
    <div class="row-actions">
      ${orderButtons('task', task, index, tasks.length)}
      <button class="small" data-action="toggle-task" data-id="${task.id}">${task.completed ? 'Reopen' : 'Done'}</button>
      ${openLink(task.url, task.buttonText)}
      ${editButtons('task', task)}
    </div>
  </div>`;

// ---- Pages ---------------------------------------------------------------

export function modulesPage() {
  const modules = orderedModules(state);
  return html`
    ${pageHeader('Modules', 'Create modules, set assessment structure and track weighted grades')}
    <section class="two-columns">${formPanel('module')}${formPanel('assessment')}</section>
    <section class="panel"><h2>Module Order</h2>
      ${modules.length ? modules.map(moduleRow) : html`<p>No modules created yet.</p>`}
    </section>
    <section class="panel"><h2>Assessment Breakdown</h2>
      ${modules.length ? modules.map(moduleBreakdown) : html`<p>Assessments will appear here after modules are created.</p>`}
    </section>`;
}

export function tasksPage() {
  const tasks = orderedTasks(state);
  return html`
    ${pageHeader('Tasks', 'Academic tasks with priority, order and links')}
    ${formPanel('task')}
    <section class="panel"><h2>Your Tasks</h2>
      ${tasks.length ? tasks.map(taskRow) : html`<p>No tasks yet.</p>`}
    </section>`;
}

export function deleteWarning(kind, id) {
  if (kind !== 'module') return `Delete "${editingLabel(kind, id)}"?`;
  const assessments = state.assessments.filter((item) => item.moduleId === id).length;
  const tasks = state.tasks.filter((item) => item.moduleId === id).length;
  return `Delete "${displayName(moduleById(state, id))}" with its ${assessments} assessment${assessments === 1 ? '' : 's'} and ${tasks} task${tasks === 1 ? '' : 's'}?`;
}
const editingLabel = (kind, id) => {
  const item = state[COLLECTION[kind]].find((candidate) => candidate.id === id);
  return item?.name ?? item?.title;
};
