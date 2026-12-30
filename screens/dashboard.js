/* Dashboard: one look, how is it going. Four numbers of the last 30 days, who he is in talks with, and under them the reports: did he keep in touch, what is open, how long a yes takes,
   why people said no. Numbers are always there as text; the bar only helps the eye. No percentages: the four numbers count different people. */
(function (AC) {
  'use strict';
  const L = AC.lib, { h, bar, sheet } = AC.ui;
  const DOING = [['out', 'Sent'], ['in', 'Came in'], ['calls', 'Calls'], ['meetings', 'Meetings']];
  const together = (w) => DOING.reduce((n, d) => n + w[d[0]], 0);
  const TOP = ['rp-days', 'rp-talks'];                             // the reports stand under a heading of their own
  const block = (id, title, ...rest) => h('section', { class: 'card rp', 'aria-labelledby': id }, h(TOP.includes(id) ? 'h2' : 'h3', { id, class: 'group-h' }, title), rest);
  // What a number means, folded away; open stays open when the screen draws itself again.
  function how(ctx, key, words) {
    const id = 'how-' + key;
    return h('details', { class: 'rp-about', id, open: !!ctx.state[id], ontoggle: (ev) => { ctx.state[id] = ev.currentTarget.open; } }, h('summary', { id: id + '-sum', 'aria-describedby': 'rp-' + key }, 'How this is counted'), h('p', 'hint', words));
  }
  const role = (r, cls, ...rest) => h('div', { role: r, class: cls }, rest);

  /* ---------- 1. the last 30 days ---------- */

  const LABEL = { contacted: 'Contacted', replied: 'Replied', calls: 'Calls booked', won: 'New clients' };
  function names(x, today) {
    sheet({ title: LABEL[x.key] + ', last 30 days', body: h('div', null, h('ul', 'more-list dash-names', x.rows.map((r) => h('li', null,
      h('a', { class: 'more-row', href: '#/' + (r.client_id ? 'client/' + r.client_id : 'prospect/' + r.prospect_id) }, h('span', 'more-label', r.name), h('span', 'dash-day', L.fmtDay(r.day, today)))))),
      x.n > x.rows.length && h('p', 'hint', 'The newest ' + x.rows.length + ' of ' + L.fmtNumber(x.n) + '.')) });
  }
  function tile(x, today) {
    const n = L.fmtNumber(x.n);
    return h('li', 'dash-tile', h('p', 'dash-label', LABEL[x.key]),
      x.n ? h('button', { type: 'button', class: 'dash-n', id: 'dash-' + x.key, 'aria-label': LABEL[x.key] + ', ' + n + ', show who', 'aria-haspopup': 'dialog', onclick: () => names(x, today) }, n) : h('p', 'dash-n', n),
      x.before !== null && h('p', 'dash-before', (x.before ? L.fmtNumber(x.before) : 'none') + ' in the 30 days before'));
  }
  function thirty(d, ctx) {
    const nothing = d.since === null && d.numbers.every((x) => !x.n), some = d.numbers.some((x) => x.n);
    return block('rp-days', 'Last 30 days',
      nothing ? h('p', null, 'Nothing to count yet. The numbers fill in by themselves once outreach has written to somebody or you have logged a contact.') : h('ul', 'dash-tiles', d.numbers.map((x) => tile(x, d.as_of))),
      d.since > d.from && h('p', 'dash-since', 'Counting started on ' + L.fmtDay(d.since, d.as_of) + ', so this is not a full 30 days yet.'),
      h('p', 'hint dash-say', 'Each person counts once, on the day it first happened.' + (some ? ' Those who replied are not always from those contacted here, so do not divide one by the other. Press a number to see who it is.' : '')),
      how(ctx, 'days', 'These are not the steps people stand at today: somebody who replied now may have been contacted earlier, and may have moved on since. An email that came back still counts as contacted. Moving somebody to Contacted without logging a contact does not count. A call counts on the day it was booked, or on the day of the call when that was earlier or is all that was written down. A call outreach booked stands under today\u2019s date while its day is still ahead. Stops, automatic answers and clients you added by hand do not count.'));
  }

  /* ---------- 2. who he is in talks with ---------- */

  const TALKS = ['replied', 'call_booked', 'call_done', 'wants_price', 'proposal_sent'];
  function talks(pipeline) {
    const t = total(pipeline.filter((s) => TALKS.includes(s.step))), side = t.monthly_value === null ? 'No amounts filled in yet.' : [L.fmtMoney(t.monthly_value) + ' a month if they ' + (t.n === 1 ? '' : 'all ') + 'say yes', blank(t)].filter(Boolean).join(', ');
    return block('rp-talks', 'In talks now',
      t.n ? h('p', 'dash-talks', h('a', { class: 'dash-n', id: 'dash-talks', href: '#/prospects?step=' + TALKS.join() }, L.plural(t.n, 'person', 'people')), h('span', 'dash-money', side)) : h('p', null, 'Nobody is in talks right now.'),
      h('p', 'hint rp-about', 'Everybody from Replied to Proposal sent. The amounts are what you wrote down as their monthly value: not income and not a forecast. New and Contacted are under Still open.'));
  }

  /* ---------- 3. who wrote and called, week by week, this week first ---------- */

  function weekWords(monday) {
    const [a, b] = [monday, L.addDays(monday, 6)].map((d) => L.fmtDay(d, d).split(', ')[1]);   // "Dec 14"
    return a + ' to ' + (a.split(' ')[0] === b.split(' ')[0] ? b.split(' ')[1] : b);
  }
  function weeks(list, ctx) {
    const about = how(ctx, 'weeks', 'Everything with prospects and clients. Sent is what you and outreach sent. Stops from prospects and automatic answers do not count, and neither do notes. A week runs from Monday to Sunday.');
    const first = list.findIndex(together), most = Math.max(...list.map(together)), shown = list.slice(Math.max(0, first)).reverse(), before = list.length - shown.length;
    if (first < 0) return block('rp-weeks', 'Contacts, week by week', h('p', null, 'No contacts in the last 12 weeks.'), about);
    return block('rp-weeks', 'Contacts, week by week',
      h('div', { role: 'table', 'aria-labelledby': 'rp-weeks' },
        role('row', 'rp-row rp-top', role('columnheader', 'rp-week', 'Week'), role('columnheader', 'rp-all', 'All'), DOING.map((d) => role('columnheader', 'rp-n', d[1]))),
        shown.map((w) => role('row', 'rp-row',
          role('rowheader', 'rp-week', w === list[list.length - 1] ? 'This week so far' : weekWords(w.week)),
          role('cell', 'rp-all', bar(together(w), most), h('b', null, L.fmtNumber(together(w)))),
          DOING.map((d) => role('cell', 'rp-n' + (w[d[0]] ? '' : ' is-none'), h('span', { class: 'rp-word', 'aria-hidden': 'true' }, d[1] + ' '), h('span', null, L.fmtNumber(w[d[0]]))))))),
      before > 0 && h('p', 'rp-more', before === 1 ? 'Nothing in the week before that.' : 'Nothing in the ' + before + ' weeks before that.'), about);
  }

  /* ---------- 4. what is open ---------- */

  const money = (s) => (s.monthly_value === null ? (s.n ? 'no amounts yet' : '') : L.fmtMoney(s.monthly_value) + ' a month');
  const blank = (s) => (s.monthly_value === null || !s.no_value ? '' : s.no_value === 1 ? '1 has no amount' : L.fmtNumber(s.no_value) + ' have no amount');
  function total(list) {
    const sum = (k) => list.reduce((n, s) => n + Math.round((s[k] || 0) * 100), 0) / 100;
    return { n: sum('n'), no_value: sum('no_value'), monthly_value: list.some((s) => s.monthly_value !== null) ? sum('monthly_value') : null };
  }
  function open(list, ctx) {
    const all = total(list), about = how(ctx, 'open', 'Everybody at these steps on your board. New holds also people nobody wrote to yet.');
    if (!all.n) return block('rp-open', 'Still open', h('p', null, 'No open prospects right now.'), about);
    // "if they all say yes" stands under In talks now alone: this sum also holds people nobody wrote to yet, and says so.
    const line = (s, name) => h('li', 'rp-line' + (s === all ? ' rp-total' : ''), name, h('b', 'rp-count', L.fmtNumber(s.n)), h('span', 'rp-side', [money(s) + (s === all && s.monthly_value !== null ? ', New and Contacted included' : ''), blank(s)].filter(Boolean).join(', ')));
    return block('rp-open', 'Still open', h('ul', null,
      list.map((s) => line(s, s.n ? h('a', { class: 'rp-name', href: '#/prospects?step=' + s.step }, L.word('step', s.step)) : h('span', 'rp-name', L.word('step', s.step)))), line(all, h('span', 'rp-name', 'All together'))), about);
  }

  /* ---------- 5. how long a yes takes ---------- */

  function yes(c, ctx) {
    const days = c.median_days, within = days === 0 ? 'on the day of the first contact' : 'within ' + L.plural(days, 'day') + ' of the first contact';
    return block('rp-yes', 'How long a yes takes',
      h('p', null, days === null ? 'Too few to say yet: it needs 3 clients that count here, and there ' + (c.n === 1 ? 'is 1' : 'are ' + (c.n || 'none')) + '.' : 'Of ' + L.fmtNumber(c.n) + ' clients in the last year, half said yes ' + within + '.'),
      how(ctx, 'yes', 'From the first contact to the day they signed, or to the day you made them a client when no date is filled in or it is still ahead. Not in it: clients you added by hand or took back, those with no contact written down before that, and those who signed before their first contact.'));
  }

  /* ---------- 6. why people said no ---------- */

  const why = (r) => (r.reason ? L.word(r.step === 'lost' ? 'lost_reason' : 'closed_reason', r.reason) : 'No reason written down');
  function no(list, ctx) {
    const about = how(ctx, 'no', 'Prospects you moved to Lost or Not interested in the last year, or that outreach closed, and who still stand there. Not in it: clients who asked us to stop.');
    if (!list.length) return block('rp-no', 'Why people said no', h('p', null, 'Nobody in the last year.'), about);
    return block('rp-no', 'Why people said no', h('ul', null, list.map((r) => h('li', 'rp-line', h('span', 'rp-name', why(r)), h('b', 'rp-count', L.fmtNumber(r.n)), h('span', 'rp-side', L.word('step', r.step))))),
      h('p', 'rp-links', ['lost', 'no'].filter((s) => list.some((r) => r.step === s)).map((s) => h('a', { class: 'rp-link', href: '#/prospects?step=' + s }, 'See everybody in ' + L.word('step', s)))), about);
  }

  AC.screen({
    name: 'dashboard', path: 'dashboard', nav: 'dashboard', up: 'more',
    title: (d) => (d ? 'Dashboard, ' + L.fmtDay(d.days.as_of, d.days.as_of).split(', ')[1] : 'Dashboard'),
    skeleton: 'list',
    load: () => Promise.all([AC.call('ac_dashboard', {}), AC.call('ac_reports', {})]).then(([days, reports]) => ({ days, reports })),
    render: (d, ctx) => h('div', 'dash', thirty(d.days, ctx), talks(d.reports.pipeline), h('h2', 'dash-more', 'In more detail'),
      weeks(d.reports.contacts_by_week, ctx), h('div', 'dash-pair', open(d.reports.pipeline, ctx), h('div', 'dash-side', yes(d.reports.to_client, ctx), no(d.reports.lost_reasons, ctx))))
  });
})(window.AC);
