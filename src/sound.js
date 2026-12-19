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
  function alarm(on) {
    clearInterval(alarmT); if (!on) return;
    let hi = false;
    const beep = () => {
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = hi ? 880 : 660; hi = !hi; f.type = 'lowpass'; f.frequency.value = 2400;
      o.connect(f).connect(g); out(g, 0.35); env(g, t, 0.02, 0.07, 0.38); o.start(t); o.stop(t + 0.45);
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

  function stopAll() { rainTicks(false); alarm(false); heartbeat(false); fade(0.0001, 1.2); setTimeout(() => ac.close().catch(() => {}), 1800); }
  function toggle() { muted = !muted; fade(level, 0.2); return !muted; }

  return { ac, droneStart, droneTense, droneCut, droneResolve, rainTicks, glitch, alarm, pop, impact, key, heartbeat, chime, whoosh, resolve, stopAll, toggle };
}
