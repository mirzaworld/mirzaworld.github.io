// Score and sound design, synthesised live with the Web Audio API (no audio files).
// Starts silent; created only when the visitor turns sound on, then fades in.

export function createSound({ fadeIn = 1.2 } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ac = new AC();
  const master = ac.createGain(); master.gain.value = 0.0001;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
  master.connect(comp).connect(ac.destination);
  let level = 0.8, muted = false;
  const fade = (to, t = 0.4) => master.gain.setTargetAtTime(muted ? 0.0001 : to, ac.currentTime, t / 3);
  fade(level, fadeIn);

  // Shared noise buffer
  const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  { const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const noise = () => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; return s; };
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };

  // Simple reverb from a decaying noise impulse.
  const verb = ac.createConvolver();
  { const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    verb.buffer = ir; }
  const wet = ac.createGain(); wet.gain.value = 0.28; verb.connect(wet).connect(master);
  const out = (node, send = 0.3) => { node.connect(master); if (send) { const s = ac.createGain(); s.gain.value = send; node.connect(s).connect(verb); } };

  // ---- Drone: two detuned saws through a lowpass, slowly opening (tension) ----
  let drone = null;
  function droneStart() {
    const t = ac.currentTime, g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 120; f.Q.value = 6;
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), sub = ac.createOscillator();
    o1.type = o2.type = 'sawtooth'; o1.frequency.value = 55; o2.frequency.value = 55.4; sub.frequency.value = 27.5;
    o1.connect(f); o2.connect(f); sub.connect(f); f.connect(g); out(g, 0.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 3);
    [o1, o2, sub].forEach((o) => o.start());
    drone = { g, f, o1, o2, sub };
  }
  function droneTense(sec = 6) { if (!drone) return; const t = ac.currentTime; drone.f.frequency.setTargetAtTime(900, t, sec / 3); drone.o1.frequency.setTargetAtTime(58.3, t, sec / 2); drone.o2.frequency.setTargetAtTime(58.9, t, sec / 2); drone.g.gain.setTargetAtTime(0.3, t, sec / 3); }
  function droneCut() { if (!drone) return; drone.g.gain.cancelScheduledValues(ac.currentTime); drone.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.02); }
  function droneResolve() { if (!drone) return; const t = ac.currentTime; drone.f.frequency.setTargetAtTime(260, t, 1); drone.o1.frequency.setTargetAtTime(55, t, 1); drone.o2.frequency.setTargetAtTime(55.2, t, 1); drone.g.gain.setTargetAtTime(0.12, t, 0.8); }

  // ---- Data ticks under the rain ----
  let ticker = 0;
  function rainTicks(on, red = false) {
    clearInterval(ticker); if (!on) return;
    ticker = setInterval(() => {
      if (Math.random() > 0.55) return;
      const t = ac.currentTime, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.frequency.value = (red ? 1800 : 4200) + Math.random() * 3000; f.Q.value = 12;
      s.connect(f).connect(g); out(g, 0.15); env(g, t, 0.002, red ? 0.09 : 0.05, 0.03); s.start(t, Math.random()); s.stop(t + 0.06);
    }, 45);
  }

  // ---- Glitch sting: the first red bit ----
  function glitch() {
    const t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(), ws = ac.createWaveShaper();
    const curve = new Float32Array(256); for (let i = 0; i < 256; i++) curve[i] = Math.round(((i / 128) - 1) * 4) / 4; ws.curve = curve;
    o.type = 'square'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
    o.connect(ws).connect(g); out(g, 0.5); env(g, t, 0.005, 0.25, 0.4); o.start(t); o.stop(t + 0.5);
    const s = noise(), hp = ac.createBiquadFilter(), g2 = ac.createGain(); hp.type = 'highpass'; hp.frequency.value = 2000;
    s.connect(hp).connect(g2); out(g2, 0.3); env(g2, t, 0.002, 0.18, 0.18); s.start(t); s.stop(t + 0.25);
  }

  // ---- Alarm: soft two-tone pulse ----
  let alarmT = 0;
  // The P1 tone. far: heard from 700 m across the river (low-passed at 700 Hz, about -30 dB).
  function alarm(on, far = false) {
    clearInterval(alarmT); if (!on) return;
    let hi = false;
    const beep = () => {
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = hi ? 880 : 660; hi = !hi; f.type = 'lowpass'; f.frequency.value = far ? 700 : 2400;
      o.connect(f).connect(g); out(g, 0.35); env(g, t, 0.02, far ? 0.03 : 0.07, 0.38); o.start(t); o.stop(t + 0.45);
    };
    beep(); alarmT = setInterval(beep, 520);
  }

  // ---- Window pop: a click and a tiny blip ----
  let lastPop = 0;
  function pop() {
    const t = ac.currentTime; if (t - lastPop < 0.025) return; lastPop = t;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(900 + Math.random() * 900, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.05);
    o.connect(g); out(g, 0.1); env(g, t, 0.002, 0.06, 0.06); o.start(t); o.stop(t + 0.1);
  }

  // ---- Impact, then silence: the freeze ----
  function impact() {
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.2);
    o.connect(g); out(g, 0.6); env(g, t, 0.005, 0.9, 1.6); o.start(t); o.stop(t + 1.8);
    const s = noise(), lp = ac.createBiquadFilter(), g2 = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 400;
    s.connect(lp).connect(g2); out(g2, 0.6); env(g2, t, 0.003, 0.5, 0.9); s.start(t); s.stop(t + 1);
  }

  // ---- Keystroke ----
  function key() {
    const t = ac.currentTime, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.frequency.value = 2500 + Math.random() * 1500; f.Q.value = 3;
    s.connect(f).connect(g); out(g, 0.08); env(g, t, 0.001, 0.12, 0.035); s.start(t, Math.random()); s.stop(t + 0.05);
  }

  // ---- Heartbeat under the login ----
  let heartT = 0;
  function heartbeat(on) {
    clearInterval(heartT); if (!on) return;
    const thump = (d) => { const t = ac.currentTime + d, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.15); o.connect(g); out(g, 0.1); env(g, t, 0.005, 0.35, 0.2); o.start(t); o.stop(t + 0.3); };
    const beat = () => { thump(0); thump(0.22); };
    beat(); heartT = setInterval(beat, 1050);
  }

  // ---- Chime: each response phase completed ----
  function chime(step = 0) {
    const t = ac.currentTime, base = [523.25, 587.33, 659.25, 783.99, 880][step % 5];
    [1, 2, 3].forEach((h, i) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = base * h;
      o.connect(g); out(g, 0.5); env(g, t + i * 0.005, 0.01, 0.12 / (h * 1.4), 1.4); o.start(t); o.stop(t + 1.6);
    });
  }

  // ---- Whoosh: attacks being shut down ----
  function whoosh() {
    const t = ac.currentTime, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + 0.6);
    s.connect(f).connect(g); out(g, 0.4); env(g, t, 0.15, 0.2, 0.5); s.start(t); s.stop(t + 0.8);
  }

  // ---- Resolve: warm chord under the closing argument ----
  function resolve() {
    const t = ac.currentTime;
    [130.81, 196.0, 261.63, 329.63, 392.0].forEach((fr, i) => {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = fr; o2.frequency.value = fr * 1.003;
      f.type = 'lowpass'; f.frequency.value = 900;
      o.connect(f); o2.connect(f); f.connect(g); out(g, 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 - i * 0.006, t + 2.5); g.gain.setTargetAtTime(0.0001, t + 7, 1.6);
      o.start(t); o2.start(t); o.stop(t + 13); o2.stop(t + 13);
    });
  }


  // ---- The TV in the dark room: a news sting and a ticking bed through a small speaker ----
  const tvHP = ac.createBiquadFilter(); tvHP.type = 'highpass'; tvHP.frequency.value = 180;
  const tvLP = ac.createBiquadFilter(); tvLP.type = 'lowpass'; tvLP.frequency.value = 6000;
  const tvSend = ac.createGain(); tvSend.gain.value = 0.3;
  tvHP.connect(tvLP); tvLP.connect(master); tvLP.connect(tvSend).connect(verb);
  let bedTimer = 0, pad = null, subN = null, faxNode = null;
  function news() {
    if (pad) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.7); env(g, t, 0.005, 0.45, 1.0); o.connect(g).connect(tvHP); o.start(t); o.stop(t + 1.4);
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(280, t); f.frequency.exponentialRampToValueAtTime(2200, t + 6);
    const pg = ac.createGain(); pg.gain.setValueAtTime(0.0001, t); pg.gain.exponentialRampToValueAtTime(0.05, t + 3);
    const oscs = [110, 164.81, 220.4, 277.2].map((fr) => { const s = ac.createOscillator(); s.type = 'sawtooth'; s.frequency.value = fr; s.connect(f); s.start(t); return s; });
    f.connect(pg).connect(tvHP); pad = { pg, oscs };
    let k = 0;
    bedTimer = setInterval(() => { const tt = ac.currentTime, s = noise(), bp = ac.createBiquadFilter(), gg = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = k++ % 4 === 0 ? 2200 : 3400; bp.Q.value = 9; env(gg, tt, 0.002, 0.1, 0.05); s.connect(bp).connect(gg).connect(tvHP); s.start(tt); s.stop(tt + 0.1); }, 500);
  }
  // ---- The broadcast voices (recorded locally with an open TTS model), played through the set's speaker ----
  const voices = {};
  function loadVoices(names = ['anchor1', 'guest', 'anchor2']) {
    return Promise.all(names.map((n) => voices[n] || (voices[n] = fetch(`audio/${n}.m4a`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).catch(() => null))));
  }
  let voiceNode = null;
  function voice(name, { phone = false, video = false, gain = 0.9 } = {}) {
    return loadVoices([name]).then(([buf]) => {
      if (!buf) return 0;
      const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = buf; g.gain.value = gain;
      let node = src;
      if (phone) {                       // a remote guest on a line: 300 Hz - 3.4 kHz and a little grit
        const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), sh = ac.createWaveShaper();
        hp.type = 'highpass'; hp.frequency.value = 320; lp.type = 'lowpass'; lp.frequency.value = 3300;
        const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); } sh.curve = c;
        node = src.connect(hp).connect(lp).connect(sh);
      } else if (video) {                // a guest on a video call: 120 Hz - 7.5 kHz and a small room
        const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), dl = ac.createDelay(0.1), fb = ac.createGain(), wet = ac.createGain(), mix = ac.createGain();
        hp.type = 'highpass'; hp.frequency.value = 120; lp.type = 'lowpass'; lp.frequency.value = 7500; dl.delayTime.value = 0.023; fb.gain.value = 0.3; wet.gain.value = 0.15;
        const dry = src.connect(hp).connect(lp); dry.connect(mix); dry.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(mix);
        node = mix;
      }
      node.connect(g).connect(tvHP);
      if (pad) pad.pg.gain.setTargetAtTime(0.012, ac.currentTime, 0.2);   // the bed ducks under speech
      src.start(); voiceNode = src;
      src.onended = () => { if (voiceNode === src) { voiceNode = null; if (pad) pad.pg.gain.setTargetAtTime(0.04, ac.currentTime, 0.4); } };
      return buf.duration;
    });
  }
  function voiceStop() { if (voiceNode) { try { voiceNode.stop(); } catch { /* ended */ } voiceNode = null; } }
  function tvOpen() { const t = ac.currentTime; tvHP.frequency.setTargetAtTime(20, t, 0.27); tvLP.frequency.setTargetAtTime(18000, t, 0.27); tvSend.gain.setTargetAtTime(0.02, t, 0.27); }
  function duck() { const t = ac.currentTime; if (pad) pad.pg.gain.setTargetAtTime(0.02, t, 0.1); clearInterval(bedTimer); }
  function beep(f = 2700, v = 1) { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), vg = ac.createGain(); vg.gain.value = v; o.frequency.value = f; env(g, t, 0.003, 0.05, 0.08); o.connect(g).connect(vg); out(vg, 0.1); o.start(t); o.stop(t + 0.15); }
  // A closure tick (about -30 dB), never closer than 25 ms to the last.
  let lastTick = 0;
  function tick() { const t = ac.currentTime; if (t - lastTick < 0.025) return; lastTick = t; const s = ac.createBufferSource(), b = ac.createBuffer(1, 220, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < 220; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 30); s.buffer = b; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; const g = ac.createGain(); g.gain.value = 0.03; s.connect(hp).connect(g); out(g, 0); s.start(t); }
  function ring(i = 0) {
    const t = ac.currentTime, base = [1300, 1040, 1520][i % 3];
    for (let k = 0; k < 2; k++) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.frequency.value = base; o2.frequency.value = base * 1.26; p.pan.value = [-0.6, 0.35, 0.7][i % 3]; const st = t + k * 0.42; env(g, st, 0.01, 0.022, 0.3); o.connect(g); o2.connect(g); g.connect(p); out(p, 0.25); o.start(st); o2.start(st); o.stop(st + 0.36); o2.stop(st + 0.36); }
  }
  function door() { const t = ac.currentTime, s = noise(), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'bandpass'; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(680, t + 1.1); f.Q.value = 2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); s.connect(f).connect(g); out(g, 0.15); s.start(t); s.stop(t + 1.2); }
  function thud() { const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.22); env(g, t, 0.004, 0.22, 0.25); o.connect(g); out(g, 0.2); o.start(t); o.stop(t + 0.5); if (pad) pad.pg.gain.setTargetAtTime(0.01, t, 0.2); }
  function fax(on) {
    if (on && !faxNode) { const s = noise(), f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 3; g.gain.value = 0.01; lfo.frequency.value = 24; lg.gain.value = 0.006; lfo.connect(lg).connect(g.gain); s.connect(f).connect(g); out(g, 0.1); s.start(); lfo.start(); faxNode = { s, lfo, g }; }
    else if (!on && faxNode) { const n = faxNode; faxNode = null; n.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.05); setTimeout(() => { try { n.s.stop(); n.lfo.stop(); } catch { /* stopped */ } }, 400); }
  }
  function sub() { if (subN) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 40; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 1.5); o.connect(g); out(g, 0); o.start(t); subN = { o, g }; }
  // The freeze: everything stops for 0.4 s.
  function quiet() { const t = ac.currentTime; if (pad) pad.pg.gain.setTargetAtTime(0.0001, t, 0.02); if (subN) subN.g.gain.setTargetAtTime(0.0001, t, 0.02); }
  function stopAll() { voiceStop(); clearInterval(bedTimer); fax(false); quiet(); rainTicks(false); alarm(false); heartbeat(false); fade(0.0001, 1.2); setTimeout(() => ac.close().catch(() => {}), 1800); }
  function toggle() { muted = !muted; fade(level, 0.2); return !muted; }

  return { ac, news, loadVoices, voice, voiceStop, tvOpen, duck, beep, tick, ring, door, thud, fax, sub, quiet, droneStart, droneTense, droneCut, droneResolve, rainTicks, glitch, alarm, pop, impact, key, heartbeat, chime, whoosh, resolve, stopAll, toggle };
}
