/* Prospects: everyone on the list, as a list or as a board of steps.
   In the address (so Back and a bookmark work): view, group, step, source, type, province, next, sort. What he typed in the search box is not: it may be a name. */
(function (AC) {
  'use strict';
  const L = AC.lib, T = AC.tools, { cell, noCell } = T, { h, icon, button, empty } = AC.ui;
  const PAGE = 50;
  const FOLDED = ['lost', 'no'];
  const NEXT = [{ value: 'none', label: 'No next step' }, { value: 'overdue', label: 'Late' }];
  const SORT = [{ value: 'recent', label: 'Latest news first' }, { value: 'name', label: 'Name' }, { value: 'next', label: 'Next reminder' }, { value: 'added', label: 'Added last' }, { value: 'score', label: 'Best score' }];

  /* ---------- the question he is asking ---------- */

  // Only what this page knows: an address typed or bookmarked long ago must not end in an error.
  function asked(ctx) {
    const a = ctx.query, one = (v, list) => (list.includes(v) ? v : '');
    const steps = String(a.step || '').split(',').filter((s) => Object.keys(L.WORDS.step).includes(s));
    return {
      board: a.view === 'board', q: ctx.state.q || '', group: one(a.group, Object.keys(L.WORDS.group)) || 'pipeline', steps, source: one(a.source, Object.keys(L.WORDS.source)), type: L.cleanText(a.type).slice(0, 300),
      province: /^[A-Z]{2}$/.test(a.province || '') ? a.province : '', next: one(a.next, ['none', 'overdue']), sort: one(a.sort, SORT.map((s) => s.value)) || 'recent'
    };
  }
  const some = (o) => { const p = {}; Object.keys(o).forEach((k) => { if (o[k] && o[k].length !== 0) p[k] = o[k]; }); return p; };
  const forList = (f, limit, offset) => ({ p: Object.assign(some({ q: f.q, group: f.group, steps: f.steps, source: f.source, category: f.type, province: f.province, next: f.next, sort: f.sort }), { limit, offset }) });
  const forBoard = (f) => ({ p: some({ q: f.q, source: f.source, category: f.type }) });
  // Somebody may have moved up between two pages.
  function noDoubles(rows) { const seen = new Set(); return rows.filter((r) => !seen.has(r.id) && seen.add(r.id)); }

  async function load(ctx) {
    const f = asked(ctx);
    if (f.board) {
      const [b, l] = await Promise.all([AC.call('ac_board', forBoard(f)), AC.call('ac_prospects', { p: { limit: 1 } })]);   // the list knows every type of business
      T.known.categories = l.categories;
      return { f, columns: b.columns, categories: l.categories, groups: l.groups };
    }
    // As many rows as he had open, a hundred at a time.
    const want = Math.max(PAGE, ctx.state.want || 0), parts = [];
    for (let at = 0; at < want; at += 100) parts.push(AC.call('ac_prospects', forList(f, Math.min(100, want - at), at)));
    const all = await Promise.all(parts);
    T.known.categories = all[0].categories;
    return Object.assign({ f }, all[0], { rows: noDoubles(all.flatMap((a) => a.rows)) });
  }

  /* ---------- filters ---------- */

  const filterCount = (f) => (f.board ? [f.source, f.type] : [f.group !== 'pipeline', f.source, f.type, f.province, f.next]).filter(Boolean).length;
  function change(ctx, patch) { ctx.state.want = 0; ctx.setQuery(patch, 'results'); }
  function clearAll(ctx) {
    ctx.state.q = '';
    const box = document.getElementById('pq');
    box.value = '';
    box.focus();
    change(ctx, { group: '', step: '', source: '', type: '', province: '', next: '' });
  }
  function pick(ctx, name, label, options, value, none) {
    const list = none ? [{ value: '', label: none }].concat(options) : options.slice();
    if (value && !list.some((o) => o.value === value)) list.push({ value, label: value });
    const box = h('select', { id: 'pf-' + name, class: 'field', onchange: () => { change(ctx, Object.assign({ [name]: box.value }, name === 'group' ? { step: '' } : null)); } }, list.map((o) => h('option', { value: o.value }, o.label)));
    box.value = value;
    return h('div', { class: 'pick' + (value && none ? ' is-set' : '') }, h('label', { for: 'pf-' + name }, label), box);
  }
  // Order by and the button Filters, on the line of the search; the boxes unfold under it, at every width.
  function filters(d, ctx) {
    const f = d.f, n = filterCount(f), open = !!ctx.state.filters, types = d.categories.map((c) => ({ value: c, label: L.upperFirst(c) }));
    const sort = !f.board && h('select', { id: 'pf-sort', class: 'field', onchange: () => { change(ctx, { sort: sort.value }); } }, SORT.map((o) => h('option', { value: o.value }, o.label)));
    if (sort) sort.value = f.sort;
    const toggle = h('button', { type: 'button', id: 'pf-open', class: 'btn plain filter-toggle' + (n ? ' is-set' : ''), 'aria-expanded': String(open), 'aria-controls': 'pf-all', onclick: () => { ctx.state.filters = !open; ctx.redraw('results'); } },
      icon('filter', 20), h('span', null, 'Filters' + (n ? ' (' + n + ')' : '')));
    const box = h('div', { id: 'pf-all', class: 'filters' + (open ? ' is-open' : '') },
      !f.board && pick(ctx, 'group', 'Show', L.choices('group').map((g) => ({ value: g.value, label: g.label + ' (' + d.groups[g.value] + ')' })), f.group),
      pick(ctx, 'type', 'Type of business', types, f.type, 'All types'),
      pick(ctx, 'source', 'How you found them', L.choices('source'), f.source, 'Any way'),
      !f.board && pick(ctx, 'province', 'Province', d.provinces.map((v) => ({ value: v, label: v })), f.province, 'All'),
      !f.board && pick(ctx, 'next', 'Next step', NEXT, f.next, 'Any'));
    return [h('div', 'ptools', sort && h('div', 'order', h('label', { for: 'pf-sort' }, 'Order by'), sort), toggle), box];
  }
  // Which filters are on, in words, over the list and when nobody matches: also while the boxes are folded.
  function onNames(f) {
    const on = [!f.board && f.group !== 'pipeline' && L.word('group', f.group), f.type && L.upperFirst(f.type), f.source && L.word('source', f.source), !f.board && f.province, !f.board && f.next && NEXT.find((x) => x.value === f.next).label].filter(Boolean);
    return on.length ? (on.length > 1 ? 'Filters' : 'Filter') + ' on: ' + on.join(', ') : '';
  }
  const onWords = (f) => { const on = onNames(f); return on && '. ' + on; };
  // One button per step, with how many. Several can be on at once. The ones that are over stand a little apart, and quieter.
  function stepRow(d, ctx) {
    const f = d.f, codes = Object.keys(L.WORDS.step);
    if (f.group !== 'pipeline' && !f.steps.length) return null;
    return h('div', { class: 'steps', id: 'p-steps', 'data-keep-scroll': true, role: 'group', 'aria-label': 'Show only these steps' }, codes.map((s) => {
      const on = f.steps.includes(s), n = d.steps[s];
      return h('button', { type: 'button', id: 'ps-' + s, class: 'step-btn' + (n ? '' : ' is-zero') + (T.OPEN.includes(s) ? '' : ' is-over'), 'aria-pressed': String(on),
        onclick: () => { change(ctx, { step: codes.filter((x) => (x === s ? !on : f.steps.includes(x))).join(',') }); } }, L.word('step', s), h('span', 'count', L.fmtNumber(n)));
    }));
  }
  const clearButton = (ctx, main) => button({ id: 'p-clear', label: 'Clear search and filters', kind: main ? 'primary' : 'quiet', small: !main, onclick: () => { clearAll(ctx); } });
  const noneYet = () => empty({ title: 'No prospects yet', text: 'Add the first business you are talking to. The ones outreach finds show here too.', action: button({ id: 'p-first', label: 'Add a prospect', kind: 'primary', opens: true, onclick: () => { AC.addProspect(); } }) });

  /* ---------- the list ---------- */

  // A reply that waits is said by its tag, which is there whatever else comes next.
  const nextOf = (p) => { const n = T.nextWords(p); return n && !n.reply ? n : null; };
  // On a phone the same row is four short lines, without the names of the columns (styles.css, .people).
  function rowOf(p) {
    const next = nextOf(p), marks = T.marks(p), value = [T.monthly(p.monthly_value), T.setup(p.setup_value)].filter(Boolean);
    return h('li', { class: 'plist-row' + (marks.length && !next ? ' is-flowing' : ''), 'data-id': p.id }, h('a', { class: 'prow', id: 'pr-' + p.id, href: '#/prospect/' + p.id },
      h('span', 'cell c-name', h('span', 'row-name', p.business), h('span', 'row-sub', [p.category && L.upperFirst(p.category), p.city].filter(Boolean).join(', '))),
      p.contact_name ? cell('c-person', 'Person', h('span', null, p.contact_name)) : noCell('c-person'),
      cell('c-step', 'Step', h('span', 'marks', T.stepTag(p.step, !!p.client_id), marks)),
      cell('c-last', 'Last contact', h('span', 'when', p.last_contact_at ? T.lone(L.agoWords(p.last_contact_at)) : 'No contact logged'), p.last_contact_kind && h('span', 'row-sub', L.word('kind', p.last_contact_kind))),
      next ? cell('c-next', 'Next step', h('span', { class: next.late ? 'late' : next.none ? 'faded' : null }, next.text), next.note && h('span', 'row-sub clamp', next.note), next.also && h('span', { class: 'row-sub' + (next.also.late ? ' late' : '') }, next.also.text)) : noCell('c-next'),
      value.length ? cell('c-value', 'Value', value.map((v, i) => h('span', { class: i ? 'row-sub' : null }, v))) : noCell('c-value')),
      h('button', { type: 'button', id: 'lg-' + p.id, class: 'log-btn', title: 'Log a contact', 'aria-haspopup': 'dialog', 'aria-label': 'Log a contact with ' + T.nameOf(p), onclick: () => { AC.contacts.log(p); } }, icon('note', 20), h('span', 'log-word', 'Log')));
  }
  function list(d, ctx) {
    const f = d.f, filtered = !!(f.q || f.steps.length || filterCount(f)), left = d.total - d.rows.length;
    if (!d.rows.length) return nobody(d, ctx, filtered);
    const more = left > 0 && button({ id: 'p-more', label: 'Show ' + Math.min(PAGE, left) + ' more', busyLabel: 'Loading…', onclick: () => {
      const want = d.rows.length + PAGE;
      const first = d.rows.length, all = () => document.querySelectorAll('.prow');
      return ctx.more(AC.call('ac_prospects', forList(f, PAGE, d.rows.length)), (old, extra) => { ctx.state.want = want; return Object.assign({}, old, { total: extra.total, rows: noDoubles(old.rows.concat(extra.rows)) }); }, 'results')
        .then(() => { if (!document.getElementById('p-more') && all()[first]) all()[first].focus({ preventScroll: true }); });   // the button is gone: on to the first new one
    } });
    const bare = d.rows.some((p) => p.monthly_value !== null || p.setup_value !== null) ? '' : ' no-value';   // on a small window an empty column gives its room to the names
    return h('div', null,
      h('div', 'count-line', h('p', null, left > 0 ? 'Showing ' + L.fmtNumber(d.rows.length) + ' of ' + L.fmtNumber(d.total) : L.plural(d.total, 'prospect'), onWords(f)), filtered && clearButton(ctx)),
      h('div', { class: 'phead' + bare, 'aria-hidden': 'true' }, ['Business', 'Person', 'Step', 'Last contact', 'Next step', 'Value'].map((w) => h('span', null, w))),
      h('ul', 'rows plist people' + bare, d.rows.map(rowOf)),
      more && h('div', 'more-line', more));
  }
  function nobody(d, ctx, filtered) {
    const f = d.f, elsewhere = Object.keys(L.WORDS.group).filter((g) => g !== (f.board ? 'pipeline' : f.group) && d.groups[g]);
    if (!filtered && !elsewhere.length) return noneYet();
    const jump = elsewhere.map((g) => button({ id: 'pj-' + g, label: L.word('group', g) + ' (' + d.groups[g] + ')', onclick: () => { ctx.state.want = 0; ctx.setQuery({ group: g === 'pipeline' ? '' : g, step: '', view: '' }, f.board ? '' : 'results'); } }));
    return empty({
      title: filtered ? 'Nobody matches' : 'Nobody here', text: (onNames(f) ? onNames(f) + '. ' : '') + (jump.length ? 'There are some here:' : 'Try fewer filters or another spelling.'),
      action: h('div', 'form-actions', jump, filtered && clearButton(ctx, true))
    });
  }

  /* ---------- the board ---------- */

  let dragged = null;   // the card he is dragging: { row, el }
  function card(p) {
    const next = nextOf(p), marks = T.marks(p), about = [p.contact_name, T.monthly(p.monthly_value)].filter(Boolean);
    const li = h('li', { class: 'pcard', draggable: 'true', 'data-id': p.id },
      h('a', { class: 'pcard-name', id: 'pc-' + p.id, href: '#/prospect/' + p.id, draggable: 'false' }, p.business),
      about.length > 0 && h('span', 'row-sub', about.join(', ')),
      next && h('span', 'pcard-next clamp', h('span', { class: next.late ? 'late' : next.none ? 'faded' : null }, next.text), next.note && h('span', 'faded', (/\?$/.test(next.text) ? ' ' : '. ') + next.note)),
      next && next.also && h('span', { class: 'pcard-next' + (next.also.late ? ' late' : '') }, next.also.text),
      marks.length > 0 && h('span', 'marks', marks),
      h('div', 'pcard-acts',
        h('button', { type: 'button', id: 'mv-' + p.id, class: 'pcard-move', 'aria-haspopup': 'dialog', 'aria-label': 'Change step of ' + T.nameOf(p), onclick: () => { T.pickStep(p); } }, T.moveIcon(), 'Step'),
        h('button', { type: 'button', id: 'lg-' + p.id, class: 'log-btn', title: 'Log a contact', 'aria-haspopup': 'dialog', 'aria-label': 'Log a contact with ' + T.nameOf(p), onclick: () => { AC.contacts.log(p); } }, icon('note', 20))));
    li.addEventListener('dragstart', (ev) => {
      dragged = { row: p, el: li };
      li.classList.add('is-dragged');
      if (ev.dataTransfer) { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', ' '); }   // nothing of the record leaves the page
    });
    li.addEventListener('dragend', () => { dragged = null; li.classList.remove('is-dragged'); });
    return li;
  }
  function column(c, ctx, f) {
    const folds = FOLDED.includes(c.step), folded = folds && !(ctx.state.unfold || {})[c.step], id = 'pb-' + c.step;
    const col = h('section', { class: 'pcol' + (folded ? ' is-folded' : ''), 'aria-labelledby': id, 'data-step': c.step },
      h('h2', { class: 'pcol-h', id }, h('span', null, L.word('step', c.step)), ' ', h('span', 'count', L.fmtNumber(c.total))),
      h('p', c.total ? 'pcol-sum' : 'pcol-none', c.total ? T.monthly(c.monthly_value) : 'Nobody'),   // always there, so the cards of every column start at one height
      folds && c.total > 0 && button({ id: 'pu-' + c.step, small: true, label: folded ? 'Show them' : 'Fold away', onclick: () => { ctx.state.unfold = Object.assign({}, ctx.state.unfold, { [c.step]: folded }); ctx.redraw('results'); } }),
      !folded && c.rows.length > 0 && h('ul', 'pcards', c.rows.map(card)),
      !folded && c.total > c.rows.length && h('a', { class: 'link pcol-all', href: '#/' + L.buildHash('prospects', { step: c.step, source: f.source, type: f.type }).slice(2) }, 'See all ' + L.fmtNumber(c.total) + ' in the list'));
    let inside = 0;   // moving over a card inside the column also says "left"
    const out = () => { inside = 0; col.classList.remove('is-over'); };
    col.addEventListener('dragenter', (ev) => { if (!dragged) return; ev.preventDefault(); inside++; col.classList.add('is-over'); });
    col.addEventListener('dragover', (ev) => { if (dragged) { ev.preventDefault(); if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move'; } });
    col.addEventListener('dragleave', () => { if (dragged && --inside <= 0) out(); });
    col.addEventListener('drop', (ev) => {
      if (!dragged) return;
      ev.preventDefault();
      const { row, el } = dragged;
      out();
      if (row.step === c.step) return;
      el.classList.add('is-busy');
      T.move(row, c.step).then(() => { el.classList.remove('is-busy'); });
    });
    return col;
  }
  function board(d, ctx) {
    const sum = (cols) => cols.reduce((n, c) => n + c.total, 0), total = sum(d.columns), open = sum(d.columns.filter((c) => T.OPEN.includes(c.step))), filtered = !!(d.f.q || filterCount(d.f));
    if (!total && !filtered) return nobody(d, ctx, false);
    const idle = d.f.group !== 'pipeline' || d.f.steps.length || d.f.province || d.f.next;
    return h('div', null,
      h('div', 'count-line', h('p', null, L.fmtNumber(total) + ' on your board, ' + L.fmtNumber(open) + ' still open' + onWords(d.f) + '.' + (idle ? ' Your other filters only work in the list.' : '')), filtered && clearButton(ctx)),
      h('div', { class: 'pboard', id: 'pboard', 'data-keep-scroll': true, tabindex: '0', role: 'region', 'aria-label': 'Board, one column for each step' }, d.columns.map((c) => column(c, ctx, d.f))));
  }

  /* ---------- the screen ---------- */

  // Key l: the prospect whose row or card has the focus.
  function about(d, ctx, el) {
    const li = el && el.closest('[data-id]'), id = li && li.getAttribute('data-id');
    return (id && (d.f.board ? d.columns.flatMap((c) => c.rows) : d.rows).find((p) => p.id === id)) || null;
  }

  function render(d, ctx) {
    let timer = null;
    const q = h('input', { id: 'pq', class: 'field', type: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', enterkeyhint: 'search', placeholder: window.innerWidth < 600 ? 'Search' : 'Name, city, phone', 'aria-label': 'Search prospects by name, person, city, phone, email or Instagram' });
    q.value = ctx.state.q || '';
    const look = () => { clearTimeout(timer); if (!q.isConnected) return; const text = L.cleanText(q.value); if ((ctx.state.q || '') === text) return; ctx.state.q = text; ctx.state.want = 0; ctx.refresh(); };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(look, 250); });
    q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') look(); });
    const view = (label, isBoard) => h('button', { type: 'button', id: isBoard ? 'pv-board' : 'pv-list', class: 'view-btn', 'aria-pressed': String(d.f.board === isBoard), onclick: () => {
      if (d.f.board === isBoard) return;
      clearTimeout(timer);
      ctx.state.q = L.cleanText(q.value);   // typed a moment ago, not looked for yet
      ctx.setQuery({ view: isBoard ? 'board' : '' });
    } }, label);
    const toFirst = () => { const n = document.querySelector('.prow, .pcard-name'); if (n) n.focus(); };
    return h('div', 'people-page',
      h('button', { type: 'button', id: 'skip-list', class: 'skip', onclick: toFirst }, d.f.board ? 'Skip to the board' : 'Skip to the list'),
      h('div', 'pbar', h('div', 'pbar-find', icon('find', 20), q), h('div', { class: 'views', role: 'group', 'aria-label': 'Show as' }, view('List', false), view('Board', true))),
      h('div', { id: 'results', class: d.f.board ? 'is-board' : null }, filters(d, ctx), !d.f.board && stepRow(d, ctx), d.f.board ? board(d, ctx) : list(d, ctx)));
  }

  AC.screen({ name: 'prospects', path: 'prospects', nav: 'prospects', title: 'Prospects', skeleton: 'list', part: 'results', wide: true, load, render, about });
})(window.AC);
