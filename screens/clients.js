/* Clients: everyone who said yes, with their status, what they pay and what comes next.
   In the address (so Back and a bookmark work): status, sort. What he typed in the search box is not: it may be a name. */
(function (AC) {
  'use strict';
  const L = AC.lib, T = AC.tools, C = AC.clients, { cell, noCell } = T, { h, icon, button, empty } = AC.ui;
  const SORT = [{ value: 'name', label: 'Name' }, { value: 'status', label: 'Status' }, { value: 'go_live', label: 'Go-live date' }, { value: 'notice', label: 'Notice date' }];
  const STATUSES = Object.keys(L.WORDS.client_status);

  // Only what this page knows: an address typed or bookmarked long ago must not end in an error.
  function asked(ctx) {
    return {
      q: ctx.state.q || '', statuses: String(ctx.query.status || '').split(',').filter((s) => STATUSES.includes(s)),
      sort: SORT.some((s) => s.value === ctx.query.sort) ? ctx.query.sort : 'name'
    };
  }
  async function load(ctx) {
    const f = asked(ctx), p = { sort: f.sort };
    if (f.q) p.q = f.q;
    if (f.statuses.length) p.statuses = f.statuses;
    return Object.assign({ f }, await AC.call('ac_clients', { p }));
  }

  const addButton = (id, kind) => button({ id, label: 'Add a client', kind, opens: true, onclick: () => { C.add(); } });
  // Order by and the button Filters, on the line of the search, as on Prospects; the statuses unfold under it.
  function tools(d, ctx) {
    const n = d.f.statuses.length, open = !!ctx.state.filters;
    const sort = h('select', { id: 'c-sort', class: 'field', onchange: () => { ctx.setQuery({ sort: sort.value === 'name' ? '' : sort.value }, 'results'); } }, SORT.map((o) => h('option', { value: o.value }, o.label)));
    sort.value = d.f.sort;
    const toggle = h('button', { type: 'button', id: 'c-open', class: 'btn plain filter-toggle' + (n ? ' is-set' : ''), 'aria-expanded': String(open), 'aria-controls': 'c-all', onclick: () => { ctx.state.filters = !open; ctx.redraw('results'); } },
      icon('filter', 20), h('span', null, 'Filters' + (n ? ' (' + n + ')' : '')));
    return [h('div', 'ptools', h('div', 'order', h('label', { for: 'c-sort' }, 'Order by'), sort), toggle),
      h('div', { id: 'c-all', class: 'filters' + (open ? ' is-open' : '') }, statusRow(d, ctx))];
  }
  // Which statuses are on, in words, over the list: also while they are folded.
  const onWords = (f) => (f.statuses.length ? '. ' + (f.statuses.length > 1 ? 'Filters' : 'Filter') + ' on: ' + f.statuses.map((s) => L.word('client_status', s)).join(', ') : '');
  function statusRow(d, ctx) {
    return h('div', { class: 'steps few', id: 'c-status', role: 'group', 'aria-label': 'Show only these statuses' }, STATUSES.map((s) => {
      const on = d.f.statuses.includes(s), n = d.statuses[s];
      return h('button', { type: 'button', id: 'cs-' + s, class: 'step-btn' + (n ? '' : ' is-zero'), 'aria-pressed': String(on),
        onclick: () => { ctx.setQuery({ status: STATUSES.filter((x) => (x === s ? !on : d.f.statuses.includes(x))).join(',') }, 'results'); } }, L.word('client_status', s), h('span', 'count', L.fmtNumber(n)));
    }));
  }
  // What needs him, each thing once: a notice date that is near or gone, his reminder, the next onboarding step. On a phone the same row is five to seven short lines, without the names of the columns (styles.css, .people).
  function rowOf(c) {
    const notice = C.noticeWords(c), pack = c.package && L.word('package', c.package), due = c.next && T.nextWords({ next: c.next });
    const over = c.status === 'closed' && c.steps_done < c.steps_total;   // closed with steps open: none of them is next any more
    return h('li', { class: 'plist-row', 'data-id': c.id }, h('a', { class: 'prow', id: 'cr-' + c.id, href: '#/client/' + c.id },
      h('span', 'cell c-name', h('span', 'row-name', c.business), pack && h('span', 'row-sub', pack)),
      c.contact_name ? cell('c-person', 'Person', h('span', null, c.contact_name)) : noCell('c-person'),
      cell('c-step', 'Status', h('span', 'marks', C.statusTag(c.status), C.marks(c))),
      cell('c-last', 'Last contact', c.last_contact_at && h('span', { class: 'lead', 'aria-hidden': 'true' }, 'Last contact'), h('span', 'when', c.last_contact_at ? T.lone(L.agoWords(c.last_contact_at)) : 'No contact logged')),
      notice || due || !over ? cell('c-next', 'What is next', notice && h('span', { class: notice.late ? 'late' : 'near' }, notice.text),
        due && h('span', 'clamp', h('span', { class: due.late ? 'late' : null }, due.text), due.note && ': ' + due.note),
        over ? null : h('span', c.next_step ? null : 'faded', c.next_step ? ['Next: ' + c.next_step.label + '. ', h('span', 'faded', C.stepsWords(c))] : C.stepsWords(c))) : noCell('c-next'),
      c.monthly_fee === null ? noCell('c-value') : cell('c-value', 'Monthly fee', h('span', null, T.monthly(c.monthly_fee)))),
      h('button', { type: 'button', id: 'lg-' + c.id, class: 'log-btn', title: 'Log a contact', 'aria-haspopup': 'dialog', 'aria-label': 'Log a contact with ' + T.nameOf(c), onclick: () => { AC.contacts.log(c); } }, icon('note', 20), h('span', 'log-word', 'Log')));
  }
  function list(d, ctx) {
    const filtered = !!(d.f.q || d.f.statuses.length), all = STATUSES.reduce((n, s) => n + d.statuses[s], 0);
    const clear = (main) => button({ id: 'c-clear', label: 'Clear search and filters', kind: main ? 'primary' : 'quiet', small: !main, onclick: () => {
      const box = document.getElementById('cq');
      ctx.state.q = '';
      box.value = '';
      box.focus();
      ctx.setQuery({ status: '' }, 'results');
    } });
    if (!all && !d.f.q) {
      return empty({ title: 'No clients yet', text: 'When a prospect says yes, open them and press Make a client. Their history comes along.',
        action: h('div', 'form-actions', h('a', { class: 'btn primary', href: '#/prospects' }, 'Go to Prospects'), addButton('c-first')) });
    }
    if (!d.rows.length) return empty({ title: 'Nobody matches', text: 'Try another status or another spelling.', action: clear(true) });
    return h('div', null,
      h('div', 'count-line', h('p', null, L.plural(d.total, 'client') + (filtered && d.total !== all ? ' of ' + L.fmtNumber(all) : ''), onWords(d.f), filtered ? null : '.'),
        !filtered && h('p', 'sum', d.statuses.live ? 'Coming in: ' + L.fmtMoney(d.monthly_total) + ' a month from ' + L.plural(d.statuses.live, 'live client') : 'Nobody live yet'),   // only over the whole list: beside a part of it the sum would seem to be about that part
        filtered && clear()),
      h('div', { class: 'phead clients', 'aria-hidden': 'true' }, ['Business', 'Person', 'Status', 'Last contact', 'What is next', 'Monthly fee'].map((w) => h('span', null, w))),
      h('ul', 'rows plist people clients', d.rows.map(rowOf)));
  }

  function render(d, ctx) {
    let timer = null;
    const q = h('input', { id: 'cq', class: 'field', type: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', enterkeyhint: 'search', placeholder: window.innerWidth < 600 ? 'Search' : 'Name, city, phone', 'aria-label': 'Search clients by name, person, city, phone, email or Instagram' });
    q.value = ctx.state.q || '';
    const look = () => { clearTimeout(timer); if (!q.isConnected) return; const text = L.cleanText(q.value); if ((ctx.state.q || '') === text) return; ctx.state.q = text; ctx.refresh(); };
    q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(look, 250); });
    q.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') look(); });
    return h('div', 'people-page',
      h('div', 'pbar', h('div', 'pbar-find', icon('find', 20), q)),
      h('div', { id: 'results' }, tools(d, ctx), list(d, ctx)));
  }

  // Key l: the client whose row has the focus.
  function about(d, ctx, el) {
    const li = el && el.closest('[data-id]');
    return (li && d.rows.find((c) => c.id === li.getAttribute('data-id'))) || null;
  }

  AC.screen({ name: 'clients', path: 'clients', nav: 'clients', title: 'Clients', skeleton: 'list', part: 'results', wide: true, load, render, about,
    adds: { label: 'Add a client', run: () => C.add() },   // the + on a phone
    actions: () => { const b = addButton('c-add'); b.classList.add('wide-only'); return [b]; } });
})(window.AC);
