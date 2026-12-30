/* Reminders: setting one, done, changing it, taking it back, wherever they show.
     AC.reminders.remind(row)        the "Remind me" sheet (button, key r). row = a prospect, a client, or a Reminder (then: another one for the same person)
     AC.reminders.done(r)            marks it done, with Undo; when nothing else is planned with them, asks for the next one in the same go
     AC.reminders.change(r)          another day (one press) or another note, and "Take back"
     AC.reminders.acts(r, o)         its two buttons; o = { main: 'primary', id: what the ids of the buttons begin with }. .actsOf(r, o) the same two as acts for T.onLine
     AC.reminders.callLink(phone, name, person)  the link Call. .callAct(...) the same as an act for T.onLine
     AC.reminders.card(list, can)    the card on a record. AC.reminders.lineOf(r, named) one line of a list
     AC.reminders.fields(row), .asked(values), .settle(row, values, out), .corrected(id, p), .unsettle(out)     the part inside "Log a contact"
   A reminder belongs to a prospect or to a client. It is never deleted, only taken back. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, { h, icon, button } = ui;
  const NOTE = 300;

  /* ---------- who it is about ---------- */

  // { id, key, name }: a prospect who became a client is reminded of as the client.
  function whoOf(x) {
    const isReminder = x.due_on !== undefined, client = isReminder ? x.client_id : x.prospect_id && x.step === undefined ? x.id : x.client_id;
    return { id: client || (isReminder ? x.prospect_id : x.id), key: client ? 'client_id' : 'prospect_id', name: L.short(isReminder ? x.name : x.business, 60), stopped: !client && !!x.opted_out };
  }
  // The screen he is on may show the prospect while the reminder is the client's: an old Undo of either goes.
  const wrote = (...all) => { all.flatMap((r) => [r.client_id, r.prospect_id]).filter(Boolean).forEach(ui.dropUndo); ui.refresh(); };
  const ownerOf = (r) => r.client_id || r.prospect_id;
  const save = (id, p) => AC.call('ac_edit_reminder', { p_id: id, p });
  const GONE = 'That reminder is not there any more. It was taken back somewhere else.';
  const isGone = (e) => e.code === 'not_found';
  // One reminder as it is now, whoever it belongs to by now (a prospect who became a client takes it along); null = taken back.
  // A change of nothing gives it back and writes nothing, so a lost answer here is only: no connection.
  const find = (id) => save(id, {}).catch((e) => { if (isGone(e)) return null; throw e.code === 'not_confirmed' ? AC.acError('no_connection') : e; });
  const same = (a, b) => L.cleanText(a || '') === L.cleanText(b || '');
  const stillAs = (is, left) => (left.removed ? !is : !!is && Object.keys(left).every((k) => same(is[k], left[k])));
  // Undo writes over what is there: only while it is still as he left it (left). was = what puts it back.
  async function undoIt(r, left, was) {
    const is = await find(r.id);
    if (!stillAs(is, left)) { wrote(r, is || r); throw AC.acError('cannot_undo', { words: 'That reminder was changed somewhere else since then, so nothing was undone.' }); }
    wrote(r, await save(r.id, was));
  }
  // One he sees here may be gone by now: then its line goes too, and he hears why.
  const saveShown = (r, p) => save(r.id, p).catch((e) => { if (isGone(e)) { e.words = GONE; wrote(r); } throw e; });
  const day = (v) => { const w = L.dayWords(v, AC.today()); return /^on /.test(w) ? w : w + ', ' + L.fmtDay(v, AC.today()); };
  const about = (r) => (r.note ? L.short(r.note, 60) : 'reminder about ' + L.short(r.name, 60));

  const quoted = (note) => '“' + L.short(note, 80).replace(/\.$/, '') + '”';

  // Tomorrow, in 3 days, next week: with the day itself, so a Sunday is no surprise.
  function soon() {
    const today = AC.today();
    return [['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]].map(([label, n]) => { const value = L.addDays(today, n); return { label, value, hint: L.fmtDay(value, today) }; });
  }
  const wide = () => !!window.matchMedia && window.matchMedia('(hover: hover)').matches;

  /* ---------- the sheet: a note if he wants, then one press on the day ---------- */

  function daySheet(o) {   // { title, text, note, due_on, edit, draft, memory, save, cancel, extra, onsave, ondone }
    let s = null;
    const given = !o.edit && !!o.due_on;   // the day was picked on the calendar already
    const form = ui.form({
      edit: o.edit, draft: o.draft, memory: o.memory, save: o.save, cancelLabel: o.cancel, extra: o.extra, cancel: () => { s.tryClose(); },
      quick: given ? null : { before: 'due_on', label: 'When', options: soon() },
      lostWords: 'We could not confirm that this was saved. Check their reminders before you set it again.',
      fields: [{ name: 'note', label: 'What for', value: o.note, max: NOTE, hint: 'You can leave this empty.' }, { name: 'due_on', type: 'date', label: given ? 'When' : 'Or another day', value: o.due_on, minDate: AC.today(), required: true, quietNeed: true, requiredWords: 'Pick a day.' }],
      onsave: (v) => o.onsave(v, form), ondone: (out) => { s.close(); o.ondone(out); }
    });
    s = ui.sheet({ title: o.title, text: [form.before, o.text].filter(Boolean).join(' '), form, focus: given || wide() ? 'note' : 'quick' });
    return s;
  }

  function remind(row, o) {   // o = { title, text, cancel, also: one more sentence, said: (reminder) => other words for the message, or nothing }
    const who = whoOf(row), next = row.due_on === undefined && row.next;
    const said = [who.stopped && 'They asked us to stop. Do not contact them.', next && 'You already have one for them: ' + day(next.due_on) + (next.note ? ', ' + quoted(next.note) : '') + '.', o && o.also].filter(Boolean).join(' ');
    return daySheet(Object.assign({
      title: 'Remind me about ' + who.name, text: said, save: 'Set reminder', draft: 'remind:' + who.id, memory: { id: window.crypto.randomUUID() },
      // An earlier try whose answer never came may have been saved, with another day: the same request gives that one back, and it is put right here.
      onsave: async (v, form) => {
        const out = await AC.call('ac_set_reminder', { p: { [who.key]: who.id, due_on: v.due_on, note: v.note, request_id: form.memory.id } });
        return out.due_on === v.due_on && out.note === v.note ? out : save(out.id, { due_on: v.due_on, note: v.note });
      },
      ondone: (out) => { wrote(out); ui.toast((o && o.said && o.said(out)) || 'Reminder set: ' + day(out.due_on), { undo: () => undoIt(out, { state: 'open', due_on: out.due_on, note: out.note }, { removed: true }), about: ownerOf(out) }); }
    }, o));
  }

  /* ---------- one that is there ---------- */

  // Every change can be taken back: was = what puts it back as it is now.
  async function put(r, p, was, words) {
    const is = await saveShown(r, p);   // done before they became a client, and to do again: it is the client's now
    wrote(r, is);
    ui.toast(typeof words === 'string' ? words : await words(), { undo: () => undoIt(is, p, was), about: ownerOf(is) });
  }
  const takeBack = (r) => put(r, { removed: true }, { removed: false }, 'Reminder taken back');
  // A stop that Grok Bot wrote down and left to him: he stops them for good, or says it was none.
  // And what outreach does now, where that is known. Not of somebody at New, whose first message is still being prepared, nor of somebody he added himself: outreach never writes to those.
  const outreachNow = (p) => (!p || p.client_id || p.added_by_hand || p.step === 'new' ? '' : p.step === 'contacted' ? ' Outreach goes on writing to them.' : ' Outreach stays off until you choose Contacted.');
  const notAStop = (r) => put(r, { state: 'done' }, { state: 'open' }, () => AC.call('ac_prospect', { p_id: r.prospect_id }).then((a) => a.prospect, () => null).then((p) => 'Kept on your list.' + outreachNow(p)));
  const again = (r) => put(r, { state: 'open' }, { state: 'done' }, 'To do again: ' + about(r));

  // Nothing left that brings them back to him: no reminder, no message from outreach, no call, no open step.
  function nothingPlanned(a, isClient) {
    if (isClient) return !a.client.removed && a.client.status !== 'closed' && !a.client.next && !a.client.next_step;
    const p = a.prospect;
    return T.OPEN.includes(p.step) && !p.opted_out && !p.client_id && !p.next && !p.outreach_next_on && !(p.step === 'call_booked' && p.call_date >= AC.today());
  }
  async function done(r) {
    let s = null;
    const place = window.location.hash, isClient = !!r.client_id;
    await saveShown(r, { state: 'done' });
    wrote(r);
    ui.toast('Done: ' + about(r), { undo: () => { if (s) s.close(); return undoIt(r, { state: 'done' }, { state: 'open' }); }, about: r.client_id || r.prospect_id });
    let a = null;
    try { a = await (isClient ? AC.call('ac_client', { p_id: r.client_id }) : AC.call('ac_prospect', { p_id: r.prospect_id })); } catch (e) { return; }   // it is done; only the question about the next one is missed
    if (!nothingPlanned(a, isClient) || ui.hasSheet() || !ui.isOpen() || window.location.hash !== place) return;
    s = remind(isClient ? a.client : a.prospect, { title: 'What is next with ' + L.short(r.name, 60) + '?', text: 'Nothing else is planned with them.', cancel: 'Nothing for now' });
  }
  function change(r) {
    let s = null;
    const back = button({ label: 'Take back', kind: 'quiet', busyLabel: 'Taking back…', onclick: () => takeBack(r).then(() => { s.close(); }, (e) => { if (isGone(e)) s.close(); throw e; }) });
    back.setAttribute('aria-label', 'Take back this reminder');
    s = daySheet({
      title: 'Change the reminder about ' + L.short(r.name, 60), edit: true, note: r.note, due_on: r.due_on, save: 'Save changes', draft: 'reminder:' + r.id, memory: {}, extra: back,
      onsave: async (v, form) => {
        const keys = Object.keys(v), kept = form.memory;
        if (!keys.length) return null;
        // What Undo puts back is what stands there now, not what this screen showed: another device may have given it another day, or marked it done (a new day opens it again, and he should hear that).
        // Asked once: a second press after a lost answer would find his own change. Not known = as it was shown.
        const was = kept.was || (kept.was = await find(r.id).catch(() => null) || r), again = 'due_on' in v && was.state === 'done';
        let is = null;
        try { is = await save(r.id, v); } catch (e) { if (e.code !== 'not_confirmed') delete kept.was; if (isGone(e)) return { gone: true }; throw e; }
        return { is, left: v, was: Object.assign(Object.fromEntries(keys.map((k) => [k, was[k]])), again ? { state: 'done' } : null), moved: 'due_on' in v && v.due_on, again };
      },
      ondone: (out) => {
        if (!out) return;
        wrote(r, out.is || r);
        if (out.gone) { ui.toast(GONE); return; }
        ui.toast(out.moved ? (out.again ? 'Reminder set again: ' : 'Reminder moved: ') + day(out.moved) : 'Reminder changed', { undo: () => undoIt(out.is, out.left, out.was), about: ownerOf(out.is) });
      }
    });
  }

  /* ---------- how one shows ---------- */

  function actsOf(r, o) {
    const id = (k) => ((o && o.id) || 'rem') + '-' + k + '-' + r.id, words = about(r) + (r.note ? ', ' + L.short(r.name, 60) : '');
    const act = (key, label, more) => Object.assign({ id: id(key), label, about: words }, more);
    if (r.state === 'done') return [act('again', 'To do again', { kind: 'quiet', busyLabel: 'Saving…', stays: true, run: () => again(r) })];
    if (r.kind === 'stop_asked') return [act('stop', 'Stop for good', { kind: (o && o.main) || 'plain', opens: true, stays: true, run: () => { T.stop({ id: r.prospect_id, business: r.name }); } }), act('no-stop', 'Not a stop', { kind: 'quiet', busyLabel: 'Saving…', stays: true, run: () => notAStop(r) })];
    return [act('done', 'Done', { kind: (o && o.main) || 'plain', icon: 'check', busyLabel: 'Saving…', stays: true, run: () => done(r) }), act('change', 'Change', { kind: 'quiet', opens: true, run: () => { change(r); } })];
  }
  const acts = (r, o) => actsOf(r, o).map((c) => T.draw(c));
  const whoSet = (r) => (r.who === 'kevin' ? '' : 'Set by ' + L.word('who', r.who));
  // named = with the name of the person, as a link (a list with more than one person in it)
  function lineOf(r, named) {
    const left = r.state === 'done', asks = r.kind === 'stop_asked' && !left;   // a stop to decide is a question, not work that is late: only since when it stands there
    const when = left ? 'Done ' + L.dayWords(r.done_at, AC.today()) : asks ? 'Written down ' + L.dayWords(r.due_on, AC.today()) : r.days < 0 ? 'Was due ' + L.dayWords(r.due_on, AC.today()) : T.dated(r.due_on);
    const tel = named && !asks && !r.opted_out && L.telHref(r.phone);
    return h('li', { class: 'rem-row' + (left ? ' is-done' : ''), 'data-row': r.id },
      h('div', 'rem-main',
        named && h('a', { class: 'rem-name', id: 'rem-name-' + r.id, href: '#/' + (r.client_id ? 'client/' + r.client_id : 'prospect/' + r.prospect_id) }, r.name),
        h('p', 'rem-note', r.note || 'No note'),
        h('p', 'rem-when', h('span', { class: r.overdue && !asks ? 'late' : null }, when), [whoSet(r)].filter(Boolean).map((w) => h('span', null, w)), r.opted_out && h('span', 'tag alarm', 'Asked us to stop'))),
      h('div', 'rem-acts', acts(r), tel && !left && callLink(r.phone, r.name)));
  }
  const firstName = (v) => { const w = String(v).trim().split(/\s+/); return L.short(/\.$/.test(w[0]) && w[1] ? w[0] + ' ' + w[1] : w[0], 20); };   // "Dr. Quill" stays whole
  function callLink(phone, name, person) { return h('a', { class: 'btn quiet small', href: L.telHref(phone), onclick: (ev) => { if (!ui.settled()) ev.preventDefault(); }, 'aria-label': 'Call ' + [person, L.short(name, 60), L.fmtPhone(phone)].filter(Boolean).join(', ') }, icon('phone', 18), h('span', 'btn-label', 'Call', person && h('span', 'call-who', ' ' + firstName(person)))); }

  // In More the person is named, and the number stands beside it.
  const callAct = (phone, name, person) => L.telHref(phone) && { label: 'Call' + (person ? ' ' + firstName(person) : ''), hint: L.fmtPhone(phone), tel: phone, draw: () => callLink(phone, name, person) };

  function card(list, can) {
    const open = list.filter((r) => r.state === 'open'), gone = list.filter((r) => r.state === 'done');
    if (!list.length) return null;
    const rows = (all) => h('ul', 'rem-list', all.map((r) => { const li = lineOf(r, false); if (!can) li.querySelector('.rem-acts').remove(); return li; }));
    return T.card('Reminders', null, open.length ? rows(open) : h('p', 'hint', 'Nothing to do right now.'), gone.length > 0 && h('details', { class: 'rem-gone', id: 'rem-gone' }, h('summary', null, 'Done earlier'), rows(gone)));
  }
  const remindButton = (row) => button({ id: 'remind', label: 'Remind me', icon: 'clock', opens: true, onclick: () => { remind(row); } });

  /* ---------- inside "Log a contact" ---------- */

  function fields(row) {
    const today = AC.today(), next = row.next, asks = next && !next.kind && next.due_on <= today;   // a stop to decide is not done by logging a contact
    return [
      asks && { name: 'also_done', type: 'check', label: 'Mark my reminder done: ' + (next.note ? quoted(next.note) : 'due ' + L.dayWords(next.due_on, today)) },
      { name: 'remind', type: 'select', label: 'Remind me', none: 'No reminder', options: soon().map((x) => ({ value: x.value, label: x.label + ', ' + x.hint })).concat({ value: 'other', label: 'Another day' }) },
      { name: 'remind_on', type: 'date', label: 'Remind me on', required: true, quietNeed: true, minDate: today, requiredWords: 'Pick a day.', when: (r) => r.remind === 'other' },
      { name: 'remind_note', label: 'Remind me what for', max: NOTE, hint: 'You can leave this empty.', when: (r) => !!r.remind }
    ].filter(Boolean);
  }
  const asked = (v) => (v.remind ? { due_on: v.remind === 'other' ? v.remind_on : v.remind, note: v.remind_note || null } : null);
  // After the contact is saved. A miss here never makes that look unsaved: it is only said.
  async function settle(row, v, out) {
    if (!v.also_done) return;
    try { await save(row.next.id, { state: 'done' }); out.closed = row.next.id; } catch (e) { out.leftOpen = true; }
  }
  // A first try that was saved after all may have made another reminder than he wants now, or none: id = the one it made.
  async function corrected(id, p) {
    if (id) {
      try { await save(id, p.next || { removed: true }); return p.next ? id : null; } catch (e) { if (!isGone(e)) throw e; }   // taken back somewhere else in the meantime: then he gets a new one below, if he wants one
    }
    return p.next ? (await AC.call('ac_set_reminder', { p: Object.assign(p.client_id ? { client_id: p.client_id } : { prospect_id: p.prospect_id }, p.next) })).id : null;
  }
  // Takes back what went along with a contact, as far as nobody has changed it since.
  async function unsettle(row, out) {
    const todo = [], went = 'The contact is taken back';
    if (out.reminder_id) todo.push([out.reminder_id, Object.assign({ state: 'open' }, out.next), { removed: true }, 'the reminder that went with it', 'there']);
    if (out.closed) todo.push([out.closed, { state: 'done' }, { state: 'open' }, 'your reminder', 'marked done']);
    let changed = false;
    while (todo.length) {
      const [id, left, was] = todo[0];
      try {
        if (stillAs(await find(id), left)) await save(id, was); else changed = true;
      } catch (e) {
        ui.refresh();
        throw AC.acError('cannot_undo', { words: went + ', but ' + todo.map((x) => x[3] + (e.code === 'not_confirmed' ? ' may still be ' : ' is still ') + x[4]).join(' and ') + '. Put that right on the reminder itself.' });
      }
      todo.shift();
    }
    if (changed) { ui.refresh(); throw AC.acError('cannot_undo', { words: went + '. A reminder that went with it was changed somewhere else since then, so that one stays.' }); }
  }
  const settledWords = (out) => (out.next ? '. Reminder set: ' + day(out.next.due_on) : '') + (out.leftOpen ? '. Your reminder could not be marked done, please do it yourself' : out.closed ? '. Reminder done' : '');

  AC.reminders = { notAStop, whoSet, quoted, remind, done, change, takeBack, acts, actsOf, card, lineOf, callLink, callAct, remindButton, fields, asked, settle, corrected, unsettle, settledWords, day };
})(window.AC);
