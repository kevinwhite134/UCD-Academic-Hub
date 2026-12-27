import {
  GRADE_POINTS, HONOURS_BANDS, LETTER_BASES, LETTER_SUFFIXES, SCALES, DEFAULT_SCALE_ID, gradeFor, gradePoint,
  honoursClassification, roundGpa, scaleById,
} from './grades.js';
import { html } from './html.js';
import { ICONS, field, gpaText, icon, options, pageHeader, parseNumber, point, view } from './ui.js';

const FIXED = ['NM', 'ABS'];

const START_WITH = 3;
export function addSubject() {
  view.gpa.subjects ??= [];
  const scaleId = view.gpa.subjects.at(-1)?.scaleId ?? DEFAULT_SCALE_ID; // Most people use one scale throughout.
  view.gpa.subjects.push({ scaleId, percentage: '', base: '', suffix: '' });
}

function calculate(subject) {
  if (view.gpa.mode === 'letter') {
    if (!subject.base) return { input: 'No grade yet', grade: '-', points: null };
    const grade = subject.base + (FIXED.includes(subject.base) ? '' : subject.suffix);
    return { input: grade, grade, points: gradePoint(grade) };
  }
  const percentage = parseNumber(subject.percentage);
  if (percentage === null) return { input: 'No percentage yet', grade: '-', points: null };
  if (!(percentage >= 0 && percentage <= 100)) return { input: subject.percentage, grade: 'Use 0 to 100', points: null };
  const scale = scaleById(subject.scaleId);
  const grade = gradeFor(scale, percentage);
  return { input: `${percentage}% using ${scale.name}`, grade, points: gradePoint(grade) };
}

export function gpaResults() {
  const results = view.gpa.subjects.map(calculate);
  const counted = results.filter((result) => result.points !== null);
  const gpa = counted.length ? roundGpa(counted.reduce((total, result) => total + result.points, 0) / counted.length) : null;
  return html`
    <h2>Calculated Results</h2>
    <p class="gpa-total">${gpa === null
      ? html`<strong>GPA -</strong><span>Enter a mark to start</span>` : html`<strong>GPA ${gpaText(gpa)}</strong><span>${honoursClassification(gpa)}</span>`}</p>`;
}

/** Kept below the subjects, so the boxes stay still while marks are typed. */
export function gpaBreakdown() {
  return html`
    <h2>Breakdown</h2>
    <div class="table-scroll"><table>
      <thead><tr><th>Subject</th><th>Input</th><th>Grade</th><th>GPA point</th></tr></thead>
      <tbody>${view.gpa.subjects.map(calculate).map((result, i) => html`
        <tr><td>Subject ${i + 1}</td><td>${result.input}</td><td>${result.grade}</td><td>${result.points === null ? '-' : point(result.points)}</td></tr>`)}</tbody>
    </table></div>`;
}

const toggle = (action, index, value, label, selected, disabled = false) => html`
  <button data-action="${action}" data-index="${index}" data-value="${value}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>${label}</button>`;

const subjectCard = (subject, i, all) => html`
  <div class="panel subject">
    <div class="subject-title"><h3>Subject ${i + 1}</h3>
      <button class="icon-button" data-action="gpa-remove" data-index="${i}" aria-label="Remove subject ${i + 1}" ${all.length === 1 ? 'disabled' : ''}>${icon(ICONS.close)}</button></div>
    ${view.gpa.mode === 'percentage' ? html`
      <div class="segmented" role="group" aria-label="Grade scale">
        ${SCALES.map((scale) => toggle('gpa-scale', i, scale.id, scale.shortName, scale.id === subject.scaleId))}
      </div>
      ${field('Percentage', html`<input type="text" inputmode="decimal" autocomplete="off" data-input="gpa-percentage" data-index="${i}"
        value="${subject.percentage}" placeholder="0-100">`)}` : html`
      ${field('Letter grade', html`<select data-change="gpa-base" data-index="${i}">
        ${options([['', 'Choose a grade'], ...LETTER_BASES.map((base) => [base, base])], subject.base)}</select>`)}
      <div class="segmented" role="group" aria-label="Plus or minus">
        ${LETTER_SUFFIXES.map((suffix) => toggle('gpa-suffix', i, suffix, suffix || 'plain', suffix === subject.suffix, !subject.base || FIXED.includes(subject.base)))}
      </div>`}
  </div>`;

const bandRange = ([, lower, upper]) => (upper === 100 ? `≥${lower} to 100` : `≥${lower} to <${upper}`);
const table = (headings, rows) => html`
  <table><thead><tr>${headings.map((heading) => html`<th>${heading}</th>`)}</tr></thead>
    <tbody>${rows.map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}</tbody></table>`;

const reference = () => html`
  <section class="panel"><h2>UCD Grade Scales And Grade Points</h2>
    <div class="reference">
      ${SCALES.map((scale) => html`<details><summary>${scale.name}</summary>
        <p class="muted">Brightspace: ${scale.brightspaceName}</p>
        ${table(['Grade', 'Percentage'], [...scale.bands.map((band) => [band[0], bandRange(band)]), ['NM', '0 to <0.01']])}</details>`)}
      <details><summary>Award classification</summary>
        ${table(['Award', 'GPA range'], HONOURS_BANDS.map((band) => [band.name, `${gpaText(band.lower)} - ${gpaText(band.upper)}`]))}</details>
      <details><summary>Grade points</summary>
        ${table(['Grade', 'GPA point'], Object.entries(GRADE_POINTS).map(([grade, points]) => [grade, point(points)]))}</details>
    </div>
    <p class="muted">Sources: UCD Registry grade scales. Standard 40% pass, Alternative Linear 40% pass, Alternative Non-Linear 50% pass, and UCD module grade points.</p>
  </section>`;

export function gpaPage() {
  if (!view.gpa.subjects) for (let i = 0; i < START_WITH; i++) addSubject();
  return html`
    ${pageHeader('GPA Calculator', 'A quick what-if, separate from your saved modules', null)}
    <section class="panel" id="gpa-results" aria-live="polite">${gpaResults()}</section>
    <div class="calculator-bar">
      <div class="segmented" role="group" aria-label="Input type">
        ${toggle('gpa-mode', '', 'percentage', 'Percentages', view.gpa.mode === 'percentage')}
        ${toggle('gpa-mode', '', 'letter', 'Letter grades', view.gpa.mode === 'letter')}
      </div>
    </div>
    <section class="subjects">${view.gpa.subjects.map(subjectCard)}
      <button class="add-subject" data-action="gpa-add">${icon(ICONS.add)}Add a subject</button></section>
    <section class="panel" id="gpa-breakdown">${gpaBreakdown()}</section>
    ${reference()}`;
}
