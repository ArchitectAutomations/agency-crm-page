// The one invented dataset: used by the page's mock mode (window.AC_MADE_UP) and by the local database loader
// (tools/lib/seed.mjs). Every business, person and message here is made up: phones are 555-01xx, sites end in .example,
// Instagram handles in ..example (Instagram allows no two dots in a row, so nobody can have one).
//
// Dates are whole days from today (-3 = three days ago, 2 = in two days), so it always looks current.
//   day(n)          -> 'YYYY-MM-DD' in Toronto        at(n, 'HH:MM') -> ISO moment (never later than now when n <= 0)
//   uid('p07')      -> the row's id, the same in the mock and in the database (p prospect, t sent message, i message in, d draft,
//                      u sent mail the machine could not place, k contact, c client, r reminder, e change)
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.AC_MADE_UP = make();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  // ---------- helpers ----------
  var ZONE = 'America/Toronto';
  function day(n, base) {
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(base || new Date());
    return new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  }
  function wall(ms) { // the Toronto clock at a moment, read as if it were UTC
    var p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  }
  function at(n, time, base) {
    var now = Math.floor((base || new Date()).getTime() / 1000) * 1000;
    var want = Date.parse(day(n, base) + 'T' + (time || '10:00') + ':00Z');
    var ms = want - (wall(want) - want);
    ms = want - (wall(ms) - ms);
    return new Date(n <= 0 ? Math.min(ms, now - 60000) : ms).toISOString();
  }
  var PREFIX = { p: 'a0', t: 'b0', i: 'b1', d: 'b2', u: 'b3', k: 'c0', c: 'c1', r: 'd0', e: 'e0' };
  function uid(key) {
    return key ? PREFIX[key[0]] + '000000-0000-4000-8000-' + ('000000000000' + key.slice(1)).slice(-12) : null;
  }
  function shortId(n) {
    var abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', v = n * 7919 + 2000003, s = '';
    for (var i = 0; i < 5; i++) { s = abc[v % 31] + s; v = Math.floor(v / 31); }
    return s;
  }
  function numbered(letter, rows) {
    rows.forEach(function (r, i) { r.key = letter + ('0' + (i + 1)).slice(-2); r.id = uid(r.key); });
    return rows;
  }

  // ---------- prospects ----------
  // P(number, business, person, category, city, province, step, more). What `more` leaves out is empty; status is active and source cold.
  //   site: 'x' -> https://x.example/      email: 'info' -> the outreach machine's address, info@x.example
  //   notes, direct_email, monthly_value, setup_value, lost_note, reply_dealt, added_by_hand and the extra steps (call_done, proposal_sent)
  //   are the CRM's own (ac_prospect_extra); outreach_notes is the machine's notes column.
  var prospects = [];
  function P(n, business, contact, category, city, province, step, more) {
    var key = 'p' + ('0' + n).slice(-2);
    var o = {
      key: key, id: uid(key), short_id: shortId(n), business: business, contact_name: contact, role: null, category: category, city: city, province: province,
      step: step, status: 'active', source: 'cold', phone: null, website: null, domain: null, instagram: null, email: null, channel: null,
      referrer_name: null, referral_date: null, reply_date: null, call_date: null, outcome_reason: null, outreach_notes: null,
      rating: null, review_count: null, scores: null, maps_url: null, opted_out: false, bounced: null, is_test: false, added: -30,
      added_by_hand: false, notes: null, direct_email: null, monthly_value: null, setup_value: null, lost_note: null, reply_dealt: null,
    };
    for (var k in more) if (k !== 'site') o[k] = more[k];
    if (more.site) { o.domain = more.site + '.example'; o.website = 'https://' + o.domain + '/'; }
    if (o.email) o.email = o.email + '@' + o.domain;
    prospects.push(o);
  }

  // New, added by hand (by Kevin or Grok Bot): `reserve`, so the outreach machine leaves them alone
  P(1, 'Wobbly Kettle Heating', 'Dana Quill', 'HVAC', 'Toronto', 'ON', 'new', { status: 'reserve', phone: '14165550101', site: 'wobbly-kettle', source: 'referral', referrer_name: 'Marla Finch', referral_date: -2, added: -2, added_by_hand: true, monthly_value: 349, setup_value: 1200, notes: 'Marla says he misses calls while on a roof.' });
  P(2, 'Purple Walrus Plumbing', null, 'plumber', 'Mississauga', 'ON', 'new', { status: 'reserve', phone: '19055550102', added: -1, added_by_hand: true, source: 'warm' });
  P(3, 'Tin Whistle Electric', 'Oona Marsh', 'electrician', 'Hamilton', 'ON', 'new', { status: 'reserve', source: 'warm', added: -9, added_by_hand: true, website: 'http://www.Tin-Whistle.example', domain: 'tin-whistle.example', instagram: 'https://www.instagram.com/TinWhistle..Example/?hl=en' }); // untidy on purpose, as people paste them
  P(4, 'Nine Moons Mobile Bar', 'Teo Brandt', 'mobile bar', 'Vaughan', 'ON', 'new', { status: 'reserve', phone: '16475550104', instagram: 'ninemoonsbar..example', added: 0, added_by_hand: true, source: 'warm', direct_email: 'teo@ninemoons.example' });
  // Contacted
  P(5, 'Gentle Badger Roofing', 'Priya Lund', 'roofing contractor', 'Brampton', 'ON', 'contacted', { phone: '19055550105', site: 'gentle-badger', email: 'info', channel: 'email', rating: 4.6, review_count: 88, scores: [2, 2, 1, 2], added: -21, outreach_notes: 'Found on the map, week 1.', direct_email: 'priya@lund-family.example' }); // follow-up due
  P(6, "O'Fictional's Drains & Things", "Sean O'Fictional", 'plumber', 'Ottawa', 'ON', 'contacted', { phone: '16135550106', site: 'ofictional-drains', email: 'hello', channel: 'email', rating: 4.9, review_count: 212, scores: [2, 3, 2, 2], added: -20 });
  P(7, 'Sparkle Otter Party Rentals 🦦', 'Mei-Lin Farrow', 'event rentals', 'Markham', 'ON', 'contacted', { instagram: 'sparkleotter..example', channel: 'instagram_dm', rating: 5, review_count: 14, added: -16 });
  P(8, '<b>Bold</b> & Sons Roofing <script>', 'Bill Bold', 'roofing contractor', 'London', 'ON', 'contacted', { phone: '15195550108', site: 'bold-and-sons', email: 'office', channel: 'email', added: -12 });
  P(9, 'Café Mirage Mobile Bar', 'Zoé Lachance-Demers', 'mobile bar', 'Toronto', 'ON', 'contacted', { instagram: 'cafemirage..example', channel: 'instagram_dm', added: -14, notes: 'Weddings only, May to October.' });
  P(10, 'The Extraordinarily Long-Winded Family Heating, Cooling, Ventilation, Fireplace, Water Heater and Indoor Air Comfort Company of Upper Canada Since Tuesday', 'Bartholomew Featherstonehaugh-Montgomery III', 'HVAC', 'Richmond Hill', 'ON', 'contacted', { role: 'Founder, owner and chief everything officer', phone: '19055550110', site: 'extraordinarily-long-winded-family-heating', email: 'bartholomew.featherstonehaugh', channel: 'email', added: -11 });
  P(11, '=2+2 Electric', 'Ada Sumner', 'electrician', 'Calgary', 'AB', 'contacted', { phone: '14035550111', site: 'two-plus-two-electric', email: 'ada', channel: 'email', added: -10 });
  P(12, 'Lost Mitten Catering', null, 'catering', 'Winnipeg', 'MB', 'contacted', { phone: '12045550112', site: 'lost-mitten', email: 'kitchen', channel: 'email', bounced: -5, added: -9 });
  P(13, 'Quiet Thunder DJs', 'Rhys Okafor', 'wedding DJ', 'Oakville', 'ON', 'contacted', { phone: '12895550113', source: 'referral', referrer_name: 'Marla Finch', referral_date: -8, instagram: 'quietthunder..example', channel: 'instagram_dm', added: -8 });
  P(14, 'Paper Lantern Photo Booths', 'Ines Calloway', 'photo booth rental', 'Burlington', 'ON', 'contacted', { phone: '12895550114', source: 'warm', added: -40, added_by_hand: true, notes: 'Met at the spring trade fair.\nLikes texts, not calls.', website: 'HTTP://WWW.Paper-Lantern.example/Booths', domain: 'paper-lantern.example', instagram: '@PaperLantern..Example' });
  // Replied
  P(15, 'Marmalade Moose Heating', 'Gus Pennington', 'HVAC', 'Barrie', 'ON', 'replied', { phone: '17055550115', site: 'marmalade-moose', email: 'gus', channel: 'email', reply_date: -1, rating: 4.7, review_count: 61, scores: [3, 2, 2, 2], added: -15 });
  P(16, 'Velvet Pickle Mobile Bar', 'Noor Haddad', 'mobile bar', 'Toronto', 'ON', 'replied', { instagram: 'velvetpickle..example', channel: 'instagram_dm', reply_date: 0, added: -9 });
  P(17, 'Brass Turtle Plumbing', 'Leo Vance', 'plumber', 'Guelph', 'ON', 'replied', { phone: '15195550117', site: 'brass-turtle', email: 'leo', channel: 'email', reply_date: -6, added: -20, monthly_value: 349 }); // answered
  P(18, 'Hopscotch Event Rentals', 'Tamsin Ode', 'event rentals', 'Pickering', 'ON', 'replied', { phone: '12895550118', source: 'warm', reply_date: -3, added: -25, added_by_hand: true });
  P(19, 'Snowglobe Electric', 'Ravi Castellan', 'electrician', 'Edmonton', 'AB', 'replied', { phone: '17805550119', site: 'snowglobe-electric', email: 'ravi', channel: 'email', reply_date: -12, added: -30 }); // answered, no next step
  // Call booked, call done
  P(20, 'Tall Teacup Catering', 'Bea Molina', 'catering', 'Toronto', 'ON', 'call_booked', { phone: '14165550120', source: 'warm', reply_date: -6, call_date: 0, added: -18, added_by_hand: true, monthly_value: 499, setup_value: 1500 });
  P(21, 'Clever Pebble HVAC', 'Owen Tran', 'HVAC', 'Milton', 'ON', 'call_booked', { phone: '19055550121', site: 'clever-pebble', email: 'owen', channel: 'email', reply_date: -5, call_date: 0, added: -22, monthly_value: 349, setup_value: 1200 });
  P(22, 'Midnight Otter Bartending', 'Cass Willow', 'mobile bar', 'Ajax', 'ON', 'call_booked', { phone: '12895550122', instagram: 'midnightotter..example', channel: 'instagram_dm', reply_date: -2, call_date: 2, added: -13, reply_dealt: -1 });
  P(23, 'Rubber Duck Drain Service', 'Hal Petrov', 'plumber', 'Halifax', 'NS', 'call_booked', { phone: '19025550123', source: 'referral', referrer_name: 'Owen Tran', referral_date: -20, reply_date: -15, reply_dealt: -14, call_date: -1, added: -20, added_by_hand: true }); // booked for yesterday, no result
  P(24, 'Lopsided Ladder Roofing', 'Fern Abbott', 'roofing contractor', 'Oshawa', 'ON', 'call_done', { phone: '12895550124', source: 'warm', reply_date: -11, call_date: -4, added: -28, added_by_hand: true, monthly_value: 349, setup_value: 1200, notes: 'Two crews. Quotes by hand on Sundays.' });
  P(25, 'Honest Pigeon Photo Booths', 'Ximena Rowe', 'photo booth rental', 'Vaughan', 'ON', 'call_done', { instagram: 'honestpigeon..example', channel: 'instagram_dm', reply_date: -13, call_date: -8, added: -26 }); // no next step
  // Wants a price, proposal sent
  P(26, 'Crooked Compass Movers', 'Idris Vale', 'moving company', 'Toronto', 'ON', 'wants_price', { phone: '14165550126', source: 'warm', reply_date: -7, call_date: -3, added: -19, added_by_hand: true, monthly_value: 449, setup_value: 1500 });
  P(27, 'Pocket Anvil Metalworks', 'Greta Sorensen', 'metal fabrication', 'Kitchener', 'ON', 'wants_price', { phone: '15195550127', site: 'pocket-anvil', email: 'greta', channel: 'email', reply_date: -9, added: -24, reply_dealt: -8 });
  P(28, 'Seven Umbrellas Tent Rental', 'Jonah Pike', 'event rentals', 'Niagara Falls', 'ON', 'proposal_sent', { phone: '12895550128', source: 'warm', reply_date: -20, call_date: -14, added: -35, added_by_hand: true, monthly_value: 749.5, setup_value: 1500, direct_email: 'jonah@seven-umbrellas.example' }); // mail both ways through his own address
  P(29, 'Laughing Radiator Co', 'Sunniva Berg', 'HVAC', 'Surrey', 'BC', 'proposal_sent', { phone: '16045550129', source: 'referral', referrer_name: 'Greta Sorensen', referral_date: -30, reply_date: -25, reply_dealt: -24, call_date: -18, added: -30, added_by_hand: true, monthly_value: 549, setup_value: 0 });
  // Won. p30-p33 and p46 have a client record; p34 has none
  P(30, 'Copper Teapot Bar Co', 'Wren Aldous', 'mobile bar', 'Toronto', 'ON', 'won', { phone: '16475550130', instagram: 'copperteapot..example', channel: 'instagram_dm', reply_date: -80, call_date: -74, added: -95, monthly_value: 499, setup_value: 1200, direct_email: 'wren@copperteapot.example' });
  P(31, 'Sleepy Fox Heating & Air', 'Milo Hartigan', 'HVAC', 'Newmarket', 'ON', 'won', { phone: '19055550131', site: 'sleepy-fox', email: 'milo', channel: 'email', reply_date: -40, call_date: -35, added: -55, monthly_value: 349, setup_value: 1200 });
  P(32, 'Upside Down Cake Catering', 'Lola Byrne', 'catering', 'Brampton', 'ON', 'won', { phone: '19055550132', source: 'referral', referrer_name: 'Wren Aldous', referral_date: -24, reply_date: -22, reply_dealt: -21, call_date: -16, added: -24, added_by_hand: true, monthly_value: 349, setup_value: 900 });
  P(33, 'Borrowed Ladder Handyman', 'Stan Whitlock', 'handyman', 'Toronto', 'ON', 'no', { phone: '14165550133', source: 'warm', reply_date: -120, added: -130, added_by_hand: true, opted_out: true, outcome_reason: 'opted_out' }); // a client the machine marked as asked to stop
  P(34, 'Velcro Giraffe Balloons', 'Pia Lindqvist', 'balloon decor', 'Whitby', 'ON', 'won', { phone: '12895550134', source: 'warm', reply_date: -45, call_date: -38, added: -60, added_by_hand: true });
  // Lost, not interested, asked to stop
  P(35, 'Double Parked Towing', 'Rex Malloy', 'towing', 'Scarborough', 'ON', 'lost', { phone: '14165550135', source: 'warm', reply_date: -30, call_date: -26, outcome_reason: 'price', lost_note: 'Wanted something under 100 a month.', added: -42, added_by_hand: true });
  P(36, 'Sideways Sink Plumbing', 'Edie Marsh', 'plumber', 'Regina', 'SK', 'lost', { phone: '13065550136', site: 'sideways-sink', email: 'edie', channel: 'email', reply_date: -33, outcome_reason: 'went_quiet', added: -50 });
  P(37, 'Glass Slipper Limo', null, 'limousine', 'Toronto', 'ON', 'no', { site: 'glass-slipper-limo', email: 'bookings', channel: 'email', outcome_reason: 'no_reply', added: -45 }); // both messages sent, nothing back: finished
  P(38, 'Please Stop Paving', 'Vera Knox', 'paving', 'Kingston', 'ON', 'no', { phone: '16135550138', site: 'please-stop-paving', email: 'vera', channel: 'email', opted_out: true, outcome_reason: 'opted_out', added: -27 });
  P(39, 'Once Asked Electric', 'Tobias Reed', 'electrician', 'Vancouver', 'BC', 'contacted', { phone: '16045550139', site: 'once-asked-electric', email: 'tobias', channel: 'email', added: -23 }); // only its phone is on the stop list
  // The outreach machine's own groups: found, drafted, ready, on hold, left out
  P(40, 'Jellybean Junction Party Hall', null, 'event venue', 'Mississauga', 'ON', 'new', { status: 'found', phone: '19055550140', site: 'jellybean-junction', rating: 4.2, review_count: 35, scores: [2, 1, 2, null], maps_url: 'https://maps.example/jellybean-junction', added: -6 });
  P(41, 'Accordion Alley Movers', null, 'moving company', 'Hamilton', 'ON', 'new', { status: 'drafted', site: 'accordion-alley', channel: 'email', rating: 4.4, review_count: 52, scores: [2, 2, 2, 1], added: -7 });
  P(42, 'Friendly Cactus Heating', 'Abel Nyman', 'HVAC', 'Oakville', 'ON', 'new', { status: 'ready', phone: '12895550142', site: 'friendly-cactus', email: 'abel', channel: 'email', rating: 4.8, review_count: 120, scores: [3, 3, 2, 2], added: -7 }); // only ever got a test-mode send
  P(43, 'Cardboard Castle Bounce', null, 'bouncy castles', 'Markham', 'ON', 'new', { status: 'reserve', phone: '19055550143', added: -33 });
  P(44, 'Mega Generic Franchise #12', null, 'plumber', 'Toronto', 'ON', 'new', { status: 'excluded', phone: '14165550144', site: 'mega-generic', outcome_reason: 'franchise', added: -33 });
  // Must never show anywhere
  P(45, 'TEST ROW, MUST NEVER SHOW', 'Kevin', 'test', 'Toronto', 'ON', 'contacted', { phone: '14165550199', is_test: true, added: -10 });
  // The row that came with a client added by hand
  P(46, 'Yesterday’s News Print Shop', 'Otto Blum', 'print shop', 'Toronto', 'ON', 'won', { status: 'reserve', phone: '14165550146', site: 'yesterdays-news', source: 'warm', added: -202, added_by_hand: true, direct_email: 'otto@yesterdays-news.example' });

  // ---------- messages the outreach machine sent (the loader adds the sender's block every real one ends with; it is not kept here) ----------
  // T(prospect, day, time, code, text, more): M1-E / M2-E email; M1-Q, M2, M4 Instagram; null = a reply Kevin sent by hand
  var touches = [];
  function T(p, d, time, code, text, more) {
    var o = {
      p: p, day: d, time: time, code: code, text: text, status: 'sent', sink: false, fail_reason: null, variant: null,
      channel: !code || /E$/.test(code) ? 'email' : 'instagram_dm',
      kind: !code ? 'reply' : code === 'M4' ? 'referral' : /^M2/.test(code) ? 'follow_up' : 'first',
      subject: code === 'M1-E' ? 'A quick question about enquiries' : null,
    };
    for (var k in more) o[k] = more[k];
    touches.push(o);
  }
  var ASK = 'One question: when an enquiry comes in while you are on a job or after hours, what happens to it?';
  var ASK_IG = 'One question: when someone asks you for a price, how do you send it to them today?';
  var AGAIN = 'I wrote a few days ago, so this is a short note in case it got buried. No pressure, and this is my last note.';
  T('p05', -9, '10:12', 'M1-E', 'Hi Priya,\n\nI saw you do flat roofs and shingles in Brampton. ' + ASK);
  T('p06', -4, '11:05', 'M1-E', 'Hi Sean,\n\nI saw you clear drains on weekends too. ' + ASK);
  T('p07', -6, '13:20', 'M1-Q', 'Hi Mei-Lin, the otter balloon arch made me smile. ' + ASK_IG);
  T('p08', -2, '14:31', 'M1-E', 'Hi Bill,\n\nI saw you repair storm damage in London. ' + ASK);
  T('p09', -8, '12:02', 'M1-Q', 'Hi Zoé, the smoked maple cocktail looks great. ' + ASK_IG);
  T('p09', -1, '12:45', 'M2', 'Hi Zoé, Kevin again, in case my last message got buried. I was only curious how you send prices today.', { variant: 'quote' });
  T('p10', -1, '09:33', 'M1-E', 'Hi Bartholomew,\n\nI saw you look after water heaters as well as furnaces. ' + ASK);
  T('p11', -3, '15:15', 'M1-E', 'Hi Ada,\n\nI saw you install car chargers in Calgary. ' + ASK);
  T('p12', -5, '10:01', 'M1-E', 'Hi there,\n\nI saw you cater office lunches in Winnipeg. ' + ASK);
  T('p13', -7, '16:10', 'M4', 'Hi Rhys, Marla Finch suggested I get in touch, so this message follows their referral. ' + ASK_IG, { variant: 'event' });
  T('p15', -8, '09:48', 'M1-E', 'Hi Gus,\n\nI saw you answer furnace calls around Barrie. ' + ASK);
  T('p16', -5, '17:22', 'M1-Q', 'Hi Noor, the pickle martini is a first for me. ' + ASK_IG);
  T('p17', -14, '10:20', 'M1-E', 'Hi Leo,\n\nI saw you do emergency plumbing in Guelph. ' + ASK);
  T('p17', -5, '08:55', null, 'Thanks Leo. Would Thursday or Friday suit you for a ten minute call?');
  T('p19', -21, '11:11', 'M1-E', 'Hi Ravi,\n\nI saw you wire basements in Edmonton. ' + ASK);
  T('p19', -11, '09:02', null, 'Good question, Ravi. It works with the phone number you already have.');
  T('p21', -13, '10:44', 'M1-E', 'Hi Owen,\n\nI saw you service heat pumps in Milton. ' + ASK);
  T('p22', -8, '13:05', 'M1-Q', 'Hi Cass, the midnight menu is a lovely idea. ' + ASK_IG);
  T('p25', -20, '12:30', 'M1-Q', 'Hi Ximena, the pigeon props are brilliant. ' + ASK_IG);
  T('p27', -16, '10:10', 'M1-E', 'Hi Greta,\n\nI saw you build railings to order. ' + ASK);
  T('p30', -88, '15:00', 'M1-Q', 'Hi Wren, the copper bar cart looks great. ' + ASK_IG);
  T('p31', -48, '10:25', 'M1-E', 'Hi Milo,\n\nI saw you look after furnaces around Newmarket. ' + ASK);
  T('p36', -44, '10:52', 'M1-E', 'Hi Edie,\n\nI saw you fix sinks across Regina. ' + ASK);
  T('p37', -38, '11:40', 'M1-E', 'Hi there,\n\nI saw you drive wedding parties. ' + ASK);
  T('p37', -32, '10:05', 'M2-E', 'Hi there, ' + AGAIN);
  T('p38', -19, '10:15', 'M1-E', 'Hi Vera,\n\nI saw you pave driveways in Kingston. ' + ASK);
  T('p39', -17, '10:18', 'M1-E', 'Hi Tobias,\n\nI saw you do panel upgrades. ' + ASK);
  T('p06', -5, '11:04', 'M1-E', 'Hi Sean,\n\nThis one did not go out.', { status: 'failed', fail_reason: 'the mail server did not answer' });
  T('p42', -2, '10:00', 'M1-E', 'Hi Abel,\n\nTest-mode copy: it went to Kevin, never to the business.', { sink: true }); // must never show
  T('p45', -3, '10:00', 'M1-E', 'Hi Kevin,\n\nA test row, must never show.'); // must never show

  // ---------- messages that came in ----------
  // p: whose it is; or `from`: mail the machine could not place, which the CRM matches on a direct email address
  var inbound = [
    { p: 'p15', day: -1, time: '18:42', class: 'human_reply', text: 'Hi Kevin, honestly they go to my voicemail and I call back at night. What do you have in mind? Tuesday is good for me.\n\nGus' },
    { p: 'p16', day: 0, time: '08:05', class: 'human_reply', text: null },                    // Instagram: the machine keeps no text
    { p: 'p17', day: -6, time: '19:30', class: 'human_reply', text: 'My wife answers when she can. Go on.' },
    { p: 'p19', day: -12, time: '12:12', class: 'human_reply', text: 'Do I need a new phone number for that?' },
    { p: 'p21', day: -5, time: '07:58', class: 'human_reply', text: 'Sure, call me.' },
    { p: 'p22', day: -2, time: '21:15', class: 'human_reply', text: null },
    { p: 'p25', day: -13, time: '20:01', class: 'human_reply', text: null },
    { p: 'p27', day: -9, time: '16:20', class: 'human_reply', text: 'What would it cost for a shop of four?' },
    { p: 'p31', day: -40, time: '09:14', class: 'human_reply', text: 'Yes please, tell me more.' },
    { p: 'p36', day: -33, time: '10:41', class: 'human_reply', text: 'Maybe in spring.' },
    { p: 'p11', day: -3, time: '15:16', class: 'auto_reply', text: 'Thank you for your message. We answer within two business days.' },
    { p: 'p12', day: -5, time: '10:02', class: 'bounce', text: 'Address not found.' },
    { p: 'p38', day: -18, time: '08:30', class: 'opt_out', text: 'Please remove me from your list.' },
    { p: null, from: 'jonah@seven-umbrellas.example', day: -12, time: '14:25', class: 'unmatched', text: 'Got it, thanks. My partner is away until next week, we will read it together.' },
    { p: null, from: 'priya@lund-family.example', day: -1, time: '20:14', class: 'unmatched', text: 'Please take me off your list. Thanks, Priya' }, // asked to stop, from an address only the CRM knows
    { p: null, from: 'news@nobody-in-particular.example', day: -2, time: '03:12', class: 'unmatched', text: 'A newsletter that belongs to nobody, must never show.' }, // must never show
  ];
  // Mail Kevin sent by hand that the machine could not place (it keeps no text)
  var unmatched_sent = [
    { to: 'jonah@seven-umbrellas.example', day: -10, time: '09:15', subject: 'Re: tents and tables' },
    { to: 'someone@nobody-in-particular.example', day: -4, time: '16:00', subject: 'Must never show' }, // must never show
  ];

  var drafts = [
    { p: 'p41', day: -6, merge_line: 'I saw you move pianos in Hamilton.', channel: 'email' },
    { p: 'p42', day: -6, merge_line: 'I saw you service boilers in Oakville.', channel: 'email' },
    { p: 'p07', day: -7, first_line: 'the otter balloon arch made me smile', channel: 'instagram_dm' },
    { p: 'p15', day: -9, merge_line: 'I saw you answer furnace calls around Barrie.', channel: 'email' },
  ];

  // Stop-list rows on their own; prospects marked opted_out add theirs by themselves.
  var suppression = [
    { kind: 'phone', value: '16045550139', p: 'p39', reason: 'opt_out' },
    { kind: 'email', value: 'priya@lund-family.example', p: null, reason: 'opt_out' }, // p05's direct email: the machine does not know whose it is
  ];

  // ---------- logged by hand ----------
  var contacts = [
    { p: 'p14', day: -28, time: '14:00', kind: 'meeting', direction: null, body: 'Talked for ten minutes at the trade fair. Two booths, books by text.', who: 'kevin' },
    { p: 'p14', day: -10, time: '11:30', kind: 'text', direction: 'out', body: 'Asked if she still wants a look before the wedding season.', who: 'kevin' },
    { p: 'p18', day: -3, time: '17:05', kind: 'text', direction: 'in', body: 'Hey, is this still a thing? Call me after 4.', who: 'kevin' },
    { p: 'p20', day: -4, time: '10:15', kind: 'call', direction: 'in', body: 'Wants to see how a quote looks on the phone. Booked for today.', who: 'kevin' },
    { p: 'p21', day: -4, time: '16:45', kind: 'call', direction: 'out', body: 'Two vans, one dispatcher. Call booked.', who: 'kevin' },
    { p: 'p23', day: -14, time: '13:00', kind: 'email', direction: 'out', body: 'Offered a call.', who: 'grok_bot' },
    { p: 'p24', day: -4, time: '15:30', kind: 'call', direction: 'out', body: 'Good call, 25 minutes. Quotes take him all Sunday.\n\nWants to think about it.', who: 'kevin' },
    { p: 'p25', day: -8, time: '12:00', kind: 'call', direction: 'out', body: 'She prices per hour, three packages.', who: 'kevin' },
    { p: 'p26', day: -3, time: '09:30', kind: 'call', direction: 'out', body: 'Wants the price in writing.', who: 'kevin' },
    { p: 'p28', day: -13, time: '09:00', kind: 'email', direction: 'out', body: 'Sent the proposal: Lead Assistant, tents and tables.', who: 'kevin' },
    { p: 'p28', day: -6, time: '18:20', kind: 'note', direction: null, body: 'His partner decides. Back from holidays next week.', who: 'kevin' },
    { p: 'p29', day: -17, time: '13:40', kind: 'email', direction: 'out', body: 'Proposal sent.', who: 'grok_bot' },
    { p: 'p35', day: -26, time: '10:00', kind: 'call', direction: 'out', body: 'Too expensive for him.', who: 'kevin' },
    { p: 'p24', day: -2, time: '10:00', kind: 'note', direction: null, body: 'Logged on the wrong business, taken back.', who: 'kevin', removed: true },
    { c: 'c01', day: -9, time: '16:00', kind: 'call', direction: 'out', body: 'Check-in: 31 enquiries this month, happy.', who: 'kevin' },
    { c: 'c02', day: -2, time: '11:00', kind: 'email', direction: 'in', body: 'Sent the price list and the service area.', who: 'grok_bot' },
    { c: 'c04', day: -20, time: '12:00', kind: 'meeting', direction: null, body: 'Agreed what may be said about the numbers.', who: 'kevin' },
    { p: 'p34', day: -36, time: '15:10', kind: 'call', direction: 'out', body: 'He said yes on the phone.', who: 'kevin' },
    // Grok Bot: an answer it only wrote down (the reply still waits for Kevin), and a stop it left to him
    { p: 'p18', day: -1, time: '10:20', kind: 'text', direction: 'out', body: 'Told her Kevin calls this week.', who: 'grok_bot' },
    { p: 'p19', day: -1, time: '09:00', kind: 'text', direction: 'in', body: 'They asked us to stop: Thanks, but please take me off your list.', who: 'grok_bot' },
  ];

  // ---------- clients ----------
  // C(key, prospect, more): business, person and so on are copied from the prospect, as "Make a client" does.
  // steps: one entry per onboarding step in order: a day = done then, 'open', or 'not_needed'
  var STEP_KEYS = ['agreement', 'payment', 'intake', 'brief', 'built', 'tested', 'go_live_ok', 'check_in'];
  function C(key, prospect, more) {
    var from = prospects.filter(function (x) { return x.key === prospect; })[0];
    var o = {
      key: key, id: uid(key), p: prospect, business: from.business, contact_name: from.contact_name, phone: from.phone, email: from.direct_email || from.email,
      website: from.website, city: from.city, province: from.province, vertical: from.category, legal_name: null, billing_email: null, folder: null,
      package: null, status: 'signed', monthly_fee: null, fee_note: null, setup_fee: null, setup_paid_on: null, setup_paid_how: null,
      stripe_customer_id: null, stripe_setup_invoice_id: null, stripe_subscription_id: null, billing_day: null, start_on: null, go_live_on: null,
      notice_on: null, schedule_b: 'general', case_study: 'pending', brief_path: null, notes: null, who_added: 'kevin', added: -1, removed: false,
      prior_step: 'proposal_sent', brief: {},
    };
    for (var k in more) o[k] = more[k];
    o.steps = STEP_KEYS.map(function (s, i) {
      var v = more.steps[i], done = typeof v === 'number';
      return { key: s, state: done ? 'done' : (v || 'open'), done_on: done ? v : null, done_by: done ? (s === 'built' ? 'Claude' : 'Kevin') : null, note: null, who: 'kevin' };
    });
    return o;
  }
  var clients = [
    C('c01', 'p30', { status: 'live', legal_name: '1234567 Made Up Inc.', billing_email: 'books@copperteapot.example', folder: 'copper-teapot', package: 'instant_quote', monthly_fee: 499, setup_fee: 1200, setup_paid_on: -62, setup_paid_how: 'card',
      stripe_customer_id: 'cus_madeup1', stripe_setup_invoice_id: 'in_madeup1', stripe_subscription_id: 'sub_madeup1', billing_day: 15, start_on: -62, go_live_on: -44, notice_on: 21,
      schedule_b: 'events', case_study: 'yes', added: -64, brief_path: 'Clients/Copper Teapot Bar Co/', steps: [-63, -62, -58, -56, -50, -46, -44, -30],
      brief: { leads_arrive: 'The form on her site, and Instagram messages she forwards.', system_says: 'A priced text within a minute, signed Wren.', rules: 'Never quote New Year’s Eve.', access: 'Form and phone number: done.', done_means: 'Every form gets a priced text or lands with Wren.', support: 'Text Kevin, answer the same day.', open_questions: 'None.' } }),
    C('c02', 'p31', { status: 'building', legal_name: 'Sleepy Fox Heating and Air Ltd.', folder: 'sleepy-fox', package: 'lead_assistant_trades', monthly_fee: 349, fee_note: 'First month free.', setup_fee: 1200, setup_paid_on: -12, setup_paid_how: 'etransfer', billing_day: 1, start_on: -13, added: -14,
      steps: [-13, -12, -7, -5], brief: { leads_arrive: 'Calls he misses, and the form on his site.', system_says: 'A text back in a minute with two questions.', rules: 'No prices by text. Gas smell: tell them to call the gas company.',
        open_questions: '> Added by Grok Bot, 2026-12-15:\n> Does it answer on Sundays too?' } }),
    C('c03', 'p32', { status: 'signed', legal_name: 'Upside Down Cake Catering Inc.', folder: 'upside-down-cake', package: 'lead_catcher', monthly_fee: 349, setup_fee: 900, added: -3, who_added: 'grok_bot', start_on: -3, schedule_b: 'events', steps: [-3], prior_step: 'wants_price' }),
    C('c04', 'p33', { status: 'live', folder: 'borrowed-ladder', package: 'other', monthly_fee: 0, fee_note: '$0: case study instead of a fee.', setup_fee: 0, case_study: 'yes', start_on: -110, go_live_on: -90, notice_on: -3, added: -112, steps: [-110, 'not_needed', -105, -104, -96, -92, -90], prior_step: 'replied' }),
    C('c05', 'p46', { status: 'closed', folder: 'yesterdays-news', package: 'instant_reply', monthly_fee: 199, setup_fee: 750, setup_paid_on: -200, setup_paid_how: 'pad', start_on: -201, go_live_on: -190, notice_on: -40, case_study: 'no', added: -202, notes: 'Shop closed. Left on good terms.',
      steps: [-201, -200, -198, -197, -193, -191, -190, -176], prior_step: null }),
  ];

  // ---------- reminders ----------
  // made = the day it was set: one set before a line of Today had its reason does not put that line aside
  var reminders = [
    { p: 'p24', due: -2, made: -6, note: 'Ask if he has had time to think.', who: 'kevin' },
    { p: 'p26', due: -1, made: -3, note: 'Send the price in writing.', who: 'grok_bot' },
    { p: 'p21', due: 0, made: -4, note: 'Look at their site before the call.', who: 'kevin' },
    { c: 'c02', due: 0, made: -4, note: 'Test with Milo’s own phone.', who: 'kevin' },
    { p: 'p18', due: 1, made: -1, note: 'Call after 4.', who: 'kevin' },
    { p: 'p28', due: 7, made: -2, note: 'His partner is back. Ask about the proposal.', who: 'kevin' },
    { c: 'c01', due: 6, made: -20, note: 'Monthly numbers.', who: 'kevin' },
    { p: 'p36', due: 75, made: -26, note: 'Spring: try again.', who: 'kevin' },
    { p: 'p20', due: -4, made: -9, note: 'Call back.', who: 'kevin', done: -4 },
    { c: 'c02', due: -6, made: -8, note: 'Ask for the price list.', who: 'grok_bot', done: -5 },
    { p: 'p05', due: 3, made: -1, note: 'Set by mistake.', who: 'kevin', removed: true },
    { p: 'p19', due: -1, made: -1, note: 'Grok Bot: they asked us to stop. Press Stop for good if that is right.', who: 'grok_bot', kind: 'stop_asked', words: 'Thanks, but please take me off your list.' },
  ];

  // ---------- changes made through the CRM ----------
  // what: the change codes of design/API.md, as ac_private.log_event() keeps them; ref = the contact or reminder it is about
  // grok_bot: only what sql/019 lets it do (tests/test_taking_out.js looks); the agreement, payment, go-live, check-in, prices and dates are Kevin's
  var events = [
    { who: 'kevin', what: 'prospect_added', p: 'p24', day: -28, time: '09:10', after: { business: 'Lopsided Ladder Roofing', city: 'Oshawa' } },
    { who: 'kevin', what: 'step', p: 'p24', day: -11, time: '12:00', before: { step: 'replied' }, after: { step: 'call_booked' } },
    { who: 'kevin', what: 'step', p: 'p24', day: -4, time: '16:02', before: { step: 'call_booked' }, after: { step: 'call_done' } },
    { who: 'grok_bot', what: 'step', p: 'p29', day: -17, time: '13:41', before: { step: 'wants_price' }, after: { step: 'proposal_sent' } },
    { who: 'kevin', what: 'step', p: 'p35', day: -26, time: '10:20', before: { step: 'call_booked', outcome_reason: null }, after: { step: 'lost', outcome_reason: 'price' } },
    { who: 'grok_bot', what: 'client_made', p: 'p32', c: 'c03', day: -3, time: '14:14', after: { business: 'Upside Down Cake Catering', package: 'lead_catcher' } },
    { who: 'kevin', what: 'onboarding', c: 'c03', day: -3, time: '17:20', before: { agreement: 'open' }, after: { agreement: 'done' } },
    { who: 'grok_bot', what: 'reminder_set', p: 'p26', ref: 'r02', day: -3, time: '09:45', after: { note: 'Send the price in writing.' } },
    { who: 'kevin', what: 'client_status', c: 'c02', day: -5, time: '10:32', before: { status: 'setup_paid' }, after: { status: 'building' } },
    { who: 'kevin', what: 'onboarding', c: 'c02', day: -5, time: '10:30', before: { brief: 'open' }, after: { brief: 'done' } },
    { who: 'grok_bot', what: 'contact_logged', c: 'c02', ref: 'k16', day: -2, time: '11:01', after: { kind: 'email', direction: 'in' } },
    { who: 'kevin', what: 'contact_removed', p: 'p24', ref: 'k14', day: -2, time: '10:03', before: { removed: false }, after: { removed: true } },
    { who: 'grok_bot', what: 'prospect_edited', p: 'p02', day: -1, time: '08:20', before: { phone: null }, after: { phone: '19055550102' } },
    { who: 'grok_bot', what: 'stopped', p: 'p38', day: -18, time: '09:10', before: { step: 'contacted', opted_out: false }, after: { step: 'no', opted_out: true } },
    { who: 'grok_bot', what: 'step', p: 'p17', day: -6, time: '19:45', before: { step: 'contacted' }, after: { step: 'replied' } },
    { who: 'grok_bot', what: 'brief_edited', c: 'c02', day: -4, time: '13:05', before: { open_questions: null }, after: { open_questions: '> Added by Grok Bot, 2026-12-15:\n> Does it answer on Sundays too?' } },
    { who: 'grok_bot', what: 'client_edited', c: 'c03', day: -2, time: '16:20', before: { legal_name: null }, after: { legal_name: 'Upside Down Cake Catering Inc.' } },
    { who: 'grok_bot', what: 'contact_logged', p: 'p19', ref: 'k20', day: -1, time: '09:00', after: { kind: 'text', direction: 'in' } },
    { who: 'grok_bot', what: 'reminder_set', p: 'p19', ref: 'r12', day: -1, time: '09:00', after: { note: 'Grok Bot: they asked us to stop. Press Stop for good if that is right.' } },
    { who: 'grok_bot', what: 'contact_logged', p: 'p18', ref: 'k19', day: -1, time: '10:20', after: { kind: 'text', direction: 'out' } },
    { who: 'kevin', what: 'client_edited', c: 'c03', day: -3, time: '17:22', before: { start_on: null, schedule_b: 'general' }, after: { start_on: day(-3), schedule_b: 'events' } },
  ];

  return {
    note: 'Invented. No real business, person, phone number or address.',
    signins: { owner: { email: 'owner@example.test' }, stranger: { email: 'stranger@example.test' } },
    prospects: prospects, touches: numbered('t', touches), inbound: numbered('i', inbound), unmatched_sent: numbered('u', unmatched_sent),
    drafts: numbered('d', drafts), suppression: suppression, contacts: numbered('k', contacts), clients: clients,
    reminders: numbered('r', reminders), events: numbered('e', events), stepKeys: STEP_KEYS,
    day: day, at: at, uid: uid,
  };
});
