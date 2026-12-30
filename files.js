/* Taking something out of the CRM: a file for the Downloads folder, or a text on the clipboard.
     AC.files.save(name, text, type)   hands the file to the browser, which asks or saves as it is set up to; we never hear whether it got there
     AC.files.copy(text)               gives true when the text is on the clipboard, false when the browser said no
     AC.files.dated('prospects.csv')   '2026-12-21-prospects.csv', the way files are named in the shared folder */
(function (AC) {
  'use strict';
  const { h } = AC.ui;

  function save(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })), a = h('a', { hidden: true, download: name });
    a.href = url;   // our own file in this tab's memory
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { URL.revokeObjectURL(url); }, 60000);   // a phone may still ask him where to
  }
  const copy = (text) => Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => true, () => false);

  AC.files = { save, copy, dated: (name) => AC.today() + '-' + name };
})(window.AC);
