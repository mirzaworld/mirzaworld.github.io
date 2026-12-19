// "Someone keeps dropping files": case folders tossed onto the desk from frame left at a doubling rate,
// new risk classes, more of them AI-driven as the pile grows (film_script_v2 §4.2). Tidied into FILED stacks at the end.
import * as THREE from 'three';
import { seeded, smooth } from './kit.js';

const LABELS = ['Unpatched server', 'Vendor breach', 'MFA fatigue', 'Ransomware', 'Cloud misconfig', 'Access recert', 'Deepfake CEO call', 'Prompt injection', 'LLM data leak', 'Model supply chain', 'AI phishing kit', 'Shadow AI', 'Voice clone fraud', 'Agent over-permission', 'Data poisoning', 'Jailbreak'];
// Releases per section: 2^s (brief 1, brief2 2, hinge 4, hinge2 8, risk 16, packets 32, signals rest).
const RELEASE = { brief: 1, brief2: 2, hinge: 4, hinge2: 8, risk: 16, packets: 32, signals: 64 };
const SEQ = ['brief', 'brief2', 'hinge', 'hinge2', 'risk', 'packets', 'signals'];

function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d');
  const tabs = ['#d9c08c', '#d9c08c', '#c0392b', '#d9c08c', '#2f6db3', '#d9c08c', '#d9c08c', '#d9c08c', '#c0392b', '#d9c08c'];
  LABELS.forEach((lab, i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 512;
    g.fillStyle = '#d9c08c'; g.fillRect(x, y, 512, 512);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(120,90,40,${Math.random() * 0.06})`; g.fillRect(x + Math.random() * 512, y + Math.random() * 512, 2, 2); }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + 470, 512, 4);
    g.fillStyle = tabs[i % tabs.length]; g.fillRect(x + 300, y, 180, 56); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x + 300, y + 54, 180, 3);
    g.fillStyle = '#fbfaf6'; g.fillRect(x + 36, y + 70, 440, 76); g.strokeStyle = 'rgba(0,0,0,.15)'; g.strokeRect(x + 36, y + 70, 440, 76);
    g.fillStyle = '#1d1d1f'; g.font = `600 ${lab.length > 16 ? 34 : 40}px "IBM Plex Mono", Menlo, monospace`; g.fillText(lab, x + 52, y + 122);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createPile({ scene, TOP, small, reduced, blockers }) {
  const r = seeded(1218);
  const CAP = small ? 60 : 120, PER = small ? 8 : 12;
  const geo = new THREE.BoxGeometry(0.31, 0.013, 0.235);
  const cell = new Float32Array(CAP * 2);
  const mat = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.25 + aCell;\n#endif');
  };
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  const mesh = new THREE.InstancedMesh(geo, mat, CAP); mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);
  // Slots (x, z, base y, cap). R1 sits on the books.
  let slots = [
    { x: -0.40, z: -0.32, y: TOP, cap: PER }, { x: -0.74, z: 0.06, y: TOP, cap: PER }, { x: -0.62, z: 0.34, y: TOP, cap: PER },
    { x: 0.42, z: -0.34, y: TOP + 0.245, cap: PER }, { x: 0.66, z: -0.16, y: TOP, cap: PER }, { x: 0.66, z: 0.40, y: TOP, cap: PER },
    { x: 0.22, z: -0.47, y: TOP, cap: 4 },
  ];
  const floorSlots = [{ x: -1.10, z: -0.10, y: 0, cap: 40, floor: true }, { x: 1.05, z: 0.30, y: 0, cap: 40, floor: true }];
  // Occlusion rule: drop any desk slot whose full-height box crosses a sightline to the laptop, phone or firewall.
  const ray = new THREE.Ray(), bb = new THREE.Box3(), hit = new THREE.Vector3();
  slots = slots.filter((s) => {
    bb.min.set(s.x - 0.17, s.y, s.z - 0.13); bb.max.set(s.x + 0.17, s.y + s.cap * 0.014 + 0.02, s.z + 0.13);
    for (const { from, to } of blockers) { ray.origin.copy(from); ray.direction.copy(to).sub(from).normalize(); const p = ray.intersectBox(bb, hit); if (p && p.distanceTo(from) < to.distanceTo(from)) return false; }
    return true;
  });
  const all = slots.concat(floorSlots), fill = all.map(() => 0);
  const F = []; // folder state
  const LEFT = new THREE.Vector3(-0.82, 0, 0.57);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let released = 0, queue = [], reached = -1, tidy = 0;
  function pickCell(n) { const ai = n > 7 ? r() < 0.8 : r() < 0.15; const i = n === 0 ? 0 : ai ? 6 + ((r() * 10) | 0) : 1 + ((r() * 5) | 0); return [(i % 4) * 0.25, 0.75 - Math.floor(i / 4) * 0.25]; }
  function add(now, animate) {
    if (F.length >= CAP) return;
    const si = all.findIndex((s, i) => fill[i] < s.cap); if (si < 0) return;
    const s = all[si], h = fill[si]++;
    const land = new THREE.Vector3(s.x + (r() - 0.5) * 0.06, s.y + 0.0065 + h * 0.0135, s.z + (r() - 0.5) * 0.06);
    const yaw = (r() - 0.5) * 0.52, n = F.length, [cu, cv] = pickCell(n);
    cell[n * 2] = cu; cell[n * 2 + 1] = cv; geo.attributes.aCell.needsUpdate = true;
    const slide = 0.02 + r() * 0.04;
    F.push({ land, yaw, slide, t0: animate ? now + queue.length * 0 : -10, from: land.clone().addScaledVector(LEFT, 0.5 + r() * 0.3).setY(land.y + 0.35 + r() * 0.15), roll: (r() - 0.5) * 0.18, pitch: (r() - 0.5) * 0.18, rest: [(r() - 0.5) * 0.05, (r() - 0.5) * 0.05], slot: si, h });
    mesh.count = F.length;
  }
  // Tidy targets: four squared stacks.
  const stacks = [{ x: -0.40, z: -0.32, y: TOP }, { x: 0.42, z: -0.34, y: TOP + 0.245 }, { x: -1.10, z: -0.10, y: 0 }, { x: 1.05, z: 0.30, y: 0 }];
  const bandTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#b3261e'; g.font = '800 40px "IBM Plex Mono", Menlo, monospace'; g.fillText('FILED', 66, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.245), new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.8 }), 4); bands.visible = false; scene.add(bands);
  if (reduced) { for (let i = 0; i < 60; i++) add(0, false); }
  function sectionReached(name, now, instant) {
    const i = SEQ.indexOf(name); if (i <= reached) return;
    for (let k = reached + 1; k <= i; k++) {
      const n = Math.min(RELEASE[SEQ[k]], CAP - released - queue.length);
      for (let j = 0; j < n; j++) queue.push(instant && k < i ? -1 : now + (j / Math.max(1, n)) * 2.4 + 0.15);
    }
    reached = i;
    if (instant) { const keep = queue.filter((x) => x >= 0).slice(-3); const inst = queue.length - keep.length; for (let j = 0; j < inst; j++) { add(now, false); released++; } queue = keep; }
  }
  function update(t, active) {
    if (!reduced) {
      if (active === 'brief' && t > 0.4) sectionReached('brief', t, false);
      else if (SEQ.includes(active)) sectionReached(active, t, false);
      else if (['person', 'person2', 'final'].includes(active)) sectionReached('signals', t, true);
      while (queue.length && queue[0] <= t) { queue.shift(); add(t, true); released++; }
    }
    const goal = active === 'final' ? 1 : 0; tidy += (goal - tidy) * 0.06;
    for (let i = 0; i < F.length; i++) {
      const f = F[i]; let k = (t - f.t0) / 0.45;
      if (f.t0 < 0 || k > 2) k = 2;
      if (k < 1) { const u = Math.max(0, k); p.lerpVectors(f.from, f.land, u); p.y = f.from.y + (f.land.y - f.from.y) * u * u; e.set(f.pitch * 2 * (1 - u), f.yaw + (1 - u) * 0.8, f.roll * 2 * (1 - u)); }
      else { const u = smooth((k - 1) / 1); p.copy(f.land).addScaledVector(LEFT, -f.slide * u); p.y += Math.sin(Math.min(1, (k - 1) * 4) * Math.PI) * 0.005 * (1 - u); e.set(f.pitch * (1 - u) + f.rest[0] * u, f.yaw, f.roll * (1 - u) + f.rest[1] * u); }
      if (tidy > 0.002) { const st = stacks[i % 4], hh = Math.floor(i / 4); const tp = new THREE.Vector3(st.x, st.y + 0.0065 + hh * 0.0135, st.z); p.lerp(tp, tidy); e.set(e.x * (1 - tidy), e.y * (1 - tidy), e.z * (1 - tidy)); }
      q.setFromEuler(e); m.compose(p, q, one); mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    bands.visible = tidy > 0.9;
    if (bands.visible) stacks.forEach((st, i) => { const n = Math.ceil((F.length - i) / 4); const hgt = Math.max(0.02, n * 0.0135 + 0.004); m.compose(p.set(st.x, st.y + hgt / 2, st.z), q.identity(), new THREE.Vector3(1, hgt, 1)); bands.setMatrixAt(i, m); });
    bands.instanceMatrix.needsUpdate = true;
  }
  return { update, count: () => F.length };
}
