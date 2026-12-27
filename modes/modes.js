// PrepOS modes: Learn (app.js) · Revise · Practice. Owned by the revision/practice thread.
// Hashes: #revise, #revise-<subject>, #revise-<subject>-<id> (plain #names only, so the artifact URL can carry them).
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
      <div class="meta"><span class="badge claude">Written by Claude</span>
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

  function route(h) {
    if (h === 'revise' || h.startsWith('revise-')) {
      mode = 'revise';
      revise(h.slice(7)).catch(() => { $('#main').innerHTML = '<p class="note">The revision pages could not load. Reload the page to try again.</p>'; });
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
