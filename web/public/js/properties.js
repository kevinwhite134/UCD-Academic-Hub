// Reads and writes the desktop app's academic-hub.properties file (Java Properties format).

const FIELDS = {
  module: {
    id: ['id'], name: ['name'], moduleCode: ['module_code'], description: ['description'], colour: ['colour'],
    passGrade: ['pass_grade', 'number'], gradeScaleId: ['grade_scale'], credits: ['credits', 'number'],
    semester: ['semester'], academicYear: ['academic_year'], displayOrder: ['display_order', 'number'],
  },
  assessment: {
    id: ['id'], moduleId: ['module_id'], name: ['name'], weight: ['weight', 'number'], grade: ['grade', 'number'],
    completed: ['completed', 'boolean'], dueDate: ['due_date'], notes: ['notes'], url: ['url'],
    finalExam: ['final_exam', 'boolean'], termWeek: ['term_week', 'number'],
  },
  task: {
    id: ['id'], moduleId: ['module_id'], title: ['title'], description: ['description'], priority: ['priority'],
    dueDate: ['due_date'], completed: ['completed', 'boolean'], url: ['url'], buttonText: ['button_text'],
    displayOrder: ['display_order', 'number'], termWeek: ['term_week', 'number'],
  },
};
const COLLECTION = { module: 'modules', assessment: 'assessments', task: 'tasks' };
const ESCAPES = { t: '\t', n: '\n', r: '\r', f: '\f' };

const unescape = (value) => value.replace(/\\(?:u([0-9a-fA-F]{4})|([\s\S]))/g, (match, hex, char) => (
  hex ? String.fromCharCode(parseInt(hex, 16)) : ESCAPES[char] ?? char
));

export function parseProperties(source) {
  const properties = new Map();
  const lines = source.split(/\r\n|\r|\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trimStart();
    if (!line || line[0] === '#' || line[0] === '!') continue;
    // An odd number of trailing backslashes continues the entry on the next line.
    while (/(?:^|[^\\])(?:\\\\)*\\$/.test(line) && i + 1 < lines.length) {
      line = line.slice(0, -1) + lines[++i].trimStart();
    }
    const [, key, value] = line.match(/^((?:\\.|[^\\\s=:])*)\s*[=:]?\s*(.*)$/s);
    properties.set(unescape(key), unescape(value));
  }
  return properties;
}

function convert(raw, type) {
  if (type === 'boolean') return raw.toLowerCase() === 'true';
  if (type === 'number') return raw === '' || Number.isNaN(Number(raw)) ? undefined : Number(raw);
  return raw;
}

/** Returns raw items for cleanState(), or throws if the file is not an Academic Hub data file. */
export function readDesktopFile(source) {
  const properties = parseProperties(source);
  if (!properties.has('module.count')) throw new Error('This is not an Academic Hub data file.');
  const result = { modules: [], assessments: [], tasks: [], deleted: {} };
  for (const [kind, fields] of Object.entries(FIELDS)) {
    const count = Number(properties.get(`${kind}.count`)) || 0;
    for (let i = 0; i < count; i++) {
      const item = {};
      for (const [field, [name, type]] of Object.entries(fields)) {
        const raw = properties.get(`${kind}.${i}.${name}`);
        if (raw !== undefined) item[field] = convert(raw.trim(), type);
      }
      item.id ||= crypto.randomUUID();
      item.displayOrder ??= i;
      result[COLLECTION[kind]].push(item);
    }
  }
  return result;
}

const escapeValue = (value) => value
  .replace(/[\\=:#!]/g, '\\$&')
  .replace(/^ /, '\\ ')
  .replace(/[\t\n\r\f]/g, (char) => `\\${{ '\t': 't', '\n': 'n', '\r': 'r', '\f': 'f' }[char]}`)
  .replace(/[^\x20-\x7e]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function writeDesktopFile(state) {
  const lines = ['#UCD Academic Hub data'];
  for (const [kind, fields] of Object.entries(FIELDS)) {
    const items = state[COLLECTION[kind]];
    lines.push(`${kind}.count=${items.length}`);
    items.forEach((item, i) => {
      for (const [field, [name]] of Object.entries(fields)) {
        lines.push(`${kind}.${i}.${name}=${escapeValue(String(item[field] ?? ''))}`);
      }
    });
  }
  return `${lines.join('\n')}\n`;
}
