/* One prospect: who they are, where they stand, everything that happened. */
(function (AC) {
  'use strict';
  const L = AC.lib, T = AC.tools, { fact, facts, card, day, dated } = T, { h, icon, button, outLink } = AC.ui;

  // Someone who asked us to stop, or is a client by now (their number is kept on the client page): there to read, not to press.
  function reach(p) {
    const quiet = p.opted_out || p.client_id;
    const mail = (e) => (L.mailHref(e) && !quiet ? h('a', { class: 'link', href: L.mailHref(e) }, T.mailWords(e)) : h('span', null, T.mailWords(e)));
    const insta = L.instagramHref(p.instagram);
    return facts([
      fact('Phone', p.phone && (L.telHref(p.phone) && !quiet ? h('a', { class: 'link', href: L.telHref(p.phone) }, L.fmtPhone(p.phone)) : h('span', null, L.fmtPhone(p.phone)))),
      fact('Email they gave you', p.direct_email && mail(p.direct_email)),
      fact('Email on their website', p.outreach_email && mail(p.outreach_email)),
      fact('Website', p.website && outLink(p.website)),
      fact('Instagram', p.instagram && (insta ? outLink(insta, '@' + L.parseInstagram(p.instagram)) : p.instagram)),
      fact('Map', p.maps_url && outLink(p.maps_url, 'Open the map'))
    ]);
  }
  const YES_NEAR = ['call_done', 'wants_price', 'proposal_sent'];   // from here on "Did they say yes?" stands in sight; before that it is in More, and always in Change step
  const makeAct = (p, old) => ({ id: 'make-client', label: 'Make a client', hint: 'When they say yes', opens: true, run: () => { AC.clients.make(p, null, old); } });
  // What he does most, first thing on the screen: write down a contact, set a reminder, or reach them; the rest behind More. Someone who asked to stop is not reached, but may still call him.
  // o = { quiet: asked to stop or a client by now, strong: Log a contact is the filled button, asked: a stop to decide stands above, old: the client record that was taken back }
  function quickRow(p, o) {
    const log = button({ id: 'log', label: 'Log a contact', icon: 'note', kind: o.strong ? 'primary' : 'plain', opens: true, onclick: () => { AC.contacts.log(p); } });
    const remind = AC.reminders.remindButton(p);
    if (o.quiet) return h('div', 'quick-row', log, p.client_id && remind);   // of a client both go to the client
    const e = p.direct_email || p.outreach_email, insta = L.instagramHref(p.instagram);
    const out = (label, url) => L.safeUrl(url) && { label, out: url, draw: () => outLink(url, label, 'btn plain') };
    const ways = [
      L.telHref(p.phone) && { label: 'Call', tel: p.phone, draw: () => h('a', { class: 'btn plain', href: L.telHref(p.phone), 'aria-label': 'Call ' + L.fmtPhone(p.phone) }, icon('phone', 20), 'Call') },
      L.mailHref(e) && { label: 'Email', mail: e, hint: e, draw: () => h('a', { class: 'btn plain', href: L.mailHref(e), 'aria-label': 'Email ' + e }, 'Email') },
      out('Website', p.website), out('Instagram', insta), out('Map', p.maps_url)
    ].filter(Boolean);
    return h('div', 'quick-row', log, remind, ways.length > 0 && T.draw(ways[0], true), T.more({
      id: 'rec-more', name: T.nameOf(p), big: true, always: true, options: ways.slice(1).concat(
        !o.asked && T.OPEN.includes(p.step) && !YES_NEAR.includes(p.step) && makeAct(p, o.old),
        !o.asked && { id: 'stop', label: 'They asked us to stop', danger: true, opens: true, run: () => { T.stop(p); } })
    }));
  }
  const makeButton = (p, kind, old) => button({ id: 'make-client', label: 'Make a client', kind, opens: true, onclick: () => { AC.clients.make(p, null, old); } });

  /* ---------- a stop that Grok Bot wrote down and left to him ---------- */

  const SAID_STOP = 'They asked us to stop: ';   // how it writes their words into the history (sql/019, grok_log_stop)
  // The reminder it came with; not of somebody who is stopped already, nor of a client. More than one: the one that is due first, the others stay under Reminders.
  const stopToDecide = (d) => (d.prospect.client_id || d.prospect.opted_out || d.prospect.locked_why === 'asked_to_stop' ? null : d.reminders.find((r) => r.kind === 'stop_asked' && r.state === 'open') || null);
  // Their words as they stand in the history. Not those of an earlier time that he has decided already.
  function askedNotice(r, d, ctx) {
    const decided = d.reminders.filter((x) => x.kind === 'stop_asked' && x.state === 'done').map((x) => x.done_at).sort().pop() || '';
    const i = d.timeline.find((x) => x.type === 'contact' && x.who === 'grok_bot' && !x.removed && String(x.body || '').startsWith(SAID_STOP) && x.at > decided), times = /\(asked (\d+) times\)/.exec(r.note || '');
    const words = 'Grok Bot wrote down that they asked us to stop' + (i ? ', ' + L.agoWords(i.at) : '') + (times ? ' (asked ' + times[1] + ' times)' : '');
    return h('div', { class: 'notice finish', id: 'stop-asked', 'data-row': r.id },
      (i ? T.quote({ words: words + ':', said: i.body.slice(SAID_STOP.length), id: 'asked-text', key: 'asked', ctx, name: T.nameOf(d.prospect) }) : [words + '.']).filter(Boolean).map((w) => h('p', null, w)),
      h('div', 'form-actions', AC.reminders.acts(r, { main: 'primary' })));
  }

  /* ---------- where they stand ---------- */

  // They wait for an answer: what they wrote, and the button that ends the waiting.
  const replyOf = (p, d) => d.timeline.find((i) => i.type === 'reply' || (p.client_id && i.type === 'stop'));
  function waitingBox(p, d, ctx) {
    const r = replyOf(p, d), insta = L.instagramHref(p.instagram);
    const words = !r ? 'They replied and are waiting for an answer.' : r.type === 'stop' ? T.askedStop(r.at, d.client && d.client.status) : 'They are waiting for an answer. ' + (r.kind ? L.word('kind', r.kind) + ', ' : 'They wrote ') + L.agoWords(r.at) + (r.body ? ':' : '.');
    const lines = r && r.body ? T.quote({ words, said: r.body, id: 'reply-text', key: 'reply', ctx, name: T.nameOf(p) }) : [words, r && r.kind === 'instagram' && h('span', null, insta ? outLink(insta, 'Open Instagram') : 'Open Instagram', ' to read it.')];
    return h('div', 'waiting rec-reply', h('div', 'reply-said', lines.filter(Boolean).map((w) => h('p', null, w))), button({ id: 'dealt', label: 'Dealt with', busyLabel: 'Saving…', onclick: () => T.dealtWith(p, true) }));
  }
  // A fact stands once: a reminder in its own card, a reply that waits in the box, a call that is still to come under The call is. Only what none of those says is left for Next step.
  function nextHere(p, asked) {
    const n = T.nextWords(Object.assign({}, p, { next: null, reply_waiting: false }));
    if (!n || (n.call && !n.late) || (n.none && (p.next || p.reply_waiting)) || (asked && n.none)) return null;
    return n;
  }
  function whereTheyStand(p, d, ctx, asked) {
    const old = d.removed_client, next = nextHere(p, asked), stuck = p.client_id || p.locked_why === 'asked_to_stop', today = AC.today();
    const why = p.step === 'lost' ? [L.word('lost_reason', p.outcome_reason), p.lost_note].filter(Boolean) : [];
    const reply = p.reply_waiting && replyOf(p, d), told = !!reply && reply.at === p.last_contact_at;   // the box says when and how already
    const call = ['call_booked', 'call_done'].includes(p.step) && p.call_date;
    return card('Where they stand', null,
      h('div', 'stand', T.stepTag(p.step), T.marks(Object.assign({}, p, { reply_waiting: false })), !stuck && button({ id: 'change-step', label: 'Change step', opens: true, onclick: () => { T.pickStep(p); } })),
      p.reply_waiting && waitingBox(p, d, ctx),
      !stuck && p.step === 'won' && h('div', 'waiting', h('p', null, old ? 'They stay at Client until you pick a step, or put their client record back.' : 'They said yes, but there is no client record yet.'), makeButton(p, old || asked ? 'plain' : 'primary', old)),
      !stuck && !asked && YES_NEAR.includes(p.step) && h('div', 'said-yes', h('p', 'hint', 'Did they say yes?'), makeButton(p, null, old)),
      why.length > 0 && h('p', 'said', 'Reason: ' + why.join('. ')),
      facts([
        fact('Next step', next && h('span', null, h('span', { class: next.late ? 'late' : null }, next.text), next.note && h('span', 'row-sub', next.note))),
        fact(p.step === 'call_done' || call < today ? 'The call was' : 'The call is', call && dated(call)),
        !p.client_id && !told && fact('Last contact', h('span', null, T.lastWords(p), p.last_contact_kind && h('span', 'row-sub', L.word('kind', p.last_contact_kind))))   // of a client it stands on the client page, with the contact itself
      ]));
  }
  const machine = (p) => facts([
    fact('In its list', L.word('outreach_status', p.status)), fact('Closed because', p.step !== 'lost' && p.outcome_reason && L.word('closed_reason', p.outcome_reason)), fact('Writes to them by', p.channel && L.word('channel', p.channel)), fact('First contact', day(p.first_contact_at)), fact('Replied', day(p.reply_date)),
    fact('Writes again', day(p.outreach_next_on)), fact('Email found on', p.outreach_email_page && outLink(p.outreach_email_page)), fact('Score', p.score === null ? null : L.fmtNumber(p.score)),
    fact('Google rating', p.rating === null ? null : p.rating + (p.review_count === null ? '' : ' from ' + L.plural(p.review_count, 'review'))), fact('Notes', p.outreach_notes && h('span', 'said', p.outreach_notes)), fact('Short code', p.short_id)
  ]);

  function render(d, ctx) {
    const p = d.prospect;
    const place = [p.category && L.upperFirst(p.category), [p.city, p.province].filter(Boolean).join(', ')].filter(Boolean).join(' in ');
    const edit = (id, label, first, about) => { const b = button({ id, label, small: true, kind: 'quiet', opens: true, onclick: () => { T.edit(p, first); } }); if (about) b.setAttribute('aria-label', label + ': ' + about); return b; };
    // His notes come before a long history at every width: he reads them before he calls. In one column how to reach them comes before both (styles.css).
    const at = (place, node) => { if (node) node.classList.add('at-' + place); return node; };
    const line = (words, action) => h('div', 'rec-line', h('p', 'hint', words), action);   // nothing in it yet: one line, not a card
    const stopped = p.locked_why === 'asked_to_stop' || p.opted_out, unfinished = p.stop_unfinished;
    const past = !!p.client_id;   // this record is what they were: nothing on it can be changed, and no old number or price stands in for the client's
    const asked = stopToDecide(d), money = facts([fact('Monthly value', T.monthly(p.monthly_value)), fact('Setup value', p.setup_value !== null && L.fmtMoney(p.setup_value))]);
    return h('div', 'record by-need',
      h('div', 'rec-top',
        asked && askedNotice(asked, d, ctx),
        past && h('p', 'waiting rec-client', 'Now a client. Their details are kept on the client page. ', h('a', { class: 'link tap', href: '#/client/' + p.client_id }, 'Open the client page')),
        unfinished && h('div', 'notice finish', h('p', null, 'They asked us to stop, from an address outreach does not know as theirs. It can still write to the business until you press Stop for good.'),
          button({ id: 'stop', label: 'Stop for good', kind: 'primary', opens: true, onclick: () => { T.stop(p); } })),
        p.business.length > 50 && h('p', 'rec-full', p.business),
        h('p', 'rec-who', [p.contact_name, p.role].filter(Boolean).join(', ') || 'No contact person yet'), place && h('p', 'rec-place', place),
        stopped && !unfinished && h('p', 'notice', past ? 'Outreach has them down as asked to stop, but they are your client. The client page says what to do.' : 'They asked us to stop. Do not contact them.'),
        T.withOutreach(p) && !stopped && h('p', 'waiting', 'Outreach is preparing a message to them.'),
        d.like && h('p', { class: 'waiting', id: 'like' }, h('span', null, 'This looks like your client ', h('a', { class: 'link', href: '#/client/' + d.like.id }, d.like.name), '. ', ['new', 'contacted'].includes(p.step) && !p.bounced && 'Outreach can still write to them. ', 'The same business? Change the step to Not interested. Another one? Correct the phone, email, website or name they share.')),
        d.removed_client && !p.client_id && h('div', 'waiting', h('p', null, 'You took their client record back ' + L.dayWords(L.dayOf(d.removed_client.at), AC.today()) + '.'),
          button({ id: 'put-back', label: 'Put back', busyLabel: 'Putting back…', onclick: () => AC.clients.putBack({ id: d.removed_client.id, business: p.business, prospect_id: p.id }) })),
        quickRow(p, { quiet: stopped || past, strong: !stopped && !past && !asked && !(p.step === 'won' && !d.removed_client), asked, old: d.removed_client })),
      h('div', 'rec-main',
        at('stand', whereTheyStand(p, d, ctx, asked)),
        at('reminders', AC.reminders.card(d.reminders.filter((r) => r !== asked), true)),
        at('notes', past ? p.notes && card('Notes from before', null, h('p', 'said', p.notes)) : p.notes ? card('Notes', edit('edit-notes', 'Change', 'notes', 'notes'), h('p', 'said', p.notes)) : line('No notes yet', edit('edit-notes', 'Write a note', 'notes'))),
        at('history', card('What has happened', null, AC.contacts.timeline(p.id, d.timeline, ctx)))),
      h('div', 'rec-side',
        at('contact', reach(p) || past ? card(past ? 'Contact from before' : 'Contact', !past && edit('edit-details', 'Change', undefined, 'their details'), reach(p) || h('p', 'hint', 'No phone, email or website.')) : line('No phone, email or website yet', edit('edit-details', 'Add details', 'phone'))),
        !past && at('money', money ? card('Money', edit('edit-money', 'Change', 'monthly_value', 'money'), money) : line('No value yet', edit('edit-money', 'Add a value', 'monthly_value'))),
        at('met', card('How you met', null, facts([fact('How you found them', p.source && L.word('source', p.source)), fact('Referred by', p.referrer_name), fact('Referral date', day(p.referral_date)), fact('Added', day(p.created_at) + (p.added_by_hand ? ', by hand' : ', by outreach'))]))),
        h('details', { class: 'card rec-card at-machine', id: 'machine', open: !!ctx.state.machine, ontoggle: (ev) => { ctx.state.machine = ev.currentTarget.open; } }, h('summary', null, 'What outreach knows'), machine(p))));
  }

  T.waitingBox = waitingBox;   // the client page has the same box, for a client who wrote
  T.replyOf = replyOf;

  AC.screen({
    name: 'prospect', path: 'prospect/:id', nav: 'prospects', up: 'prospects', skeleton: 'record',
    title: (d) => (d ? d.prospect.business : 'Prospect'),
    about: (d) => d.prospect,
    load: (ctx) => AC.call('ac_prospect', { p_id: ctx.params.id }),
    render
  });
})(window.AC);
