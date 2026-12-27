// Template literals that escape every value unless it is itself the result of html``.
class Markup {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function render(value) {
  if (value instanceof Markup) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

export const html = (strings, ...values) => new Markup(
  strings.reduce((out, part, i) => out + render(values[i - 1]) + part),
);
