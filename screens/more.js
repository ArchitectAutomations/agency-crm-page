/* More: the pages that are not daily jobs, text size, the connection key and signing out. */
(function (AC) {
  'use strict';
  const { h, icon, getTextSize, setTextSize, showKeys, setBusy, isBusy } = AC.ui;

  const PAGES = [
    ['reminders', 'Reminders', 'clock'], ['changes', 'Who changed what', 'changes'],
    ['downloads', 'Download spreadsheets', 'download']
  ];
  // What the phone's bar has no room for stands on top here; the sidebar shows it itself.
  const besides = AC.ui.NAV.filter((n) => n.side).map((n) => [n.name, n.label, n.name, 'phone-only']);
  const pageRow = (p) => h('li', p[3], h('a', { class: 'more-row', href: '#/' + p[0] }, icon(p[2]), h('span', 'more-label', p[1]), icon('next', 20)));
  const actRow = (label, iconName, onclick, opens, cls) => h('li', cls, h('button', { type: 'button', class: 'more-row', onclick, 'aria-haspopup': opens ? 'dialog' : null }, icon(iconName), h('span', 'more-label', label)));

  // Can take a few seconds on a bad connection, so the row says what it is doing.
  function signOut(ev) {
    const row = ev.currentTarget;
    if (isBusy(row)) return;
    setBusy(row, true, 'Signing out…');
    AC.signOut().then(() => setBusy(row, false));
  }

  function textSize() {
    const now = getTextSize();
    return h('fieldset', 'card text-size', h('legend', 'group-h', 'Text size'),
      h('div', 'seg', AC.lib.TEXT_SIZES.map((s) => h('label', 'seg-opt',
        h('input', { type: 'radio', name: 'text-size', value: s.value, checked: s.value === now, onchange: () => setTextSize(s.value, true) }), h('span', null, s.label)))),
      h('p', 'hint', 'Changes the words on this device only.'));
  }

  AC.screen({
    name: 'more', path: 'more', nav: 'more',
    title: 'More',
    render: () => h('div', 'narrow',
      h('ul', 'more-list', besides.concat(PAGES).map(pageRow)),
      textSize(),
      h('ul', 'more-list',
        actRow('Keyboard keys', 'keyboard', showKeys, true, 'wide-only'),
        AC.keyIsOurs() && actRow('Change connection key', 'key', AC.changeKey, true),
        actRow('Sign out', 'signout', signOut)),
      AC.me && h('p', 'hint signed-in', 'Signed in as ' + AC.me.email))
  });
})(window.AC);
