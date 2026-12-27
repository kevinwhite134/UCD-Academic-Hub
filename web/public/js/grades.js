// Grade scales and grade points published by UCD Registry (see README for sources).
export const DEFAULT_SCALE_ID = 'linear40';
export const LETTER_BASES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'NM', 'ABS'];
export const LETTER_SUFFIXES = ['+', '', '-'];

export const GRADE_POINTS = {
  'A+': 4.2,
  'A': 4,
  'A-': 3.8,
  'B+': 3.6,
  'B': 3.4,
  'B-': 3.2,
  'C+': 3,
  'C': 2.8,
  'C-': 2.6,
  'D+': 2.4,
  'D': 2.2,
  'D-': 2,
  'E+': 0,
  'E': 0,
  'E-': 0,
  'F+': 0,
  'F': 0,
  'F-': 0,
  'G+': 0,
  'G': 0,
  'G-': 0,
  'NM': 0,
  'ABS': 0,
};

export const HONOURS_BANDS = [
  { name: 'First Class Honours (1:1)', lower: 3.68, upper: 4.2 },
  { name: 'Second Class Honours, Grade 1 (2:1)', lower: 3.08, upper: 3.67 },
  { name: 'Second Class Honours, Grade 2 (2:2)', lower: 2.48, upper: 3.07 },
  { name: 'Pass', lower: 2, upper: 2.47 },
];

// Each band is [grade, lower bound (inclusive), upper bound (exclusive)].
export const SCALES = [
  {
    id: 'linear40',
    name: 'Alternative Linear 40% Pass',
    shortName: '40 Lin',
    brightspaceName: '40% Pass Linear Letter/Numeric',
    bands: [
      ['A+', 95, 100], ['A', 90, 95], ['A-', 85, 90],
      ['B+', 80, 85], ['B', 75, 80], ['B-', 70, 75],
      ['C+', 65, 70], ['C', 60, 65], ['C-', 55, 60],
      ['D+', 50, 55], ['D', 45, 50], ['D-', 40, 45],
      ['E+', 35, 40], ['E', 30, 35], ['E-', 25, 30],
      ['F+', 20, 25], ['F', 15, 20], ['F-', 10, 15],
      ['G+', 5, 10], ['G', 0.02, 5], ['G-', 0.01, 0.02],
    ],
  },
  {
    id: 'standard40',
    name: 'Standard 40% Pass',
    shortName: '40 Std',
    brightspaceName: '(Default) 40% Pass Standard Letter/Numeric',
    bands: [
      ['A+', 90, 100], ['A', 80, 90], ['A-', 70, 80],
      ['B+', 66.67, 70], ['B', 63.33, 66.67], ['B-', 60, 63.33],
      ['C+', 56.67, 60], ['C', 53.33, 56.67], ['C-', 50, 53.33],
      ['D+', 46.67, 50], ['D', 43.33, 46.67], ['D-', 40, 43.33],
      ['E+', 36.67, 40], ['E', 33.33, 36.67], ['E-', 30, 33.33],
      ['F+', 26.67, 30], ['F', 23.33, 26.67], ['F-', 20, 23.33],
      ['G+', 16.67, 20], ['G', 13.33, 16.67], ['G-', 0.01, 13.33],
    ],
  },
  {
    id: 'nonLinear50',
    name: 'Alternative Non-Linear 50% Pass',
    shortName: '50 Std',
    brightspaceName: '50% Pass Standard Letter/Numeric',
    bands: [
      ['A+', 90, 100], ['A', 80, 90], ['A-', 70, 80],
      ['B+', 67.78, 70], ['B', 65.56, 67.78], ['B-', 63.33, 65.56],
      ['C+', 61.12, 63.33], ['C', 58.89, 61.12], ['C-', 56.67, 58.89],
      ['D+', 54.43, 56.67], ['D', 52.22, 54.43], ['D-', 50, 52.22],
      ['E+', 45, 50], ['E', 40, 45], ['E-', 35, 40],
      ['F+', 30, 35], ['F', 25, 30], ['F-', 20, 25],
      ['G+', 15, 20], ['G', 10, 15], ['G-', 0.01, 10],
    ],
  },
];

export const scaleById = (id) => SCALES.find((scale) => scale.id === id) ?? SCALES[0];
export const gradePoint = (grade) => GRADE_POINTS[grade] ?? 0;

export function gradeFor(scale, percentage) {
  // Absorb floating-point noise so a sum that should be exactly 70 is not graded as 69.99999.
  const value = Math.round(percentage * 1e6) / 1e6;
  if (!(value >= 0 && value <= 100)) throw new RangeError('Percentage must be between 0 and 100.');
  const band = scale.bands.find(([, lower, upper]) => value >= lower && (value < upper || upper === 100));
  return band ? band[0] : 'NM';
}

/** Award bands are defined to two decimal places, so GPAs are rounded before they are compared. */
export const roundGpa = (gpa) => Math.round((gpa + 1e-9) * 100) / 100;

export function honoursClassification(gpa) {
  const rounded = roundGpa(gpa);
  return HONOURS_BANDS.find((band) => rounded >= band.lower && rounded <= band.upper)?.name
    ?? 'No honours classification';
}
