// The opening (film_script_v2 §1.3), 0 to 7.5 s, before the office.
// EXT-1  0.0-2.5  the street: a 40-floor glass tower in rain; floor 22's screens turn red bay by bay.
// EXT-2  2.5-5.5  from the opposite tower, through its wet window: floor 22 stands up and converges on the wall.
// INT-1  5.5-7.5  handheld behind a colleague carrying folders to the corner office; the frosted band wipes.
// Everything is procedural apart from one CC0 street lamp. Figures on screens are simulated.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, seeded, canvasTex, speckle, place, skyline, rain, rig, smooth, clamp01, lerp } from './kit.js';

const FLOOR = 4, LEVEL = 22, Y22 = LEVEL * FLOOR, FRONT = 10, LEFT = -15;
const RED = new THREE.Color(0xff4438), K4000 = new THREE.Color(0xffd9b0), K3000 = new THREE.Color(0xffb46b);
const SANS = '"IBM Plex Sans", -apple-system, sans-serif', MONO = '"IBM Plex Mono", Menlo, monospace';

// Atlas material: each instance picks one cell of a 2x2 texture.
function atlasMat(map, extra = {}) {
  const m = new THREE.MeshBasicMaterial({ map, ...extra });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vMapUv * 0.5 + aCell;');
  };
  return m;
}

export function createOpening({ env, small }) {
  const r = seeded(2218);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141922);
  scene.fog = new THREE.FogExp2(0x141922, 0.006);
  scene.environment = env; scene.environmentIntensity = 0.12;
  scene.add(new THREE.HemisphereLight(0x5a6478, 0x0a0a0c, 0.5));
  const ext = new THREE.Group(), tower = new THREE.Group(), int = new THREE.Group();
  scene.add(ext, tower, int);

  // ---------- The tower ----------
  // The shell has a gap at floor 22 so the real floor shows through its glass.
  const shellM = new THREE.MeshStandardMaterial({ color: 0x0c1016, metalness: 0.85, roughness: 0.22 });
  const lowH = Y22 + 0.6, highB = Y22 + 3.4, highH = 41 * FLOOR - highB;
  const shell = new THREE.Group(); tower.add(shell);
  const sLow = new THREE.Mesh(new THREE.BoxGeometry(30, lowH, 20), shellM); sLow.position.y = lowH / 2; shell.add(sLow);
  const sHigh = new THREE.Mesh(new THREE.BoxGeometry(30, highH, 20), shellM); sHigh.position.y = highB + highH / 2; shell.add(sHigh);
  // Window interiors seen from outside: troffer band, desks, blinds; 4 variants.
  const winTex = canvasTex(512, 1024, (g) => {
    for (let c = 0; c < 4; c++) {
      const ox = (c % 2) * 256, oy = (c >> 1) * 512;
      const gr = g.createLinearGradient(0, oy, 0, oy + 512); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#d8d8d8'); gr.addColorStop(1, '#6a6a6a');
      g.fillStyle = gr; g.fillRect(ox, oy, 256, 512);
      g.fillStyle = '#fff'; for (let x = 10; x < 250; x += 64) g.fillRect(ox + x, oy + 18, 40, 10);
      g.fillStyle = 'rgba(20,20,24,.55)'; for (let x = 0; x < 256; x += 52 + c * 6) g.fillRect(ox + x, oy + 330, 40, 26);
      g.fillStyle = 'rgba(20,20,24,.35)'; g.fillRect(ox, oy + 356, 256, 156);
      if (c === 3) { g.fillStyle = 'rgba(40,40,44,.8)'; for (let y = 0; y < 220; y += 10) g.fillRect(ox, oy + y, 256, 6); }
      g.fillStyle = '#05070a'; g.fillRect(ox, oy, 6, 512); g.fillRect(ox + 250, oy, 6, 512);
    }
  });
  const bays = [];
  for (let f = 1; f <= 40; f++) {
    const roll = r(), state = f === 40 ? 'warm' : f === LEVEL ? 'lit' : roll < 0.45 ? 'lit' : roll < 0.55 ? 'warm' : 'dark';
    for (let k = 0; k < 20; k++) bays.push({ f, x: -14.25 + k * 1.5, z: FRONT + 0.02, ry: 0, state, k });
    for (let k = 0; k < 13; k++) bays.push({ f, x: LEFT - 0.02, z: 9 - k * 1.5, ry: -Math.PI / 2, state, k: -1 });
  }
  const winGeo = new THREE.PlaneGeometry(1.4, 2.7);
  const cells = new Float32Array(bays.length * 2);
  const wins = new THREE.InstancedMesh(winGeo, atlasMat(winTex, { fog: true }), bays.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), C = new THREE.Color();
  const base = [];
  bays.forEach((b, i) => {
    P.set(b.x, b.f * FLOOR + 1.95, b.z); Q.setFromAxisAngle(V(0, 1, 0), b.ry); M.compose(P, Q, S); wins.setMatrixAt(i, M);
    const cell = (r() * 4) | 0; cells[i * 2] = (cell % 2) * 0.5; cells[i * 2 + 1] = (cell >> 1) * 0.5;
    const off = r() < 0.12;
    if (b.state === 'lit' && !off) C.copy(K4000).multiplyScalar(0.75 + r() * 0.25);
    else if (b.state === 'warm' && !off) C.copy(K3000).multiplyScalar(0.6 + r() * 0.3);
    else C.setRGB(0.035, 0.045, 0.06);
    if (b.f === LEVEL && b.k === 19) C.copy(K3000); // his desk lamp, the corner bay
    base.push(C.clone()); wins.setColorAt(i, C);
  });
  winGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  wins.frustumCulled = false; tower.add(wins);
  const f22 = bays.map((b, i) => (b.f === LEVEL && b.k >= 0 && b.k !== 19 ? i : -1)).filter((i) => i >= 0);
  // Spandrel lines between floors.
  const band = new THREE.InstancedMesh(new THREE.BoxGeometry(30.2, 0.5, 20.2), new THREE.MeshStandardMaterial({ color: 0x1a1e25, metalness: 0.6, roughness: 0.4 }), 41);
  for (let f = 0; f < 41; f++) { M.makeTranslation(0, f * FLOOR + 0.3, 0); band.setMatrixAt(f, M); }
  tower.add(band);

  // Silhouettes against lit windows: torso and head, 4 poses.
  const poseTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#000';
    const fig = (ox, oy, lean, arm) => {
      g.beginPath(); g.arc(ox + 64 + lean, oy + 24, 15, 0, 7); g.fill();
      g.beginPath(); g.moveTo(ox + 36, oy + 128); g.quadraticCurveTo(ox + 34 + lean, oy + 46, ox + 64 + lean, oy + 44); g.quadraticCurveTo(ox + 94 + lean, oy + 46, ox + 92, oy + 128); g.fill();
      if (arm === 'phone') g.fillRect(ox + 74 + lean, oy + 18, 10, 30);
      if (arm === 'box') g.fillRect(ox + 34, oy + 66, 62, 30);
      if (arm === 'point') { g.save(); g.translate(ox + 88, oy + 58); g.rotate(-0.5); g.fillRect(0, 0, 44, 9); g.restore(); }
    };
    fig(0, 0, 0, ''); fig(128, 0, 4, 'phone'); fig(0, 128, -6, 'box'); fig(128, 128, 2, 'point');
  });
  const people = [];
  const nSil = small ? 60 : 120;
  const silGeo = new THREE.PlaneGeometry(0.75, 0.75), silCells = new Float32Array(nSil * 2);
  const sil = new THREE.InstancedMesh(silGeo, atlasMat(poseTex, { color: 0x0a0c10, alphaTest: 0.5, fog: true }), nSil);
  const litFloors = [...new Set(bays.filter((b) => b.state !== 'dark' && b.ry === 0).map((b) => b.f))];
  for (let i = 0; i < nSil; i++) {
    const f = i < 10 ? LEVEL : litFloors[(r() * litFloors.length) | 0], c = (r() * 4) | 0;
    silCells[i * 2] = (c % 2) * 0.5; silCells[i * 2 + 1] = (c >> 1) * 0.5;
    people.push({ f, x: -13 + r() * 26, v: (r() < 0.5 ? -1 : 1) * (r() < 0.3 ? 0 : 0.6 + r() * 1.3), s: 0.85 + r() * 0.2 });
  }
  silGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(silCells, 2));
  sil.frustumCulled = false; tower.add(sil);

  // ---------- The street (EXT-1) ----------
  const asphaltTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#16171a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 30000, ['#0f1012', '#1d1e22', '#26272b'], 2, r); }, { repeat: [40, 12] });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0x9aa0aa, roughness: 0.12, metalness: 0.55 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 60); ground.receiveShadow = !small; ext.add(ground);
  const curb = new THREE.MeshStandardMaterial({ color: 0x3a3b3e, roughness: 0.8 });
  for (const z of [26, 50]) { const c = new THREE.Mesh(new THREE.BoxGeometry(400, 0.15, 0.3), curb); c.position.set(0, 0.075, z); ext.add(c); }
  // Lane markings and light streaks on the wet road.
  const lanes = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 0.15), new THREE.MeshBasicMaterial({ color: 0x8a8a80, fog: true }), 30);
  for (let i = 0; i < 30; i++) { M.makeRotationX(-Math.PI / 2).setPosition(-150 + i * 10, 0.01, 38); lanes.setMatrixAt(i, M); }
  ext.add(lanes);
  const streakMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  const lamps = [-40, -10, 20, 50];
  for (const x of lamps) {
    place(ext, 'street_lamp_01', [x, 0, 27], 0, 2);
    const pl = new THREE.PointLight(0xffa040, small ? 25 : 40, 22, 1.6); pl.position.set(x, 7.4, 27); ext.add(pl);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 18), streakMat); st.rotation.x = -Math.PI / 2; st.position.set(x, 0.02, 36); ext.add(st);
  }
  // Cars: body, cabin, head and tail lights, a reflected streak under each.
  const carBody = new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.7, roughness: 0.3 });
  const head = new THREE.MeshBasicMaterial({ color: 0xfff2dc, toneMapped: false }), tail = new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false });
  const cars = [[-60, 36.5, 11], [20, 40, -9], [-110, 36.5, 13]].map(([x, z, v]) => {
    const g = new THREE.Group(); const d = Math.sign(v);
    const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.8, 1.8), carBody); b.position.y = 0.6; g.add(b);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.6, 1.6), carBody); cab.position.set(-0.2 * d, 1.25, 0); g.add(cab);
    for (const s of [-0.65, 0.65]) {
      const h = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), head); h.position.set(2.21 * d, 0.65, s); h.rotation.y = d * Math.PI / 2; g.add(h);
      const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), tail); tl.position.set(-2.21 * d, 0.75, s); tl.rotation.y = -d * Math.PI / 2; g.add(tl);
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshBasicMaterial({ color: 0xfff2dc, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })); sh.rotation.x = -Math.PI / 2; sh.position.set(6 * d, 0.02, 0); g.add(sh);
    g.position.set(x, 0, z); ext.add(g); return { g, v };
  });
  const drops = rain(scene, { count: small ? 600 : 1500, box: [70, 45, 50], center: V(-12, 0, 70), speed: 16, opacity: 0.3 });
  skyline(scene, { center: V(0, 0, 0), radius: [70, 260], count: small ? 40 : 70, baseY: 0, small, arc: [Math.PI * 1.05, Math.PI * 1.95] });
  // A flanking block on each side of the street, so the tower stands in a city, not a field.
  const side = new THREE.MeshStandardMaterial({ color: 0x0d1015, metalness: 0.5, roughness: 0.5 });
  for (const [x, h] of [[-48, 70], [44, 95], [80, 60]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(26, h, 22), side); b.position.set(x, h / 2, -2); scene.add(b); }

  // ---------- Floor 22, the security floor (EXT-2 and INT-1) ----------
  int.position.y = Y22;
  const carpet = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#2b2d31'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, ['#26282c', '#313338', '#2e3034'], 2, r); g.strokeStyle = 'rgba(0,0,0,.25)'; g.strokeRect(0, 0, w, h); }, { repeat: [29, 19] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 19.6), new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.6; floor.receiveShadow = !small; int.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 19.6), new THREE.MeshBasicMaterial({ color: 0x2a2b2e }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.4; int.add(ceil);
  const wallM = new THREE.MeshStandardMaterial({ color: 0x4a4b4f, roughness: 0.85 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 2.8), wallM); back.position.set(0, 2, -9.6); int.add(back);
  for (const x of [-14.8, 14.8]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 2.8), wallM); sw.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; sw.position.set(x, 2, 0); int.add(sw); }
  const troff = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.6, 1.2), new THREE.MeshBasicMaterial({ color: 0x8c8478 }), 40);
  for (let i = 0; i < 40; i++) { M.makeRotationX(Math.PI / 2).setPosition(-12 + (i % 8) * 3.4, 3.39, -7.5 + Math.floor(i / 8) * 3.6); troff.setMatrixAt(i, M); }
  int.add(troff);
  // Room lights: off for the outside shot (they bloom through the glass), on for the walk.
  const roomLights = (small ? [[-4, 0], [5, -2.5]] : [[-7, 1], [4, 1], [-2, -2.5], [6, -2.5]]).map(([x, z]) => { const l = new THREE.PointLight(0xffd9b0, 0, 14, 1.6); l.position.set(x, 2.7, z); int.add(l); return l; });
  // Desks: 4 rows of 6, monitors 3 per desk; rows alternate the way they face.
  const deskM = new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.6 });
  const rows = [5, 2, -1, -4], cols = [-11, -7.4, -3.8, -0.2, 3.4, 7];
  const nDesk = rows.length * cols.length;
  const desks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.04, 0.8), deskM, nDesk);
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.7, 0.04), new THREE.MeshStandardMaterial({ color: 0x555a60, roughness: 0.8 }), nDesk);
  const dash = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#e8edf2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9d2dc'; g.fillRect(0, 0, w, 18);
    g.strokeStyle = '#7a8796'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += 8) g.lineTo(x, 70 - Math.sin(x * 0.07) * 18 - r() * 14); g.stroke();
    g.fillStyle = '#9aa6b4'; for (let y = 96; y < 146; y += 10) g.fillRect(10, y, 150 + r() * 80, 5);
    g.fillStyle = '#3a4250'; g.font = `700 11px ${MONO}`; g.fillText('SIMULATED', w - 78, h - 6);
  });
  const nMon = nDesk * 3;
  const mons = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.56, 0.33), new THREE.MeshBasicMaterial({ map: dash, toneMapped: false }), nMon);
  const monBacks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.58, 0.35, 0.03), new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.5 }), nMon);
  const chairs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.7 }), nDesk);
  const monInfo = [];
  let di = 0, mi = 0;
  for (const [ri, z] of rows.entries()) for (const x of cols) {
    const face = ri % 2 === 0 ? -1 : 1;
    M.makeTranslation(x, 1.34, z); desks.setMatrixAt(di, M);
    M.makeTranslation(x, 0.99, z - 0.38 * face); panels.setMatrixAt(di, M);
    M.makeTranslation(x + (r() - 0.5) * 0.3, 0.9, z + 0.75 * face); chairs.setMatrixAt(di, M);
    for (let k = -1; k <= 1; k++) {
      Q.setFromAxisAngle(V(0, 1, 0), (face === 1 ? 0 : Math.PI) - k * 0.25 * face);
      P.set(x + k * 0.55, 1.62, z - 0.25 * face); M.compose(P, Q, S); mons.setMatrixAt(mi, M);
      P.z -= 0.02 * face; M.compose(P, Q, S); monBacks.setMatrixAt(mi, M);
      monInfo.push({ x: x + k * 0.55, z, t: 2.4 + Math.hypot(x - 4, z + 9) * 0.12 + r() * 0.5 }); mi++;
    }
    di++;
  }
  for (let i = 0; i < nMon; i++) mons.setColorAt(i, C.setRGB(0.75, 0.82, 0.95));
  int.add(desks, panels, mons, monBacks, chairs);
  // The video wall, 3 x 4 panels of 55 in, on the back wall.
  const wallTex = canvasTex(256, 144, (g, w, h) => {
    g.fillStyle = '#d9dfe6'; g.fillRect(0, 0, w, h); g.fillStyle = '#9aa6b4';
    for (let i = 0; i < 40; i++) g.fillRect(r() * w, 20 + r() * (h - 30), 4 + r() * 20, 3);
    g.fillStyle = '#4a5260'; g.font = `600 10px ${SANS}`; g.fillText('SOC · SIMULATED', 8, 13);
  });
  const vw = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 0.68), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }), 12);
  const vwT = [];
  for (let i = 0; i < 12; i++) { const c = i % 4, rr = Math.floor(i / 4); M.makeTranslation(2.15 + c * 1.24, 2.65 - rr * 0.72, -9.55); vw.setMatrixAt(i, M); vw.setColorAt(i, C.setRGB(0.8, 0.85, 0.95)); vwT.push(2.6 + [5, 1, 9, 3, 7, 0, 11, 4, 2, 10, 6, 8][i] * 0.11); }
  int.add(vw);
  const wallRed = new THREE.PointLight(0xff2a1f, 0, 11, 1.5); wallRed.position.set(4, 2.2, -8.6); int.add(wallRed);
  let redSpot = null;
  if (!small) {
    redSpot = new THREE.SpotLight(0xff2a1f, 0, 26, 0.7, 0.6, 1.2); redSpot.position.set(4, 2.6, -9); redSpot.target.position.set(-4, 0.6, -2.5);
    redSpot.castShadow = true; redSpot.shadow.mapSize.set(512, 512); int.add(redSpot, redSpot.target);
  }
  // Front glass, mullions, and the corner office with its frosted band and a warm lamp.
  const glass = new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: true, opacity: 0.06, depthWrite: false });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 2.8), glass); front.position.set(0, 2, FRONT - 0.1); int.add(front);
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 2.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x0c0d10, metalness: 0.6, roughness: 0.4 }), 21);
  for (let i = 0; i < 21; i++) { M.makeTranslation(-15 + i * 1.5, 2, FRONT - 0.08); mull.setMatrixAt(i, M); }
  int.add(mull);
  const officeGlass = new THREE.MeshBasicMaterial({ color: 0x9aa8b4, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const frost = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.9, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const gw1 = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.8), officeGlass); gw1.rotation.y = Math.PI / 2; gw1.position.set(9.4, 2, -5.3); int.add(gw1);
  const gw2 = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.8), officeGlass); gw2.position.set(12.1, 2, -1); int.add(gw2);
  const fb1 = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.5), frost); fb1.rotation.y = Math.PI / 2; fb1.position.set(9.41, 1.85, -5.3); int.add(fb1);
  const fb2 = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 0.5), frost); fb2.position.set(12.1, 1.85, -0.99); int.add(fb2);
  const lampG = new THREE.PointLight(0xffb46b, 5, 6, 1.6); lampG.position.set(13, 1.6, -7); int.add(lampG);
  const oDesk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.8), new THREE.MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.6 })); oDesk.position.set(12.5, 1.34, -7.4); int.add(oDesk);

  // People: capsule body and head, dark clothes. They stand up together and converge on the wall.
  const nP = small ? 9 : 16;
  // A figure: torso, two legs, two arms (one merged geometry), plus a head; clothes and skin vary per instance.
  const part = (r0, len, x, y, rz = 0) => { const g = new THREE.CapsuleGeometry(r0, len, 3, 8); g.rotateZ(rz); g.translate(x, y, 0); return g; };
  const figGeo = mergeGeometries([part(0.17, 0.42, 0, 0.3), part(0.072, 0.66, -0.095, -0.36), part(0.072, 0.66, 0.095, -0.36), part(0.05, 0.5, -0.24, 0.27, -0.12), part(0.05, 0.5, 0.24, 0.27, 0.12)]);
  const bodies = new THREE.InstancedMesh(figGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), nP + 1);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.105, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), nP + 1);
  const cloth = [0x1d2230, 0x2b2b2e, 0x3b4a5c, 0xd8d4cc, 0x4a3b33, 0x1a1a1c, 0x5c6670], skin = [0x8d5a3b, 0xc68e6a, 0x5a3a28, 0xe0b49a, 0xa8714f];
  for (let i = 0; i <= nP; i++) { bodies.setColorAt(i, C.setHex(cloth[(r() * cloth.length) | 0])); heads.setColorAt(i, C.setHex(skin[(r() * skin.length) | 0])); }
  bodies.castShadow = heads.castShadow = !small; int.add(bodies, heads);
  bodies.frustumCulled = heads.frustumCulled = false;
  const crowd = [];
  for (let i = 0; i < nP; i++) {
    const dsk = (r() * nDesk) | 0, ri = Math.floor(dsk / cols.length), face = ri % 2 === 0 ? -1 : 1;
    const sx = cols[dsk % cols.length] + (r() - 0.5) * 0.4, sz = rows[ri] + 0.75 * face;
    const goes = r() < 0.65;
    crowd.push({ sx, sz, tx: goes ? 1.5 + r() * 5 : sx + (r() - 0.5), tz: goes ? -7.6 + r() * 2.2 : sz + 0.3 * face, up: 2.6 + r() * 1.1, v: 1.3 + r() * 0.6 });
  }
  // The colleague with the folders: along the aisle, then to the corner office door.
  const path = [V(-6, 0, -2.5), V(4, 0, -2.5), V(9.2, 0, -2.5)];
  const segLen = [path[0].distanceTo(path[1]), path[1].distanceTo(path[2])];
  const carrierAt = (t, out) => {
    let s = Math.max(0, t) * 1.9;
    if (s < segLen[0]) return out.lerpVectors(path[0], path[1], s / segLen[0]);
    s = Math.min(segLen[1], s - segLen[0]); return out.lerpVectors(path[1], path[2], s / segLen[1]);
  };
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.32), new THREE.MeshStandardMaterial({ color: 0xc9a46a, roughness: 0.8 })); int.add(box);

  // ---------- Cameras ----------
  const ext1 = rig([{ t: 0, pos: [-24, 1.6, 95], look: [2, 40, 10], mm: 24 }, { t: 2.5, pos: [-24, 1.6, 95], look: [2, 46, 10], mm: 24 }], 'dolly');
  const ext2 = rig([{ t: 2.5, pos: [3, Y22 + 1.7, 52], look: [0, Y22 + 1.6, -2.5], mm: 85 }, { t: 5.5, pos: [3, Y22 + 1.7, 52], look: [4.5, Y22 + 1.5, -2.5], mm: 135 }], 'dolly');
  // A wet pane 0.5 m in front of the EXT-2 lens, and a plane for the body and frosted wipes.
  const dropTex = canvasTex(512, 320, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, s = 0.6 + r() * 2; g.fillStyle = `rgba(200,215,235,${0.06 + r() * 0.12})`; g.beginPath(); g.ellipse(x, y, s, s * 1.3, 0, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(200,215,235,.05)'; for (let i = 0; i < 12; i++) { const x = r() * w; g.lineWidth = 1; g.beginPath(); g.moveTo(x, r() * h * 0.5); g.lineTo(x + (r() - 0.5) * 6, h); g.stroke(); }
  });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), new THREE.MeshBasicMaterial({ map: dropTex, transparent: true, depthWrite: false, fog: false }));
  const wipe = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x06070a, transparent: true, opacity: 0.97, depthWrite: false, depthTest: false, fog: false }));
  wipe.renderOrder = 999;
  const camRig = new THREE.Object3D(); scene.add(camRig); camRig.add(pane, wipe);
  pane.position.set(0, 0, -0.5); wipe.position.set(0, 0, -0.2);

  const cp = new THREE.Vector3(), dir = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), SH = new THREE.Vector3(1, 1, 0.8);
  function update(t, dt, cam) {
    const shot = t < 2.5 ? 1 : t < 5.5 ? 2 : 3;
    ext.visible = shot === 1; drops.lines.visible = shot === 1;
    tower.visible = shot < 3; int.visible = shot > 1;
    pane.visible = shot === 2;
    for (const l of roomLights) l.intensity = shot === 3 ? 9 : 0;
    drops.update(dt);
    // Floor 22 turns red bay by bay from 1.5 s (40 ms per bay), screens changing, not lights.
    f22.forEach((i, n) => { const k = clamp01((t - 1.5 - n * 0.04) / 0.2); wins.setColorAt(i, C.copy(base[i]).lerp(RED, 0.35 * k + 0.25 * k)); });
    for (const i of f22) { const b = bays[i]; M.makeTranslation(b.x, shot === 1 ? b.f * FLOOR + 1.95 : -999, b.z); wins.setMatrixAt(i, M); }
    wins.instanceMatrix.needsUpdate = true; wins.instanceColor.needsUpdate = true;
    people.forEach((p, i) => {
      if (p.f === LEVEL) p.x += (t > 1.8 ? (-4 - p.x) * 0.8 : p.v * 0.3) * dt; else { p.x += p.v * dt; if (p.x > 13.5 || p.x < -13.5) p.v *= -1; }
      const hidden = p.f === LEVEL && shot > 1;
      P.set(p.x, hidden ? -999 : p.f * FLOOR + 0.98 + 0.375 * p.s, FRONT + 0.06); S.setScalar(p.s); M.compose(P, Q.identity(), S); sil.setMatrixAt(i, M);
    });
    S.set(1, 1, 1); sil.instanceMatrix.needsUpdate = true;
    for (const c of cars) { c.g.position.x += c.v * dt; if (c.g.position.x > 120) c.g.position.x = -120; if (c.g.position.x < -120) c.g.position.x = 120; }
    // Floor 22 inside: monitors and the wall go red, people stand and converge.
    for (let i = 0; i < nMon; i++) { const k = clamp01((t - monInfo[i].t) / 0.15); mons.setColorAt(i, C.setRGB(0.75, 0.82, 0.95).lerp(RED, k)); }
    mons.instanceColor.needsUpdate = true;
    let reds = 0;
    for (let i = 0; i < 12; i++) { const k = clamp01((t - vwT[i]) / 0.12); reds += k; vw.setColorAt(i, C.setRGB(0.8, 0.85, 0.95).lerp(RED, k)); }
    vw.instanceColor.needsUpdate = true;
    wallRed.intensity = (reds / 12) * (small ? 14 : 10) * (0.85 + 0.15 * Math.sin(t * 9));
    if (redSpot) redSpot.intensity = (reds / 12) * 60;
    crowd.forEach((c, i) => {
      const k = clamp01((t - c.up) / 0.5), w = smooth(clamp01((t - c.up - 0.4) * c.v / Math.max(0.5, Math.hypot(c.tx - c.sx, c.tz - c.sz))));
      P.set(lerp(c.sx, c.tx, w), 0.6 + 0.65 - (1 - k) * 0.35, lerp(c.sz, c.tz, w));
      Q.setFromAxisAngle(V(0, 1, 0), Math.atan2(c.tx - c.sx, c.tz - c.sz)); tmp.set(P.x, P.y + 0.1, P.z); M.compose(tmp, Q, SH); bodies.setMatrixAt(i, M);
      M.makeTranslation(P.x, P.y + 0.98, P.z); heads.setMatrixAt(i, M);
    });
    carrierAt(t, cp); dir.copy(carrierAt(t + 0.1, tmp)).sub(cp).normalize();
    Q.setFromAxisAngle(V(0, 1, 0), Math.atan2(dir.x, dir.z)); tmp.set(cp.x, 1.35, cp.z); M.compose(tmp, Q, SH); bodies.setMatrixAt(nP, M); M.makeTranslation(cp.x, 2.23, cp.z); heads.setMatrixAt(nP, M);
    box.position.set(cp.x + dir.x * 0.3, 1.55, cp.z + dir.z * 0.3); box.rotation.y = Math.atan2(dir.x, dir.z);
    bodies.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;

    // Camera.
    if (shot === 1) look.copy(ext1.apply(cam, t, cam.aspect));
    else if (shot === 2) look.copy(ext2.apply(cam, t, cam.aspect));
    else {
      const back = 1.8 - clamp01((t - 6.6) / 0.9) * 0.5;
      cam.position.set(cp.x - dir.x * back + Math.sin(t * 1.7) * 0.03, Y22 + 0.6 + 1.74 + Math.sin(t * 7.2) * 0.012, cp.z - dir.z * back + Math.sin(t * 2.3) * 0.02);
      look.set(cp.x + dir.x * 4, Y22 + 0.6 + 1.2, cp.z + dir.z * 4 - 0.7);
      cam.lookAt(look); cam.rotation.z += Math.sin(t * 0.9) * 0.008;
      const f = (2 * Math.atan(12 / 35) * 180) / Math.PI; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = cam.aspect < 1 ? Math.min(70, (2 * Math.atan(Math.tan((f * Math.PI) / 360) * 1.5 / cam.aspect) * 180) / Math.PI) : f; cam.updateProjectionMatrix(); }
    }
    camRig.position.copy(cam.position); camRig.quaternion.copy(cam.quaternion);
    // Wipes, sized to the lens: a colleague's back across the frame at 5.35 s; the frosted door band at 7.3 s.
    const vh = 2 * 0.2 * Math.tan((cam.fov * Math.PI) / 360), lw = vh * cam.aspect;
    const ph = 2 * 0.5 * Math.tan((cam.fov * Math.PI) / 360); pane.scale.set(ph * cam.aspect * 1.2 / 0.9, ph * 1.2 / 0.56, 1);
    const bw = clamp01((t - 5.25) / 0.5), fw = clamp01((t - 7.2) / 0.3);
    if (bw > 0 && bw < 1) { wipe.visible = true; wipe.material.color.setHex(0x06070a); wipe.material.opacity = 0.97; wipe.scale.set(lw * 0.9, vh * 1.2, 1); wipe.position.set(lerp(-lw, lw, bw), 0, -0.2); }
    else if (fw > 0) { const bh = vh * 0.55; wipe.visible = true; wipe.material.color.setHex(0xc9d0d6); wipe.material.opacity = 0.82; wipe.scale.set(lw * 1.1, bh, 1); wipe.position.set(0, lerp(-vh / 2 - bh / 2, 0, fw), -0.2); }
    else wipe.visible = false;
    return look;
  }
  return { scene, update, END: 7.5 };
}
