import { runIntro } from './intro.js';
import { createStage } from './scene.js';
import { WORLD_INFO, WORLD_ORDER } from './worlds.js';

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
  const opening = stage ? { play: (o) => stage.playOpening(o), cancel: () => stage.cancelOpening() } : null;
  runIntro({ onDone: rollStage, opening });
} else {
  intro?.classList.add('gone');
  body.classList.remove('intro-active');
  rollStage();
}

// Touch screens get touch wording.
if (matchMedia('(pointer: coarse)').matches) {
  document.querySelectorAll('.hint-touch').forEach((p) => { p.textContent = 'Tap a file to step inside.'; });
  const hh = document.querySelector('.hud-hint'); if (hh) hh.textContent = 'Swipe or tap Back to step out';
}

// ---------- Step inside a case file, scroll to step out (film_script_v2 §3) ----------
const warp = document.querySelector('.warp');
const hud = document.querySelector('.hud');
const small = innerWidth < 760;
const shellEls = [document.querySelector('header.chrome'), document.getElementById('main'), document.querySelector('.foot'), document.querySelector('.ticker'), document.querySelector('.skip-link')].filter(Boolean);
const shellInert = (on) => shellEls.forEach((el) => el.toggleAttribute('inert', on));
let inside = null, busy = false, enteredAt = 0, returnFocus = null;
const iris = () => { if (!small || reduced) return; warp.classList.remove('go'); void warp.offsetWidth; warp.classList.add('go'); };
function fillHud(key) {
  const w = WORLD_INFO[key];
  hud.querySelector('.hud-eyebrow').textContent = w.eyebrow;
  hud.querySelector('.hud-title').textContent = w.title;
  hud.querySelector('.hud-lines').replaceChildren(...w.lines.map((l) => Object.assign(document.createElement('li'), { textContent: l })));
  hud.querySelector('.hud-ev').href = w.href;
}
function openWorld(key) {
  stage.show(key); fillHud(key);
  setTimeout(() => {
    hud.hidden = false; body.classList.add('in-world'); shellInert(true);
    hud.querySelector('.hud-title').focus({ preventScroll: true });
    enteredAt = performance.now(); busy = false;
  }, reduced ? 0 : 300);
}
function enter(key, from) {
  if (!stage || busy || inside || !WORLD_INFO[key]) return;
  busy = true; inside = key; returnFocus = from || document.querySelector(`.enter[data-world="${key}"]`);
  const art = document.getElementById('case-' + key);
  if (art) { const r = art.getBoundingClientRect(); if (r.top > innerHeight * 0.5 || r.bottom < innerHeight * 0.5) art.scrollIntoView({ block: 'center', behavior: 'instant' }); }
  if (reduced) { openWorld(key); return; }
  stage.diveTo(key); setTimeout(iris, 400);
  setTimeout(() => openWorld(key), 700);
}
function nextRoom() {
  if (!inside || busy) return;
  const i = WORLD_ORDER.indexOf(inside), key = WORLD_ORDER[(i + 1) % WORLD_ORDER.length];
  busy = true; stage.stamp(inside); stage.exitWorld(); iris();
  setTimeout(() => {
    inside = key; returnFocus = document.querySelector(`.enter[data-world="${key}"]`);
    document.getElementById('case-' + key)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    openWorld(key);
  }, reduced ? 0 : 350);
}
function exit() {
  if (!inside || busy || performance.now() - enteredAt < 500) return;
  busy = true; const was = inside;
  stage.exitWorld(); iris();
  setTimeout(() => {
    stage.leave(); hud.hidden = true; body.classList.remove('in-world'); shellInert(false);
    const art = document.getElementById('case-' + was);
    if (art) { const r = art.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) art.scrollIntoView({ block: 'center', behavior: 'instant' }); }
    inside = null; busy = false; direct();
    setTimeout(() => stage.stamp(was), reduced ? 0 : 900);
    returnFocus?.focus({ preventScroll: true });
  }, reduced ? 0 : 350);
}
document.querySelectorAll('.enter').forEach((b) => b.addEventListener('click', () => enter(b.dataset.world, b)));
hud.querySelector('.hud-back').addEventListener('click', exit);
hud.querySelector('.hud-next').addEventListener('click', nextRoom);
// The first wheel or swipe inside a room steps out instead of scrolling the page.
addEventListener('wheel', (e) => { if (inside) { e.preventDefault(); exit(); } }, { passive: false });
addEventListener('touchmove', (e) => { if (inside) { e.preventDefault(); exit(); } }, { passive: false });
addEventListener('keydown', (e) => {
  if (!inside) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); nextRoom(); return; }
  if (['Escape', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', ' ', 'Home', 'End'].includes(e.key) && !(e.key === ' ' && e.target.closest('button,a'))) { e.preventDefault(); exit(); }
});
addEventListener('scroll', () => { if (inside && !busy) exit(); }, { passive: true });
// Build each world before it is needed: when its case comes into view.
if (stage && 'IntersectionObserver' in window) {
  const pre = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { stage.prefetch(e.target.dataset.world); pre.unobserve(e.target); } }), { rootMargin: '50% 0px' });
  document.querySelectorAll('article[data-world]').forEach((a) => pre.observe(a));
}
// Clicking a case card on the board steps inside it; the pointer changes over a card.
const canvas = document.getElementById('stage');
let down = null;
addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }, { passive: true });
addEventListener('click', (e) => {
  if (!stage || inside || body.classList.contains('intro-active')) return;
  if (e.target.closest('a,button,.panel,header,.mute,.hud,.ticker')) return;
  if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  const key = stage.pick(e.clientX, e.clientY);
  if (key) enter(key);
});
let hoverRaf = 0;
addEventListener('pointermove', (e) => {
  if (!stage || inside || e.pointerType !== 'mouse' || hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0;
    const over = !e.target.closest('a,button,.panel,header') && stage.pick(e.clientX, e.clientY);
    canvas.style.cursor = over ? 'pointer' : '';
    document.documentElement.style.cursor = over ? 'pointer' : '';
  });
}, { passive: true });
