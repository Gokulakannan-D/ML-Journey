/* Runs before the first paint: the saved theme (dark unless daylight was chosen), the accent,
   the Animations switch, and whether the once-a-day start-up screen should show. */
(function () {
  var d = document.documentElement, t = null, a = null, m = null, b = null, day = new Date().toDateString();
  try {
    t = localStorage.getItem('mlj:theme:v2'); a = localStorage.getItem('mlj:accent');
    m = localStorage.getItem('mlj:motion'); b = localStorage.getItem('mlj:boot');
  } catch (e) { /* storage is off: the defaults apply */ }
  d.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  if (a === 'ion' || a === 'pink' || a === 'violet') d.setAttribute('data-accent', a);
  d.setAttribute('data-motion', m === 'off' ? 'off' : 'on');
  d.setAttribute('data-boot', m === 'off' || b === day ? 'done' : 'run');
  /* a safety net: if a later script fails to load, the start-up screen must not keep the page locked */
  setTimeout(function () { if (d.getAttribute('data-boot') === 'run' && !d.classList.contains('boot-leaving')) d.setAttribute('data-boot', 'done'); }, 7000);
})();
