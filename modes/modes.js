// PrepOS modes: Learn (app.js) · Revise · Practice. Owned by the revision/practice thread.
// Hashes: #revise, #revise-<subject>, #revise-<subject>-<id>, #practice (plain #names only, so the artifact URL can carry them).
// app.js hands a route over with: if (window.PrepModes && PrepModes.route(h)) { closeNav(); return; }
window.PrepModes = (() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const md = s => marked.parse(s || '');
  let index = null, subjects = null;
  const cache = {};
  let mode = 'learn', lastLearn = '', here = {subject: null, id: null};

  // ---- mode switch (header on wide screens, bottom bar on phones)
  const bar = document.createElement('nav');
  bar.className = 'modebar';
  bar.setAttribute('aria-label', 'Mode');
  bar.innerHTML = `<a data-m="learn" href="#">Learn</a><a data-m="revise" href="#revise">Revise</a><a data-m="practice" href="#practice" hidden>Practice</a>`;
  const top = $('.top');
  top.insertBefore(bar, $('.searchwrap'));

  function paintBar() {
    bar.querySelectorAll('a').forEach(a => {
      a.classList.toggle('on', a.dataset.m === mode);
      a.setAttribute('aria-current', a.dataset.m === mode ? 'page' : 'false');
    });
    const s = here.subject || ($('#subject') && $('#subject').value) || '';
    const id = here.id ? '-' + here.id.toLowerCase() : '';
    bar.querySelector('[data-m=learn]').href = '#' + (mode === 'learn' ? (lastLearn || s) : s + id);
    const hasRev = here.id && index && (index.revision[s] || []).includes(here.id);
    bar.querySelector('[data-m=revise]').href = '#revise-' + s + (hasRev ? id : '');
    const p = bar.querySelector('[data-m=practice]');
    p.hidden = !(index && Object.keys(index.practice || {}).length);
  }

  async function boot() {
    if (index) return;
    try { index = await (await fetch('modes/data/index.json')).json(); } catch (e) { index = {revision: {}, practice: {}}; }
    try { subjects = await (await fetch('data/subjects.json')).json(); } catch (e) { subjects = []; }
  }
  async function load(subject) {
    if (cache[subject]) return cache[subject];
    const sj = subjects.find(s => s.id === subject);
    const [lesson, rev] = await Promise.all([
      fetch(sj.file).then(r => r.json()),
      (index.revision[subject] ? fetch(`modes/data/revision-${subject}.json`).then(r => r.json()) : Promise.resolve({items: {}}))
    ]);
    const flat = [];
    lesson.modules.forEach(m => m.chapters.forEach(c => flat.push({id: c.id, title: c.title, module: m, rev: rev.items[c.id] || null})));
    return (cache[subject] = {sj, modules: lesson.modules, flat});
  }

  const revised = () => store.get('prepos-revised', {});
  const rkey = (s, id) => s + '-' + id.toLowerCase();

  function drawNav(s, d, cur) {
    const r = revised();
    $('#nav').innerHTML = `<p class="mnote">Revision pages appear here once a lesson passes review.</p>` + d.modules.map(m => `<h3>${esc(m.id)} · ${esc(m.name)}</h3>` + m.chapters.map(c => {
      const x = d.flat.find(f => f.id === c.id);
      return x.rev
        ? `<a href="#revise-${s}-${c.id.toLowerCase()}" class="${cur === c.id ? 'cur' : ''}"><span class="id">${esc(c.id)}</span><span>${esc(c.title)}</span><span class="tick">${r[rkey(s, c.id)] ? '✓' : ''}</span></a>`
        : `<a class="todo" aria-disabled="true"><span class="id">${esc(c.id)}</span><span>${esc(c.title)}</span></a>`;
    }).join('')).join('');
    const sc = $('#score'); if (sc) sc.textContent = `${d.flat.filter(c => r[rkey(s, c.id)]).length}/${d.flat.length} revised`;
    const a = $('#nav a.cur'); if (a) a.scrollIntoView({block: 'nearest'});
  }

  function reviseHome(s, d) {
    const ready = d.flat.filter(c => c.rev), r = revised();
    $('#main').innerHTML = `<section class="lesson home rhome">
      <div class="crumb">${esc(d.sj.name)} · Revise</div>
      <h1>Quick revision</h1>
      <p class="note">Each page has the topic in one line, a crisp explanation, memory cues and interview questions with one-line answers. It's made from the full lesson, so the two always say the same thing.</p>
      ${ready.length ? `<div class="grid">${ready.map(c => `<a class="card ${r[rkey(s, c.id)] ? 'done' : ''}" href="#revise-${s}-${c.id.toLowerCase()}"><div class="k">${esc(c.id)} · ${c.rev.qs.length} questions</div>${esc(c.title)}</a>`).join('')}</div>`
        : `<p class="note">No revision pages for ${esc(d.sj.name)} yet. They come once its lessons pass review.</p>`}
    </section>`;
    document.title = d.sj.name + ' · Revise · PrepOS';
    window.scrollTo(0, 0);
  }

  function revisePage(s, d, c) {
    const v = c.rev, ready = d.flat.filter(x => x.rev), i = ready.indexOf(c);
    const prev = ready[i - 1], next = ready[i + 1];
    const k = rkey(s, c.id), hide = store.get('prepos-rev-hide', false);
    const lessonHref = `#${s}-${c.id.toLowerCase()}`;
    $('#main').innerHTML = `<article class="lesson rev-page${hide ? ' hide-a' : ''}">
      <div class="crumb">${esc(c.module.id)} · ${esc(c.module.name)} · Revise</div>
      <h1 class="title">${esc(c.id)} — ${esc(c.title)}</h1>
      <div class="meta"><span class="badge claude">Written by Claude</span>${v.review ? '<span class="badge review" title="The quality check has not passed this revision page yet">In review</span>' : ''}
        <label class="rev"><input type="checkbox" id="mRevBox" ${revised()[k] ? 'checked' : ''}> Revised</label>
        <a class="rev lessonlink" href="${lessonHref}">Full lesson →</a></div>
      <div class="oneline"><small>In one line</small>${md(v.line)}</div>
      <h2 class="rh">Crisp explanation</h2>
      <div class="body rsecs">${v.sections.map(x => `<section class="rsec"><div class="rsh"><h3>${esc(x.h)}</h3>${x.ref ? `<a href="${lessonHref}" title="Open the full lesson">§${esc(x.ref)} in lesson</a>` : ''}</div>${md(x.md)}</section>`).join('')}</div>
      <h2 class="rh">Memory cues</h2>
      <div class="body cues">${md(v.cues)}</div>
      <div class="qhead"><h2 class="rh">Interview questions</h2>
        <label class="rev"><input type="checkbox" id="hideBox" ${hide ? 'checked' : ''}> Hide answers</label></div>
      <p class="note qtip">${hide ? 'Say your answer out loud, then tap a question to check it.' : 'Turn on “Hide answers” to test yourself.'}</p>
      <ol class="rqs">${v.qs.map(q => `<li><button type="button" class="rq">${md(q.q).replace(/^<p>|<\/p>\n?$/g, '')}</button><div class="ra">${md(q.a).replace(/^<p>|<\/p>\n?$/g, '')}</div></li>`).join('')}</ol>
      <nav class="pager">${prev ? `<a class="prev" href="#revise-${s}-${prev.id.toLowerCase()}"><small>← Previous</small>${esc(prev.id)} ${esc(prev.title)}</a>` : ''}${next ? `<a class="next" href="#revise-${s}-${next.id.toLowerCase()}"><small>Next →</small>${esc(next.id)} ${esc(next.title)}</a>` : ''}</nav>
    </article>`;
    $('#mRevBox').addEventListener('change', e => {
      const r = revised(); if (e.target.checked) r[k] = true; else delete r[k];
      store.set('prepos-revised', r); drawNav(s, d, c.id);
    });
    $('#hideBox').addEventListener('change', e => {
      store.set('prepos-rev-hide', e.target.checked);
      const art = $('.rev-page'); art.classList.toggle('hide-a', e.target.checked);
      art.querySelectorAll('.rqs li').forEach(li => li.classList.remove('show'));
      $('.qtip').textContent = e.target.checked ? 'Say your answer out loud, then tap a question to check it.' : 'Turn on “Hide answers” to test yourself.';
    });
    $('.rqs').addEventListener('click', e => { const b = e.target.closest('.rq'); if (b) b.parentNode.classList.toggle('show'); });
    document.title = c.id + ' revise · PrepOS';
    window.scrollTo(0, 0);
  }

  function setSubjectSelect(s) { const sel = $('#subject'); if (sel && sel.value !== s) sel.value = s; }
  // In Revise mode the subject menu stays in Revise
  $('#subject').addEventListener('change', e => {
    if (mode === 'revise') { e.stopImmediatePropagation(); location.hash = 'revise-' + e.target.value; }
    else if (mode === 'practice') { e.stopImmediatePropagation(); P.f.subj = [e.target.value]; savePrefs(); if (!P.run) practiceSetup(); }
  }, true);

  async function revise(rest) {
    await boot();
    const ids = subjects.map(x => x.id).sort((a, b) => b.length - a.length);
    const s = ids.find(id => rest === id || rest.startsWith(id + '-')) || ($('#subject').value) || ids[0];
    const cid = rest.startsWith(s + '-') ? rest.slice(s.length + 1) : '';
    const d = await load(s);
    setSubjectSelect(s);
    const c = cid && d.flat.find(x => x.id.toLowerCase() === cid && x.rev);
    here = {subject: s, id: c ? c.id : null};
    paintBar();
    if (c) revisePage(s, d, c); else reviseHome(s, d);
    drawNav(s, d, c && c.id);
  }


  // ---------------- Practice: a shuffled bank of MCQs, interview Qs and DSA coding Qs ----------------
  const TYPES = [['mcq', 'MCQ'], ['interview', 'Interview'], ['coding', 'Coding (DSA)']];
  const P = {bank: null, f: store.get('prepos-practice-prefs', {subj: [], type: [], missed: false, n: 20}), run: store.get('prepos-practice-run', null)};
  const savePrefs = () => store.set('prepos-practice-prefs', P.f);
  const saveRun = () => store.set('prepos-practice-run', P.run);
  const hist = () => store.get('prepos-practice', {});
  const inline = s => marked.parseInline(s || '');
  const sname = id => ((subjects || []).find(x => x.id === id) || {name: id}).name;
  const tname = t => (TYPES.find(x => x[0] === t) || [t, t])[1];

  async function loadBank() {
    if (!P.bank) {
      try { P.bank = (await (await fetch('modes/data/practice.json')).json()).items; } catch (e) { P.bank = []; }
    }
    return P.bank;
  }
  const bankSubjects = () => { const have = new Set(P.bank.map(it => it.subject)); return (subjects || []).map(x => x.id).filter(id => have.has(id)).concat([...have].filter(id => !(subjects || []).some(x => x.id === id))); };
  function pool() {
    const h = hist();
    return P.bank.filter(it => (!P.f.subj.length || P.f.subj.includes(it.subject)) &&
      (!P.f.type.length || P.f.type.includes(it.type)) && (!P.f.missed || (h[it.id] && h[it.id].last === 0)));
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function practiceNav() {
    const h = hist(), subs = bankSubjects();
    $('#nav').innerHTML = `<h3>Your practice record</h3>` + subs.map(s => {
      const its = P.bank.filter(it => it.subject === s), done = its.filter(it => h[it.id]), miss = its.filter(it => h[it.id] && h[it.id].last === 0);
      return `<div class="prec"><b>${esc(sname(s))}</b><span>${done.length} of ${its.length} tried · ${miss.length} to redo</span></div>`;
    }).join('') + `<p class="mnote">Your record stays on this device only.</p>`;
    const sc = $('#score'); if (sc) sc.textContent = '';
  }

  function chip(group, val, label, on, count) {
    return `<button type="button" class="pchip${on ? ' on' : ''}" data-g="${group}" data-v="${esc(val)}" aria-pressed="${on}">${esc(label)}${count != null ? ` <small>${count}</small>` : ''}</button>`;
  }
  function practiceSetup() {
    P.run && P.run.done && (P.run = null, saveRun());
    const h = hist(), subs = bankSubjects();
    const missedAll = P.bank.filter(it => h[it.id] && h[it.id].last === 0).length;
    const n = pool().length;
    const resume = P.run && !P.run.done;
    $('#main').innerHTML = `<section class="lesson home psetup">
      <div class="crumb">Practice</div>
      <h1>Practice</h1>
      <p class="note">Mixed questions from every finished lesson, in a new random order each time. Topic quizzes stay inside the lessons.</p>
      ${resume ? `<div class="presume"><span>You have a round in progress: question ${P.run.i + 1} of ${P.run.ids.length}.</span><button type="button" class="pbtn primary" id="pResume">Continue</button></div>` : ''}
      <h2 class="rh">Subjects</h2>
      <div class="pchips">${chip('subj', '', 'All', !P.f.subj.length)}${subs.map(s => chip('subj', s, sname(s), P.f.subj.includes(s), P.bank.filter(it => it.subject === s).length)).join('')}</div>
      <h2 class="rh">Question types</h2>
      <div class="pchips">${chip('type', '', 'All', !P.f.type.length)}${TYPES.map(([t, l]) => chip('type', t, l, P.f.type.includes(t), P.bank.filter(it => it.type === t && (!P.f.subj.length || P.f.subj.includes(it.subject))).length)).join('')}</div>
      <h2 class="rh">How many</h2>
      <div class="pchips">${[10, 20, 0].map(k => chip('n', String(k), k ? String(k) : 'All', P.f.n === k)).join('')}</div>
      <label class="rev pmissed"><input type="checkbox" id="pMissed" ${P.f.missed ? 'checked' : ''} ${missedAll ? '' : 'disabled'}> Only questions I got wrong last time (${missedAll})</label>
      <div class="pstart"><button type="button" class="pbtn primary" id="pStart" ${n ? '' : 'disabled'}>${n ? `Start ${P.f.n && P.f.n < n ? P.f.n : n} questions` : 'No questions match'}</button><span class="note">${n} match your choices</span></div>
    </section>`;
    $('.psetup').addEventListener('click', e => {
      const b = e.target.closest('.pchip'); if (!b) return;
      const g = b.dataset.g, v = b.dataset.v;
      if (g === 'n') P.f.n = +v;
      else if (!v) P.f[g] = [];
      else P.f[g] = P.f[g].includes(v) ? P.f[g].filter(x => x !== v) : [...P.f[g], v];
      savePrefs(); practiceSetup();
    });
    $('#pMissed').addEventListener('change', e => { P.f.missed = e.target.checked; savePrefs(); practiceSetup(); });
    $('#pStart').addEventListener('click', () => {
      const ids = shuffle(pool().map(it => it.id));
      P.run = {ids: P.f.n ? ids.slice(0, P.f.n) : ids, i: 0, res: {}, done: false};
      saveRun(); practiceCard();
    });
    const r = $('#pResume'); if (r) r.addEventListener('click', practiceCard);
    document.title = 'Practice · PrepOS';
    practiceNav();
    window.scrollTo(0, 0);
  }

  function record(it, ok) {
    const h = hist(), x = h[it.id] || {r: 0, w: 0};
    ok ? x.r++ : x.w++; x.last = ok ? 1 : 0; x.t = Date.now();
    h[it.id] = x; store.set('prepos-practice', h);
    P.run.res[it.id] = ok ? 1 : 0; saveRun();
  }

  function practiceCard() {
    const run = P.run, byId = id => P.bank.find(it => it.id === id);
    while (run.i < run.ids.length && !byId(run.ids[run.i])) run.i++;   // an item left the bank since the round began
    if (run.i >= run.ids.length) return practiceEnd();
    const it = byId(run.ids[run.i]), answered = it.id in run.res;
    const lessonHref = `#${it.subject}-${it.topic.toLowerCase()}`;
    let body = '';
    if (it.type === 'mcq') {
      body = `<div class="body pq">${md(it.q)}</div><div class="popts">${it.o.map((o, j) => `<button type="button" class="popt" data-j="${j}"><span>${'ABCD'[j]}</span> <em>${inline(o)}</em></button>`).join('')}</div><p class="qexp pexp" hidden></p>`;
    } else {
      body = `<div class="body pq">${md(it.q)}</div>
        ${it.hint ? `<details class="phint"><summary>Hint</summary><div class="body">${md(it.hint)}</div></details>` : ''}
        <button type="button" class="pbtn" id="pShow">${it.type === 'coding' ? 'Show solution' : 'Show answer'}</button>
        <div class="pans body" hidden>${md(it.a)}</div>
        <div class="pgrade" hidden><span>Did you get it?</span><button type="button" class="pbtn good" data-ok="1">I got it</button><button type="button" class="pbtn bad" data-ok="0">I missed it</button></div>`;
    }
    $('#main').innerHTML = `<article class="lesson pcard">
      <div class="pbar"><i style="width:${(run.i / run.ids.length * 100).toFixed(1)}%"></i></div>
      <div class="pmeta"><span>Question ${run.i + 1} of ${run.ids.length}</span><span class="ptag">${esc(tname(it.type))}</span><span class="ptag">${esc(sname(it.subject))} · ${esc(it.topic)}</span>${it.review ? '<span class="ptag rvw" title="The quality check has not passed this question yet">In review</span>' : ''}</div>
      ${it.preview ? '<p class="note pprev">Sample: this lesson is still in review, so this question is not in the real bank yet.</p>' : ''}
      ${body}
      <div class="pfoot"><a href="${lessonHref}" class="plink">Open lesson ${esc(it.topic)}</a><span class="pgap"></span><button type="button" class="pbtn" id="pEnd">End round</button><button type="button" class="pbtn primary" id="pNext" ${answered ? '' : 'hidden'}>${run.i + 1 < run.ids.length ? 'Next' : 'See result'}</button><button type="button" class="pbtn" id="pSkip" ${answered ? 'hidden' : ''}>Skip</button></div>
    </article>`;
    const card = $('.pcard'), next = $('#pNext'), skip = $('#pSkip');
    const reveal = () => { next.hidden = false; skip.hidden = true; next.focus(); };
    if (it.type === 'mcq') {
      const show = pick => {
        card.querySelectorAll('.popt').forEach((b, j) => { b.disabled = true; if (j === it.a) b.classList.add('ok'); if (j === pick && pick !== it.a) b.classList.add('bad'); });
        const ex = card.querySelector('.pexp'); ex.hidden = false;
        ex.innerHTML = (pick == null ? '' : pick === it.a ? '<b>Correct.</b> ' : '<b>Not quite.</b> ') + inline(it.e);
      };
      if (answered) show(null);
      card.querySelector('.popts').addEventListener('click', e => {
        const b = e.target.closest('.popt'); if (!b || b.disabled) return;
        const pick = +b.dataset.j; record(it, pick === it.a); show(pick); reveal();
      });
    } else {
      const ans = card.querySelector('.pans'), grade = card.querySelector('.pgrade'), showBtn = $('#pShow');
      const open = () => { ans.hidden = false; showBtn.hidden = true; };
      if (answered) open(); else showBtn.addEventListener('click', () => { open(); grade.hidden = false; grade.querySelector('button').focus(); });
      grade.addEventListener('click', e => { const b = e.target.closest('[data-ok]'); if (!b) return; record(it, b.dataset.ok === '1'); grade.hidden = true; reveal(); });
    }
    next.addEventListener('click', () => { run.i++; saveRun(); practiceCard(); });
    skip.addEventListener('click', () => { run.i++; saveRun(); practiceCard(); });
    $('#pEnd').addEventListener('click', practiceEnd);
    practiceNav();
    window.scrollTo(0, 0);
  }

  function practiceEnd() {
    const run = P.run, ids = Object.keys(run.res), right = ids.filter(id => run.res[id]).length;
    const missed = ids.filter(id => !run.res[id]).map(id => P.bank.find(it => it.id === id)).filter(Boolean);
    run.done = true; saveRun();
    $('#main').innerHTML = `<section class="lesson home pend">
      <div class="crumb">Practice</div>
      <h1>${right} of ${ids.length} right</h1>
      <div class="bigbar"><i style="width:${ids.length ? (right / ids.length * 100).toFixed(1) : 0}%"></i></div>
      <p class="note">${run.ids.length - ids.length ? `${run.ids.length - ids.length} skipped. ` : ''}${missed.length ? 'These are worth another look:' : 'Nothing missed in this round.'}</p>
      ${missed.length ? `<ol class="pmiss">${missed.map(it => `<li><a href="#revise-${it.subject}-${it.topic.toLowerCase()}">${esc(it.topic)}</a> ${inline(it.q.split('\n')[0])}</li>`).join('')}</ol>` : ''}
      <div class="pstart">${missed.length ? '<button type="button" class="pbtn primary" id="pRedo">Practise the ones I missed</button>' : ''}<button type="button" class="pbtn" id="pNew">New round</button></div>
    </section>`;
    const redo = $('#pRedo');
    if (redo) redo.addEventListener('click', () => { P.run = {ids: shuffle(missed.map(it => it.id)), i: 0, res: {}, done: false}; saveRun(); practiceCard(); });
    $('#pNew').addEventListener('click', () => { P.run = null; saveRun(); practiceSetup(); });
    practiceNav();
    window.scrollTo(0, 0);
  }

  document.addEventListener('keydown', e => {
    if (mode !== 'practice' || e.target.matches('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return;
    const card = $('.pcard'); if (!card) return;
    if (/^[1-4]$/.test(e.key)) { const b = card.querySelectorAll('.popt')[+e.key - 1]; if (b && !b.disabled) b.click(); }
    else if (e.key === 'Enter' && !e.target.closest('button,a')) { const n = $('#pNext'); if (n && !n.hidden) n.click(); }
  });

  async function practice() {
    await boot();
    await loadBank();
    here = {subject: ($('#subject') || {}).value, id: null};
    paintBar();
    practiceSetup();   // offers Continue if a round is in progress
  }

  function route(h) {
    if (h === 'revise' || h.startsWith('revise-')) {
      mode = 'revise';
      revise(h.slice(7)).catch(() => { $('#main').innerHTML = '<p class="note">The revision pages could not load. Reload the page to try again.</p>'; });
      return true;
    }
    if (h === 'practice') {
      mode = 'practice';
      practice().catch(() => { $('#main').innerHTML = '<p class="note">The practice questions could not load. Reload the page to try again.</p>'; });
      return true;
    }
    mode = 'learn';
    lastLearn = h;
    const sel = $('#subject');
    const m = /^([a-z-]+?)-([a-z]+\d+)$/.exec(h);
    here = m ? {subject: m[1], id: m[2].toUpperCase()} : {subject: sel ? sel.value : null, id: null};
    boot().then(paintBar);
    return false;
  }
  return {route};
})();
