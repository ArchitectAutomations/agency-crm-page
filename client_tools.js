/* What can be done to a client, from any screen: make one from a prospect, add one by hand, change the details or the status, take one back, put it back.
     AC.clients.make(p, typed, old)   the "Make a client" sheet; p = a full Prospect, typed = what he had already filled in elsewhere, old = removed_client: the record he took back
     AC.clients.add()              the "Add a client" sheet, for somebody who was never a prospect
     AC.clients.edit(c, part, first, fill)   c = a full Client, part = one of PARTS, first = the box to start in, fill = what is already filled in for him
     AC.clients.setStatus(c, status)  .pickStatus(c)  .takeBack(c)  .putBack(c)
   A client is only made here, never by moving somebody on the board. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, { h } = ui;
  const KEEP_OUT = 'Never write card numbers, bank details or passwords here.';
  const nameOf = T.nameOf, statusWord = (s) => L.word('client_status', s);

  /* ---------- the same words everywhere ---------- */

  const statusTag = (s) => h('span', s === 'live' ? 'tag strong' : ['offboarding', 'closed'].includes(s) ? 'tag faint' : 'tag', statusWord(s));
  const NEAR = 30;
  // The notice date, once it is near or gone: { text, late }
  function noticeWords(c) {
    if (!c.notice_on || c.status === 'closed') return null;
    const today = AC.today(), n = L.daysBetween(today, c.notice_on);
    return n > NEAR ? null : { text: 'Notice date ' + (n < 0 ? 'was ' : '') + L.dayWords(c.notice_on, today), day: L.dayWords(c.notice_on, today), late: n < 0 };
  }
  const stepsWords = (c) => AC.steps.leftWords(c.steps_total - c.steps_done);
  const marks = (c) => (c.marked_stop ? [h('span', 'tag alarm', 'Marked as asked to stop')] : []);
  // What does not add up, each with what to do about it: [{ key, text, alarm, act: { label, part, first, fill } }]
  function gaps(c, steps) {
    const out = [], paid = ['setup_paid', 'building', 'live'].includes(c.status), add = (key, text, part, label, fill) => out.push({ key, text, act: { label, part, first: key, fill } });
    const payment = (steps || []).find((s) => s.key === 'payment');
    if (c.marked_stop) {
      out.push({ key: 'marked_stop', alarm: true, text: 'Outreach has them down as asked to stop, and that is for good. You can keep working with them as usual. ' +
        'If they do want to leave, change the status to Leaving or Closed. If they were never a client, use Take back: not a client after all, under More at the top of this page.' });
    }
    if (c.status === 'live' && !c.go_live_on) add('go_live_on', 'They are live, but there is no go-live date.', 'dates', 'Add the date');
    if (paid && c.setup_fee > 0 && !c.setup_paid_on) add('setup_paid_on', 'The setup fee counts as paid, but there is no day for it.', 'money', 'Add the day', payment && payment.done_on && { setup_paid_on: payment.done_on });
    if (c.status === 'live' && c.monthly_fee === null) add('monthly_fee', 'They are live, but there is no monthly fee. If they pay nothing, enter 0.', 'money', 'Add the fee');
    return out;
  }

  /* ---------- changing one ---------- */

  const line = (name, more) => Object.assign({ name }, more), date = (name, more) => line(name, Object.assign({ type: 'date' }, more)), money = (name, more) => line(name, Object.assign({ type: 'money' }, more));
  const pick = (name, list, more) => line(name, Object.assign({ type: 'select', options: L.choices(list) }, more));
  const PACKAGE = () => pick('package', 'package', { none: 'Not decided yet' });
  const PARTS = {
    contact: () => ({ title: 'Change contact details', fields: [
      line('business', { required: true, full: true, requiredWords: 'Enter the name of the business.' }), line('contact_name'), line('phone', { type: 'tel' }), line('email', { type: 'email' }), line('billing_email', { type: 'email', hint: 'Only if bills go somewhere else.' }),
      line('website', { type: 'website' }), line('vertical', { suggest: T.known.categories }), line('city'), line('province', { type: 'select', options: T.PROVINCES })] }),
    money: () => ({ title: 'Change package and money', text: KEEP_OUT, fields: [
      PACKAGE(), money('monthly_fee'), line('fee_note', { full: true, hint: 'For example: first month free.' }), money('setup_fee'), date('setup_paid_on'), pick('setup_paid_how', 'setup_paid_how'),
      line('billing_day', { type: 'whole', min: 1, most: 31, hint: 'Day of the month, 1 to 31.' })] }),
    dates: () => ({ title: 'Change dates', fields: [date('start_on'), date('go_live_on'), date('notice_on', { hint: 'It shows in your lists from ' + NEAR + ' days before.' })] }),
    notes: () => ({ title: 'Notes', text: KEEP_OUT, fields: [line('notes', { type: 'textarea', rows: 8 })] }),
    other: () => ({ title: 'Change other details', text: KEEP_OUT, fields: [
      line('legal_name', { full: true, hint: 'The name on the agreement.' }), pick('schedule_b', 'schedule_b'), pick('case_study', 'case_study', { required: true }),
      line('folder', { required: true, max: 60, hint: 'Small letters, numbers and dashes.' }), line('brief_path'),
      line('stripe_customer_id', { hint: 'Starts with cus_' }), line('stripe_setup_invoice_id', { hint: 'Starts with in_' }), line('stripe_subscription_id', { hint: 'Starts with sub_' })] })
  };
  function withValues(fields, c) {
    return fields.map((f) => {
      const value = c[f.name], extra = f.type === 'select' && value && !f.options.some((o) => o.value === value) ? { options: f.options.concat({ value, label: value }) } : null;
      return Object.assign(f, { value: f.type === 'tel' && value ? L.fmtPhone(value) : value === undefined ? null : value }, extra);
    });
  }
  // The prospect the database named: { prospect, removed_client }, or null when it could not be loaded.
  const found = (e) => (e.existing_id ? AC.call('ac_prospect', { p_id: e.existing_id }).catch(() => null) : Promise.resolve(null));
  // What the two share: their own record says it, or the client record of them that was taken back. fixed = the city there cannot be filled in.
  async function shared(v, now) {
    const p = now.prospect, same = T.sameAs(v, p), locked = (p.locked || []).includes('city');
    if (same.by || !now.removed_client) return { same, x: p, fixed: locked };
    const old = await AC.call('ac_client', { p_id: now.removed_client.id }).then((r) => Object.assign({}, r.client, { outreach_email: r.client.email }), () => null);
    return { same: old ? T.sameAs(v, old) : same, x: old || p, fixed: true };
  }
  // The outreach machine has test rows, and the page never shows them: only a website, a phone number or an address can clash with one.
  const TEST_ROW = 'The website, phone number or an email address is also on a test record of outreach, which is not shown here. ';
  /* Why the database said no, in words that name a way out that works. v = the client as he wants it.
     how.again = what to press then; how.typed(by) = the thing they share was typed on this very form, so once the other one is on the stop list it can never be saved; how.later = there is no form to change it on */
  async function refusals(e, v, how) {
    if (e.code === 'asked_to_stop') e.words = 'Somebody with this email, phone, website or name asked us to stop, so it cannot be used for a client.';
    if (e.code !== 'already_there') throw e;
    if (!e.existing_id) { e.words = TEST_ROW + (how.later ? 'Ask' : 'Leave it out here, or ask') + ' Claude to take it off the test record.'; throw e; }
    const now = await found(e);
    if (!now) { e.words = 'The same business is in your prospects under another record, and outreach may write to them. Nothing was changed. Press the button again to see which one.'; throw e; }
    const { same, x, fixed } = await shared(v, now);
    if (now.prospect.opted_out) {
      e.words = same.text + '. They asked us to stop, but outreach can still write to them: open that one and press Stop for good' + (how.typed(same.by) ? '. What they share goes on the stop list with them. If this is somebody else, ' + (how.later ? 'change what they share in the details of this one first' : T.wayOut(same, v, x, 'client', true)) : ', and ' + how.again) + '.';
    } else {
      e.words = same.text + '. Outreach may write to them. If it is the same business, open that one, change its step to Not interested, and ' + how.again + '. If it is somebody else, ' +
        (how.later ? 'do the same, then change what they share on the client\u2019s page, and give the other one its old step again' : T.wayOut(same, v, x, 'client', fixed)) + '.';
    }
    throw e;
  }
  const KEYS = { name: ['business', 'city'], website: ['website'], phone: ['phone'], mail: ['email', 'billing_email'], domain: ['email', 'billing_email', 'website'] };
  const send = (c, p) => AC.call('ac_edit_client', { p_id: c.id, p }).catch((e) => refusals(e, Object.assign({}, c, p), { again: 'save again', typed: (by) => !by || KEYS[by].some((k) => k in p) }));
  const notesOf = async (id) => (await AC.call('ac_client', { p_id: id })).client.notes;
  function edit(c, part, first, fill) {
    let s = null;
    const o = PARTS[part]();
    const form = ui.form({
      class: 'two', edit: true, draft: 'client:' + part + ':' + c.id, fields: withValues(o.fields, c), memory: { was: c.notes }, save: 'Save changes', cancel: () => { s.tryClose(); },
      onsave: (v) => (Object.keys(v).length ? send(c, Object.assign({}, v, T.seen(form, v, 'notes'))).catch(async (e) => { await T.bothTexts(e, form, 'notes', () => notesOf(c.id)); throw e; }) : null),
      ondone: (out) => { s.close(); if (out) { T.wrote(c.id); ui.toast('Saved'); } }
    });
    if (fill && !form.restored) form.fill(fill);
    s = ui.sheet({ title: o.title, text: [form.before, o.text].filter(Boolean).join(' '), wide: true, form, focus: first });
  }

  /* ---------- status ---------- */

  async function setStatus(c, status) {
    // was = the one he saw. Somebody else may have changed it since: then nothing is written over it, and he hears how they stand.
    const change = async (to, was) => {
      try { await send(c, { status: to, was: { status: was } }); } catch (e) {
        if (e.code !== 'changed_elsewhere') throw e;
        const now = await AC.call('ac_client', { p_id: c.id }).then((a) => a.client.status, () => null);
        T.wrote(c.id);
        e.words = 'The status of ' + nameOf(c) + ' was changed somewhere else since you opened this' + (now ? '. They are at ' + statusWord(now) + ' now' : '') + ', and nothing was changed here.';
        throw e;
      }
      T.wrote(c.id);
    };
    await change(status, c.status);
    ui.toast(nameOf(c) + ' is now ' + statusWord(status), { undo: () => change(c.status, status), about: c.id });
  }
  function pickStatus(c) {
    T.pickList({
      title: 'Change status of ' + nameOf(c), now: c.status, options: L.choices('client_status').map((o) => Object.assign(o, { hint: o.value === c.suggest_status && 'Comes next' })),
      onpick: (status, over) => (status === c.status ? Promise.resolve(over()) : setStatus(c, status).then(over, (e) => { over(); ui.toast(ui.wordsOf(e)); }))
    });
  }

  /* ---------- making and adding ---------- */

  const SIGNED = (value) => date('start_on', { value, maxDate: AC.today, hint: 'This also ticks Agreement signed on that day. Leave it empty if they have not signed yet.' });
  const some = (v) => { const p = {}; Object.keys(v).forEach((k) => { if (v[k] !== null) p[k] = v[k]; }); return p; };
  // Made on the day they signed: that ticks the first step too. The client is there either way, so a miss is only said.
  async function signed(out, day) {
    out.agreed = day ? await AC.steps.agreed(out.client.id, day) : null;
    return out;
  }
  function made(s, out) {
    s.close();
    ui.dropUndo(out.client.prospect_id);
    ui.go('client/' + out.client.id);
    ui.toast(nameOf(out.client) + ' is a client now' + ({ open: '. Agreement signed could not be ticked, please tick it yourself.', unknown: '. We could not check whether Agreement signed is ticked. Look at it here before you press it.' }[out.agreed] || ''), { act: { text: 'Remind me', run: () => { AC.reminders.remind(out.client); } }, about: out.client.id });
  }
  const LOST = 'We could not confirm that this was saved. Look in Clients before you enter it again.';
  // One press or ten, it is one client (T.onlyOne).
  const create = (form, name, args, p) => T.onlyOne(form, name, args, p, 'client', (out, fix) => send(out.client, 'notes' in fix ? Object.assign({ was: { notes: out.client.notes } }, fix) : fix));
  function make(p, typed, old) {
    let s = null;
    const v = Object.assign({ package: null, monthly_fee: p.monthly_value, setup_fee: p.setup_value, start_on: AC.today() }, typed);
    const fields = [PACKAGE(), money('monthly_fee'), money('setup_fee'), SIGNED()];
    const along = typed ? Object.fromEntries(Object.keys(typed).filter((k) => !fields.some((f) => f.name === k)).map((k) => [k, typed[k]])) : {};
    const form = ui.form({
      class: 'two', draft: 'make:' + p.id, memory: T.oneId(), lostWords: LOST, fields: withValues(fields, v), save: 'Make a client', busy: 'Making a client…', cancel: () => { s.tryClose(); },
      onsave: (now) => { const all = Object.assign({}, along, some(now)); return create(form, 'ac_make_client', { p_prospect_id: p.id }, all).then((out) => signed(out, now.start_on)).catch((e) => refusals(e, Object.assign({ business: p.business, city: p.city, phone: p.phone, website: p.website, email: p.direct_email || p.outreach_email }, all), { again: 'press Make a client again', typed: () => true, later: true })); }, ondone: (out) => { made(s, out); }
    });
    // Made and taken back before: the old record has its own notes and steps, a new one starts with those of the prospect.
    const again = old && h('div', 'notice finish', h('p', null, 'You took their client record back ' + dayWords(old) + '. Put that one back to keep its notes and steps. A new one starts afresh, and then the old one stays away.'),
      ui.button({ label: 'Put the old record back', busyLabel: 'Putting back…', onclick: () => putBack({ id: old.id, business: p.business, prospect_id: p.id }, () => { form.saved(); s.close(); ui.go('client/' + old.id); }) }));
    s = ui.sheet({
      title: 'Make ' + nameOf(p) + ' a client', wide: true, form, body: again || null,
      text: [form.before, 'Their name, phone, email' + (typed && typed.notes ? '' : ', notes') + ' and history come along' + (typed ? ', and what you just typed' : '') + '. The rest can be filled in later.',
        T.withOutreach(p) && 'Outreach is preparing a message to them. That stops now.'].filter(Boolean).join(' ')
    });
  }
  // Adding somebody who is one of his clients already: which one.
  async function whose(e, typed) {
    const now = e.client_id && await AC.call('ac_client', { p_id: e.client_id }).catch(() => null), c = now && now.client;
    e.words = 'They are already one of your clients. Look for them in the list.';
    if (!c) return;
    // Outreach knows them by their own prospect record, which can have another name than the client by now, and by the client's number.
    const p = await AC.call('ac_prospect', { p_id: c.prospect_id }).then((r) => r.prospect, () => c), same = T.sameAs(typed, Object.assign({}, p, { phone2: c.phone }), { client: true });
    e.words = same.text + (L.sameName(p.business, c.business) ? '' : ' (now ' + nameOf(c) + ')') + '. If this is a second business of theirs, leave out what they share and write it in the notes. If it is somebody else, ' + T.wayOut(same, typed, p, 'client', !!L.plainCity(c.city) || (p.locked || []).includes('city')) + '.';
    e.offer = h('a', { class: 'link', href: '#/client/' + c.id }, 'Open the client page');
  }
  function add() {
    let s = null;
    // They are a prospect already: who, and the two ways on.
    async function known(e, typed) {
      if (!e.existing_id) { e.words = TEST_ROW + 'Leave it out here, or ask Claude to take it off the test record.'; return; }
      const now = await found(e), p = now && now.prospect, open = h('a', { class: 'btn plain', href: '#/prospect/' + e.existing_id }, 'Open them');
      if (!p) { e.offer = open; return; }
      const { same, x, fixed } = await shared(typed, now), other = T.wayOut(same, typed, x, 'client', fixed) + '.';
      if (p.opted_out) {
        e.words = same.text + '. They asked us to stop, so they cannot be made a client here.' + (p.stop_unfinished ? ' Outreach can still write to them: open them and press Stop for good.' : '') + ' If they signed with you after that, ask Claude. If this is somebody else, ' + other;
        e.offer = open;
        return;
      }
      e.words = same.text + '. Make them a client from there, so their history comes along and outreach stops. If this is somebody else, ' + other;
      e.offer = h('div', 'form-actions', ui.button({ label: 'Make them a client', onclick: () => {
        form.saved();
        s.close();
        make(p, typed, now.removed_client);
      } }), open);
    }
    const form = ui.form({
      class: 'two', draft: 'add-client', memory: T.oneId(), lostWords: LOST, save: 'Add client', busy: 'Adding…', cancel: () => { s.tryClose(); },
      fields: withValues([line('business', { required: true, full: true, requiredWords: 'Enter the name of the business.' }), line('contact_name'), line('phone', { type: 'tel' }), line('email', { type: 'email' }), line('city'),
        PACKAGE(), money('monthly_fee'), money('setup_fee'), SIGNED(),
        line('website', { type: 'website', more: true }), line('vertical', { suggest: T.known.categories, more: true }), line('province', { type: 'select', options: T.PROVINCES, more: true }),
        line('notes', { type: 'textarea', rows: 3, more: true, hint: KEEP_OUT })], { start_on: AC.today() }),
      onsave: async (v) => {
        const typed = some(v);
        try { return await signed(await create(form, 'ac_add_client', {}, typed), typed.start_on); } catch (e) {
          if (e.code === 'asked_to_stop') e.words = L.ERRORS.on_stop_list + ' If they signed with you after that, ask Claude to add them: a stop cannot be lifted on this page.';
          if (e.code === 'has_client') await whose(e, typed);
          if (e.code === 'already_there') await known(e, typed);
          throw e;
        }
      },
      ondone: (out) => { made(s, out); }
    });
    s = ui.sheet({ title: 'Add a client', text: [form.before, 'For somebody who is not in your prospects. If they are, open them there and press Make a client.'].filter(Boolean).join(' '), wide: true, form });
  }

  /* ---------- a client made by mistake ---------- */

  const dayWords = (old) => L.dayWords(L.dayOf(old.at), AC.today());
  // They asked to stop after they were taken back, from an address outreach does not know: it could still write to them, and only Stop on the prospect ends that.
  function stopFirst(c) {
    let s = null;
    const here = window.location.hash === '#/prospect/' + c.prospect_id;
    s = ui.sheet({ title: 'They asked to stop', text: here ? 'Press Stop for good on this page first; then you can put them back.' : 'Open their prospect page and press Stop for good first; then you can put them back.',
      body: h('div', 'form-actions', !here && h('a', { class: 'btn primary', href: '#/prospect/' + c.prospect_id }, 'Open their prospect page'), ui.button({ label: 'OK', kind: here ? 'primary' : 'plain', onclick: () => { s.close(); } })) });
  }
  // Outreach has the same business under another record, found since: putting them back would leave that one being written to.
  async function twice(e, c) {
    const now = await AC.call('ac_client', { p_id: c.id }).catch(() => ({ client: c }));
    let s = null;
    await refusals(e, now.client, { again: 'then put this client back', typed: () => false, later: true }).catch(() => {});
    s = ui.sheet({ title: nameOf(c) + ' is not put back yet', text: e.words, body: h('div', 'form-actions',
      e.existing_id && h('a', { class: 'btn primary', href: '#/prospect/' + e.existing_id }, 'Open that one'), ui.button({ label: 'OK', kind: e.existing_id ? 'plain' : 'primary', onclick: () => { s.close(); } })) });
  }
  async function putBack(c, then) {
    try { await AC.call('ac_remove_client', { p_id: c.id, p_removed: false, p_restart_ok: false }); } catch (e) {
      if (e.code === 'asked_to_stop') stopFirst(c); else if (e.code === 'already_there') await twice(e, c); else throw e;
      return;
    }
    if (then) then();
    T.wrote(c.id);
    ui.toast(nameOf(c) + ' is a client again');
  }
  function takeBack(c) {
    const remove = (ok) => AC.call('ac_remove_client', { p_id: c.id, p_removed: true, p_restart_ok: ok });
    const stands = (p) => (!p ? '' : p.step === 'won' && !p.opted_out ? ' They stay at Client in your prospects until you pick a step.' : ' In your prospects they stand at ' + L.word('step', p.step) + '.');
    const done = (out) => { T.wrote(c.id); ui.toast('Taken back. ' + nameOf(c) + ' is not a client any more.' + stands(out.prospect), { undo: () => putBack(c).then(() => false), about: c.id }); };
    let again = false;
    ui.confirm({
      stay: true, title: 'Take back ' + nameOf(c) + '?', no: 'Keep them as a client', yes: 'Take back', busy: 'Taking back…',
      text: 'Only for a client made by mistake. They leave your client lists. In your prospects they go back to the step they had, or stay at Client until you pick one when outreach had finished with them. Nothing is lost: their prospect page has a button to put them back. If they are leaving, change the status instead.',
      onyes: () => remove(false).then((out) => { setTimeout(() => { done(out); }, 0); }, (e) => { if (e.code !== 'restart_followups') throw e; again = true; }),
      onclose: () => { if (again) T.withRestart(c, (ok) => (ok ? remove(true) : Promise.reject(AC.acError('restart_followups'))), 'Keep them as a client', 'Take back and start follow-ups').then((out) => { if (out) done(out); }, (e) => { ui.toast(ui.wordsOf(e)); }); }
    });
  }

  AC.clients = { KEEP_OUT, NEAR, statusTag, noticeWords, stepsWords, marks, gaps, edit, setStatus, pickStatus, make, add, takeBack, putBack };
})(window.AC);
