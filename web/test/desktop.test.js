// The fixtures were written by the desktop app's own Java classes, so this checks the two apps agree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assessmentsFor, averageGrade, currentGpa, orderedModules, progressFor, termCalendar } from '../public/js/calc.js';
import { gradeFor, scaleById } from '../public/js/grades.js';
import { cleanState } from '../public/js/model.js';
import { readDesktopFile, writeDesktopFile } from '../public/js/properties.js';

const read = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');
const state = cleanState(readDesktopFile(read('desktop.properties')));
const expected = JSON.parse(read('desktop-expected.json'));

test('imports text exactly, including escapes, accents and line breaks', () => {
  assert.deepEqual(orderedModules(state).map((module) => module.name), [
    'Software Engineering', 'Algorithms: Theory & Practice', 'Gaeilge — Scríobh', 'C# = Fun!', 'Networks', 'Databases \\ SQL',
  ]);
  assert.equal(state.modules[1].description, 'Line one\nLine two\t<b>tab</b>');
  assert.equal(state.assessments[0].notes, 'a=b:c #x');
  assert.equal(state.assessments[1].termWeek, 6);
  assert.equal(state.tasks[1].dueDate, null);
});

test('calculates the same figures as the desktop app', () => {
  const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
  for (const module of state.modules) {
    const { passStatus, letter, average, order, requiredToPass, ...numbers } = expected.modules[module.id];
    const assessments = assessmentsFor(state, module.id);
    const progress = progressFor(module, assessments);
    for (const [name, value] of Object.entries(numbers)) near(progress[name], value, `${module.id} ${name}`);
    if (requiredToPass === null) assert.equal(progress.requiredToPass, Infinity);
    else near(progress.requiredToPass, requiredToPass, 'requiredToPass');
    assert.equal(progress.passStatus, passStatus);
    assert.equal(gradeFor(scaleById(module.gradeScaleId), progress.maximumPossible), letter);
    if (average === null) assert.equal(averageGrade(assessments), null);
    else near(averageGrade(assessments), average, 'average');
    assert.deepEqual(assessments.map((assessment) => assessment.id), order);
  }
  near(currentGpa(state), expected.currentGpa, 'GPA');
  const term = termCalendar(state, '2026-09-07');
  assert.deepEqual([term.firstWeek, term.lastWeek], [expected.firstWeek, expected.lastWeek]);
  for (let week = term.firstWeek; week <= term.lastWeek; week++) {
    assert.equal(term.deadlinesIn(week).length, expected.weeks[week] ?? 0, `week ${week}`);
  }
});

test('a backup reads back identically', () => {
  assert.deepEqual(cleanState(readDesktopFile(writeDesktopFile(state))), state);
});

test('refuses a file that is not a data file', () => {
  assert.throws(() => readDesktopFile('hello = world'), /not an Academic Hub data file/);
});
