/* The one way the page talks to the database: AC.call('ac_...', args) -> Promise of the function's JSON.
   The same rules (time limit, retry, error words) run over a real connection and over made-up data; only the `backend` differs:
     backend = { rpc(name, args, signal) -> Promise<{ data, error, status }>, getSession(), signIn(email, password), signOut(), onSignedOut(fn) }
   Every failure is { code, field, existing_id, words }. Show `words`; never show the raw text.
   READS are tried a second time once. A WRITE is never sent twice by the page: when its answer is lost the error is `not_confirmed`.
   For the five calls that make a new row, call() adds the request_id itself. After a lost answer the same call with the same content gets the
   same id, so pressing the button again cannot make a double. Screens never handle the id. It is forgotten after 15 minutes, on a real refusal by our
   own function (not `failed` or `not_owner`), and when the form's sheet is closed or opened afresh (forget(), called by ui.js): after that the same content is a new entry.
   So a screen must NOT put "now" in p.at when the button is pressed: the content would differ each time. Leave `at` out unless he set it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lib.js'));
  else { root.AC = root.AC || {}; Object.assign(root.AC, factory(root.AC.lib)); }
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';

  // Anything not on this list counts as a write, so a new function is safe until it is added here.
  const READS = ['ac_me', 'ac_find', 'ac_prospects', 'ac_board', 'ac_prospect', 'ac_clients', 'ac_client',
    'ac_onboarding', 'ac_reminders', 'ac_today', 'ac_changes', 'ac_brief', 'ac_export', 'ac_reports', 'ac_dashboard', 'ac_calendar'];
  const isRead = (name) => READS.includes(name);

  const DB_CODES = ['not_owner', 'not_found', 'bad_input', 'already_there', 'asked_to_stop', 'restart_followups', 'sequence_finished',
    'outreach_owns', 'reason_needed', 'quebec', 'has_client', 'owner_only', 'phone_taken', 'website_taken', 'cannot_undo', 'changed_elsewhere', 'failed'];

  // These make a new row, so each carries a request_id inside `p`: sent again with the same id, the database gives back the first result and writes nothing.
  const CREATES = ['ac_add_prospect', 'ac_log_contact', 'ac_set_reminder', 'ac_add_client', 'ac_make_client'];

  // These change something that exists, and the same change sent a second time changes nothing and leaves no second line in the record (test_page, test_shell and test_parity try each).
  // Anything else says "Check before trying again".
  const SAFE_AGAIN = ['ac_edit_prospect', 'ac_edit_client', 'ac_edit_brief', 'ac_edit_contact', 'ac_edit_reminder', 'ac_set_step'];

  function acError(code, o) {
    const e = new Error((o && o.words) || L.errorWords(code, o && o.field));
    e.code = code;
    e.field = (o && o.field) || null;
    e.existing_id = (o && o.existing_id) || null;
    e.words = e.message;
    return e;
  }

  // What the server (or the lost connection) said -> our error. `read` decides what a lost answer means.
  function mapError(raw, status, read) {
    const err = raw || {};
    const msg = String(err.message || ''), code = String(err.code || '');
    const m = /^([a-z_]+)(?::\s*([a-z_]+))?/.exec(msg);
    if (code === 'P0001' && m && DB_CODES.includes(m[1])) {
      const id = String(err.details || '').trim();
      const owns = m[1] === 'outreach_owns';
      const field = m[1] === 'bad_input' || (owns && m[2] === 'source') ? m[2] : null;
      const e = acError(m[1], { field, words: owns ? L.errorWords(m[1], m[2]) : null, existing_id: L.isId(id) ? id : null });
      if (e.code === 'has_client') { e.client_id = e.existing_id; e.existing_id = null; }   // that id is a client's, every other one a prospect's
      if (e.code === 'changed_elsewhere') e.changed = m[2];   // what was changed, for the page to say
      e.answered = true;   // our own function said no, so nothing was saved, for certain
      return e;
    }
    if (/invalid api key|no api key/i.test(msg)) return acError('bad_key');
    if (status === 401 || /^PGRST30[0-3]$/.test(code)) return acError('signed_out');
    if (code === 'PGRST202' || status === 404) return acError('not_ready');
    if (status === 429) return acError('busy');
    // A named database error or any 4xx means the server answered and saved nothing.
    if (code || (status >= 400 && status < 500)) return acError('failed', read ? { words: L.ERRORS.failed_read } : null);
    if (read) return status ? acError('failed', { words: L.ERRORS.failed_read }) : acError('no_connection');
    return acError('not_confirmed');
  }

  function mapAuthError(raw) {
    const err = raw || {};
    if (err.words) return err;
    const msg = String(err.message || ''), code = String(err.code || '');
    if (/invalid api key|no api key/i.test(msg)) return acError('bad_key');
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return acError('wrong_password');
    if (err.status === 429 || /rate_limit/.test(code)) return acError('too_many_tries');
    if (code === 'email_not_confirmed') return acError('not_confirmed_email');
    if (err.name === 'AuthRetryableFetchError' || err.status === 0 || /failed to fetch|load failed|network/i.test(msg)) return acError('no_connection');
    return acError('sign_in_failed');
  }

  /* opts: { backend, newId() -> uuid, now() -> ms, online() -> bool, timers: { set, clear }, limits: { read, write, pause } } */
  function makeApi(opts) {
    const backend = opts.backend;
    const online = opts.online || (() => true);
    const T = opts.timers || { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) };
    const limits = Object.assign({ read: 15000, write: 25000, pause: 600 }, opts.limits);
    const heard = {};
    const on = (event, fn) => { (heard[event] = heard[event] || []).push(fn); };
    const tell = (event, value) => (heard[event] || []).forEach((fn) => fn(value));

    let up = true;
    function setUp(v) { if (v !== up) { up = v; tell('connection', v); } }

    // Reads that were refused because the sign-in ran out wait here, and run again after signing in.
    let waiting = null;
    function waitForSignIn() {
      if (!waiting) {
        waiting = {};
        waiting.promise = new Promise((ok, no) => { waiting.ok = ok; waiting.no = no; });
        waiting.promise.catch(() => {});
      }
      const w = waiting;
      tell('signed_out');
      return w.promise;
    }
    function signedInAgain() { const w = waiting; waiting = null; if (w) w.ok(); }
    function stayedOut() { const w = waiting; waiting = null; if (w) w.no(acError('signed_out')); }

    // One trip. Resolves to { data } or { error, lost } and never rejects.
    function trip(name, args, read) {
      const stop = typeof AbortController === 'function' ? new AbortController() : null;
      return new Promise((done) => {
        let over = false;
        const end = (r) => { if (!over) { over = true; T.clear(timer); done(r); } };
        const timer = T.set(() => {
          end({ error: acError(read ? 'no_connection' : 'not_confirmed'), lost: true, slow: true });
          if (stop) stop.abort();
        }, read ? limits.read : limits.write);
        Promise.resolve().then(() => backend.rpc(name, args, stop && stop.signal)).then(
          (r) => {
            if (!r.error) return end({ data: r.data });
            const status = Number(r.status) || 0;
            end({ error: mapError(r.error, status, read), lost: status === 0 && !r.error.code, again: status === 0 || status >= 500 });
          },
          () => end({ error: acError(read ? 'no_connection' : 'not_confirmed'), lost: true, again: true })
        );
      });
    }

    const KEEP = 15 * 60000;
    const now = opts.now || (() => Date.now());
    const unsure = new Map();   // content of a create whose answer was lost -> { id: its request_id, at }
    async function call(name, args) {
      if (!CREATES.includes(name)) return send(name, args);
      const what = name + JSON.stringify(args || {});
      const kept = unsure.get(what);
      const own = args && args.p && args.p.request_id;   // a form that sends its own keeps one record, also when he corrects a word before pressing again
      const id = own || (kept && now() - kept.at < KEEP ? kept.id : opts.newId());
      try {
        const out = await send(name, Object.assign({}, args, { p: Object.assign({}, args && args.p, { request_id: id }) }));
        unsure.delete(what);
        return out;
      } catch (e) {
        if (e.answered && !['failed', 'not_owner'].includes(e.code)) unsure.delete(what);   // `failed` can be a lock that timed out: it does not say the first try saved nothing
        if (e.code !== 'not_confirmed') throw e;   // any other failure says nothing about an earlier try, so its id stays
        unsure.set(what, { id, at: now() });
        throw Object.assign(acError('not_confirmed', { words: L.ERRORS.not_confirmed_safe }), { safe: true });
      }
    }

    async function send(name, args) {
      const read = isRead(name);
      const clean = {};
      Object.keys(args || {}).forEach((k) => { if (args[k] !== undefined) clean[k] = args[k]; });
      if (!online()) { setUp(false); throw acError(read ? 'no_connection' : 'offline'); }
      let r = await trip(name, clean, read);
      if (r.error && read && r.again && !r.slow) {
        await new Promise((ok) => T.set(ok, limits.pause));
        r = await trip(name, clean, read);
      }
      if (!r.error) { setUp(true); return r.data; }
      if (r.lost) setUp(false); else setUp(true);
      const code = r.error.code;
      if (code === 'not_confirmed') { r.error.again = SAFE_AGAIN.includes(name); tell('unconfirmed'); }
      if (code === 'not_owner') tell('not_owner');
      if (code === 'bad_key') tell('bad_key');
      if (code === 'signed_out') {
        // A refused read may safely run again. A refused write is handed back: the owner presses the button again himself.
        const back = waitForSignIn();
        // ac_me is the sign-in check itself, so it answers at once: waiting for a sign-in would leave that panel stuck.
        if (read && name !== 'ac_me') { await back; return send(name, args); }
      }
      throw r.error;
    }

    // A read for something small beside what the screen is about: one try, null when there is no answer, and nobody hears of it. No connection bar, no sign-in panel: what the screen is about says that itself.
    const aside = (name, args) => (isRead(name) && online() ? trip(name, args || {}, true).then((r) => (r.error ? null : r.data)) : Promise.resolve(null));

    // Sign-in steps have a time limit too: without one a silent server would leave "Signing in…" up for good.
    const inTime = (p) => new Promise((ok, no) => {
      const timer = T.set(() => no(acError('no_connection')), limits.write);
      p.then((v) => { T.clear(timer); ok(v); }, (e) => { T.clear(timer); no(e); });
    });
    const authStep = (fn) => async (...a) => { try { return await inTime(Promise.resolve().then(() => fn(...a))); } catch (e) { throw mapAuthError(e); } };
    if (backend.onSignedOut) backend.onSignedOut(() => { waitForSignIn(); });

    return {
      call, aside, on, signedInAgain, stayedOut,
      forget: () => unsure.clear(),
      isUp: () => up,
      lostConnection: () => setUp(false),
      getSession: authStep(() => backend.getSession()),
      signIn: authStep((email, password) => {
        if (!online()) throw acError('no_connection');
        return backend.signIn(email, password);
      }),
      signOut: () => Promise.resolve().then(() => backend.signOut()).catch(() => {})
    };
  }

  /* ---------- the real connection ---------- */

  // The same pinned file and check value the client CRM uses. Loaded only when a real connection is needed.
  const SUPABASE_JS = {
    src: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
    integrity: 'sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o'
  };
  const SESSION_KEY = 'ac_session';

  function loadScript(src, integrity) {
    return new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = src;
      if (integrity) { s.integrity = integrity; s.crossOrigin = 'anonymous'; }
      const fail = () => { clearTimeout(timer); s.remove(); no(acError('no_connection')); };
      const timer = setTimeout(fail, 25000);
      s.onload = () => { clearTimeout(timer); ok(); };
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  function makeRealBackend(o) {   // { url, key, createClient, storage }
    const client = o.createClient(o.url, o.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: SESSION_KEY }
    });
    let leaving = false;
    const seen = (session) => (session && session.user ? { email: session.user.email || '' } : null);
    return {
      rpc(name, args, signal) {
        const q = client.rpc(name, args);
        return signal && q.abortSignal ? q.abortSignal(signal) : q;
      },
      getSession: async () => {
        const r = await client.auth.getSession();
        if (r.error && mapAuthError(r.error).code === 'no_connection') throw r.error;   // offline is not the same as signed out
        return seen(r.data && r.data.session);
      },
      signIn: async (email, password) => {
        const r = await client.auth.signInWithPassword({ email, password });
        if (r.error) throw r.error;
        leaving = false;
        return seen(r.data.session);
      },
      // The library keeps the sign-in on the device when it cannot reach the server, so it is removed here in every case.
      signOut: async () => {
        leaving = true;
        try { await Promise.race([client.auth.signOut({ scope: 'local' }), new Promise((ok) => setTimeout(ok, 3000))]); } finally {
          try { o.storage.removeItem(SESSION_KEY); } catch (e) { /* storage blocked: nothing was kept */ }
        }
      },
      // The library must not be called from inside this callback, so the news is passed on a moment later.
      onSignedOut: (fn) => { client.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && !leaving) setTimeout(fn, 0); }); }
    };
  }

  return { makeApi, makeRealBackend, acError, mapError, mapAuthError, loadScript, SUPABASE_JS, SESSION_KEY, READS, CREATES, SAFE_AGAIN, DB_CODES };
});
