/* Pure rules and words for the agency CRM page. No screen, no network: tested in Node by tests/test_lib.js,
   loaded by the browser as AC.lib. Every code from design/API.md gets its plain word HERE and nowhere else. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.AC = root.AC || {}; root.AC.lib = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TZ = 'America/Toronto';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const LIMITS = { name: 160, line: 300, notes: 8000, money: 99999.99 };

  /* ---------- words: one table per list of codes ---------- */

  const WORDS = {
    step: {
      new: 'New', contacted: 'Contacted', replied: 'Replied', call_booked: 'Call booked', call_done: 'Call done',
      wants_price: 'Wants a price', proposal_sent: 'Proposal sent', won: 'Client', lost: 'Lost', no: 'Not interested'
    },
    group: { pipeline: 'On your board', found: 'Found, not contacted', on_hold: 'On hold', excluded: 'Left out' },
    source: { warm: 'Someone I know', cold: 'Cold', referral: 'Referral' },
    lost_reason: { price: 'Price', timing: 'Timing', not_a_fit: 'Not a fit', competitor: 'Chose someone else', went_quiet: 'Went quiet', other: 'Other' },
    kind: { call: 'Call', meeting: 'Meeting', note: 'Note', email: 'Email', text: 'Text', instagram: 'Instagram message' },
    direction: { out: 'I contacted them', in: 'They contacted me' },
    client_status: { signed: 'Signed', setup_paid: 'Setup paid', building: 'Building', live: 'Live', offboarding: 'Leaving', closed: 'Closed' },
    package: {
      lead_catcher: 'Lead Catcher', lead_assistant_trades: 'Lead Assistant for trades', instant_reply: 'Instant Reply',
      lead_assistant: 'Lead Assistant', instant_quote: 'Instant Quote', other: 'Other'
    },
    case_study: { yes: 'Yes', no: 'No', pending: 'Not decided yet' },
    schedule_b: { rentals: 'Rentals', events: 'Events', general: 'General' },
    setup_paid_how: { card: 'Card', pad: 'Bank debit', etransfer: 'E-transfer', other: 'Other' },
    // For the timeline: the same words as on the steps themselves, whose line comes from the database as `label`.
    onboarding: {
      agreement: 'Agreement signed', payment: 'Payment received', intake: 'Intake form filled out', brief: 'Build brief written',
      built: 'Built by Claude', tested: 'Tested', go_live_ok: 'Kevin approved go-live', check_in: 'First check-in booked'
    },
    // The parts of the build brief, as a change names them. On the brief itself the full headings come from the database.
    brief: {
      business: 'Business', bought: 'What they bought', signed_paid: 'Signed and paid', leads_arrive: 'How leads arrive', system_says: 'What the system says',
      rules: 'Rules', access: 'Access', done_means: 'Done means', support: 'Support', open_questions: 'Open questions'
    },
    step_state: { open: 'To do', done: 'Done', not_needed: 'Not needed' },
    reminder_state: { open: 'To do', done: 'Done' },
    // What a change item says (API.md, "Change codes"). changeWords() below adds the steps and fields.
    change: {
      prospect_added: 'Added to the list', prospect_edited: 'Details changed', step: 'Moved', step_undone: 'Put back', stopped: 'Marked as asked to stop',
      reply_dealt_with: 'Reply dealt with', reply_waiting_again: 'Reply put back as waiting',
      contact_logged: 'Contact logged', contact_edited: 'Logged contact changed', contact_removed: 'Logged contact taken back', contact_restored: 'Logged contact put back',
      client_made: 'Made a client', client_added: 'Client added', client_edited: 'Client details changed', client_status: 'Client status changed',
      client_removed: 'Client taken back', client_restored: 'Client put back', onboarding: 'Onboarding step changed',
      reminder_set: 'Reminder set', reminder_edited: 'Reminder changed', reminder_done: 'Reminder done', reminder_reopened: 'Reminder opened again',
      reminder_removed: 'Reminder taken away', reminder_restored: 'Reminder put back', brief_edited: 'Build brief changed'
    },
    // The same lines when the reminder is a stop that Grok Bot wrote down and did not press itself.
    stop_asked: { reminder_set: 'They asked us to stop: left for you to decide', reminder_edited: 'They asked us to stop again: left for you to decide', reminder_done: 'Not a stop', reminder_reopened: 'Not a stop, undone: for you to decide again' },
    // How the outreach machine closed them. Lost has its own reasons.
    closed_reason: { no_reply: 'Nobody answered', opted_out: 'They asked us to stop', franchise: 'Part of a chain' },
    // How outreach writes to them, and where they are in its own list (shown under "What outreach knows").
    channel: { instagram_dm: 'Instagram', email: 'Email', call: 'Phone call', in_person: 'In person', referral_msg: 'Referral message' },
    outreach_status: { found: 'Found', drafted: 'Message written, not checked', ready: 'Ready to send', active: 'In contact', reserve: 'Kept aside', excluded: 'Left out' },
    who: { kevin: 'Kevin', grok_bot: 'Grok Bot', outreach: 'Outreach' },
    timeline: {
      sent: 'Message sent', failed: 'Message not delivered', reply: 'They replied', stop: 'Asked us to stop', bounce: 'Email bounced',
      auto_reply: 'Automatic reply', draft: 'Draft, not sent', contact: 'Logged by hand', change: 'Change'
    }
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // A code nobody has named yet is shown as readable text, never as raw_code and never as nothing.
  function humanize(code) {
    const s = String(code === null || code === undefined ? '' : code).replace(/_/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }
  function word(list, code) {
    const table = WORDS[list];
    if (!table) throw new Error('No word list called ' + list);
    return typeof code === 'string' && has(table, code) ? table[code] : humanize(code);
  }
  // [{value, label}] in the order of the table: for menus and radio rows.
  function choices(list, only) {
    return Object.keys(WORDS[list]).filter((k) => !only || only.includes(k)).map((k) => ({ value: k, label: WORDS[list][k] }));
  }

  // One name per field: form labels, change lines and "check this" errors all use it.
  const FIELDS = {
    business: 'Business name', contact_name: 'Contact person', role: 'Their role', category: 'Type of business', city: 'City',
    province: 'Province', website: 'Website', phone: 'Phone', instagram: 'Instagram', direct_email: 'Email they gave you', email: 'Email',
    source: 'How you found them', referrer_name: 'Referred by', referral_date: 'Referral date', monthly_value: 'Monthly value',
    setup_value: 'Setup value', notes: 'Notes', step: 'Step', call_date: 'Call date', reason: 'Reason', reason_note: 'More about the reason',
    kind: 'What it was', direction: 'Who contacted whom', at: 'When', body: 'What was said', due_on: 'Day', note: 'Note', remind: 'Remind me', remind_on: 'Day', remind_note: 'What for',
    package: 'Package', status: 'Status', monthly_fee: 'Monthly fee', fee_note: 'Note about the fee', setup_fee: 'Setup fee',
    setup_paid_on: 'Setup paid on', setup_paid_how: 'How setup was paid', stripe_customer_id: 'Stripe customer ID',
    stripe_subscription_id: 'Stripe subscription ID', billing_day: 'Billing day', start_on: 'Agreement signed on', go_live_on: 'Go-live date',
    notice_on: 'Notice date', schedule_b: 'Schedule B', case_study: 'Case study allowed', brief_path: 'Where the build brief is saved',
    legal_name: 'Legal name', billing_email: 'Billing email', folder: 'Folder name', stripe_setup_invoice_id: 'Stripe setup invoice ID',
    lost_note: 'More about the reason', outreach_notes: 'Outreach notes', vertical: 'Type of business', state: 'Done or not', done_on: 'Done on', done_by: 'Done by', password: 'Password', key: 'Connection key'
  };
  function fieldWord(name) { return has(FIELDS, name) ? FIELDS[name] : humanize(name); }

  // One change as a line: "Moved from Replied to Call booked", "Details changed: phone, city", "Tested: done".
  function changeWords(c) {
    const o = c || {}, base = o.kind === 'stop_asked' && has(WORDS.stop_asked, o.what || '') ? WORDS.stop_asked[o.what] : word('change', o.what);
    const lists = { step: 'step', step_undone: 'step', client_status: 'client_status' };
    if (has(lists, o.what || '')) {
      const from = word(lists[o.what], o.from), to = word(lists[o.what], o.to);
      return base + (from ? ' from ' + from : '') + (to ? ' to ' + to : '');
    }
    if (o.what === 'onboarding' && o.field) return word('onboarding', o.field) + ': ' + (o.to ? word('step_state', o.to).toLowerCase() : 'day, name or note changed');
    const fields = Array.isArray(o.fields) ? o.fields.map((f) => (o.what === 'brief_edited' ? word('brief', f) : fieldWord(f)).toLowerCase()) : [];
    return base + (fields.length ? ': ' + fields.join(', ') : '');
  }

  /* ---------- errors: one table ---------- */

  const ERRORS = {
    // from the database (design/API.md)
    not_owner: 'This sign-in is not allowed to open this page.',
    not_found: 'That record is not here any more.',
    bad_input: 'Something here needs fixing.',
    already_there: 'This business is already in your list.',
    asked_to_stop: 'They asked not to be contacted, so this is not allowed.',
    on_stop_list: 'Someone with this name, phone, email, website or Instagram asked us not to contact them, so they cannot be added.',   // the same refusal, while adding
    restart_followups: 'Moving them back can start the automatic follow-ups again.',
    sequence_finished: 'All the outreach messages have already gone to them, so they cannot go back to this step. Pick a later step.',
    outreach_owns: 'Outreach is using this, so it cannot be changed here. If they are still New, move them to the next step first.',
    reason_needed: 'Pick a reason first.',
    quebec: 'This business is in Quebec. We do not work there for now, so it cannot be on this list.',
    has_client: 'There is already a client record for them.',
    owner_only: 'Only Kevin can do this.',
    cannot_undo: 'This cannot be undone any more, because something has changed since. Use Change step instead.',
    phone_taken: 'Another record already has this phone number.',
    website_taken: 'Another record already has this website.',
    changed_elsewhere: 'This text was changed on another device since you opened it, so nothing was saved.',
    // found by the page itself
    offline: 'No connection. Nothing was saved. Try again when you are back online.',
    no_connection: 'No connection. Check your internet and try again.',
    not_confirmed: 'We could not confirm that saved. Check before trying again.',
    not_confirmed_again: 'We could not confirm that it was saved. Press Save again: nothing is saved twice.',   // for the calls of SAFE_AGAIN in api.js, from their own form
    not_confirmed_safe: 'We could not confirm that saved. Press the button again without changing anything: it will not be saved twice.',
    signed_out: 'Your sign-in ran out. Sign in, then try again.',
    bad_key: 'The connection key on this device was not accepted. Change it and try again.',
    not_ready: 'This part is not ready yet.',
    busy: 'Too many requests at once. Wait a minute, then try again.',
    failed: 'That did not work, and nothing was changed. Try again.',
    failed_read: 'This did not load. Try again.',
    // sign-in
    wrong_password: 'That email and password do not match. Check both and try again.',
    too_many_tries: 'Too many tries. Wait a few minutes, then try again.',
    not_confirmed_email: 'This sign-in is not switched on yet. Confirm the email address first.',
    sign_in_failed: 'Sign-in did not work. Try again in a moment.'
  };
  const FIELD_ERRORS = {
    phone: 'Enter the phone number with its area code, like 416 555 0123.',
    email: 'Enter a full email address, like name@example.com.',
    direct_email: 'Enter a full email address, like name@example.com.',
    billing_email: 'Enter a full email address, like name@example.com.',
    folder: 'Use small letters, numbers and dashes, like example-business. It must be different from every other client.',
    website: 'Enter a web address, like example.com.',
    instagram: 'Enter the Instagram name, like @examplebusiness.',
    billing_day: 'Enter a day of the month, 1 to 31.',
    stripe_customer_id: 'Copy the ID from Stripe, like cus_1234. Never a card or account number.',
    stripe_setup_invoice_id: 'Copy the ID from Stripe, like in_1234. Never a card or account number.',
    stripe_subscription_id: 'Copy the ID from Stripe, like sub_1234. Never a card or account number.',
    call_date: 'Pick the day of the call. A call that is done cannot be in the future.',
    at: 'Pick a day and time that is not later than now.',
    direction: 'Pick who reached out.',
    body: 'Write the note first.',
    step: 'Outreach does not know you were in touch, and would still write to them. Pick where they stand now.',
    province: 'Pick a province.',
    due_on: 'Pick a day, today or later.',
    referrer_name: 'They came through a referral, so the name of who sent them has to stay. You can change it, but not leave it empty.'
  };
  // outreach_owns comes with the reason (API.md)
  const OWNS_ERRORS = {
    preparing: 'Outreach is preparing a message with these details, so they cannot be changed. To change them, move them to another step first. Outreach then stops, and you look after them.',
    source: 'A message has already gone to them, so how you found them cannot be changed.'
  };
  function errorWords(code, field) {
    if (code === 'outreach_owns' && field && has(OWNS_ERRORS, field)) return OWNS_ERRORS[field];
    if (code === 'bad_input' && field) return has(FIELD_ERRORS, field) ? FIELD_ERRORS[field] : 'Check this: ' + fieldWord(field).toLowerCase() + '.';
    return has(ERRORS, code) ? ERRORS[code] : ERRORS.failed;
  }

  /* ---------- dates: a day is a 'YYYY-MM-DD' text and never goes through a time zone ---------- */

  const pad = (n) => (n < 10 ? '0' : '') + n;
  const ymdOf = (y, m, d) => String(y).padStart(4, '0') + '-' + pad(m) + '-' + pad(d);
  let partsFmt = null;
  // The wall clock in Toronto for a moment in time (daylight saving included).
  function torontoParts(date) {
    if (!partsFmt) partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
    const o = {};
    partsFmt.formatToParts(date).forEach((p) => { o[p.type] = Number(p.value); });
    return { y: o.year, m: o.month, d: o.day, h: o.hour, min: o.minute };
  }
  function toDate(v) {
    if (v === null || v === undefined || v === '') return null;
    const d = v instanceof Date ? v : new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  function isYmd(s) {
    const m = typeof s === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return +m[1] >= 1900 && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3];
  }
  // The Toronto day of a day text (unchanged) or of a moment in time. '' when it is neither.
  function dayOf(v) {
    if (isYmd(v)) return v;
    const d = toDate(v);
    if (!d) return '';
    const p = torontoParts(d);
    return ymdOf(p.y, p.m, p.d);
  }
  const todayYmd = (now) => dayOf(toDate(now === undefined ? new Date() : now) || new Date());
  const dayNumber = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 86400000;
  function addDays(ymd, n) {
    if (!isYmd(ymd)) return '';
    const t = new Date((dayNumber(ymd) + n) * 86400000);
    return ymdOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  }
  // A month is '2026-12'. shiftMonth('2026-12', 1) = '2027-01'; monthTitle = 'December 2026'.
  function shiftMonth(ym, n) { const all = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n; return Math.floor(all / 12) + '-' + String(all % 12 + 1).padStart(2, '0'); }
  const monthTitle = (ym) => MONTH_NAMES[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
  // Its weeks, Sunday first: seven days each, null where the day is another month's.
  function monthGrid(ym) {
    const first = ym + '-01', before = new Date(dayNumber(first) * 86400000).getUTCDay(), days = dayNumber(shiftMonth(ym, 1) + '-01') - dayNumber(first);
    return Array.from({ length: Math.ceil((before + days) / 7) }, (_, w) => Array.from({ length: 7 }, (__, i) => { const n = w * 7 + i - before; return n >= 0 && n < days ? addDays(first, n) : null; }));
  }
  // Whole days from `from` to `to` (negative = in the past).
  function daysBetween(from, to) { return isYmd(from) && isYmd(to) ? dayNumber(to) - dayNumber(from) : null; }

  // "Mon, Mar 9" (with the year when it is not this year)
  function fmtDay(v, today) {
    const s = dayOf(v);
    if (!s) return '';
    const y = +s.slice(0, 4);
    const wd = WEEKDAYS[new Date(dayNumber(s) * 86400000).getUTCDay()];
    const year = +(isYmd(today) ? today : todayYmd()).slice(0, 4);
    return wd + ', ' + MONTHS[+s.slice(5, 7) - 1] + ' ' + +s.slice(8, 10) + (y !== year ? ', ' + y : '');
  }
  // "today", "tomorrow", "yesterday", "in 5 days", "3 days ago"; further than two weeks away it is the date: "on Mon, Mar 9"
  function dayWords(v, today) {
    const s = dayOf(v);
    if (!s) return '';
    const t = isYmd(today) ? today : todayYmd();
    const n = daysBetween(t, s);
    if (n === 0) return 'today';
    if (n === 1) return 'tomorrow';
    if (n === -1) return 'yesterday';
    if (n > 1 && n <= 14) return 'in ' + n + ' days';
    if (n < -1 && n >= -14) return -n + ' days ago';
    return 'on ' + fmtDay(s, t);
  }
  function fmtTime(v) {
    const d = toDate(v);
    if (!d || isYmd(v)) return '';
    const p = torontoParts(d);
    return (p.h % 12 || 12) + ':' + pad(p.min) + (p.h < 12 ? ' am' : ' pm');
  }
  // "Mon, Mar 9, 3:12 pm"; a day text has no time, so none is made up.
  function fmtStamp(v, today) {
    const day = fmtDay(v, today), time = fmtTime(v);
    return day && time ? day + ', ' + time : day;
  }
  // "just now", "12 min ago", "3 h ago", then day words
  function agoWords(v, now) {
    const d = toDate(v);
    if (!d) return '';
    const n = toDate(now === undefined ? new Date() : now) || new Date();
    const today = todayYmd(n);
    if (isYmd(v) || dayOf(d) !== today) return dayWords(v, today);
    const min = Math.floor((n.getTime() - d.getTime()) / 60000);
    if (min < 0) return 'today at ' + fmtTime(d);
    if (min < 1) return 'just now';
    return min < 60 ? min + ' min ago' : Math.floor(min / 60) + ' h ago';
  }

  // The wall clock in Toronto -> the moment: ('2026-03-09', '14:30') -> ISO text. An hour that comes twice in autumn is the first one; one that is skipped in spring moves on an hour.
  function momentOf(ymd, time) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time || ''));
    if (!isYmd(ymd) || !m) return null;
    const utc = dayNumber(ymd) * 86400000 + (+m[1] * 60 + +m[2]) * 60000;
    const tries = [4, 5].map((h) => new Date(utc + h * 3600000));
    const hit = tries.find((d) => { const p = torontoParts(d); return ymdOf(p.y, p.m, p.d) === ymd && p.h === +m[1] && p.min === +m[2]; });
    return (hit || tries[1]).toISOString();
  }
  // The time of a moment as a time box wants it: "14:30"
  function clockOf(v) { const d = toDate(v); if (!d || isYmd(v)) return ''; const p = torontoParts(d); return pad(p.h) + ':' + pad(p.min); }
  // The heading over one day of a timeline: "Today", "Yesterday", "Fri, Dec 18"
  function dayHead(v, today) { const w = dayWords(v, today); return w === 'today' || w === 'yesterday' ? w.charAt(0).toUpperCase() + w.slice(1) : fmtDay(v, today); }

  /* ---------- the timeline: one short sentence for everything that can happen ---------- */

  const DID = {
    out: { call: 'You called them', email: 'You emailed them', text: 'You texted them', instagram: 'You wrote to them on Instagram', meeting: 'You met' },
    in: { call: 'They called you', email: 'They emailed you', text: 'They texted you', instagram: 'They wrote to you on Instagram' }
  };
  const BY = { email: 'by email', instagram: 'on Instagram' };
  // { text, by, side }   side: 'out' = us, 'in' = them, 'note' = something written down, 'change' = a change in the CRM.   by = who, when it was not Kevin and the sentence does not say it
  function timelineWords(i) {
    const t = i.type, bot = i.who === 'grok_bot' ? 'by Grok Bot' : '';
    if (t === 'change') return { text: changeWords(i.change), by: bot, side: 'change' };
    if (t === 'sent') return { text: i.who === 'outreach' ? { email: 'Outreach emailed them', instagram: 'Outreach wrote to them on Instagram', call: 'Outreach logged a call', meeting: 'Outreach logged a meeting' }[i.kind] || 'Message sent' : DID.out[i.kind] || 'Message sent', by: '', side: 'out' };
    if (t === 'failed') return { text: i.kind === 'instagram' ? 'This Instagram message did not go out' : 'This email did not go out', by: '', side: 'out' };
    if (t === 'reply') return { text: 'They replied' + (BY[i.kind] ? ' ' + BY[i.kind] : ''), by: '', side: 'in' };
    if (t === 'stop') return { text: 'They asked us to stop', by: '', side: 'in' };
    if (t === 'bounce') return { text: 'The email came back: it did not reach them', by: '', side: 'change' };
    if (t === 'auto_reply') return { text: 'Their mailbox answered by itself', by: '', side: 'change' };
    if (t === 'draft') return { text: 'Outreach wrote a first line, not sent', by: '', side: 'change' };
    if (t === 'contact') {
      if (i.removed) return { text: word('kind', i.kind) + ', taken back', by: '', side: 'change' };
      return { text: i.kind === 'note' ? 'Note' : i.kind === 'meeting' ? 'You met' : (DID[i.direction] || {})[i.kind] || word('kind', i.kind), by: bot && 'logged ' + bot, side: i.kind === 'note' ? 'note' : i.direction === 'in' ? 'in' : 'out' };
    }
    return { text: word('timeline', t), by: bot, side: 'change' };
  }
  // Items of one day together, in the order they came: [{ day, items }]
  function byDay(items) {
    const out = [];
    items.forEach((i) => { const day = dayOf(i.at), last = out[out.length - 1]; if (last && last.day === day) last.items.push(i); else out.push({ day, items: [i] }); });
    return out;
  }
  const isLong = (v) => { const s = String(v || ''); return s.length > 240 || s.split('\n').length > 4; };

  /* ---------- a spreadsheet file (CSV) that Excel, Numbers and Google Sheets open as it is ---------- */

  const stampCell = (v) => { if (/^\d{4}-\d\d-\d\d$/.test(v)) return v; const d = toDate(v); return d ? dayOf(d) + ' ' + clockOf(d) : ''; };
  const listCell = (list) => (v) => word(list, v), moneyCell = (v) => Number(v).toFixed(2);
  const CELLS = {
    phone: (v) => fmtPhone(v), step: listCell('step'), group: listCell('group'), source: listCell('source'), status: listCell('client_status'), package: listCell('package'), setup_paid_how: listCell('setup_paid_how'),
    schedule_b: listCell('schedule_b'), case_study: listCell('case_study'), outcome_reason: (v) => word(has(WORDS.lost_reason, v) ? 'lost_reason' : 'closed_reason', v),
    monthly_value: moneyCell, setup_value: moneyCell, monthly_fee: moneyCell, setup_fee: moneyCell, last_contact_at: stampCell, created_at: stampCell
  };
  function cell(key, v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    const s = plainText(has(CELLS, key) ? CELLS[key](v) : v).replace(/\r\n?/g, '\n');
    if (typeof v === 'number') return s;
    // A text that a spreadsheet would run as a formula gets an apostrophe in front, which makes it plain text.
    const safe = /^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/.test(s) ? "'" + s : s;
    return /[",\n\t;]|^\s|\s$/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }
  // columns = [{ key, title }], rows = [{ key: value }], as ac_export gives them. The mark in front tells Excel that accents are UTF-8.
  function toCsv(columns, rows) {
    return '\uFEFF' + [columns.map((c) => cell('', c.title))].concat(rows.map((r) => columns.map((c) => cell(c.key, r[c.key])))).map((line) => line.join(',') + '\r\n').join('');
  }

  /* ---------- text ---------- */

  // Control and invisible direction characters out, spaces tidied. `lines` keeps line breaks (notes).
  /* The same business (API.md): one way to compare, for the page and the made-up data. */
  // Two spellings of one name come out the same: letters and digits only, small, without accents, & read as "and". One without any letter or digit stays as typed.
  const plainName = (v) => (/[\p{L}\p{N}]/u.test(v || '') ? v.normalize('NFKD').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() : v || '');
  const ENDING = /^([\s\S]*[\p{L}\p{N}])[^\p{L}\p{N}]+(?:inc|ltd|limited|corp|corporation|incorporated|l\.?l\.?c|co)[^\p{L}\p{N}]*$/u;
  // Without Inc., Ltd. and the like, however many there are, as long as something stays.
  function shortName(v) {
    let s = (v || '').normalize('NFKD').toLowerCase();
    while (ENDING.test(s)) s = s.replace(ENDING, '$1');
    return plainName(s);
  }
  const sameName = (a, b) => !!a && !!b && (plainName(a) === plainName(b) || shortName(a) === shortName(b));
  // "Toronto, ON" is Toronto; "-" is no city.
  const plainCity = (v) => { const s = (v || '').split(',')[0]; return /[\p{L}\p{N}]/u.test(s) ? plainName(s) : ''; };
  const PLATFORMS = ('gmail.com googlemail.com outlook.com hotmail.com hotmail.ca live.com live.ca yahoo.com yahoo.ca icloud.com me.com mac.com aol.com msn.com proton.me protonmail.com rogers.com bell.net ' +
    'sympatico.ca shaw.ca telus.net cogeco.ca facebook.com instagram.com linktr.ee wixsite.com square.site business.site godaddysites.com weebly.com carrd.co linkedin.com yelp.com yelp.ca google.com goo.gl maps.app.goo.gl ' +
    'bit.ly wordpress.com blogspot.com shopify.com myshopify.com squarespace.com eventsource.ca weddingwire.ca gigsalad.com tiktok.com youtube.com x.com twitter.com').split(' ');
  // Internet providers, more free mail, and sites where each business has a page under one host: strangers have a mailbox or a page there. The same list as in the database (tests/test_parity.mjs compares them).
  const PROVIDERS = ('eastlink.ca bellaliant.net bellaliant.com bell.ca bellnet.ca nbnet.nb.ca aibn.com aliantzinc.ca aliant.net videotron.ca videotron.qc.ca teksavvy.com teksavvy.ca execulink.com ' +
    'execulink.ca xplornet.com xplornet.ca xplore.ca primus.ca distributel.net distributel.ca start.ca mts.net mymts.net sasktel.net telusplanet.net telusmail.net shawcable.com shawbiz.ca ' +
    'novuscom.net citywest.ca northwestel.net persona.ca cogeco.net cgocable.net cgocable.ca look.ca storm.ca magma.ca igs.net kos.net vianet.ca ontera.net onlink.net tbaytel.net nexicom.net ' +
    'wightman.ca hurontel.on.ca tnt21.com golden.net sentex.net sentex.ca interlog.com idirect.com pathcom.com ca.inter.net uniserve.com oricom.ca b2b2c.ca ebox.ca comcast.net verizon.net ' +
    'att.net sbcglobal.net bellsouth.net cox.net charter.net earthlink.net btinternet.com zoho.com zohomail.com gmx.com gmx.net gmx.de mail.com email.com fastmail.com fastmail.fm ' +
    'hushmail.com hush.com yandex.com yandex.ru mail.ru ymail.com rocketmail.com yahoo.fr yahoo.co.uk yahoo.co.in hotmail.fr hotmail.co.uk outlook.ca outlook.fr live.fr live.co.uk pm.me ' +
    'tutanota.com tuta.io duck.com hey.com inbox.com qq.com 163.com ' +
    'bellmts.net bellmts.ca mts.ca accesscomm.ca mnsi.net bmts.com quadro.net ncf.ca cyberus.ca canada.com rogers.ca mcsnet.ca platinum.ca isn.net lightspeed.ca island.net ' +
    'ripnet.com amtelecom.net bconnex.net csolve.net cgocable.com cablevision.qc.ca globetrotter.net telebecinternet.com derytele.com sogetel.net maskatel.net fibernetics.ca ' +
    'vmedia.ca acanac.net acanac.ca carrytel.ca altimatel.com optonline.net optimum.net windstream.net centurylink.net frontier.com frontiernet.net rr.com twc.com ' +
    'roadrunner.com juno.com netzero.net aim.com mindspring.com q.com embarqmail.com suddenlink.net cableone.net tds.net atlanticbb.net wowway.com cincinnatibell.net ' +
    'pacbell.net swbell.net ameritech.net prodigy.net netscape.net usa.net hotmail.de live.nl outlook.de yahoo.com.au web.de t-online.de orange.fr free.fr laposte.net ' +
    'virginmedia.com sky.com talktalk.net ntlworld.com bigpond.com naver.com 126.com sina.com rediffmail.com mailbox.org posteo.de proton.ch protonmail.ch tutamail.com ' +
    'tuta.com homestars.com houzz.com yellowpages.ca kijiji.ca booksy.com fresha.com pinterest.com threads.net wix.com').split(' ');
  // The host of a website or, with domainOf, only one that can be the business's own: free mail and platforms never are.
  function hostOf(url) {
    const v = String(url || '').trim().toLowerCase();
    if (!v || /^(mailto|tel|sms|javascript|data|file):/.test(v) || (/^[a-z][a-z0-9+.-]*:\/\//.test(v) && !/^https?:\/\//.test(v))) return null;
    const host = v.replace(/^https?:\/\//, '').replace(/^\/\//, '').split(/[/?#]/)[0].replace(/^.*@/, '').replace(/:[0-9]*$/, '').replace(/\.$/, '').replace(/^www\./, '');
    return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(host) ? host : null;
  }
  const under = (list, d) => list.some((b) => d === b || d.endsWith('.' + b));
  function domainOf(website) { const d = hostOf(website); return d && !under(PLATFORMS, d) ? d : null; }
  // One that says whose business it is: not at an internet provider either.
  function ownDomain(website) { const d = domainOf(website); return d && !under(PROVIDERS, d) ? d : null; }

  function cleanText(v, lines) {
    let s = String(v === null || v === undefined ? '' : v).replace(/\r\n?/g, '\n');
    s = s.replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g, '');
    if (!lines) return s.replace(/[\u0000-\u001F\u007F-\u009F\s]+/g, ' ').trim();
    return s.replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g, '').replace(/[ \t]+\n/g, '\n').trim();
  }
  // A long name inside a sentence or a message, cut at a word.
  function short(v, max) {
    const s = cleanText(v), n = max || 60;
    return s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '') + '…';
  }
  // Text from outside, as it is shown: characters that turn the reading direction round could make a name read as something else. Line breaks and real Arabic or Hebrew stay.
  const plainText = (v) => String(v).replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtNumber = (n) => new Intl.NumberFormat('en-CA').format(Number(n) || 0);
  const plural = (n, one, many) => fmtNumber(n) + ' ' + (n === 1 ? one : many || one + 's');

  /* ---------- phone: kept as digits with the country code (14165550123), as the prospect tracker keeps it ---------- */

  function parsePhone(input) {
    const s = cleanText(input).replace(/^tel:/i, '').replace(/[\u2010-\u2015\u2212]/g, '-');   // the long dashes web pages use
    if (!s || /[^0-9+().\-\s]/.test(s)) return null;   // "ext 4" would silently change the number: refused, not guessed
    let d = s.replace(/\D/g, '');
    if (s.charAt(0) === '+') { if (d.length < 8 || d.length > 15 || d.charAt(0) === '0') return null; }
    else if (d.length === 10) d = '1' + d;
    else if (d.length !== 11 || d.charAt(0) !== '1') return null;
    if (d.charAt(0) === '1' && !/^1[2-9]\d{2}[2-9]\d{6}$/.test(d)) return null;
    return d;
  }
  // Stored values can be older than our rules: digits alone with another country code are accepted for showing.
  function storedPhone(v) {
    const p = parsePhone(v);
    if (p) return p;
    const d = String(v === null || v === undefined ? '' : v).trim();
    return /^[2-9]\d{10,14}$/.test(d) ? d : null;
  }
  function fmtPhone(v) {
    const d = storedPhone(v);
    if (!d) return cleanText(v);
    const m = /^1(\d{3})(\d{3})(\d{4})$/.exec(d);
    return m ? '(' + m[1] + ') ' + m[2] + '-' + m[3] : '+' + d;
  }
  function telHref(v) { const d = storedPhone(v); return d ? 'tel:+' + d : null; }

  /* ---------- money: Canadian dollars ---------- */

  let money0 = null, money2 = null;
  function fmtMoney(v) {
    if (v === null || v === undefined || v === '' || !isFinite(Number(v))) return '';
    const n = Math.round(Number(v) * 100) / 100;
    if (!money0) {
      const base = { style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol' };
      money0 = new Intl.NumberFormat('en-CA', Object.assign({ minimumFractionDigits: 0, maximumFractionDigits: 0 }, base));
      money2 = new Intl.NumberFormat('en-CA', Object.assign({ minimumFractionDigits: 2, maximumFractionDigits: 2 }, base));
    }
    return (Number.isInteger(n) ? money0 : money2).format(n);
  }
  function parseMoney(input) {
    const s = cleanText(input).replace(/^\$\s*/, '').replace(/\s*\$$/, '');
    if (!/^((\d+|\d{1,3}([, ]\d{3})+)(\.\d{0,2})?|\.\d{1,2})$/.test(s)) return null;
    const n = Number(s.replace(/[, ]/g, ''));
    return n <= LIMITS.money ? n : null;
  }

  /* ---------- links and addresses ---------- */

  // Only http and https, no user name tricks, a real host name. Anything else gives null, so no link is drawn.
  function safeUrl(input) {
    const s = String(input === null || input === undefined ? '' : input).trim();
    if (!s || /[\s\u0000-\u001F\u007F\\]/.test(s)) return null;
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(u.hostname)) return null;
    return u.href;
  }
  // "www.example.com/" -> "example.com": what a person reads
  function urlWords(input) {
    const u = safeUrl(input);
    return u ? u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') : cleanText(input);
  }
  const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
  function parseEmail(input) {
    const s = cleanText(input).toLowerCase();
    return s.length <= 254 && EMAIL_RE.test(s) && !s.includes('..') ? s : null;
  }
  // An address nobody reads: an answer to it is lost.
  const noReply = (v) => /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster)([-_.+\d][^@]*)?@/i.test(String(v || '').trim());
  function mailHref(v) { const e = parseEmail(v); return e ? 'mailto:' + e.replace(/[%+]/g, encodeURIComponent) : null; }
  function parseInstagram(input) {
    const s = cleanText(input).toLowerCase().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, '').replace(/[/?#].*$/, '').replace(/^@+/, '');
    return /^[a-z0-9._]{1,30}$/.test(s) ? s : null;
  }
  function instagramHref(v) { const h = parseInstagram(v); return h ? 'https://www.instagram.com/' + h + '/' : null; }

  /* ---------- forms ---------- */

  const NAMES = ['business', 'contact_name', 'referrer_name', 'legal_name'];   // the database keeps names shorter than other lines
  // One typed box -> { value } or { error }. Empty = null (a patch reads null as "clear it").
  function readField(f, raw) {
    if (f.type === 'check') return { value: raw === true };
    const text = f.type === 'password' ? String(raw === null || raw === undefined ? '' : raw) : cleanText(raw, f.type === 'textarea');
    if (!text) {
      if (!f.required) return { value: null };
      return { error: f.requiredWords || (f.options ? 'Pick one.' : 'Fill this in: ' + (f.label || fieldWord(f.name)).toLowerCase() + '.') };
    }
    const max = f.max || (f.type === 'textarea' ? LIMITS.notes : NAMES.includes(f.name) ? LIMITS.name : LIMITS.line);
    if (text.length > max) return { error: 'Keep this to ' + fmtNumber(max) + ' characters. It has ' + fmtNumber(text.length) + '.' };
    const pick = { tel: parsePhone, email: parseEmail, instagram: parseInstagram, website: safeUrl }[f.type];
    if (pick) {
      const v = pick(text);
      return v === null ? { error: FIELD_ERRORS[f.type === 'tel' ? 'phone' : f.type] } : { value: v };
    }
    if (f.type === 'money') {
      const n = parseMoney(text);
      return n === null ? { error: 'Enter an amount from 0 to 99,999.99, like 349 or 349.50.' } : { value: n };
    }
    if (f.type === 'whole') {
      const n = /^\d{1,6}$/.test(text) ? Number(text) : NaN;
      const lo = f.min === undefined ? 0 : f.min, hi = f.most === undefined ? 999999 : f.most;
      return n >= lo && n <= hi ? { value: n } : { error: 'Enter a whole number from ' + lo + ' to ' + fmtNumber(hi) + '.' };
    }
    if (f.type === 'date') {
      if (!isYmd(text)) return { error: 'Pick a date.' };
      if (f.minDate && text < f.minDate) return { error: 'Pick ' + fmtDay(f.minDate) + ' or later.' };
      const last = typeof f.maxDate === 'function' ? f.maxDate() : f.maxDate;   // a function = asked when he saves: a sheet may stay open past midnight
      if (last && text > last) return { error: 'Pick ' + fmtDay(last) + ' or earlier.' };
      return { value: text };
    }
    if (f.type === 'time') return /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? { value: text } : { error: 'Enter a time, like 2:30 pm.' };
    if (f.options && !f.options.some((o) => String(o.value) === text)) return { error: 'Pick one from the list.' };
    return { value: text };
  }
  function readForm(fields, raw) {
    const values = {}, errors = {};
    let first = null;
    fields.forEach((f) => {
      const r = readField(f, raw[f.name]);
      if (r.error) { errors[f.name] = r.error; first = first || f.name; } else values[f.name] = r.value;
    });
    return { values, errors, first, ok: first === null };
  }

  /* ---------- connection key ---------- */

  function jwtClaims(s) {
    const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]*$/.exec(s);
    if (!m) return null;
    try {
      const c = JSON.parse(atob(m[2].replace(/-/g, '+').replace(/_/g, '/')));
      return c && typeof c === 'object' ? c : null;
    } catch (e) { return null; }
  }
  const SECRET_WORDS = 'That is a secret key. It opens everything, so it must never be put in a web page. It was not saved. Copy the publishable key instead.';
  // { ok: true, key } or { ok: false, secret, words }. Anything that is not clearly a public key is refused.
  function checkKey(input, projectUrl) {
    const lines = String(input === null || input === undefined ? '' : input).split(/[\r\n]+/).map((x) => cleanText(x)).filter(Boolean);
    const all = lines.join('').replace(/\s+/g, '');   // a key copied over two lines is still one key
    const s = all.replace(/^["'`]+|["'`,;]+$/g, '');
    const no = (words, secret) => ({ ok: false, secret: !!secret, words });
    if (!s) return no('Paste the connection key.');
    // Looked for anywhere in what was pasted: "Bearer ...", NAME=..., a whole settings file.
    const loose = lines.some((x) => /\s/.test(x));   // more than a key: words before or after it, or the key twice
    const tokens = (loose ? lines.join(' ') : all).match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]*)?/g) || [];
    if (/sb_secret_|sbp_|service_role|postgres(ql)?:\/\//i.test(all) || tokens.some((t) => (jwtClaims(t.split('.').length === 3 ? t : t + '.') || {}).role !== 'anon')) return no(SECRET_WORDS, true);
    if ((loose && /sb_publishable_|eyJ/.test(all)) || all.split('sb_publishable_').length > 2) return no('Paste the key by itself, once, with nothing before or after it.');
    if (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(s)) return { ok: true, key: s };
    const claims = jwtClaims(s);
    if (claims) {
      if (claims.role !== 'anon') return no(SECRET_WORDS, true);
      const m = /^https:\/\/([a-z0-9]+)\.supabase\.co/i.exec(projectUrl || '');
      if (m && claims.ref && claims.ref !== m[1]) return no('That key belongs to a different project. Copy the key from the CRM project.');
      return { ok: true, key: s };
    }
    return no('That does not look like a connection key. It starts with sb_publishable_ and is one long line.');
  }

  /* ---------- where the page runs ---------- */

  const isLocalHost = (h) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
  function safeProject(url) { return typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) ? url.replace(/\/$/, '') : null; }
  // 'mock' | 'ask_local' (look for the local server's settings) | 'real' | 'not_set_up'. Made-up data never appears on a published page.
  function pickMode(where) {
    const local = isLocalHost(where.hostname);
    if (local && new URLSearchParams(where.search || '').get('mock') === '1') return 'mock';
    if (safeProject(where.url)) return 'real';
    return local ? 'ask_local' : 'not_set_up';
  }
  // The local server's answer counts only when it points back at this computer.
  function localConfig(o) {
    if (!o || typeof o !== 'object' || typeof o.url !== 'string' || typeof o.key !== 'string' || !o.key) return null;
    let u;
    try { u = new URL(o.url); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol) || !isLocalHost(u.hostname) || checkKey(o.key).secret) return null;
    return { url: o.url.replace(/\/$/, ''), key: o.key };
  }

  /* ---------- addresses inside the page: #/prospect/<id>?step=new ---------- */

  function parseHash(hash) {
    const s = String(hash || '').replace(/^#\/?/, '');
    const cut = s.indexOf('?');
    const path = (cut === -1 ? s : s.slice(0, cut)).replace(/\/+$/, '');
    const query = {};
    if (cut !== -1) new URLSearchParams(s.slice(cut + 1)).forEach((v, k) => { query[k] = v; });
    return { path, query };
  }
  function buildHash(path, query) {
    const q = new URLSearchParams();
    Object.keys(query || {}).forEach((k) => { const v = query[k]; if (v !== null && v !== undefined && v !== '') q.set(k, String(v)); });
    const t = q.toString();
    return '#/' + path + (t ? '?' + t : '');
  }
  // 'prospect/:id' against 'prospect/abc' -> { id: 'abc' }; no match -> null. An ':id' must be a real record id.
  function matchPath(pattern, path) {
    const a = pattern.split('/'), b = path.split('/');
    if (a.length !== b.length) return null;
    const params = {};
    for (let i = 0; i < a.length; i++) {
      if (a[i].charAt(0) !== ':') { if (a[i] !== b[i]) return null; continue; }
      let v;
      try { v = decodeURIComponent(b[i]); } catch (e) { return null; }
      if (!v || (a[i] === ':id' && !UUID_RE.test(v))) return null;
      params[a[i].slice(1)] = v;
    }
    return params;
  }

  const TEXT_SIZES = [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }];
  const textSize = (v) => (TEXT_SIZES.some((s) => s.value === v) ? v : 'medium');
  const isId = (s) => typeof s === 'string' && UUID_RE.test(s);

  return {
    TZ, LIMITS, WORDS, FIELDS, ERRORS, TEXT_SIZES,
    OWNS_ERRORS, word, choices, humanize, fieldWord, changeWords, errorWords, plural, fmtNumber, plainName, sameName, plainCity, hostOf, domainOf, ownDomain, PLATFORMS, PROVIDERS, cleanText, plainText, short, upperFirst,
    toDate, isYmd, dayOf, todayYmd, addDays, shiftMonth, monthTitle, monthGrid, daysBetween, fmtDay, dayWords, fmtTime, fmtStamp, agoWords, momentOf, clockOf, dayHead, timelineWords, byDay, isLong, toCsv,
    parsePhone, fmtPhone, telHref, fmtMoney, parseMoney, safeUrl, urlWords, parseEmail, mailHref, noReply, parseInstagram, instagramHref,
    readField, readForm, checkKey, isLocalHost, pickMode, safeProject, localConfig, parseHash, buildHash, matchPath, textSize, isId
  };
});
