/* Contacts: logging one, changing it, taking it back, and the timeline of everything that happened with somebody.
     AC.contacts.log(row, start)        the "Log a contact" sheet (button, key l). row = a ProspectRow, a full Prospect, a ClientRow or a full Client. start = { kind, direction, step, day } when the button he pressed says it already; day = an earlier day it was on
     AC.contacts.timeline(id, items, ctx)   the parts of the card "What has happened", newest first, one group for each day
   What he typed is kept until it is saved or he throws it away himself (form `draft` in ui.js). */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, { h, icon, button } = ui;
  const KINDS = [['call', 'Call'], ['meeting', 'Meeting'], ['text', 'Text'], ['email', 'Email'], ['instagram', 'Instagram'], ['note', 'Note']].map((k) => ({ value: k[0], label: k[1] }));
  const ALONE = ['meeting', 'note'];   // nobody reached out
  const wide = () => !!window.matchMedia && window.matchMedia('(hover: hover)').matches;

  /* ---------- the boxes ---------- */

  const kindBox = (value) => ({ name: 'kind', type: 'choice', label: 'What was it?', options: KINDS, required: true, quietNeed: true, value });
  const whoBox = (value) => ({ name: 'direction', type: 'choice', label: 'Who reached out?', options: L.choices('direction'), required: true, quietNeed: true, value: value || 'out', when: (r) => !ALONE.includes(r.kind) });
  const bodyBox = (value) => ({ name: 'body', type: 'textarea', rows: 3, label: 'What was said', hint: (wide() ? 'One line is enough. ' + ui.SAVE_KEY + ' saves. ' : 'One line is enough. ') + AC.clients.KEEP_OUT, value });
  const dayBox = (value, when) => ({ name: 'day', type: 'date', label: 'Day', required: true, quietNeed: true, value, minDate: '2024-01-01', maxDate: AC.today, when });
  const timeBox = (value, when) => ({ name: 'time', type: 'time', label: 'Time, about', required: true, quietNeed: true, requiredWords: 'Enter the time, about.', value, when });
  const bad = (field, words) => AC.acError('bad_input', { field, words });
  function momentOf(v) {
    const at = L.momentOf(v.day, v.time);
    if (Date.parse(at) > Date.now()) throw bad('time', 'That is later than now.');
    return at;
  }
  // The part both sheets send in the same way.
  function said(v) {
    if (v.kind === 'note' && !v.body) throw bad('body');
    return { kind: v.kind, direction: ALONE.includes(v.kind) ? null : v.direction, body: v.body };
  }

  /* ---------- logging ---------- */

  const ALONG = ['reason', 'reason_note', 'call_date'];   // what goes with a step
  const roomy = () => wide() || window.innerWidth / (document.documentElement.getAttribute('data-text-size') === 'large' ? 1.3 : 1) >= 350;   // on a narrower one the keyboard would hide what and who

  function log(row, start = {}) {
    let s = null, told = false;   // told: the database said that outreach is not finished with them
    const today = AC.today(), name = T.nameOf(row), isClient = !!row.prospect_id, fixed = isClient || !!row.client_id || row.opted_out;   // their step does not change any more
    const early = ['new', 'contacted'].includes(row.step), preparing = T.withOutreach(row) && !row.bounced, due = !!row.outreach_next_on;   // their email bounced: outreach writes nothing any more
    const theySpoke = (r) => ['call', 'meeting'].includes(r.kind) || r.direction === 'in';
    // Outreach cannot know that they were in touch: then he has to say where they stand.
    const mustSay = (r) => !fixed && early && r.kind !== 'note' && (preparing || told || (due && theySpoke(r)));
    const chosen = (r) => (fixed ? '' : mustSay(r) ? r.stand : r.step) || '';
    const steps = L.choices('step').filter((c) => !['new', 'won', row.step].includes(c.value));
    const now = isClient ? '' : L.word('step', row.step), earlier = (r) => r.when === 'earlier';
    const more = ['lost', 'call_booked'].flatMap((step) => T.NEEDS[step](row).fields.map((f) => Object.assign({}, f, { when: (r) => chosen(r) === step })));
    // When, and their step, are rarely changed: one line says how they are now, and opens them. "Where do they stand now?" never stands behind it.
    const tucked = (f) => Object.assign(f, { fold: true }), moment = (r) => r.day && r.time && L.momentOf(r.day, r.time);
    const folded = (r) => (earlier(r) ? (moment(r) ? L.fmtStamp(moment(r), today) : r.day && r.day !== today ? L.fmtDay(r.day, today) : 'Earlier') : 'Just now') + '.' + (fixed || mustSay(r) ? '' : ' Their step ' + (r.step ? 'changes to ' + L.word('step', r.step) : 'stays at ' + now) + '.');
    const form = ui.form({
      folded, draft: 'log:' + row.id, memory: { id: window.crypto.randomUUID(), spare: window.crypto.randomUUID(), lost: [] }, save: 'Log it', busy: 'Saving…', cancel: () => { s.tryClose(); },
      lostWords: 'We could not confirm that this was saved. Check the timeline before logging it again.',
      fields: [
        kindBox(start.kind || 'call'), whoBox(start.direction || 'out'), bodyBox(null),
        !fixed && { name: 'stand', type: 'select', label: 'Where do they stand now?', required: true, requiredWords: 'Pick where they stand now.',
          hint: 'Outreach does not know you were in touch' + (preparing || due ? ', and would still write to them.' : '. It could still write to them, or close them.'),
          options: steps.concat({ value: row.step, label: 'Still ' + now + (preparing || due ? ', outreach will write to them' : ', outreach goes on') }), when: mustSay },
        { name: 'when', fold: true, type: 'choice', label: 'When', required: true, quietNeed: true, value: start.day ? 'earlier' : 'now', options: [{ value: 'now', label: 'Now' }, { value: 'earlier', label: 'Earlier' }] },
        tucked(dayBox(start.day || today, earlier)), tucked(timeBox(null, earlier)),
        !fixed && { name: 'step', fold: true, type: 'select', label: 'Their step', none: 'Stays at ' + now, options: steps, value: start.step, when: (r) => !mustSay(r) },
        !fixed && more, AC.reminders.fields(row)
      ].flat().filter(Boolean),
      onsave: async (v) => {
        const p = Object.assign(isClient ? { client_id: row.id } : { prospect_id: row.id }, { request_id: again.id }, said(v)), step = v.stand || v.step || '';
        if (v.when === 'earlier') p.at = momentOf(v);   // "now" is left to the database
        if (step) p.step = step;
        else if (row.opted_out && early) p.step = row.step;   // asked to stop: there is no step to pick, and the one they have changes nothing
        ALONG.forEach((k) => { if (v[k]) p[k] = v[k]; });
        const next = AC.reminders.asked(v);
        if (next) p.next = next;
        const unsaved = (words) => AC.acError('failed', { words });
        const send = async (ok) => {
          const all = ok ? Object.assign({ restart_ok: true }, p) : p, out = await AC.call('ac_log_contact', { p: all });
          return again.lost.length ? corrected(out, again.lost, all, again.spare) : out;
        };
        if (step && step !== row.step && preparing && !await T.takeOver(row, () => true)) throw unsaved('Nothing is saved yet. Pick a step, or say that outreach may still write to them.');
        try {
          const out = await T.withRestart(row, send, 'Do not move them', 'Log it and start follow-ups');
          if (!out) throw unsaved(again.lost.length ? form.lostWords : 'Nothing is saved yet. Pick another step, or leave it as it is.');
          const all = Object.assign({ step: p.step, kind: v.kind, next }, out);
          await AC.reminders.settle(row, v, all);
          return all;
        } catch (e) {
          if (e.code === 'not_confirmed') { again.lost.push(p); e.words = 'We could not confirm that this was saved. Press Log it again: it will not be saved twice, also when you correct something first.'; }
          if (e.code === 'bad_input' && e.field === 'step') { told = true; form.look(); if (mustSay(form.raw())) e.field = 'stand'; }
          if (e.code === 'bad_input') e.field = { at: 'time', due_on: v.remind === 'other' ? 'remind_on' : 'remind', note: 'remind_note' }[e.field] || e.field;
          await T.likeClient(e, row, 'log');
          if (step && await T.stoppedBefore(e, row)) e.words = T.STOPPED_BEFORE;
          throw e;
        }
      },
      ondone: (out) => {
        s.close();
        T.wrote(row.id);
        const moved = !fixed && out.step && out.step !== row.step, here = window.location.hash === '#/prospect/' + row.id;
        ui.toast('Logged: ' + L.word('kind', out.kind).toLowerCase() + (out.kind === 'note' ? ' about ' : ' with ') + name + (moved ? '. Moved to ' + L.word('step', out.step) : '') + AC.reminders.settledWords(out) + (unfinished ? '. Outreach can still write to them: ' + (here ? 'press Stop for good.' : 'open them and press Stop for good.') : ''),
          moved ? null : { undo: () => remove(row.id, out.contact_id, true).then(() => AC.reminders.unsettle(row, out)).then(() => ui.refresh()), about: row.id, link: unfinished && !here && { href: '#/prospect/' + row.id, text: 'Open them' } });   // a move is not undone by taking the contact back, so no half an Undo
      }
    });
    if (start.day) form.el.querySelector('.form-fold').open = true;   // the time of it is still his to say
    const again = form.memory;   // id = this contact's, however often he presses; lost = what went out when the answer never came. Kept with the text when he is signed out half-way
    // They asked to stop from an address outreach does not know. A row of the list does not always say so: then the record does.
    let unfinished = false;
    const alarm = h('span', null);
    const warn = () => { unfinished = true; alarm.replaceChildren(h('span', null, 'They asked us to stop, but it is not finished: outreach can still write to them. ', window.location.hash === '#/prospect/' + row.id ? 'After this, press Stop for good.' : h('span', null, h('a', { class: 'link', href: '#/prospect/' + row.id }, 'Open them'), ' and press Stop for good.'))); };
    s = ui.sheet({ title: 'Log a contact with ' + name, text: (form.restored || row.opted_out) && [form.restored && form.before + ' ', alarm], form, focus: roomy() ? 'body' : 'kind' });
    if (row.stop_unfinished || (row.opted_out && due)) warn();
    else if (row.opted_out && early && row.stop_unfinished === undefined) AC.call('ac_prospect', { p_id: row.id }).then((a) => { if (a.prospect.stop_unfinished) warn(); }, () => {});
  }
  // An earlier try may have been saved after all, and then this one gives that back as it was. Whatever he corrected in between is put right here; when nothing was saved before, this changes nothing.
  // tries = everything that went out without an answer coming back
  async function corrected(out, tries, p, spare) {
    const other = (keys) => tries.some((was) => keys.some((k) => (was[k] || null) !== (p[k] || null)));
    const stepOf = async () => (await AC.call('ac_prospect', { p_id: p.prospect_id })).prospect.step;
    let step = p.step;
    if (other(['step'].concat(ALONG))) {
      const along = {};
      ALONG.concat('restart_ok').forEach((k) => { if (p[k]) along[k] = p[k]; });
      if (step) await AC.call('ac_move_prospect', { p_id: p.prospect_id, p_step: step, p: along }); else step = await stepOf();
    }
    if (other(['kind', 'direction', 'at', 'body'])) {
      const at = p.at || (tries.some((was) => was.at) && new Date(Date.now() - 60000).toISOString());
      try { await AC.call('ac_edit_contact', { p_id: out.contact_id, p: Object.assign({ kind: p.kind, direction: p.direction, body: p.body }, at ? { at } : null) }); } catch (e) {
        if (e.field !== 'step') throw e;   // it only counts as contact now, and a change cannot carry a step: a new one can
        await AC.call('ac_remove_contact', { p_id: out.contact_id, p_removed: true });
        out = Object.assign({}, await AC.call('ac_log_contact', { p: Object.assign({}, p, { request_id: spare, next: null }) }), { reminder_id: out.reminder_id });
      }
    }
    if (tries.some((was) => JSON.stringify(was.next || null) !== JSON.stringify(p.next || null))) out = Object.assign({}, out, { reminder_id: await AC.reminders.corrected(out.reminder_id, p) });
    return Object.assign({ step }, out);
  }

  /* ---------- changing one, taking it back ---------- */

  const FIRST_MOVE = 'Outreach does not know you were in touch, and would still write to them. Use Change step first, then ';
  const remove = (who, id, gone) => AC.call('ac_remove_contact', { p_id: id, p_removed: gone })
    .catch((e) => { if (e.field === 'step') e.words = FIRST_MOVE + 'put this back.'; throw e; })
    .then(() => { ui.dropUndo(who); return ui.refresh(); });
  // The button he pressed is gone after that: the focus goes to the one that took its place, unless he is somewhere else by now.
  const thenFocus = (id) => { const at = document.activeElement, n = document.getElementById(id); if (n && (!at || at === document.body || at.id === 'title')) n.focus(); };
  const takeBack = (who, i) => remove(who, i.id, true).then(() => { thenFocus('tl-put-' + i.id); ui.toast('Taken back. Their step did not change.', { undo: () => remove(who, i.id, false).then(() => { thenFocus('tl-back-' + i.id); }), about: who }); });
  const putBack = (who, i) => remove(who, i.id, false).then(() => { thenFocus('tl-back-' + i.id); ui.toast('Put back'); });

  function edit(who, i) {
    let s = null;
    const day = L.dayOf(i.at), time = L.clockOf(i.at);
    const form = ui.form({
      edit: true, draft: 'contact:' + i.id, save: 'Save changes', cancel: () => { s.tryClose(); },
      fields: [kindBox(i.kind), whoBox(i.direction), bodyBox(i.body), dayBox(day), timeBox(time)],
      onsave: (v) => {   // only what he touched: somebody may have changed the rest on another device
        const r = form.raw(), p = {}, has = (k) => v[k] !== undefined;
        if (has('kind') || has('direction')) Object.assign(p, { kind: r.kind, direction: ALONE.includes(r.kind) ? null : r.direction });
        if (has('body')) p.body = v.body;
        if (r.kind === 'note' && !r.body.trim()) throw bad('body');
        if (has('day') || has('time')) p.at = momentOf(r);
        if (!Object.keys(p).length) return null;
        return AC.call('ac_edit_contact', { p_id: i.id, p }).catch((e) => {
          if (e.field === 'step') throw AC.acError('failed', { words: FIRST_MOVE + 'change this.' });
          if (e.field === 'at') e.field = 'time';
          throw e;
        });
      },
      ondone: (out) => { s.close(); if (out) { T.wrote(who); ui.toast('Saved'); } }
    });
    s = ui.sheet({ title: 'Change what you logged', text: form.before, form, focus: roomy() ? 'body' : 'kind' });
  }

  /* ---------- the timeline ---------- */

  const FIRST = 25;
  const ICON = { call: 'phone', meeting: 'meet', text: 'chat', email: 'mail', instagram: 'chat', note: 'note' };
  function itemOf(who, i, ctx) {
    const w = L.timelineWords(i), id = (k) => 'tl-' + k + '-' + i.id, time = i.day_only ? '' : L.fmtTime(i.at), open = ctx.state.opened || (ctx.state.opened = {});
    const about = ': ' + w.text + (time ? ', ' + time : '');
    const words = i.body || (i.type === 'reply' && i.kind === 'instagram' ? 'Open Instagram to read it.' : '');
    const text = words && h('p', { class: 'tl-body said' + (i.body ? '' : ' faded'), id: id('body') }, words), long = L.isLong(i.body);
    const fold = long && button({ id: id('more'), small: true, kind: 'quiet', label: '', onclick: () => { open[i.id] = !open[i.id]; show(); } });
    const show = () => {
      text.classList.toggle('is-cut', !open[i.id]);
      fold.querySelector('.btn-label').textContent = open[i.id] ? 'Show less' : 'Show all';
      fold.setAttribute('aria-expanded', String(!!open[i.id]));
    };
    if (long) show();
    const act = (key, label, busyLabel, onclick) => { const b = button({ id: id(key), label, busyLabel, small: true, kind: 'quiet', opens: key === 'edit', onclick }); b.setAttribute('aria-label', label + about); return b; };
    const acts = [fold, i.can_edit && act('edit', 'Change', '', () => { edit(who, i); }), i.can_remove && act('back', 'Take back', 'Taking back…', () => takeBack(who, i)),
      i.type === 'contact' && i.removed && act('put', 'Put back', 'Putting back…', () => putBack(who, i))].filter(Boolean);
    return h('li', { class: 'tl-item is-' + w.side + (i.removed ? ' is-gone' : '') + (i.type === 'failed' || i.type === 'bounce' || i.type === 'stop' ? ' is-alarm' : ''), id: id('item') },
      h('span', 'tl-icon', icon(i.type === 'stop' || i.type === 'failed' || i.type === 'bounce' ? 'stop' : i.type === 'change' ? 'move' : i.type === 'draft' ? 'edit' : ICON[i.kind] || 'note', 18)),
      h('div', 'tl-main',
        h('p', 'tl-line', h('span', 'tl-what', w.text), [time, w.by].filter(Boolean).length > 0 && h('span', 'tl-when', [time, w.by].filter(Boolean).join(', '))),
        i.title && h('p', 'tl-title', 'Subject: ' + i.title), text, acts.length > 0 && h('div', 'tl-acts', acts)));
  }
  function timeline(who, items, ctx) {
    if (!items.length) return h('p', 'hint', 'Nothing has happened yet. Log a call, a meeting or a message and it shows here.');
    const all = ctx.state.allOfIt || items.length <= FIRST + 5, today = AC.today();
    return h('div', null,
      L.byDay(all ? items : items.slice(0, FIRST)).map((d) => h('section', 'tl-day', h('h3', 'tl-head', L.dayHead(d.day, today)), h('ul', 'tl', d.items.map((i) => itemOf(who, i, ctx))))),
      !all && h('div', 'more-line', button({ id: 'tl-all', label: 'Show ' + (items.length - FIRST) + ' older', onclick: () => { ctx.state.allOfIt = true; ctx.redraw(); const n = document.getElementById('tl-item-' + items[FIRST].id); n.setAttribute('tabindex', '-1'); n.focus(); } })));
  }

  AC.contacts = { log, edit, timeline };
})(window.AC);
