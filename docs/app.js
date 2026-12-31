{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let subjects = [], subj = null, data = null, flat = [], index = [];
let revised = store.get('prepos-revised', {});

// Markdown: ChatGPT text is shown as text, so raw HTML in it is escaped (only <br> in tables is kept).
const renderer = new marked.Renderer();
renderer.html = tok => {
  const t = typeof tok === 'string' ? tok : tok.text;
  return /^<br\s*\/?>$/i.test(t.trim()) ? '<br>' : esc(t);
};
renderer.code = (code, lang) => {
  if (typeof code === 'object') { lang = code.lang; code = code.text; }
  const l = (lang || '').trim().toLowerCase();
  if (l === 'flow') return flow(code);
  if (l === 'quiz') return quiz(code);
  let html;
  try { html = l && hljs.getLanguage(l) ? hljs.highlight(code, {language: l}).value : esc(code); } catch (e) { html = esc(code); }
  const label = (!l || l === 'text') ? 'output' : (l === 'plaintext' ? 'text' : l);
  return `<div class="cb"><div class="bar"><span>${esc(label)}</span><button type="button" class="copy">Copy</button></div><pre><code class="hljs">${html}</code></pre></div>`;
};
renderer.table = function (...a) {
  const out = marked.Renderer.prototype.table.apply(this, a);
  return `<div class="tw">${out}</div>`;
};
// ```flow blocks: one row per line, boxes in a row split by " || ", "Title :: detail" inside a box
function flow(src) {
  const lines = src.split('\n').map(x => x.trim()).filter(Boolean);
  const cap = lines.filter(x => x.startsWith('caption:')).map(x => x.slice(8).trim()).join(' ');
  const rows = lines.filter(x => !x.startsWith('caption:')).map(r => r.split(' || ').map(b => {
    const [t, ...rest] = b.split(' :: '); const d = rest.join(' · ');
    return `<div class="fbox"><b>${esc(t.trim())}</b>${d ? `<span>${esc(d.trim())}</span>` : ''}</div>`;
  }).join(''));
  return `<figure class="flow">${rows.map(r => `<div class="frow">${r}</div>`).join('<div class="farrow" aria-hidden="true">↓</div>')}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
}
// ```quiz blocks: JSON list of {q, o:[options], a:index, e:explanation}
let quizSeq = 0;
function quiz(src) {
  let qs; try { qs = JSON.parse(src); } catch (e) { return `<pre>${esc(src)}</pre>`; }
  const id = 'qz' + (quizSeq++);
  return `<div class="quiz" id="${id}"><div class="qscore">0/${qs.length} answered</div>${qs.map((q, i) => `<div class="qitem" data-a="${q.a}"><p class="qq"><b>${i + 1}.</b> ${esc(q.q).replace(/\n/g, '<br>')}</p>${q.o.map((o, j) => `<button type="button" class="qopt" data-j="${j}"><span>${'ABCD'[j]}</span> ${esc(o)}</button>`).join('')}<p class="qexp" hidden>${esc(q.e || '')}</p></div>`).join('')}</div>`;
}
marked.setOptions({renderer, gfm: true, breaks: false});
const md = s => marked.parse(s || '');
const plain = s => (s || '').replace(/```[^\n]*\n/g, ' ').replace(/[#*`>|_-]+/g, ' ').replace(/\s+/g, ' ');

async function loadSubjects() {
  subjects = await (await fetch('data/subjects.json')).json();
  $('#subject').innerHTML = subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
}
async function loadSubject(id) {
  subj = subjects.find(s => s.id === id) || subjects[0];
  $('#subject').value = subj.id;
  data = await (await fetch(subj.file)).json();
  flat = [];
  data.modules.forEach(m => m.chapters.forEach(c => flat.push({...c, module: m})));
  index = flat.filter(c => c.versions && c.versions.length).map(c => ({
    c, text: plain([c.title, ...c.versions.map(v => v.md), ...(c.qa || []).map(q => q.q + ' ' + q.md)].join(' '))
  }));
  drawNav();
}
const hasBody = c => c.versions && c.versions.length;
const key = c => subj.id + '-' + c.id.toLowerCase();

function drawNav(cur) {
  $('#nav').innerHTML = data.modules.map(m => `<h3>${esc(m.id)} · ${esc(m.name)}</h3>` + m.chapters.map(c =>
    `<a href="#${key(c)}" class="${cur && cur.id === c.id ? 'cur' : ''} ${hasBody(c) ? '' : 'todo'}"><span class="id">${esc(c.id)}</span><span>${esc(c.title)}</span><span class="tick">${revised[key(c)] ? '✓' : (c.review ? '<i class="rvdot" title="In review"></i>' : '')}</span></a>`
  ).join('')).join('');
  const done = flat.filter(c => revised[key(c)]).length;
  $('#score').textContent = `${done}/${flat.length} revised`;
  const a = $('#nav a.cur'); if (a) a.scrollIntoView({block: 'nearest'});
}

function home() {
  const done = flat.filter(c => revised[key(c)]).length;
  const ready = flat.filter(hasBody).length;
  $('#main').innerHTML = `<section class="lesson home">
    <div class="crumb">${esc(subj.name)}</div>
    <h1>${done} of ${flat.length} chapters revised</h1>
    <div class="bigbar"><i style="width:${(done / flat.length * 100).toFixed(1)}%"></i></div>
    <p class="note">${ready} chapters have lessons so far. Tick “Revised” at the top of a chapter when you finish revising it; ticks stay on this device.</p>
    <div class="grid">${flat.map(c => `<a class="card ${revised[key(c)] ? 'done' : ''} ${hasBody(c) ? '' : 'todo'}" href="#${key(c)}"><div class="k">${esc(c.id)}${c.source === 'claude' ? ' · Claude' : ''}</div>${esc(c.title)}</a>`).join('')}</div>
  </section>`;
  drawNav();
  document.title = subj.name + ' · PrepOS revision';
}

function chapter(c, hl) {
  const i = flat.indexOf(c);
  const prev = flat.slice(0, i).reverse().find(hasBody), next = flat.slice(i + 1).find(hasBody);
  const src = c.source === 'claude'
    ? '<span class="badge claude">Written by Claude</span>'
    : c.source === 'chatgpt' ? '<span class="badge">ChatGPT, copied word for word</span>' : '';
  const rv = c.review ? '<span class="badge review" title="The quality check has not passed this chapter yet; facts may still change">In review</span>' : '';
  const k = key(c);
  let body;
  if (!hasBody(c)) body = '<p class="note">This chapter has no lesson yet.</p>';
  else {
    const tabs = c.versions.length > 1 ? `<div class="tabs" role="tablist">${c.versions.map((v, j) => `<button type="button" data-v="${j}" class="${j ? '' : 'on'}">${esc(v.label)}</button>`).join('')}</div>` : '';
    body = tabs + (c.note ? `<p class="note">${esc(c.note)}</p>` : '') + `<div class="body" id="vbody">${md(c.versions[0].md)}</div>` +
      ((c.qa && c.qa.length) ? `<section class="qa"><h2 class="qh">Your questions during this chapter</h2>${c.qa.map(q => `<details><summary>${esc(q.q)}</summary><div class="ans body">${md(q.md)}</div></details>`).join('')}</section>` : '');
  }
  $('#main').innerHTML = `<article class="lesson">
    <div class="crumb">${esc(c.module.id)} · ${esc(c.module.name)}</div>
    <h1 class="title">${esc(c.id)} — ${esc(c.title)}</h1>
    <div class="meta">${src}${rv}${hasBody(c) ? `<label class="rev"><input type="checkbox" id="revBox" ${revised[k] ? 'checked' : ''}> Revised</label>` : ''}</div>
    ${body}
    <nav class="pager">${prev ? `<a class="prev" href="#${key(prev)}"><small>← Previous</small>${esc(prev.id)} ${esc(prev.title)}</a>` : ''}${next ? `<a class="next" href="#${key(next)}"><small>Next →</small>${esc(next.id)} ${esc(next.title)}</a>` : ''}</nav>
  </article>`;
  const box = $('#revBox');
  if (box) box.addEventListener('change', () => { revised[k] = box.checked; if (!box.checked) delete revised[k]; store.set('prepos-revised', revised); drawNav(c); });
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#vbody').innerHTML = md(c.versions[+b.dataset.v].md);
  }));
  drawNav(c);
  document.title = c.id + ' ' + c.title + ' · PrepOS';
  if (hl) highlight(hl); else window.scrollTo(0, 0);
}

function highlight(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const root = $('#vbody'); if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const hits = []; let n;
  while ((n = walker.nextNode())) if (words.some(w => n.nodeValue.toLowerCase().includes(w))) hits.push(n);
  let first = null;
  hits.forEach(t => {
    const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    const span = document.createElement('span');
    span.innerHTML = esc(t.nodeValue).replace(re, '<mark>$1</mark>');
    t.parentNode.replaceChild(span, t);
    if (!first) first = span.querySelector('mark');
  });
  if (first) first.scrollIntoView({block: 'center'}); else window.scrollTo(0, 0);
}

function progressPage() {
  const all = subjects.map(s => ({...s, rev: Object.keys(revised).filter(k => k.startsWith(s.id + '-')).length}));
  $('#main').innerHTML = `<section class="lesson home">
    <div class="crumb">Syllabus progress</div>
    <h1>All subjects</h1>
    ${all.map(s => `<a class="card subj" href="#${esc(s.id)}"><b>${esc(s.name)}</b>
      <div class="bigbar"><i style="width:${s.total ? (s.done / s.total * 100).toFixed(1) : 0}%"></i></div>
      <span class="note">${s.done} of ${s.total} chapters written · ${s.rev} revised by you</span></a>`).join('')}
  </section>`;
  document.title = 'Progress · PrepOS revision';
}
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'progress') { closeNav(); progressPage(); return; }
  revised = store.get('prepos-revised', {});   // Revise mode can tick too
  if (window.PrepModes && PrepModes.route(h)) { closeNav(); return; }
  const subjMatch = subjects.map(s => s.id).sort((a, b) => b.length - a.length).find(id => h === id || h.startsWith(id + '-'));
  const sid = subjMatch || '', cid = subjMatch ? h.slice(subjMatch.length + 1) : '';
  const go = () => {
    closeNav();
    const c = cid && flat.find(x => x.id.toLowerCase() === cid);
    if (c) chapter(c, pendingHl); else home();
    pendingHl = null;
  };
  if (sid && subj && sid !== subj.id && subjects.some(s => s.id === sid)) loadSubject(sid).then(go); else go();
}
let pendingHl = null;

// Search across all lessons of the current subject
let sel = -1;
function search() {
  const q = $('#q').value.trim().toLowerCase();
  const box = $('#results');
  if (q.length < 2) { box.hidden = true; return; }
  const words = q.split(/\s+/);
  const found = index.filter(x => words.every(w => x.text.toLowerCase().includes(w))).slice(0, 30);
  sel = -1;
  box.innerHTML = found.length ? found.map(x => {
    const t = x.text, p = t.toLowerCase().indexOf(words[0]);
    const snip = t.slice(Math.max(0, p - 60), p + 100);
    const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return `<a href="#${key(x.c)}" data-q="${esc(q)}"><b>${esc(x.c.id)} · ${esc(x.c.title)}</b><span>…${esc(snip).replace(re, '<mark>$1</mark>')}…</span></a>`;
  }).join('') : '<p class="note" style="padding:8px 12px">No lesson mentions that.</p>';
  box.hidden = false;
}
$('#q').addEventListener('input', search);
$('#q').addEventListener('keydown', e => {
  const items = [...document.querySelectorAll('#results a')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((a, i) => a.classList.toggle('on', i === sel));
  } else if (e.key === 'Enter' && items.length) { (items[sel] || items[0]).click(); }
  else if (e.key === 'Escape') $('#results').hidden = true;
});
$('#results').addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a) return;
  pendingHl = a.dataset.q; $('#results').hidden = true;
  if (location.hash === a.getAttribute('href')) { e.preventDefault(); route(); }
});
document.addEventListener('click', e => {
  if (!e.target.closest('.searchwrap')) $('#results').hidden = true;
  const opt = e.target.closest('.qopt');
  if (opt) {
    const item = opt.closest('.qitem');
    if (!item.classList.contains('done')) {
      const right = +item.dataset.a, pick = +opt.dataset.j;
      item.classList.add('done');
      item.querySelectorAll('.qopt').forEach((b, j) => { b.disabled = true; if (j === right) b.classList.add('ok'); });
      if (pick !== right) opt.classList.add('bad');
      const ex = item.querySelector('.qexp'); ex.hidden = false; ex.prepend(pick === right ? 'Correct. ' : 'Not quite. ');
      const qz = item.closest('.quiz'), all = qz.querySelectorAll('.qitem'), done = qz.querySelectorAll('.qitem.done');
      const good = [...done].filter(d => !d.querySelector('.bad')).length;
      qz.querySelector('.qscore').textContent = done.length === all.length ? `${good}/${all.length} correct` : `${done.length}/${all.length} answered`;
    }
  }
  const b = e.target.closest('.copy');
  if (b) {
    const code = b.closest('.cb').querySelector('code').innerText;
    navigator.clipboard.writeText(code).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1500); }).catch(() => { b.textContent = 'Copy failed'; });
  }
});
document.addEventListener('keydown', e => {
  if (e.target.matches('input,select,textarea')) return;
  if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const a = $(e.key === 'ArrowRight' ? '.pager .next' : '.pager .prev'); if (a) location.hash = a.getAttribute('href');
  }
});
function closeNav() { $('#nav').classList.remove('open'); $('#scrim').hidden = true; }
$('#menuBtn').addEventListener('click', () => { $('#nav').classList.add('open'); $('#scrim').hidden = false; });
$('#scrim').addEventListener('click', closeNav);
$('#subject').addEventListener('change', e => { location.hash = e.target.value; });
addEventListener('hashchange', route);

// Reading settings: theme, font, size, line spacing (kept on this device)
const DEF = {theme: 'dark', font: 'overpass', size: 17, lh: 1.65};
let prefs = Object.assign({}, DEF, store.get('prepos-settings', {}));
function applyPrefs() {
  const r = document.documentElement;
  r.dataset.pt = prefs.theme; r.dataset.font = prefs.font;
  r.style.setProperty('--fs', prefs.size + 'px'); r.style.setProperty('--lh', prefs.lh);
  if (prefs.theme === 'system') r.style.colorScheme = ''; 
  document.querySelectorAll('#setTheme button').forEach(b => b.classList.toggle('on', b.dataset.v === prefs.theme));
  document.querySelectorAll('#setFont button').forEach(b => b.classList.toggle('on', b.dataset.v === prefs.font));
  $('#setSize').value = prefs.size; $('#sizeVal').textContent = prefs.size + 'px';
  $('#setLh').value = prefs.lh; $('#lhVal').textContent = (+prefs.lh).toFixed(2);
  store.set('prepos-settings', prefs);
}
$('#setTheme').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { prefs.theme = b.dataset.v; applyPrefs(); } });
$('#setFont').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { prefs.font = b.dataset.v; applyPrefs(); } });
$('#setSize').addEventListener('input', e => { prefs.size = +e.target.value; applyPrefs(); });
$('#setLh').addEventListener('input', e => { prefs.lh = +e.target.value; applyPrefs(); });
$('#setReset').addEventListener('click', () => { prefs = Object.assign({}, DEF); applyPrefs(); });
function toggleSettings(open) { $('#settings').hidden = !open; $('#setBtn').setAttribute('aria-expanded', String(open)); }
$('#setBtn').addEventListener('click', () => toggleSettings($('#settings').hidden));
$('#setClose').addEventListener('click', () => toggleSettings(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleSettings(false); });
applyPrefs();

(async () => {
  try {
    await loadSubjects();
    const h0 = location.hash.slice(1);
    const sid = subjects.map(s => s.id).sort((a, b) => b.length - a.length).find(id => h0 === id || h0.startsWith(id + '-'));
    await loadSubject(sid || subjects[0].id);
    route();
  } catch (e) {
    $('#main').innerHTML = '<p class="note">The lessons could not load. Reload the page to try again.</p>';
  }
})();
}
