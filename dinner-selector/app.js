{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICON = {
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  pot: '<svg viewBox="0 0 24 24"><path d="M5 10h14v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM2.500 11.500H5M19 11.500h2.500M9 6V4M12 6V3M15 6V4"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  tick: '<svg viewBox="0 0 24 24"><path d="M5 12.500 10 17l9-10"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20S3.500 15 3.500 8.900A4.600 4.600 0 0 1 12 6.500a4.600 4.600 0 0 1 8.500 2.400C20.500 15 12 20 12 20Z"/></svg>',
};
const BASICS = 'onion,garlic,potatoes,carrots,butter,milk,eggs,cheddar,rice,pasta,bread,flour,chopped-tomatoes,tomato-puree,stock,ketchup,sugar'.split(',').filter(i => LABEL[i]);
const TIMES = [[0, 'Any'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour']];
const SHORT_STYLE = { home: 'Irish and British', italian: 'Italian and European', indian: 'Indian', asian: 'Chinese and Asian', mexican: 'Mexican', american: 'American' };

// ---------- saved state ----------
const KEY = 'dinner-selector-1';
const fresh = () => ({ yes: [], no: [], have: [], mine: [], serves: 4, seed: 1 + Math.floor(Math.random() * 1e6), f: { max: 0, miss: -1, type: [], style: [], tag: [] } });
const tidy = s => { const b = fresh(), o = { ...b, ...(s && typeof s === 'object' ? s : {}) }; o.f = { ...b.f, ...(o.f || {}) }; for (const k of ['yes', 'no', 'have', 'mine']) if (!Array.isArray(o[k])) o[k] = []; return o; };
let S = fresh();
try { S = tidy(JSON.parse(localStorage.getItem(KEY))); } catch {}

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { savedNote('This browser is blocking saving, so your choices will go when you close the page.'); } }
const savedNote = t => { $('saved').textContent = t; };

// ---------- dinners ----------
const lab = id => LABEL[id] || (id.startsWith('my:') ? id.slice(3) : id);
const all = () => [...S.mine, ...DINNERS];
const byId = id => all().find(d => d.id === id);
const missing = d => d.ing.filter(i => !i.opt && !S.have.includes(i.id));
const needCount = d => d.ing.filter(i => !i.opt).length;
const time = m => m < 60 ? m + ' min' : (m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : m / 60 + (m === 60 ? ' hour' : ' hours'));
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const low = s => /^(BBQ|Maggi|Caesar|Cajun|Thai|Worcestershire)/.test(s) ? s : s[0].toLowerCase() + s.slice(1);
const dice = id => { let h = S.seed; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return Math.imul(h ^ h >>> 13, 1274126177) >>> 0; };
const fits = d => { const f = S.f; return (!f.max || d.mins <= f.max) && (!f.type.length || f.type.includes(d.type)) && (!f.style.length || f.style.includes(d.style)) && (!f.tag.length || f.tag.some(t => d.tags.includes(t))) && (f.miss < 0 || !S.have.length || d.ing.length > 0 && missing(d).length <= f.miss); };
const matching = () => all().filter(fits);
const deckList = () => {
  const l = matching().filter(d => !S.yes.includes(d.id) && !S.no.includes(d.id)), k = S.have.length;
  return l.map(d => [k ? missing(d).length : 0, dice(d.id), d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
};
function amount(qty, serves = S.serves) {
  const m = /^([\d.]+)\s*(.*)$/.exec(qty || ''); if (!m) return '';
  let n = +m[1] * serves / 4, u = m[2];
  if (u === 'g' || u === 'ml') { n = Math.max(5, Math.round(n / 5) * 5); if (n >= 1000) { n = +(n / 1000).toFixed(2); u = u === 'g' ? 'kg' : 'l'; } return n + u; }
  if (u === 'kg' || u === 'l') return n < 1 ? Math.round(n * 200) * 5 + (u === 'kg' ? 'g' : 'ml') : +n.toFixed(2) + u;
  n = n > 5 ? Math.round(n) : Math.max(.25, Math.round(n * 4) / 4);
  const w = Math.floor(n), t = (w || '') + ({ .25: '¼', .5: '½', .75: '¾' }[n - w] || '');
  if (/^(tbsp|tsp|large)$/.test(u) || !u) return u ? t + ' ' + u : t;
  u = u.replace(/s$/, ''); return t + ' ' + (n > 1 ? (u === 'loaf' ? 'loaves' : u + 's') : u);
}
const img = (d, lazy = true) => `<img src="${Art(d)}" alt="" ${lazy ? 'loading="lazy" decoding="async"' : ''} draggable="false">`;

// ---------- toast ----------
let toastT;
function toast(t, good) { const e = $('toast'); e.textContent = t; e.className = 'show' + (good ? ' good' : ''); clearTimeout(toastT); toastT = setTimeout(() => { e.className = good ? 'good' : ''; }, 2200); }

// ---------- swiping ----------
const undoStack = [];
const facts = d => `<div class="facts"><span>${ICON.clock}${time(d.mins)}</span><span>${ICON.pot}${TYPES[d.type]}</span><span>${ICON.pin}${SHORT_STYLE[d.style]}</span></div>`;
function fitLine(d) {
  if (!d.ing.length) return 'One of your own';
  if (!S.have.length) return esc(d.ing.filter(i => !i.opt).slice(0, 6).map((i, n) => n ? low(lab(i.id)) : lab(i.id)).join(', '));
  const m = missing(d);
  if (!m.length) return '<b>You have everything for this</b>';
  return `<b>You have ${needCount(d) - m.length} of ${needCount(d)}.</b> Still need ${esc(list(m.length > 4 ? [...m.slice(0, 3).map(i => low(lab(i.id))), m.length - 3 + ' more'] : m.map(i => low(lab(i.id)))))}.`;
}
function renderDeck() {
  const box = $('deck'), l = deckList(), show = l.slice(0, 3), keep = new Map([...box.querySelectorAll('.card:not(.gone)')].map(e => [e.dataset.id, e]));
  box.querySelector('.empty')?.remove();
  for (const [id, e] of keep) if (!show.some(d => d.id === id)) e.remove();
  show.forEach((d, i) => {
    let e = keep.get(d.id);
    if (!e || !e.isConnected) {
      e = document.createElement('article'); e.className = 'card'; e.dataset.id = d.id;
      e.innerHTML = `${img(d, false)}<div class="txt"><h2>${esc(d.name)}</h2>${facts(d)}<p class="fit"></p></div>${d.extra ? '<span class="new">New idea</span>' : ''}<span class="stamp y" aria-hidden="true">Yes</span><span class="stamp n" aria-hidden="true">No</span>`;
      dragging(e); box.prepend(e);
    }
    e.dataset.i = i; e.style.zIndex = 3 - i; e.style.transform = ''; e.querySelector('.fit').innerHTML = fitLine(d); e.toggleAttribute('inert', i > 0); e.setAttribute('aria-hidden', i > 0);
  });
  if (!l.length) {
    const m = matching(), nos = m.filter(d => S.no.includes(d.id)).length;
    const e = document.createElement('div'); e.className = 'empty';
    e.innerHTML = m.length
      ? `<h2>That’s the lot</h2><p>You’ve swiped every dinner that fits your filters${S.yes.length ? `, and ${S.yes.length} made your shortlist` : ''}.</p>${S.yes.length ? '<a class="btn main" style="display:grid;place-items:center;text-decoration:none" href="#shortlist">Choose from your shortlist</a>' : ''}${nos ? `<button class="btn" data-do="again">Bring back the ${nos} you said no to</button>` : ''}`
      : `<h2>Nothing fits all that</h2><p>Give it a bit more time, or drop a filter.</p><button class="btn main" data-do="clear">Clear filters</button>`;
    box.append(e);
  }
  for (const b of ['yes', 'no', 'info']) $(b).disabled = !l.length;
  $('undo').disabled = !undoStack.length;
}
function swipe(yes, from) {
  const d = deckList()[0]; if (!d) return;
  const e = $('deck').querySelector(`.card[data-id="${CSS.escape(d.id)}"]`);
  if (e) {
    e.classList.remove('drag'); e.classList.add('gone'); e.querySelector(yes ? '.y' : '.n').style.opacity = 1;
    void e.offsetWidth; e.style.transform = `translate(${yes ? 130 : -130}%, ${from ? from * .6 : 20}px) rotate(${yes ? 22 : -22}deg)`; e.style.zIndex = 4;
    setTimeout(() => e.remove(), 380);
  }
  (yes ? S.yes : S.no).push(d.id); undoStack.push([yes ? 'yes' : 'no', d.id]);
  if (yes) S.have.length && d.ing.length && !missing(d).length ? toast(`It’s a match. You have everything for ${low(d.name)}.`, true) : toast(`${d.name} is on your shortlist`);
  save(); renderDeck(); renderCounts(); renderSide();
}
function undo() {
  const u = undoStack.pop(); if (!u) return;
  S[u[0]] = S[u[0]].filter(i => i !== u[1]);
  save(); renderAll();
}
function dragging(e) {
  let x0, y0, dx = 0, dy = 0, on = false, t0;
  const Y = e.querySelector('.y'), N = e.querySelector('.n');
  e.addEventListener('pointerdown', ev => { if (ev.button || e.dataset.i !== '0' || e.classList.contains('gone')) return; on = true; x0 = ev.clientX; y0 = ev.clientY; dx = dy = 0; t0 = ev.timeStamp; try { e.setPointerCapture(ev.pointerId); } catch {} });
  e.addEventListener('pointermove', ev => { if (!on) return; dx = ev.clientX - x0; dy = ev.clientY - y0; if (Math.abs(dx) < 4) return; e.classList.add('drag'); e.style.transform = `translate(${dx}px,${dy * .35}px) rotate(${dx / 18}deg)`; Y.style.opacity = Math.max(0, Math.min(1, (dx - 16) / 80)); N.style.opacity = Math.max(0, Math.min(1, (-dx - 16) / 80)); });
  const end = (ev, cancel) => {
    if (!on) return; on = false; e.classList.remove('drag');
    const fast = Math.abs(dx) / Math.max(1, ev.timeStamp - t0) > .5 && Math.abs(dx) > 34;
    if (!cancel && (Math.abs(dx) > Math.min(120, e.offsetWidth * .28) || fast)) return swipe(dx > 0, dy);
    e.style.transform = ''; Y.style.opacity = N.style.opacity = 0;
    if (!cancel && Math.hypot(dx, dy) < 7) openRecipe(e.dataset.id);
  };
  e.addEventListener('pointerup', ev => end(ev)); e.addEventListener('pointercancel', ev => end(ev, true));
}

// ---------- filters ----------
const chip = (k, v, l, on) => `<button class="chip" data-k="${k}" data-v="${v}" aria-pressed="${on}">${l}</button>`;
function buildFilters() {
  const many = (k, o) => `<div class="chips">${Object.entries(o).map(([v, l]) => chip(k, v, l, false)).join('')}</div>`;
  $('filters').innerHTML = `<div><h3>How long have you got?</h3><div class="chips">${TIMES.map(([v, l]) => chip('max', v, l, false)).join('')}</div></div>
    <div><h3>What can I make?</h3><div class="chips">${[[-1, 'Any dinner'], [0, 'I have it all'], [2, 'Missing 1 or 2']].map(([v, l]) => chip('miss', v, l, false)).join('')}</div><p class="note" id="missNote" style="margin-top:8px"></p></div>
    <div><h3>Type of food</h3>${many('type', TYPES)}</div><div><h3>Style</h3>${many('style', STYLES)}</div><div><h3>In the mood for</h3>${many('tag', TAGS)}</div>
    <div class="foot"><span id="fitCount"></span><button class="btn quiet" data-do="clear">Clear</button><button class="btn main" id="showBtn">Show</button></div>`;
}
function renderFilters() {
  const f = S.f;
  for (const b of $('filters').querySelectorAll('.chip')) { const { k, v } = b.dataset; b.setAttribute('aria-pressed', k === 'max' || k === 'miss' ? f[k] === +v : f[k].includes(v)); }
  const n = matching().length, left = deckList().length;
  $('fitCount').textContent = n === 1 ? '1 dinner fits' : n + ' dinners fit';
  $('filterCount').textContent = left + ' left';
  const bits = [f.max && 'Up to ' + time(f.max), f.miss === 0 && 'I have it all', f.miss > 0 && 'Missing 1 or 2', ...f.type.map(t => TYPES[t]), ...f.style.map(t => STYLES[t]), ...f.tag.map(t => TAGS[t])].filter(Boolean);
  $('filterText').textContent = bits.join(', ') || 'Filter dinners';
  $('missNote').innerHTML = S.have.length ? '' : '<a href="#kitchen">Tell me what’s in your kitchen</a> to use this.';
}
const sheet = on => { $('swipe').classList.toggle('sheet', on); $('openFilters').setAttribute('aria-expanded', on); if (on) $('filters').querySelector('button').focus(); else if ($('filters').contains(document.activeElement)) $('openFilters').focus(); };
function clearFilters() { S.f = fresh().f; save(); renderDeck(); renderFilters(); }

// ---------- kitchen ----------
function buildGroups() {
  const mine = [...new Set([...S.have, ...S.mine.flatMap(d => d.ing.map(i => i.id))].filter(i => i.startsWith('my:')))];
  const g = { ...GROUP_IDS, ...(mine.length ? { 'Your own extras': mine } : {}) };
  $('groups').className = 'have';
  $('groups').innerHTML = Object.entries(g).map(([n, ids]) => `<div><h3>${n}</h3><div class="chips">${ids.map(i => `<button class="chip" data-ing="${esc(i)}">${esc(lab(i))}</button>`).join('')}</div></div>`).join('') + '<button class="btn main" id="addExtra" hidden></button>';
}
function renderKitchen() {
  const q = $('kq').value.trim().toLowerCase(); let any = false;
  for (const g of $('groups').querySelectorAll(':scope>div')) { let n = 0; for (const b of g.querySelectorAll('.chip')) { b.setAttribute('aria-pressed', S.have.includes(b.dataset.ing)); const ok = b.textContent.toLowerCase().includes(q); b.hidden = !ok; if (ok) n++; } g.hidden = !n; if (n) any = true; }
  const x = $('addExtra'); x.hidden = any || !q; x.textContent = `Add “${$('kq').value.trim()}” to your kitchen`;
  const l = all().filter(d => d.ing.length).map(d => [missing(d), d]), ready = l.filter(x => !x[0].length), near = l.filter(x => x[0].length === 1 || x[0].length === 2).sort((a, b) => a[0].length - b[0].length);
  const R = $('results'), row = ([m, d]) => `<button class="mini" data-open="${esc(d.id)}">${img(d)}<span><strong>${esc(d.name)}</strong><small>${m.length ? 'Need ' + esc(list(m.map(i => low(lab(i.id))))) : time(d.mins)}</small></span></button>`;
  $('jump').hidden = !S.have.length; $('jump').textContent = `${ready.length} ready to cook, ${near.length} nearly there`;
  if (!S.have.length) { R.innerHTML = '<h3>What you could make</h3><p>Dinners show up here as you tap what you have. “Add the basics” is a quick start: take off anything you’re out of.</p>'; return; }
  const gain = {}; for (const [m] of l) if (m.length === 1) gain[m[0].id] = (gain[m[0].id] || 0) + 1;
  const best = Object.entries(gain).sort((a, b) => b[1] - a[1])[0];
  R.innerHTML = `<h3>Ready to cook</h3><div class="big">${ready.length}</div>` + (ready.length ? ready.map(row).join('') : '<p>Nothing complete yet. Keep tapping, or see what’s close below.</p>')
    + (best ? `<p class="tip"><strong>Buy ${esc(low(lab(best[0])))}</strong> and you could make ${best[1]} more ${best[1] === 1 ? 'dinner' : 'dinners'}.</p>` : '')
    + (near.length ? `<h3>One or two things away</h3>${near.slice(0, 14).map(row).join('')}` : '');
}
function toggleHave(id) { S.have = S.have.includes(id) ? S.have.filter(i => i !== id) : [...S.have, id]; save(); renderCounts(); renderKitchen(); renderFilters(); renderDeck(); renderSide(); }

// ---------- shortlist ----------
function shopping() {
  const m = new Map();
  for (const d of S.yes.map(byId).filter(Boolean)) for (const i of d.ing) { const e = m.get(i.id) || { id: i.id, opt: true, q: [] }; e.opt = e.opt && i.opt; if (i.qty) e.q.push(i.qty); m.set(i.id, e); }
  for (const e of m.values()) { const sum = {}; for (const q of e.q) { let [, n, u] = /^([\d.]+)\s*(.*)$/.exec(q) || [, 0, '']; n = +n; if (u === 'kg') { n *= 1000; u = 'g'; } if (u === 'l') { n *= 1000; u = 'ml'; } u = u.replace(/s$/, ''); sum[u] = (sum[u] || 0) + n; } e.amount = Object.entries(sum).map(([u, n]) => amount(n + ' ' + u)).join(' + '); }
  const order = Object.values(GROUP_IDS).flat(); return [...m.values()].sort((a, b) => (order.indexOf(a.id) + 1 || 999) - (order.indexOf(b.id) + 1 || 999));
}
const shortRow = d => { const m = missing(d); return `<div class="mini" data-row="${esc(d.id)}"><button class="open" data-open="${esc(d.id)}">${img(d)}<span><strong>${esc(d.name)}</strong><small>${time(d.mins)}${S.have.length && d.ing.length ? (m.length ? `, ${m.length} to buy` : ', you have everything') : ''}</small></span></button><button class="x" data-drop="${esc(d.id)}" aria-label="Take ${esc(d.name)} off the shortlist">${ICON.x}</button></div>`; };
function renderShort() {
  const v = $('shortlist'), l = S.yes.map(byId).filter(Boolean);
  if (!l.length) { v.innerHTML = `<div class="blank">${img(byId('pizza'))}<h2>Nothing on your shortlist yet</h2><p>Say yes to a few dinners and they’ll wait here, with a shopping list for whatever you’re missing.</p><button class="btn main" data-go="swipe">Start swiping</button></div>`; return; }
  const s = shopping(), need = s.filter(i => !i.opt), extra = s.filter(i => i.opt), left = need.filter(i => !S.have.includes(i.id)).length;
  const li = i => `<li class="${S.have.includes(i.id) ? 'on' : ''}"><button data-have="${esc(i.id)}" aria-pressed="${S.have.includes(i.id)}"><i class="box">${ICON.tick}</i><span>${esc(lab(i.id))}</span><small>${i.amount}</small></button></li>`;
  const sort = a => [...a].sort((x, y) => S.have.includes(x.id) - S.have.includes(y.id));
  v.innerHTML = `<div class="cols"><div><div class="top"><h2>Your shortlist</h2><div class="row"><button class="btn main" data-do="pick" ${l.length < 2 ? 'hidden' : ''}>Pick one for me</button><button class="btn quiet" data-do="empty">Clear</button></div></div><div class="stack" id="rows">${l.slice().reverse().map(shortRow).join('')}</div></div>
    <div class="shop"><h3>Shopping list</h3><p class="note">${left ? `${left} to buy` : 'You have all the main things'} for ${l.length === 1 ? 'this dinner' : `all ${l.length} dinners`}, serving ${S.serves}. Ticking something adds it to your kitchen.</p><ul>${sort(need).map(li).join('')}</ul>${extra.length ? `<h3>Nice to have</h3><ul>${sort(extra).map(li).join('')}</ul>` : ''}<button class="btn" data-do="copy">Copy list</button></div></div>`;
}
function renderSide() { const l = S.yes.map(byId).filter(Boolean).reverse(); $('sideList').innerHTML = `<h2>Shortlist</h2>` + (l.length ? l.slice(0, 7).map(shortRow).join('') + `<button class="btn main" data-go="shortlist">${l.length > 7 ? `See all ${l.length}` : 'Choose tonight’s dinner'}</button>` : '<p>Your yeses land here. You can also use the left and right arrow keys to swipe.</p>'); }
function pick() {
  const rows = [...$('rows').children]; if (!rows.length) return;
  const win = Math.floor(Math.random() * rows.length), still = matchMedia('(prefers-reduced-motion:reduce)').matches; let n = still ? 0 : rows.length * Math.ceil(9 / rows.length) + win, i = still ? win : 0;
  const step = () => { rows.forEach((r, k) => r.classList.toggle('lit', k === i % rows.length)); rows[i % rows.length].scrollIntoView({ block: 'nearest' }); if (i >= n) return setTimeout(() => { if (rows[win].isConnected) openRecipe(rows[win].dataset.row, true); }, 550); i++; setTimeout(step, 70 + 190 * (i / n) ** 3); };
  step();
}
async function copyList() {
  const t = 'Shopping list\n' + shopping().filter(i => !S.have.includes(i.id)).map(i => `- ${lab(i.id)}${i.amount ? ', ' + i.amount : ''}${i.opt ? ' (nice to have)' : ''}`).join('\n') + '\n\nFor: ' + S.yes.map(byId).filter(Boolean).map(d => d.name).join(', ');
  try { await navigator.clipboard.writeText(t); toast('Shopping list copied'); } catch { toast('Copying is blocked here. Select the list to copy it.'); }
}
function drop(id) { S.yes = S.yes.filter(i => i !== id); save(); renderAll(); }

// ---------- all dinners ----------
let dtype = '';
function renderGrid() {
  $('dtypes').innerHTML = [['', 'All'], ...Object.entries(TYPES), ['new', 'New ideas'], ...(S.mine.length ? [['mine', 'Added by you']] : [])].map(([v, l]) => `<button class="chip" data-t="${v}" aria-pressed="${dtype === v}">${l}</button>`).join('');
  const q = $('dq').value.trim().toLowerCase(), hit = d => !q || (d.name + ' ' + STYLES[d.style] + ' ' + d.ing.map(i => lab(i.id)).join(' ')).toLowerCase().includes(q);
  const l = all().filter(d => hit(d) && (!dtype || d.type === dtype || dtype === 'new' && d.extra || dtype === 'mine' && d.own));
  $('grid').innerHTML = l.map(d => `<div class="tile"><button class="open" data-open="${esc(d.id)}">${img(d)}<strong>${esc(d.name)}</strong><small>${time(d.mins)}</small></button><button class="heart" data-heart="${esc(d.id)}" aria-pressed="${S.yes.includes(d.id)}" aria-label="Shortlist ${esc(d.name)}">${ICON.heart}</button></div>`).join('') || '<p>No dinners match that. Try another word, or add it as your own.</p>';
}
function heart(id) { if (S.yes.includes(id)) S.yes = S.yes.filter(i => i !== id); else { S.yes.push(id); S.no = S.no.filter(i => i !== id); } save(); renderCounts(); renderSide(); renderDeck(); renderFilters(); }

// ---------- recipe ----------
let openId = null, openPick = false;
function openRecipe(id, picked = false) {
  const d = byId(id); if (!d) return; openId = id; openPick = picked;
  const R = $('recipe'), top = R.scrollTop, li = i => `<li class="${S.have.includes(i.id) ? 'on' : ''}"><button data-have="${esc(i.id)}" aria-pressed="${S.have.includes(i.id)}"><i class="box">${ICON.tick}</i><span>${esc(lab(i.id))}${i.opt ? ' <em>(nice to have)</em>' : ''}</span><small>${amount(i.qty)}</small></button></li>`;
  R.innerHTML = `<div class="pic">${img(d, false)}<button class="x close" data-do="close" aria-label="Close">${ICON.x}</button></div><div class="body"><div>${picked ? '<p style="font-weight:700;color:var(--red)">Tonight you’re having</p>' : ''}<h2 id="rName">${esc(d.name)}</h2></div>${facts(d)}
    <div class="grid2"><div><div class="half"><h3>Ingredients</h3>${d.own ? '' : `<div class="serve"><button class="x" data-serve="-1" aria-label="Fewer people" ${S.serves < 2 ? 'disabled' : ''}>−</button>Serves ${S.serves}<button class="x" data-serve="1" aria-label="More people" ${S.serves > 11 ? 'disabled' : ''}>+</button></div>`}</div>
    <p class="note">${d.ing.length ? 'Tick what you have. You’ll also want salt, pepper and oil.' : 'No ingredients added yet.'}</p><ul class="ing">${[...d.ing].sort((a, b) => a.opt - b.opt).map(li).join('')}</ul></div>
    <div><h3 style="margin-bottom:14px">How to make it</h3>${d.steps.length ? `<ol class="steps">${d.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<p>No steps added yet.</p>'}</div></div>
    <div class="foot"><button class="btn main" data-do="toggle">${S.yes.includes(id) ? 'Take off shortlist' : 'Yes, add to shortlist'}</button>${picked && S.yes.length > 1 ? '<button class="btn" data-do="repick">Pick again</button>' : ''}${d.own ? '<button class="btn" data-do="edit">Edit</button>' : ''}<button class="btn" data-do="close">Close</button></div></div>`;
  if (!R.open) { R.showModal(); R.scrollTop = 0; } else R.scrollTop = top;
}

// ---------- your own dinners ----------
let editing = null, draft = [];
function ownChips() { $('oChips').innerHTML = draft.map(i => `<button type="button" class="chip" data-cut="${esc(i)}" aria-label="Remove ${esc(lab(i))}">${esc(lab(i))} ×</button>`).join(''); }
function openOwn(d) {
  editing = d?.id || null; draft = d ? d.ing.map(i => i.id) : [];
  $('ownTitle').textContent = d ? 'Edit your dinner' : 'Add your own dinner'; $('oDelete').hidden = !d;
  $('oName').value = d?.name || ''; $('oType').value = d?.type || 'chicken'; $('oStyle').value = d?.style || 'home'; $('oMins').value = d?.mins || 30; $('oSteps').value = d?.steps.join('\n') || ''; $('oIng').value = '';
  ownChips(); $('own').showModal();
}
const toIng = t => Object.keys(LABEL).find(k => LABEL[k].toLowerCase() === t.toLowerCase()) || 'my:' + t[0].toUpperCase() + t.slice(1, 40);
function addIng() { for (const t of $('oIng').value.split(',').map(s => s.trim()).filter(Boolean)) { const i = toIng(t); if (!draft.includes(i)) draft.push(i); } $('oIng').value = ''; ownChips(); }
function saveOwn() {
  addIng(); const name = $('oName').value.trim(); if (!name) return;
  const d = { id: editing || 'own-' + Date.now().toString(36), own: true, extra: false, name, type: $('oType').value, style: $('oStyle').value, mins: Math.min(600, Math.max(1, Math.round(+$('oMins').value) || 30)), tags: [], ing: draft.map(id => ({ id, opt: false, qty: '' })), steps: $('oSteps').value.split('\n').map(s => s.trim()).filter(Boolean) };
  S.mine = editing ? S.mine.map(m => m.id === editing ? d : m) : [d, ...S.mine];
  $('deck').querySelector(`.card[data-id="${CSS.escape(d.id)}"]`)?.remove();
  save(); buildGroups(); renderAll(); $('own').close(); toast(`${name} saved. It’s in the deck now.`);
}

// ---------- drawing and routing ----------
const view = () => ['swipe', 'kitchen', 'shortlist', 'dinners'].find(v => '#' + v === location.hash) || 'swipe';
let shown = 'swipe';
function route() {
  shown = view(); sheet(false); $('toast').className = '';
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== shown;
  for (const a of $('nav').children) a.hash === '#' + shown ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  renderAll();
}
const go = v => { location.hash = v; };
function renderCounts() { $('nShort').textContent = S.yes.filter(byId).length || ''; $('nKitchen').textContent = S.have.length || ''; renderFilters(); }
function renderAll() { renderCounts(); renderDeck(); renderSide(); if (shown === 'kitchen') renderKitchen(); if (shown === 'shortlist') renderShort(); if (shown === 'dinners') renderGrid(); }

const DO = {
  clear: clearFilters,
  again() { const ids = matching().map(d => d.id); S.no = S.no.filter(i => !ids.includes(i)); S.seed++; undoStack.length = 0; save(); renderAll(); },
  empty() { const old = S.yes; S.yes = []; save(); renderAll(); toast('Shortlist cleared. Those dinners are back in the deck.'); },
  pick, copy: copyList, close() { $('recipe').close(); },
  repick() { $('recipe').close(); pick(); },
  edit() { const d = byId(openId); $('recipe').close(); openOwn(d); },
  toggle() { heart(openId); $('recipe').close(); toast(S.yes.includes(openId) ? 'Added to your shortlist' : 'Taken off your shortlist'); renderAll(); },
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('button,a'); if (!b) return; const t = b.dataset;
  if (b.id === 'jump') { ev.preventDefault(); const k = $('kitchen'); k.scrollTo({ top: k.scrollTop + $('results').getBoundingClientRect().top - k.getBoundingClientRect().top - 26, behavior: 'smooth' }); $('results').focus({ preventScroll: true }); return; }
  if (t.do) DO[t.do]();
  else if (t.go) go(t.go);
  else if (t.open) openRecipe(t.open);
  else if (t.drop) drop(t.drop);
  else if (t.heart) { heart(t.heart); b.setAttribute('aria-pressed', S.yes.includes(t.heart)); }
  else if (t.ing) toggleHave(t.ing);
  else if (t.have) { toggleHave(t.have); if ($('recipe').open) { openRecipe(openId, openPick); $('recipe').querySelector(`[data-have="${CSS.escape(t.have)}"]`)?.focus({ preventScroll: true }); } else { const y = $('shortlist').scrollTop; renderShort(); $('shortlist').scrollTop = y; $('shortlist').querySelector(`[data-have="${CSS.escape(t.have)}"]`)?.focus({ preventScroll: true }); } }
  else if (t.serve) { S.serves = Math.min(12, Math.max(1, S.serves + +t.serve)); save(); openRecipe(openId, openPick); $('recipe').querySelector(`[data-serve="${t.serve}"]`)?.focus({ preventScroll: true }); }
  else if ('t' in t) { dtype = t.t; renderGrid(); $('dtypes').querySelector('[aria-pressed=true]')?.focus(); }
  else if (t.cut) { draft = draft.filter(i => i !== t.cut); ownChips(); }
  else if (t.k) { const f = S.f; if (t.k === 'max' || t.k === 'miss') f[t.k] = +t.v; else f[t.k] = f[t.k].includes(t.v) ? f[t.k].filter(x => x !== t.v) : [...f[t.k], t.v]; if (t.k === 'miss' && +t.v >= 0 && !S.have.length) { f.miss = -1; toast('Add what’s in your kitchen first'); } save(); renderFilters(); renderDeck(); }
});
$('yes').onclick = () => swipe(true); $('no').onclick = () => swipe(false); $('undo').onclick = undo;
$('info').onclick = () => { const d = deckList()[0]; if (d) openRecipe(d.id); };
$('openFilters').onclick = () => sheet(true); $('scrim').onclick = () => sheet(false);
$('kq').oninput = renderKitchen; $('dq').oninput = renderGrid;
$('kq').onkeydown = e => { if (e.key !== 'Enter') return; const c = [...$('groups').querySelectorAll('.chip:not([hidden])')]; if (!$('kq').value.trim()) return; if (!$('addExtra').hidden) $('addExtra').click(); else if (c.length) { if (!S.have.includes(c[0].dataset.ing)) toggleHave(c[0].dataset.ing); $('kq').value = ''; renderKitchen(); } };
$('groups').addEventListener('click', e => { if (e.target.id !== 'addExtra') return; const i = toIng($('kq').value.trim()); if (!S.have.includes(i)) S.have.push(i); $('kq').value = ''; save(); buildGroups(); renderAll(); $('kq').focus(); });
$('basics').onclick = () => { S.have = [...new Set([...S.have, ...BASICS])]; save(); renderAll(); toast('Basics added. Tap off anything you’re out of.'); };
$('clearKitchen').onclick = () => { S.have = []; S.f.miss = -1; save(); renderAll(); };
$('addOwn').onclick = () => openOwn();
$('oAdd').onclick = addIng; $('oIng').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addIng(); } };
$('oCancel').onclick = () => $('own').close();
$('oDelete').onclick = () => { S.mine = S.mine.filter(m => m.id !== editing); for (const k of ['yes', 'no']) S[k] = S[k].filter(i => i !== editing); save(); buildGroups(); renderAll(); $('own').close(); toast('Dinner deleted'); };
$('ownForm').onsubmit = e => { e.preventDefault(); saveOwn(); };
$('recipe').addEventListener('click', e => { if (e.target === $('recipe')) $('recipe').close(); });
$('recipe').addEventListener('close', () => { openId = null; });
addEventListener('keydown', e => {
  if (e.key === 'Escape') sheet(false);
  if (shown !== 'swipe' || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') swipe(true); else if (e.key === 'ArrowLeft') swipe(false); else if (e.key === 'ArrowUp' || e.key === 'i') $('info').click(); else if (e.key === 'z' || e.key === 'Backspace') undo(); else return;
  e.preventDefault();
});
addEventListener('hashchange', route);

buildFilters(); buildGroups();
$('showBtn').onclick = () => sheet(false);
$('oType').innerHTML = Object.entries(TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
$('oStyle').innerHTML = Object.entries(STYLES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
$('ingList').innerHTML = Object.values(LABEL).map(l => `<option value="${esc(l)}">`).join('');

savedNote('Saved in this browser.');
route();
}
