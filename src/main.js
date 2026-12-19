import { runIntro } from './intro.js';
import { createStage } from './scene.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const body = document.body;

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
if ('IntersectionObserver' in window && !reduced) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18 });
  panels.forEach((p) => io.observe(p));
} else panels.forEach((p) => p.classList.add('in'));

// The 3D stage; without WebGL the page stays a readable document.
let stage = null;
try {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no webgl');
  stage = createStage(document.getElementById('stage'), { reduced });
} catch {
  body.classList.add('no-webgl');
}

// Scroll direction: which shot is on, and how far through it we are.
const sections = [...document.querySelectorAll('[data-scene]')];
let ticking = false;
function direct() {
  ticking = false;
  if (!stage) return;
  const mid = innerHeight * 0.5, map = {};
  let active = sections[0].dataset.scene, local = 0;
  for (const s of sections) {
    const r = s.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (mid - r.top) / r.height));
    map[s.dataset.scene] = p;
    if (r.top <= mid && r.bottom > mid) { active = s.dataset.scene; local = p; }
  }
  if (sections.length && sections[sections.length - 1].getBoundingClientRect().bottom <= mid) { active = 'final'; local = 1; }
  stage.setScroll(active, local, map);
  if (reduced) stage.snap();
}
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(direct); } };
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

function rollStage() {
  direct();
  if (!stage) return;
  stage.ready.then(() => { body.classList.add('stage-on'); direct(); });
  if (!reduced) stage.start();
}

// Cold open once per session; never under reduced motion.
const intro = document.getElementById('intro');
let seen = false;
try { seen = sessionStorage.getItem('introSeen') === '1'; } catch { /* storage blocked */ }
if (intro && !reduced && !seen && !location.hash) {
  body.classList.add('intro-active');
  scrollTo(0, 0);
  runIntro({ onDone: rollStage });
} else {
  intro?.classList.add('gone');
  body.classList.remove('intro-active');
  rollStage();
}
