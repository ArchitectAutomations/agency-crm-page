/* A client's build brief: what Claude needs to know to build it. The ten headings of the template, with what the record says and what somebody wrote. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, T = AC.tools, { h, button, toast } = ui;
  const NEVER = 'Never write passwords, keys, card numbers or bank details here. Say who has the account instead.';

  // 'Rules (form consent wording, quiet hours)' -> what it is called, and what belongs in it
  function heading(s) { const m = /^(.+?) \((.+)\)$/.exec(s.title); return m ? { name: m[1], holds: L.upperFirst(m[2]) + '.' } : { name: s.title, holds: '' }; }
  // Three parts the client record can answer by itself; what is typed counts as well.
  const BY_RECORD = { signed_paid: 'Settle Agreement signed and Payment received on the client page, or write it here. Both count.', business: 'Name, type of business and city come from the client page.', bought: 'A package and a fee on the client page are enough, or write it here.' };
  const PASTING = 'Pasting a customer\'s message? Start its lines with >.';

  function write(c, s) {
    const { name, holds } = heading(s);
    let sheet = null;
    const now = async () => (await AC.call('ac_brief', { p_client_id: c.id })).sections.find((x) => x.key === s.key).text;
    const form = ui.form({
      edit: true, draft: 'brief:' + s.key + ':' + c.id, memory: { was: s.text }, save: 'Save', cancel: () => { sheet.tryClose(); },
      fields: [{ name: s.key, type: 'textarea', label: 'What Claude should know', value: s.text, rows: 8, hint: [holds, PASTING].filter(Boolean).join(' ') }],
      onsave: (v) => (Object.keys(v).length ? AC.call('ac_edit_brief', { p_client_id: c.id, p: Object.assign({}, v, T.seen(form, v, s.key)) }).catch(async (e) => { await T.bothTexts(e, form, s.key, now); throw e; }) : null),
      ondone: (out) => { sheet.close(); if (out) { T.wrote(c.id); toast('Saved: ' + name); } }
    });
    sheet = ui.sheet({ title: name, text: [form.before, NEVER].filter(Boolean).join(' '), wide: true, form, focus: s.key });
  }

  // The first line of what is in a part, for when it is folded. What Grok Bot added carries its name, any other quoted line its mark: neither looks like his own words.
  function firstLine(s) {
    let by = '';
    for (const x of (s.text || '').split('\n')) {
      const bot = /^> Added by (.+), \d{4}-\d\d-\d\d:$/.exec(x.trim()), quoted = x.startsWith('>'), words = x.replace(/^> ?/, '').trim();
      if (bot) by = bot[1] + ': '; else if (!quoted) by = '';
      if (!bot && words) return L.short((quoted ? by || '> ' : '') + words, 90);
    }
    return L.short(s.from_record[0] || 'Nothing written yet', 90);
  }
  // open = one that is missing, or was when he came here; any other is folded, with its first line in sight.
  function part(c, s, ctx, open) {
    const { name, holds } = heading(s), missing = lacks(s), b = !c.removed && button({ id: 'write-' + s.key, label: s.text ? 'Change' : 'Write', small: true, kind: 'quiet', opens: true, onclick: () => { write(c, s); } });
    if (b) b.setAttribute('aria-label', (s.text ? 'Change: ' : 'Write: ') + name);
    const inside = [
      s.from_record.length > 0 && h('div', 'brief-own', h('h3', 'small-h', 'From the record'), h('ul', null, s.from_record.map((x) => h('li', null, x)))),
      s.text && h('div', null, h('h3', 'small-h', 'Written in the CRM'), h('p', 'said', s.text)),
      !s.text && !s.from_record.length && !missing && h('p', 'hint', 'Nothing written yet.'),
      !s.text && (missing ? h('p', 'hint', [holds && 'What belongs here: ' + holds.charAt(0).toLowerCase() + holds.slice(1), BY_RECORD[s.key]].filter(Boolean).join(' ')) : s.key === 'business' && h('p', 'hint', 'You can still add the service area and the hours.'))
    ];
    if (open) return h('section', { class: 'card rec-card brief-part', id: 'part-' + s.key }, h('div', 'card-head', h('div', 'brief-name', h('h2', { class: 'group-h', id: 'head-' + s.key, tabindex: '-1' }, name), missing && h('span', 'tag', 'Still missing')), b), inside);
    const was = ctx.state.parts || (ctx.state.parts = {});
    return h('details', { class: 'card rec-card brief-part is-filled', id: 'part-' + s.key, open: !!was[s.key], ontoggle: (ev) => { was[s.key] = ev.currentTarget.open; } },
      h('summary', { id: 'sum-' + s.key }, h('span', 'brief-sum', h('span', 'brief-title', name), ' ', h('span', 'brief-first', firstLine(s)))), inside, b);
  }
  const lacks = (s) => !s.filled && s.key !== 'open_questions';
  // What is missing comes first, in the order of the file. A part he fills in now stays where it is until he leaves: nothing moves under his finger. The saved file keeps its own order.
  function parts(d, ctx) {
    const c = d.client, first = ctx.first || (ctx.first = new Set());
    d.missing.forEach((key) => first.add(key));
    const top = d.sections.filter((s) => first.has(s.key)), rest = d.sections.filter((s) => !first.has(s.key));
    return [top.map((s) => part(c, s, ctx, true)), top.length > 0 && rest.length > 0 && h('h2', 'group-h brief-rest', 'The other parts ', h('span', 'count', String(rest.length))), rest.map((s) => part(c, s, ctx, false))];
  }

  function goTo(key) { const to = document.getElementById('head-' + key); to.focus({ preventScroll: true }); to.closest('section').scrollIntoView(); }
  function howFar(d) {
    const c = d.client, names = d.missing.map((key) => button({ id: 'to-' + key, label: heading(d.sections.find((s) => s.key === key)).name, kind: 'jump', onclick: () => { goTo(key); } })), n = names.length, next = c.next_step;
    if (n) return h('p', 'brief-far', 'Still missing: ', names.flatMap((b, i) => (i ? [', ', b] : [b])), '. ', h('span', 'hint', 'A part counts as soon as something is written in it.'));
    if (c.removed || !next || next.key !== 'brief') return h('p', 'brief-far', 'Every part has something in it.');
    return h('div', 'waiting', h('p', null, 'Every part has something in it.'), button({ id: 'brief-done', label: 'Mark Build brief written', kind: 'primary', busyLabel: 'Saving…', onclick: () => AC.steps.tick(c, Object.assign({ state: 'open' }, next)) }));
  }
  function copy(d, ctx) {
    return AC.files.copy(d.markdown).then((ok) => {
      if (ok) { toast('Copied. Paste it where you need it.'); return; }
      ctx.state.whole = true;   // the browser said no: the text itself, ready to be selected
      ctx.redraw();
      document.getElementById('whole-sum').focus();
      toast('This browser did not allow copying. The whole text is open at the end of the page: select it there, or use Save as file.');
    });
  }

  // The file as it is. Lines that were typed stand further in, and stay there where a long one goes on below.
  const whole = (text) => text.split(/((?:^ {4}.*\n(?:\n(?= {4}))*)+)/m).filter(Boolean).map((x) => (x.startsWith('    ') ? h('span', 'brief-typed', x) : x));

  function render(d, ctx) {
    const c = d.client;
    return h('div', 'brief-page',
      c.removed && h('div', 'notice', h('p', null, 'You took this client back, so the brief can only be read.')),
      howFar(d),
      h('div', 'quick-row', button({ id: 'copy-brief', label: 'Copy the brief', kind: 'primary', onclick: () => copy(d, ctx) }),
        button({ id: 'save-brief', label: 'Save as file', icon: 'download', onclick: () => { const name = AC.files.dated('build-brief-' + c.folder + '.md'); AC.files.save(name, d.markdown, 'text/markdown'); toast('Download started: ' + name); } }),
        h('a', { class: 'link tap', href: '#/client/' + c.id }, 'Open the client page')),
      h('p', 'hint brief-never', 'The saved file is for their folder in the shared folder, where others read it. ' + NEVER),
      parts(d, ctx),
      h('details', { class: 'card rec-card', id: 'whole', open: !!ctx.state.whole, ontoggle: (ev) => { ctx.state.whole = ev.currentTarget.open; } }, h('summary', { id: 'whole-sum' }, 'The whole brief as one text'), h('p', 'said', whole(d.markdown))));
  }

  AC.screen({
    name: 'brief', path: 'client/:id/brief', nav: 'clients', up: 'clients',
    title: (d) => (d ? 'Build brief: ' + d.client.business : 'Build brief'),
    skeleton: 'record',
    about: (d) => (d.client.removed ? null : d.client),
    load: (ctx) => AC.call('ac_brief', { p_client_id: ctx.params.id }),
    render
  });
})(window.AC);
