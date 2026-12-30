/* HTTPS only: a page served over plain HTTP could be rewritten on the way. This runs first. */
(function () {
  'use strict';
  const h = location.hostname;
  if (location.protocol === 'http:' && h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]') {
    location.replace('https://' + location.host + location.pathname + location.search + location.hash);
  }
})();
window.AC = window.AC || {};
window.AC.config = {
  // The project's address, like https://PROJECT.supabase.co. Filled in at publishing. Empty here = local preview only.
  SUPABASE_URL: 'https://rpuutakaplvvlgehifrk.supabase.co',
  // There is NO key in this file and there must never be one: the owner pastes it once on each device (design/DECISIONS.md).
  // Cache stamp: the same text as every ?v= in index.html, 404.html and the manifest (tests/test_page.js checks). Change them all together.
  STAMP: '2026-12-25-c10'
};
