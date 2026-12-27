import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanState, emptyState, mergeStates, move, remove, removeModule, sameState, upsert } from '../public/js/model.js';
import { orderedModules } from '../public/js/calc.js';

const copy = (state) => structuredClone(state);
function shared() {
  const state = emptyState();
  upsert(state, 'modules', { id: 'm', name: 'Algorithms' });
  upsert(state, 'assessments', { id: 'a', moduleId: 'm', name: 'Test' });
  upsert(state, 'assessments', { id: 'b', moduleId: 'm', name: 'Exam' });
  return state;
}
const mergedBothWays = (x, y) => {
  const merged = mergeStates(x, y);
  assert.deepEqual(mergeStates(y, x), merged, 'order must not matter');
  assert.deepEqual(mergeStates(merged, x), merged, 'merging again must change nothing');
  return merged;
};

test('keeps edits made on two devices at once', () => {
  const base = shared();
  const phone = copy(base);
  const laptop = copy(base);
  upsert(phone, 'assessments', { ...phone.assessments[0], grade: 80, completed: true });
  upsert(laptop, 'assessments', { ...laptop.assessments[1], weight: 60 });
  upsert(laptop, 'tasks', { id: 't', title: 'Revise' });
  const merged = mergedBothWays(phone, laptop);
  assert.equal(merged.assessments.find((item) => item.id === 'a').grade, 80);
  assert.equal(merged.assessments.find((item) => item.id === 'b').weight, 60);
  assert.equal(merged.tasks.length, 1);
});

test('the latest edit to the same item wins', () => {
  const phone = shared();
  const laptop = copy(phone);
  upsert(phone, 'modules', { ...phone.modules[0], name: 'First' });
  upsert(laptop, 'modules', { ...laptop.modules[0], name: 'Second', updatedAt: 0 });
  laptop.modules[0].updatedAt = phone.modules[0].updatedAt + 5;
  assert.equal(mergedBothWays(phone, laptop).modules[0].name, 'Second');
});

test('a deletion is not undone by a device that still has the item', () => {
  const phone = shared();
  const laptop = copy(phone);
  remove(phone, 'assessments', 'a');
  assert.deepEqual(mergedBothWays(phone, laptop).assessments.map((item) => item.id), ['b']);
});

test('deleting a module takes its work with it, including work added elsewhere meanwhile', () => {
  const phone = shared();
  const laptop = copy(phone);
  removeModule(phone, 'm');
  upsert(laptop, 'assessments', { id: 'c', moduleId: 'm', name: 'New' });
  upsert(laptop, 'tasks', { id: 'general', moduleId: '', title: 'Keep me' });
  const merged = mergedBothWays(phone, laptop);
  assert.deepEqual([merged.modules, merged.assessments], [[], []]);
  assert.equal(merged.tasks.length, 1);
});

test('re-importing a deleted item brings it back', () => {
  const state = shared();
  const other = copy(state);
  const item = state.assessments[0];
  remove(state, 'assessments', 'a');
  upsert(state, 'assessments', item);
  assert.equal(mergedBothWays(state, other).assessments.length, 2);
});

test('reordering touches only what moved', () => {
  const state = emptyState();
  ['x', 'y', 'z'].forEach((id, displayOrder) => upsert(state, 'modules', { id, name: id, displayOrder }));
  const untouched = state.modules[0].updatedAt;
  move(state, 'modules', orderedModules(state), 'z', -1);
  assert.deepEqual(orderedModules(state).map((module) => module.id), ['x', 'z', 'y']);
  assert.equal(state.modules[0].updatedAt, untouched);
});

test('untrusted input is reduced to well-formed data', () => {
  const state = cleanState({
    modules: [{ id: 'm', name: 5, colour: 'red;background:url(x)', passGrade: 900, credits: -1 }, { id: '../x' }, null, { id: 'm' }],
    assessments: 'nope',
    deleted: { m2: 'soon', m3: 12 },
  });
  assert.equal(state.modules.length, 1);
  assert.deepEqual([state.modules[0].colour, state.modules[0].passGrade, state.modules[0].credits], ['#2f80ed', 40, 0]);
  assert.deepEqual(state.assessments, []);
  assert.deepEqual(state.deleted, { m3: 12 });
  assert.ok(sameState(state, cleanState(copy(state))));
});
