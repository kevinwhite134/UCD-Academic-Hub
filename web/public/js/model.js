// The shared document, and how two copies of it are merged. Used by both the browser and the server.
import { DEFAULT_SCALE_ID, SCALES } from './grades.js';
import { isIsoDate } from './dates.js';

export const PRIORITIES = ['Critical', 'High', 'Normal', 'Low'];
export const COLOURS = [
  { name: 'Blue', hex: '#2f80ed' },
  { name: 'Purple', hex: '#7c3aed' },
  { name: 'Green', hex: '#219653' },
  { name: 'Coral', hex: '#eb5757' },
  { name: 'Gold', hex: '#f2c94c' },
  { name: 'Teal', hex: '#119da4' },
];

const COLLECTIONS = ['modules', 'assessments', 'tasks'];
const MAX_ITEMS = 5000;

export const emptyState = () => ({ modules: [], assessments: [], tasks: [], deleted: {} });
export const isEmpty = (state) => COLLECTIONS.every((key) => state[key].length === 0);

// ---- Validation ----------------------------------------------------------

const text = (value, fallback = '') => (typeof value === 'string' ? value.trim().slice(0, 5000) : fallback);
const number = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const percentage = (value, fallback) => {
  const parsed = number(value, null);
  return parsed === null || parsed < 0 || parsed > 100 ? fallback : parsed;
};
const date = (value) => (isIsoDate(value) ? value : null);
const week = (value) => (Number.isInteger(value) ? value : null);
const stamp = (value) => Math.max(0, number(value, 0));

const CLEAN = {
  modules: (m) => ({
    id: m.id,
    name: text(m.name),
    moduleCode: text(m.moduleCode),
    description: text(m.description),
    colour: /^#[0-9a-f]{6}$/i.test(m.colour) ? m.colour : COLOURS[0].hex,
    passGrade: percentage(m.passGrade, 40),
    gradeScaleId: SCALES.some((scale) => scale.id === m.gradeScaleId) ? m.gradeScaleId : DEFAULT_SCALE_ID,
    credits: Math.max(0, number(m.credits, 5)),
    semester: text(m.semester),
    academicYear: text(m.academicYear),
    displayOrder: number(m.displayOrder, 0),
    updatedAt: stamp(m.updatedAt),
  }),
  assessments: (a) => ({
    id: a.id,
    moduleId: text(a.moduleId),
    name: text(a.name),
    weight: percentage(a.weight, 0),
    grade: percentage(a.grade, null),
    completed: a.completed === true,
    dueDate: date(a.dueDate),
    termWeek: week(a.termWeek),
    notes: text(a.notes),
    url: text(a.url),
    finalExam: a.finalExam === true,
    updatedAt: stamp(a.updatedAt),
  }),
  tasks: (t) => ({
    id: t.id,
    moduleId: text(t.moduleId),
    title: text(t.title),
    description: text(t.description),
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'Normal',
    dueDate: date(t.dueDate),
    termWeek: week(t.termWeek),
    completed: t.completed === true,
    url: text(t.url),
    buttonText: text(t.buttonText) || 'Open',
    displayOrder: number(t.displayOrder, 0),
    updatedAt: stamp(t.updatedAt),
  }),
};

const validId = (id) => typeof id === 'string' && /^[\w.-]{1,100}$/.test(id) && id !== '__proto__';

/** Returns a well-formed copy of untrusted input, dropping anything unusable. */
export function cleanState(input) {
  const state = emptyState();
  if (!input || typeof input !== 'object') return state;
  for (const key of COLLECTIONS) {
    if (!Array.isArray(input[key])) continue;
    const seen = new Set();
    for (const item of input[key].slice(0, MAX_ITEMS)) {
      if (!item || !validId(item.id) || seen.has(item.id)) continue;
      seen.add(item.id);
      state[key].push(CLEAN[key](item));
    }
  }
  if (input.deleted && typeof input.deleted === 'object') {
    for (const [id, at] of Object.entries(input.deleted)) {
      if (validId(id) && stamp(at) > 0) state.deleted[id] = stamp(at);
    }
  }
  return state;
}

// ---- Merging -------------------------------------------------------------

function newer(a, b) {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b; // Any fixed rule works, as long as every device agrees.
}

/**
 * Combines two copies: the most recent edit of each item wins, and a deletion beats any older edit.
 * The result is the same whichever way round, and however many times, copies are merged.
 */
export function mergeStates(a, b) {
  const merged = emptyState();
  for (const id of [...Object.keys(a.deleted), ...Object.keys(b.deleted)].sort()) {
    merged.deleted[id] = Math.max(a.deleted[id] ?? 0, b.deleted[id] ?? 0);
  }
  for (const key of COLLECTIONS) {
    const byId = new Map();
    for (const item of [...a[key], ...b[key]]) {
      byId.set(item.id, byId.has(item.id) ? newer(byId.get(item.id), item) : item);
    }
    merged[key] = [...byId.values()]
      .filter((item) => item.updatedAt > (merged.deleted[item.id] ?? -1))
      .sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  // Work added on one device to a module deleted on another goes with the module.
  const live = new Set(merged.modules.map((module) => module.id));
  const orphaned = (item) => !live.has(item.moduleId) && merged.deleted[item.moduleId] !== undefined;
  merged.assessments = merged.assessments.filter((item) => !orphaned(item));
  merged.tasks = merged.tasks.filter((item) => !orphaned(item));
  return merged;
}

export const sameState = (a, b) => JSON.stringify(mergeStates(a, a)) === JSON.stringify(mergeStates(b, b));

// ---- Edits ---------------------------------------------------------------

// Never step backwards, even if this device's clock is behind the one that made the last edit.
const nextStamp = (previous = 0) => Math.max(Date.now(), previous + 1);

export function upsert(state, key, item) {
  const index = state[key].findIndex((existing) => existing.id === item.id);
  const previous = Math.max(state[key][index]?.updatedAt ?? 0, state.deleted[item.id] ?? 0);
  const saved = CLEAN[key]({ ...item, updatedAt: nextStamp(previous) });
  if (index < 0) state[key].push(saved);
  else state[key][index] = saved;
  return saved;
}

export function remove(state, key, id) {
  const item = state[key].find((existing) => existing.id === id);
  if (!item) return;
  state.deleted[id] = nextStamp(item.updatedAt);
  state[key] = state[key].filter((existing) => existing.id !== id);
}

export function removeModule(state, id) {
  for (const key of ['assessments', 'tasks']) {
    state[key].filter((item) => item.moduleId === id).forEach((item) => remove(state, key, item.id));
  }
  remove(state, 'modules', id);
}

export const nextOrder = (items) => Math.max(-1, ...items.map((item) => item.displayOrder)) + 1;

/** Moves an item up (-1) or down (+1) in an already ordered list. */
export function move(state, key, ordered, id, offset) {
  const index = ordered.findIndex((item) => item.id === id);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= ordered.length) return;
  const reordered = [...ordered];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  reordered.forEach((item, order) => {
    if (item.displayOrder !== order) upsert(state, key, { ...item, displayOrder: order });
  });
}
