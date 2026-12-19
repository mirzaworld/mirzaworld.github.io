// Cold open, "Chain of Custody" (film_script_v2 §1.3).
// 3D opening (tower in rain, floor 22 goes red, the security floor, his laptop) -> the laptop's rain
// canvas takes the screen -> one red bit corrupts it -> attack windows flood
// the screen (AI and banking first, then the ATT&CK long tail) -> freeze -> Mirza logs in and runs the
// NIST SP 800-61 incident lifecycle; each phase shuts attacks down and the code turns green ->
// closing argument. Simulation only: RFC 5737 addresses, example domains, fictional figures.
import { VIRAL, CATALOGUE, RESPONSE } from './attacks.js';
import { createSound } from './sound.js';

let s = 20170307;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const shuffle = (a) => a.map((v) => [rnd(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PAL = {
  g: [34, 255, 110], gh: [214, 255, 228], r: [255, 59, 48], rh: [255, 214, 210],
};
const shades = (c) => Array.from({ length: 10 }, (_, i) => `rgba(${c[0]},${c[1]},${c[2]},${((i + 1) / 10).toFixed(2)})`);
const SH = { g: shades(PAL.g), r: shades(PAL.r) };
const HEAD = { g: `rgb(${PAL.gh})`, r: `rgb(${PAL.rh})` };

function spreadTimes(cols, rows, oc, or, { colDelay, accel, vRows, jump }) {
  const start = new Float64Array(cols).fill(Infinity), seed = new Int32Array(cols);
  const q = [{ c: oc, t: 0, r: or }];
  while (q.length) {
    let k = 0; for (let i = 1; i < q.length; i++) if (q[i].t < q[k].t) k = i;
    const { c, t, r } = q.splice(k, 1)[0];
    if (start[c] <= t) continue;
    start[c] = t; seed[c] = r;
    const d = () => colDelay * Math.exp(-t / accel) * (0.5 + rnd());
    const nr = () => Math.max(0, Math.min(rows - 1, r + Math.round((rnd() - 0.5) * rows * 0.5)));
    for (const n of [c - 1, c + 1]) if (n >= 0 && n < cols && start[n] === Infinity) q.push({ c: n, t: t + d(), r: nr() });
    if (rnd() < jump * Math.min(1, t / accel)) q.push({ c: (rnd() * cols) | 0, t: t + d() * 2, r: (rnd() * rows) | 0 });
  }
  const out = new Float32Array(cols * rows);
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) out[c * rows + r] = start[c] + Math.abs(r - seed[c]) / vRows;
  return out;
}

export function runIntro({ onDone, opening = null }) {
  const intro = document.getElementById('intro');
  const $ = (sel) => intro.querySelector(sel);
  const skip = document.getElementById('skip');
  const muteBtn = $('.mute');
  const small = innerWidth < 760;
  let done = false, raf = 0, snd = null, phase = 'rain';
  const timers = [];
  const at = (ms, fn) => timers.push(setTimeout(() => !done && fn(), ms));
  const shell = [document.querySelector('header.chrome'), document.getElementById('main'), document.querySelector('.foot'), document.querySelector('a.skip-link, .skiplink')].filter(Boolean);
  shell.forEach((el) => el.setAttribute('inert', ''));
  const S = (name, ...a) => { if (snd && !done) try { snd[name](...a); } catch { /* audio is optional */ } };

  // ---------- Rain inside the terminal ----------
  const canvas = $('.rain'), ctx = canvas.getContext('2d');
  const fs = small ? 12 : 15, dpr = Math.min(devicePixelRatio || 1, 1.5);
  let W, H, cols, rows, chars, streams, tRed, tGreen;
  function size() {
    const box = canvas.parentElement.getBoundingClientRect();
    W = Math.max(200, box.width); H = Math.max(120, box.height - 30);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `500 ${fs}px "Plex Mono", ui-monospace, Menlo, monospace`; ctx.textBaseline = 'top';
    cols = Math.floor(W / (fs * 0.78)); rows = Math.ceil(H / fs);
    chars = new Uint8Array(cols * rows).map(() => (rnd() < 0.5 ? 48 : 49));
    streams = [];
    for (let c = 0; c < cols; c++) for (let k = 0; k < (rnd() < 0.5 ? 3 : 2); k++) streams.push({ c, y: -rnd() * rows * 1.4 + rows * 0.35 * k, len: 6 + ((rnd() * 26) | 0), v: 9 + rnd() * 20 });
    tRed = spreadTimes(cols, rows, Math.round(cols * 0.42), Math.round(rows * 0.4), { colDelay: 0.55, accel: 1.2, vRows: rows / 1.4, jump: 0.4 });
    tGreen = spreadTimes(cols, rows, Math.round(cols / 2), Math.round(rows / 2), { colDelay: 0.3, accel: 1.4, vRows: rows / 1.6, jump: 0.45 });
  }
  let redAt = Infinity, greenAt = Infinity, speed = 1, seed = null, seedCol = 'r';
  const now = () => performance.now() / 1000;
  let prev = now();
  function draw() {
    raf = requestAnimationFrame(draw);
    const t = now(), dt = Math.min(0.05, t - prev); prev = t;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) chars[(rnd() * chars.length) | 0] = rnd() < 0.5 ? 48 : 49;
    const cw = W / cols, tr = t - redAt, tg = t - greenAt;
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
    if (seed) {
      const c = seedCol === 'r' ? PAL.r : PAL.g;
      ctx.save(); ctx.font = `600 ${fs * 1.6}px "Plex Mono", monospace`;
      ctx.shadowColor = `rgb(${c})`; ctx.shadowBlur = 24; ctx.fillStyle = `rgb(${c})`;
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 10);
      ctx.fillText('1', seed[0] * cw - fs * 0.3, seed[1] * fs - fs * 0.3); ctx.restore();
    }
  }

  // ---------- Attack windows ----------
  const layer = $('.wins');
  const total = small ? 18 : 40;
  const deck = [...VIRAL, ...shuffle(CATALOGUE)].slice(0, total);
  const wins = [];
  function openWindow(a, k) {
    const el = document.createElement('div');
    el.className = 'xwin';
    const w = small ? 62 + rnd() * 26 : 20 + rnd() * 14, h = small ? 11 + rnd() * 5 : 12 + rnd() * 8;
    const x = rnd() * (100 - w), y = 2 + rnd() * (94 - h);
    Object.assign(el.style, { left: x + 'vw', top: y + 'vh', width: w + 'vw', minHeight: h + 'vh', zIndex: 10 + k });
    el.innerHTML = '<div class="xbar"><i></i><i></i><i></i><span></span></div><pre></pre>';
    el.querySelector('span').textContent = a[0];
    layer.append(el);
    requestAnimationFrame(() => el.classList.add('on'));
    S('pop');
    const pre = el.querySelector('pre');
    a.slice(1).forEach((line, i) => setTimeout(() => {
      if (done) return;
      const sp = document.createElement('span'); sp.textContent = line + '\n';
      if (i === a.length - 2) sp.className = 'hot';
      pre.append(sp);
    }, 90 + i * 120));
    wins.push({ el, k });
  }
  function close(list, how) {
    list.forEach((w, i) => setTimeout(() => {
      if (done) return;
      w.el.classList.add(how);
      setTimeout(() => w.el.classList.add('closing'), how === 'secured' ? 380 : 120);
      setTimeout(() => w.el.remove(), 1100);
    }, i * Math.min(40, 900 / list.length)));
  }

  // ---------- Login and the response console ----------
  const ir = $('.ir'), irLog = $('.ir-log'), irPhases = $('.ir-phases'), irTitle = $('.ir-title');
  const addLine = (text, cls = '') => {
    const sp = document.createElement('span'); sp.textContent = text + '\n'; if (cls) sp.className = cls;
    irLog.append(sp); while (irLog.childNodes.length > (small ? 12 : 18)) irLog.firstChild.remove();
    return sp;
  };
  async function type(text, cls, ms = 55, secret = false) {
    const sp = addLine('', cls);
    for (const ch of text) { if (done) return; sp.textContent = sp.textContent.slice(0, -1) + (secret ? '•' : ch) + '\n'; S('key'); await sleep(ms + rnd() * ms * 0.6); }
  }

  async function respond() {
    phase = 'respond'; ir.classList.add('on'); S('heartbeat', true);
    await sleep(250);
    await type('login: mirza', 'p', 26);
    addLine('Password: ••••••••••••', 'p');
    addLine('Last login: Fri Dec 18 21:04:11 on console', 'dim');
    await sleep(150);
    await type('mirza@soc-01 ~ % respond --playbook nist-sp-800-61', 'cmd', 14);
    S('heartbeat', false); S('chime', 0);
    await sleep(200);
    ir.classList.add('big'); irTitle.textContent = 'IR-0417 · NIST SP 800-61 incident handling · mirza@soc-01';
    irPhases.innerHTML = RESPONSE.map((p) => `<li>${p.phase}</li>`).join('');
    const items = irPhases.querySelectorAll('li');
    let open = wins.filter((w) => w.el.isConnected);
    for (let pi = 0; pi < RESPONSE.length; pi++) {
      if (done) return;
      const ph = RESPONSE[pi]; items[pi].classList.add('now');
      addLine(`## ${ph.phase}`, 'ph');
      const lines = ph.lines.slice(0, 2);
      for (let li = 0; li < lines.length; li++) {
        if (done) return;
        const [text, cls] = lines[li];
        addLine('  ' + text, cls); S('key');
        if (ph.flag && li === 0) { open.forEach((w) => w.el.classList.add('flag')); S('alarm', false); }
        if (ph.flag && li === 1) { const fp = open.filter((_, i) => i % 4 === 3); close(fp, 'dismissed'); open = open.filter((w) => !fp.includes(w)); }
        if (ph.contain) {
          if (li === 0) { greenAt = now(); seed = null; intro.classList.add('restoring'); speed = 1; $('.mac-title').textContent = 'mirza — integrity restoring…'; }
          const n = Math.ceil(open.length * 0.22); const batch = open.splice(0, n); close(batch, 'secured'); S('whoosh');
        }
        if (ph.eradicate) { const n = Math.ceil(open.length / Math.max(1, lines.length - li)); const batch = open.splice(0, n); close(batch, 'secured'); if (batch.length) S('whoosh'); }
        await sleep(150);
      }
      items[pi].classList.remove('now'); items[pi].classList.add('ok'); S('chime', pi + 1);
      await sleep(250);
    }
    close(open, 'secured'); open = []; $('.mac-title').textContent = 'mirza — integrity verified';
    await sleep(400);
    ir.classList.add('leaving');
    verdict();
  }

  // ---------- Closing argument ----------
  const show = (sel) => $('.verdict ' + sel)?.classList.add('on');
  function verdict() {
    phase = 'verdict'; intro.classList.add('verdicting'); S('droneResolve'); S('resolve'); S('rainTicks', false);
    show('.v1');
    at(1400, () => show('.v3'));
    at(2800, () => show('.v4'));
    at(4600, finish);
  }

  // ---------- The cut ----------
  const seedNow = () => { phase = 'seed'; seed = [Math.round(cols * 0.42), Math.round(rows * 0.4)]; seedCol = 'r'; S('glitch'); };
  const redNow = () => { phase = 'red'; seed = null; redAt = now(); S('droneTense', 7); S('rainTicks', true, true); };
  function attack() {
    phase = 'alarm'; intro.classList.add('alarm'); $('.mac-title').textContent = 'mirza — integrity check FAILED'; S('alarm', true); speed = 1.5;
    // Flood, accelerating: 140 ms between windows, x0.9 each, never under 28 ms.
    let tt = 0, gap = 140;
    deck.forEach((a, k) => { at(tt, () => openWindow(a, k)); tt += gap; gap = Math.max(28, gap * 0.9); });
    const F = tt + 1600;
    at(F, () => {
      phase = 'freeze'; intro.classList.add('freeze'); intro.classList.remove('alarm'); speed = 0.04;
      S('alarm', false); S('droneCut'); S('impact'); S('rainTicks', false);
    });
    at(F + 800, () => { respond(); });
  }
  async function roll() {
    // Outside first (when the 3D opening runs): set the clear overlay before anything fades in.
    if (opening) { intro.classList.add('exterior'); document.body.classList.add('intro-exterior'); }
    intro.classList.add('rolling');
    phase = 'rain';
    await sleep(60); size(); draw();
    addEventListener('resize', size);
    if (opening) {
      // Outside first: the overlay is clear, the 3D stage plays; the laptop's screen is this rain canvas.
      await opening.play({ canvas, onOffice: () => { at(500, seedNow); at(1000, redNow); } });
      if (done) return;
      intro.classList.add('handoff'); intro.classList.remove('exterior'); document.body.classList.remove('intro-exterior');
      if (phase !== 'red') redNow();
      attack();
      return;
    }
    at(3400, seedNow); at(4300, redNow); at(5800, attack);
  }

  function finish() {
    if (done) return; done = true;
    timers.forEach(clearTimeout); opening?.cancel();
    intro.classList.remove('exterior'); document.body.classList.remove('intro-exterior');
    if (snd) snd.stopAll();
    try { sessionStorage.setItem('introSeen', '1'); } catch { /* storage blocked */ }
    removeEventListener('keydown', onKey); removeEventListener('resize', size);
    intro.classList.add('leaving');
    document.body.classList.remove('intro-active');
    shell.forEach((el) => el.removeAttribute('inert'));
    const m = document.getElementById('main'); if (m) { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); }
    onDone && onDone();
    setTimeout(() => { cancelAnimationFrame(raf); intro.classList.add('gone'); }, 1200);
  }

  // Sound is opt-in: the film starts silent and the score fades in only when asked for.
  const label = (on) => { muteBtn.classList.toggle('on', on); muteBtn.classList.remove('ask'); muteBtn.querySelector('.lbl').textContent = on ? 'Sound on' : 'Sound off'; muteBtn.setAttribute('aria-pressed', String(on)); };
  function catchUp() {
    if (phase === 'rain' || phase === 'seed') { S('droneStart'); S('rainTicks', true); }
    else if (phase === 'red') { S('droneStart'); S('droneTense', 4); S('rainTicks', true, true); }
    else if (phase === 'alarm') { S('droneStart'); S('droneTense', 2); S('rainTicks', true, true); } // never start the alarm mid-scene
    else if (phase === 'respond') { S('heartbeat', true); }
    else if (phase === 'verdict') { S('droneResolve'); }
  }
  function toggleSound() {
    if (!snd) { snd = createSound({ fadeIn: 2.5 }); if (!snd) return; label(true); catchUp(); return; }
    label(snd.toggle());
  }
  muteBtn.addEventListener('click', toggleSound);
  const onKey = (e) => { if (e.key === 'Escape') finish(); else if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey) toggleSound(); };
  addEventListener('keydown', onKey);
  skip.addEventListener('click', finish);
  roll();
  return finish;
}
