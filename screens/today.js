/* Today: who needs Kevin, in what order, and why, with the act right there.
   Everybody stands here once, in the first group that fits (the database decides which: ac_today). Above the line = today; below it, when there is time.
   A group with nobody in it is not shown. After every act the screen loads again and the focus goes to the next line, so he can keep going.
   A line has two acts in sight and the rest behind More (T.onLine). What keeps somebody safe or closes the line never goes behind it. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, C = AC.clients, R = AC.reminders, { h, button } = ui;

  /* ---------- the acts ---------- */

  const who = (r) => ({ id: r.client_id || r.prospect_id, business: r.name });
  const pathOf = (r) => (r.client_id ? 'client/' + r.client_id : 'prospect/' + r.prospect_id);
  const person = (r) => ({ id: r.prospect_id, business: r.name });   // the outreach side of them, also of a client
  const full = (r, over, then) => T.recordOf(r).then((rec) => { over(); then(rec); });   // the button is busy until the record is there; over() closes More, when it was pressed there
  const act = (r, key, label, more) => Object.assign({ id: 'td-' + key + '-' + r.prospect_id, label, about: T.nameOf(who(r)) }, more);   // as T.onLine wants it
  const OPENS = { opens: true, busyLabel: 'Opening…' };
  const log = (r, more) => act(r, 'log', 'Log a contact', Object.assign({ run: (over) => full(r, over, (rec) => { AC.contacts.log(rec); }) }, OPENS, more));
  // Also how a line below the rule is put aside: it comes back on that day. Two stay whatever day he picks: a look-alike, outreach can still write to them, and a client whose notice date is near or gone.
  function remind(r, more) {
    return act(r, 'remind', 'Remind me', Object.assign({ run: (over) => full(r, over, (rec) => {
      R.remind(rec, { also: r.notice_on && 'The notice date stays on Today until you change it or close the client.', said: (m) => !r.like && !r.notice_on && m.due_on > AC.today() && 'Put aside until ' + L.fmtDay(m.due_on, AC.today()) });
    }) }, OPENS, more));
  }
  const newDate = (r, words) => act(r, 'date', words || 'Change date', Object.assign({ run: (over) => full(r, over, (c) => { C.edit(c, 'dates', 'notice_on'); }) }, OPENS));
  // To the address they wrote from, with nothing in it: the words are his, and he logs the answer when it is sent. Not to one that nobody reads.
  const mail = (r, kind) => r.reply_to && !L.noReply(r.reply_to) && L.mailHref(r.reply_to) && act(r, 'mail', 'Answer by email', { kind, mail: r.reply_to, name: 'Answer by email: ' + T.nameOf(who(r)) + ', ' + r.reply_to });
  const call = (r) => !(r.reminder && r.reminder.opted_out) && R.callAct(r.phone, r.name, r.contact_name);

  // The call was, or is, today: what came of it is one press, and what each answer needs is asked after that.
  function howDidItGo(p) {
    // The record as it is right now: somebody may have moved them, or the call, since this line was drawn.
    if (p.step !== 'call_booked' || p.client_id || p.opted_out || p.call_date > AC.today()) {
      ui.toast(p.step === 'call_booked' && !p.client_id && !p.opted_out ? 'The call with ' + T.nameOf(p) + ' is on ' + L.fmtDay(p.call_date, AC.today()) + ' now.' : T.nameOf(p) + ' is at ' + L.word('step', p.step) + ' now, so there is nothing to answer here.');
      ui.refresh();
      return;
    }
    const talked = (step) => { AC.contacts.log(p, { kind: 'call', step, day: p.call_date < AC.today() ? p.call_date : null }); };   // a call of an earlier day is not "just now"
    const then = { done: () => talked('call_done'), price: () => talked('wants_price'), yes: () => T.move(p, 'won'), moved: () => T.move(p, 'call_booked'), no: () => T.move(p, 'lost') };
    T.pickList({
      title: 'How did the call with ' + T.nameOf(p) + ' go?', busy: 'Opening…', onpick: (v, over) => { over(); then[v](); },
      options: [{ value: 'done', label: 'We talked' }, { value: 'price', label: 'They want a price' }, { value: 'yes', label: 'They said yes', hint: 'Makes the client record' }, { value: 'moved', label: 'It did not happen', hint: 'Pick another day' }, { value: 'no', label: 'They said no', hint: 'Moves to Lost' }]
    });
  }

  /* ---------- the groups, in the order he should act ---------- */

  const day = (v) => L.dayWords(v, AC.today());
  const callLine = (r) => (r.call_date < AC.today() ? h('span', 'late', 'The call was ' + day(r.call_date)) : 'The call is today');
  const went = (r, kind) => act(r, 'went', 'How did it go?', Object.assign({ kind, stays: true, run: (over) => full(r, over, howDidItGo) }, OPENS));
  const noticeLine = (r) => h('span', { class: r.notice_on < AC.today() ? 'late' : null }, 'The notice date ' + (r.notice_on < AC.today() ? 'was ' : 'is ') + R.day(r.notice_on));
  const bounced = (r) => r.bounced && 'Their email bounced.';
  // Outreach writes only at New and Contacted (also while it prepares a message), and not to an address that bounced.
  const likeLine = (r) => h('span', null, 'Looks like your client ', h('a', { class: 'link', href: '#/client/' + r.like.id }, r.like.name), '.', ['new', 'contacted'].includes(r.step) && !r.bounced && ' Outreach can still write to them.');   // what to do about it: on their own page
  const stepOf = (r, kind) => act(r, 'step-of', 'Change step', Object.assign({ kind, stays: true, run: (over) => full(r, over, (p) => { T.pickStep(p); }) }, OPENS));
  // which = 'stop': the second quote a line can have
  const quote = (words, said, r, ctx, which) => T.quote({ words, said, id: (which ? 'td-stop-' : 'td-text-') + r.prospect_id, key: r.prospect_id + (which || ''), ctx, name: T.nameOf(who(r)),
    rest: [...said].length === 1000 && said.endsWith('…') && h('a', { class: 'link', href: '#/' + pathOf(r) }, 'The rest is on their page') });
  const by = (r) => (r.reply_kind ? L.agoWords(r.reply_at) + ', by ' + L.word('kind', r.reply_kind).toLowerCase().replace('instagram', 'Instagram') : day(L.dayOf(r.reply_at)));
  function wrote(words, r, ctx) {
    const insta = L.instagramHref(r.instagram);
    return r.reply_text ? quote(words, r.reply_text, r, ctx) : [words, r.reply_kind === 'instagram' && h('span', null, insta ? ui.outLink(insta, 'Open Instagram') : 'Open Instagram', ' to read it.')];
  }
  // Grok Bot wrote down that they asked us to stop, and left it to him. Their words, unless this line already shows a message of theirs.
  function askedLines(r, ctx) {
    const a = r.stop_asked, words = 'Grok Bot wrote down that they asked us to stop, ' + L.agoWords(a.at) + (a.times > 1 ? ' (asked ' + L.fmtNumber(a.times) + ' times)' : '');
    return a.words ? quote(words + ':', a.words, r, ctx, 'stop') : [words + '.'];
  }
  const replyLines = (r, ctx) => wrote(r.reply_stop ? T.askedStop(r.reply_at, r.status) : 'They replied ' + by(r) + '.', r, ctx).concat(answered(r));
  function answered(r) { return r.grok_answer_at ? 'Grok Bot wrote down an answer ' + L.agoWords(r.grok_answer_at) + '.' : []; }
  const more = (r) => r.reminder.more > 0 && h('span', 'faded', ' and ' + L.fmtNumber(r.reminder.more) + ' more for today');
  const planned = { why: (r) => (!r.reminder ? [] : [h('span', null, r.reminder.note || 'No note', more(r)), r.reminder.opted_out && h('span', 'late', 'They asked us to stop. Do not contact them.'), (r.reminder.overdue || R.whoSet(r.reminder)) && h('span', 'day-when', r.reminder.overdue && h('span', 'late', 'Was due ' + day(r.reminder.due_on)), R.whoSet(r.reminder) && h('span', 'faded', R.whoSet(r.reminder))), bounced(r)]), acts: (r, main) => (r.reminder ? [R.actsOf(r.reminder, { id: 'td', main }), r.notice_on && newDate(r, 'Change notice date'), log(r), call(r)] : [log(r, { kind: main }), newDate(r), remind(r)]), own: true };   // without a reminder: a notice date that has come
  const GROUPS = [
    { key: 'stops', now: true, title: 'They asked us to stop', why: (r, ctx) => (r.why === 'stop_asked' ? askedLines(r, ctx) : r.why === 'taken_back' ? ['The phone number, website or name on the client record you took back is on the stop list. Outreach does not know that and can still write until you press Stop for good.']: ['They wrote from their own address. Outreach can still write to the business until you press Stop for good.']).concat(r.stop_asked && r.why !== 'stop_asked' ? askedLines(r, ctx) : [], r.reply_at ? wrote('They also wrote ' + by(r) + '.', r, ctx).concat(answered(r)) : []),
      acts: (r, main) => [act(r, 'stop', 'Stop for good', { kind: main, opens: true, stays: true, run: () => { T.stop(person(r)); } }), r.stop_asked && act(r, 'no-stop', 'Not a stop', { busyLabel: 'Saving…', stays: true, run: () => R.notAStop({ id: r.stop_asked.id, prospect_id: r.prospect_id, client_id: null, name: r.name }) })] },
    { key: 'replies', now: true, title: 'Waiting for your answer',
      why: replyLines,
      acts: (r, main) => [[mail(r, main), act(r, 'answer', 'Log my answer', Object.assign({ kind: mail(r, main) ? 'quiet' : main, run: (over) => full(r, over, (rec) => { AC.contacts.log(rec, { kind: r.reply_kind || 'email' }); }) }, OPENS))],
        act(r, 'dealt', 'Dealt with', { busyLabel: 'Saving…', run: () => T.dealtWith(person(r), true) }), call(r)] },
    { key: 'calls', now: true, title: 'Calls', why: (r) => [callLine(r)], acts: (r, main) => [went(r, main), call(r)] },
    Object.assign({ key: 'overdue', now: true, title: 'Late' }, planned),
    Object.assign({ key: 'due_today', now: true, title: 'Planned for today' }, planned),
    { key: 'onboarding', title: 'Onboarding',
      why: (r) => { const w = AC.steps.waited(r); return [r.next_step ? 'Next: ' + r.next_step.label : 'Every step is settled, but they still stand at ' + L.word('client_status', r.status) + '.', h('span', { class: w.late ? 'late' : 'faded' }, (r.status === 'live' ? 'They are live. ' : '') + w.text)]; },
      acts: (r, main) => [!r.next_step ? act(r, 'status', 'Change status', Object.assign({ kind: main, run: (over) => full(r, over, (c) => { C.pickStatus(c); }) }, OPENS)) : act(r, 'step', r.next_step.owner_only ? 'Approve go-live' : 'Mark done', { kind: main, busyLabel: 'Saving…', run: () => AC.steps.tick(who(r), { key: r.next_step.key, label: r.next_step.label, state: 'open' }) }), log(r), remind(r), r.notice_on && newDate(r)] },
    { key: 'dates_soon', title: 'Notice dates', why: (r) => [noticeLine(r)],
      acts: (r, main) => [log(r, { kind: main }), newDate(r), remind(r)] },
    { key: 'check', title: 'Worth a look', why: (r) => [r.like ? likeLine(r) : 'They said yes, but there is no client record yet.'],
      acts: (r, main) => [r.like ? stepOf(r, main) : act(r, 'make', 'Make a client', Object.assign({ kind: main, run: (over) => T.move(person(r), 'won', over) }, OPENS)), remind(r)] },
    { key: 'no_next_step', folds: true, title: 'No next step', why: (r) => [r.last_contact_at ? 'Last contact ' + L.agoWords(r.last_contact_at) : 'Added ' + L.agoWords(r.created_at) + ', not contacted yet', bounced(r)],
      acts: (r, main) => [remind(r, { kind: main }), log(r)] }
  ];

  // The step or the status, where it says more than the heading does: a reply of somebody who is a client, or who has the proposal; not "Replied" under Waiting for your answer. "New" or "Contacted" there says that outreach does not know they answered.
  const SAID = { stops: () => true, replies: (r) => r.step === 'replied' || !!r.call_date, calls: () => true, check: (r) => !r.like };
  const tagOf = (g, r) => (r.client_id ? g.key !== 'stops' && C.statusTag(r.status) : !(SAID[g.key] && SAID[g.key](r)) && T.stepTag(r.step));
  // What must not be missed stands in every group: a call of today or earlier with its own question, a notice date, a look-alike of a client, and the reminder that is due.
  function row(g, r, first, ctx) {
    const kind = first ? 'primary' : 'plain', callToo = g.key !== 'calls' && r.call_date, words = g.why(r, ctx).concat(callToo && callLine(r), g.key !== 'dates_soon' && r.notice_on && noticeLine(r)).filter(Boolean), acts = g.acts(r, kind);
    if (callToo) acts.splice(1, 0, went(r, 'quiet'));
    const also = (words2, buttons, long) => h('div', { class: 'day-also' + (long ? ' is-long' : '') }, h('p', null, words2), h('div', 'day-acts', buttons)), due = !g.own && r.reminder;
    return h('li', { class: 'day-row', 'data-row': r.prospect_id },
      h('div', 'day-main', h('div', 'day-who', h('a', { class: 'day-name', id: 'td-name-' + r.prospect_id, href: '#/' + pathOf(r) }, r.name), tagOf(g, r)), words.map((w) => h('p', null, w))),
      h('div', 'day-acts', T.onLine(acts.flat(), { id: 'td-more-' + r.prospect_id, name: T.nameOf(who(r)) })),
      g.key !== 'check' && r.like && also(likeLine(r), T.draw(stepOf(r, 'quiet'))),
      due && also([h('span', { class: due.overdue ? 'late' : 'faded' }, due.overdue ? 'Late: ' : 'For today: '), due.note || 'No note', more(r), R.whoSet(due) && h('span', 'faded', ' ' + R.whoSet(due))], R.acts(due, { id: 'td', main: 'quiet' }), (due.note || '').length > 60));
  }
  // Where the ones that do not fit here can be seen all together.
  const ALL = { calls: ['prospects?step=call_booked', 'Prospects'], overdue: ['reminders', 'Reminders'], due_today: ['reminders', 'Reminders'], onboarding: ['onboarding', 'Onboarding'], dates_soon: ['clients', 'Clients'], no_next_step: ['prospects?next=none', 'Prospects'] };
  const MANY = 20;   // so many stops from Grok Bot at once are not a normal day
  // Long ones fold; the rest is one press away, and more than the database gives at once comes up as he works through them.
  // The long one at the end, No next step, starts folded with its number. Opened, it stays open while he works.
  const kept = {}, unfolded = () => kept;   // as he left it, for as long as the page is open
  function foldHead(g, total, ctx) {
    const open = !!unfolded()[g.key];
    return h('h3', { class: 'group-h day-fold', id: 'th-' + g.key }, h('button', { type: 'button', id: 'td-fold-' + g.key, 'aria-expanded': String(open), onclick: () => { if (!ui.settled()) return; unfolded()[g.key] = !open; ctx.redraw(); } }, h('span', null, g.title, number(total))));
  }
  const number = (n) => [' ', h('span', 'count', L.fmtNumber(n))];
  // A client stands here once: one with steps left who also waits for an answer, or whose reminder is due, stands higher up. So this group says that it is not all of them.
  function othersInOnboarding(d, linked) {
    const all = d.steps_left, up = GROUPS.filter((g) => g.now).map((g) => d[g.key]);
    if (!all || all.length <= d.onboarding.total) return null;
    const n = up.some((x) => x.total > x.rows.length) ? 0 : all.filter((id) => up.some((x) => x.rows.some((r) => r.client_id === id))).length;   // not all of a group came along: then no number
    return (n > 0 || linked) && h('p', 'hint day-more', n > 0 && L.fmtNumber(n) + (n === 1 ? ' more stands' : ' more stand') + ' higher up. ', linked && h('a', { class: 'link', id: 'td-all-onboarding', href: '#/onboarding' }, 'All in Onboarding'));
  }
  function group(d, g, ctx, first) {
    const all = d[g.key].rows, total = d[g.key].total, fold = g.now ? 5 : 3, open = ctx.state.open || (ctx.state.open = {}), few = !open[g.key] && all.length > fold + 1;
    const shown = few ? all.slice(0, fold) : all, rest = total - all.length;
    if (g.folds && !unfolded()[g.key]) return h('section', { class: 'day-group is-folded', id: 'tg-' + g.key }, foldHead(g, total, ctx));
    return h('section', { class: 'day-group', id: 'tg-' + g.key }, g.folds ? foldHead(g, total, ctx) : h(g.now ? 'h2' : 'h3', { class: 'group-h', id: 'th-' + g.key, tabindex: '-1' }, g.title, number(total)),
      h('ul', 'rows', shown.map((r, i) => row(g, r, first && !i, ctx))),
      g.key === 'calls' && d.calls_due > total && h('p', 'hint day-more', L.fmtNumber(d.calls_due - total) + (d.calls_due - total === 1 ? ' more call is' : ' more calls are') + ' above, under Waiting for your answer.'),
      g.key === 'stops' && all.filter((r) => r.why === 'stop_asked').length >= MANY && h('p', 'hint day-more', 'Grok Bot wrote down many of these. More than 100 in a day are not written down; a reminder tells you to look.'),
      few && h('div', 'day-more', button({ id: 'td-more-' + g.key, label: 'Show ' + (all.length - fold) + ' more', kind: 'quiet', small: true, onclick: () => { open[g.key] = true; ctx.redraw(); document.getElementById('td-name-' + all[fold].prospect_id).focus(); } })),
      g.key === 'onboarding' && othersInOnboarding(d, rest <= 0),
      rest > 0 && h('p', 'hint day-more', L.fmtNumber(rest) + (rest === 1 ? ' more is' : ' more are') + ' not shown here. They come up as you work through these', ALL[g.key] && [', or see them all in ', h('a', { class: 'link', href: '#/' + ALL[g.key][0] }, ALL[g.key][1])], '.'));
  }

  // The size of the day in one line, in the short form of the headings; each part goes to its group. Everything below the line is one part.
  const SIZE = {
    stops: (n) => L.plural(n, 'stop'), replies: (n) => L.fmtNumber(n) + ' waiting', calls: (n) => L.plural(n, 'call'), overdue: (n) => L.fmtNumber(n) + ' late', due_today: (n) => L.fmtNumber(n) + ' planned'
  };
  const callUp = (d) => GROUPS.flatMap((g) => d[g.key].rows).find((r) => r.call_date);
  // More wait for an answer than the list holds, and the call is one of those that are not here: only their group can be shown.
  const unseen = (d, key) => key === 'calls' && !callUp(d);
  function goTo(d, key, ctx) {
    if (unseen(d, key)) { const up = 'replies', top = document.getElementById('th-' + up); top.focus({ preventScroll: true }); top.closest('.day-group').scrollIntoView(); return; }
    const one = d[key].rows[0] || callUp(d), home = GROUPS.find((g) => d[g.key].rows.includes(one)), in_ = d[home.key].rows;   // no call under Calls: the first one that stands higher up
    if (home.folds && !unfolded()[home.key]) { unfolded()[home.key] = true; ctx.redraw(); }
    const to = document.getElementById('td-name-' + one.prospect_id) || document.getElementById('td-name-' + in_[0].prospect_id);
    to.focus({ preventScroll: true });
    (to.closest('.day-later') || to.closest('.day-group')).scrollIntoView();   // the first one below the line: with the heading over it
  }
  const belowLine = (d, later) => later.reduce((sum, g) => sum + d[g.key].total, 0);
  function size(d, now, later, ctx) {
    const part = (g, text) => { const b = button({ id: 'td-go-' + g.key, label: text, kind: 'jump', onclick: () => { goTo(d, g.key, ctx); } }); if (unseen(d, g.key)) b.setAttribute('aria-label', text + ', under Waiting for your answer'); return b; }, n = belowLine(d, later);
    const parts = GROUPS.filter((g) => now.includes(g) || (g.key === 'calls' && d.calls_due > 0)).map((g) => part(g, SIZE[g.key](g.key === 'calls' ? d.calls_due : d[g.key].total))).concat(n ? part(later[0], L.fmtNumber(n) + ' later') : []);
    return parts.length > 1 && h('p', { class: 'day-size', id: 'td-size', 'data-keep-scroll': true }, parts.flatMap((b, i) => (i ? [h('span', null, ','), ' ', b] : [b])));
  }

  /* ---------- a day with nothing in it ---------- */

  // The next thing he planned himself: a reminder or a call, whichever comes first. null = nothing; undefined = it could not be looked up, so nothing is said about it.
  async function ahead(today) {
    try {
      const [m, p] = await Promise.all([AC.call('ac_reminders', { p: { when: 'all_open' } }), AC.call('ac_prospects', { p: { steps: ['call_booked'], limit: 100 } })]);
      const calls = p.rows.filter((r) => r.call_date && !r.opted_out).map((r) => ({ on: r.call_date, name: r.business, prospect_id: r.id, client_id: r.client_id }));
      return calls.concat(m.rows.map((r) => ({ on: r.due_on, name: r.name, note: r.note || '', prospect_id: r.prospect_id, client_id: r.client_id }))).filter((x) => x.on > today).sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))[0] || null;
    } catch (e) { return undefined; }
  }
  function calm(d) {
    const n = d.ahead, link = n && h('a', { class: 'link', href: '#/' + pathOf(n) }, n.name);
    return h('section', 'day-calm', h('h2', 'empty-h', 'Nobody needs you right now'),
      n && h('p', null, 'Next is ' + R.day(n.on) + ': ', n.note === undefined ? 'the call with ' : n.note ? R.quoted(n.note) + ' for ' : 'your reminder about ', link, '.'),
      n === null && h('p', null, 'Nothing is planned for the days after today either. Replies, calls and reminders show here on their day.'),
      n === null && h('a', { class: 'btn plain', href: '#/prospects' }, 'Go to Prospects'));
  }

  const some = (d, now) => GROUPS.filter((g) => !!g.now === now && d[g.key].total > 0);
  async function load() {
    // steps_left = the clients on the screen Onboarding, for one small line. The day never waits for it longer than half a second; when it is not there by then, or not at all, nothing is said about it.
    const first = AC.call('ac_today', {}), list = AC.aside('ac_onboarding', {}).then((a) => a.clients.map((c) => c.id)).catch(() => null), today = await first;
    const d = Object.assign({}, today, { steps_left: today.onboarding.total ? await Promise.race([list, new Promise((ok) => setTimeout(() => ok(null), 500))]) : null });
    return some(d, true).length ? d : Object.assign(d, { ahead: await ahead(d.today) });
  }
  function render(d, ctx) {
    const now = some(d, true), later = some(d, false);
    const mine = now.some((g) => g.key === 'overdue' || g.key === 'due_today');   // the days he picked himself: all of them, also those of next week, stand in Reminders
    return h('div', 'day', now.length > 0 && size(d, now, later, ctx), now.length ? now.map((g, i) => group(d, g, ctx, !i)) : calm(d),
      mine && h('p', 'day-all', h('a', { class: 'link', id: 'td-all-reminders', href: '#/reminders' }, 'All reminders')),
      later.length > 0 && h('section', 'day-later', h('h2', 'day-h', 'When you have time', number(belowLine(d, later))), later.map((g) => group(d, g, ctx, false))));
  }
  // Keys l and r: the line that has the focus.
  function about(d, ctx, el) {
    const li = el && el.closest('[data-row]'), id = li && li.getAttribute('data-row'), r = id && GROUPS.flatMap((g) => d[g.key].rows).find((x) => x.prospect_id === id);
    return r ? { load: () => T.recordOf(r) } : null;
  }

  AC.screen({ name: 'today', path: 'today', nav: 'today', title: (d) => { const t = d ? d.today : L.todayYmd(); return 'Today, ' + L.fmtDay(t, t); }, skeleton: 'list', load, render, about });
})(window.AC);
