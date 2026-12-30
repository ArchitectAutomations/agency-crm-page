/* Opening the page: which mode, the connection key, sign-in, who is signed in, and signing in again when the sign-in runs out.
   Modes: 'mock' (made-up data), 'local' (this computer's own server), 'real' (the project in config.js). */
(function () {
  'use strict';

  const AC = window.AC, L = AC.lib, ui = AC.ui, h = ui.h;
  const NAME = 'Agency CRM';
  const KEY = 'ac_key';
  const S = { mode: '', url: '', key: '', again: null };

  AC.call = (name, args) => AC.api.call(name, args);
  AC.aside = (name, args) => AC.api.aside(name, args);
  AC.me = null;                          // { email, today } once signed in
  AC.today = () => L.todayYmd();         // today in Toronto, right even when the page was open all night

  const h1 = (t) => h('h1', 'gate-h', t);
  const stamped = (file) => file + '?v=' + AC.config.STAMP;

  /* ---------- messages that fill the page ---------- */

  function gateMessage(title, text, ...buttons) { ui.showGate([h1(title), h('p', 'lede', text), buttons.length > 0 && h('div', 'form-actions', buttons)], title === NAME ? 'Opening' : ''); }
  const signOutButton = () => ui.button({ label: 'Sign out', kind: 'plain', busyLabel: 'Signing out…', onclick: signOut });
  function showOpening() { gateMessage(NAME, 'Opening…'); }
  function showNoAccess() { gateMessage('No access', 'You are signed in, but ' + L.ERRORS.not_owner.charAt(0).toLowerCase() + L.ERRORS.not_owner.slice(1), signOutButton()); }
  function showCannotOpen(e, retry) { gateMessage('This page did not open', ui.wordsOf(e), ui.button({ label: 'Try again', kind: 'primary', onclick: retry }), AC.me && signOutButton()); }

  /* ---------- the connection key ---------- */

  function keyForm(after) {
    return ui.form({
      neverAsk: true, save: 'Save key', busy: 'Checking…',
      fields: [{ name: 'key', type: 'text', max: 4000, required: true, quietNeed: true, requiredWords: 'Paste the connection key.',
        hint: 'In Supabase: Project Settings, API Keys, then copy the publishable key. Never the secret one.' }],
      onsave: async (v, form) => {
        const r = L.checkKey(v.key, S.url);
        if (!r.ok) {
          form.clear('key');   // whatever it was, it does not stay readable on the screen
          throw AC.acError('bad_input', { field: 'key', words: r.words });
        }
        await after(r.key);
      }
    });
  }
  const KEY_WHY = 'It lets this page reach your database. It is saved on this device only.';
  function showKeyGate(problem) {
    const f = keyForm(async (key) => {
      if (S.mode === 'real') ui.store.set(KEY, key);   // storage blocked: it still works until the page is closed
      S.key = key;
      setTimeout(connect, 0);
    });
    ui.showGate([h1('Add the connection key'), h('p', 'lede', KEY_WHY + ' You do this once in each browser.'), f.el]);
    if (problem) f.setError('key', problem);
    f.focus();
  }
  // More > Change connection key
  AC.changeKey = function () {
    const f = keyForm(async (key) => {
      if (S.mode !== 'real') { s.close(); ui.toast('That key would work. Made-up data is showing, so it was not saved.'); return; }
      if (!ui.store.set(KEY, key)) throw AC.acError('failed', { words: 'This browser does not allow saving. Turn on storage for this page, then try again.' });
      window.location.reload();
    });
    const drop = ui.button({ label: 'Remove the key from this device', kind: 'quiet', onclick: () => { ui.store.remove(KEY); S.key = ''; return signOut(); } });
    const s = ui.sheet({ title: 'Change connection key', text: KEY_WHY, form: f });
    if (S.mode === 'real') f.el.appendChild(drop);
  };
  AC.keyIsOurs = () => S.mode !== 'local';   // the local server hands out its own key: nothing to change

  /* ---------- sign-in ---------- */

  function signInForm(email, done) {
    return ui.form({
      neverAsk: true, save: 'Sign in', busy: 'Signing in…',
      fields: [
        { name: 'email', type: 'email', label: 'Email', required: true, quietNeed: true, requiredWords: 'Enter your email.', autocomplete: 'username', value: email },
        { name: 'password', type: 'password', label: 'Password', required: true, quietNeed: true, requiredWords: 'Enter your password.', autocomplete: 'current-password', max: 200 }
      ],
      onsave: (v) => AC.api.signIn(v.email, v.password).then(done)
    });
  }
  const mockHint = () => S.mode === 'mock' && h('p', 'hint', 'Made-up data: any email and password will do. The password "wrong" shows what a wrong one looks like.');
  function showSignIn(problem) {
    const f = signInForm('', () => { setTimeout(enter, 0); });
    ui.showGate([h1(NAME), h('p', 'lede', 'Sign in to see your prospects and clients.'), mockHint(), f.el,
      AC.keyIsOurs() && ui.button({ label: 'Change connection key', kind: 'quiet', onclick: () => { showKeyGate(); } })], 'Sign in');
    if (problem) f.setFormError(problem);
    f.focus();
  }
  // The sign-in ran out while he was working: a panel on top, so the screen and anything typed stay as they are.
  function signInAgain() {
    if (S.again) return;
    const was = AC.me ? AC.me.email : '';
    const f = signInForm(was, async () => {
      const me = await AC.api.call('ac_me');
      AC.me = me;
      S.again.close();
      AC.api.signedInAgain();
      ui.toast('Signed in');
    });
    S.again = ui.sheet({ title: 'Sign in again', text: 'Your sign-in ran out. What you typed is still here.', form: f, locked: true, focus: was ? 'password' : 'email', onclose: () => { S.again = null; } });
    f.el.appendChild(h('div', 'form-actions', ui.button({ label: 'Sign out instead', kind: 'quiet', busyLabel: 'Signing out…', onclick: signOut })));
    if (S.mode === 'mock') f.el.appendChild(mockHint());
  }
  async function signOut() {
    await AC.api.signOut();
    AC.api.stayedOut();
    AC.me = null;
    window.history.replaceState(window.history.state, '', '#/today');
    ui.showConnection(true);
    if (S.mode === 'real' && !S.key) showKeyGate(); else showSignIn();
  }
  AC.signOut = signOut;

  /* ---------- opening ---------- */

  async function enter() {
    showOpening();
    try { AC.me = await AC.api.call('ac_me'); } catch (e) {
      if (e.code === 'not_owner') showNoAccess();
      else if (e.code === 'signed_out') showSignIn();
      else if (e.code === 'bad_key' && AC.keyIsOurs()) showKeyGate(e.words);
      else showCannotOpen(e, enter);
      return;
    }
    ui.showShell();
  }

  function listen(api) {
    api.on('connection', (up) => { if (ui.isOpen() || up) ui.showConnection(up); });
    api.on('signed_out', () => { if (ui.isOpen()) signInAgain(); else api.stayedOut(); });
    api.on('not_owner', () => { if (ui.isOpen()) showNoAccess(); });
    api.on('bad_key', () => { if (ui.isOpen() && AC.keyIsOurs()) showKeyGate(L.ERRORS.bad_key); });
    api.on('unconfirmed', () => { if (ui.isOpen()) ui.refresh(); });   // show what the database really has now
  }

  async function connect() {
    showOpening();
    const newId = () => window.crypto.randomUUID();
    try {
      if (S.mode === 'mock') {
        AC.api = AC.makeApi({ backend: AC.mock.backend, newId });
      } else {
        if (!window.supabase) await AC.loadScript(AC.SUPABASE_JS.src, AC.SUPABASE_JS.integrity);
        let storage = null;
        try { storage = window.localStorage; } catch (e) { /* blocked */ }
        const online = S.mode === 'real' ? () => navigator.onLine !== false : undefined;
        AC.api = AC.makeApi({ backend: AC.makeRealBackend({ url: S.url, key: S.key, createClient: window.supabase.createClient, storage }), newId, online });
      }
      listen(AC.api);
      if (await AC.api.getSession()) await enter(); else showSignIn();
    } catch (e) { showCannotOpen(e, connect); }
  }

  // Over every screen whenever the data is made up. Never on the real page.
  function ribbon(words) {
    document.getElementById('ribbon-text').textContent = words;
    document.getElementById('ribbon').hidden = false;
  }
  async function startMock() {
    S.mode = 'mock';
    ribbon('Nothing here is real and nothing is saved.');
    try { await AC.loadScript(stamped('made_up_data.js')); } catch (e) { /* no data file yet: an empty CRM */ }
    await AC.loadScript(stamped('mock.js'));
    AC.mock = AC.makeMock({ data: window.AC_MADE_UP || {}, search: window.location.search });
    if (AC.mock.switches.key) showKeyGate(); else await connect();
  }

  async function start() {
    ui.wire();
    // Never inside another site's page: a click meant for that page could land on a button here.
    if (window.top !== window.self) { gateMessage('Open this page by itself', 'For safety it does not work inside another page.'); return; }
    S.mode = L.pickMode({ hostname: window.location.hostname, search: window.location.search, url: AC.config.SUPABASE_URL });
    if (S.mode === 'not_set_up') { gateMessage('Not set up yet', 'This page does not know which project to open. Add the project address in config.js, then publish it again.'); return; }
    if (S.mode === 'ask_local') {
      let c = null;
      try { const r = await fetch('/__local/config', { cache: 'no-store' }); if (r.ok) c = L.localConfig(await r.json()); } catch (e) { /* not the local server */ }
      if (!c) { await startMock(); return; }
      S.mode = 'local'; S.url = c.url; S.key = c.key;
      ribbon('What you type is gone when you stop it.');   // tools/start.sh: its database starts afresh each time
    } else if (S.mode === 'mock') { await startMock(); return; } else {
      S.url = L.safeProject(AC.config.SUPABASE_URL);
      const kept = ui.store.get(KEY);
      const r = kept ? L.checkKey(kept, S.url) : null;
      if (kept && !r.ok) ui.store.remove(KEY);
      S.key = r && r.ok ? r.key : '';
    }
    window.addEventListener('offline', () => { if (AC.api) AC.api.lostConnection(); });
    window.addEventListener('online', () => { if (AC.api && ui.isOpen()) AC.call('ac_me').then(() => ui.refresh(), () => {}); });
    if (S.key) await connect(); else showKeyGate();
  }

  start().catch((e) => { showCannotOpen(e, () => { window.location.reload(); }); });
})();
