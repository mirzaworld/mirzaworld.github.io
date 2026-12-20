// A plain-paper fax on the credenza (film_script_v4 §4). He came from law, and law offices still keep a fax.
// Discrete Letter pages, one every 3.6 s, stack in a front tray that holds 12. From the 13th, each new page
// rides over the stack, leaves the lip and flutters to the floor along one of 16 trajectories computed once at
// load, then slides a little and settles. A fixed pool of 96 pages: the oldest floor page the lens cannot
// see is recycled; only if every floor page is in shot at the cap does the machine stop on MEMORY RX.
// Simulated content: documentation addresses only.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './kit.js';

const PW = 0.216, PL = 0.279;                          // Letter, metres
const FEED = 1.6, GAP = 2.0;                           // 3.6 s a page
const TRAY_CAP = 12, POOL = 96, FLOOR_CAP = POOL - TRAY_CAP - 1;
const MONO = '"IBM Plex Mono", Menlo, monospace';
const LINES = [
  ['ALERT ', 'ET SCAN nmap SYN sweep 198.51.100.23 -> 10.0.4.0/24'],
  ['DROP  ', 'ssh password auth refused x14 from 203.0.113.9'],
  ['TRIAGE', 'SMB admin share, workstation -> file server'],
  ['ALERT ', 'DNS query to newly seen domain update-check.example'],
  ['DROP  ', 'outbound tcp/4444 from 10.0.6.31'],
  ['PASS  ', 'ssh key auth 10.0.2.15'],
  ['REVIEW', 'privileged access recert, owners outstanding'],
  ['ALERT ', 'C2 beacon interval 60s jitter 10% -> 192.0.2.77'],
];

// Eight page bodies in one atlas (4 x 2). The header's minute and page number are drawn by the shader.
function pageAtlas(small) {
  const CW = small ? 256 : 512, CH = Math.round(CW * PL / PW), c = document.createElement('canvas');
  c.width = CW * 4; c.height = CH * 2; const g = c.getContext('2d'), r = seeded(1218);
  for (let k = 0; k < 8; k++) {
    const x0 = (k % 4) * CW, y0 = Math.floor(k / 4) * CH, s = CW / 216;   // px per mm
    g.save(); g.translate(x0, y0); g.scale(s, s);
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 216, 279);
    g.fillStyle = '#3a3a3a'; g.font = `500 3.2px ${MONO}`;
    // Header, minus the digits the shader writes: "DEC-18-2026 21:__   FROM: SOC FL22  CASE IR-2026-1218-01   P.___"
    g.fillText('DEC-18-2026 21:', 8, 8); g.fillText('FROM: SOC FL22  CASE IR-2026-1218-01', 52, 8); g.fillText('P.', 186, 8);
    g.fillRect(8, 10.5, 200, 0.25);
    g.font = `700 6px ${MONO}`; g.fillStyle = '#222'; g.fillText('ALERT DIGEST', 14, 30);
    g.font = `500 3.4px ${MONO}`; g.fillStyle = '#444'; g.fillText('SOC Floor 22  ·  Simulated  ·  documentation addresses only', 14, 38);
    g.fillRect(14, 42, 188, 0.4);
    g.font = `500 3.6px ${MONO}`;
    for (let i = 0; i < 18; i++) {
      const [tag, msg] = LINES[(i + k * 3) % LINES.length], sec = String((7 + i * 3 + k * 11) % 60).padStart(2, '0');
      g.fillStyle = tag.startsWith('ALERT') ? '#1a1a1a' : '#4a4a4a';
      g.fillText(`21:${47 + (i >> 3)}:${sec}  ${tag}  ${msg}`, 14, 52 + i * 9.4);   // from the alarm on
    }
    g.fillStyle = '#555'; g.font = `500 3.2px ${MONO}`; g.fillText('-- continued --', 90, 266);
    // Thermal and scanner artefacts: a faint vertical streak, dot dropout, a slight grey cast at one edge.
    g.fillStyle = 'rgba(0,0,0,.035)'; g.fillRect(60 + k * 17, 12, 0.6, 260);
    const grd = g.createLinearGradient(0, 0, 216, 0); grd.addColorStop(0, 'rgba(0,0,0,.05)'); grd.addColorStop(0.1, 'rgba(0,0,0,0)'); g.fillStyle = grd; g.fillRect(0, 0, 216, 279);
    g.restore();
    g.fillStyle = '#f2f0ea'; for (let i = 0; i < CW * CH * 0.002; i++) g.fillRect(x0 + r() * CW, y0 + r() * CH, 1, 1);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function digitAtlas() {
  const c = document.createElement('canvas'); c.width = 320; c.height = 48; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 48); g.fillStyle = '#000'; g.font = `500 40px ${MONO}`; g.textBaseline = 'middle'; g.textAlign = 'center';
  for (let d = 0; d < 10; d++) g.fillText(String(d), d * 32 + 16, 26);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 16 flutter paths: a damped falling-leaf model (glide oscillation, pitch/roll flutter, slow yaw), sampled at 60 Hz.
// Each is in a frame where +z leads away from the credenza and y is height above the floor, starting at the lip.
function bakePaths(r, y0) {
  const paths = [];
  for (let k = 0; k < 16; k++) {
    const T = 1.1 + r() * 0.5, f = 1.5 + r() * 0.5, amp = (18 + r() * 7) * Math.PI / 180, yawRate = (30 + r() * 90) * Math.PI / 180 * (r() < 0.5 ? -1 : 1);
    const drift = 0.2 + r() * 0.4, side = (r() - 0.5) * 0.3, ph = r() * Math.PI * 2, n = Math.ceil(T * 60);
    const a = new Float32Array((n + 1) * 6);
    for (let i = 0; i <= n; i++) {
      const u = i / n, tt = u * T;
      // Height: falls slowly at first (the page planes off the lip), then at a near-terminal rate.
      const y = y0 * (1 - (0.35 * u * u + 0.65 * u));
      const env = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.35);
      const sway = Math.sin(2 * Math.PI * f * tt + ph) * env;
      const z = drift * (1 - Math.pow(1 - u, 1.6)) + 0.04 * sway;
      const x = side * u + 0.05 * Math.cos(2 * Math.PI * f * tt + ph) * env;
      const pitch = (1 - u) * 0.6 * Math.exp(-tt * 4) + amp * sway;   // nose dips off the lip, then flutters
      const roll = amp * 0.8 * Math.cos(2 * Math.PI * f * tt + ph * 1.3) * env;
      a.set([x, y, z, pitch, roll, yawRate * tt], i * 6);
    }
    paths.push({ a, n, T });
  }
  return paths;
}

export function createFax(scene, { small, reduced, pos = [1.45, 0, -0.55], blocked = [] }) {
  const r = seeded(1218);
  const group = new THREE.Group(); group.position.set(...pos); scene.add(group);
  const TOPY = 0.72, D = 0.45, FRONTZ = D / 2;

  // ---------- Credenza and the machine (0.40 x 0.18 x 0.34) ----------
  const walnut = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.5 });
  const cred = mergeGeometries([
    new THREE.BoxGeometry(1.0, 0.035, D).translate(0, TOPY - 0.0175, 0),
    new THREE.BoxGeometry(0.98, 0.56, D - 0.03).translate(0, 0.37, -0.01),
    ...[-0.46, 0.46].map((x) => new THREE.BoxGeometry(0.04, 0.09, 0.04).translate(x, 0.045, 0.17)),
    ...[-0.46, 0.46].map((x) => new THREE.BoxGeometry(0.04, 0.09, 0.04).translate(x, 0.045, -0.17)),
  ]);
  const credM = new THREE.Mesh(cred, walnut); credM.castShadow = credM.receiveShadow = true; group.add(credM);
  const char = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.55 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x8d9096, roughness: 0.5 });
  const BZ = -0.08;                                      // machine centre z; its front face at BZ + 0.17
  const fx = new THREE.Group(); fx.position.set(-0.05, TOPY, BZ); group.add(fx);
  const body = mergeGeometries([
    new THREE.BoxGeometry(0.40, 0.11, 0.34).translate(0, 0.055, 0),                          // lower body
    new THREE.BoxGeometry(0.40, 0.05, 0.22).translate(0, 0.135, -0.06),                       // scanner deck
    new THREE.BoxGeometry(0.26, 0.012, 0.15).rotateX(-0.5).translate(0.03, 0.2, -0.13),       // paper input
    new THREE.BoxGeometry(0.075, 0.04, 0.24).translate(-0.16, 0.18, -0.02),                   // handset
  ]);
  const bodyM = new THREE.Mesh(body, char); bodyM.castShadow = bodyM.receiveShadow = true; fx.add(bodyM);
  // Control panel slope with keys and LCD, at the front of the scanner deck.
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.012, 0.09).rotateX(0.32), grey); panel.position.set(0, 0.125, 0.11); fx.add(panel);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.006, 0.011), new THREE.MeshStandardMaterial({ color: 0x45484d, roughness: 0.5 }), 12);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0, 0)), s1 = new THREE.Vector3(1, 1, 1);
  // Seated on the sloped panel: its top surface falls 0.31 m per m toward the front.
  const panelTop = (z) => 0.125 + 0.006 * Math.cos(0.32) - (z - 0.11) * Math.sin(0.32);
  for (let i = 0; i < 12; i++) { const z = 0.078 + Math.floor(i / 3) * 0.016; m4.compose(new THREE.Vector3(0.088 + (i % 3) * 0.02, panelTop(z) + 0.0025, z), q4, s1); keys.setMatrixAt(i, m4); }
  fx.add(keys);
  const cordPts = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * 28 * Math.PI; cordPts.push(new THREE.Vector3(-0.205 + Math.cos(a) * 0.006, 0.17 - u * 0.09 + Math.sin(a) * 0.006, -0.1 + u * 0.12)); }
  fx.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 240, 0.0018, 5), char));
  // A 2 x 16 character LCD, yellow-green backlight; a red MEMORY lamp beside it lights while pages wait in memory.
  const lcdC = document.createElement('canvas'); lcdC.width = 384; lcdC.height = 104; const lg = lcdC.getContext('2d');
  const lcdT = new THREE.CanvasTexture(lcdC); lcdT.colorSpace = THREE.SRGBColorSpace; lcdT.anisotropy = 8;
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.0325), new THREE.MeshBasicMaterial({ map: lcdT }));
  lcd.rotation.x = -Math.PI / 2 + 0.32; lcd.position.set(-0.035, 0.1345, 0.105); fx.add(lcd);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(0.128, 0.04), new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.4 })); bezel.rotation.copy(lcd.rotation); bezel.position.set(-0.035, 0.1343, 0.1048); fx.add(bezel);
  const ledM = new THREE.MeshBasicMaterial({ color: 0x062a12 });
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.0028, 10), ledM); led.rotation.x = -Math.PI / 2 + 0.32; led.position.set(0.045, 0.133, 0.12); fx.add(led);
  const memM = new THREE.MeshBasicMaterial({ color: 0x2a0806 });
  const mem = new THREE.Mesh(new THREE.CircleGeometry(0.002, 12), memM); mem.rotation.x = -Math.PI / 2 + 0.32; mem.position.set(0.045, 0.1345, 0.104); fx.add(mem);
  let lcdText = '';
  const setLcd = (a, b = '') => { const k = a + '|' + b; if (k === lcdText) return; lcdText = k; lg.fillStyle = '#a8c66c'; lg.fillRect(0, 0, 384, 104); lg.fillStyle = '#1e2a12'; lg.font = `600 34px ${MONO}`; lg.fillText(a, 14, 42); lg.fillText(b, 14, 88); lcdT.needsUpdate = true; };

  // Output slot under the panel, and a 0.22 m tray that extends 0.12 m at 10 degrees.
  const SLOPE = 10 * Math.PI / 180, SLOT = new THREE.Vector3(-0.05, TOPY + 0.07, BZ + 0.17);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.006, 0.004), new THREE.MeshBasicMaterial({ color: 0x050505 })); slot.position.set(SLOT.x, SLOT.y + 0.004, SLOT.z + 0.001); group.add(slot);
  const trayG = mergeGeometries([
    new THREE.BoxGeometry(0.22, 0.003, 0.12).translate(0, -0.0015, 0.06),
    new THREE.BoxGeometry(0.004, 0.012, 0.12).translate(-0.112, 0.004, 0.06),
    new THREE.BoxGeometry(0.004, 0.012, 0.12).translate(0.112, 0.004, 0.06),
    new THREE.BoxGeometry(0.22, 0.01, 0.003).translate(0, 0.004, 0.1185),
  ]);
  trayG.rotateX(SLOPE); trayG.translate(SLOT.x, SLOT.y - 0.012, SLOT.z);
  const tray = new THREE.Mesh(trayG, char); tray.castShadow = tray.receiveShadow = true; group.add(tray);
  const DIR = new THREE.Vector3(0, -Math.sin(SLOPE), Math.cos(SLOPE));                       // down the tray
  const TRAY0 = new THREE.Vector3(SLOT.x, SLOT.y - 0.012 + 0.0006, SLOT.z);                   // tray surface at the slot
  const LIP = TRAY0.clone().addScaledVector(DIR, 0.12);

  // ---------- Pages: one InstancedMesh, per-instance atlas cell, minute and page number ----------
  const pg = new THREE.PlaneGeometry(PW, PL, 1, 8); pg.rotateX(-Math.PI / 2);
  // A gentle curl along the length, as cut sheets come out warm.
  { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / (PL / 2); p.setY(i, 0.004 * z * z); } pg.computeVertexNormals(); }
  const aInfo = new Float32Array(POOL * 3);                   // cell, minute, page number
  pg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 3));
  const mat = new THREE.MeshStandardMaterial({ map: pageAtlas(small), roughness: 0.9, side: THREE.DoubleSide });
  const digits = digitAtlas();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDigits = { value: digits };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInfo; varying vec2 vPU; varying vec3 vInfo;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPU = uv; vInfo = aInfo;\n#ifdef USE_MAP\nvMapUv = uv * vec2(0.25, 0.5) + vec2(mod(aInfo.x, 4.0) * 0.25, aInfo.x < 3.5 ? 0.5 : 0.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDigits; varying vec2 vPU; varying vec3 vInfo;\nfloat dig(float v, float place){ return mod(floor(v / place + 0.001), 10.0); }')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        // Page millimetres: x across, y down from the top. Header baseline at 8 mm; a digit cell is ~1.93 mm.
        vec2 mm = vec2(vPU.x * 216.0, (1.0 - vPU.y) * 279.0);
        float cw = 1.93, top = 5.6, bot = 8.8;
        if (mm.y > top && mm.y < bot) {
          float x0 = -1.0, val = 0.0, place = 1.0;
          if (mm.x > 8.0 + 15.0 * cw && mm.x < 8.0 + 17.0 * cw) { x0 = 8.0 + 15.0 * cw; val = vInfo.y; place = 10.0; }
          else if (mm.x > 186.0 + 2.0 * cw && mm.x < 186.0 + 5.0 * cw) { x0 = 186.0 + 2.0 * cw; val = vInfo.z; place = 100.0; }
          if (x0 > 0.0) {
            float slotI = floor((mm.x - x0) / cw), d = dig(val, place / pow(10.0, slotI));
            vec2 du = vec2((d + fract((mm.x - x0) / cw)) / 10.0, 1.0 - (mm.y - top) / (bot - top));
            float ink = 1.0 - texture2D(uDigits, du).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23), ink * 0.9);
          }
        }
      }`);
  };
  const pages = new THREE.InstancedMesh(pg, mat, POOL); pages.castShadow = pages.receiveShadow = true; pages.frustumCulled = false;
  group.add(pages);

  const paths = bakePaths(r, LIP.y);
  // Landings stay on free floor: in front of the credenza and clear of blocked boxes [x0, z0, x1, z1] (credenza frame).

  // Page state. mode: 0 idle (hidden), 1 feeding, 2 tray, 3 falling, 4 sliding, 5 floor.
  const P = Array.from({ length: POOL }, () => ({ mode: 0, t: 0, n: 0, path: 0, yaw0: 0, pos: new THREE.Vector3(), yaw: 0, slide: new THREE.Vector3(), land: 0, h: 0, off: 0, rot: 0, dx: 0, dz: 0 }));
  let trayN = 0, printed = 0, clock = GAP * 0.5, cur = -1, stopped = false, landIdx = 0;
  const floorList = [];
  const minute = (n) => Math.min(59, 47 + Math.floor((n - 1) / 4));
  function setInfo(i, n) { aInfo[i * 3] = (n * 5) % 8; aInfo[i * 3 + 1] = minute(n); aInfo[i * 3 + 2] = n % 1000; pages.geometry.attributes.aInfo.needsUpdate = true; }
  const freeSlot = () => P.findIndex((p) => p.mode === 0);
  function startPage() {
    const i = freeSlot(); if (i < 0) return false;
    printed++; setInfo(i, printed);
    Object.assign(P[i], { mode: 1, t: 0, n: printed, off: (r() - 0.5) * 0.006, rot: (r() - 0.5) * 0.052 });
    cur = i; return true;
  }
  const stackH = () => trayN * 0.00025;
  function toTray(p) { p.mode = 2; p.h = stackH(); trayN++; }
  const gauss = () => { let u = 0; for (let k = 0; k < 4; k++) u += r(); return (u - 2) * 1.73; };
  function toFall(p) { p.mode = 3; p.t = 0; p.path = (r() * 16) | 0; p.yaw0 = (r() - 0.5) * 1.6; p.dx = gauss() * 0.18; p.dz = gauss() * 0.12; }
  function land(p) { p.mode = 4; p.t = 0; p.land = landIdx++; p.slide.set((r() - 0.5) * 0.06, 0, 0.02 + r() * 0.08); floorList.push(p); }
  function rebaseFloor() { floorList.forEach((p, k) => { p.land = k; }); landIdx = floorList.length; }

  // ---------- Pose writer ----------
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V3 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function pose(i) {
    const p = P[i];
    if (p.mode === 0) { pages.setMatrixAt(i, ZERO); return; }
    if (p.mode === 1 || p.mode === 2) {
      // Along the tray: s = how far the leading edge is out of the slot.
      const s = p.mode === 1 ? Math.min(1, p.t / FEED) * PL : PL;
      const over = trayN >= TRAY_CAP && p.mode === 1;
      const h = p.mode === 2 ? p.h : stackH() + 0.0004;
      V3.copy(TRAY0).addScaledVector(DIR, s - PL / 2); V3.y += h + 0.0006; V3.x += p.off;
      // Past the lip the page is unsupported: it droops a little more than the tray's tilt.
      E.set(SLOPE + (over ? Math.max(0, s - 0.12) * 0.6 : 0), p.rot, 0);
      Q.setFromEuler(E); M.compose(V3, Q, ONE); pages.setMatrixAt(i, M); return;
    }
    if (p.mode === 3) {
      const path = paths[p.path], f = Math.min(path.n, Math.floor((p.t / path.T) * path.n)), a = path.a, o = f * 6;
      const uu = f / path.n, sp = uu * uu * (3 - 2 * uu);
      V3.set(LIP.x + a[o] + p.off + p.dx * sp, a[o + 1] + 0.004, LIP.z + PL * 0.35 + a[o + 2] + p.dz * sp);
      E.set(SLOPE * (1 - f / path.n) + a[o + 3], p.yaw0 + a[o + 5], a[o + 4]); Q.setFromEuler(E);
      p.pos.copy(V3); p.yaw = p.yaw0 + a[o + 5];
      M.compose(V3, Q, ONE); pages.setMatrixAt(i, M); return;
    }
    // Sliding then resting: flat, 0.25 mm per landing index so pages never pass through each other.
    const u = p.mode === 4 ? Math.min(1, p.t / 0.35) : 1, ease = 1 - (1 - u) * (1 - u);
    V3.copy(p.pos).addScaledVector(p.slide, ease); V3.y = 0.0004 + p.land * 0.00025;
    E.set(0, p.yaw + p.slide.x * 2 * ease, 0); Q.setFromEuler(E); M.compose(V3, Q, ONE); pages.setMatrixAt(i, M);
  }

  // ---------- Step ----------
  const frustum = new THREE.Frustum(), PM = new THREE.Matrix4();
  const WP = new THREE.Vector3(), SPH = new THREE.Sphere(WP, 0.2);
  // A floor page may be recycled only when the lens cannot see it (the camera keeps it honest: nothing vanishes in shot).
  function recycleOne(camera) {
    if (camera) { PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PM); group.updateMatrixWorld(); }
    for (let k = 0; k < floorList.length; k++) {
      const p = floorList[k];
      if (camera) { WP.copy(p.pos); group.localToWorld(WP); if (frustum.intersectsSphere(SPH)) continue; }
      floorList.splice(k, 1); p.mode = 0; rebaseFloor(); return true;
    }
    return false;
  }
  let beeped = false, held = false;
  function step(dt, camera) {
    clock += dt;
    if (cur < 0 && clock >= GAP && !held) {
      // Need a slot: recycle the oldest floor page the lens cannot see; if every one is in shot, the fax goes to memory.
      if (freeSlot() < 0 || floorList.length >= FLOOR_CAP) {
        if (recycleOne(camera)) { stopped = false; beeped = false; }
        else { if (!stopped) beeped = false; stopped = true; }
      }
      if (!stopped && startPage()) clock = 0;
    }
    for (let i = 0; i < POOL; i++) {
      const p = P[i];
      if (p.mode === 1) {
        p.t += dt;
        if (trayN >= TRAY_CAP && p.t / FEED > 0.62) { toFall(p); cur = -1; }      // rides over the stack; centre past the lip
        else if (p.t >= FEED) { toTray(p); cur = -1; }
      } else if (p.mode === 3) {
        p.t += dt;
        if (p.t >= paths[p.path].T) {
          p.pos.z = Math.max(p.pos.z, FRONTZ + PL * 0.6);
          for (const b of blocked) if (p.pos.x > b[0] - 0.12 && p.pos.x < b[2] + 0.12 && p.pos.z > b[1] - 0.15 && p.pos.z < b[3] + 0.15) p.pos.x = b[2] + 0.13;
          land(p);
        }
      } else if (p.mode === 4) { p.t += dt; if (p.t > 0.35) { p.mode = 5; p.pos.add(p.slide); p.slide.set(0, 0, 0); } }
    }
  }
  function writeAll() { for (let i = 0; i < POOL; i++) pose(i); pages.instanceMatrix.needsUpdate = true; }
  function lcdUpdate(t) {
    const pg = `P.${String(Math.max(1, printed)).padStart(3, '0')}`;
    if (stopped || (held && cur < 0)) setLcd('MEMORY RX', `${pg}  TRAY FULL`);
    else setLcd(`RECEIVING  ${pg}`, trayN >= TRAY_CAP ? 'TRAY FULL' : '18 DEC  21:53');
  }

  // It has been printing for a while when we arrive: a full tray and a few pages on the floor.
  // Reduced motion: static, tray at 12, ten on the floor.
  { const pre = reduced ? TRAY_CAP + 10 : TRAY_CAP + 3, h = 1 / 60; let guard = 0;
    // Once the count is reached no new page starts (held), so the loop ends when the last one settles.
    while ((printed < pre || cur >= 0 || P.some((p) => p.mode === 3 || p.mode === 4)) && guard++ < 20000) { held = printed >= pre; step(h, null); }
    held = false; stopped = false; clock = GAP * 0.6; }
  writeAll(); lcdUpdate(0);
  let t = 0;
  return {
    group,
    get feeding() { return cur >= 0; },
    get stopped() { return stopped; },
    get needsBeep() { if (stopped && !beeped) { beeped = true; return true; } return false; },
    // hold: the closing shot. The page in the feed finishes, then the machine stands on MEMORY RX.
    update(dt, camera, hold) {
      if (reduced) return;
      held = !!hold;
      t += dt; step(Math.min(dt, 0.05), camera); writeAll(); lcdUpdate(t);
      const inMem = stopped || (held && cur < 0);
      ledM.color.setHex(cur >= 0 && Math.floor(t * 4) % 2 === 0 ? 0x30ff7a : 0x062a12);
      memM.color.setHex(inMem ? 0xff3b30 : 0x2a0806);
    },
  };
}
