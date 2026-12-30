/* The eight onboarding steps, wherever they show.
     AC.steps.card(c, steps, ctx, foot)   the card on the client page: the next step with its tick, "All 8 steps" shows every one; one press ticks or unticks a step, "Details" has the day, the name, a note and "Not needed"
     AC.steps.next(c, steps, kept, o)     how far they are and the next step with its tick, the same on the client page and on Onboarding
     AC.steps.tick(c, s)            does it, says so, with Undo; c needs id and business, s = one step as ac_client gives it
     AC.steps.waited(c)             how long nothing has moved: { text, late }; c needs days_since_last_step and steps (or, a line of Today, nothing_done and next_step)
     AC.steps.allBehind(steps)      no step of these is open any more, what he ticked here since they were loaded counted in
     AC.steps.agreed(id, day)       ticks "Agreement signed" after a client was made; gives 'done', 'open' (it could not) or 'unknown'
   Every write says what this device last saw (was), so nothing somebody else did since is wiped; and after a lost answer the steps are read again before anything is said.
   "Kevin approved go-live" is his alone: the database takes it from nobody else, and the page says so. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, { h, button } = ui;
  const known = new WeakMap();   // a step as it was loaded -> its state after a change made here, for a client whose row is gone by the next load
  const allBehind = (steps) => steps.every((s) => (known.get(s) || s.state) !== 'open');
  const save = (id, key, p) => AC.call('ac_set_step', { p_client_id: id, p_key: key, p });

  const DONE = ['state', 'done_on', 'done_by'];
  const usual = (s) => (s.key === 'built' ? 'Claude' : 'Kevin');
  const only = (s, keys) => Object.fromEntries(keys.map((k) => [k, s[k] === undefined ? null : s[k]]));
  const inList = (a, key) => a.steps.find((x) => x.key === key);
  const now = async (id, key) => inList(await AC.call('ac_client', { p_id: id }), key);
  // How it stands, in words: "Done, Pat, Sat, Dec 19".
  const stands = (s) => [L.word('step_state', s.state)].concat(s.state === 'done' ? [s.done_by, s.done_on && L.fmtDay(s.done_on, AC.today())] : []).filter(Boolean).join(', ');
  const elsewhere = (s, then) => '\u201c' + s.label + '\u201d was changed somewhere else since you opened this. Now it says: ' + stands(s) + '. ' + then;

  // Saves p over what he saw (s). -> { step: as it is now, ours: false when somebody had done the same before him }. Refused or lost: he hears what is true, and the screen shows it.
  async function put(c, s, p) {
    const was = Object.assign({}, p.was, 'state' in p ? { state: s.state } : null), all = Object.assign({}, p, Object.keys(was).length ? { was } : null);
    let step = null;
    try { step = inList(await save(c.id, s.key, all), s.key); } catch (e) {
      const lost = e.code === 'not_confirmed';
      if (!lost && !(e.code === 'changed_elsewhere' && e.changed !== 'note')) throw e;
      try { step = await now(c.id, s.key); } catch (e2) { throw e; }
      T.wrote(c.id);
      if (!lost) { e.now = step; e.words = elsewhere(step, 'Nothing was changed here.'); throw e; }
      if (Object.keys(p).some((k) => k !== 'was' && (step[k] || null) !== (p[k] || null))) { e.words = 'That was not saved: the answer did not come. \u201c' + s.label + '\u201d still says: ' + stands(step) + '. Try again.'; throw e; }
    }
    // Ticked, but with another day or name than a tick of his would have: it was done before he pressed.
    const ours = p.state !== 'done' || (step.done_on === (p.done_on || AC.today()) && step.done_by === (p.done_by || usual(s)));
    return { step, ours };
  }
  async function change(c, s, p, words) {
    const { step, ours } = await put(c, s, p);
    known.set(s, step.state);
    T.wrote(c.id);
    if (!ours) { ui.toast('\u201c' + s.label + '\u201d was done already: ' + [step.done_by, L.fmtDay(step.done_on, AC.today())].join(', ')); return; }
    // Undo: exactly as it was, also the day and the name; the note only when he changed it. Not when somebody has changed it again since.
    const keys = DONE.concat('note' in p ? 'note' : []);
    const back = async () => {
      try { await save(c.id, s.key, Object.assign(only(s, keys), { was: only(step, keys) })); } catch (e) {
        if (e.code !== 'changed_elsewhere') throw e;
        const is = await now(c.id, s.key).catch(() => null);
        if (is) e.words = e.changed === 'note' ? 'The note of \u201c' + s.label + '\u201d was changed somewhere else since then, so nothing was undone.' : elsewhere(is, 'Nothing was undone.');
        T.wrote(c.id);
        throw e;
      }
      T.wrote(c.id);
    };
    ui.toast(words, { undo: back, about: c.id });
  }
  const tick = (c, s) => (s.state === 'open' ? change(c, s, { state: 'done' }, 'Done: ' + s.label) : change(c, s, { state: 'open' }, 'To do again: ' + s.label));
  // The answer may be lost although it was saved: then the steps say what is true. A press by hand would take the tick away again.
  const agreed = (id, day) => save(id, 'agreement', { state: 'done', done_on: day }).then(() => 'done', () => now(id, 'agreement').then((s) => (s.state === 'done' ? 'done' : 'open'), () => 'unknown'));

  function details(c, s) {
    let sheet = null;
    const done = (r) => r.state === 'done';
    let seen = s;   // the step as he knows it: after "changed somewhere else" the new one, so a second press is his decision
    const form = ui.form({
      edit: true, draft: 'step:' + c.id + s.key, memory: { was: s.note }, save: 'Save changes', cancel: () => { sheet.tryClose(); },
      fields: [
        { name: 'state', type: 'choice', label: 'How it stands', value: s.state, required: true, options: L.choices('step_state') },
        { name: 'done_on', type: 'date', label: 'Done on', value: s.done_on || AC.today(), minDate: '2024-01-01', maxDate: AC.today, when: done },
        !s.owner_only && { name: 'done_by', label: 'Done by', value: s.done_by || usual(s), suggest: ['Kevin', 'Claude', 'Grok Bot'], max: 160, when: done },
        { name: 'note', type: 'textarea', label: 'Note', value: s.note, rows: 2, hint: AC.clients.KEEP_OUT }
      ].filter(Boolean),
      onsave: async (v) => {
        if (!Object.keys(v).length) return;
        try { await change(c, seen, Object.assign({}, v, T.seen(form, v, 'note')), 'Saved: ' + s.label); } catch (e) {
          if (e.now) { seen = Object.assign({}, seen, only(e.now, DONE)); e.field = null; e.words = elsewhere(e.now, 'Nothing is saved yet. If yours is right, press Save changes again.'); } else await T.bothTexts(e, form, 'note', async () => (await now(c.id, s.key)).note);
          throw e;
        }
      },
      ondone: () => { sheet.close(); }
    });
    sheet = ui.sheet({ title: s.label, text: [form.before, s.owner_only && 'Only you can tick this one.'].filter(Boolean).join(' '), form });
  }

  function row(c, s, can, whole, listed) {   // whole = among all of them, with the button Details; listed = on a screen with more than one client
    const pre = listed ? 'ob-' + c.id + '-' : '';
    const bot = s.who === 'grok_bot' && s.done_by !== L.word('who', s.who) && 'ticked by ' + L.word('who', s.who);
    const about = s.state === 'done' ? L.upperFirst([s.done_by, s.done_on && L.fmtDay(s.done_on, AC.today()), bot].filter(Boolean).join(', ')) : s.state === 'not_needed' ? 'Not needed' + (bot ? ', ' + bot : '') : !s.owner_only ? '' : can ? 'Yours alone: nobody else can tick this one.' : 'Cannot be ticked now: they are not a client any more.';
    const box = button({ id: pre + 'step-' + s.key, kind: 'tick', icon: 'check', label: s.label, busyLabel: s.label, onclick: () => tick(c, s) });
    box.setAttribute('role', 'checkbox');
    box.setAttribute('aria-checked', String(s.state === 'done'));
    if (listed) box.setAttribute('aria-label', s.label + ', ' + T.nameOf(c));
    if (!can) box.disabled = true;
    if (about || s.note) box.setAttribute('aria-describedby', pre + 'step-about-' + s.key);
    return h('li', { class: 'step-row is-' + s.state, 'data-row': pre + s.key }, box,
      can && whole && h('button', { type: 'button', id: 'step-more-' + s.key, class: 'btn quiet small', 'aria-haspopup': 'dialog', 'aria-label': 'Details of ' + s.label, onclick: () => { details(c, s); } }, 'Details'),
      (about || s.note) && h('div', { class: 'step-about', id: pre + 'step-about-' + s.key }, about && h('p', null, about), s.note && h('p', 'said', s.note)));
  }
  const STILL = 7;   // from this many days without a step it stands out
  // While nothing is done the days count from the day they signed, or were added.
  function waited(c) {
    const n = c.days_since_last_step, any = c.steps ? c.steps.some((s) => s.state === 'done') : !c.nothing_done, rest = c.steps ? c.steps.filter((s) => s.state === 'open') : [c.next_step].filter(Boolean);
    if (!any && !rest.length) return { late: false, text: 'No step was needed' };
    const text = !any ? (n > 0 ? 'Nothing done for ' + L.plural(n, 'day') : 'Nothing done yet') : n <= 0 ? 'Last step today' : n === 1 ? 'Last step yesterday' : 'No step for ' + n + ' days';
    return { late: n >= STILL, text };
  }
  // Counted by what is left: a step that is not needed was never done.
  const leftWords = (n) => (n ? L.plural(n, 'step') + ' left' : 'All steps done');
  // How far, as eight small marks; the words beside it say the same.
  const marks = (steps) => h('span', { class: 'dots', 'aria-hidden': 'true' }, steps.map((s) => h('span', { class: 'dot is-' + s.state })));
  // How far they are, and the next step with its tick. A step he ticks here stays where it is, ticked, until he leaves or unfolds them (kept): the next one never comes under his finger, and a tick by mistake is taken away in the same place.
  // Both are kept in the order they are done in, and a step is there once. "Next:" is said only when the next one stands right under it. Of a closed client no step is next: all of them are behind the button. o = { open: every step, listed: on a screen with more than one client, so how long nothing moved is said too }
  function next(c, steps, kept, o) {
    const over = c.status === 'closed', left = steps.filter((s) => s.state === 'open').length, first = over ? null : steps.find((s) => s.state === 'open'), w = o.listed && waited(c);
    if (first && !o.open) kept.add(first.key);
    const shown = o.open ? steps : steps.filter((s) => s === first || (kept.has(s.key) && s.state !== 'open'));
    return [h('div', 'far', marks(steps), h('p', null, over && left ? L.plural(left, 'step') + ' not done' : leftWords(left), w && ['. ', h('span', { class: w.late ? 'late' : null }, w.text)], first && !o.open && shown[0] === first && '. Next:')),
      shown.length > 0 && h('ul', 'step-list', shown.map((s) => row(c, s, !c.removed, o.open, o.listed)))];
  }
  // Only the next step is in sight, every one of them is one press away.
  function card(c, steps, ctx, foot) {
    const open = !!ctx.state.steps, kept = ctx.keptSteps || (ctx.keptSteps = new Set());
    const all = button({ id: 'steps-all', label: 'All ' + steps.length + ' steps', kind: 'quiet', small: true, onclick: () => { kept.clear(); ctx.state.steps = !open; ctx.redraw('steps-card'); } });
    all.classList.add('fold');
    all.setAttribute('aria-expanded', String(open));
    const node = T.card('Onboarding', all, next(c, steps, kept, { open }), foot);
    node.setAttribute('id', 'steps-card');
    return node;
  }

  AC.steps = { card, next, tick, agreed, marks, waited, leftWords, allBehind };
})(window.AC);
