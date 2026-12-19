// The fax replaces the ticker (film_script_v3 §D1). He came from law, and law offices still keep a fax.
// Its header stamps every page with a date, time, sender and page number: logs on paper, a counter that
// rises. The paper is a verlet chain (10 mm segments) with thermal-roll curl, falling over the credenza's
// rounded edge into loose folds on the floor. Simulated content: documentation addresses only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, canvasTex } from './kit.js';

const SEG = 0.01, MAXLEN = 2.4, PAGE = 0.28, FEED = 0.018, PAUSE = 3, WIDTH = 0.216;
const MONO = '"IBM Plex Mono", Menlo, monospace';
const LINES = [
  ['ALERT ', 'ET SCAN nmap SYN sweep 198.51.100.23 -> 10.0.4.0/24'],
  ['DROP  ', 'ssh password auth refused x14 from 203.0.113.9'],
  ['TRIAGE', 'SMB admin share, workstation -> file server'],
  ['ALERT ', 'DNS query to newly seen domain update-check.example'],
  ['DROP  ', 'outbound tcp/4444 from 10.0.6.31'],
  ['PASS  ', 'ssh key auth 10.0.2.15'],
  ['REVIEW', 'privileged access recert, owners outstanding'],
];

export function createFax(scene, { small, reduced, pos = [1.45, 0, -0.55] }) {
  const r = seeded(1218);
  const MAX = small ? 160 : Math.round(MAXLEN / SEG);
  const group = new THREE.Group(); group.position.set(...pos); scene.add(group);
  const TOPY = 0.72, D = 0.45, FRONTZ = D / 2;

  // ---------- Credenza and the machine ----------
  const walnut = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.5 });
  const cred = mergeGeometries([
    new THREE.BoxGeometry(1.0, 0.035, D).translate(0, TOPY - 0.0175, 0),
    new THREE.BoxGeometry(0.98, 0.56, D - 0.03).translate(0, 0.37, -0.01),
    ...[-0.46, 0.46].map((x) => new THREE.BoxGeometry(0.04, 0.09, 0.04).translate(x, 0.045, 0.17)),
    ...[-0.46, 0.46].map((x) => new THREE.BoxGeometry(0.04, 0.09, 0.04).translate(x, 0.045, -0.17)),
  ]);
  const credM = new THREE.Mesh(cred, walnut); credM.castShadow = credM.receiveShadow = true; group.add(credM);
  const char = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 });
  const fx = new THREE.Group(); fx.position.set(-0.05, TOPY, 0.0); group.add(fx);
  const body = mergeGeometries([
    new THREE.BoxGeometry(0.36, 0.09, 0.30).translate(0, 0.045, 0),
    new THREE.BoxGeometry(0.30, 0.03, 0.16).rotateX(-0.25).translate(0.02, 0.1, -0.06),      // paper bay
    new THREE.BoxGeometry(0.07, 0.035, 0.22).translate(-0.15, 0.105, 0),                      // handset
  ]);
  const bodyM = new THREE.Mesh(body, char); bodyM.castShadow = bodyM.receiveShadow = true; fx.add(bodyM);
  const cordPts = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * 28 * Math.PI; cordPts.push(new THREE.Vector3(-0.19 + Math.cos(a) * 0.006, 0.07 - u * 0.04 + Math.sin(a) * 0.006, -0.08 + u * 0.12)); }
  fx.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 240, 0.0018, 5), char));
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.006, 0.011), new THREE.MeshStandardMaterial({ color: 0x5a5d62, roughness: 0.5 }), 12);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 12; i++) { m4.makeTranslation(0.07 + (i % 3) * 0.02, 0.093, 0.04 + Math.floor(i / 3) * 0.017); keys.setMatrixAt(i, m4); }
  fx.add(keys);
  const lcdC = document.createElement('canvas'); lcdC.width = 256; lcdC.height = 64; const lg = lcdC.getContext('2d');
  const lcdT = new THREE.CanvasTexture(lcdC); lcdT.colorSpace = THREE.SRGBColorSpace;
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.024), new THREE.MeshBasicMaterial({ map: lcdT, color: new THREE.Color(0.9, 0.9, 0.9) }));
  lcd.rotation.x = -Math.PI / 2 + 0.3; lcd.position.set(-0.03, 0.094, 0.07); fx.add(lcd);
  const ledM = new THREE.MeshBasicMaterial({ color: 0x062a12 });
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.0025, 10), ledM); led.rotation.x = -Math.PI / 2; led.position.set(0.035, 0.0905, 0.12); fx.add(led);
  let lcdText = '';
  const setLcd = (s) => { if (s === lcdText) return; lcdText = s; lg.fillStyle = '#8f9a7c'; lg.fillRect(0, 0, 256, 64); lg.fillStyle = '#1f2418'; lg.font = `500 26px ${MONO}`; lg.fillText(s, 12, 42); lcdT.needsUpdate = true; };

  // ---------- The printed roll: one tall canvas, pages laid out along the length ----------
  const TW = small ? 256 : 512, TH = small ? 4096 : 8192;
  const pc = document.createElement('canvas'); pc.width = TW; pc.height = TH; const pg = pc.getContext('2d');
  pg.fillStyle = '#f3f1ea'; pg.fillRect(0, 0, TW, TH);
  const pxU = TW / (WIDTH * 1000), pxV = TH / (MAXLEN * 1000);   // px per mm across and along
  for (let p = 0; p < Math.ceil(MAXLEN / PAGE); p++) {
    const n = p + 1, minute = 44 + p, y0 = p * PAGE * 1000;
    pg.save(); pg.scale(pxU, pxV); pg.fillStyle = '#3b3b3b'; pg.font = `500 3.1px ${MONO}`;
    const L = (s, row) => pg.fillText(s, 7, y0 + 12 + row * 5.2);
    L(`DEC-18-2026 21:${minute}   FROM: SOC FL22   TO: CYBER RISK   P.${String(n).padStart(3, '0')}`, 0);
    L('-----------------------------------------------------------', 1);
    L('ALERT DIGEST · SIMULATED · DOCUMENTATION ADDRESSES ONLY', 2);
    for (let k = 0; k < 7; k++) { const [tag, msg] = LINES[(k + p) % 7]; L(`21:${minute}:${String((2 + k * 4 + p * 3) % 60).padStart(2, '0')} ${tag} ${msg}`, 4 + k); }
    pg.fillRect(5, y0 + PAGE * 1000 - 2, WIDTH * 1000 - 10, 0.15);
    pg.restore();
  }
  // 6% dot dropout, as thermal heads do.
  pg.fillStyle = '#f3f1ea'; for (let i = 0; i < TW * TH * 0.004; i++) pg.fillRect(r() * TW, r() * TH, 1, 1);
  const paperT = new THREE.CanvasTexture(pc); paperT.colorSpace = THREE.SRGBColorSpace; paperT.anisotropy = 8;

  // ---------- Verlet chain in the credenza's (z, y) plane; index 0 is the leading edge ----------
  const pz = new Float32Array(MAX + 2), py = new Float32Array(MAX + 2), qz = new Float32Array(MAX + 2), qy = new Float32Array(MAX + 2), age = new Float32Array(MAX + 2);
  const sleep = new Uint8Array(MAX + 2), still = new Float32Array(MAX + 2);
  const BIN = 0.005, bins = new Float32Array(Math.ceil(3 / BIN));
  const SLOT = { z: fx.position.z + 0.15, y: TOPY + 0.055 };
  let n = 2, accum = 0, fed = 0, pause = 0, feeding = true;
  pz[0] = SLOT.z + SEG; py[0] = SLOT.y; pz[1] = SLOT.z; py[1] = SLOT.y;
  qz.set(pz); qy.set(py);
  const floorH = (z) => { const b = Math.floor((z + 1) / BIN); return b >= 0 && b < bins.length ? bins[b] : 0; };
  function step(h) {
    // Feed: the root moves out of the slot; every 10 mm a new point is born inside the machine.
    if (feeding) {
      if (pause > 0) pause -= h;
      else {
        accum += FEED * h; fed += FEED * h;
        if (Math.floor(fed / PAGE) > Math.floor((fed - FEED * h) / PAGE)) pause = PAUSE;
        if (accum >= SEG) {
          accum -= SEG;
          if (n < MAX) { pz[n] = SLOT.z - SEG + accum; py[n] = SLOT.y; qz[n] = pz[n]; qy[n] = py[n]; age[n] = 0; n++; }
          if (n >= MAX) feeding = false;
        }
      }
    }
    const root = n - 1;
    pz[root] = SLOT.z - SEG + accum; py[root] = SLOT.y; qz[root] = pz[root]; qy[root] = py[root];
    for (let i = 0; i < root; i++) {
      if (sleep[i]) continue;
      age[i] += h;
      const vz = (pz[i] - qz[i]) * 0.995, vy = (py[i] - qy[i]) * 0.995;
      qz[i] = pz[i]; qy[i] = py[i];
      pz[i] += vz; py[i] += vy - 9.81 * h * h;
    }
    for (let it = 0; it < 8; it++) {
      for (let i = root; i > 0; i--) {
        const j = i - 1, dz = pz[j] - pz[i], dy = py[j] - py[i], d = Math.hypot(dz, dy) || 1e-6, k = (d - SEG) / d;
        const wi = i === root || sleep[i] ? 0 : 0.5, wj = sleep[j] ? 0 : (wi === 0 ? 1 : 0.5);
        pz[i] += dz * k * wi; py[i] += dy * k * wi; pz[j] -= dz * k * wj; py[j] -= dy * k * wj;
      }
      // Roll memory: each joint prefers a gentle curl that relaxes with age.
      for (let i = root - 1; i > 0; i--) {
        const j = i - 1; if (sleep[j]) continue;
        const az = pz[i] - pz[i + 1], ay = py[i] - py[i + 1], len = Math.hypot(az, ay) || 1e-6;
        const curv = 1 / (0.09 + Math.min(1, age[i] / 20) * 0.31), a = curv * SEG;
        const c = Math.cos(a), s = Math.sin(a), tz = (az * c - ay * s) / len, ty = (az * s + ay * c) / len;
        const kz = pz[i] + tz * SEG, ky = py[i] + ty * SEG;
        pz[j] += (kz - pz[j]) * 0.04; py[j] += (ky - py[j]) * 0.04;
      }
      // Credenza top and its rounded front edge; the floor with the folds already lying there.
      for (let i = 0; i < root; i++) {
        if (sleep[i]) continue;
        if (py[i] < TOPY && py[i] > 0 && pz[i] < FRONTZ && pz[i] > -FRONTZ) {
          const dTop = TOPY - py[i], dFront = FRONTZ - pz[i];
          if (dTop < dFront) py[i] = TOPY + 0.0004; else pz[i] = FRONTZ + 0.0004;
        }
        const ex = pz[i] - (FRONTZ - 0.003), ey = py[i] - (TOPY - 0.003);
        if (ex > 0 && ey > 0) { const d = Math.hypot(ex, ey); if (d < 0.0034) { pz[i] = FRONTZ - 0.003 + (ex / d) * 0.0034; py[i] = TOPY - 0.003 + (ey / d) * 0.0034; } }
        const fh = floorH(pz[i]) + 0.0004;
        if (py[i] < fh) { py[i] = fh; qz[i] += (pz[i] - qz[i]) * 0.6; }
      }
    }
    // Points resting on the floor go to sleep and raise the heightfield, so later folds lie on top.
    for (let i = 0; i < root - 2; i++) {
      if (sleep[i]) continue;
      const v = Math.hypot(pz[i] - qz[i], py[i] - qy[i]) / h;
      if (py[i] < floorH(pz[i]) + 0.002 && v < 0.01) { still[i] += h; if (still[i] > 0.4 && (i === 0 || sleep[i - 1])) { sleep[i] = 1; const b = Math.floor((pz[i] + 1) / BIN); for (let k = -1; k <= 1; k++) if (bins[b + k] !== undefined) bins[b + k] += 0.0005; } }
      else still[i] = 0;
    }
  }

  // ---------- Strip mesh, one draw call ----------
  const geo = new THREE.BufferGeometry();
  const posA = new Float32Array((MAX + 2) * 2 * 3), nrmA = new Float32Array((MAX + 2) * 2 * 3), uvA = new Float32Array((MAX + 2) * 2 * 2), idx = [];
  for (let i = 0; i < MAX + 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(posA, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrmA, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
  geo.setIndex(idx);
  const paper = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: paperT, roughness: 0.9, side: THREE.DoubleSide }));
  paper.castShadow = true; paper.receiveShadow = true; paper.frustumCulled = false; group.add(paper);
  const cx = fx.position.x;
  function writeMesh() {
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), tz = pz[b] - pz[a], ty = py[b] - py[a], l = Math.hypot(tz, ty) || 1;
      for (let s = 0; s < 2; s++) {
        const o = (i * 2 + s) * 3;
        posA[o] = cx + (s ? WIDTH / 2 : -WIDTH / 2); posA[o + 1] = py[i]; posA[o + 2] = pz[i];
        nrmA[o] = 0; nrmA[o + 1] = tz / l; nrmA[o + 2] = -ty / l;
        uvA[(i * 2 + s) * 2] = s; uvA[(i * 2 + s) * 2 + 1] = 1 - (i * SEG) / MAXLEN;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
    geo.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }
  const page = () => Math.min(9, Math.floor(fed / PAGE) + 1);
  // Two pages have already come through when we arrive; reduced motion gets five, at rest.
  const pre = reduced ? 5 : 2;
  { const h = 1 / 60; let guard = 0; while (fed < pre * PAGE + 0.02 && guard++ < 40000) step(h); for (let k = 0; k < (reduced ? 600 : 120); k++) step(h); }
  writeMesh();
  setLcd(`RECEIVING  P.${String(page()).padStart(3, '0')}`);
  let acc = 0, t = 0;
  return {
    group,
    get feeding() { return feeding && pause <= 0; },
    update(dt) {
      if (reduced) return;
      t += dt; acc += Math.min(dt, 0.05);
      const h = small ? 1 / 60 : 1 / 120;
      while (acc >= h) { step(h); acc -= h; }
      writeMesh();
      setLcd(feeding ? `RECEIVING  P.${String(page()).padStart(3, '0')}` : 'MEMORY RX  P.009');
      ledM.color.setHex(feeding && Math.floor(t * 4) % 2 === 0 ? 0x30ff7a : 0x062a12);
    },
  };
}
