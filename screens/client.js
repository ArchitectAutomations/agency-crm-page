/* One client: who they are, where things stand, money, dates, notes, and everything that happened since the first message. */
(function (AC) {
  'use strict';
  const L = AC.lib, T = AC.tools, C = AC.clients, { fact, facts, card, day, dated } = T, { h, icon, button, outLink } = AC.ui;

  const mail = (e) => (L.mailHref(e) ? h('a', { class: 'link', href: L.mailHref(e) }, T.mailWords(e)) : h('span', null, T.mailWords(e)));

  // The same row as on a prospect: write down a contact, set a reminder, reach them; the rest behind More. Log a contact is the filled button, unless a status to change to stands below it.
  function quickRow(c, strong) {
    const ways = [
      L.telHref(c.phone) && { label: 'Call', tel: c.phone, draw: () => h('a', { class: 'btn plain', href: L.telHref(c.phone), 'aria-label': 'Call ' + L.fmtPhone(c.phone) }, icon('phone', 20), 'Call') },
      L.mailHref(c.email) && { label: 'Email', mail: c.email, hint: c.email, draw: () => h('a', { class: 'btn plain', href: L.mailHref(c.email), 'aria-label': 'Email ' + c.email }, 'Email') },
      L.safeUrl(c.website) && { label: 'Website', out: c.website, draw: () => outLink(c.website, 'Website', 'btn plain') }
    ].filter(Boolean);
    return h('div', 'quick-row', button({ id: 'log', label: 'Log a contact', icon: 'note', kind: strong ? 'primary' : 'plain', opens: true, onclick: () => { AC.contacts.log(c); } }),
      AC.reminders.remindButton(c), ways.length > 0 && T.draw(ways[0], true),
      T.more({ id: 'rec-more', name: T.nameOf(c), big: true, always: true, options: ways.slice(1).concat({ id: 'take-back', label: 'Take back: not a client after all', opens: true, run: () => { C.takeBack(c); } }) }));
  }
  // Why that status comes next: { status: [the step behind it, when it is done, when it is not needed] }
  const WHY = { setup_paid: ['payment', 'The payment is in.', 'No payment is needed.'], building: ['brief', 'The build brief is written.', 'No build brief is needed.'], live: ['go_live_ok', 'Go-live is approved.'] };
  function why(status, steps) { const [key, done, not] = WHY[status], s = steps.find((x) => x.key === key); return s && s.state === 'not_needed' ? not : done; }
  // A fact stands once: a reminder in its own card, a reply that waits in the box. When both say it, the box or the card does.
  function howItStands(d, can, ctx) {
    const c = d.client, steps = d.steps, next = !d.reminders.some((r) => r.state === 'open') && c.next, notice = C.noticeWords(c);
    const wrote = can && d.prospect && d.prospect.reply_waiting && Object.assign({}, d.prospect, { client_id: c.id, business: c.business }), reply = wrote && T.replyOf(wrote, d);
    return card('Where they stand', null,
      h('div', 'stand', C.statusTag(c.status), C.marks(c), can && button({ id: 'change-status', label: 'Change status', opens: true, onclick: () => { C.pickStatus(c); } })),
      wrote && T.waitingBox(wrote, d, ctx),
      can && c.suggest_status && h('div', 'waiting', h('p', null, why(c.suggest_status, steps)), button({ id: 'next-status', label: 'Change to ' + L.word('client_status', c.suggest_status), kind: 'primary', busyLabel: 'Saving…', onclick: () => C.setStatus(c, c.suggest_status) })),
      facts([
        fact('Next reminder', next && h('span', null, h('span', { class: next.overdue ? 'late' : null }, L.upperFirst(T.lone(L.dayWords(next.due_on, AC.today())))), next.note && h('span', 'row-sub', next.note))),
        fact('Notice date', notice && h('span', { class: notice.late ? 'late' : null }, dated(c.notice_on))),
        !(reply && reply.at === c.last_contact_at) && fact('Last contact', T.lastWords(c))
      ]));
  }
  // What does not add up, and one button to put it right.
  function toFix(c, steps) {
    const list = C.gaps(c, steps);
    return list.length > 0 && card('This does not add up', null, h('ul', 'fix-list', list.map((g) => h('li', g.alarm ? 'is-alarm' : null, h('p', null, g.text),
      g.act && button({ id: 'fix-' + g.key, label: g.act.label, small: true, opens: true, onclick: () => { C.edit(c, g.act.part, g.act.first, g.act.fill); } })))));
  }

  function render(d, ctx) {
    const c = d.client, can = !c.removed, place = [c.vertical && L.upperFirst(c.vertical), [c.city, c.province].filter(Boolean).join(', ')].filter(Boolean).join(' in ');
    const edit = (part, label, first, about) => { if (!can) return null; const b = button({ id: 'edit-' + part, label, small: true, kind: 'quiet', opens: true, onclick: () => { C.edit(c, part, first); } }); if (about) b.setAttribute('aria-label', label + ': ' + about); return b; };
    // Where a card stands when there is one column: what has happened comes before the notes and the rest (styles.css).
    const at = (place, node) => { if (node) node.classList.add('at-' + place); return node; };
    const line = (words, action) => h('div', 'rec-line', h('p', 'hint', words), action);   // nothing in it yet: one line, not a card
    const ways = facts([
      fact('Phone', c.phone && (L.telHref(c.phone) ? h('a', { class: 'link', href: L.telHref(c.phone) }, L.fmtPhone(c.phone)) : L.fmtPhone(c.phone))),
      fact('Email', c.email && mail(c.email)), fact('Billing email', c.billing_email && mail(c.billing_email)), fact('Website', c.website && outLink(c.website))
    ]);
    const money = facts([
      fact('Package', c.package && L.word('package', c.package)), fact('Monthly fee', c.monthly_fee !== null && h('span', null, T.monthly(c.monthly_fee), c.fee_note && h('span', 'row-sub', c.fee_note))),
      c.monthly_fee === null && fact('Note about the fee', c.fee_note), fact('Setup fee', c.setup_fee !== null && L.fmtMoney(c.setup_fee)),
      fact('Setup paid', (c.setup_paid_on || c.setup_paid_how) && h('span', null, day(c.setup_paid_on) || 'Day not entered', c.setup_paid_how && h('span', 'row-sub', L.word('setup_paid_how', c.setup_paid_how)))),
      fact('Billing day', c.billing_day && 'Day ' + c.billing_day + ' of the month')
    ]);
    const history = d.prospect && h('a', { class: 'link tap', href: '#/prospect/' + d.prospect.id }, 'Open their prospect page');
    return h('div', 'record by-need of-client',
      h('div', 'rec-top',
        !can && h('div', 'notice finish', h('p', null, 'You took this client back, so they are not in your client lists.' + (d.prospect ? ' In your prospects they stand at ' + L.word('step', d.prospect.step) + (d.prospect.step === 'won' && !d.prospect.opted_out ? ' until you pick a step.' : '.') : '')),
          button({ id: 'put-back', label: 'Put back', kind: 'primary', busyLabel: 'Putting back…', onclick: () => C.putBack(c) })),
        c.business.length > 50 && h('p', 'rec-full', c.business),
        h('p', 'rec-who', c.contact_name || 'No contact person yet'), place && h('p', 'rec-place', place),
        can && quickRow(c, !c.suggest_status)),
      h('div', 'rec-main',
        at('fix', can && toFix(c, d.steps)),
        at('stand', howItStands(d, can, ctx)),
        at('reminders', AC.reminders.card(d.reminders, can)),
        at('steps', AC.steps.card(c, d.steps, ctx, h('a', { class: 'link tap', id: 'open-brief', href: '#/client/' + c.id + '/brief' }, 'Open the build brief'))),
        at('history', card('What has happened', null, AC.contacts.timeline(c.id, d.timeline, ctx))),
        at('notes', c.notes ? card('Notes', edit('notes', 'Change', undefined, 'notes'), h('p', 'said', c.notes)) : line('No notes yet', edit('notes', 'Write a note')))),
      h('div', 'rec-side',
        at('contact', ways ? card('Contact', edit('contact', 'Change', undefined, 'their details'), ways, history) : h('div', null, line('No phone, email or website yet', edit('contact', 'Add details')), history)),
        at('money', money ? card('Package and money', edit('money', 'Change', 'package', 'package and money'), money) : line('No package or fee yet', edit('money', 'Add a package', 'package'))),
        at('dates', card('Dates', edit('dates', 'Change', 'start_on', 'dates'), facts([fact('Agreement signed', dated(c.start_on)), fact('Go-live', dated(c.go_live_on)), !C.noticeWords(c) && fact('Notice date', dated(c.notice_on)),   // near or gone it stands on top, once
          fact('Added', dated(L.dayOf(c.created_at)) + (c.who_added === 'kevin' ? '' : ', by ' + L.word('who', c.who_added)))]))),
        h('details', { class: 'card rec-card at-other', id: 'other', open: !!ctx.state.other, ontoggle: (ev) => { ctx.state.other = ev.currentTarget.open; } }, h('summary', null, 'Other details'),
          facts([
            fact('Legal name', c.legal_name), fact('Schedule B', c.schedule_b && L.word('schedule_b', c.schedule_b)), fact('Case study allowed', L.word('case_study', c.case_study)), fact('Folder name', c.folder), fact('Build brief saved in', c.brief_path),
            fact('Stripe customer ID', c.stripe_customer_id), fact('Stripe setup invoice ID', c.stripe_setup_invoice_id), fact('Stripe subscription ID', c.stripe_subscription_id)
          ]), edit('other', 'Change', undefined, 'other details'))));
  }

  AC.screen({
    name: 'client', path: 'client/:id', nav: 'clients', up: 'clients', skeleton: 'record',
    title: (d) => (d ? d.client.business : 'Client'),
    about: (d) => (d.client.removed ? null : d.client),
    load: (ctx) => AC.call('ac_client', { p_id: ctx.params.id }),
    render
  });
})(window.AC);
