// Entry: the page itself. The film and the 3D office load from film.js only when wanted; #cases, the link on the CV
// and LinkedIn, opens the case files as a document, with no film, no WebGL, no audio and no models fetched.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body;
const lite = document.documentElement.classList.contains('lite');

// Email stays off the public page until the owner opts in: set EMAIL_PARTS to ['name', 'domain'].
// It is assembled at runtime so simple scrapers do not read it from the HTML.
const EMAIL_PARTS = null;
const row = document.querySelector('#contact .cta-row');
if (EMAIL_PARTS && row) {
  const a = document.createElement('a');
  a.className = 'btn ghost'; a.textContent = 'Email';
  a.href = 'mailto:' + EMAIL_PARTS.join('@') + '?subject=' + encodeURIComponent('Portfolio enquiry');
  row.append(a);
}

// Panels reveal as they enter the viewport.
const panels = document.querySelectorAll('.panel');
if ('IntersectionObserver' in window && !reduced && !lite) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18 });
  panels.forEach((p) => io.observe(p));
} else panels.forEach((p) => p.classList.add('in'));

// Touch screens get touch wording.
if (matchMedia('(pointer: coarse)').matches) {
  document.querySelectorAll('.hint-touch').forEach((p) => { p.textContent = 'Tap a file to step inside.'; });
  const hh = document.querySelector('.hud-hint'); if (hh) hh.textContent = 'Swipe or tap Back to step out';
}

if (lite) {
  document.getElementById('intro')?.classList.add('gone');
  body.classList.remove('intro-active');
  body.classList.add('no-webgl');
} else import('./film.js');
