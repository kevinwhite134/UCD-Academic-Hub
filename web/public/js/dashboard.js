import {
  assessmentsFor, averageGrade, courseCompletion, courseSecured, displayName, orderedModules, orderedTasks, progressFor,
  projectedGpa, upcomingDeadlines,
} from './calc.js';
import { formatDate, relativeDate } from './dates.js';
import { gradeFor, scaleById } from './grades.js';
import { html } from './html.js';
import { PRIORITIES } from './model.js';
import { state } from './sync.js';
import {
  colourRule, deadlineRow, decimal, editable, emptyHub, gpaText, moduleColour, moduleName, moduleValue, openLink, pageHeader, percent, ring,
  statusPill,
} from './ui.js';

const ACCENT = '#00e5ff';
const averageText = (assessments) => {
  const average = averageGrade(assessments);
  return average === null ? '-' : percent(average);
};

const metric = (label, value, detail = '') => html`
  <div class="metric panel"><span class="label">${label}</span><strong>${value}</strong>${detail && html`<span class="muted">${detail}</span>`}</div>`;

const stats = (entries) => html`<dl class="ring-stats">${entries.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>`;

function summary(deadlines) {
  const secured = courseSecured(state);
  const completed = courseCompletion(state);
  const gpa = projectedGpa(state);
  const [next] = deadlines;
  return html`
    <section class="metrics">
      ${metric('Current Grade Average', averageText(state.assessments))}
      <div class="metric panel completion">
        <span class="label">Course Completion</span>
        <div class="metric-ring">
          ${ring({ size: 80, stroke: 6.5, completed, secured, colour: ACCENT, text: percent(secured), caption: 'secured' })}
          ${stats([['Got', percent(secured)], ['Complete', percent(completed)], ['Lost', percent(Math.max(0, completed - secured))]])}
        </div>
      </div>
      ${metric('On-track GPA', gpa === null ? '-' : gpaText(gpa))}
      ${metric('Next Deadline', next ? relativeDate(next.dueDate) : 'None', next ? `${moduleName(next.moduleId)} - ${next.title}` : 'No upcoming dates')}
    </section>`;
}

const overview = (cards) => html`
  <nav class="overview panel" aria-label="Jump to a module">
    ${cards.map(({ module, progress }) => html`
      <button data-action="jump" data-id="${module.id}">
        ${ring({
          size: 66, stroke: 6, completed: progress.completedWeight, secured: progress.securedGrade, colour: module.colour,
          pass: module.passGrade, text: moduleValue(progress.securedGrade, module.id),
        })}
        <span>${displayName(module)}</span>
      </button>`)}
  </nav>`;

const checklistRow = (assessment) => html`
  <div class="check-row ${assessment.completed ? 'completed' : ''}">
    <input type="checkbox" data-change="complete" data-id="${assessment.id}" ${assessment.completed ? 'checked' : ''}
      aria-label="${assessment.name} completed">
    <button class="check-body" data-action="edit" data-id="${assessment.id}">
      <strong>${assessment.name} ${assessment.finalExam && html`<span class="tag final">FINAL</span>`}</strong>
      <span class="check-meta">${moduleValue(assessment.weight, assessment.moduleId)} | ${formatDate(assessment.dueDate)}</span>
    </button>
    ${openLink(assessment.url)}
    ${assessment.completed && html`
      <label class="grade-entry"><input type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="Grade" data-change="grade"
        data-id="${assessment.id}" value="${editable(assessment.grade)}" aria-label="Grade for ${assessment.name}, out of 100">%</label>`}
  </div>`;

function moduleCard({ module, assessments, progress }) {
  const next = assessments.find((assessment) => !assessment.completed);
  const letter = gradeFor(scaleById(module.gradeScaleId), progress.maximumPossible);
  const value = (amount) => moduleValue(amount, module.id);
  return html`
    <article class="module-card" id="module-${module.id}" style="--module:${module.colour}">
      <header>
        <div><span class="label">${module.moduleCode || 'Module'}</span><h3>${module.name}</h3></div>
        ${statusPill(progress.passStatus)}
      </header>
      <div class="module-ring">
        ${ring({
          size: 124, stroke: 9, completed: progress.completedWeight, secured: progress.securedGrade, colour: module.colour,
          pass: module.passGrade, text: value(progress.securedGrade), caption: 'secured',
        })}
        ${stats([['Complete', value(progress.completedWeight)], ['Pass mark', value(module.passGrade)],
          ['Lost', value(Math.max(0, progress.gradedWeight - progress.securedGrade))]])}
      </div>
      <div class="module-fact">
        <span>Maximum possible<small>if all remaining assessments score 100%</small></span>
        <strong>${percent(progress.maximumPossible)} (${letter})</strong>
      </div>
      <div class="module-fact"><span>Average score per test</span><strong>${averageText(assessments)}</strong></div>
      <div class="checklist">
        <span class="label">Assignments</span>
        ${assessments.length ? assessments.map(checklistRow) : html`<p class="muted">No assignments added yet.</p>`}
      </div>
      <p class="module-next">${next ? `Next assessment: ${next.name} - ${formatDate(next.dueDate)}` : 'No remaining assessments.'}</p>
      <footer>
        <span class="${progress.weightsComplete ? 'ok' : 'warning'}">Assessment weights: ${value(progress.totalWeight)}</span>
        <span class="pill credits">${decimal(module.credits)} credits</span>
      </footer>
      <div class="card-actions"><button class="small" data-action="edit" data-id="${module.id}">Edit module</button>
        <button class="small" data-action="add" data-kind="assessment" data-module="${module.id}">Add assessment</button></div>
    </article>`;
}

const attentionRow = (task) => html`
  <div class="list-row">
    <input type="checkbox" data-change="complete-task" data-id="${task.id}" aria-label="${task.title} done">
    ${colourRule(moduleColour(task.moduleId))}
    <button class="row-link" data-action="edit" data-id="${task.id}">
      <strong>${task.title}</strong>
      <span class="muted">${moduleName(task.moduleId)} | Due: ${formatDate(task.dueDate)}</span>
      ${task.description && html`<span>${task.description}</span>`}
    </button>
    ${statusPill(task.priority)}
    ${openLink(task.url, task.buttonText)}
  </div>`;

export function dashboardPage() {
  const cards = orderedModules(state).map((module) => {
    const assessments = assessmentsFor(state, module.id);
    return { module, assessments, progress: progressFor(module, assessments) };
  });
  const deadlines = upcomingDeadlines(state).filter((item) => item.type !== 'Task');
  const tasks = orderedTasks(state).filter((task) => !task.completed)
    .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority)).slice(0, 5);
  return html`
    ${pageHeader('Dashboard')}
    ${summary(deadlines)}
    ${cards.length ? html`
      ${overview(cards)}
      <h2>Current Modules</h2>
      <section class="module-grid">${cards.map(moduleCard)}</section>` : emptyHub()}
    <section class="two-columns">
      <div class="panel"><h2>Upcoming Deadlines</h2>
        ${deadlines.length ? deadlines.slice(0, 6).map((item) => deadlineRow(item, relativeDate(item.dueDate))) : html`<p>No upcoming deadlines.</p>`}
      </div>
      <div class="panel"><h2>Tasks Requiring Attention</h2>
        ${tasks.length ? tasks.map(attentionRow) : html`<p>No open tasks.</p>`}
      </div>
    </section>`;
}
