/* What can be done to a prospect, from any screen: add, edit, move to another step, "they asked us to stop", reply dealt with.
   Also the small pieces the list, the board and the record show in the same words.
     AC.addProspect()                      the "Add a prospect" sheet (button and key n)
     AC.tools.move(row, step)              asks what the step needs, moves, offers the database's own Undo
     AC.tools.pickStep(row)                the list of steps, for keyboard and touch
     AC.tools.edit(p, first)  .stop(p)  .dealtWith(p, yes)       p = a full Prospect
     AC.tools.onLine(acts, o)  .more(o)  .draw(act)               the acts of one line: two in sight, the rest behind "More" (what an act is: see draw)
   After every change the screen that is open THEN is loaded again (he may have gone on to another one), and an Undo of an earlier change to that person goes away.
   Every refusal of the database ends in explain(): what happened and what to do instead. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, { h, icon } = ui;
  const PROVINCES = ['ON', 'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'PE', 'QC', 'SK', 'YT'].map((v) => ({ value: v, label: v }));
  const OPEN = ['new', 'contacted', 'replied', 'call_booked', 'call_done', 'wants_price', 'proposal_sent'];
  const known = { categories: [] };   // filled by the list, offered while typing
  const nameOf = (p) => L.short(p.business, 60);
  const stepWord = (s) => L.word('step', s);

  /* ---------- the same words everywhere ---------- */

  // quiet = they have a client page by now, and that one says how things stand
  const stepTag = (step, quiet) => h('span', OPEN.includes(step) ? 'tag' : step === 'won' && !quiet ? 'tag strong' : 'tag faint', stepWord(step));
  function marks(p) {
    const out = [];
    if (p.reply_waiting) out.push(h('span', 'tag strong', 'Reply waiting'));
    if (p.opted_out) out.push(h('span', 'tag alarm', 'Asked us to stop'));
    if (p.bounced) out.push(h('span', 'tag alarm', 'Email bounced'));
    return out;
  }
  // The outreach machine is still at work on them. Moving them takes them out of its hands, for good.
  const withOutreach = (p) => ['found', 'drafted', 'ready'].includes(p.status) || p.group === 'found';
  // "Call in 2 days", and once the day is there or gone it is a question: { text, late }
  function callWords(p) {
    if (p.step !== 'call_booked' || !p.call_date) return null;
    const today = AC.today(), day = L.dayWords(p.call_date, today);
    return p.call_date < today ? { text: 'Call was ' + day + '. How did it go?', late: true, call: true } : { text: 'Call ' + day, call: true };
  }
  // { text, note, late, also, call, reply, none }: the reminder first (also = the call that is booked, or the stop that is not finished), then the call, the outreach machine's own next message, a reply to answer.
  // Somebody who asked to stop and still has a day there: the stop is not finished, and outreach will write to them. That is a warning with what to do, never "Outreach follow-up is due", which reads as if he should write.
  function nextWords(p) {
    const today = AC.today(), call = callWords(p), stop = p.outreach_next_on && p.opted_out ? { text: 'Press Stop for good', note: 'Outreach can still write to them.', late: true } : null;
    if (p.next && p.next.kind === 'stop_asked') return { text: 'Stop for good, or not a stop?', late: true, also: call || stop };   // a question for him, and never late work
    if (p.next) {
      const r = p.next, when = L.dayWords(r.due_on, today);
      return { text: r.overdue ? 'Late, was due ' + when : r.note ? L.upperFirst(lone(when)) : 'Reminder ' + when, note: r.note, late: r.overdue, also: call || stop };
    }
    if (call) return call;
    if (stop) return stop;
    if (p.outreach_next_on) return { text: p.outreach_next_on < today ? 'Outreach follow-up is due' : 'Outreach writes again ' + L.dayWords(p.outreach_next_on, today) };
    if (p.reply_waiting) return { text: 'Answer their reply', reply: true };
    return OPEN.includes(p.step) && !p.opted_out ? { text: 'No next step', none: true } : null;
  }
  const monthly = (v) => (v === null || v === undefined ? '' : L.fmtMoney(v) + ' a month');
  const setup = (v) => (v === null || v === undefined ? '' : L.fmtMoney(v) + ' setup');
  // A day that stands alone, not in a sentence: "Fri, Dec 4", never "On Fri, Dec 4".
  const lone = (words) => words.replace(/^on /, '');
  const dated = (v) => { if (!v) return ''; const w = L.dayWords(v, AC.today()); return /^on /.test(w) ? lone(w) : L.upperFirst(w) + ', ' + day(v); };
  // An address that does not fit goes on after its @ or before a dot, not in the middle of a word.
  const mailWords = (e) => String(e).replace(/@/g, '@\n').replace(/\./g, '\n.').split('\n').flatMap((x, i) => (i ? [h('wbr'), x] : [x]));
  const lastWords = (p) => (p.last_contact_at ? L.upperFirst(lone(L.agoWords(p.last_contact_at))) : 'None logged');
  // A client's STOP, in the same words on Today and on a page: what it changes depends on whether they still are a client.
  const askedStop = (at, status) => 'They asked outreach to stop, ' + L.agoWords(at) + '. ' + (status === 'closed' ? 'They are a former client.' : 'Nothing else changes: they are still your client.');

  /* ---------- the parts of a record and of a list ---------- */

  const fact = (label, node) => (node === null || node === undefined || node === '' || node === false ? null : h('div', 'fact', h('dt', null, label), h('dd', null, node)));
  const facts = (list) => { const rows = list.filter(Boolean); return rows.length > 0 && h('dl', 'facts', rows); };
  const card = (title, action, ...kids) => h('section', 'card rec-card', h('div', 'card-head', h('h2', 'group-h', title), action), kids);
  const day = (v) => (v ? L.fmtDay(v, AC.today()) : '');
  const cell = (cls, label, ...kids) => h('span', { class: 'cell ' + cls }, h('span', 'cell-label', label), kids);
  const noCell = (cls) => h('span', { class: 'cell is-empty ' + cls });

  // Three lines of what they wrote; the button is there only while more is hidden, also after the window got another width.
  // o = { words: said above it, said: theirs, id, key: under which it stays open while he works (ctx.state), ctx, name: of whom, rest: a node that shows once it is open }
  function quote(o) {
    const all = o.ctx.state.all || (o.ctx.state.all = {}), text = h('span', { class: 'day-quote', id: o.id }, o.said);
    const more = ui.button({ label: '', kind: 'quiet', small: true, onclick: () => { all[o.key] = !all[o.key]; show(); } });
    const show = () => {
      const open = !!all[o.key];
      text.classList[open ? 'add' : 'remove']('is-all');
      more.querySelector('.btn-label').textContent = open ? 'Show less' : 'Show all';
      more.setAttribute('aria-expanded', String(open)); more.setAttribute('aria-label', (open ? 'Show less' : 'Show all') + ' of what ' + o.name + ' wrote');
      if (o.rest) o.rest.hidden = !open;
    };
    show();
    if (window.ResizeObserver) new window.ResizeObserver(() => { if (!all[o.key]) more.hidden = text.scrollHeight <= text.clientHeight + 1; }).observe(text);
    return [h('span', 'day-said', h('span', null, o.words), more), text, o.rest];
  }

  /* ---------- the same business twice ---------- */

  const quoted = (v) => '\u201c' + L.short(v) + '\u201d';
  const mailHost = (e) => L.ownDomain((e || '').split('@')[1]);
  /* What makes them the same business, looked at in the database's order. v = what he wants to save, x = the one that is there; one of the two is a client, or going to be one.
     o.client = x is one of his clients; o.prospect = v is the prospect. -> { by: 'name' | 'website' | 'phone' | 'mail' | 'domain' | null, text, leave: what to change on the form with v when it is somebody else } */
  function sameAs(v, x, o) {
    const on = o || {}, c = on.prospect ? x : v, q = on.prospect ? v : x, low = (list) => list.filter(Boolean).map((e) => e.toLowerCase());
    const of = (name) => (on.client ? 'your client ' + name : name + ' in your prospects'), who = of(nameOf(x)), city = ' (' + (L.plainCity(x.city) ? x.city : 'no city filled in') + ')';
    const mails = low([c.email, c.billing_email]), theirs = low([q.outreach_email, q.direct_email, q.email, q.billing_email]), host = L.ownDomain(c.website), site = L.ownDomain(q.domain || q.website), out = mailHost(q.outreach_email);
    const phone = c.phone && [q.phone, q.phone2].includes(c.phone), mail = mails.find((e) => theirs.includes(e)), hosts = mails.map(mailHost);
    const near = (site && hosts.includes(site) && site) || (out && hosts.concat(host).includes(out) && out);
    if (host && host === site) return { by: 'website', text: 'The website ' + host + ' belongs to ' + who, leave: 'leave out the website' };
    if (phone) return { by: 'phone', text: 'The phone number ' + L.fmtPhone(c.phone) + ' belongs to ' + who, leave: 'leave out the phone number' };
    if (mail) return { by: 'mail', text: mail + ' belongs to ' + who, leave: 'leave out that address' };
    if (near) return { by: 'domain', text: near + ' is also in the website or an email address of ' + who, leave: 'leave out what has ' + near + ' in it' };
    if (!L.sameName(v.business, x.business)) return { by: null, text: 'This looks like the same business as ' + who, leave: 'change what they share: the name, phone, website or email' };
    if (v.business === x.business) return { by: 'name', text: quoted(x.business) + city + (on.client ? ' is your client already' : ' is in your prospects already') };
    return { by: 'name', text: quoted(v.business) + ' counts as the same name as ' + of(quoted(x.business)) + city + ': ' + (L.plainName(v.business) === L.plainName(x.business) ? 'capitals, spaces, dots and apostrophes' : 'endings like Inc. or Ltd.') + ' make no difference' };
  }
  // Two businesses of one name: what he can do, on the form in front of him where that is enough. fixed = the city of the other one cannot be filled in.
  function apart(v, x, what, fixed) {
    const mine = L.plainCity(v.city), theirs = L.plainCity(x.city);
    if (theirs && !mine) return 'fill in the city here';
    if (theirs || fixed) return 'give this ' + what + ' a name that tells them apart';
    return mine ? 'fill in the city on that record' : 'fill in the city here and on that record';
  }
  const wayOut = (same, v, x, what, fixed) => (same.by === 'name' ? apart(v, x, what, fixed) : same.leave + ' here');
  // A move, an Undo, a change or a new prospect that would be one of his clients under another record: which client, and the way there.
  // e.title, e.words and e.offer for a form (form = 'add', 'edit' or 'log'), or for explain(). v = the prospect as he wants it.
  async function likeClient(e, v, form) {
    if (e.code !== 'has_client' || !e.client_id) return;
    const now = await AC.call('ac_client', { p_id: e.client_id }).catch(() => null), c = now && now.client, same = c && sameAs(v, c, { client: true, prospect: true });
    e.title = 'This looks like your client' + (c ? ' ' + nameOf(c) : '');
    e.words = (form ? e.title + '. ' : '') + (c ? same.text + '. ' : '') + (form === 'add' ? 'Keep what you talk about on the client\u2019s page.' : 'At New or Contacted, outreach would write to them. ' + (form === 'edit' ? 'Move them to a later step, or to Not interested, before you change this.' : 'Pick a later step, or Not interested.')) + ' If they are somebody else, ' +
      (form === 'add' || form === 'edit' ? (c ? wayOut(same, v, c, 'prospect') : 'change what they share') : 'first change what they share, in these details or on the client\u2019s page') + '.';
    e.offer = h('a', { class: form ? 'link' : 'btn plain', href: '#/client/' + e.client_id }, 'Open the client page');
  }

  /* ---------- when the database says no ---------- */

  // They did not ask to stop themselves, as far as outreach can see: the client record that was taken back did.
  const STOPPED_BEFORE = 'The phone number, website or name on the client record you took back, now or before it was changed, is on the stop list. At New or Contacted, outreach would write to them again. You can still pick a later step, Lost or Not interested, or put the client record back.';

  // Asked again, because a STOP may have come in since the screen was loaded.
  const stoppedBefore = async (e, p) => { if (e.code !== 'asked_to_stop' || !p || p.opted_out) return false; const now = await AC.call('ac_prospect', { p_id: p.id }).catch(() => null); return !!now && !now.prospect.opted_out; };

  async function explain(e, p) {
    if (e.client_id) {
      await likeClient(e, p);
      const box = ui.sheet({ title: e.title, text: e.words, body: h('div', 'form-actions', ui.button({ label: 'OK', kind: 'primary', onclick: () => { box.close(); } }), e.offer) });
      return;
    }
    const before = await stoppedBefore(e, p);
    const say = {
      asked_to_stop: before ? ['Somebody there asked us to stop', STOPPED_BEFORE] : p && p.stop_unfinished ? ['They asked us to stop', 'It is not finished yet: outreach can still write to them. Open them and press Stop for good.'] :
        ['They asked us to stop', 'Their step stays as it is, for good, so nobody writes to them by mistake.'],
      has_client: ['They are a client', 'Their step in the pipeline does not change any more. Open the client to change how things stand.'],
      sequence_finished: ['All messages have gone', 'Outreach has sent them everything it had, and nobody answered. It would close them again tomorrow morning. If you are in touch yourself, pick a later step.'],
      quebec: ['They are in Quebec', L.ERRORS.quebec],
      cannot_undo: ['This cannot be undone any more', 'Something has changed since that move, so putting it back could undo that too. If the step is wrong, use Change step.']
    }[e.code] || (e.code === 'bad_input' && e.field === 'step' ? ['They cannot go back to New', 'A message has already gone to them. Pick Contacted or a later step.'] : null);
    if (!say) { ui.toast(ui.wordsOf(e)); return; }
    let s = null;
    const link = e.code === 'has_client' && p && p.client_id ? h('a', { class: 'btn plain', href: '#/client/' + p.client_id }, 'Open the client page') :
      e.code === 'asked_to_stop' && p && p.stop_unfinished && !p.client_id && h('a', { class: 'btn plain', href: '#/prospect/' + p.id }, 'Open them');
    s = ui.sheet({ title: say[0], text: say[1], body: h('div', 'form-actions', ui.button({ label: 'OK', kind: 'primary', onclick: () => { s.close(); } }), link) });
  }
  // Asks, and sends only on yes: the answer, or null when he left things as they were. While the answer is on its way the question cannot be left,
  // so "leave" is never said about something that happened. A lost answer ends it too: the caller says so and the screen loads the truth.
  function question(o, send) {
    return new Promise((ok) => {
      let going = null;
      ui.confirm(Object.assign({ stay: true }, o, {
        onclose: () => ok(going),
        onyes: async () => {
          going = Promise.resolve().then(send);
          try { await going; } catch (e) { if (e.code !== 'not_confirmed') { going = null; throw e; } }
        }
      }));
    });
  }
  // Runs `send(false)`. When that would let outreach start writing again he decides. first() runs just before the question opens.
  async function withRestart(p, send, stay, yes, first) {
    try { return await send(false); } catch (e) {
      if (e.code !== 'restart_followups') throw e;
      if (first) first();
      return question({
        title: 'Start the follow-ups again?', no: stay, yes,
        text: 'This puts ' + nameOf(p) + ' back among the people who have not answered. Outreach would then write to them again by itself.'
      }, () => send(true));
    }
  }
  // Something about this person has changed: an older Undo would be wrong now, and whatever screen is open shows the new state.
  // The whole record behind a line of Today or of the reminders: { client_id, prospect_id } -> the client when there is one, else the prospect.
  const recordOf = (x) => (x.client_id ? AC.call('ac_client', { p_id: x.client_id }).then((a) => a.client) : AC.call('ac_prospect', { p_id: x.prospect_id }).then((a) => a.prospect));
  function wrote(id) { ui.dropUndo(id); ui.refresh(); }

  /* ---------- moving ---------- */

  const callMove = (id, step, p) => AC.call('ac_move_prospect', { p_id: id, p_step: step, p });
  // Puts back exactly what the move wrote, or nothing at all: the database does it, and gives `undo` only when it can.
  async function undoMove(now, undo) {
    try {
      const r = await withRestart(now, (ok) => AC.call('ac_undo_move', { p_id: now.id, p: Object.assign({ event_id: undo.event_id }, ok ? { restart_ok: true } : null) }), 'Leave them at ' + stepWord(now.step), 'Undo and start follow-ups', ui.hideToast);
      if (r) wrote(now.id);
      return !!r;
    } catch (e) { ui.hideToast(); explain(e, now); ui.refresh(); return false; }
  }
  function moved(was, answer) {
    const now = answer.prospect, undo = answer.undo, same = was.step === now.step;
    wrote(now.id);
    if (!same) { ui.toast('Moved ' + nameOf(now) + ' to ' + stepWord(now.step) + (was.group === 'pipeline' ? '' : '. You look after them now, not outreach.'), undo ? { undo: () => undoMove(now, undo), about: now.id } : null); return; }
    const call = was.call_date !== now.call_date, why = was.outcome_reason !== now.outcome_reason || was.lost_note !== now.lost_note;
    // Another day for the call can be taken back too: the day it was, also one that has gone.
    const undoDay = async () => {
      const is = (await AC.call('ac_prospect', { p_id: now.id })).prospect;
      if (is.step !== now.step || is.call_date !== now.call_date) { wrote(now.id); throw AC.acError('cannot_undo', { words: 'The call was changed somewhere else since then, so nothing was undone.' }); }
      await callMove(now.id, now.step, { call_date: was.call_date });
      wrote(now.id);
    };
    ui.toast(call ? 'Call with ' + nameOf(now) + ' moved to ' + L.fmtDay(now.call_date, AC.today()) : why ? 'Reason changed' : nameOf(now) + ' is already at ' + stepWord(now.step), call && was.call_date ? { undo: undoDay, about: now.id } : null);
  }
  // What a step asks for, in the Move sheet and while logging a contact: { title, save, fields }
  const NEEDS = {
    lost: (was) => ({
      title: 'Why did ' + nameOf(was) + ' not go ahead?', save: 'Move to Lost',
      fields: [{ name: 'reason', type: 'choice', label: 'Main reason', required: true, requiredWords: 'Pick the main reason.', options: L.choices('lost_reason'), value: was.step === 'lost' ? was.outcome_reason : null },
        { name: 'reason_note', type: 'textarea', rows: 3, label: 'Anything worth remembering', value: was.step === 'lost' ? was.lost_note : null }]
    }),
    call_booked: (was) => ({
      title: 'When is the call with ' + nameOf(was) + '?', save: 'Move to Call booked',
      fields: [{ name: 'call_date', type: 'date', label: 'Day of the call', required: true, minDate: AC.today(), value: was.call_date && was.call_date >= AC.today() ? was.call_date : null }]
    })
  };
  const takeOver = (was, send) => question({
    title: 'Take them over from outreach?', no: 'Leave them with outreach', yes: 'Take them over', busy: 'Moving…',
    text: 'Outreach is preparing a message to ' + nameOf(was) + '. If you move them, outreach never writes to them, and you look after them from now on. This cannot be undone: the CRM cannot hand them back.'
  }, send);
  const moving = new Set();   // one move at a time for each prospect, however often he presses or drops

  // over() closes the list of steps, which shows "Moving…" until then: just before anything else is asked or said.
  async function move(row, step, over = () => {}) {
    if (moving.has(row.id)) { ui.toast('Still moving ' + nameOf(row) + '. Wait a moment.'); over(); return; }
    moving.add(row.id);
    try {
      // The record as it is right now: somebody (or outreach) may have moved them since this screen was loaded.
      const now = await AC.call('ac_prospect', { p_id: row.id }).catch((e) => { throw e.code === 'no_connection' ? AC.acError('offline') : e; }), was = now.prospect;
      const stay = 'Leave them at ' + stepWord(was.step), send = () => withRestart(was, (ok) => callMove(row.id, step, ok ? { restart_ok: true } : {}), stay, 'Move and start follow-ups', over);
      const no = (code) => { over(); explain({ code }, was); };
      if (was.client_id) { no('has_client'); return; }
      if (was.locked_why === 'asked_to_stop') { no('asked_to_stop'); return; }
      if (step === 'won') { over(); AC.clients.make(was, null, now.removed_client); return; }
      if (was.step === step && !NEEDS[step]) { over(); ui.toast(nameOf(was) + ' is already at ' + stepWord(step)); ui.refresh(); return; }
      let answer = null;
      if (withOutreach(was)) {
        over();
        answer = await takeOver(was, NEEDS[step] ? () => true : send);
        if (!answer) return;
      }
      if (NEEDS[step]) { over(); ask(was, step); return; }
      answer = answer || await send();
      over();
      if (answer) moved(was, answer);
    } catch (e) {
      over();
      explain(e, row);
      if (e.code === 'not_found') ui.refresh();
    } finally { moving.delete(row.id); }
  }
  function ask(was, step) {
    const need = NEEDS[step](was);
    let s = null;
    const form = ui.form({
      fields: need.fields, save: need.save, busy: 'Moving…', cancel: () => { s.tryClose(); },
      onsave: (v) => callMove(was.id, step, v), ondone: (answer) => { s.close(); moved(was, answer); }
    });
    s = ui.sheet({ title: need.title, form });
  }
  // One press picks one of a few. onpick(value, over): over() closes the list, which shows "Saving…" until then.
  // An option may also be an act (see draw): then it does its own thing, and a link stays a real link. first: true = the focus starts on the first option.
  function pickList(o) {
    let s = null, busy = false;
    const born = Date.now(), early = () => Date.now() - born < 500;   // it opens under his finger: the second press of a double press is not meant for what stands there now
    const over = () => { s.close(); }, isNow = (c) => !c.run && !isLink(c) && c.value === o.now;
    const words = (c) => [h('span', 'pick-name btn-label', c.label), (isNow(c) || c.hint) && h('span', 'hint', isNow(c) ? 'Now' : c.mail ? mailWords(c.hint) : c.hint)];
    const press = (c, b) => {
      if (busy || early()) return;
      if (c.run && !c.busyLabel) { over(); new Promise((ok) => { ok(c.run(over)); }).catch((e) => { ui.toast(ui.wordsOf(e)); }); return; }
      busy = true;
      ui.setBusy(b, true, c.busyLabel || o.busy || 'Saving…');
      if (c.run) Promise.resolve().then(() => c.run(over)).then(over, (e) => { over(); ui.toast(ui.wordsOf(e)); }); else o.onpick(c.value, over);
    };
    const cls = (c) => 'pick-step' + (c.danger ? ' is-danger' : '');
    const pick = (c) => h('li', null, isLink(c) ? link(c, cls(c), words(c), (ev) => { if (busy || early()) ev.preventDefault(); else setTimeout(over, 0); }) :
      h('button', { type: 'button', id: c.id, class: cls(c), 'aria-current': isNow(c) ? 'step' : null, 'aria-label': c.about ? c.label + ': ' + c.about : null, onclick: (ev) => { press(c, ev.currentTarget); } }, words(c)));
    const list = h('ul', 'rows', o.options.map(pick));
    list.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.repeat) { ev.preventDefault(); return; }   // still held down from opening it
      const all = [...list.querySelectorAll('a, button')], at = all.indexOf(ev.target);
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[ev.key];
      if (to === undefined) return;
      ev.preventDefault();
      all[Math.max(0, Math.min(to, all.length - 1))].focus();
    });
    s = ui.sheet({ title: o.title, body: list, focus: list.querySelector('[aria-current="step"]') || (o.first && list.querySelector('a, button')), busy: () => busy });
  }

  /* ---------- the acts of one line: a main one, a second one, then More ---------- */

  /* An act = { id, label, about (what a screen reader hears after the label), kind, icon, opens (it opens a sheet), hint (said in More only),
       run(over)     what a press does. With busyLabel it gives a promise and is busy until that ends. over() closes More: called just before a sheet of its own opens
       tel, mail or out   instead of run: a real link to a phone number, an address, or a page outside (in a new tab)
       name          what a screen reader hears of a link on the line, instead of the label
       stays: true   never goes behind More (Stop for good, Done, How did it go?)
       danger: true  in red words, and always the last one in More
       draw()        how it looks on the line, when that is special } */
  const isLink = (c) => !!(c.tel || c.mail || c.out);
  const works = (c) => !!c && !!(c.run || L.telHref(c.tel) || L.mailHref(c.mail) || L.safeUrl(c.out));
  // The same rules as everywhere: only an address the page allows, and a press right after the screen was drawn anew is not meant for this line.
  function link(c, cls, kids, then) {
    const p = { class: cls, 'aria-label': c.name };
    const a = c.tel ? h('a', Object.assign({ href: L.telHref(c.tel) }, p), kids) : c.mail ? h('a', Object.assign({ href: L.mailHref(c.mail) }, p), kids) : ui.outLink(c.out, kids, cls);
    if (c.out && c.name) a.setAttribute('aria-label', c.name + ' (opens a new tab)');
    if (c.id) a.setAttribute('id', c.id);
    a.addEventListener('click', (ev) => { if (!c.out && !ui.settled()) ev.preventDefault(); else if (then) then(ev); });
    return a;
  }
  const kindOf = (c) => (c.kind || 'quiet') + (c.danger ? ' is-danger' : '') + (c.label.length > 13 ? ' is-long' : '');   // is-long = gives way first where a line is too narrow (styles.css, .day-acts)
  // big = as large as the buttons on top of a record
  function draw(c, big) {
    if (c.draw) return c.draw();
    if (isLink(c)) return link(c, 'btn ' + (big ? '' : 'small ') + kindOf(c), [c.icon && icon(c.icon, 18), h('span', 'btn-label', c.label)]);
    const b = ui.button({ id: c.id, label: c.label, kind: kindOf(c), icon: c.icon, small: !big, opens: c.opens, busyLabel: c.busyLabel, onclick: () => c.run(() => {}) });
    if (c.about) b.setAttribute('aria-label', c.label + ': ' + c.about);
    return b;
  }
  // The button "More" with the acts in a list; one act alone stands there itself, and none gives nothing. o = { id, name: of whom, options: [act], big, always: More even for one }
  function more(o) {
    const all = o.options.filter(works), list = all.filter((c) => !c.danger).concat(all.filter((c) => c.danger));
    if (list.length < (o.always ? 1 : 2)) return list.length ? draw(list[0], o.big) : null;
    const b = ui.button({ id: o.id, label: 'More', kind: o.big ? 'plain' : 'quiet', small: !o.big, opens: true, onclick: () => { pickList({ title: 'More for ' + o.name, options: list, first: true }); } });
    b.setAttribute('aria-label', 'More for ' + o.name);
    return b;
  }
  // The first two stand on the line (one that stays takes a place before the others), in the order given; the rest goes behind More.
  function onLine(acts, o) {
    const all = acts.filter(works);
    let free = Math.max(0, 2 - all.filter((c) => c.stays).length);
    const here = all.filter((c) => c.stays || free-- > 0);
    return here.map((c) => draw(c)).concat(more({ id: o.id, name: o.name, options: all.filter((c) => !here.includes(c)) }) || []);
  }
  function pickStep(row) {
    pickList({
      title: 'Change step of ' + nameOf(row), now: row.step, busy: 'Moving…', options: L.choices('step').map((c) => Object.assign(c, { hint: c.value === 'won' && 'Makes the client record' })),
      onpick: (step, over) => { move(row, step, over); }
    });
  }

  /* ---------- adding and editing ---------- */

  const line = (name, more) => Object.assign({ name }, more);
  // The boxes of a prospect, in the order he would fill them. `p` = the record, or null for a new one.
  function boxes(p) {
    const v = p || { source: 'warm', step: 'new' }, isNew = !p;
    const locked = (p && p.locked) || [];
    const list = [
      line('business', { required: true, full: true, requiredWords: 'Enter the name of the business.' }), line('contact_name'), line('phone', { type: 'tel' }), line('direct_email', { type: 'email' }), line('city'),
      line('category', { suggest: known.categories }), line('source', { type: 'select', required: true, options: L.choices('source') }),
      line('referrer_name', { when: (r) => r.source === 'referral' }), line('referral_date', { type: 'date', when: (r) => r.source === 'referral' }),
      isNew && line('step', { type: 'select', required: true, options: L.choices('step', OPEN) }),
      line('call_date', { type: 'date', required: true, when: (r) => ['call_booked', 'call_done'].includes(isNew ? r.step : p.step) }),
      line('notes', { type: 'textarea', rows: 2, hint: 'Only you see these.' }),
      line('role', { more: isNew }), line('website', { type: 'website', more: isNew }), line('instagram', { type: 'instagram', more: isNew }), line('province', { type: 'select', options: PROVINCES, more: isNew }),
      line('monthly_value', { type: 'money', more: isNew }), line('setup_value', { type: 'money', more: isNew })
    ].filter(Boolean);
    return list.map((f) => {
      const value = v[f.name];
      const shown = f.name === 'source' ? L.word('source', value) : f.type === 'tel' ? L.fmtPhone(value) : f.type === 'date' ? L.fmtDay(value) : null;
      const extra = f.type === 'select' && value && !f.options.some((o) => o.value === value) ? { options: f.options.concat({ value, label: value }) } : null;
      return Object.assign(f, { value: f.type === 'tel' && value ? L.fmtPhone(value) : value, locked: locked.includes(f.name), shown: shown || null }, extra);
    });
  }
  /* However often he presses, it is one new record: the sheet keeps one id for as long as it is open (memory.id). When an answer was lost, the record may be there after all, and comes back as it was first sent:
     whatever he corrected since is put right with fix(out, the keys that differ). memory.tries = everything that went out and may be what is there. */
  const oneId = () => ({ id: window.crypto.randomUUID(), tries: [] });
  // After a lost answer another name can be a corrected one or another business: that decides whether the first record is changed or a second one made. Anything that still is the same settles it.
  const sameOne = (a, b) => a.business === undefined || L.sameName(a.business, b.business) || ['phone', 'email', 'direct_email', 'website', 'instagram'].some((k) => a[k] && a[k] === b[k]);
  const another = (was, p, what) => new Promise((ok) => {
    let answer = null, s = null;
    const say = (label, v, kind) => ui.button({ label, kind, onclick: () => { answer = v; s.close(); } });
    s = ui.sheet({ title: 'Is ' + quoted(p.business) + ' another business?', onclose: () => { ok(answer); },
      text: 'We could not confirm that ' + quoted(was.business) + ' was saved, so it may be there already. If this is another business, look for the first one in ' + (what === 'client' ? 'Clients' : 'Prospects') + ' afterwards.',
      body: h('div', 'form-actions', say('Another business: add it too', 'new', 'primary'), say('The same one: I corrected the name', 'same', 'plain'), say('Go back', null, 'quiet')) });
  });
  async function onlyOne(form, name, args, p, what, fix) {
    const m = form.memory, before = m.tries[m.tries.length - 1];
    if (before && !sameOne(before, p)) {
      const it = await another(before, p, what);
      if (!it) throw AC.acError('failed', { words: 'Nothing more was saved. Press the button again when you know which one it is.' });
      if (it === 'new') Object.assign(m, oneId());
    }
    const same = (a, b) => (a === undefined ? null : a) === (b === undefined ? null : b);
    const lost = (e) => { if (e.code === 'not_confirmed') { m.tries.push(p); e.words = 'We could not confirm that this was saved. Press the button again: it makes no second ' + what + ', also when you correct something first.'; } throw e; };
    const out = await AC.call(name, Object.assign({}, args, { p: Object.assign({ request_id: m.id }, p) })).catch(lost);
    const keys = [...new Set(m.tries.concat(p).flatMap((x) => Object.keys(x)))].filter((k) => m.tries.some((x) => !same(x[k], p[k])));
    if (!keys.length) return out;
    m.tries.push(p);   // a part of it may be saved even when the rest is refused
    return fix(out, Object.fromEntries(keys.map((k) => [k, k in p ? p[k] : null]))).catch(lost);
  }
  // The step goes first, by its own way: with the day of the call where there is one.
  async function correct(out, fix) {
    const p_id = out.prospect.id, now = Object.assign({}, fix), dated = ['call_booked', 'call_done'].includes(fix.step);
    if (fix.step) {
      out = await AC.call('ac_move_prospect', { p_id, p_step: fix.step, p: dated && fix.call_date ? { call_date: fix.call_date } : {} });
      if (dated) delete now.call_date;
    }
    delete now.step;
    if ('notes' in now) now.was = { notes: out.prospect.notes };
    return Object.keys(now).length ? AC.call('ac_edit_prospect', { p_id, p: now }) : out;
  }
  function addProspect() {
    let s = null;
    const form = ui.form({
      class: 'two', draft: 'add', memory: oneId(), lostWords: 'We could not confirm that this was saved. Look in Prospects before you enter it again.', fields: boxes(null), save: 'Add prospect', busy: 'Adding…', cancel: () => { s.tryClose(); },
      onsave: (v) => { const p = {}; Object.keys(v).forEach((k) => { if (v[k] !== null) p[k] = v[k]; }); return onlyOne(form, 'ac_add_prospect', {}, p, 'prospect', correct).catch(async (e) => { await likeClient(e, p, 'add'); throw e.code === 'asked_to_stop' ? Object.assign(e, { words: L.ERRORS.on_stop_list }) : e; }); },
      ondone: (a) => { s.close(); ui.go('prospect/' + a.prospect.id); ui.toast('Added ' + nameOf(a.prospect)); }
    });
    s = ui.sheet({ title: 'Add a prospect', text: form.before, wide: true, form });
  }
  // Why some boxes are locked, in one line above them, before he types anything.
  function lockWords(p) {
    if (!p.locked.length) return '';
    if (p.locked_why === 'asked_to_stop') return 'They asked us to stop, so the locked details stay as they are for good. Changing them could let a message through.';
    return p.locked.includes('business') ? 'Outreach is preparing a message with the locked details. To change these, move them to another step first. Outreach then stops, and you look after them.' : L.OWNS_ERRORS.source;
  }
  // Something he typed is on the stop list: say what, and give him the button for when it is theirs.
  function refused(e, p, v, stopThem) {
    if (e.code !== 'asked_to_stop' || p.locked_why === 'asked_to_stop') return e;
    const others = ['business', 'city', 'phone', 'website', 'instagram'].some((k) => k in v);
    e.words = (others ? 'Someone with what you typed asked us to stop, so it cannot be saved here.' : 'This address asked us to stop.') + ' If it is theirs, press They asked us to stop.';
    e.offer = ui.button({ label: 'They asked us to stop', opens: true, onclick: stopThem });
    return e;
  }
  /* A long text (notes) that was changed on another device while he was writing. Both texts are shown; he joins them or picks one, and nothing he typed is lost before that.
     The form keeps the text it opened with in memory.was and sends it along (seen); read() gives the text as it is now. */
  const seen = (form, v, key) => (key in v ? { was: { [key]: form.memory.was } } : null);
  async function bothTexts(e, form, key, read) {
    if (e.code !== 'changed_elsewhere') return;
    let now = null;
    try { now = (await read()) || ''; } catch (e2) { return; }   // then he reads why it was not saved, and can press Save again
    const take = (text, save) => { if (form.busy()) return; form.memory.was = now || null; form.setFormError(''); if (text !== null) form.set(key, text); if (save) form.send(); else form.focus(key); };
    const mine = L.cleanText(form.raw()[key], true), one = (title, text) => h('div', null, h('h3', 'small-h', title), h('p', 'said', text || 'Nothing'));
    e.field = null;
    e.words = 'This text was changed on another device since you opened it. Nothing is saved yet: pick what to keep.';
    e.offer = h('div', 'both', one('What is there now', now), one('What you typed', mine), h('div', 'form-actions',
      now && mine && ui.button({ label: 'Put both in the box', onclick: () => { take(now + '\n\n' + form.raw()[key], false); } }),
      ui.button({ label: 'Save what I typed', onclick: () => { take(null, true); } }), ui.button({ label: 'Keep what is there now', onclick: () => { take(now, true); } })));
  }
  function edit(p, first) {   // first = the box to start in
    let s = null, left = false;
    const form = ui.form({
      class: 'two', edit: true, draft: 'edit:' + p.id, memory: { was: p.notes }, fields: boxes(p), save: 'Save changes', cancel: () => { s.tryClose(); },
      onsave: async (v) => {
        if (!Object.keys(v).length) return null;
        const all = Object.assign({}, v, seen(form, v, 'notes'));
        const out = await withRestart(p, (ok) => AC.call('ac_edit_prospect', { p_id: p.id, p: ok ? Object.assign({ restart_ok: true }, all) : all }), 'Do not save', 'Save and start follow-ups')
          .catch(async (e) => { await bothTexts(e, form, 'notes', async () => (await AC.call('ac_prospect', { p_id: p.id })).prospect.notes); await likeClient(e, Object.assign({}, p, v, 'website' in v ? { domain: null } : null), 'edit'); throw refused(e, p, v, () => { stop(p, () => { form.saved(); s.close(); }); }); });
        left = !out;
        if (left) throw AC.acError('restart_followups', { words: 'Nothing was changed.' });
        return out;
      },
      ondone: (out) => { s.close(); if (out) { wrote(p.id); ui.toast('Saved'); } }
    });
    s = ui.sheet({ title: 'Change details', text: [form.before, lockWords(p)].filter(Boolean).join(' '), wide: true, form, focus: first });
  }

  /* ---------- stop, and reply dealt with ---------- */

  function stop(p, after) {   // after = what else to do once it is done
    ui.confirm({
      stay: true, title: 'Never contact ' + nameOf(p) + ' again?', no: 'Go back', yes: 'Yes, they asked us to stop', busy: 'Stopping…',
      text: 'This is for good and cannot be undone. They move to Not interested, outreach never writes to them again, and their name, phone, email, website and Instagram go on the stop list.',
      onyes: async () => { await AC.call('ac_stop_prospect', { p_id: p.id }); setTimeout(() => { if (after) after(); wrote(p.id); ui.toast('Nobody will contact ' + nameOf(p) + ' again'); }, 0); }
    });
  }
  async function dealtWith(p, yes) {
    await AC.call('ac_reply_dealt_with', { p_prospect_id: p.id, p_done: yes });
    wrote(p.id);
    if (yes) ui.toast('Dealt with: ' + nameOf(p), { undo: () => dealtWith(p, false), about: p.id });
  }

  AC.addProspect = addProspect;
  AC.tools = { sameAs, wayOut, likeClient, stoppedBefore, STOPPED_BEFORE, onlyOne, oneId, OPEN, known, nameOf, stepTag, marks, nextWords, monthly, setup, lastWords, lone, dated, askedStop, mailWords, explain, move, pickStep, edit, seen, bothTexts, stop, dealtWith, lockWords, withOutreach, withRestart, takeOver, wrote, recordOf, NEEDS, PROVINCES, pickList, draw, more, onLine, quote, fact, facts, card, day, cell, noCell, moveIcon: () => icon('move', 18) };
})(window.AC);
