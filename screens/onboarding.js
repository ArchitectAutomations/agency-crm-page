/* Onboarding: every client with steps left, how far they are, and the next step with its tick, as on their own page. The longest wait comes first. */
(function (AC) {
  'use strict';
  const L = AC.lib, ui = AC.ui, C = AC.clients, T = AC.tools, { h, empty } = ui;
  const nameLink = (id, name) => h('a', { class: 'rem-name', id: 'ob-' + id, href: '#/client/' + id }, name);
  function one(c, ctx) {
    const all = ctx.keptSteps || (ctx.keptSteps = {}), kept = all[c.id] || (all[c.id] = new Set());   // the steps he ticked here, for each client
    return h('li', { class: 'ob-row', 'data-id': c.id, 'data-row': c.id },
      h('div', 'ob-who', nameLink(c.id, c.business), C.statusTag(c.status), C.marks(c)),
      AC.steps.next(c, c.steps, kept, { listed: true }),
      !c.next_step && h('p', 'hint', 'Open them to change their status.'));
  }
  // A row stays where it was until he leaves the screen, also when a tick makes it the last one or takes it off the list: nothing moves under his finger.
  function inPlace(list, ctx) {
    const now = new Map(list.map((c) => [c.id, c])), day = AC.today();
    if (!ctx.places || ctx.placesOf !== day) Object.assign(ctx, { places: new Map(), stepsOf: new Map(), placesOf: day });
    list.forEach((c) => { ctx.places.set(c.id, T.nameOf(c)); ctx.stepsOf.set(c.id, c.steps); });   // one that is in it already keeps its place
    return [...ctx.places].map(([id, name]) => (now.has(id) ? one(now.get(id), ctx) : h('li', { class: 'ob-row' }, h('div', 'ob-who', nameLink(id, name)), h('p', 'hint', AC.steps.allBehind(ctx.stepsOf.get(id)) ? AC.steps.leftWords(0) + '.' : 'Not being set up any more.'))));
  }

  // Some have every step behind them and only wait for their status: those are counted apart, so the number is true.
  function count(list) {
    const busy = list.filter((c) => c.next_step).length, over = list.length - busy;
    return busy ? L.plural(busy, 'client') + ' with steps left' + (over ? ', ' + L.fmtNumber(over) + ' with none left' : '') : L.plural(over, 'client') + ' with no steps left';
  }

  AC.screen({
    name: 'onboarding', path: 'onboarding', nav: 'onboarding', up: 'more',
    title: 'Onboarding',
    skeleton: 'list',
    about: (d, ctx, el) => { const row = el && el.closest('.ob-row'); return (row && d.clients.find((c) => c.id === row.getAttribute('data-id'))) || null; },
    load: () => AC.call('ac_onboarding', {}),
    render(d, ctx) {
      if (!d.clients.length && !ctx.places) return empty({ title: 'Nobody to set up right now', text: 'When you make somebody a client, their eight steps show here until all of them are done.', action: h('a', { class: 'btn primary', href: '#/clients' }, 'Go to Clients') });
      const rows = inPlace(d.clients, ctx), first = d.clients.length > 1 && rows[0].getAttribute('data-id') === d.clients[0].id;   // only said while it is so
      return h('div', 'rem-page', h('div', 'count-line', h('p', null, count(d.clients) + '. ' + (first ? 'The one that has waited longest comes first.' : ''))), h('ul', 'rows', rows));
    }
  });
})(window.AC);
