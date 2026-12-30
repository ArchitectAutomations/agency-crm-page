/* Download spreadsheets: everybody on the list, or every client, as one file. */
(function (AC) {
  'use strict';
  const L = AC.lib, { h, button, toast } = AC.ui;

  const FILES = [
    { what: 'prospects', title: 'Prospects', one: 'prospect', holds: 'Everybody on your list, in every step, also the ones who said no or asked us to stop. With names, phone numbers, emails, the step, money, the next reminder and your notes.' },
    { what: 'clients', title: 'Clients', one: 'client', holds: 'Every client, also the closed ones. With names, phone numbers, emails, status, package, fees, dates, how far the setup is and your notes. It also holds the Stripe IDs of the customer, the invoice and the subscription, never card numbers.' }
  ];
  async function get(f) {
    const d = await AC.call('ac_export', { p_what: f.what });
    if (!d.rows.length) { toast('There are no ' + f.what + ' to put in a file yet.'); return; }
    const name = AC.files.dated(f.what + '.csv');
    AC.files.save(name, L.toCsv(d.columns, d.rows), 'text/csv');
    toast('Download started: ' + name + ', with ' + L.plural(d.rows.length, f.one));
  }
  const box = (f) => h('section', 'card get-card', h('div', 'get-main', h('h2', 'group-h', f.title), h('p', null, f.holds)),
    button({ id: 'get-' + f.what, label: 'Download ' + f.what, icon: 'download', busyLabel: 'Making the file…', onclick: () => get(f) }));

  AC.screen({
    name: 'downloads', path: 'downloads', nav: 'more', up: 'more',
    title: 'Download spreadsheets',
    render: () => h('div', 'narrow',
      h('p', 'get-lead', 'These files hold personal details. Keep them on your own computer, do not put them in the shared folder, and delete them when you are done.'),
      FILES.map(box),
      h('section', { class: 'get-out', id: 'left-out' }, h('h2', 'group-h', 'Not in the files'), h('ul', null, ['Logged calls and notes', 'Reminders after the next one', 'Clients you took back', 'Outreach’s own notes', 'The text of the build briefs'].map((x) => h('li', null, x)))),
      h('p', 'hint', 'Each file opens in Excel, Numbers or Google Sheets. It is a copy from the moment you press the button: what you change in it does not change anything here.'))
  });
})(window.AC);
