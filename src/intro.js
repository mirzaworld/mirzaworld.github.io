// The opening, "Zero-Week" (film_script_v3 §C). A headphones card; Begin starts the film with sound on.
// The 3D part (news broadcast, the tower, floor 22, his door, his laptop) plays on the stage; the laptop's
// screen is this rain canvas, so the handoff to 2D is the same picture. One red digit spreads; attack
// windows flood the screen; freeze; Mirza logs in and runs the NIST SP 800-61 lifecycle; closing words.
// Simulation only: RFC 5737 addresses, example domains, fictional figures.
import { VIRAL, CATALOGUE } from './attacks.js';
import { createSound } from './sound.js';

let s = 20170307;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const shuffle = (a) => a.map((v) => [rnd(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const G = [63, 208, 201], GH = [214, 255, 250], R = [255, 68, 56], RH = [255, 214, 210];
const shades = (c) => Array.from({ length: 10 }, (_, i) => `rgba(${c[0]},${c[1]},${c[2]},${(((i + 1) / 10) * 0.85).toFixed(3)})`);
const SH = { g: shades(G), r: shades(R) };
const HEAD = { g: `rgb(${GH})`, r: `rgb(${RH})` };
const PHASES = [
  '[1/5] preparation         contacts, logs, playbook ready     ✓',
  '[2/5] detection/analysis  scope confirmed, timeline started  ✓',
  '[3/5] containment         hosts isolated, images hashed      ✓',
  '[4/5] eradication         credentials rotated, rebuilt clean ✓',
  '[5/5] post-incident       evidence filed, memo drafted       ✓',
];

export function runIntro({ onDone, opening = null, warm = null }) {
  const intro = document.getElementById('intro');
  const $ = (sel) => intro.querySelector(sel);
  const skip = document.getElementById('skip');
  const muteBtn = $('.mute'), card = $('.preroll'), begin = $('.begin');
  const small = innerWidth < 760;
  let done = false, begun = false, raf = 0, snd = null, phase = 'card';
  const timers = [];
  const at = (ms, fn) => timers.push(setTimeout(() => !done && fn(), ms));
  const shell = [document.querySelector('header.chrome'), document.getElementById('main'), document.querySelector('.foot'), document.querySelector('a.skip-link')].filter(Boolean);
  shell.forEach((el) => el.setAttribute('inert', ''));
  const S = (name, ...a) => { if (snd && !done) try { snd[name]?.(...a); } catch { /* audio is optional */ } };

  // ---------- The rain: one 4:3 canvas, glyph height 1/48 of its height, in 3D and in 2D ----------
  const canvas = $('.rain'), ctx = canvas.getContext('2d');
  const W = small ? 960 : 1280, H = W * 0.75, fs = H / 48, cw = fs * 0.62;
  canvas.width = W; canvas.height = H;
  ctx.font = `400 ${fs}px "Plex Mono", ui-monospace, Menlo, monospace`; ctx.textBaseline = 'top';
  const cols = Math.floor(W / cw), rows = 48;
  const chars = new Uint8Array(cols * rows).map(() => (rnd() < 0.5 ? 48 : 49));
  const streams = [];
  for (let c = 0; c < cols; c++) for (let k = 0; k < (rnd() < 0.5 ? 3 : 2); k++) streams.push({ c, y: -rnd() * rows * 1.4 + rows * 0.35 * k, len: 6 + ((rnd() * 26) | 0), v: 9 + rnd() * 20 });
  // Red spreads from one digit: radius grows with the square of time, the whole screen by 2.7 s.
  const sc = Math.round(cols * 0.46), sr = Math.round(rows * 0.38);
  const Rmax = Math.max(Math.hypot(sc, sr), Math.hypot(cols - sc, sr), Math.hypot(sc, rows - sr), Math.hypot(cols - sc, rows - sr));
  const tRed = new Float32Array(cols * rows), tGreen = new Float32Array(cols * rows);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const d = Math.hypot(c - sc, r - sr);
    tRed[c * rows + r] = d < 0.5 ? 0 : 2.7 * Math.sqrt(d / Rmax) + (rnd() - 0.5) * 0.3;
    tGreen[c * rows + r] = (Math.abs(c - cols / 2) / (cols / 2)) * 2.4 + rnd() * 0.25;   // back to green, column by column
  }
  let redAt = Infinity, greenAt = Infinity, speed = 1;
  const now = () => performance.now() / 1000;
  let prev = now();
  function draw() {
    raf = requestAnimationFrame(draw);
    const t = now(), dt = Math.min(0.05, t - prev); prev = t;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (speed > 0) for (let i = 0; i < 6; i++) chars[(rnd() * chars.length) | 0] = rnd() < 0.5 ? 48 : 49;
    const tr = t - redAt, tg = t - greenAt;
    for (const st of streams) {
      st.y += st.v * dt * speed;
      if (st.y - st.len > rows) { st.y = -rnd() * 10; st.len = 6 + ((rnd() * 26) | 0); st.v = 9 + rnd() * 20; }
      const head = Math.floor(st.y);
      for (let k = 0; k < st.len; k++) {
        const r = head - k; if (r < 0 || r >= rows) continue;
        const idx = st.c * rows + r;
        const col = tg >= tGreen[idx] ? 'g' : tr >= tRed[idx] ? 'r' : 'g';
        ctx.fillStyle = k === 0 ? HEAD[col] : SH[col][Math.max(0, Math.min(9, Math.round(9 * Math.pow(1 - k / st.len, 1.3))))];
        ctx.fillText(String.fromCharCode(chars[idx]), st.c * cw, r * fs);
      }
    }
  }

  // ---------- Attack windows: 14 on an implicit 4 x 3 grid (8 on phones), overlap at most 15% ----------
  const layer = $('.wins');
  const total = small ? 8 : 14;
  const deck = [...VIRAL, ...shuffle(CATALOGUE)].slice(0, total);
  const wins = [];
  function place(n) {
    const out = [], vw = innerWidth, vh = innerHeight, gc = small ? 2 : 4, gr = small ? 4 : 3;
    const ww = small ? vw * 0.46 : clamp(vw * 0.21, 240, 330), wh = small ? 104 : 118;
    const cellW = vw / gc, cellH = (vh - 120) / gr, cells = shuffle([...Array(gc * gr).keys()]);
    const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    for (let i = 0; i < n; i++) {
      let pick = null;
      for (let k = 0; k < 40; k++) {
        const cell = i < cells.length ? cells[i] : (rnd() * cells.length) | 0, loose = i >= cells.length ? (rnd() - 0.5) * cellW * 0.8 : 0;
        const rc = { x: clamp((cell % gc) * cellW + (cellW - ww) / 2 + (rnd() - 0.5) * 32 + loose, 10, vw - ww - 10), y: clamp(56 + Math.floor(cell / gc) * cellH + (cellH - wh) / 2 + (rnd() - 0.5) * 32 + loose * 0.4, 10, vh - wh - 70), w: ww, h: wh };
        if (out.every((o) => over(o, rc) <= 0.15 * ww * wh)) { pick = rc; break; }
        pick ||= rc;
      }
      out.push(pick);
    }
    return out;
  }
  function openWindow(a, rc, k) {
    const el = document.createElement('div');
    el.className = 'xwin';
    Object.assign(el.style, { left: rc.x + 'px', top: rc.y + 'px', width: rc.w + 'px', zIndex: 10 + k });
    el.innerHTML = '<div class="xbar"><span></span></div><p class="xh"></p><p class="xl"></p><p class="xl"></p>';
    el.querySelector('span').textContent = a[0];
    const p = el.querySelectorAll('p'); p[0].textContent = a[1] || ''; p[1].textContent = a[2] || ''; p[2].textContent = a[3] || '';
    layer.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    S('pop');
    wins.push({ el, k });
  }
  function close(list) { list.forEach((w, i) => setTimeout(() => { if (done) return; w.el.classList.add('closing'); setTimeout(() => w.el.remove(), 200); }, i * 120)); }

  // ---------- Login and the response console (exact text, §C9) ----------
  const ir = $('.ir'), irLog = $('.ir-log');
  const addLine = (text, cls = '') => { const sp = document.createElement('span'); sp.textContent = text + '\n'; if (cls) sp.className = cls; irLog.append(sp); return sp; };
  async function type(text, cls, ms) {
    const sp = addLine('', cls);
    for (const ch of text) { if (done) return; sp.textContent = sp.textContent.slice(0, -1) + ch + '\n'; S('key'); await sleep(ms); }
  }
  async function respond() {
    phase = 'respond'; ir.classList.add('on');
    await type('login: mirza', 'p', 25);
    addLine('password: ••••••••••', 'p');
    await sleep(150);
    await type('mirza@soc ~ % ir --playbook nist-800-61 --case 2026-1218-2147', 'cmd', 18);
    let open = wins.filter((w) => w.el.isConnected).reverse();
    for (let i = 0; i < PHASES.length; i++) {
      await sleep(450); if (done) return;
      addLine(PHASES[i], 'ok'); S('chime', i + 1);
      if (i === 0) { greenAt = now(); intro.classList.add('restoring'); speed = 1; }
      const n = i === PHASES.length - 1 ? open.length : Math.ceil(open.length / (PHASES.length - i));
      close(open.splice(0, n));
    }
    addLine('mirza@soc ~ % _', 'p');
    await sleep(350);
    ir.classList.add('leaving');
    verdict();
  }

  // ---------- Closing words ----------
  const show = (sel) => $('.verdict ' + sel)?.classList.add('on');
  function verdict() {
    phase = 'verdict'; intro.classList.add('verdicting'); S('droneResolve'); S('resolve');
    show('.v1'); at(1200, () => show('.v3')); at(2200, () => show('.v4'));
    at(3600, finish);
  }

  // ---------- The cut ----------
  const seedNow = () => { phase = 'seed'; redAt = now(); S('sub'); };
  function attack() {
    phase = 'alarm'; intro.classList.add('alarm');
    if (redAt === Infinity) redAt = now() - 1.5;
    const rects = place(deck.length);
    let tt = 0, gap = 260;
    deck.forEach((a, k) => { at(tt, () => openWindow(a, rects[k], k)); tt += gap; gap *= 0.88; });
    at(3400, () => { phase = 'freeze'; intro.classList.add('freeze'); speed = 0; S('droneCut'); S('fax', false); S('quiet'); });
    at(3800, respond);
  }
  const cue = (name) => {
    if (name === 'tvOpen') S('tvOpen');
    else if (name === 'cut') S('duck');
    else if (name.startsWith('ring')) S('ring', +name.slice(4));
    else if (name === 'beep') S('beep');
    else if (name === 'door') S('door');
    else if (name === 'thud') { S('thud'); S('fax', true); }
  };
  async function roll() {
    begun = true; phase = 'tv';
    card.classList.add('gone'); intro.classList.remove('card');
    if (opening) { intro.classList.add('exterior'); document.body.classList.add('intro-exterior'); }
    intro.classList.add('rolling');
    draw();
    if (opening) {
      S('news');
      await opening.play({ canvas, onOffice: () => at(1100, seedNow), onCue: cue });
      if (done) return;
      intro.classList.add('handoff'); intro.classList.remove('exterior'); document.body.classList.remove('intro-exterior');
      attack();
      return;
    }
    at(1500, seedNow); at(3800, attack);
  }

  function finish() {
    if (done) return; done = true;
    timers.forEach(clearTimeout); opening?.cancel();
    intro.classList.remove('exterior'); document.body.classList.remove('intro-exterior');
    if (snd) snd.stopAll();
    try { sessionStorage.setItem('introSeen', '1'); } catch { /* storage blocked */ }
    removeEventListener('keydown', onKey);
    intro.classList.add('leaving');
    document.body.classList.remove('intro-active');
    shell.forEach((el) => el.removeAttribute('inert'));
    const m = document.getElementById('main'); if (m) { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); }
    onDone && onDone();
    setTimeout(() => { cancelAnimationFrame(raf); intro.classList.add('gone'); }, 900);
  }

  // ---------- Sound: on by default, chosen once, remembered for the session ----------
  let want = true; try { want = sessionStorage.getItem('sound') !== 'off'; } catch { /* storage blocked */ }
  const label = (on) => { muteBtn.classList.toggle('on', on); muteBtn.querySelector('.lbl').textContent = on ? 'Sound on' : 'Sound off'; muteBtn.setAttribute('aria-pressed', String(on)); };
  const remember = (on) => { try { sessionStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* storage blocked */ } };
  label(want);
  function catchUp() { if (phase === 'tv' || phase === 'seed') S('news'); else if (phase === 'verdict') S('droneResolve'); }
  function toggleSound() {
    if (!begun || !snd) {
      want = !want; label(want); remember(want);
      if (begun && want && !snd) { snd = createSound({ fadeIn: 1 }); if (snd) catchUp(); }
      return;
    }
    const on = snd.toggle(); label(on); remember(on);
  }
  muteBtn.addEventListener('click', toggleSound);
  const onKey = (e) => {
    if (e.key === 'Escape') finish();
    else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) toggleSound();
  };
  addEventListener('keydown', onKey);
  skip.addEventListener('click', finish);

  // ---------- The card: Begin wakes the audio and starts t = 0; it activates once the scenes are warm ----------
  intro.classList.add('card');
  let warmDone = false;
  begin.setAttribute('aria-disabled', 'true');
  const enable = () => { if (done) return; warmDone = true; begin.removeAttribute('aria-disabled'); begin.classList.add('ready'); };
  setTimeout(enable, 3000);
  (warm ? warm() : Promise.resolve()).then(enable, enable);
  begin.addEventListener('click', () => {
    if (begun || done || !warmDone) return;
    if (want) { snd = createSound({ fadeIn: 0.4 }); snd?.ac?.resume?.(); }
    roll();
  });
  requestAnimationFrame(() => begin.focus({ preventScroll: true }));
  return finish;
}
