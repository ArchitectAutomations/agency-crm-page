/* All reminders: a stop he has to decide, then what is late, today, in the next seven days, later. Done ones on their own page of the list. */
(function (AC) {
  'use strict';
  const L = AC.lib, R = AC.reminders, { h, empty } = AC.ui;
  const GROUPS = [['overdue', 'Late', (n) => n < 0], ['today', 'Today', (n) => n === 0], ['week', 'In the next 7 days', (n) => n > 0 && n <= 7], ['later', 'Later', (n) => n > 7]];
  const showsDone = (ctx) => ctx.query.show === 'done';

  function views(ctx) {
    const one = (label, value) => h('button', { type: 'button', id: 'rv-' + (value || 'open'), class: 'view-btn', 'aria-pressed': String((ctx.query.show || '') === value), onclick: () => { ctx.setQuery({ show: value }, 'results'); } }, label);
    return h('div', { class: 'views rem-views', role: 'group', 'aria-label': 'Which reminders' }, one('To do', ''), one('Done', 'done'));
  }
  const list = (rows) => h('ul', 'rows', rows.map((r) => R.lineOf(r, true)));
  const asks = (r) => r.kind === 'stop_asked';   // a question for him, never late work
  const section = (key, title, n, rows) => n > 0 && h('section', { class: 'rem-group', id: 'rg-' + key }, h('h2', 'group-h', title, ' ', h('span', 'count', L.fmtNumber(n))), rows.length > 0 ? list(rows) : h('p', 'hint', 'Not shown yet.'));
  function results(d) {
    if (d.done) return d.rows.length ? h('div', null, list(d.rows), d.rows.length >= 50 && h('p', 'hint rem-foot', 'These are the last 50.')) : empty({ title: 'Nothing done yet', text: 'A reminder you mark done shows here, and can be put back.' });
    if (!d.rows.length) {
      return empty({ title: 'No reminders', text: 'Open a prospect or a client and press Remind me. On the day it shows on Today.', action: h('a', { class: 'btn primary', href: '#/prospects' }, 'Go to Prospects') });
    }
    // At most 300 come, the soonest first. Then every group says how many it really has, also one that did not fit at all.
    const stops = d.rows.filter(asks), cut = GROUPS.reduce((n, [key]) => n + d.counts[key], 0) > d.rows.length;
    const none = GROUPS.filter(([key, , fits]) => d.counts[key] > 0 && !d.rows.some((r) => fits(r.days))), first = none[0];   // the last ones: the soonest come first
    return h('div', null, cut && h('p', 'hint rem-cut', 'Showing the first ' + d.rows.length + '. Do or move some, and the rest come up.' + (first ? ' ' + first[1] + ' (' + d.counts[first[0]] + ')' + (none.length > 1 ? ' and later are' : ' is') + ' not shown yet.' : '')), section('stops', 'They asked us to stop', stops.length, stops), GROUPS.map(([key, title, fits]) => {
      const all = d.rows.filter((r) => fits(r.days)), rows = all.filter((r) => !asks(r));
      return section(key, title, cut ? d.counts[key] - (all.length - rows.length) : rows.length, rows);
    }));
  }
  function about(d, ctx, el) {
    const li = el && el.closest('[data-row]'), r = li && d.rows.find((x) => x.id === li.getAttribute('data-row'));
    return r ? { load: () => AC.tools.recordOf(r) } : null;
  }

  AC.screen({
    name: 'reminders', path: 'reminders', nav: 'more', up: 'more', part: 'results',
    title: 'Reminders',
    skeleton: 'list',
    about,
    load: (ctx) => { const done = showsDone(ctx); return AC.call('ac_reminders', { p: { when: done ? 'done' : 'all_open' } }).then((a) => Object.assign({ done }, a)); },
    render: (d, ctx) => h('div', 'rem-page', h('div', { id: 'results' }, views(ctx), results(d)))
  });
})(window.AC);
