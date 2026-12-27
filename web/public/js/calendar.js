import {
  assessmentsFor, clamp, courseCompletion, courseSecured, displayName, moduleById, orderedModules, progressFor,
  termCalendar, termShare, totalCredits, upcomingDeadlines,
} from './calc.js';
import { addDays, formatLongDate, relativeDate, shortDate, today } from './dates.js';
import { html } from './html.js';
import { state } from './sync.js';
import {
  calendarModuleValue, calendarTermValue, colourRule, deadlineRow, decimal, emptyHub, moduleName, openLink,
  pageHeader, prefs, view,
} from './ui.js';

const weekRange = (start) => `${shortDate(start)} - ${shortDate(addDays(start, 6))}`;

function headline(items) {
  if (!items.length) return 'Nothing due next week.';
  const share = items.reduce((total, item) => total + termShare(state, item), 0);
  const modules = new Set(items.map((item) => item.moduleId)).size;
  return `${calendarTermValue(share)}${prefs.gpaPoints ? ' GPA points' : ''} of your term due next week across ${modules} module${modules === 1 ? '' : 's'}.`;
}

const progressCell = (secured, completed, format, row) => html`
  <div class="term-progress" style="grid-row:${row}" title="Grade ${format(secured)}, done ${format(completed)}">
    <span><b class="secured">${format(secured)}</b> <b class="done">${format(completed)}</b></span>
    <span class="progress-track">
      <i class="done" style="height:${clamp(completed, 0, 100)}%"></i>
      <i class="secured" style="height:${clamp(secured, 0, 100)}%"></i>
    </span>
  </div>`;

function weekCell(module, week, items, column, row) {
  const mine = items.filter((item) => item.moduleId === module.id);
  const tasksOnly = mine.every((item) => item.type === 'Task');
  const kind = tasksOnly ? 'task' : mine.every((item) => item.completed) ? 'completed' : '';
  const label = tasksOnly ? 'Task' : calendarModuleValue(mine.reduce((total, item) => total + item.weight, 0), module.id);
  const focused = mine.some((item) => item.id === view.calendar.focusId);
  return html`
    <button class="term-cell ${focused ? 'focused' : ''}" style="grid-area:${row}/${column}" data-action="week" data-week="${week}"
      aria-label="${displayName(module)}, week ${week}: ${mine.map((item) => item.title).join(', ') || 'nothing due'}">
      ${mine.length ? html`<span class="due ${kind}">${label}</span>` : html`<span class="none">-</span>`}
    </button>`;
}

function timeline(term, todayWeek, selected) {
  const modules = orderedModules(state);
  const weeks = Array.from({ length: term.lastWeek - term.firstWeek + 1 }, (_, i) => term.firstWeek + i);
  const shares = weeks.map((week) => term.deadlinesIn(week).reduce((total, item) => total + termShare(state, item), 0));
  const scale = Math.max(1, ...shares);
  const rows = modules.length + 2;
  return html`
    <div class="timeline" id="timeline" tabindex="-1">
      <div class="term-grid" style="--weeks:${weeks.length}">
        <span class="week-highlight" style="grid-area:1/${selected.week - term.firstWeek + 2}/${rows + 1}"></span>
        <span class="term-name term-axis" style="grid-row:1">Your term</span>
        ${weeks.map((week, i) => html`
          <button class="week ${week === selected.week && !selected.module ? 'active' : ''}" style="grid-area:1/${i + 2}"
            data-action="week" data-week="${week}" title="${weekRange(term.startOfWeek(week))}">
            ${week >= 1 ? week : shortDate(term.startOfWeek(week))}${week === todayWeek && html`<small>NOW</small>`}
          </button>`)}
        <span class="term-progress term-axis" style="grid-row:1">
          PROGRESS <span><b class="secured">GRADE</b> <b class="done">DONE</b></span>
        </span>
        <span class="term-name term-share" style="grid-row:2">share of grade</span>
        ${shares.map((share, i) => html`
          <span class="share" style="grid-area:2/${i + 2}">
            ${share > 0 && html`${calendarTermValue(share)}<i style="height:${Math.max(1, share / scale * 24)}px"></i>`}
          </span>`)}
        ${progressCell(courseSecured(state), courseCompletion(state), calendarTermValue, 2)}
        ${modules.map((module, i) => {
          const row = i + 3;
          const progress = progressFor(module, assessmentsFor(state, module.id));
          return html`
            <button class="term-name term-module ${selected.module === module ? 'active' : ''}" style="grid-row:${row}"
              data-action="calendar-module" data-id="${module.id}">
              ${colourRule(module.colour)}<span><strong>${module.name}</strong><small>${module.moduleCode}</small></span>
            </button>
            ${weeks.map((week, w) => weekCell(module, week, term.deadlinesIn(week), w + 2, row))}
            ${progressCell(progress.securedGrade, progress.completedWeight, (value) => calendarModuleValue(value, module.id), row)}`;
        })}
      </div>
    </div>`;
}

const detailRow = ({ id, heading, date, title, notes, type, kind, value, completed, url }) => html`
  <div class="detail-row ${completed ? 'completed' : ''} ${id === view.calendar.focusId ? 'focused' : ''}">
    <div class="detail-when">${heading && html`<strong>${heading}</strong>`}<span>${formatLongDate(date)}</span></div>
    <button class="detail-what" data-action="edit" data-id="${id}" aria-label="Edit ${title}">
      <strong>${title}</strong>
      ${notes && html`<span class="detail-notes">${notes}</span>`}
      <span class="tag ${kind}">${type}</span>
    </button>
    ${openLink(url)}
    <span class="detail-weight">${value}</span>
  </div>`;

function details(term, selected) {
  if (selected.module) {
    const items = assessmentsFor(state, selected.module.id);
    return {
      title: displayName(selected.module),
      rows: items.map((a) => detailRow({
        id: a.id, date: a.dueDate, title: a.name, url: a.url, completed: a.completed,
        notes: a.notes || (a.finalExam ? 'Final examination' : 'Assessment'),
        type: a.finalExam ? 'Final' : 'Assessment', kind: a.completed ? 'completed' : '',
        value: calendarModuleValue(a.weight, a.moduleId),
      })),
      empty: 'No assessments in this module.',
    };
  }
  const range = weekRange(term.startOfWeek(selected.week));
  return {
    title: selected.week >= 1 ? `Week ${selected.week}: ${range}` : range,
    rows: term.deadlinesIn(selected.week).map((item) => {
      const task = item.type === 'Task';
      return detailRow({
        ...item, heading: moduleName(item.moduleId), date: item.dueDate,
        kind: task ? 'task' : item.completed ? 'completed' : '',
        value: task ? 'Task' : calendarModuleValue(item.weight, item.moduleId),
      });
    }),
    empty: 'Nothing due in this week.',
  };
}

export function calendarPage() {
  const term = termCalendar(state);
  const todayWeek = term.weekOf(today());
  const selected = {
    week: clamp(view.calendar.week ?? todayWeek, term.firstWeek, term.lastWeek),
    module: moduleById(state, view.calendar.moduleId),
  };
  const detail = details(term, selected);
  const inTerm = todayWeek >= 1 && todayWeek <= term.lastWeek;
  const upcoming = upcomingDeadlines(state).filter((item) => item.type !== 'Task').slice(0, 20);
  return html`
    ${pageHeader('Calendar', 'Assessment and task deadlines by week')}
    ${!state.modules.length && emptyHub()}
    <section class="calendar-board">
      <div class="calendar-top">
        <div>
          <h2>Autumn ${term.start.slice(0, 4)}</h2>
          <p>${inTerm ? `Week ${todayWeek} of ${term.lastWeek}` : `${term.lastWeek} weeks`}</p>
        </div>
        <div class="calendar-actions">
          <p>${decimal(totalCredits(state))} credits - ${state.modules.length} modules</p>
          ${openLink('https://calendar.google.com/', 'My Timetable')}
        </div>
      </div>
      <p class="calendar-headline">${headline(term.deadlinesIn(todayWeek + 1))}</p>
      ${timeline(term, todayWeek, selected)}
      <div class="calendar-detail" id="calendar-detail">
        <h3>${detail.title}</h3>
        ${detail.rows.length ? detail.rows : html`<p class="calendar-empty">${detail.empty}</p>`}
      </div>
    </section>
    <section class="panel">
      <h2>Upcoming Deadlines</h2>
      ${upcoming.length ? upcoming.map((item) => deadlineRow(item, relativeDate(item.dueDate))) : html`<p>No upcoming deadlines.</p>`}
    </section>`;
}

/** Brings the selected week into view in the sideways-scrolling timeline. */
export function revealWeek() {
  const timelineElement = document.getElementById('timeline');
  const week = timelineElement?.querySelector('.week-highlight');
  if (!week) return;
  const nameWidth = timelineElement.querySelector('.term-name').offsetWidth;
  timelineElement.scrollLeft = week.offsetLeft - nameWidth - (timelineElement.clientWidth - nameWidth - week.offsetWidth) / 2;
}
