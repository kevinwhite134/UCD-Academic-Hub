import {
  GRADE_POINTS, HONOURS_BANDS, LETTER_BASES, LETTER_SUFFIXES, SCALES, DEFAULT_SCALE_ID, gradeFor, gradePoint,
  honoursClassification, roundGpa, scaleById,
} from './grades.js';
import { html } from './html.js';
import { field, gpaText, options, pageHeader, parseNumber, point, view } from './ui.js';

const FIXED = ['NM', 'ABS'];

export function startCalculator(count) {
  view.gpa.subjects = Array.from({ length: count }, () => ({ scaleId: DEFAULT_SCALE_ID, percentage: '', base: 'A', suffix: '' }));
}

function calculate(subject) {
  if (view.gpa.mode === 'letter') {
    const grade = subject.base + (FIXED.includes(subject.base) ? '' : subject.suffix);
    return { input: grade, grade, points: gradePoint(grade) };
  }
  const percentage = parseNumber(subject.percentage);
  if (percentage === null) return { input: 'No percentage', grade: '-', points: 0 };
  if (!(percentage >= 0 && percentage <= 100)) return { input: subject.percentage, grade: 'Invalid', points: 0 };
  const scale = scaleById(subject.scaleId);
  const grade = gradeFor(scale, percentage);
  return { input: `${percentage}% using ${scale.name}`, grade, points: gradePoint(grade) };
}

export function gpaResults() {
  const results = view.gpa.subjects.map(calculate);
  const gpa = roundGpa(results.reduce((total, result) => total + result.points, 0) / results.length);
  return html`
    <h2>Calculated Results</h2>
    <p class="gpa-total"><strong>GPA ${gpaText(gpa)}</strong><span>${honoursClassification(gpa)}</span></p>
    <div class="table-scroll"><table>
      <thead><tr><th>Subject</th><th>Input</th><th>Grade</th><th>GPA point</th></tr></thead>
      <tbody>${results.map((result, i) => html`
        <tr><td>Subject ${i + 1}</td><td>${result.input}</td><td>${result.grade}</td><td>${point(result.points)}</td></tr>`)}</tbody>
    </table></div>`;
}

const toggle = (action, index, value, label, selected, disabled = false) => html`
  <button data-action="${action}" data-index="${index}" data-value="${value}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>${label}</button>`;

const subjectCard = (subject, i) => html`
  <div class="panel subject">
    <h3>Subject ${i + 1}</h3>
    ${view.gpa.mode === 'percentage' ? html`
      <div class="segmented" role="group" aria-label="Grade scale">
        ${SCALES.map((scale) => toggle('gpa-scale', i, scale.id, scale.shortName, scale.id === subject.scaleId))}
      </div>
      ${field('Percentage', html`<input type="text" inputmode="decimal" autocomplete="off" data-input="gpa-percentage" data-index="${i}"
        value="${subject.percentage}" placeholder="0-100">`)}` : html`
      ${field('Letter grade', html`<select data-change="gpa-base" data-index="${i}">
        ${options(LETTER_BASES.map((base) => [base, base]), subject.base)}</select>`)}
      <div class="segmented" role="group" aria-label="Plus or minus">
        ${LETTER_SUFFIXES.map((suffix) => toggle('gpa-suffix', i, suffix, suffix || 'plain', suffix === subject.suffix, FIXED.includes(subject.base)))}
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
  if (!view.gpa.subjects) {
    return html`
      ${pageHeader('GPA Calculator', 'A quick what-if, separate from your saved modules')}
      <section class="panel"><h2>How many subjects?</h2>
        <div class="counts">${Array.from({ length: 10 }, (_, i) => html`<button data-action="gpa-start" data-count="${i + 1}">${i + 1}</button>`)}</div>
      </section>`;
  }
  return html`
    ${pageHeader('GPA Calculator', 'UCD percentage and letter-grade conversion')}
    <div class="calculator-bar">
      <button data-action="gpa-reset">Change Subjects</button>
      <div class="segmented" role="group" aria-label="Input type">
        ${toggle('gpa-mode', '', 'percentage', 'Percentages', view.gpa.mode === 'percentage')}
        ${toggle('gpa-mode', '', 'letter', 'Letter grades', view.gpa.mode === 'letter')}
      </div>
    </div>
    <section class="subjects">${view.gpa.subjects.map(subjectCard)}</section>
    <section class="panel" id="gpa-results" aria-live="polite">${gpaResults()}</section>
    ${reference()}`;
}
