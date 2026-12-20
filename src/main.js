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
  if (reduced) document.getElementById('transcript')?.setAttribute('open', '');   // no film: its words, in full, as text
} catch {
  body.classList.add('no-webgl');
}

// The largest vertical gap the text panels leave free, as fractions of the viewport height. Phones stack full-width
// panels, so the board camera frames its subject inside this gap.
const chrome = document.querySelector('header.chrome');
function freeBand() {
  const vh = innerHeight, top0 = chrome ? chrome.getBoundingClientRect().bottom : 0;
  const rs = [...document.querySelectorAll(innerWidth < 600 ? '.act.cur > .panel, .cases-head.cur' : '.act > .panel, .cases-head')].map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.bottom > top0 && r.top < vh).sort((a, b) => a.top - b.top);
  let y = top0, best = [top0, top0];
  for (const r of rs) { if (r.top - y > best[1] - best[0]) best = [y, r.top]; y = Math.max(y, r.bottom); }
  if (vh - y > best[1] - best[0]) best = [y, vh];
  return [best[0] / vh, best[1] / vh];
}
// Scroll direction: which shot is on, and how far through it we are.
const sections = [...document.querySelectorAll('[data-scene]')], casesHead = document.querySelector('.cases-head');
let ticking = false, lastActive = null;
function direct() {
  ticking = false;
  if (!stage) return;
  const mid = innerHeight * 0.5, map = {};
  // Between sections (the case-files header) hold the last shot where it ended.
  let active = lastActive || sections[0].dataset.scene, local = lastActive ? 1 : 0;
  for (const s of sections) {
    const r = s.getBoundingClientRect();
    let p = Math.min(1, Math.max(0, (mid - r.top) / r.height));
    // The last section can never scroll its far end to mid-screen: measure it against how far it can actually go.
    if (s === sections[sections.length - 1]) { const maxY = document.documentElement.scrollHeight - innerHeight, pMax = (mid - (r.top + scrollY - maxY)) / r.height; if (pMax > 0.05 && pMax < 1) p = Math.min(1, Math.max(0, (mid - r.top) / r.height / pMax)); }
    map[s.dataset.scene] = p;
    if (r.top <= mid && r.bottom > mid) { active = s.dataset.scene; local = p; }
  }
  if (sections.length && sections[sections.length - 1].getBoundingClientRect().bottom <= mid) { active = 'final'; local = 1; }
  if (sections[0].getBoundingClientRect().top > mid) { active = sections[0].dataset.scene; local = 0; }
  lastActive = active;
  // Phones show one panel at a time (CSS keys off .cur); case panels swap their figures for the finding at the sheet key.
  const atMid = sections.some((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
  sections.forEach((s) => { s.classList.toggle('cur', atMid && s.dataset.scene === active); s.classList.toggle('kb', s.classList.contains('case') && s.dataset.scene === active && local > 0.72); });
  casesHead?.classList.toggle('cur', !atMid);   // the case-files header owns the gap between sections
  stage.setScroll(active, local, map, freeBand());
  if (reduced) stage.snap();
}
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(direct); } };
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

function rollStage(handoff = null) {
  direct();
  if (!stage) return;
  if (handoff) { scrollTo(0, 0); body.classList.add('pulling');
    // A cut, not a fade from black: the canvas, already holding the cover frame, shows at full opacity on the swap.
    const cv = document.getElementById('stage'); if (cv) { cv.style.transition = 'none'; body.classList.add('stage-on'); requestAnimationFrame(() => requestAnimationFrame(() => { cv.style.transition = ''; })); }
    const ps = document.querySelector('.pull-skip'); if (ps) ps.onclick = () => stage.skipPull(); Promise.resolve(stage.pullBack(handoff)).finally(() => body.classList.remove('pulling')); }
  stage.ready.then(() => { body.classList.add('stage-on'); direct(); WORLD_ORDER.forEach((k, i) => setTimeout(() => stage.prefetch(k), 4000 + i * 2500)); });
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
  runIntro({ onDone: rollStage, opening, warm: stage ? () => stage.warm() : null, prep: stage ? (c) => stage.preparePull(c) : null, aspectOf: stage ? () => stage.screenAspect() : null });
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

// ---------- Step inside a case file, scroll to step out (film_script_v3 §E1) ----------
// Every dive is the same move: the camera squares onto the card's evidence photo, the photo becomes the same
// image on a screen inside the case's world, and the camera pulls back into the room. Out is the reverse.
const hud = document.querySelector('.hud');
const shellEls = [document.querySelector('header.chrome'), document.getElementById('main'), document.querySelector('.foot'), document.querySelector('.skip-link')].filter(Boolean);
const shellInert = (on) => shellEls.forEach((el) => el.toggleAttribute('inert', on));
let inside = null, busy = false, enteredAt = 0, returnFocus = null, hudTimer = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));
function fillHud(key) {
  const w = WORLD_INFO[key];
  hud.querySelector('.hud-eyebrow').textContent = w.eyebrow;
  hud.querySelector('.hud-title').textContent = w.title;
  hud.querySelector('.hud-lines').textContent = w.lines.join(' ');
  hud.querySelector('.hud-ev').href = w.href;
}
function openWorld(key) {
  stage.show(key); fillHud(key);
  hud.hidden = false; hud.classList.remove('on'); body.classList.add('in-world'); shellInert(true);
  clearTimeout(hudTimer);
  // The panel waits for the pull-back to settle so it never covers the move.
  hudTimer = setTimeout(() => { hud.classList.add('on'); hud.querySelector('.hud-title').focus({ preventScroll: true }); }, reduced ? 0 : 1850);
  enteredAt = performance.now(); busy = false;
}
async function enter(key, from) {
  if (!stage || busy || inside || !WORLD_INFO[key]) return;
  busy = true; inside = key; returnFocus = from || document.querySelector(`.enter[data-world="${key}"]`);
  const art = document.getElementById('case-' + key);
  if (art) { const r = art.getBoundingClientRect(); if (r.top > innerHeight * 0.5 || r.bottom < innerHeight * 0.5) { art.scrollIntoView({ block: 'center', behavior: 'instant' }); direct(); await wait(60); } }
  body.classList.add('in-world');
  await stage.diveTo(key);
  openWorld(key);
}
function hideHud() { clearTimeout(hudTimer); hud.classList.remove('on'); }
async function nextRoom() {
  if (!inside || busy) return;
  const i = WORLD_ORDER.indexOf(inside), key = WORLD_ORDER[(i + 1) % WORLD_ORDER.length];
  busy = true; hideHud(); stage.stamp(inside);
  await stage.exitWorld();
  inside = key; returnFocus = document.querySelector(`.enter[data-world="${key}"]`);
  await stage.hop(key);
  document.getElementById('case-' + key)?.scrollIntoView({ block: 'center', behavior: 'instant' });
  openWorld(key);
}
async function exit() {
  if (!inside || busy || performance.now() - enteredAt < 500) return;
  busy = true; const was = inside; hideHud();
  await stage.exitWorld();
  hud.hidden = true; shellInert(false);
  const art = document.getElementById('case-' + was);
  if (art) { const r = art.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) art.scrollIntoView({ block: 'center', behavior: 'instant' }); }
  inside = null; direct();
  await stage.leave();
  body.classList.remove('in-world');
  busy = false; stage.stamp(was);
  returnFocus?.focus({ preventScroll: true });
}
document.querySelectorAll('.enter').forEach((b) => b.addEventListener('click', () => enter(b.dataset.world, b)));
hud.querySelector('.hud-back').addEventListener('click', exit);
hud.querySelector('.hud-next').addEventListener('click', nextRoom);
// The first wheel or swipe inside a room steps out instead of scrolling the page.
addEventListener('wheel', (e) => { if (inside) { e.preventDefault(); exit(); } }, { passive: false });
addEventListener('touchmove', (e) => { if (inside) { e.preventDefault(); exit(); } }, { passive: false });
// Esc during the pull-back skips to its last frame, as the film's Skip does.
addEventListener('keydown', (e) => { if (e.key === 'Escape' && body.classList.contains('pulling')) { e.preventDefault(); stage?.skipPull(); } });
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
  if (e.target.closest('a,button,.panel,header,.mute,.hud')) return;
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
