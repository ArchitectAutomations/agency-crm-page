/* Calendar: what has a day. Month = one month at a time, and the things of the picked day under it. List = today and the next six weeks.
   A thing here is an open reminder, a booked call, a client's notice or go-live date, or a meeting that was logged (the database decides which: ac_calendar). None of them but a meeting knows an hour.
   The heading and the month are drawn from the answer, never from the address: a month that did not load must not stand under another one's name. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, C = AC.clients, R = AC.reminders, { h, icon, button, empty } = ui;
  const VIEW_KEY = 'ac_calendar_view', FIRST = '2024-01', LAST = '2099-12', WEEKS6 = 41, FOLD = 20;
  const KINDS = { call: ['phone', 'call'], reminder: ['clock', 'reminder'], notice: ['flag', 'notice date'], go_live: ['flag', 'go-live date'], meeting: ['meet', 'meeting'] };
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* ---------- which view, which month, which day ---------- */

  const onPhone = () => window.innerWidth < 901;
  const viewOf = (ctx) => [ctx.query.show, ui.store.get(VIEW_KEY)].find((v) => v === 'month' || v === 'list') || (onPhone() ? 'list' : 'month');   // what he chose last on this device
  const thisMonth = () => AC.today().slice(0, 7);
  const monthOf = (ctx) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(ctx.query.month || '') && ctx.query.month >= FIRST && ctx.query.month <= LAST ? ctx.query.month : thisMonth());
  const lastOf = (month) => L.addDays(L.shiftMonth(month, 1) + '-01', -1);
  // Another month, asked from the one he asked for last, so three quick presses are three months. day = the day to stand on there.
  function goTo(ctx, month, day) {
    if (month < FIRST || month > LAST) return;
    ctx.state.day = day || null;
    ctx.setQuery({ month: month === thisMonth() ? '' : month }, 'results');
  }
  function show(ctx, view) { ui.store.set(VIEW_KEY, view); ctx.setQuery({ show: view }, 'results'); }
  // The day he picked; else today, or in another month the first day with something on it.
  const pickedOf = (d, ctx) => { const day = ctx.state.day; return day >= d.from && day <= d.to ? day : d.today >= d.from && d.today <= d.to ? d.today : d.days.length ? d.days[0].day : d.from; };
  const on = (d, day) => d.days.find((x) => x.day === day) || { day, total: 0, items: [] };

  /* ---------- the acts of one thing ---------- */

  const isStop = (x) => !!x.reminder && x.reminder.kind === 'stop_asked';   // Grok Bot wrote it down and he has not answered: never behind "Show more"
  const isLate = (x) => x.late && !isStop(x);   // that is a question for him, never late work

  const nameOf = (x) => L.short(x.name, 60);
  const OPENS = { opens: true, busyLabel: 'Opening…' };
  // The record as it is right now: they may have moved on since this screen was loaded. Has he left by the time it comes, or opened something else, nothing opens.
  function whenThere(x, then) {
    const at = window.location.hash;
    return T.recordOf(x).then((rec) => { if (window.location.hash === at && ui.isOpen() && !ui.hasSheet()) then(rec); });
  }
  function newCallDay(x, p) {
    if (p.step === 'call_booked' && !p.client_id && !p.opted_out) { T.move(p, 'call_booked'); return; }
    ui.toast('There is no booked call with ' + nameOf(x) + ' any more.');
    ui.refresh();
  }
  function actsOf(x, d) {
    if (x.kind === 'reminder') return R.actsOf(x.reminder, { id: 'cal' });
    if (x.kind === 'call' && (x.late || x.stop_waits)) return [{ id: 'cal-tell-' + x.id, label: 'Answer on Today', run() {}, draw: () => h('a', { class: 'btn small quiet', id: 'cal-tell-' + x.id, href: '#/today', 'aria-label': 'Answer on Today: ' + (x.stop_waits ? 'whether ' + nameOf(x) + ' asked us to stop' : 'how the call with ' + nameOf(x) + ' went') }, h('span', 'btn-label', 'Answer on Today')) }];
    if (x.kind === 'call') return [Object.assign({ id: 'cal-call-' + x.id, label: 'Change the day', about: 'the call with ' + nameOf(x), run: () => whenThere(x, (p) => { newCallDay(x, p); }) }, OPENS)];
    if (x.kind === 'meeting') return [];
    const key = x.kind === 'notice' ? 'notice_on' : 'go_live_on';
    return [Object.assign({ id: 'cal-' + x.kind + '-' + x.id, label: 'Change the date', about: KINDS[x.kind][1] + ' of ' + nameOf(x), run: () => whenThere(x, (c) => { C.edit(c, 'dates', key); }) }, OPENS)];
  }
  function words(x, day, d) {
    if (x.kind === 'reminder') return x.reminder.note || 'No note';
    if (x.kind === 'call') return x.late ? 'Call: how did it go?' : 'Call booked';
    if (x.kind === 'notice') return 'Notice date';
    if (x.kind === 'go_live') return ['live', 'offboarding'].includes(x.status) && day <= d.today ? 'Went live' : 'Go-live';
    return (x.who === 'outreach' ? 'Outreach logged a meeting' : 'You met') + (x.at ? ', ' + L.fmtTime(x.at) : '');
  }
  const whose = (x) => (x.who !== 'grok_bot' ? null : x.kind === 'reminder' ? R.whoSet(x.reminder) : x.kind === 'meeting' ? 'Logged by Grok Bot' : 'Booked by Grok Bot');

  /* ---------- the lines of a day ---------- */

  const lineId = (x) => x.kind + '-' + x.id;   // a client's two dates are one record
  function line(x, day, d) {
    const acts = T.onLine(actsOf(x, d), { id: 'cal-more-' + lineId(x), name: nameOf(x) }), by = whose(x), alarm = x.reminder && x.reminder.opted_out ? 'Asked us to stop' : x.stop_waits ? 'They asked us to stop' : null;      // the second one waits for his answer, on Today
    return h('li', { class: 'day-row cal-row', 'data-row': lineId(x) },
      h('div', 'day-main',
        h('div', 'day-who', h('a', { class: 'day-name', id: 'cal-name-' + lineId(x), href: '#/' + (x.client_id ? 'client/' + x.client_id : 'prospect/' + x.prospect_id) }, x.name), isLate(x) && h('span', 'late cal-is-late', 'Late'), alarm && h('span', 'tag alarm', alarm)),
        h('p', 'cal-what', icon(KINDS[x.kind][0], 16), h('span', null, words(x, day, d))), by && h('p', 'hint', by)),
      acts.length > 0 && h('div', 'day-acts', acts));
  }
  const missing = (one) => one.total > one.items.length && h('p', 'hint cal-foot', L.fmtNumber(one.total - one.items.length) + ' more on this day are not shown here. ', h('a', { class: 'link', href: '#/reminders' }, 'See all reminders'));
  const dayHead = (day, d) => (day === d.today ? 'Today, ' : day === L.addDays(d.today, 1) ? 'Tomorrow, ' : '') + L.fmtDay(day, d.today);
  const moreButton = (n, ctx) => h('p', 'day-more', button({ id: 'cal-rest', label: 'Show ' + L.fmtNumber(n) + ' more', kind: 'quiet', onclick: () => { ctx.state.all = true; ctx.redraw('results'); } }));

  /* ---------- the month ---------- */

  const count = (n, kind) => (n ? L.plural(n, KINDS[kind][1]) : null);
  function saysOf(one, d) {
    const n = (k) => one.items.filter((x) => x.kind === k).length, late = one.items.filter(isLate).length;
    const what = one.total > one.items.length ? [L.fmtNumber(one.total) + ' things'] : Object.keys(KINDS).map((k) => count(n(k), k));
    return L.fmtDay(one.day, d.today) + (one.day === d.today ? ', today' : '') + ': ' + (what.concat(late ? late + ' late' : null).filter(Boolean).join(', ') || 'nothing');
  }
  const mark = (x) => (isLate(x) ? h('span', 'cal-late', '!') : icon(KINDS[x.kind][0], 13));
  // The names stand there on a computer, the dots on a phone (styles.css); for a screen reader the label of the day says it all.
  function cell(day, d, picked, ctx) {
    if (!day) return h('td');
    const one = on(d, day), names = one.items.slice(0, 2), dots = one.items.slice(0, 3);
    return h('td', null, h('button', { type: 'button', id: 'cal-' + day, class: 'cal-day' + (day < d.today ? ' is-past' : ''), 'data-day': day, tabindex: day === picked ? '0' : '-1', 'aria-pressed': String(day === picked), 'aria-current': day === d.today ? 'date' : null, 'aria-label': saysOf(one, d), onclick: () => { pick(day, ctx); } },
      h('span', { class: 'cal-num', 'aria-hidden': 'true' }, String(+day.slice(8))),
      one.total > 0 && h('span', { class: 'cal-names', 'aria-hidden': 'true' }, names.map((x) => h('span', 'cal-one', mark(x), h('span', 'cal-name', x.name))), one.total > names.length && h('span', 'cal-plus', L.fmtNumber(one.total - names.length) + ' more')),
      one.total > 0 && h('span', { class: 'cal-dots', 'aria-hidden': 'true' }, dots.map((x) => (isLate(x) ? h('span', 'cal-late', '!') : h('span', 'cal-dot'))), one.total > dots.length && h('span', 'cal-plus', '+' + L.fmtNumber(one.total - dots.length)))));
  }
  const focusDay = (day) => { const b = document.getElementById('cal-' + day); if (b) b.focus(); return b; };
  function pick(day, ctx) {
    Object.assign(ctx.state, { day, all: false });
    ctx.redraw('results');
    const was = window.scrollY;
    document.getElementById('cal-list').querySelector('.day-row, .rec-line').scrollIntoView({ block: 'nearest' });   // the heading of the day and its first line, no further: the day he pressed stays in sight
    if (window.scrollY !== was) ui.holdPress();   // something else lies under his finger now
  }
  // One Tab stop for the whole month; inside it the arrow keys go from day to day, and stop at the edges of the month.
  function onKey(ev, d, ctx) {
    const b = ev.target.closest('[data-day]'), day = b && b.getAttribute('data-day');
    if (!day || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'PageUp' || ev.key === 'PageDown') {
      ev.preventDefault();
      const month = L.shiftMonth(monthOf(ctx), ev.key === 'PageUp' ? -1 : 1);
      if (month < FIRST || month > LAST) return;
      const same = month + '-' + (ctx.state.wish = ctx.state.wish || day.slice(8)), end = lastOf(month), to = same < end ? same : end;   // from the 31st over a short month and back: the 31st again
      ctx.focusTo = to;
      goTo(ctx, month, to);
      return;
    }
    const week = new Date(day + 'T00:00:00Z').getUTCDay(), by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -week, End: 6 - week }[ev.key];
    if (by === undefined) return;
    ev.preventDefault();
    ctx.state.wish = null;
    let to = L.addDays(day, by);
    if (ev.key === 'Home' && to < d.from) to = d.from;
    if (ev.key === 'End' && to > d.to) to = d.to;
    if (to < d.from || to > d.to || to === day) return;
    b.setAttribute('tabindex', '-1');
    focusDay(to).setAttribute('tabindex', '0');
  }
  function month(d, ctx) {
    const ym = d.from.slice(0, 7), picked = pickedOf(d, ctx), one = on(d, picked), title = L.monthTitle(ym);
    const arrow = (id, label, iconName, to) => h('button', { type: 'button', id, class: 'icon-btn', 'aria-label': label, 'aria-disabled': to < FIRST || to > LAST ? 'true' : null, onclick: () => { ctx.state.wish = null; goTo(ctx, L.shiftMonth(monthOf(ctx), id === 'cal-prev' ? -1 : 1)); } }, icon(iconName));
    if (ctx.focusTo) { const to = ctx.focusTo; ctx.focusTo = null; setTimeout(() => { focusDay(to); }, 0); }
    if (ctx.told && ctx.told !== title) ui.say(title);
    ctx.told = title;
    const table = h('table', { class: 'cal-grid', 'aria-label': title }, h('thead', null, h('tr', null, WEEK.map((w) => h('th', { scope: 'col' }, h('span', 'sr-only', w), h('span', { 'aria-hidden': 'true' }, w.slice(0, 3)))))),
      h('tbody', null, L.monthGrid(ym).map((week) => h('tr', null, week.map((day) => cell(day, d, picked, ctx))))));
    table.addEventListener('keydown', (ev) => { onKey(ev, d, ctx); });
    const shown = ctx.state.all ? one.items : one.items.slice(0, Math.max(FOLD, one.items.filter(isStop).length));   // the stops stand first (ac_calendar)
    const set = picked >= d.today && remindButton(d, picked), nothing = d.days.length ? 'Nothing on this day.' : 'Nothing in ' + title.split(' ')[0] + (d.to < d.today ? '.' : ' yet.');
    return h('div', null,
      h('div', 'cal-card', h('div', 'cal-head', arrow('cal-prev', 'The month before', 'back', L.shiftMonth(ym, -1)), h('h2', { class: 'cal-title', id: 'cal-title' }, title), arrow('cal-next', 'The next month', 'next', L.shiftMonth(ym, 1))), table),
      h('p', { class: 'cal-key', 'aria-hidden': 'true' }, [['clock', 'Reminder'], ['phone', 'Call'], ['meet', 'Meeting'], ['flag', 'Client date']].map((k) => h('span', 'cal-names', icon(k[0], 14), k[1])), h('span', 'cal-dots', h('span', 'cal-dot'), 'Something on that day'), h('span', null, h('span', 'cal-late', '!'), 'Late')),
      h('section', { id: 'cal-list', class: 'cal-list', 'aria-labelledby': 'cal-day-h' },
        h('div', 'cal-bar', h('h3', { class: 'group-h', id: 'cal-day-h' }, dayHead(picked, d)), one.total > 0 && set),
        one.total ? h('ul', 'rows', shown.map((x) => line(x, picked, d))) : h('div', 'rec-line', h('p', 'hint', nothing), set),
        shown.length < one.items.length ? moreButton(one.items.length - shown.length, ctx) : missing(one)));
  }
  // Who it is about he picks in Find; the day is filled in already, unless he comes from the list.
  function remindButton(d, day) {
    const b = button({ id: 'cal-set', label: 'Set a reminder', icon: 'clock', small: true, opens: true, onclick: () => {
      ui.showFind({ title: 'Remind me about whom?', onpick: (who) => T.recordOf(who).then((rec) => () => { R.remind(rec, day && { due_on: day }); }) });
    } });
    if (day) b.setAttribute('aria-label', 'Set a reminder on ' + L.fmtDay(day, d.today));
    return b;
  }

  /* ---------- the list ---------- */

  function list(d, ctx) {
    if (!d.days.length) return empty({ title: 'Nothing planned in the next 6 weeks', text: 'Open a prospect or a client and press Remind me. Booked calls and the dates of your clients show here by themselves.', action: h('a', { class: 'btn primary', href: '#/prospects' }, 'Go to Prospects') });
    let n = 0, days = d.days;
    if (!ctx.state.all) days = d.days.filter((one) => { const fits = n < FOLD || one.items.some(isStop); n += fits ? one.total : 0; return fits; });   // folds at the end of a day
    const rest = d.days.filter((one) => !days.includes(one)).reduce((sum, one) => sum + one.total, 0), after = L.addDays(d.to, 1).slice(0, 7);
    return h('div', null, days.map((one) => h('section', 'cal-list', h('h2', 'group-h', dayHead(one.day, d)), h('ul', 'rows', one.items.map((x) => line(x, one.day, d))), missing(one))),
      rest > 0 && moreButton(rest, ctx),
      h('p', 'hint cal-foot', 'Later than ' + L.fmtDay(d.to, d.today) + ': see ', h('a', { class: 'link', href: '#/calendar?show=month&month=' + after }, 'Month'), '.'));
  }

  /* ---------- the page ---------- */

  function bar(d, ctx) {
    const one = (view, label) => h('button', { type: 'button', id: 'cal-v-' + view, class: 'view-btn', 'aria-pressed': String(d.view === view), onclick: () => { show(ctx, view); } }, label);
    return h('div', 'cal-bar cal-top', h('div', { class: 'views', role: 'group', 'aria-label': 'How to show it' }, onPhone() ? [one('list', 'List'), one('month', 'Month')] : [one('month', 'Month'), one('list', 'List')]),
      d.view === 'list' ? remindButton(d) : button({ id: 'cal-today', label: 'Today', small: true, onclick: () => { Object.assign(ctx.state, { wish: null, all: false }); goTo(ctx, thisMonth()); } }));
  }
  const page = (d, ctx) => h('div', { id: 'results' }, bar(d, ctx),
    d.late && h('p', 'cal-warn', h('span', 'late', 'Some things from before wait for you.'), ' ', h('a', { class: 'link', href: '#/today' }, 'See them on Today')),
    d.view === 'month' ? month(d, ctx) : list(d, ctx),
    h('p', 'hint cal-foot', 'A booked call has a day here but no hour. The steps of the onboarding have no due date, so they are not here.'));

  AC.screen({
    name: 'calendar', path: 'calendar', nav: 'calendar', part: 'results',
    title: 'Calendar',
    skeleton: 'list',
    load(ctx) {
      const view = viewOf(ctx), m = monthOf(ctx), today = AC.today(), from = view === 'month' ? m + '-01' : today;
      return AC.call('ac_calendar', { p: { from, to: view === 'month' ? lastOf(m) : L.addDays(today, WEEKS6) } }).then((a) => Object.assign({ view }, a));
    },
    about(d, ctx, el) {   // the keys l and r, on a line
      const li = el && el.closest('[data-row]'), all = d.days.flatMap((one) => one.items), x = li && all.find((y) => lineId(y) === li.getAttribute('data-row'));
      return x ? { load: () => T.recordOf(x) } : null;
    },
    render: (d, ctx) => h('div', 'cal', page(d, ctx))
  });
})(window.AC);
