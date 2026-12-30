/* The shell: page parts, forms, sheets, toasts, the menu and the router. Screens live in screens/*.js, one file each.

   THE SCREEN INTERFACE (every file in screens/ calls this once)
   AC.screen({
     name: 'prospects', path: 'prospects',   // address after '#/'; 'prospect/:id' puts the id in ctx.params.id
     nav: 'prospects', up: 'prospects',      // which menu item is lit (see NAV); `up` = where Back goes when there is no earlier screen
     title: 'Prospects',                     // heading and tab title: text, or (data, ctx) => text (data is null while loading)
     skeleton: 'list',                       // grey shapes for the first load: 'list' | 'board' | 'record'
     load: (ctx) => AC.call('ac_...', {}),   // optional, READS only; runs again on ctx.refresh() and when the address query changes
     render: (data, ctx) => node,            // builds everything under the heading; give inputs an id so focus and typing survive a redraw
     actions: (data, ctx) => [node],         // optional, buttons beside the heading
     part: 'results',                        // optional, what a refresh without a part swaps (see `part` below)
     wide: true,                             // optional, uses the whole width (the board)
     about: (data, ctx, el) => row           // optional, the prospect or client that keys l and r are about; el = what has the focus. A row that lacks the rest: { load: () => promise of it }
   });  // ctx = { params, query, state (kept while the screen is open), refresh(part), redraw(part), setData(d, part), more(promise, join, part), setQuery({ step: 'lost' }, part) }

   refresh  asks the database again, then draws.        redraw  draws again from the data already here (an opened row, a sort).
   setData  puts new data in place and draws: setData(fresh) or setData((old) => changed). A load still running then starts over: what he asked last wins.
   more     for "Show 50 more": more(AC.call(...), (old, extra) => joined, 'results'). The answer is dropped when he has asked something else meanwhile.
   setQuery changes the filters in the address, without a step for Back, and loads.
   state    is kept for Back and Forward to this place too (in memory only), so a search is still there after looking at one record.
   part     the id of one element inside render's node: only that element is swapped. A search box uses refresh('results'), so the box itself is
            never rebuilt while he types. All do nothing once he has left the screen, so a late timer or answer is harmless.

   RULES
   1. Edit forms live in sheets, never on the screen itself. While a form on the screen holds unsaved text nothing redraws round it.
   2. Refresh in a form's `ondone`, never in `onsave` (the form is still busy then, so the refresh is skipped).
   3. Forms that change a record use edit: true, so only the boxes he touched are checked and sent.
   4. Give a sideways scroller an id and data-keep-scroll, so a redraw leaves it where it was.
   5. Give the lines of a list data-row (one name each, different for every line): when the line he was on goes away, the focus goes to the line that took its place.

   Loading, "did not load, try again", the connection bar, focus, Back, scroll position and keeping old data on a failed refresh are done here.
   Never put search text in the query: it may be a name, and addresses are kept in the browser's history. Use ctx.state.
   Text from people or the database only ever goes in through h(..., text): there is no way to pass HTML, and h() refuses any link that is not
   #/, http(s), mailto or tel. A link made from a record's field goes through outLink, L.telHref, L.mailHref or L.instagramHref. */
(function (root, factory) {
  root.AC = root.AC || {};
  factory(root.AC, root);
})(typeof self !== 'undefined' ? self : this, function (AC, win) {
  'use strict';

  const L = AC.lib;
  const doc = win.document;
  const $ = (id) => doc.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  let ids = 0;
  const newId = (p) => p + '-' + (++ids);

  /* ---------- building blocks ---------- */

  // h('p', 'hint', 'words')   h('a', { class: 'link', href: '#/today' }, 'Today', icon('clock'))   h('button', { onclick: fn }, 'Go')
  const LINK_RE = /^(#\/|https?:\/\/|mailto:|tel:)/i;
  function h(tag, props, ...kids) {
    const n = doc.createElement(tag);
    const p = typeof props === 'string' ? { class: props } : props || {};
    Object.keys(p).forEach((k) => {
      const v = p[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked') n[k] = v;
      else if (k === 'style' || k === 'html') throw new Error('Use a class in styles.css, not ' + k);
      else if (/^(src|srcdoc|srcset|action|formaction|xlink:href)$/i.test(k)) throw new Error('Not allowed here: ' + k);
      else if (k.toLowerCase() === 'href' && !LINK_RE.test(String(v))) throw new Error('Not a link this page allows');
      else n.setAttribute(k, v === true ? '' : k === 'aria-label' ? L.plainText(v) : String(v));
    });
    add(n, kids);
    return n;
  }
  function add(n, kids) {
    kids.forEach((k) => {
      if (k === null || k === undefined || k === false || k === true) return;
      if (Array.isArray(k)) add(n, k);
      else n.appendChild(typeof k === 'object' ? k : doc.createTextNode(L.plainText(k)));
    });
  }

  const ICONS = {
    today: 'M3.5 11 12 4l8.5 7v9h-17z',
    calendar: 'M4 5.5h16V20H4zM4 10h16M8.5 3v4M15.5 3v4', flag: 'M6 21V4h11l-2.5 4 2.5 4H6',
    prospects: 'M4 6h16M4 12h16M4 18h10',
    clients: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.5-3 2.6-4.5 5.5-4.5s5 1.5 5.5 4.5M16 11a2.5 2.5 0 1 0 0-5M17.5 14.7c1.8.4 2.8 1.7 3 4.3',
    onboarding: 'M4 6.5l1.5 1.5L8.5 5M4 15.5l1.5 1.5 3-3M12 7h8M12 16h8',
    more: 'M5 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM19 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
    find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', move: 'M4 12h15M13 6l6 6-6 6', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', filter: 'M4 6h16M7 12h10M10 18h4',
    clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2',
    mail: 'M3.5 6h17v12h-17zM4 6.5l8 6.5 8-6.5', chat: 'M4 5h16v11H9.5L5 20v-4H4z', note: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3', stop: 'M8 3.5h8L20.5 8v8L16 20.5H8L3.5 16V8zM12 8v5M12 16v.1', meet: 'M5 20v-1.5a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4V20M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
    changes: 'M4 12a8 8 0 1 1 2.4 5.7M4 19v-4.5h4.5', download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    dashboard: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    key: 'M8 11.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12.7L19.5 4M16 7.5l3 3', keyboard: 'M3 6.5h18v11H3zM6.5 10h.1M10 10h.1M13.5 10h.1M17 10h.1M8 14h8',
    signout: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10'
  };
  function icon(name, size) {
    const s = doc.createElementNS(SVG, 'svg'), p = doc.createElementNS(SVG, 'path');
    [['viewBox', '0 0 24 24'], ['width', size || 22], ['height', size || 22], ['aria-hidden', 'true'], ['focusable', 'false'], ['class', 'icon']].forEach((a) => s.setAttribute(a[0], a[1]));
    [['d', ICONS[name]], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', 2], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']].forEach((a) => p.setAttribute(a[0], a[1]));
    s.appendChild(p);
    return s;
  }

  // How much, for the eye only: the number itself always stands beside it.
  function bar(n, most) {
    const s = doc.createElementNS(SVG, 'svg'), r = doc.createElementNS(SVG, 'rect');
    [['class', 'bar'], ['aria-hidden', 'true'], ['focusable', 'false']].forEach((a) => s.setAttribute(a[0], a[1]));
    [['width', (most > 0 ? Math.round(n / most * 100) : 0) + '%'], ['height', '100%'], ['rx', 3]].forEach((a) => r.setAttribute(a[0], a[1]));
    s.appendChild(r);
    return s;
  }

  // Busy = says so, ignores more presses, and keeps the keyboard focus (a `disabled` button would lose it).
  function setBusy(btn, on, words) {
    const label = btn.querySelector('.btn-label, .more-label, .row-sub') || btn;
    if (on) {
      btn.setAttribute('aria-disabled', 'true');
      btn.setAttribute('aria-busy', 'true');
      if (words && !btn.plainWords) { btn.plainWords = label.textContent; label.textContent = words; }
    } else {
      btn.removeAttribute('aria-disabled');
      btn.removeAttribute('aria-busy');
      if (btn.plainWords) { label.textContent = btn.plainWords; btn.plainWords = ''; }
    }
  }
  const isBusy = (btn) => btn.getAttribute('aria-disabled') === 'true';

  // button({ label, kind: 'primary' | 'plain' | 'quiet', icon, small, busyLabel, onclick }): when onclick gives a promise the button is busy until it ends,
  // and a failure is shown in a toast.
  function button(o) {
    const b = h('button', { type: o.type || 'button', id: o.id, class: 'btn ' + (o.kind || 'plain') + (o.small ? ' small' : ''), 'aria-haspopup': o.opens ? 'dialog' : null },
      o.icon && icon(o.icon, 20), h('span', 'btn-label', o.label));
    if (o.onclick) {
      b.addEventListener('click', (ev) => {
        if (isBusy(b) || (!settled() && b.closest('[data-row]'))) return;   // data-row = a line of a list that moves up when one is dealt with
        const r = o.onclick(ev);
        if (r && typeof r.then === 'function') {
          setBusy(b, true, o.busyLabel);
          r.then(() => setBusy(b, false), (e) => { setBusy(b, false); toast(wordsOf(e)); });
        }
      });
    }
    return b;
  }
  function wordsOf(e) {
    if (e && e.words) return e.words;
    if (win.console) win.console.error(e);
    return L.ERRORS.failed;
  }
  // A link out of the page. A bad address gives plain text, never a link.
  function outLink(url, text, cls) {
    const u = L.safeUrl(url);
    return u ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer', class: cls || 'link' }, text || L.urlWords(url), h('span', 'sr-only', ' (opens a new tab)')) : h('span', null, text || L.cleanText(url));
  }

  // Nothing here: what it means and what to do next. empty({ title, text, action: node })
  function empty(o) { return h('div', 'empty', h('h2', 'empty-h', o.title), o.text && h('p', null, o.text), o.action); }
  function errorBox(words, retry) {
    return h('div', { class: 'empty load-error', role: 'alert' }, h('h2', 'empty-h', 'This did not load'), h('p', null, words), button({ label: 'Try again', kind: 'primary', onclick: retry }));
  }
  // A record that is not there: trying again does not help, going back to the list does.
  function goneBox(words, up) {
    const to = NAV.find((n) => n.name === up);
    return h('div', { class: 'empty load-error', role: 'alert' }, h('h2', 'empty-h', 'Not here any more'), h('p', null, words), h('a', { class: 'btn primary', href: '#/' + to.name }, 'Go to ' + to.label));
  }
  function skeleton(kind) {
    const bar = (c) => h('span', 'sk ' + c);
    const row = () => h('div', 'sk-row', bar('w40'), bar('w70'));
    const box = kind === 'board' ? h('div', 'sk-board', [1, 2, 3, 4].map(() => h('div', 'sk-col', bar('w40'), row(), row())))
      : kind === 'record' ? h('div', 'sk-list', bar('w40 tall'), bar('w70'), row(), row(), row())
        : h('div', 'sk-list', [1, 2, 3, 4, 5].map(row));
    box.setAttribute('aria-hidden', 'true');
    return h('div', null, h('p', { class: 'sr-only', role: 'status' }, 'Loading'), box);
  }
  function say(text) { const n = $('say'); n.textContent = ''; setTimeout(() => { n.textContent = text; }, 50); }

  /* ---------- toast ---------- */

  let toastTimer = null, undoNow = null, undoAbout = null, pointed = false;
  // An open sheet covers and switches off everything outside it, so the messages move into the top sheet and back out again.
  function placeMessages() {
    const host = sheets.length ? sheets[sheets.length - 1].el.querySelector('.sheet-head') : doc.body;   // in the window it stands above the sheet, so no box moves (styles.css)
    ['toast', 'say'].forEach((id) => { const n = $(id); if (n.parentNode !== host) host.appendChild(n); });
  }
  function hideToast() {
    const box = $('toast');
    clearTimeout(toastTimer);
    undoNow = undoAbout = null;
    pointed = false;
    if (box.contains(doc.activeElement)) { if (sheets.length) sheets[sheets.length - 1].el.querySelector('h2').focus(); else focusHeading(); }
    $('toast-text').textContent = '';
    $('toast-more').textContent = '';
    $('toast-undo').replaceChildren();
    box.classList.remove('is-on');
  }
  // The record changed again: an Undo of what was done to it before would be wrong now. about = its id
  function dropUndo(about) { if (undoNow && undoAbout === about) hideToast(); }
  // toast('Moved to Lost', { undo: () => promise, about: id })  An undo that ends with false did nothing, so nothing is said. Stays longer with Undo, and as long as it is pointed at or focused.
  // A plain message that comes while an Undo is showing is added above it, so the Undo is not lost. Nothing shows on the sign-in screen.
  // toast(text, { undo: () => promise, about, link: { href, text }, act: { text, run } })   act = a next step he may take from there
  function toast(text, o) {
    if (!cur) return;
    const box = $('toast');
    const undo = o && o.undo;
    const arm = () => { clearTimeout(toastTimer); if (!pointed && !box.contains(doc.activeElement)) toastTimer = setTimeout(hideToast, undoNow ? 12000 : 6000); };
    say(text);
    if (undoNow && !undo) { $('toast-more').textContent = text; box.classList.add('has-more'); arm(); return; }
    const press = () => {
      if (undoNow !== press) return;
      hideToast();
      toast('Undoing…');
      Promise.resolve().then(undo).then((r) => { if (r !== false) toast('Undone'); else if ($('toast-text').textContent === 'Undoing…') hideToast(); }, (e) => toast(wordsOf(e)));
    };
    undoNow = undo ? press : null;
    undoAbout = (undo && o.about) || null;
    $('toast-text').textContent = text;
    $('toast-more').textContent = '';
    box.classList.remove('has-more');
    box.classList.toggle('has-link', !!(o && (o.link || o.act)));
    $('toast-undo').replaceChildren(...[o && o.link && h('a', { class: 'toast-btn', href: o.link.href, onclick: hideToast }, o.link.text), o && o.act && h('button', { type: 'button', class: 'toast-btn', onclick: () => { hideToast(); o.act.run(); } }, o.act.text), undo && h('button', { type: 'button', class: 'toast-btn', onclick: press }, 'Undo')].filter(Boolean));
    box.classList.add('is-on');
    box.onpointerenter = () => { pointed = true; clearTimeout(toastTimer); };
    box.onpointerleave = () => { pointed = false; arm(); };
    box.onfocusin = () => clearTimeout(toastTimer);
    box.onfocusout = () => setTimeout(() => { if (box.classList.contains('is-on')) arm(); }, 0);
    arm();
  }

  /* ---------- forms ---------- */

  const forms = new Set();
  const drafts = new Map();   // name of a form -> the boxes he had changed
  // A form that was on the page and is gone is forgotten; one that is not on the page yet is kept.
  const liveForms = () => { forms.forEach((f) => { if (f.el.isConnected) f.shown = true; else if (f.shown) forms.delete(f); }); return [...forms]; };
  const unsavedForm = () => liveForms().find((f) => f.dirty()) || null;

  /* form({
       fields: [{ name, type, label, hint, required, value, options: [{ value, label }], autocomplete, placeholder, max, minDate, maxDate (or a function that gives it),
                  locked: true (shown, not editable, never sent), when: (typed) => bool (shown and sent only then), more: true (under "More details"), fold: true (behind one line in the place of the first such box, see folded),
                  suggest: ['...'] (a list to pick from while typing), full: true (the whole width of a two-column form) }],
       class: 'two' (two columns where there is room), save: 'Save prospect', busy: 'Saving…', cancel: fn, onsave: (values, form) => promise, ondone: fn, neverAsk: true for sign-in,
       lostWords: what the question on closing says after an answer that never came (it may have been saved),
       edit: true for a record that exists: only the boxes he touched are checked, and onsave gets only those,
       draft: 'log:' + id: what was typed and not saved comes back the next time a form with this name opens (in memory only, never on this device);
              `restored` is then true, and `before` the words that say so. It goes away when he saves, or throws it away himself
       folded: (typed) => words   what the boxes with fold: true say now, on the line they stand behind; it opens by itself when one of them needs him
       quick: { before: 'due_on', label: 'When', options: [{ label, hint, value }] }   buttons that fill that box and save, in one press; focus('quick') goes to the first
       extra: a button that stands apart at the end of the form,
       memory: {} kept together with that text: what a second try needs to be the same try (form.memory)
     }) -> { el, values(), changes(), raw(), dirty(), saved(), look() (after `when` changed its mind), restored, setError(name, words), setFormError(words), focus(name), clear(name) }
     Ctrl or Cmd + Enter in a textarea saves.
     types: text (default), textarea, email, tel, website, instagram, money, whole, date, time, password, select, choice (radio row), check.
     A refusal from the database lands on its field; typed text always stays. When onsave throws an error with `offer` (a button), it stands under the words. */
  function form(o) {
    const parts = {};
    const err = h('div', { class: 'form-error', role: 'alert' });
    const el = h('form', { class: 'form ' + (o.class || ''), novalidate: true });

    const saveBtn = button({ label: o.save || 'Save', kind: 'primary', type: 'submit' });
    const raw = () => { const r = {}; o.fields.forEach((f) => { if (!f.locked) r[f.name] = parts[f.name].get(); }); return r; };
    const asked = (r) => o.fields.filter((f) => !f.locked && (!f.when || f.when(r)));
    const showWhen = () => { const r = raw(); o.fields.forEach((f) => { if (f.when) parts[f.name].el.hidden = !f.when(r); }); if (tuck) now.textContent = o.folded(r); };
    const rest = o.fields.some((f) => f.more) && h('details', 'more-fields', h('summary', null, 'More details'), h('div', 'form-grid'));
    const now = h('span', 'fold-now'), tuck = o.fields.some((f) => f.fold) && h('details', 'form-fold full', h('summary', null, h('span', 'fold-line', now, ' ', h('span', 'fold-do', 'Change'))), h('div', 'form-grid'));
    const unfold = (name) => [rest, tuck].forEach((d) => { if (d && d.contains(parts[name].el)) d.open = true; });
    let sending = false;

    const open = (name) => o.fields.some((f) => f.name === name && !f.locked) && !parts[name].el.hidden;   // a box he can see and type in
    function setError(name, words) { if (open(name)) { parts[name].setError(words); if (words) unfold(name); } else setFormError(words); }
    function setFormError(words, id, offer) {   // offer = a button for what he can do instead
      err.replaceChildren();
      if (words) add(err, [h('p', null, words), offer, !offer && L.isId(id) && h('a', { class: 'link', href: '#/prospect/' + id, onclick: () => { if (win.location.hash === '#/prospect/' + id && sheets.length) sheets[sheets.length - 1].tryClose(); } }, 'Open that one')]);
    }
    const api = {
      el, setError, setFormError, raw,
      values: () => { const now = raw(); return L.readForm(asked(now), now); },
      // Compared as typed, not as tidied: opening a record that holds "http://www.foo.ca" and changing only the note must not send the website.
      changes: () => { const now = raw(); return L.readForm(asked(now).filter((f) => now[f.name] !== start[f.name]), now); },
      dirty: () => !o.neverAsk && JSON.stringify(raw()) !== JSON.stringify(calm),
      set: (name, v) => { parts[name].set(v); showWhen(); },
      fill: (v) => { Object.keys(v).forEach((k) => { parts[k].set(v[k]); }); showWhen(); calm = raw(); },   // filled in for him: it is saved, but leaving it asks nothing
      send: () => send(),
      saved: () => { start = calm = raw(); api.lost = false; if (o.draft) drafts.delete(o.draft); },
      look: showWhen, restored: false, before: '', memory: o.memory,
      // The form goes away with text in it that he did not throw away (the sign-in ran out, for instance).
      keep: () => { if (!o.draft || !(api.dirty() || api.lost)) return; const now = raw(); drafts.set(o.draft, { typed: Object.fromEntries(Object.keys(now).filter((k) => now[k] !== start[k]).map((k) => [k, now[k]])), lost: api.lost, memory: api.memory }); },
      busy: () => sending,
      lost: false, lostWords: o.lostWords || 'We could not confirm that this was saved. Look for it before you enter it again.',
      clear: (name) => parts[name].clear(),
      focus: (name) => {
        const p = parts[name || (o.fields.find((f) => !f.locked) || { name: '' }).name];
        if (!p) return;
        if (p.el) unfold(name || o.fields.find((f) => !f.locked).name);
        p.focus();
      }
    };
    const grid = h('div', 'form-grid');
    o.fields.forEach((f) => { const p = field(f); parts[f.name] = p; if (o.quick && o.quick.before === f.name) grid.appendChild(quick(o.quick, p)); if (f.fold && !grid.contains(tuck)) grid.appendChild(tuck); (f.more ? rest.querySelector('.form-grid') : f.fold ? tuck.querySelector('.form-grid') : grid).appendChild(p.el); });
    showWhen();
    add(el, [grid, rest, h('div', 'form-foot', err, h('div', 'form-actions', saveBtn, o.cancel && button({ label: o.cancelLabel || 'Cancel', kind: 'quiet', onclick: () => { o.cancel(); } }), o.extra))]);
    let start = raw(), calm = start;   // calm = as he found it
    const kept = o.draft && drafts.get(o.draft);
    if (kept) {
      drafts.delete(o.draft);
      Object.keys(kept.typed).forEach((k) => { if (parts[k]) { parts[k].set(kept.typed[k]); unfold(k); } });
      api.restored = true;
      Object.assign(api, { lost: kept.lost, memory: kept.memory, before: 'This is what you typed before. ' + (kept.lost ? api.lostWords : 'It is not saved yet.') });
      showWhen();
    }

    el.addEventListener('submit', (ev) => { ev.preventDefault(); send(); });
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !ev.isComposing) { ev.preventDefault(); send(); } });
    // One press is the whole answer: the box is filled and the form goes out. The box keeps the day, so a press on Save sends the same again.
    function quick(q, box) {
      const all = q.options.map((op) => h('button', { type: 'button', class: 'btn plain quick-btn', onclick: (ev) => { if (!sending) { box.set(op.value); send(ev.currentTarget); } } }, h('span', 'btn-label', op.label), h('span', 'quick-hint', op.hint)));
      parts.quick = { focus: () => all[0].focus() };
      return h('fieldset', 'field-box full', h('legend', 'field-label', q.label), h('div', 'quick', all));
    }
    function send(by) {
      if (sending) return;
      const pressed = by || saveBtn;
      setFormError('');
      const r = o.edit ? api.changes() : api.values();
      o.fields.forEach((f) => { parts[f.name].setError(r.errors[f.name] || ''); if (r.errors[f.name]) unfold(f.name); });
      if (!r.ok) { api.focus(r.first); return; }
      sending = true;
      setBusy(pressed, true, o.busy || 'Saving…');
      const sent = raw();
      const stop = () => { sending = false; setBusy(pressed, false); };
      Promise.resolve().then(() => o.onsave(r.values, api)).then(
        (out) => { stop(); start = calm = sent; api.lost = false; if (o.draft) drafts.delete(o.draft); if (o.ondone) o.ondone(out); },
        (e) => {
          stop();
          if (e && e.code === 'not_confirmed') api.lost = true;   // and stays so: a later "no" says nothing about the first try
          // A change of something that exists: the form is still open, so there is nothing to look up. Words a form chose itself stay.
          const words = o.edit && e && e.again && e.words === L.ERRORS.not_confirmed ? L.ERRORS.not_confirmed_again.replace('Save', o.save || 'Save') : wordsOf(e);
          if (e && e.field && open(e.field)) { setError(e.field, words); api.focus(e.field); } else setFormError(words, e && e.existing_id, e && e.offer);
        });
    }
    el.addEventListener('input', () => { api.shown = true; showWhen(); });   // typed in, so it was on the page: once gone it is forgotten
    forms.add(api);
    return api;
  }

  function field(f) {
    const id = newId('f-' + f.name);
    const label = f.label || L.fieldWord(f.name);
    const type = f.type || 'text';
    const hint = f.hint && h('p', { class: 'hint', id: id + '-hint' }, f.hint);
    const err = h('p', { class: 'field-error', id: id + '-err', hidden: true });
    const about = [f.hint && id + '-hint', id + '-err'].filter(Boolean).join(' ');
    const start = f.value === null || f.value === undefined ? '' : f.value;
    let input, box, get, focus, inputs;

    if (f.locked) {
      inputs = [];
      box = h('div', 'field-box', h('p', 'field-label', label, h('span', 'need', ' (locked)')), h('p', 'locked-value', icon('lock', 18), h('span', null, f.shown || (start === '' ? 'Empty' : String(start)))));
      get = () => start;
      focus = () => {};
    } else if (type === 'choice') {
      inputs = f.options.map((op, i) => h('input', { type: 'radio', name: id, id: id + '-' + i, value: String(op.value), checked: String(op.value) === String(start), 'aria-describedby': about }));
      box = h('fieldset', { class: 'field-box', id }, h('legend', 'field-label', label, need(f)), hint,
        h('div', 'seg', f.options.map((op, i) => h('label', 'seg-opt', inputs[i], h('span', null, op.label)))), err);
      get = () => { const c = inputs.find((n) => n.checked); return c ? c.value : ''; };
      focus = () => (inputs.find((n) => n.checked) || inputs[0]).focus();
    } else if (type === 'check') {
      input = h('input', { type: 'checkbox', id, checked: start === true, 'aria-describedby': about });
      inputs = [input];
      box = h('div', 'field-box', h('label', 'check', input, h('span', null, label)), hint, err);
      get = () => input.checked;
      focus = () => input.focus();
    } else {
      const p = { id, name: f.name, class: 'field', 'aria-describedby': about, 'aria-required': f.required ? 'true' : null, autocomplete: f.autocomplete || 'off', placeholder: f.placeholder };
      if (type === 'textarea') input = h('textarea', Object.assign(p, { rows: f.rows || 5 }));
      else if (type === 'select') {
        input = h('select', p, (!f.required || start === '') && h('option', { value: '' }, f.none || (f.required ? 'Pick one' : 'Not set')), f.options.map((op) => h('option', { value: String(op.value) }, op.label)));
      } else {
        const html = { email: 'email', tel: 'tel', date: 'date', time: 'time', password: 'password' }[type] || 'text';
        const pad = { money: 'decimal', whole: 'numeric', tel: 'tel', email: 'email', website: 'url' }[type];
        input = h('input', Object.assign(p, { type: html, inputmode: pad, spellcheck: type === 'text' ? null : 'false', autocapitalize: type === 'text' ? null : 'off' }));
      }
      input.value = String(start);
      inputs = [input];
      let holder = input;
      if (f.suggest) { input.setAttribute('list', id + '-list'); holder = h('div', null, input, h('datalist', { id: id + '-list' }, f.suggest.map((v) => h('option', { value: v })))); }
      if (type === 'money') holder = h('div', 'money', h('span', { class: 'money-sign', 'aria-hidden': 'true' }, '$'), input);
      if (type === 'password') {
        const eye = h('button', { type: 'button', class: 'btn quiet small show-pass', onclick: () => {
          const on = input.type === 'password';
          input.type = on ? 'text' : 'password';
          eye.textContent = on ? 'Hide password' : 'Show password';
        } }, 'Show password');
        holder = h('div', null, input, eye);
      }
      box = h('div', 'field-box', h('label', { class: 'field-label', for: id }, label, need(f)), hint, holder, err);
      get = () => input.value;
      focus = () => input.focus();
    }
    function setError(words) {
      err.textContent = words || '';
      err.hidden = !words;
      inputs.forEach((n) => { if (words) n.setAttribute('aria-invalid', 'true'); else n.removeAttribute('aria-invalid'); });
    }
    box.addEventListener('input', () => { if (!err.hidden) setError(''); });   // the message goes as soon as he starts to fix it
    const clear = () => inputs.forEach((n) => { if (type === 'choice' || type === 'check') n.checked = false; else n.value = ''; });
    const set = (v) => inputs.forEach((n) => { if (type === 'choice') n.checked = n.value === v; else if (type === 'check') n.checked = v === true; else n.value = v; });
    if (f.full || type === 'textarea' || type === 'choice') box.classList.add('full');
    return { el: box, get, set, focus, setError, clear };
  }
  const need = (f) => (f.required && !f.quietNeed ? h('span', 'need', ' (needed)') : null);

  /* ---------- sheets: a panel over the page (bottom of a phone, middle of a computer) ---------- */

  const sheets = [];
  // A press on something in a sheet can close it at once, and the second press of a double press then lands on what lay behind: that one goes nowhere (heard before anything else, see wire).
  // Only presses of a finger or a mouse: those of the keyboard and of a screen reader come with no count. Never the message at the foot: its Undo works at once.
  let pressedIn = 0, shut = 0;
  const holdPress = () => { shut = Date.now(); };   // for a screen whose own press moves the page under his finger
  function secondPress(ev) {
    if (!ev.detail) return;
    if (Date.now() - shut < 400 && !ev.target.closest('#toast')) { ev.preventDefault(); ev.stopPropagation(); } else if (ev.target.closest('dialog')) pressedIn = Date.now();
  }
  // A create whose answer was lost is only "the same one again" while its form stays open.
  const forgetSaves = (o) => { if (o.form && !o.locked && AC.api && !sheets.some((s) => s.hasForm)) AC.api.forget(); };
  /* sheet({ title, text, body: node, form, wide, locked, focus, onclose }) -> { el, close() }
     `form` = an object from form(): with typed text in it, closing asks first. `locked` = only the page itself can close it.
     busy: () => true while an answer is on its way: it cannot be left then, or he would read "nothing changed" about something that did. */
  const stillBusy = () => toast('Still saving. Wait a moment.');
  // With its keyboard open an iPhone keeps the page as tall as before and lays the keyboard over the bottom, where the Save button is. The sheet then stands at the top, in what is left.
  function watchKeyboard() {
    const v = win.visualViewport;
    if (v) v.addEventListener('resize', () => { doc.documentElement.classList.toggle('keyboard', win.innerHeight - v.height * v.scale > 150); });
  }
  function sheet(o) {
    const titleId = newId('sheet');
    const opener = doc.activeElement;
    const content = h('div', 'sheet-content', o.text && h('p', 'sheet-text', o.text), o.body, o.form && o.form.el);
    const ask = h('div', { class: 'sheet-ask', hidden: true });
    const x = !o.locked && h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => tryClose() }, icon('close'));
    const el = h('dialog', { class: 'sheet' + (o.wide ? ' wide' : ''), 'aria-labelledby': titleId },
      h('div', 'sheet-body', h('div', 'sheet-head', h('h2', { id: titleId, tabindex: '-1' }, o.title), x), content, ask));
    let open = true;
    const since = Date.now();
    const me = { el, close, tryClose, locked: !!o.locked, busy: () => !!((o.busy && o.busy()) || (o.form && o.form.busy())), hasForm: !!o.form && !o.locked, dirty: () => !!(o.form && (o.form.dirty() || o.form.lost)), askDiscard };

    function close() {
      if (!open) return;
      open = false;
      if (Date.now() - pressedIn < 400) shut = pressedIn;
      if (o.form && o.form.keep) o.form.keep();
      sheets.splice(sheets.indexOf(me), 1);
      placeMessages();
      if (el.open) el.close();
      el.remove();
      forgetSaves(o);
      if (o.onclose) o.onclose();
      const to = opener && (opener.isConnected ? opener : opener.id && $(opener.id));   // a redraw may have made the button anew
      if (to && to !== doc.body) to.focus(); else if (!sheets.length) focusHeading();
    }
    // Typed text is never thrown away without asking. `then` runs only when he chooses to throw it away.
    function askDiscard(then) {
      const keep = button({ label: 'Keep typing', kind: 'primary', onclick: () => { ask.hidden = true; content.hidden = false; o.form.focus(typeof o.focus === 'string' ? o.focus : undefined); } });
      const lost = o.form.lost;
      ask.replaceChildren(h('p', { class: 'sheet-text', role: 'alert' }, lost ? o.form.lostWords : 'What you typed is not saved.'),
        h('div', 'form-actions', keep, button({ label: lost ? 'Close it' : 'Throw it away', onclick: () => { o.form.saved(); close(); if (then) then(); } })));
      content.hidden = true;
      ask.hidden = false;
      keep.focus();
    }
    function tryClose() {
      if (o.locked) return;
      if (me.busy()) { stillBusy(); return; }
      if (me.dirty()) askDiscard(); else close();
    }
    el.addEventListener('cancel', (ev) => { ev.preventDefault(); tryClose(); });
    el.addEventListener('close', () => { if (open && el.isConnected) el.showModal(); });   // the browser may force it shut on a second Esc
    let downOutside = false;
    el.addEventListener('pointerdown', (ev) => { downOutside = ev.target === el; });
    // The second press of a double press on what opened it lands beside it: that closes nothing. The X, Cancel and Escape work at once.
    el.addEventListener('click', (ev) => { if (ev.target === el && downOutside && Date.now() - since >= 500) tryClose(); });
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); tryClose(); return; }
      if (ev.key !== 'Tab') return;
      const stops = [...el.querySelectorAll('a[href], button, input, select, textarea')].filter((n) => !n.disabled && n.getClientRects().length && !(n.type === 'radio' && !n.checked));
      if (!stops.length) return;
      const first = stops[0], last = stops[stops.length - 1], at = doc.activeElement;
      if (ev.shiftKey && (at === first || at === $(titleId))) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && at === last) { ev.preventDefault(); first.focus(); }
    });
    forgetSaves(o);
    doc.body.appendChild(el);
    sheets.push(me);
    placeMessages();
    el.showModal();
    if (o.form) o.form.focus(typeof o.focus === 'string' ? o.focus : undefined); else (o.focus || $(titleId)).focus();
    return me;
  }
  // confirm({ title, text, yes: 'Move back', no: 'Leave it', onyes: () => promise, stay: true })  The answer button names what happens.
  // stay: true = saying no is the safe answer, so that button comes first and is the strong one.
  // While the answer to yes is on its way nothing else can be pressed. When that answer is lost the question goes away: it may have been done.
  // The question opens under his finger: the second press of a double press is not an answer, so Yes takes none for half a second. By then a slower press counts, by finger, mouse or key.
  function confirm(o) {
    let s = null;
    const born = Date.now();
    const err = h('div', { class: 'form-error', role: 'alert' });
    const no = button({ label: o.no || 'Cancel', kind: o.stay ? 'primary' : 'quiet', onclick: () => { s.tryClose(); } });
    const yes = button({ label: o.yes, kind: o.stay ? 'plain' : 'primary', busyLabel: o.busy, onclick: () => { if (Date.now() - born < 500) return undefined; err.replaceChildren(); return Promise.resolve().then(o.onyes).then(() => s.close(), (e) => {
      if (e && e.code === 'not_confirmed') { s.close(); toast(wordsOf(e)); } else add(err, [h('p', null, wordsOf(e))]);
    }); } });
    s = sheet({ title: o.title, text: o.text, body: h('div', null, err, h('div', 'form-actions', o.stay ? [no, yes] : [yes, no])), focus: no, busy: () => isBusy(yes), onclose: o.onclose });
    return s;
  }

  /* ---------- router ---------- */

  const screens = [];
  function screen(def) {
    ['name', 'path', 'nav', 'title', 'render'].forEach((k) => { if (!def[k]) throw new Error('A screen needs ' + k + ': ' + (def.name || '?')); });
    if (screens.some((s) => s.name === def.name || s.path === def.path)) throw new Error('Two screens called ' + def.name);
    screens.push(def);
  }
  const NOWHERE = { name: 'nowhere', path: '', nav: '', up: 'today', title: 'Page not found',
    render: () => empty({ title: 'That link does not go anywhere', text: 'The link may be incomplete, or the record may be gone.', action: h('a', { class: 'btn primary', href: '#/today' }, 'Go to Today') }) };

  // side: in the sidebar of a computer only. The phone's bar has room for five: there such a screen stands under More, More lights up for it, and it gets an arrow back.
  const NAV = [
    { name: 'today', label: 'Today' }, { name: 'calendar', label: 'Calendar' }, { name: 'prospects', label: 'Prospects' }, { name: 'clients', label: 'Clients' },
    { name: 'onboarding', label: 'Onboarding', side: true }, { name: 'dashboard', label: 'Dashboard', side: true }, { name: 'more', label: 'More' }
  ];

  let cur = null;          // the open screen: { screen, n (its place in the browser's history), ctx, data, loaded, at }
  let turn = 0;            // only the newest load may draw
  let skipNext = false;    // our own step back to where he was
  let asking = false;      // "Leave without saving?" is up
  const scrolls = {}, states = {};   // scroll positions and ctx.state per place in the history, in memory only

  function find(path) {
    for (const s of screens) { const params = L.matchPath(s.path, path); if (params) return { screen: s, params }; }
    return { screen: NOWHERE, params: {} };
  }
  const RENAMED = { reports: 'dashboard' };   // an old bookmark still works, and the address corrects itself
  const besideBar = (name) => NAV.some((n) => n.name === name && n.side);
  function go(path, query) { win.location.hash = L.buildHash(path, query); }
  const placeOf = () => { const st = win.history.state; return st && typeof st.acN === 'number' ? st.acN : null; };

  function onHash() {
    if (skipNext) { skipNext = false; return; }
    const place = placeOf(), target = win.location.hash;
    const delta = place === null ? 1 : place - cur.n;
    const leave = () => { if (place === null) win.location.hash = target; else win.history.go(delta); };
    if (delta && blocked(leave)) { skipNext = true; win.history.go(-delta); return; }
    [...sheets].reverse().forEach((s) => s.close());
    open();
  }
  // Unsaved text (or the sign-in panel) keeps him where he is. True = stay.
  function blocked(leave) {
    if (asking || sheets.some((s) => s.locked)) return true;
    const top = sheets[sheets.length - 1];
    if (top && !top.busy() && sheets.some((s) => s.busy())) { top.tryClose(); return true; }   // a question over a form that waits for its answer: Back closes the question, as Esc does
    if (sheets.some((s) => s.busy())) { stillBusy(); return true; }
    const typed = sheets.find((s) => s.dirty());
    if (typed) { typed.askDiscard(leave); return true; }
    const f = unsavedForm();
    if (!f) return false;
    asking = true;
    confirm({ stay: true, onclose: () => { asking = false; }, title: 'Leave without saving?', text: 'What you typed is not saved.', yes: 'Leave without saving', no: 'Stay here', onyes: () => { f.saved(); setTimeout(leave, 0); } });
    return true;
  }

  function open() {
    const { path: asked, query } = L.parseHash(win.location.hash), path = RENAMED[asked] || asked;
    if (path !== asked) win.history.replaceState(win.history.state, '', L.buildHash(path, query));
    const place = placeOf();
    const n = place !== null ? place : cur ? cur.n + 1 : 0;
    if (place === null) win.history.replaceState({ acN: n }, '');
    const found = find(path || 'today');
    if (cur) scrolls[cur.n] = { y: win.scrollY, rolls: rollsIn($('view')) };
    if (cur && cur.screen === found.screen && JSON.stringify(cur.ctx.params) === JSON.stringify(found.params)) {
      cur.n = n;
      cur.ctx.query = query;
      states[n] = { of: found.screen.name, state: cur.ctx.state };
      return load();
    }
    const wasOpen = !!cur;
    cur = { screen: found.screen, n, data: null, loaded: false, at: 0, scrollTo: (place !== null && scrolls[n]) || null,
      ctx: { params: found.params, query, state: (place !== null && states[n] && states[n].of === found.screen.name && states[n].state) || {} } };
    states[n] = { of: found.screen.name, state: cur.ctx.state };
    bind(cur);
    head();
    markNav();
    $('view').replaceChildren();
    $('view').removeAttribute('aria-busy');   // the screen before may still have been loading
    $('view').classList.toggle('wide', !!cur.screen.wide);
    win.scrollTo(0, 0);
    if (wasOpen) focusHeading();
    return load();
  }
  // What a screen may do to itself. Each one works only while that screen is the open one.
  function bind(me) {
    const mine = (fn) => (...a) => (cur === me ? fn(...a) : undefined);
    Object.assign(me.ctx, {
      refresh: mine((part) => refresh(part)),
      redraw: mine((part) => { if (me.loaded) draw(part); }),
      setData: mine((d, part) => {
        if (!me.loaded) return;
        me.data = typeof d === 'function' ? d(me.data) : d;
        draw(part);
        if (me.loading) load(me.part);   // the answer on its way may be older than this: ask again, never drop the question
      }),
      more: (promise, join, part) => {
        const asked = turn;
        return promise.then((extra) => { if (cur !== me || turn !== asked) return; me.data = join(me.data, extra); draw(part); }, (e) => { if (cur === me && turn === asked) throw e; });
      },
      setQuery: mine((patch, part) => {
        me.ctx.query = Object.assign({}, me.ctx.query, patch);
        win.history.replaceState({ acN: me.n }, '', L.buildHash(L.parseHash(win.location.hash).path, me.ctx.query));
        load(part);
      })
    });
  }

  function head() {
    const s = cur.screen;
    const t = L.plainText(typeof s.title === 'function' ? s.title(cur.data, cur.ctx) : s.title);
    if ($('title').textContent !== t) $('title').textContent = t;
    doc.title = t + ' | Agency CRM';
    $('btn-back').hidden = !s.up;
    $('btn-add').setAttribute('aria-label', s.adds ? s.adds.label : 'Add a prospect');
    $('btn-back').classList.toggle('phone-only', besideBar(s.path));
    const had = $('actions').contains(doc.activeElement) && doc.activeElement.id;
    $('actions').replaceChildren(...((cur.loaded && s.actions && s.actions(cur.data, cur.ctx)) || []));
    if (had && $(had)) $(had).focus();
  }
  function focusHeading() { const t = $('title'); if (!$('shell').hidden) t.focus({ preventScroll: true }); }
  function markNav() {
    doc.querySelectorAll('[data-nav]').forEach((a) => {
      const lit = $('tab-list').contains(a) && besideBar(cur.screen.nav) ? 'more' : cur.screen.nav;
      if (a.getAttribute('data-nav') === lit) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function back() {
    if (cur && cur.n > 0) win.history.back();
    else go((cur && cur.screen.up) || 'today');
  }

  const question = (me) => JSON.stringify([me.ctx.query, me.ctx.state]);
  // What is on screen stays until the new answer is in, and stays when the answer does not come. When he had asked for something else, a line above it says so.
  async function load(part) {
    const mine = ++turn, me = cur, view = $('view');
    const day = L.todayYmd(), asked = question(me);
    if (!me.screen.load) { me.loaded = true; draw(part); return; }
    me.part = me.loaded && (!me.loading || me.part === part) ? part : null;   // two different parts at once: draw everything
    me.loading = true;
    view.setAttribute('aria-busy', 'true');
    if (!me.loaded) view.replaceChildren(skeleton(me.screen.skeleton));
    try {
      const data = await me.screen.load(me.ctx);
      if (mine !== turn) return;
      me.loading = false;
      me.data = data;
      me.loaded = true;
      me.shown = asked;
      me.at = Date.now();
      me.day = day;
    } catch (e) {
      if (mine !== turn) return;
      me.loading = false;
      view.removeAttribute('aria-busy');
      const words = wordsOf(e);
      if (!me.loaded) view.replaceChildren(e && e.code === 'not_found' && me.screen.up ? goneBox(words, me.screen.up) : errorBox(words, () => { load(); focusHeading(); }));
      else if (me.shown !== asked) didNotLoad(partOf(view, me.part) || view, me.part);
      else if (AC.api.isUp()) toast(words);   // no connection already has its own bar
      return;
    }
    view.removeAttribute('aria-busy');
    draw(me.part);
  }
  function didNotLoad(box, part) {
    const was = box.querySelector('.stale'), text = 'This did not load. What you see below is from before.';
    if (was) was.remove();
    box.insertBefore(h('div', 'notice stale', h('p', null, text), button({ id: 'try-again', label: 'Try again', onclick: () => { load(part); } })), box.firstChild);
    say(text);
  }
  // Where each sideways scroller stands: [id, across, down]
  const rollsIn = (box) => [...box.querySelectorAll('[data-keep-scroll][id]')].map((n) => [n.id, n.scrollLeft, n.scrollTop]);
  const rollBack = (rolls) => rolls.forEach(([id, x, y]) => { const n = $(id); if (n) { n.scrollLeft = x; n.scrollTop = y; } });
  // A form on the screen with unsaved text in it (a sheet is safe: it sits on top).
  const holds = (box) => liveForms().some((f) => box.contains(f.el) && (f.dirty() || f.busy()));
  // Right after a screen was drawn anew something else may stand under his finger: the second press of a double press is not meant for that.
  let drawn = 0;
  const settled = () => Date.now() - drawn >= 500;
  const partOf = (box, id) => (id ? box.querySelector('#' + id) : null);
  const linesIn = (box) => [...box.querySelectorAll('[data-row]')], nameOfLine = (n) => n.getAttribute('data-row');
  function focusLine(names) {
    const now = linesIn($('view')), name = names.find((x) => now.some((n) => nameOfLine(n) === x)), line = name && now.find((n) => nameOfLine(n) === name), to = line && line.querySelector('a[href], button');
    if (to) to.focus({ preventScroll: true });
    return !!to && doc.activeElement === to;   // inside something folded it cannot take the focus
  }
  function draw(part) {
    const view = $('view');
    const old = partOf(view, part);
    if (holds(old || view)) return;
    const had = (old || view).contains(doc.activeElement) ? doc.activeElement : null;
    const spot = had && had.id ? { id: had.id, a: had.selectionStart, b: had.selectionEnd } : null;
    const line = had && had.closest('[data-row]'), lines = line ? linesIn(view) : [], at = line ? lines.findIndex((n) => n.contains(had)) : -1;
    const near = lines.slice(at).concat(lines.slice(0, Math.max(at, 0)).reverse()).map(nameOfLine);   // his own line first, then the ones after it, then back up
    let node;
    try { node = cur.screen.render(cur.data, cur.ctx); } catch (e) {
      if (win.console) win.console.error(e);
      node = errorBox('Something went wrong while showing this.', () => { load(); });
    }
    head();
    const fresh = old && (node.id === part ? node : partOf(node, part));
    const rolls = rollsIn(view);
    if (cur.shown) drawn = Date.now();   // not the first time: then he has not aimed at anything yet
    cur.shown = true;
    if (fresh) old.replaceWith(fresh); else if (old && holds(view)) return; else view.replaceChildren(node);
    rollBack(rolls);
    const same = spot && $(spot.id);
    if (same) {
      if (same.tagName === had.tagName && /^(INPUT|TEXTAREA)$/.test(same.tagName) && !/^(checkbox|radio)$/.test(same.type)) same.value = had.value;   // what he is typing right now
      same.focus({ preventScroll: true });
      if (typeof spot.a === 'number') { try { same.setSelectionRange(spot.a, spot.b); } catch (e) { /* not a text box */ } }
    } else if (had && !focusLine(near)) focusHeading();
    if (cur.scrollTo) { win.scrollTo(0, cur.scrollTo.y); rollBack(cur.scrollTo.rolls); cur.scrollTo = null; }
  }
  // Loads the open screen again. Never while a form on the screen itself holds unsaved text.
  function refresh(part) {
    part = part || (cur && cur.screen.part);
    if (!cur || holds(partOf($('view'), part) || $('view'))) return Promise.resolve();
    return load(part);
  }
  // Left open overnight, "today" must not stay yesterday.
  function checkDay() { if (cur && cur.loaded && !cur.loading && cur.screen.load && cur.day !== L.todayYmd()) refresh(); }

  /* ---------- menu, connection bar, keys, find, text size ---------- */

  function buildNav() {
    const item = (n, cls, size) => h('li', null, h('a', { class: cls, href: '#/' + n.name, 'data-nav': n.name, onclick: () => {
      // The menu item of the screen he is on loads it again (the address does not change, so the router would not notice).
      if ('#/' + n.name === win.location.hash) { win.scrollTo(0, 0); refresh(); }
    } }, icon(n.name, size), h('span', 'nav-label', n.label)));
    $('side-list').replaceChildren(...NAV.map((n) => item(n, 'side-item', 20)));
    $('tab-list').replaceChildren(...NAV.filter((n) => !n.side).map((n) => item(n, 'tab', 24)));
  }
  function showConnection(up) { $('conn').classList.toggle('is-on', !up); $('conn-text').textContent = up ? '' : 'No connection. What you see may be out of date.'; }

  // As it stands on his keyboard. Both work everywhere.
  const SAVE_KEY = /mac/i.test((win.navigator || {}).platform || '') ? 'Cmd Enter' : 'Ctrl Enter';
  const KEYS = [['/', 'Find a prospect or client'], ['n', 'Add a prospect'], ['l', 'Log a contact: on a record, or on somebody in a list you reached with Tab'], ['r', 'Remind me about them, in the same places'], [SAVE_KEY, 'Save what you are writing'], ['z', 'Undo, while the Undo message shows'], ['?', 'Show these keys'], ['Esc', 'Close what is open']];
  function showKeys() {
    if (sheets.length) return;
    sheet({ title: 'Keyboard keys', body: h('dl', 'keys', KEYS.map((k) => h('div', null, h('dt', null, h('kbd', null, k[0])), h('dd', null, k[1])))) });
  }
  function onKey(ev) {
    if (!cur || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing || sheets.length) return;
    const t = ev.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (ev.key === '/') { ev.preventDefault(); showFind(); } else if (ev.key === 'n') { ev.preventDefault(); AC.addProspect(); } else if (ev.key === 'l') { ev.preventDefault(); withPerson('l', (p) => AC.contacts.log(p)); } else if (ev.key === 'r') { ev.preventDefault(); withPerson('r', (p) => AC.reminders.remind(p)); } else if (ev.key === '?') { ev.preventDefault(); showKeys(); }
    else if (ev.key === 'z' && undoNow) { ev.preventDefault(); undoNow(); }
  }

  // Who a key is about: the record that is open, or the line that has the focus. Some lines do not carry everything: then the record is fetched first.
  function withPerson(key, then) {
    const me = cur, p = cur.loaded && cur.screen.about && cur.screen.about(cur.data, cur.ctx, doc.activeElement);
    if (!p) toast('Open a prospect or a client first, or go to one in the list with Tab. Then press ' + key + '.');
    else if (!p.load) then(p);
    else p.load().then((full) => { if (cur === me && !sheets.length) then(full); }, (e) => toast(wordsOf(e)));
  }

  // o = { title, onpick(who) }: to choose somebody instead of going there. who = { client_id } or { prospect_id }. onpick fetches what it needs and gives a promise of what to do then:
  // Find says "Opening…" until it is there, closes, and does it. When he has closed Find, typed something else or left the screen by then, nothing opens.
  function showFind(o) {
    const picks = o && o.onpick;   // a press on Find itself hands over its event
    if (sheets.length) return;
    const input = h('input', { id: 'find-box', class: 'field', type: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '80', 'aria-describedby': 'find-status', enterkeyhint: 'search' });
    const status = h('p', { class: 'hint', id: 'find-status', role: 'status' }, 'Type at least 2 letters or numbers.');
    const list = h('div', 'find-list');
    let timer = null, asked = 0, opening = null;
    function chosen(b, who) {
      if (opening && opening.isConnected) return;
      opening = b;
      const me = cur, there = () => opening === b && b.isConnected && cur === me;
      setBusy(b, true, 'Opening…');
      picks(who).then((then) => { if (there()) { s.close(); then(); } }, (e) => { if (there()) { opening = null; setBusy(b, false); toast(wordsOf(e)); } });
    }
    const row = (who, name, sub, marks) => {
      const words = [h('span', 'row-name', name), h('span', 'row-sub', sub), marks.length > 0 && h('span', 'marks', marks)];
      return h('li', null, picks ? h('button', { type: 'button', class: 'row-link', onclick: (ev) => { chosen(ev.currentTarget, who); } }, words) : h('a', { class: 'row-link', href: '#/' + (who.client_id ? 'client/' + who.client_id : 'prospect/' + who.prospect_id) }, words));
    };
    const group = (title, rows) => rows.length > 0 && h('section', null, h('h3', 'group-h', title), h('ul', 'rows', rows));
    async function look() {
      const q = L.cleanText(input.value), mine = ++asked;
      if (q.length < 2) { list.replaceChildren(); status.textContent = 'Type at least 2 letters or numbers.'; return; }
      status.textContent = 'Looking…';
      try {
        const r = await AC.call('ac_find', { p_q: q });
        if (mine !== asked) return;
        const people = (r.prospects || []).map((p) => row({ prospect_id: p.id }, p.business, [L.word('step', p.step), p.contact_name, p.city].filter(Boolean).join(', '), AC.tools.marks(p)));
        const clients = (r.clients || []).map((c) => row({ client_id: c.id }, c.business, [L.word('client_status', c.status), c.contact_name].filter(Boolean).join(', '), AC.tools.marks({ opted_out: c.marked_stop })));
        const n = people.length + clients.length;
        status.textContent = n ? L.plural(n, 'match', 'matches') : 'Nothing found. Try part of the name, the city or the phone number.';
        list.replaceChildren(...[group('Clients', clients), group('Prospects', people)].filter(Boolean));
      } catch (e) { if (mine === asked) { list.replaceChildren(); status.textContent = wordsOf(e); } }
    }
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(look, 250); });
    const box = h('form', { class: 'find', novalidate: true, role: 'search' }, h('label', { class: 'field-label', for: 'find-box' }, 'Name, person, city, phone, email or Instagram'), input, status, list);
    box.addEventListener('submit', async (ev) => {   // Enter: with one match there is nothing left to choose
      ev.preventDefault();
      clearTimeout(timer);
      const q = input.value;
      await look();
      const hits = list.querySelectorAll('.row-link');
      if (hits.length === 1 && input.value === q && input.isConnected) { if (picks) hits[0].click(); else { s.close(); win.location.hash = hits[0].getAttribute('href'); } }
    });
    box.addEventListener('keydown', (ev) => {
      const all = [...list.querySelectorAll('.row-link')], at = all.indexOf(doc.activeElement);
      const to = ev.key === 'ArrowDown' ? at + 1 : ev.key === 'ArrowUp' && at >= 0 ? at - 1 : null;
      if (to === null || !all.length) return;
      ev.preventDefault();
      (to < 0 ? input : all[Math.min(to, all.length - 1)]).focus();
    });
    const s = sheet({ title: (picks && o.title) || 'Find', body: box, focus: input, wide: true, onclose: () => { asked++; clearTimeout(timer); } });
    list.addEventListener('click', (ev) => { if (ev.target.closest('a')) s.close(); });
  }

  const SIZE_KEY = 'ac_text_size';
  const store = {
    get: (k) => { try { return win.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { win.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    remove: (k) => { try { win.localStorage.removeItem(k); } catch (e) { /* blocked: nothing was kept */ } }
  };
  const getTextSize = () => L.textSize(store.get(SIZE_KEY));
  function setTextSize(v, keep) { const s = L.textSize(v); doc.documentElement.setAttribute('data-text-size', s); if (keep) store.set(SIZE_KEY, s); }

  /* ---------- the whole page: the shell, or one message in the middle (sign-in, no access, not set up) ---------- */

  // tab: the words for the browser tab, when they are not the heading's
  function showGate(kids, tab) {
    cur = null;
    turn++;
    Object.keys(states).forEach((k) => { delete states[k]; });
    [...sheets].reverse().forEach((s) => s.close());
    hideToast();
    ['view', 'actions'].forEach((id) => $(id).replaceChildren());   // nothing of a record stays behind a sign-in screen
    $('title').textContent = '';
    $('shell').hidden = true;
    $('gate').replaceChildren(h('div', 'gate-card', kids));
    $('gate').hidden = false;
    const h1 = $('gate').querySelector('h1');
    h1.setAttribute('tabindex', '-1');
    doc.title = (tab || h1.textContent) + ' | Agency CRM';
    h1.focus();
  }
  function showShell() {
    $('gate').hidden = true;
    $('gate').replaceChildren();
    $('shell').hidden = false;
    open();
    focusHeading();
  }

  function wire() {
    setTextSize(getTextSize());
    buildNav();
    watchKeyboard();
    $('btn-back').addEventListener('click', back);
    $('btn-find').addEventListener('click', showFind);
    $('side-find').addEventListener('click', showFind);
    // The + on a phone adds what the screen is about: a client on Clients, a prospect anywhere else. The one at the side always says Add a prospect.
    $('btn-add').addEventListener('click', () => { if (cur && cur.screen.adds) cur.screen.adds.run(); else AC.addProspect(); });
    $('side-add').addEventListener('click', () => AC.addProspect());
    $('btn-add').appendChild(icon('plus', 24));
    $('side-add').insertBefore(icon('plus', 20), $('side-add').firstChild);
    $('side-keys').addEventListener('click', showKeys);
    $('btn-skip').addEventListener('click', focusHeading);
    $('toast-x').addEventListener('click', hideToast);
    $('toast-x').appendChild(icon('close', 18));
    $('btn-find').appendChild(icon('find', 22));
    $('side-find').insertBefore(icon('find', 20), $('side-find').firstChild);
    $('side-keys').insertBefore(icon('keyboard', 20), $('side-keys').firstChild);
    $('btn-back').appendChild(icon('back', 24));
    const again = $('conn-retry');
    again.addEventListener('click', () => { if (!isBusy(again)) { setBusy(again, true, 'Trying…'); AC.call('ac_me').then(() => refresh(), () => {}).then(() => { setBusy(again, false); if (cur && AC.api.isUp()) focusHeading(); }); } });
    win.history.scrollRestoration = 'manual';
    win.addEventListener('hashchange', () => { if (cur) onHash(); });
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('click', secondPress, true);
    win.addEventListener('beforeunload', (ev) => { if (cur && unsavedForm()) { ev.preventDefault(); ev.returnValue = ''; } });
    // Back at the computer after a while: quietly bring the screen up to date.
    setInterval(checkDay, 60000);
    doc.addEventListener('visibilitychange', () => { if (!doc.hidden && cur && cur.loaded && cur.screen.load && Date.now() - cur.at > 60000) refresh(); });
  }

  AC.screen = screen;
  AC.ui = {
    h, icon, bar, button, setBusy, isBusy, outLink, empty, errorBox, skeleton, toast, dropUndo, hideToast, say, form, sheet, confirm, wordsOf, go, back, refresh,
    showFind, showKeys, showConnection, showGate, showShell, getTextSize, setTextSize, store, settled, holdPress, wire, NAV, KEYS, SAVE_KEY,
    screens: () => screens.slice(), isOpen: () => !!cur, hasSheet: () => sheets.length > 0
  };
});
