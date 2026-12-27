import { gradeFor, gradePoint, scaleById } from './grades.js';
import { addDays, daysBetween, termStart, today } from './dates.js';

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---- Lookups -------------------------------------------------------------

export const displayName = (module) => (module.moduleCode ? `${module.moduleCode} - ${module.name}` : module.name);
export const orderedModules = (state) => [...state.modules]
  .sort((a, b) => a.displayOrder - b.displayOrder || compareText(a.moduleCode, b.moduleCode) || compareText(a.id, b.id));
export const orderedTasks = (state) => [...state.tasks]
  .sort((a, b) => a.displayOrder - b.displayOrder || compareText(a.title, b.title) || compareText(a.id, b.id));
export const moduleById = (state, id) => state.modules.find((module) => module.id === id);
export const assessmentsFor = (state, moduleId) => state.assessments
  .filter((assessment) => assessment.moduleId === moduleId)
  .sort((a, b) => compareText(a.dueDate ?? '9999', b.dueDate ?? '9999') || compareText(a.name, b.name));
export const totalCredits = (state) => sum(state.modules, (module) => module.credits);
export const creditShare = (state, moduleId) => {
  const credits = totalCredits(state);
  return credits > 0 ? (moduleById(state, moduleId)?.credits ?? 0) / credits : 0;
};

// ---- Module progress -----------------------------------------------------

const isGraded = (assessment) => assessment.completed && assessment.grade !== null;
export const earnedContribution = (assessment) => (isGraded(assessment) ? assessment.weight * assessment.grade / 100 : 0);
export const gradedWeight = (assessments) => sum(assessments.filter(isGraded), (a) => a.weight);
export const totalWeight = (assessments) => sum(assessments, (a) => a.weight);

/** Unweighted mean of every recorded score, or null when there are none. */
export function averageGrade(assessments) {
  const scored = assessments.filter((a) => a.grade !== null);
  return scored.length ? sum(scored, (a) => a.grade) / scored.length : null;
}

export function requiredAverage(secured, remainingWeight, target) {
  if (target <= secured) return 0;
  if (remainingWeight <= 0) return Infinity;
  return (target - secured) / remainingWeight * 100;
}

function passStatus(secured, required, passGrade) {
  if (secured >= passGrade) return 'Already Passed';
  if (required > 100) return 'Mathematically Impossible';
  return required <= 65 ? 'On Track' : 'At Risk';
}

export function progressFor(module, assessments) {
  const secured = sum(assessments, earnedContribution);
  const graded = gradedWeight(assessments);
  const remaining = Math.max(0, 100 - graded);
  const required = requiredAverage(secured, remaining, module.passGrade);
  const total = totalWeight(assessments);
  return {
    totalWeight: total,
    weightsComplete: Math.abs(total - 100) < 0.01,
    completedWeight: clamp(sum(assessments.filter((a) => a.completed), (a) => a.weight), 0, 100),
    gradedWeight: graded,
    securedGrade: clamp(secured, 0, 100),
    remainingWeight: clamp(remaining, 0, 100),
    requiredToPass: required,
    passStatus: passStatus(secured, required, module.passGrade),
    maximumPossible: clamp(clamp(secured, 0, 100) + remaining, 0, 100),
  };
}

// ---- Whole course --------------------------------------------------------

function creditWeighted(state, pick) {
  const credits = totalCredits(state);
  return credits > 0
    ? sum(state.modules, (module) => pick(module, assessmentsFor(state, module.id)) * module.credits) / credits
    : 0;
}
export const courseCompletion = (state) => creditWeighted(state, (module, items) => gradedWeight(items));
export const courseSecured = (state) => creditWeighted(state, (module, items) => progressFor(module, items).securedGrade);

function gpaOver(state, percentageFor) {
  let points = 0;
  let credits = 0;
  for (const module of state.modules) {
    if (module.credits <= 0) continue;
    const percentage = percentageFor(progressFor(module, assessmentsFor(state, module.id)));
    if (percentage === null) continue;
    points += gradePoint(gradeFor(scaleById(module.gradeScaleId), clamp(percentage, 0, 100))) * module.credits;
    credits += module.credits;
  }
  return credits > 0 ? points / credits : null;
}

/** GPA over fully graded modules only. */
export const currentGpa = (state) => gpaOver(state, (p) => (p.gradedWeight >= 99.99 ? p.securedGrade : null));

/** GPA if the rest of each started module goes as well as its graded work so far. */
export const projectedGpa = (state) => gpaOver(state, (p) => {
  if (p.gradedWeight <= 0) return null;
  return p.gradedWeight >= 99.99 ? p.securedGrade : p.securedGrade / p.gradedWeight * 100;
});

// ---- Deadlines -----------------------------------------------------------

export function allDeadlines(state, includeCompleted) {
  return [
    ...state.assessments.map((a) => ({
      id: a.id, type: 'Assessment', title: a.name, moduleId: a.moduleId, dueDate: a.dueDate,
      url: a.url, priority: '', completed: a.completed, weight: a.weight,
    })),
    ...state.tasks.map((t) => ({
      id: t.id, type: 'Task', title: t.title, moduleId: t.moduleId, dueDate: t.dueDate,
      url: t.url, priority: t.priority, completed: t.completed, weight: 0,
    })),
  ].filter((item) => includeCompleted || !item.completed);
}

const byDueDate = (a, b) => compareText(a.dueDate, b.dueDate) || compareText(a.title, b.title);

export function upcomingDeadlines(state, now = today()) {
  return allDeadlines(state, false).filter((item) => item.dueDate && item.dueDate >= now).sort(byDueDate);
}

/** Share of the whole term's marks carried by one deadline. */
export const termShare = (state, item) => item.weight * creditShare(state, item.moduleId);

const DEFAULT_WEEKS = 16;

export function termCalendar(state, start = termStart()) {
  const weekOf = (date) => Math.floor(daysBetween(start, date) / 7) + 1;
  const weeks = new Map();
  for (const item of allDeadlines(state, true).filter((d) => d.dueDate).sort(byDueDate)) {
    const week = weekOf(item.dueDate);
    weeks.set(week, [...(weeks.get(week) ?? []), item]);
  }
  return {
    start,
    weekOf,
    firstWeek: Math.min(1, ...weeks.keys()),
    lastWeek: Math.max(DEFAULT_WEEKS, ...weeks.keys()),
    startOfWeek: (week) => addDays(start, (week - 1) * 7),
    deadlinesIn: (week) => weeks.get(week) ?? [],
  };
}
