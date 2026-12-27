import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  averageGrade, currentGpa, gradedWeight, progressFor, projectedGpa, requiredAverage, termCalendar, upcomingDeadlines,
} from '../public/js/calc.js';
import { dateForTermWeek, relativeDate, termStart } from '../public/js/dates.js';
import { gradeFor, honoursClassification, scaleById } from '../public/js/grades.js';
import { cleanState } from '../public/js/model.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.001, `${actual} is not ${expected}`);
const module = (id, more) => ({ id, name: id, passGrade: 40, credits: 5, gradeScaleId: 'linear40', ...more });
const assessment = (moduleId, name, weight, grade, completed, more) => ({
  id: `${moduleId}-${name}`, moduleId, name, weight, grade, completed, dueDate: '2026-09-18', ...more,
});
const hub = (modules, assessments, tasks = []) => cleanState({ modules, assessments, tasks });

test('averages recorded scores without weighting them', () => {
  const scores = [assessment('a', 'Test', 90, 80, true), assessment('a', 'Quiz', 5, 0, true), assessment('a', 'Sent', 10, null, true)];
  near(averageGrade(scores), 40);
  assert.equal(averageGrade([scores[2]]), null);
});

test('leaves out work awaiting a grade but counts a recorded zero', () => {
  const work = [
    assessment('a', 'Test', 20, 68, true), assessment('a', 'Sent', 10, null, true),
    assessment('a', 'Zero', 10, 0, true), assessment('a', 'Draft', 10, 90, false),
  ];
  const progress = progressFor(module('a'), work);
  near(progress.completedWeight, 40);
  near(gradedWeight(work), 30);
  near(progress.securedGrade, 13.6);
  near(progress.remainingWeight, 70);
  near(progress.maximumPossible, 83.6);
});

test('works out pass status and the average still needed', () => {
  near(requiredAverage(30, 50, 60), 60);
  assert.equal(progressFor(module('a'), [assessment('a', 'x', 50, 80, true)]).passStatus, 'Already Passed');
  assert.equal(progressFor(module('a', { passGrade: 60 }), [assessment('a', 'x', 80, 25, true)]).passStatus, 'Mathematically Impossible');
});

test('weights GPA by credits, using each module\'s own scale', () => {
  const state = hub(
    [module('a', { gradeScaleId: 'standard40' }), module('b', { gradeScaleId: 'nonLinear50', credits: 10 })],
    [assessment('a', 'Final', 100, 80, true), assessment('b', 'Final', 100, 55, true)],
  );
  near(currentGpa(state), (4 * 5 + 2.4 * 10) / 15);
});

test('gives no final GPA until everything is graded, but does project one', () => {
  const state = hub([module('a')], [assessment('a', 'Test', 20, 72, true), assessment('a', 'Exam', 80, null, true)]);
  assert.equal(currentGpa(state), null);
  near(projectedGpa(state), 3.2);
});

test('grades sit in the right band despite floating-point noise', () => {
  assert.equal(gradeFor(scaleById('linear40'), 69.9999999999), 'B-');
  assert.equal(gradeFor(scaleById('linear40'), 100), 'A+');
  assert.equal(gradeFor(scaleById('linear40'), 0), 'NM');
  assert.throws(() => gradeFor(scaleById('linear40'), 100.5), RangeError);
});

test('classifies a GPA that falls between two published bands', () => {
  assert.equal(honoursClassification(3.675), 'First Class Honours (1:1)');
  assert.equal(honoursClassification(3.674), 'Second Class Honours, Grade 1 (2:1)');
  assert.equal(honoursClassification(1.99), 'No honours classification');
});

test('starts term on the first Monday of September', () => {
  assert.equal(termStart('2026-12-27'), '2026-09-07');
  assert.equal(termStart('2027-01-10'), '2026-09-07');
  assert.equal(termStart('2025-09-01'), '2025-09-01');
  assert.equal(dateForTermWeek(6, 4, '2026-09-07'), '2026-10-16');
  assert.equal(relativeDate('2026-12-28', '2026-12-27'), 'Tomorrow');
});

test('places deadlines in weeks and stretches the calendar to fit them', () => {
  assert.equal(termCalendar(hub([], []), '2026-09-07').lastWeek, 16);
  const state = hub([module('a')], [
    assessment('a', 'Exam', 45, null, false, { dueDate: '2026-12-11' }),
    assessment('a', 'Late', 20, null, false, { dueDate: '2027-01-11' }),
    assessment('a', 'Undated', 0, null, false, { dueDate: null }),
  ], [{ id: 't', title: 'Prep', moduleId: 'a', dueDate: '2026-09-06' }]);
  const term = termCalendar(state, '2026-09-07');
  assert.deepEqual([term.firstWeek, term.lastWeek], [0, 19]);
  assert.equal(term.deadlinesIn(14)[0].title, 'Exam');
  assert.equal(term.deadlinesIn(0)[0].title, 'Prep');
});

test('keeps finished work out of upcoming deadlines', () => {
  const state = hub([module('a')], [assessment('a', 'Done', 30, 75, true)], [{ id: 't', title: 'Read', moduleId: 'a', dueDate: '2026-09-18' }]);
  assert.deepEqual(upcomingDeadlines(state, '2026-09-18').map((item) => item.title), ['Read']);
  assert.deepEqual(upcomingDeadlines(state, '2026-09-19'), []);
});
