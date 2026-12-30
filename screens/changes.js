/* Who changed what: every change made in the CRM, by Kevin or by Grok Bot, newest first, in the words the timeline uses. */
(function (AC) {
  'use strict';
  const L = AC.lib, { h, button, empty } = AC.ui;
  const PAGE = 50;
  const WHO = [['', 'Everyone'], ['kevin', 'Kevin'], ['grok_bot', 'Grok Bot']];
  const whoOf = (ctx) => (ctx.query.who === 'kevin' || ctx.query.who === 'grok_bot' ? ctx.query.who : '');
  const ask = (who, before) => { const p = { limit: PAGE }; if (who) p.who = who; if (before) p.before = before; return AC.call('ac_changes', { p }).then((a) => ({ who, rows: a.rows, older: a.more })); };

  function views(ctx) {
    return h('div', { class: 'views rem-views', role: 'group', 'aria-label': 'Whose changes' }, WHO.map(([value, label]) => h('button', { type: 'button', id: 'cv-' + (value || 'all'), class: 'view-btn', 'aria-pressed': String(whoOf(ctx) === value), onclick: () => { ctx.setQuery({ who: value }, 'results'); } }, label)));
  }
  const line = (r) => h('li', 'chg-row',
    h('div', 'chg-main', h('a', { class: 'rem-name', id: 'chg-' + r.id, href: '#/' + (r.client_id ? 'client/' + r.client_id : 'prospect/' + r.prospect_id) }, r.name), h('p', null, L.changeWords(r.change))),
    h('p', 'chg-when', h('span', r.who === 'grok_bot' ? 'tag' : null, L.word('who', r.who)), h('span', null, L.fmtTime(r.at))));

  // After it the focus is on the first one that is new.
  function older(d, ctx) {
    const n = d.rows.length, b = button({ id: 'chg-older', label: 'Show older', busyLabel: 'Loading…', onclick: () => ctx.more(ask(d.who, d.rows[n - 1].id), (old, extra) => Object.assign({}, old, { rows: old.rows.concat(extra.rows), older: extra.older }), 'results')
      .then(() => { const next = document.querySelectorAll('.rem-name')[n]; if (next) next.focus(); }) });
    return h('div', 'more-line', b);
  }
  function results(d, ctx) {
    if (!d.rows.length) return empty({ title: d.who === 'grok_bot' ? 'Grok Bot has not changed anything yet' : d.who ? 'You have not changed anything yet' : 'No changes yet', text: 'Everything that is added or changed here shows on this page, with who did it and when.' });
    return h('div', null, L.byDay(d.rows).map((g) => h('section', 'chg-day', h('h2', 'group-h', L.dayHead(g.day, AC.today())), h('ul', 'rows', g.items.map(line)))), d.older && older(d, ctx));
  }

  AC.screen({
    name: 'changes', path: 'changes', nav: 'more', up: 'more', part: 'results',
    title: 'Who changed what',
    skeleton: 'list',
    load: (ctx) => ask(whoOf(ctx)),
    render: (d, ctx) => h('div', 'rem-page', h('div', { id: 'results' }, views(ctx), results(d, ctx)))
  });
})(window.AC);
