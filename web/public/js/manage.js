// The Modules and Tasks pages. Adding and editing happen in the panel in sheet.js.
import {
  assessmentsFor, displayName, earnedContribution, orderedModules, orderedTasks, totalWeight,
} from './calc.js';
import { formatDate } from './dates.js';
import { html } from './html.js';
import { state } from './sync.js';
import {
  ICONS, colourRule, icon, moduleColour, moduleName, moduleValue, openLink, pageHeader, percent, statusPill,
} from './ui.js';

const orderButton = (kind, item, offset, label, path, disabled) => html`
  <button class="icon-button" data-action="move" data-kind="${kind}" data-id="${item.id}" data-offset="${offset}"
    aria-label="Move ${item.name ?? item.title} ${label}" ${disabled ? 'disabled' : ''}>${icon(path)}</button>`;
const orderButtons = (kind, item, index, count) => html`<span class="order">
  ${orderButton(kind, item, -1, 'up', ICONS.up, index === 0)}${orderButton(kind, item, 1, 'down', ICONS.down, index === count - 1)}</span>`;
const editButton = (item) => html`<button class="small" data-action="edit" data-id="${item.id}" aria-label="Edit ${item.name ?? item.title}">Edit</button>`;

const assessmentRow = (a) => html`
  <div class="list-row">
    <button class="row-link" data-action="edit" data-id="${a.id}">
      <strong>${a.name} ${a.finalExam && html`<span class="tag final">FINAL</span>`}</strong>
      <span class="muted">${moduleValue(a.weight, a.moduleId)} weight | ${a.completed
        ? html`Grade: ${a.grade === null ? 'not yet' : percent(a.grade)} | Earned: ${moduleValue(earnedContribution(a), a.moduleId)}` : 'Remaining'}</span>
    </button>
    <span class="pill date-pill">${formatDate(a.dueDate)}</span>
    ${openLink(a.url)}
  </div>`;

function modulePanel(module, index, modules) {
  const assessments = assessmentsFor(state, module.id);
  const total = totalWeight(assessments);
  return html`
    <section class="panel breakdown">
      <div class="breakdown-title">${colourRule(module.colour)}
        <div class="row-text"><h2>${displayName(module)}</h2>
          <span class="muted">${[module.semester, module.academicYear].filter(Boolean).join(' - ')}</span>
          <span class="${Math.abs(total - 100) < 0.01 ? 'ok' : 'warning'}">Total weight: ${moduleValue(total, module.id)}</span></div>
        ${orderButtons('module', module, index, modules.length)}${editButton(module)}
      </div>
      ${assessments.map(assessmentRow)}
      <button class="small add-here" data-action="add" data-kind="assessment" data-module="${module.id}">${icon(ICONS.add)}Add assessment</button>
    </section>`;
}

const taskRow = (task, index, tasks) => html`
  <div class="list-row ${task.completed ? 'finished' : ''}">
    <input type="checkbox" data-change="complete-task" data-id="${task.id}" ${task.completed ? 'checked' : ''} aria-label="${task.title} done">
    ${colourRule(moduleColour(task.moduleId))}
    <button class="row-link" data-action="edit" data-id="${task.id}">
      <strong>${task.title}</strong>
      <span class="muted">${moduleName(task.moduleId)} | Due: ${formatDate(task.dueDate)}</span>
      ${task.description && html`<span>${task.description}</span>`}
    </button>
    ${task.completed ? statusPill('Completed') : statusPill(task.priority)}
    ${openLink(task.url, task.buttonText)}
    ${orderButtons('task', task, index, tasks.length)}
  </div>`;

export function modulesPage() {
  const modules = orderedModules(state);
  return html`
    ${pageHeader('Modules', 'Tap an assessment to edit it', 'module')}
    ${modules.length ? modules.map(modulePanel) : html`<section class="panel"><p>No modules yet. Use Add to create your first one.</p></section>`}`;
}

export function tasksPage() {
  const tasks = orderedTasks(state);
  return html`
    ${pageHeader('Tasks', 'Tap a task to edit it', 'task')}
    <section class="panel">
      ${tasks.length ? tasks.map(taskRow) : html`<p>No tasks yet. Use Add to create one.</p>`}
    </section>`;
}
