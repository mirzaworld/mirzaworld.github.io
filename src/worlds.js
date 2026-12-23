// The five case worlds, built as real places (director's script "The Red Thread", film_script_v2.md §2).
// Each opens on a red light (the match cut from the board's red pin) and holds on an end frame.
import * as THREE from 'three';
import { V, seeded, canvasTex, speckle, surface, place, rain, screen, rig } from './kit.js';

const RED = 0xff2a1f;
const K3000 = 0xffb46b, K4000 = 0xffcea6, K5000 = 0xffe4ce, K6500 = 0xfff9fd, SKY = 0xb8b4c8;
const loader = new THREE.TextureLoader();
const evidence = (n) => { const t = loader.load(`img/evidence/${n}.jpg`); t.colorSpace = THREE.SRGBColorSpace; return t; };
const MONO = '"IBM Plex Mono", "SF Mono", Menlo, monospace', SANS = '"IBM Plex Sans", -apple-system, sans-serif';

function box(w, h, d, mat, pos, parent, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...pos); m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
}
function std(color, roughness = 0.7, metalness = 0, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }); }
function base(env, bg, fog) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(bg); scene.fog = fog;
  scene.environment = env; scene.environmentIntensity = 0.12; return scene;
}
function spot(color, intensity, pos, target, angle, penumbra, shadow, parent) {
  const s = new THREE.SpotLight(color, intensity, 0, angle, penumbra, 2); s.position.set(...pos); s.target.position.set(...target);
  if (shadow) { s.castShadow = true; s.shadow.mapSize.set(shadow, shadow); s.shadow.bias = -0.0003; s.shadow.normalBias = 0.02; s.shadow.radius = 3; }
  parent.add(s, s.target); return s;
}
function redLed(parent, pos, r = 0.006, color = RED) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false })); m.position.set(...pos); parent.add(m); return m;
}
function drawImageFit(g, img, x, y, w, h) {
  if (!img || !img.width) return; const s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s;
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}
const isScreen = (m) => m.isMesh && (m.name.includes('screen') || (m.material && m.material.name && m.material.name.includes('screen')));
function applyScreen(mesh, mat) {
  const g = mesh.geometry, pos = g.attributes.position; g.computeBoundingBox();
  const bb = g.boundingBox, w = bb.max.x - bb.min.x || 1, h = bb.max.y - bb.min.y || 1;
  const uv = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - bb.min.x) / w; uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / h; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); mesh.material = mat; mesh.castShadow = false;
}
// The evidence screen in each world: the photo pinned on the board, shown at its own aspect, so the dive
// can match the photo's frame to this screen's frame pixel for pixel (film_script_v3 §E1).
const ASPECT = { 'gitlab-defense-in-depth-topology': 768 / 390, 'suricata-rules-loaded-log': 768 / 566, 'dsss-baseline-below-noise': 691 / 356, 'nmap-syn-scan': 768 / 528 };
function evPanel(parent, name, w, gain = 0.9) {
  const h = w / ASPECT[name];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: evidence(name), color: new THREE.Color(gain, gain, gain) }));
  parent.add(m); m.userData.rect = [w, h]; return m;
}
function rectOf(mesh) {
  mesh.updateWorldMatrix(true, false);
  const c = mesh.getWorldPosition(new THREE.Vector3()), q = mesh.getWorldQuaternion(new THREE.Quaternion());
  const [w, h] = mesh.userData.rect;
  return { c, n: V(0, 0, 1).applyQuaternion(q), up: V(0, 1, 0).applyQuaternion(q), w, h };
}
// A modern laptop: 14 mm aluminium slab, a thin lid, the screen. (The 1990s laptop is his alone.)
function modernLaptop(parent, pos, ry, screenMesh) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = ry; parent.add(g);
  const alu = std(0xa7abb0, 0.35, 0.85);
  box(0.31, 0.014, 0.215, alu, [0, 0.007, 0], g);
  const lid = new THREE.Group(); lid.position.set(0, 0.014, -0.105); lid.rotation.x = -0.22; g.add(lid);
  box(0.31, 0.205, 0.006, alu, [0, 0.1025, -0.003], lid);
  if (screenMesh) { screenMesh.position.set(0, 0.1025, 0.0006); lid.add(screenMesh); }
  return g;
}
const laptopWith = (parent, pos, ry, sc, mat) => place(parent, 'classic_laptop', pos, ry, sc).then((o) => o.traverse((m) => { if (isScreen(m)) applyScreen(m, mat); }));

// Server faces for 42U racks: U rails, a front patch panel at U42, servers, blanking panels, asset tags.
function rackFace(variant, r) {
  const slots = [];   // every powered device: [top U index from the top, height in U]
  const tex = canvasTex(256, 852, (g, w, h) => {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, w, h);
    const U = h / 42; g.fillStyle = '#7a7f86'; g.font = '9px monospace';
    for (let u = 0; u < 42; u++) { g.fillText(String(42 - u), 2, u * U + U * 0.7); g.fillText(String(42 - u), w - 14, u * U + U * 0.7); }
    g.fillStyle = '#1b1e22'; g.fillRect(18, 2, w - 36, U - 3); g.fillStyle = '#05060a'; for (let i = 0; i < 24; i++) g.fillRect(26 + i * 8.6, 6, 6, U - 11);
    let u = 1;
    while (u < 42) {
      const k = r(), size = variant === 2 && u > 20 ? 1 : k < 0.45 ? 1 : k < 0.8 ? 2 : 4;
      const y = u * U + 1, hh = Math.min(size, 42 - u) * U - 2;
      if (r() < (variant === 1 ? 0.35 : 0.18)) { g.fillStyle = '#060708'; g.fillRect(18, y, w - 36, hh); }
      else {
        slots.push([u, Math.min(size, 42 - u)]);
        g.fillStyle = ['#23262b', '#2b2f35', '#1e2024'][(r() * 3) | 0]; g.fillRect(18, y, w - 36, hh);
        g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(18, y, w - 36, 2);
        g.fillStyle = '#121418';
        if (size > 1) for (let i = 0; i < (size > 2 ? 12 : 8); i++) g.fillRect(28 + i * 16, y + 4, 12, hh - 8);
        else for (let i = 0; i < 4; i++) g.fillRect(40 + i * 40, y + 3, 30, hh - 6);
        g.fillStyle = '#e8e4da'; g.fillRect(w - 64, y + 3, 26, Math.min(8, hh - 4));
      }
      u += size;
    }
  });
  tex.userData.slots = slots; return tex;
}

// =====================================================================================
// 01 · Risk: THE BOARDROOM, an interior room. Opens on the projected topology slide.
// =====================================================================================
function boardroom(env, small) {
  const scene = base(env, 0x05070a, new THREE.Fog(0x0b0e14, 30, 260));
  const r = seeded(40);
  const carpet = surface(512, 512, (g, w, h) => { g.fillStyle = '#23252b'; g.fillRect(0, 0, w, h); speckle(g, w, h, 30000, ['#1b1d22', '#2b2e35', '#202227'], 2, r); g.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } }, [6, 9], 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), std(0xffffff, 0.95, 0, carpet)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), std(0x1a1b1f, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 2.9; scene.add(ceil);
  // An interior room, four solid walls (film_script_v4 §5): walnut acoustic slats over black felt, no view out.
  const felt = std(0x0b0b0c, 0.98);
  box(0.06, 2.9, 9, felt, [-3, 1.45, 0], scene); box(0.06, 2.9, 9, felt, [3, 1.45, 0], scene);
  box(6, 2.9, 0.06, felt, [0, 1.45, -4.5], scene); box(6, 2.9, 0.06, felt, [0, 1.45, 4.5], scene);
  const sky = { update() {} };
  const walnut = surface(1024, 256, (g, w, h) => { g.fillStyle = '#4a2c18'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '30,16,8' : '110,70,40'},${0.08 + r() * 0.15})`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 10 - 5, w * 0.7, y + r() * 10 - 5, w, y + r() * 6 - 3); g.stroke(); } }, null, 1.5);
  walnut.map.rotation = walnut.normalMap.rotation = Math.PI / 2;
  {
    // 27 mm slats on 45 mm centres, 18 mm proud of the felt, floor to ceiling: one instanced mesh for all four walls.
    const runs = [[-2.95, -4.45, 4.45, 'z'], [2.95, -4.45, 4.45, 'z'], [-4.45, -2.95, 2.95, 'x'], [4.45, -2.95, 2.95, 'x']], P = 0.045;
    const door = (a, u) => a === -2.95 && u > -3.95 && u < -2.95;   // leave the door opening in the -x wall
    const cells = []; for (const [a, u0, u1, ax] of runs) for (let u = u0; u <= u1; u += P) if (!door(a, u)) cells.push([a, u, ax]);
    const slat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.027, 2.86, 0.018), new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.55, color: 0xb08a66 }), cells.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
    cells.forEach(([a, u, ax], i) => { m4.compose(ax === 'z' ? V(a, 1.45, u) : V(u, 1.45, a), ax === 'z' ? qx : q, V(1, 1, 1)); slat.setMatrixAt(i, m4); });
    slat.receiveShadow = true; scene.add(slat);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 5.4), new THREE.MeshPhysicalMaterial({ ...walnut, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  top.position.set(0, 0.715, 0); top.castShadow = top.receiveShadow = true; scene.add(top);
  box(0.5, 0.69, 4.2, std(0x1a1210, 0.6), [0, 0.345, 0], scene);
  const packTex = canvasTex(256, 192, (g, w, h) => { g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1d1f'; g.font = `600 18px ${MONO}`; g.fillText('BOARD PACK · Q4', 20, 40); g.fillStyle = '#b3261e'; g.fillRect(20, 52, 60, 3); g.fillStyle = '#555'; g.font = `400 13px ${MONO}`; g.fillText('CONFIDENTIAL', 20, 170); });
  const packMat = new THREE.MeshStandardMaterial({ map: packTex, roughness: 0.8 }), packGeo = new THREE.BoxGeometry(0.23, 0.012, 0.31);
  // The board pack open at the risk heat map: likelihood x impact, 5 x 5, one cell circled.
  const heatTex = canvasTex(880, 620, (g, w, h) => {
    g.fillStyle = '#efece4'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(w / 2 - 2, 0, 4, h);
    g.fillStyle = '#1d1d1f'; g.font = `600 22px ${MONO}`; g.fillText('RISK HEAT MAP', 40, 50); g.font = `400 15px ${MONO}`; g.fillStyle = '#666'; g.fillText('likelihood × impact · modelled', 40, 76);
    const C = ['#5b8a5a', '#9db35a', '#e3c34a', '#e08a3a', '#c8412f'];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.fillStyle = C[Math.min(4, Math.max(0, x + (4 - y) - 3))]; g.fillRect(60 + x * 60, 110 + y * 60, 56, 56); }
    g.strokeStyle = '#1c2a60'; g.lineWidth = 4; g.beginPath(); g.ellipse(60 + 3 * 60 + 28, 110 + 1 * 60 + 28, 40, 36, 0.2, 0, 7); g.stroke();
    g.fillStyle = 'rgba(40,40,44,.25)'; for (let i = 0; i < 12; i++) g.fillRect(w / 2 + 40, 60 + i * 34, 300 - ((i * 37) % 120), 10);
  });
  const tentTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.fillRect(40, 22, 176, 20); });
  const tentMat = new THREE.MeshStandardMaterial({ map: tentTex, roughness: 0.8 }), tentGeo = new THREE.BoxGeometry(0.2, 0.06, 0.004);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1 }), glassGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.11, 16, 1, true);
  const seats = [];
  for (let i = 0; i < 5; i++) { const z = -2 + i; seats.push([-1.05, z, Math.PI / 2, -0.45, z], [1.05, z, -Math.PI / 2, 0.45, z]); }
  seats.push([0, 3.15, Math.PI, 0, 2.4], [0, -3.15, 0, 0, -2.4]);
  let spinner = null;
  seats.forEach(([x, z, ry, px, pz], i) => {
    const pushed = i === 2 || i === 5 || i === 8, out = pushed ? 0.65 + r() * 0.2 : r() * 0.15;
    const cx = x + Math.sign(x) * out, cz = z + (x === 0 ? Math.sign(z) * out : (r() - 0.5) * 0.2);
    place(scene, 'modern_arm_chair_01', [cx, 0, cz], ry + (r() - 0.5) * (pushed ? 1.1 : 0.5)).then((o) => { if (i === 3) spinner = { o, a0: o.rotation.y }; });
    if (i === 1) { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.31), new THREE.MeshStandardMaterial({ map: heatTex, roughness: 0.85 })); o.rotation.x = -Math.PI / 2; o.rotation.z = ry + Math.PI / 2 + 0.06; o.position.set(px, 0.7415, pz); o.receiveShadow = true; scene.add(o); return; }
    const p = new THREE.Mesh(packGeo, packMat); p.position.set(px, 0.746, pz); p.rotation.y = ry + (r() - 0.5) * 0.1; p.castShadow = p.receiveShadow = true; scene.add(p);
    const t = new THREE.Mesh(tentGeo, tentMat); t.position.set(px * 0.55, 0.77, pz + (px !== 0 ? 0.18 : 0)); t.rotation.y = ry + Math.PI / 2; scene.add(t);
    const gl = new THREE.Mesh(glassGeo, glassMat); gl.position.set(px * 0.75 + (i % 2 ? 0.05 : -0.05), 0.795, pz - 0.2); scene.add(gl);
  });
  const tracker = canvasTex(420, 560, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = `600 18px ${MONO}`; g.fillText('REMEDIATION TRACKER', 24, 40); g.font = `400 14px ${MONO}`; for (let i = 0; i < 12; i++) { const y = 80 + i * 38; g.fillStyle = '#222'; g.fillText(`ACTION ${String(i + 1).padStart(2, '0')}`, 24, y); g.fillText('OWNER', 160, y); g.fillStyle = '#111'; g.fillRect(222, y - 12, 60, 14); g.fillStyle = '#222'; g.fillText('DUE', 300, y); g.fillStyle = '#111'; g.fillRect(338, y - 12, 50, 14); } });
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: tracker, roughness: 0.85 })); tr.rotation.x = -Math.PI / 2; tr.rotation.z = 0.12; tr.position.set(0.25, 0.742, 2.25); tr.receiveShadow = true; scene.add(tr);
  // Speakerphone, the call still live: its ring is green.
  const sp = new THREE.Group(); sp.position.set(0, 0.74, 0); scene.add(sp);
  const charcoal = std(0x1c1d20, 0.5, 0.2);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 24), charcoal); lobe.position.set(Math.cos(a) * 0.08, 0.015, Math.sin(a) * 0.08); lobe.castShadow = true; sp.add(lobe); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.036, 24), charcoal); hub.position.y = 0.018; sp.add(hub);
  redLed(sp, [0, 0.0375, 0], 0.005, 0x30d158); const ledP = new THREE.PointLight(0x30d158, 0.06, 0.3, 2); ledP.position.set(0, 0.05, 0); sp.add(ledP);
  // One phone face up on the walnut, lit with an incoming call, creeping as it buzzes.
  const phoneMat = std(0x0e0e10, 0.3, 0.5);
  const phones = [[0.38, 1.1, -0.5, true]].map(([x, z, ry, up], k) => {
    const g = new THREE.Group(); g.position.set(x, 0.741, z); g.rotation.y = ry; scene.add(g);
    box(0.075, 0.008, 0.155, phoneMat, [0, 0.004, 0], g);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), new THREE.MeshBasicMaterial({ color: 0x05070a })); s2.rotation.x = -Math.PI / 2; s2.position.y = up ? 0.0085 : -0.001; g.add(s2);
    return { g, s2, up, x0: x, z0: z, ph: k * 1.7 };
  });
  // Two live dashboards on modern laptops, one white, one red; paper cups, one still steaming.
  const dashW = screen(512, 330, (g, w, h) => { g.fillStyle = '#eef1f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8d0d8'; g.fillRect(0, 0, w, 26); g.fillStyle = '#7d8c9c'; for (let i = 0; i < 8; i++) g.fillRect(20, 50 + i * 30, 120 + ((i * 53) % 260), 10); }, null);
  const dashR = screen(512, 330, (g, w, h) => { g.fillStyle = '#2a0706'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff4438'; g.fillRect(0, 0, w, 30); g.fillStyle = '#ff9f97'; g.font = `600 26px ${MONO}`; g.fillText('SEV-1 · OPEN', 20, 80); for (let i = 0; i < 6; i++) g.fillRect(20, 110 + i * 30, 100 + ((i * 71) % 280), 9); }, null);
  dashW.update(0); dashR.update(0);
  modernLaptop(scene, [-0.42, 0.74, 0.1], Math.PI / 2, new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.185), dashW.mat));
  modernLaptop(scene, [0.42, 0.74, -2.0], -Math.PI / 2 + 0.2, new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.185), dashR.mat));
  const cupGeo = new THREE.CylinderGeometry(0.042, 0.033, 0.12, 20); cupGeo.translate(0, 0.06, 0);
  for (const [x, z] of [[0.3, 0.6], [-0.25, -2.4], [0.2, 2.9]]) { const c = new THREE.Mesh(cupGeo, std(0xf0ede6, 0.7)); c.position.set(x, 0.74, z); c.castShadow = true; scene.add(c); }
  const stN = 16, stP = new Float32Array(stN * 3), stG = new THREE.BufferGeometry(); for (let i = 0; i < stN; i++) stP.set([0.3, 0.88 + r() * 0.15, 0.6], i * 3);
  stG.setAttribute('position', new THREE.BufferAttribute(stP, 3));
  scene.add(new THREE.Points(stG, new THREE.PointsMaterial({ size: 0.03, color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false })));
  // A hex pen rolls across the walnut and stops against a board pack: 60° per face, slowing, ticking.
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 6), std(0xe0b22a, 0.5)); pen.rotation.x = Math.PI / 2; scene.add(pen);
  // One recessed 3000K downlight, 150 mm trim flush in the ceiling: the room's only shadow caster.
  { const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 32), std(0xd8d6d0, 0.4, 0.6)); trim.position.set(0, 2.894, 0); scene.add(trim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.055, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.82, 0.6).multiplyScalar(3) })); lens.rotation.x = Math.PI / 2; lens.position.set(0, 2.887, 0); scene.add(lens); }
  place(scene, 'potted_plant_02', [-2.5, 0, -4.0], 0.5, 1.4);
  // Ceiling projector and a tensioned screen: the topology slide, the call's live captions underneath.
  const topo = evidence('gitlab-defense-in-depth-topology');
  const deck = screen(1280, 720, (g, w, h, t) => {
    const s = Math.floor(t / 4) % 4; g.fillStyle = '#0b0d10'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8d96a0'; g.font = `500 26px ${MONO}`;
    if (s === 0) { g.fillText('ANNUAL EXPOSURE, MODELLED', 90, 200); g.fillStyle = '#ece7dc'; g.font = `600 190px ${SANS}`; g.fillText('$1.996M', 80, 420); }
    if (s === 1) { g.fillText('RISK CUT', 90, 200); g.fillStyle = '#ece7dc'; g.font = `600 190px ${SANS}`; g.fillText('$356.9K', 80, 420); g.fillStyle = '#8d96a0'; g.font = `400 40px ${SANS}`; g.fillText('for $18K a year', 90, 500); }
    if (s === 2) { g.fillText('EVIDENCE', 90, 90); drawImageFit(g, topo.image, 90, 120, w - 180, h - 220); }
    if (s === 3) { g.fillText('12 ACTIONS · EACH WITH AN OWNER', 90, 110); g.font = `400 24px ${MONO}`; for (let i = 0; i < 12; i++) { const y = 170 + i * 40; g.fillStyle = '#c9d0d6'; g.fillText(String(i + 1).padStart(2, '0'), 90, y); g.fillStyle = '#2c3138'; g.fillRect(150, y - 20, 380, 24); g.fillStyle = '#c9d0d6'; g.fillText('OWNER', 580, y); g.fillStyle = '#2c3138'; g.fillRect(680, y - 20, 160, 24); } }
    if (s !== 2) { g.fillStyle = '#5c6670'; g.font = `500 20px ${MONO}`; g.fillText('MODELLED · NIST SP 800-30', 90, h - 50); }
    deck.setBug(s === 2 ? 'EVIDENCE' : null);
  }, null);
  void deck;
  // Live captions (screenplay_v4 §E): [start s, who, line]. Hard cut to the formula at 11.2 s; loop at 16 s.
  const CAP = [[1.2, 'CFO', 'What does this cost us if we do nothing?'], [3.8, 'CISO', 'Modelled: $1.996M a year.'], [6.0, 'CFO', 'And the fix?'], [7.6, 'CISO', '$18K a year. Cuts $356.9K. Twelve actions, each with an owner.']];
  const IMG = { x: 80, y: 12.5, w: 1440, h: 1440 / ASPECT['gitlab-defense-in-depth-topology'] };
  const proj = screen(1600, 900, (g, w, h, t) => {
    const k = t % 16;
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h);
    if (k < 11.2) { if (topo.image) g.drawImage(topo.image, IMG.x, IMG.y, IMG.w, IMG.h); }
    else { g.fillStyle = '#1d1d1f'; g.font = `600 120px ${SANS}`; g.textAlign = 'center'; g.fillText('ALE = SLE × ARO', w / 2, 400); g.fillStyle = '#5a5f66'; g.font = `500 48px ${SANS}`; g.fillText('NIST SP 800-30', w / 2, 490); g.textAlign = 'left'; }
    // Footer strip, always on: the slide says what it is.
    g.fillStyle = '#1d1d1f'; g.fillRect(0, h - 196, w, 44); g.fillStyle = '#f2f2ef'; g.font = `600 24px ${MONO}`; g.fillText('MODELLED SCENARIO · public architecture · control states assumed', 60, h - 166);
    // Live captions from the call: roll-up, two lines.
    const said = CAP.filter((c) => c[0] <= k && k < 11.2), lines = said.slice(-2);
    g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(0, h - 144, w, 144);
    lines.forEach(([, who, line], i) => { const y = h - 144 + 56 + i * 56; g.fillStyle = '#fff'; g.font = `600 34px ${SANS}`; g.fillText(who, 60, y); const ww = g.measureText(who).width; g.font = `500 34px ${SANS}`; g.fillText(line, 60 + ww + 22, y); });
  }, null);
  const scrn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: proj.tex, color: new THREE.Color(0.8, 0.8, 0.8) })); scrn.position.set(0, 1.55, -4.2); scene.add(scrn);
  box(2.5, 0.05, 0.08, std(0x1a1b1e, 0.5), [0, 2.25, -4.2], scene, { cast: false });
  const evMesh = new THREE.Object3D(); evMesh.position.set(0, 1.55 + 0.675 - (IMG.y + IMG.h / 2) / (1600 / 2.4), -4.199); evMesh.userData.rect = [IMG.w / (1600 / 2.4), IMG.h / (1600 / 2.4)]; scene.add(evMesh);
  box(0.32, 0.12, 0.28, std(0xdedcd8, 0.5), [0, 2.78, 0.6], scene);
  // A solid wood door, closed, in the -x wall.
  const frost = { update() {} };
  { const dm = std(0x3b2516, 0.5); box(0.05, 2.2, 1.0, dm, [-2.97, 1.1, -3.45], scene); box(0.03, 0.02, 0.14, std(0x9a9a9a, 0.3, 1), [-2.93, 1.02, -3.08], scene); box(0.06, 0.06, 1.1, std(0x1a1410, 0.6), [-2.97, 2.23, -3.45], scene); }
  spot(K3000, 30, [0, 2.88, 0], [0, 0.7, 0], 0.7, 0.6, small ? 512 : 1024, scene);   // from the recessed trim
  const spill = new THREE.PointLight(K6500, 0.6, 5, 2); spill.position.set(0, 1.45, -3.8); scene.add(spill);
  scene.add(new THREE.HemisphereLight(0x1a2233, 0x000000, 0.05));
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [0.6, 1.45, 2.9], look: [0, 1.4, -4.2], mm: 28 }],
    update(t, dt) {
      proj.update(t, 0.1); frost.update(t, 0.1); sky.update(t);
      if (spinner) spinner.o.rotation.y = spinner.a0 + (1.2 / 0.8) * (1 - Math.exp(-0.8 * t));
      for (const p of phones) {
        const k = (t + p.ph) % 3.2, buzz = k < 0.5;
        p.s2.material.color.setHex(p.up && k < 2.4 ? 0x3d6fa8 : 0x05070a);
        const creep = Math.floor((t + p.ph) / 3.2) * 0.0009 + (buzz ? (k / 0.5) * 0.0009 : 0.0009);
        p.g.position.x = p.x0 + creep * Math.cos(p.ph) + (buzz ? Math.sin(t * 190) * 0.0004 : 0);
        p.g.position.z = p.z0 + creep * Math.sin(p.ph);
      }
      // Pen: rolls 0.35 m with decaying speed, one 60° face at a time, and rests on a flat.
      const ang = (1 - Math.exp(-1.1 * t)) * 74 * (Math.PI / 3);
      pen.position.set(0.15 + 0.0045 * ang, 0.7445, -0.9); pen.rotation.y = ang;
      for (let i = 0; i < stN; i++) { let y = stP[i * 3 + 1] + dt * 0.04; if (y > 1.05) y = 0.88; stP[i * 3 + 1] = y; stP[i * 3] = 0.3 + Math.sin(y * 30 + i) * 0.01; }
      stG.attributes.position.needsUpdate = true;
    },
  };
}

// =====================================================================================
// 02 · Detection: THE DATA HALL, a contained cold aisle. Ends with focus racked to rack L9's amber health LED.
// =====================================================================================
function dataHall(env, small) {
  const scene = base(env, 0x030507, new THREE.Fog(0x05080b, 6, 18));
  const r = seeded(22);
  const tiles = surface(512, 512, (g, w, h) => { g.fillStyle = '#5c6066'; g.fillRect(0, 0, w, h); speckle(g, w, h, 20000, ['#575b61', '#62666c', '#53575d'], 1.5, r); g.strokeStyle = '#2a2c30'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); }, [10, 20], 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 12), std(0xffffff, 0.6, 0.1, tiles)); floor.rotation.x = -Math.PI / 2; floor.position.z = -3.6; floor.receiveShadow = true; scene.add(floor);
  const perf = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#6a6e74'; g.fillRect(0, 0, w, h); g.fillStyle = '#0a0b0d'; for (let y = 10; y < h; y += 14) for (let x = 10; x < w; x += 14) { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); } g.strokeStyle = '#2a2c30'; g.lineWidth = 6; g.strokeRect(0, 0, w, h); });
  const perfMat = std(0xffffff, 0.5, 0.3, { map: perf });
  for (let i = 0; i < 12; i++) { if (i % 2) continue; for (const x of [-0.3, 0.3]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), perfMat); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.002, -0.3 - i * 0.6); p.receiveShadow = true; scene.add(p); } }
  const decal = canvasTex(512, 64, (g) => { g.fillStyle = '#e8c547'; g.font = `600 30px ${MONO}`; g.fillText('COLD AISLE · KEEP DOORS CLOSED', 10, 44); });
  const dm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.125), new THREE.MeshStandardMaterial({ map: decal, transparent: true, roughness: 0.6 })); dm.rotation.x = -Math.PI / 2; dm.position.set(0, 0.003, 0.2); scene.add(dm);
  // 24 racks (42U), fronts at x = ±0.6.
  const RN = 12;
  const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 2.0, 0.6), std(0x16181c, 0.5, 0.4), RN * 2); bodies.castShadow = bodies.receiveShadow = true;
  const faceTex = [0, 1, 2].map((v) => rackFace(v, r));
  const faces = faceTex.map((t) => new THREE.InstancedMesh(new THREE.PlaneGeometry(0.6, 2.0), std(0xffffff, 0.55, 0.3, { map: t }), RN * 2));
  const doorTex = canvasTex(128, 128, (g, w, h) => { g.fillStyle = 'rgba(10,11,13,.92)'; for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) { g.beginPath(); g.arc(x + 2, y + 2, 2.6, 0, 7); g.fill(); } }, { repeat: [4, 14] });
  const doors = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.6, 2.0), new THREE.MeshStandardMaterial({ map: doorTex, transparent: true, roughness: 0.5, metalness: 0.5, depthWrite: false }), RN * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1), p = new THREE.Vector3();
  const counts = [0, 0, 0], LEDS = [], rackZ = (i) => -(i * 0.6 + 0.3);
  for (const side of [-1, 1]) for (let i = 0; i < RN; i++) {
    const idx = (side < 0 ? 0 : RN) + i, z = rackZ(i), fx = side * 0.6;
    m.compose(p.set(side * 1.2, 1.0, z), q.identity(), one); bodies.setMatrixAt(idx, m);
    q.setFromAxisAngle(V(0, 1, 0), side < 0 ? Math.PI / 2 : -Math.PI / 2);
    const v = (i + (side > 0 ? 1 : 0)) % 3; m.compose(p.set(fx - side * 0.001, 1.0, z), q, one); faces[v].setMatrixAt(counts[v]++, m);
    m.compose(p.set(fx - side * 0.02, 1.0, z), q, one); doors.setMatrixAt(idx, m);
    // Two LEDs per powered device, 15 and 25 mm in from the left ear, centred in its U: power steady, activity flickering.
    // Plane-local x runs to world -z on the left row and +z on the right; the ear is the device's left edge (texture x 18 px).
    const U = 2.0 / 42, ear = -0.3 + (18 / 256) * 0.6;
    for (const [u0, n] of faceTex[v].userData.slots) for (const [dx, kind] of [[0.015, 'pwr'], [0.025, 'act']]) {
      const lx = ear + dx, ly = 2.0 - (u0 + n / 2) * U;
      LEDS.push({ x: fx - side * 0.004, y: ly, z: z + (side < 0 ? -lx : lx), side, kind });
    }
  }
  faces.forEach((f, v) => { f.count = counts[v]; f.receiveShadow = true; scene.add(f); });
  scene.add(bodies, doors);
  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.003, 0.003), new THREE.MeshBasicMaterial({ toneMapped: false }), LEDS.length);
  const col = new THREE.Color();
  LEDS.forEach((L, i) => { q.setFromAxisAngle(V(0, 1, 0), L.side < 0 ? Math.PI / 2 : -Math.PI / 2); m.compose(p.set(L.x, L.y, L.z), q, one); ledMesh.setMatrixAt(i, m); ledMesh.setColorAt(i, col.setHex(0x34c759)); });
  scene.add(ledMesh);
  // L9 (file server): health LED amber, degraded. L9 and R4 share NIC sync flashes: the two ends of the lateral move.
  const l9z = rackZ(8), r4z = rackZ(3), AMBER = 0xffa31a;
  // A 3 mm emissive dome on the door's status strip (faces the aisle, +x), clear of the perforations: a crisp dot with bloom's soft halo, no sprite.
  const health = new THREE.Mesh(new THREE.SphereGeometry(0.0015, 16, 8, 0, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb000).multiplyScalar(3.5), toneMapped: false }));
  health.position.set(-0.5775, 1.2, l9z); health.rotation.y = Math.PI / 2; scene.add(health);
  const ledAt = new THREE.Vector3(-0.5775, 1.2, l9z);
  const nicGeo = new THREE.PlaneGeometry(0.008, 0.005);
  const nicL = new THREE.Mesh(nicGeo, new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false })); nicL.rotation.y = Math.PI / 2; nicL.position.set(-0.594, 1.17, l9z + 0.03); scene.add(nicL);
  const nicR = new THREE.Mesh(nicGeo, new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false })); nicR.rotation.y = -Math.PI / 2; nicR.position.set(0.594, 1.3, r4z); scene.add(nicR);
  // The red patch cord from L9's front patch panel port (SPAN), in a catenary down to the crash cart.
  const a = V(-0.59, 1.96, l9z + 0.1), b = V(-0.25, 0.85, -5.6), pts = [];
  for (let i = 0; i <= 24; i++) { const u = i / 24; const pp = a.clone().lerp(b, u); pp.y -= Math.sin(Math.PI * u) * 0.35; pp.x += Math.sin(Math.PI * u) * 0.08; pts.push(pp); }
  const cordMat = std(0xc81e1e, 0.5), cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.003, 6), cordMat); cord.castShadow = true; scene.add(cord);
  // Booted at both ends: a 30 mm strain-relief boot and the RJ45 body, aligned with the cord.
  for (const [p0, p1] of [[pts[0], pts[1]], [pts[24], pts[23]]]) {
    const dir = p0.clone().sub(p1).normalize(), qb = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0034, 0.03, 10), std(0xa81818, 0.45)); boot.quaternion.copy(qb); boot.position.copy(p0).addScaledVector(dir, -0.012); scene.add(boot);
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.009), std(0xd8dde2, 0.15, 0)); plug.quaternion.copy(qb); plug.position.copy(p0).addScaledVector(dir, 0.012); scene.add(plug);
  }
  // Containment roof, sliding doors, overhead fibre raceway, ladder tray, sampling pipe.
  const poly = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 7.2), new THREE.MeshStandardMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.12, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  poly.rotation.x = Math.PI / 2; poly.position.set(0, 2.05, -3.6); scene.add(poly);
  const frameMat = std(0x2a2d32, 0.4, 0.7);
  box(1.2, 0.04, 0.04, frameMat, [0, 2.05, 0.5], scene); box(1.2, 0.04, 0.04, frameMat, [0, 2.05, -7.6], scene);
  const gdm = new THREE.MeshStandardMaterial({ color: 0xbfd4e0, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false });
  const farL = box(0.6, 2.0, 0.02, gdm, [-0.3, 1.0, -7.6], scene, { cast: false }), farR = box(0.6, 2.0, 0.02, gdm, [0.3, 1.0, -7.6], scene, { cast: false });
  box(0.6, 2.0, 0.02, gdm, [-0.3, 1.0, 0.5], scene, { cast: false }); box(0.6, 2.0, 0.02, gdm, [0.3, 1.0, 0.5], scene, { cast: false });
  box(0.3, 0.1, 12, std(0xe8c21c, 0.6), [0.35, 2.5, -3.6], scene, { cast: false });
  box(0.4, 0.05, 12, std(0x111214, 0.5, 0.6), [-0.3, 2.75, -3.6], scene, { cast: false });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 12, 8), std(0x9a9ea4, 0.5)); pipe.rotation.x = Math.PI / 2; pipe.position.set(0, 2.62, -3.6); scene.add(pipe);
  box(12, 3.4, 0.1, std(0x0c0d10, 0.9), [0, 1.7, -9.5], scene);
  // Crash cart: laptop (packet list), evidence monitor, spares; extinguisher by the door.
  place(scene, 'industrial_storage_cart', [0.15, 0, -5.6], Math.PI / 2, 0.6);
  const pl = screen(1024, 640, (g, w, h, t) => {
    const k = t % 9; g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h); g.font = `500 22px ${MONO}`;
    g.fillStyle = '#7fa6c0'; g.fillText('No.     Time      Source       Destination  Proto Info', 30, 40);
    const n = Math.min(1415, Math.floor((k / 4) * 1415));
    for (let i = 0; i < 15; i++) {
      const no = Math.max(1, n - 14 + i), y = 80 + i * 32, hot = n >= 1415 && i === 14;
      if (hot) { g.fillStyle = 'rgba(255,69,58,.25)'; g.fillRect(24, y - 22, w - 48, 30); }
      g.fillStyle = hot ? '#ff6961' : '#8fb3a0';
      g.fillText(hot ? `${no}  ${(no * 0.0413).toFixed(3).padStart(7)}  10.0.4.21    10.0.4.46    SMB2  Tree Connect \\\\▮▮▮▮\\ADMIN$` : `${String(no).padEnd(6)}  ${(no * 0.0413).toFixed(3).padStart(7)}  10.0.4.${21 + (no % 7)}    10.0.4.${40 + (no % 9)}    ${['TCP', 'TLS', 'DNS', 'SMB2'][no % 4].padEnd(5)} ${['ACK', 'Application Data', 'Standard query', 'Negotiate'][no % 4]}`, 30, y);
    }
    g.fillStyle = '#ece7dc'; g.font = `600 44px ${MONO}`; g.fillText(`${n.toLocaleString('en-US')} packets`, 30, h - 70);
    if (n >= 1415) { g.fillStyle = '#ff6961'; g.font = `600 28px ${MONO}`; g.fillText('T1021.002 · SMB / Windows Admin Shares', 30, h - 26); }
  });
  laptopWith(scene, [-0.08, 0.83, -5.62], 0.35, 0.9, pl.mat);
  // The crash cart's 24-inch monitor, on a stand, facing up the aisle: the Suricata evidence.
  const monG = new THREE.Group(); monG.position.set(0.3, 1.25, -5.75); monG.rotation.y = 0.35; scene.add(monG);   // base (y -0.414) rests on the cart top at 0.836 m
  const evMesh = evPanel(monG, 'suricata-rules-loaded-log', 0.5, 0.85); evMesh.position.z = 0.0015;
  const bez = std(0x0b0b0c, 0.4, 0.5);
  box(0.53, 0.4, 0.025, bez, [0, 0, -0.013], monG); box(0.05, 0.24, 0.03, bez, [0, -0.3, -0.04], monG); box(0.24, 0.012, 0.18, bez, [0, -0.414, -0.04], monG);
  place(scene, 'cardboard_box_01', [-0.28, 0, -6.35], 0.3, 0.75);
  place(scene, 'korean_fire_extinguisher_01', [-0.45, 0, 0.35], 0.4, 1);
  for (const x of [-0.5, 0.5]) box(0.03, 0.015, 7.2, new THREE.MeshBasicMaterial({ color: K5000 }), [x, 2.04, -3.6], scene, { cast: false, receive: false });
  for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(K5000, 1.4, 5, 2); l.position.set(0, 1.95, -1 - i * 2.6); scene.add(l); }
  spot(K4000, 14, [0.1, 2.0, -5.0], [0.15, 0.8, -5.6], 0.5, 0.5, small ? 512 : 1024, scene);
  let ledT = 0;
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [0.42, 1.5, -2.6], look: [-0.235, 1.152, -6.5], mm: 35 }, { t: 3.9, pos: [0.42, 1.5, -2.6], look: [-0.235, 1.152, -6.5], mm: 35 }, { t: 5.4, pos: [-0.226, 1.304, l9z + 0.924], look: [-0.5775, 1.2, l9z], mm: 50 }],   // dolly in to 1 m: the LED 5-6 px, the rail numbers legible
    // Rack focus: over the pull's last 1.2 s the lens opens up, focused on L9's amber LED; the cart falls soft.
    dof: (t) => { const k = Math.max(0, Math.min(1, (t - 4.45) / 1.2)); return { aperture: 0.0016 + k * 0.02, maxblur: 0.006 + k * 0.008 }; },
    focus: (t) => (t >= 4.45 ? ledAt : null),   // the rack lands on the LED itself, not on a moving look point
    update(t, dt) {
      health.visible = Math.floor(t * 2) % 2 === 0;
      nicL.material.color.setHex(t % 2.5 < 0.12 ? 0x7dff9f : 0x0a3015); nicR.material.color.copy(nicL.material.color);
      ledT += dt;
      if (ledT > 1 / 12) { ledT = 0; for (let n = 0; n < LEDS.length / 4; n++) { const i = (r() * LEDS.length) | 0; if (LEDS[i].kind === 'act') ledMesh.setColorAt(i, col.setHex(r() < 0.55 ? 0x34c759 : 0x06200e)); } ledMesh.instanceColor.needsUpdate = true; }
      const open = t > 7 && t < 9.2 ? Math.sin(Math.min(1, (t - 7) / 0.5, (9.2 - t) / 0.5) * Math.PI / 2) : 0;
      farL.position.x = -0.3 - open * 0.55; farR.position.x = 0.3 + open * 0.55;
      pl.update(t, 0.12);
    },
  };
}

// =====================================================================================
// 03 · Wireless: THE ROOF. No neighbouring building: the parapet is the horizon, the sky a gradient.
// =====================================================================================
function roof(env, small) {
  const scene = base(env, 0x10141c, new THREE.FogExp2(0x1a1f2a, 0.012));
  scene.environmentIntensity = 0.08;
  const r = seeded(160);
  const gravel = surface(512, 512, (g, w, h) => { g.fillStyle = '#4b4b4d'; g.fillRect(0, 0, w, h); speckle(g, w, h, 60000, ['#3a3a3c', '#5c5c5f', '#2f2f31', '#6a6a6d', '#444447'], 3, r); }, [18, 18], 4);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), new THREE.MeshStandardMaterial({ ...gravel, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const capMat = std(0x7d8186, 0.4, 0.7), parMat = std(0x3e3f42, 0.9);
  for (const [w, d, x, z] of [[36, 0.3, 0, 18], [36, 0.3, 0, -18], [0.3, 36, 18, 0], [0.3, 36, -18, 0]]) { box(w, 1.1, d, parMat, [x, 0.55, z], scene); box(w + 0.05, 0.05, d + 0.1, capMat, [x, 1.12, z], scene, { cast: false }); }
  // Plant-room bulkhead (x 6..14, z -13..-7) with a propped steel door at x = 9.
  const render = surface(256, 256, (g, w, h) => { g.fillStyle = '#6a6862'; g.fillRect(0, 0, w, h); speckle(g, w, h, 16000, ['#625f5a', '#73716b', '#5a5853'], 2, r); }, [4, 2], 2);
  const bm = std(0xffffff, 0.9, 0, render);
  box(8, 4, 0.25, bm, [10, 2, -13], scene); box(0.25, 4, 6, bm, [6, 2, -10], scene); box(0.25, 4, 6, bm, [14, 2, -10], scene);
  box(8.25, 0.25, 6.25, bm, [10, 4.1, -10], scene);
  box(2.3, 4, 0.25, bm, [7.15, 2, -7], scene); box(4.3, 4, 0.25, bm, [11.85, 2, -7], scene); box(1.4, 1.9, 0.25, bm, [9, 3.05, -7], scene);
  const steel = std(0x5a5e64, 0.45, 0.8);
  const door = box(1.38, 2.05, 0.05, steel, [9.94, 1.03, -6.34], scene); door.rotation.y = -1.22;
  const inner = std(0x8a8880, 0.9);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7.7, 3.9), inner); back.position.set(10, 2, -12.86); scene.add(back);
  const insideFloor = new THREE.Mesh(new THREE.PlaneGeometry(7.7, 5.8), std(0x3b3c3e, 0.8)); insideFloor.rotation.x = -Math.PI / 2; insideFloor.position.set(10, 0.005, -10); insideFloor.receiveShadow = true; scene.add(insideFloor);
  box(1.2, 0.05, 0.1, new THREE.MeshBasicMaterial({ color: K4000 }), [9.5, 3.9, -9.5], scene, { cast: false });
  const stair = new THREE.PointLight(K4000, 4, 7, 2); stair.position.set(9.5, 3.6, -9.5); scene.add(stair);
  spot(K4000, 10, [9, 2.6, -8], [8, 0, -4], 0.6, 0.8, 0, scene);
  // Mast at the origin: ballast frame, galvanised pole, three sector antennas, a dish, coax feeders.
  const galv = std(0x8c9196, 0.5, 0.7);
  box(2.4, 0.3, 2.4, std(0x55575a, 0.8, 0.3), [0, 0.15, 0], scene);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 6, 20), galv); pole.position.y = 3.3; pole.castShadow = true; scene.add(pole);
  const radome = std(0xe8e8e4, 0.6, 0.05);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; const ant = box(0.3, 1.4, 0.12, radome, [Math.cos(a) * 0.45, 5.0, Math.sin(a) * 0.45], scene); ant.rotation.y = -a + Math.PI / 2; const arm = box(0.4, 0.04, 0.04, galv, [Math.cos(a) * 0.22, 5.3, Math.sin(a) * 0.22], scene); arm.rotation.y = -a; }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, 0.9), radome); dish.rotation.set(Math.PI / 2, 0, 0.6); dish.position.set(0.2, 4.2, 0.2); dish.castShadow = true; scene.add(dish);
  const coaxMat = std(0x0c0c0d, 0.6);
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 4.6, 6), coaxMat); c.position.set(0.12 * Math.cos(i), 2.6, 0.12 * Math.sin(i)); scene.add(c); }
  box(0.25, 0.08, 3.5, galv, [0.9, 0.4, 1.8], scene);
  const beacon = redLed(scene, [0, 6.35, 0], 0.07); const beaconP = new THREE.PointLight(RED, 10, 4, 2); beaconP.position.set(0, 6.3, 0); scene.add(beaconP);
  box(0.12, 0.1, 0.12, std(0x222224, 0.5), [0, 6.27, 0], scene);
  // RF compound fence: alpha-tested chain link (casts a lattice shadow), posts, warning sign.
  const chain = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = 'rgba(142,146,150,1)'; g.lineWidth = 2;   // galvanised wire, thin and grey, not a white trellis
    for (let i = -h; i < w * 2; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); } }, { repeat: [3, 2] });
  const fenceMat = new THREE.MeshStandardMaterial({ map: chain, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.9, roughness: 0.5 });
  const fenceDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: chain, alphaTest: 0.5 });
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2, a1 = ((i + 1) / 10) * Math.PI * 2, R = 3.2;
    const x0 = Math.cos(a0) * R, z0 = Math.sin(a0) * R, x1 = Math.cos(a1) * R, z1 = Math.sin(a1) * R, len = Math.hypot(x1 - x0, z1 - z0);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.8), fenceMat); f.position.set((x0 + x1) / 2, 0.9, (z0 + z1) / 2); f.rotation.y = -Math.atan2(z1 - z0, x1 - x0); f.castShadow = true; f.customDepthMaterial = fenceDepth; scene.add(f);
    box(0.05, 1.9, 0.05, galv, [x0, 0.95, z0], scene);
  }
  const sign = canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#f2c94c'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.fillRect(0, 0, w, 44); g.fillStyle = '#f2c94c'; g.font = `700 28px ${SANS}`; g.fillText('CAUTION', 62, 32); g.fillStyle = '#111'; g.font = `700 20px ${SANS}`; g.fillText('RADIO FREQUENCY', 34, 90); g.fillText('FIELDS', 92, 120); });
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), std(0xffffff, 0.6, 0, { map: sign })); sg.position.set(Math.cos(5.5) * 3.24, 1.2, Math.sin(5.5) * 3.24); sg.lookAt(Math.cos(5.5) * 8, 1.2, Math.sin(5.5) * 8); scene.add(sg);
  place(scene, 'utility_box_01', [2.2, 0, 1.0], -0.4, 1.4);
  place(scene, 'exterior_aircon_unit', [-4, 0.32, -10], 0.2, 1.3); place(scene, 'exterior_aircon_unit', [-1.5, 0.32, -10.4], 0.1, 1.3);
  place(scene, 'power_box_01', [6.85, 1.6, -7.5], -Math.PI / 2, 1.3);
  // Listening post just inside the door, out of the rain; the whip antenna sits outside on the door frame.
  // Flight case, shut and used as the table: black ABS, 20 mm aluminium edge extrusions on all twelve edges,
  // eight ball corners, two butterfly latches and a recessed handle. The laptop, the SDR and the fob sit on its lid.
  { const fc = new THREE.Group(); fc.position.set(7.36, 0, -6.07); fc.rotation.y = 0.9; scene.add(fc);
    const W = 0.6, H = 0.5, D = 0.42, e = 0.02;
    box(W - 0.004, H - 0.004, D - 0.004, std(0x1c1c1e, 0.75, 0), [0, H / 2, 0], fc);
    const alu = std(0xb9bcc0, 0.35, 1);
    for (const y of [e / 2, H - e / 2]) { box(W, e, e, alu, [0, y, D / 2 - e / 2], fc); box(W, e, e, alu, [0, y, -D / 2 + e / 2], fc); box(e, e, D, alu, [W / 2 - e / 2, y, 0], fc); box(e, e, D, alu, [-W / 2 + e / 2, y, 0], fc); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(e, H, e, alu, [x * (W / 2 - e / 2), H / 2, z * (D / 2 - e / 2)], fc);
    box(W, 0.012, 0.006, alu, [0, H - 0.09, D / 2 + 0.001], fc);                                  // lid seam valance
    const ball = new THREE.SphereGeometry(0.015, 12, 8), chrome = std(0xd6d8db, 0.2, 1);
    for (const x of [-1, 1]) for (const y of [0.012, H - 0.012]) for (const z of [-1, 1]) { const b = new THREE.Mesh(ball, chrome); b.position.set(x * (W / 2 - 0.004), y, z * (D / 2 - 0.004)); fc.add(b); }
    for (const sx of [-1, 1]) { box(0.07, 0.05, 0.012, chrome, [sx * 0.18, H - 0.09, D / 2 + 0.006], fc); box(0.04, 0.02, 0.006, chrome, [sx * 0.18, H - 0.09, D / 2 + 0.014], fc); }
    box(0.14, 0.04, 0.01, std(0x0c0c0d, 0.5), [0, H * 0.45, D / 2 + 0.003], fc); }
  const evA = evidence('dsss-baseline-below-noise'), evB = evidence('remote-spectrum-fft-peak');
  const wf = screen(1024, 640, (g, w, h, t) => {
    const loop = Math.floor(t / 6) % 3, k = t % 6;
    if (loop === 2) { wf.setBug('EVIDENCE'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); drawImageFit(g, (k < 3 ? evA : evB).image, 10, 10, w - 20, h - 40); return; }
    wf.setBug('SIMULATED');
    g.drawImage(wf.canvas, 0, 0, w, h - 163, 0, 3, w, h - 163);
    const row = g.createImageData(w, 3);
    for (let x = 0; x < w; x++) { let v = 0.18 + r() * 0.2; if (x > 380 && x < 640) v += 0.08; const c = Math.min(255, v * 400); for (let y = 0; y < 3; y++) { const o = (y * w + x) * 4; row.data[o] = c * 0.2; row.data[o + 1] = c * 0.7; row.data[o + 2] = c; row.data[o + 3] = 255; } }
    g.putImageData(row, 0, 0);
    g.fillStyle = '#05080a'; g.fillRect(0, h - 160, w, 160);
    g.strokeStyle = 'rgba(90,200,250,.8)'; g.setLineDash([6, 6]); g.strokeRect(380, 10, 260, h - 180); g.setLineDash([]);
    g.fillStyle = '#5ac8fa'; g.font = `500 22px ${MONO}`; g.fillText('~9 dB below noise', 390, 40);
    const locked = k > 4; g.fillStyle = '#ece7dc'; g.font = `600 34px ${MONO}`;
    g.fillText(locked ? 'CODE ▮▮▮▮▮▮▮▮▮▮' : 'CODE ' + Array.from({ length: 10 }, () => (r() < 0.5 ? '0' : '1')).join(''), 30, h - 96);
    g.fillStyle = locked ? '#30d158' : '#8d96a0'; g.font = `600 28px ${MONO}`; g.fillText(locked ? 'LOCKED · <1 s' : 'searching…', 30, h - 46);
  });
  // A modern laptop on the crates just inside the door, screen toward the room: the DSSS evidence.
  const evMesh = evPanel(new THREE.Group(), 'dsss-baseline-below-noise', 0.29, 0.9);
  modernLaptop(scene, [7.36, 0.52, -6.07], 1.848, evMesh);
  void wf;
  box(0.12, 0.03, 0.08, std(0xb9bdc2, 0.35, 0.9), [7.5, 0.515, -6.3], scene).rotation.y = 0.9;   // palm-sized SDR
  { const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.17, 6), std(0x111111, 0.5)); ant.position.set(7.53, 0.615, -6.27); ant.rotation.z = 0.25; scene.add(ant);
    box(0.032, 0.012, 0.06, std(0x151517, 0.4), [7.24, 0.506, -6.32], scene).rotation.y = 0.4;   // key fob
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0013, 6, 18), std(0xb8bcc0, 0.3, 1)); ring.rotation.x = Math.PI / 2; ring.position.set(7.215, 0.502, -6.36); scene.add(ring); }
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.5, 6), std(0x111111, 0.5)); whip.position.set(8.25, 2.35, -6.85); scene.add(whip);
  place(scene, 'security_light', [7.2, 3.0, -6.86], Math.PI, 1);
  spot(K5000, 220, [7.2, 3.0, -6.6], [0, 0.5, 0], 0.45, 0.4, small ? 1024 : 2048, scene);
  // A floodlight on the far fence post, 2.6 m up, aimed 35° down across the compound toward the door:
  // backlit, the chain link throws its diamond across the gravel in front of the lens.
  { const fp = V(Math.cos(2.52) * 3.2, 2.6, Math.sin(2.52) * 3.2);
    box(0.05, 0.75, 0.05, galv, [fp.x, 2.2, fp.z], scene);
    const head = box(0.16, 0.12, 0.08, std(0x2a2b2d, 0.5, 0.4), [fp.x, fp.y, fp.z], scene); head.lookAt(2.8, 0, -1.9);
    const lensM = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.95, 0.85).multiplyScalar(4) })); lensM.position.copy(fp).add(V(2.8 - fp.x, -fp.y, -1.9 - fp.z).normalize().multiplyScalar(0.045)); lensM.lookAt(2.8, 0, -1.9); scene.add(lensM);
    const fl = spot(K4000, 70, [fp.x, fp.y, fp.z], [2.8, 0, -1.9], 0.62, 0.5, small ? 1024 : 2048, scene); fl.shadow.bias = -0.0005; fl.shadow.normalBias = 0.004; }
  scene.add(new THREE.HemisphereLight(SKY, 0x05070a, 0.25));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vp; void main(){ float h=clamp(vp.y/300.,0.,1.); gl_FragColor=vec4(mix(vec3(.055,.045,.048),vec3(.006,.008,.013),pow(h,.45)),1.); }' }));
  scene.add(dome);
  // The gate's 433 MHz receiver on a fence post facing the door: LED red until the replay at 3.4 s, then green;
  // the latch bolt draws back 3 mm.
  const rx = new THREE.Group(); rx.position.set(Math.cos(5.655) * 3.2, 1.25, Math.sin(5.655) * 3.2); rx.lookAt(9.4, 1.25, -6.65); scene.add(rx);
  box(0.08, 0.12, 0.04, std(0x26282b, 0.55), [0, 0, 0.045], rx);   // charcoal housing: the status LED reads against it, as on real gate receivers
  const rxLed = new THREE.Mesh(new THREE.CircleGeometry(0.003, 16), new THREE.MeshBasicMaterial({ color: RED, toneMapped: false })); rxLed.position.set(0.022, 0.04, 0.066); rx.add(rxLed);
  // A soft halo, so the 6 mm LED reads at the insert's size the way a lit LED does on camera.
  const haloTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const rxHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: RED, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); rxHalo.scale.set(0.024, 0.024, 1); rxHalo.position.set(0.022, 0.04, 0.068); rx.add(rxHalo);
  const bolt = box(0.012, 0.012, 0.05, std(0xb9bcc0, 0.3, 1), [0, -0.09, 0.045], rx); bolt.rotation.x = Math.PI / 2;
  const vTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(220,220,225,.35)'); gr.addColorStop(1, 'rgba(220,220,225,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const vap = []; for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: vTex, transparent: true, depthWrite: false })); s.userData.o = i / 12; scene.add(s); vap.push(s); }
  // Tripod inside the doorway: 200 mm on the beacon, then one continuous zoom-tilt down to the laptop.
  const C = [10.26, 1.2, -7.98];
  const toL = V(9.7 - C[0], 0.62 - C[1], -7.3 - C[2]).normalize(), toM = V(-C[0], 6.35 - C[1], -C[2]).normalize();
  const endLook = V(...C).add(toL.multiplyScalar(0.48).add(toM.multiplyScalar(0.52)).normalize().multiplyScalar(6));
  void C; void endLook;
  return {
    scene, ev: () => rectOf(evMesh),
    // The replay beat as an insert: 110 mm on the receiver through 2.8-4.6 s (red, then green at 3.4), then out to the wide.
    pull: [{ t: 2.8, pos: [9.4, 1.15, -6.65], look: [rx.position.x, 1.29, rx.position.z], mm: 110 }, { t: 4.6, pos: [9.4, 1.15, -6.65], look: [rx.position.x, 1.29, rx.position.z], mm: 110 }, { t: 6.0, pos: [9.4, 1.15, -6.65], look: [0, 0.45, 0], mm: 20 }],
    // Out of the insert the lens stops down: the flight case in the foreground and the fence both hold focus.
    dof: (t) => { const k = Math.max(0, Math.min(1, (t - 4.85) / 1.4)); return { aperture: 0.0016 - k * 0.0012, maxblur: 0.006 - k * 0.003 }; },
    update(t, dt) {
      const on = t % 2 < 0.9; beacon.visible = on; beaconP.intensity = on ? 10 : 0;
      const open = t >= 3.4 && t < 7.4; rxLed.material.color.setHex(open ? 0x34c759 : RED); rxHalo.material.color.setHex(open ? 0x34c759 : RED); bolt.position.y = -0.09 - (open ? 0.003 : 0);
      vap.forEach((s) => { const u = (t * 0.12 + s.userData.o) % 1; s.position.set(12.5 + u * 1.2, 4.3 + u * 3, -11 + u * 0.5); s.scale.setScalar(0.4 + u * 1.6); s.material.opacity = 0.35 * (1 - u); });
    },
  };
}

// =====================================================================================
// 04 · Hardening: THE CAGE, colo Cage 3. Opens on the card reader's steady red (locked) LED.
// =====================================================================================
function cage(env, small) {
  const scene = base(env, 0x050607, new THREE.Fog(0x07090b, 6, 20));
  const r = seeded(3);
  const tiles = surface(512, 512, (g, w, h) => { g.fillStyle = '#8b8f94'; g.fillRect(0, 0, w, h); speckle(g, w, h, 24000, ['#83878c', '#959a9f', '#7c8085', '#a0a4a8'], 2, r); g.strokeStyle = '#5d6166'; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, [23, 17], 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), std(0xffffff, 0.55, 0.05, tiles)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const tape = canvasTex(256, 16, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = '#e8c21c'; g.fillRect(x, 0, 16, h); g.fillStyle = '#111'; g.fillRect(x + 16, 0, 16, h); } }, { repeat: [20, 1] });
  for (const z of [2.3, -2.3]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.06), new THREE.MeshStandardMaterial({ map: tape, roughness: 0.6 })); t.rotation.x = -Math.PI / 2; t.position.set(0, 0.002, z); scene.add(t); }
  const wallM = std(0x24262a, 0.9);
  box(14, 3.4, 0.1, wallM, [0, 1.7, -5], scene); box(0.1, 3.4, 10, wallM, [-7, 1.7, 0], scene); box(0.1, 3.4, 10, wallM, [7, 1.7, 0], scene);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), std(0x18191c, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.4; scene.add(ceil);
  const mesh = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = '#3a3d42'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.closePath(); g.stroke(); }, { repeat: [24, 18] });
  const meshMat = new THREE.MeshStandardMaterial({ map: mesh, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.55 });
  const meshDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mesh, alphaTest: 0.5 });
  const post = std(0x2a2d32, 0.5, 0.6);
  function cageAt(cx, cz, withDoor) {
    const walls = [[3, 0, -1.8, 0], [3.6, -1.5, 0, Math.PI / 2], [3.6, 1.5, 0, Math.PI / 2], withDoor ? [1.9, -0.55, 1.8, 0] : [3, 0, 1.8, 0]];
    for (const [w, x, z, ry] of walls) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), meshMat); m.position.set(cx + x, 1.3, cz + z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = meshDepth; scene.add(m); }
    for (const [x, z] of [[-1.5, -1.8], [1.5, -1.8], [-1.5, 1.8], [1.5, 1.8], [0.4, 1.8]]) box(0.06, 2.7, 0.06, post, [cx + x, 1.35, cz + z], scene);
  }
  cageAt(0, 0, true); cageAt(-4, -0.5, false); cageAt(4, -0.5, false);
  const cdoor = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 2.5), meshMat); cdoor.position.set(0.95, 1.3, 1.8); cdoor.castShadow = true; cdoor.customDepthMaterial = meshDepth; scene.add(cdoor);
  box(1.1, 0.04, 0.04, post, [0.95, 2.56, 1.8], scene); box(1.1, 0.04, 0.04, post, [0.95, 0.06, 1.8], scene);
  // Card reader on the door post: steady red = locked. Never blinks, never reacts to software.
  box(0.05, 0.09, 0.02, std(0x111214, 0.4), [0.4, 1.2, 1.84], scene);
  redLed(scene, [0.4, 1.225, 1.852], 0.003);
  const readerP = new THREE.PointLight(RED, 0.1, 0.4, 2); readerP.position.set(0.4, 1.23, 1.9); scene.add(readerP);
  // Rack R01: glass door, locked handle, red tamper seal, KVM drawer pulled out; server label ledger-01.
  const rackX = 0.2, rackZ = -0.1, front = rackZ + 0.55;
  box(0.6, 2.0, 1.1, std(0x15171a, 0.5, 0.4), [rackX, 1.0, rackZ], scene);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.95), std(0xffffff, 0.55, 0.3, { map: rackFace(1, r) })); face.position.set(rackX, 1.0, front + 0.002); face.receiveShadow = true; scene.add(face);
  const rg = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.0), new THREE.MeshStandardMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.3, depthWrite: false })); rg.position.set(rackX, 1.0, front + 0.03); rg.material.metalness = 0; rg.material.roughness = 0.3; scene.add(rg);
  box(0.02, 0.16, 0.03, std(0xaaaaaa, 0.3, 0.9), [rackX + 0.26, 1.45, front + 0.045], scene);
  box(0.012, 0.08, 0.002, std(0xc81e1e, 0.5), [rackX + 0.3, 1.45, front + 0.032], scene, { cast: false });
  const label = canvasTex(256, 48, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = `600 26px ${MONO}`; g.fillText('ledger-01', 40, 34); });
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.022), new THREE.MeshStandardMaterial({ map: label })); lb.position.set(rackX - 0.12, 0.95, front + 0.004); scene.add(lb);
  const rackLabel = canvasTex(256, 48, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f2ec'; g.font = `600 24px ${MONO}`; g.fillText('CAGE 3 · R01', 34, 33); });
  const rl = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.038), new THREE.MeshStandardMaterial({ map: rackLabel })); rl.position.set(rackX, 1.97, front + 0.004); scene.add(rl);
  box(0.6, 2.0, 1.1, std(0x101113, 0.5, 0.4), [-0.6, 1.0, rackZ], scene);
  box(0.48, 0.02, 0.42, std(0x1a1c1f, 0.4, 0.6), [rackX, 1.1, front + 0.2], scene);
  const ev = ['nmap-syn-scan', 'containers-running-and-ping-by-name'].map(evidence);
  const LOG = ['Invalid user admin from 203.0.113.47 port 52114', 'Connection closed by invalid user admin 203.0.113.47 port 52114 [preauth]', 'Connection closed by authenticating user root 203.0.113.52 port 40918 [preauth]', 'Invalid user oracle from 198.51.100.23 port 33702', 'Connection closed by invalid user oracle 198.51.100.23 port 33702 [preauth]', 'Disconnected from authenticating user root 203.0.113.88 port 51022 [preauth]'];
  const kvm = screen(1024, 640, (g, w, h, t) => {
    g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h);
    g.font = `500 15px ${MONO}`; g.fillStyle = '#9cffbf'; g.fillText('analyst@ledger-01:~$ sudo tail -f /var/log/auth.log', 16, 28);
    const n = Math.floor(t * 4), loop = Math.floor(n / 18);
    for (let i = 0; i < 26; i++) {
      const k = n - 25 + i; if (k < 0) continue; const s = 2 + (k % 58), pid = 2211 + k * 3;
      const accept = k % 18 === 17 && loop % 3 === 2;
      g.fillStyle = accept ? '#30d158' : '#ff8a80';
      const line = accept ? `Dec 18 21:47:${String(s).padStart(2, '0')} ledger-01 sshd[${pid}]: Accepted publickey for analyst from 10.0.2.15 port 50122 ssh2: ED25519 SHA256:▮▮▮▮▮▮` : `Dec 18 21:47:${String(s).padStart(2, '0')} ledger-01 sshd[${pid}]: ${LOG[k % LOG.length]}`;
      g.fillText(line.slice(0, 112), 16, 56 + i * 21);
    }
  });
  const kvm2 = screen(640, 400, (g, w, h, t) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); drawImageFit(g, ev[Math.floor(t / 5) % 2].image, 8, 8, w - 16, h - 40); }, 'EVIDENCE');
  const scrG = new THREE.Group(); scrG.position.set(rackX, 1.27, front + 0.12); scrG.rotation.x = -0.15; scene.add(scrG);
  const evMesh = evPanel(scrG, 'nmap-syn-scan', 0.38, 0.85); evMesh.position.z = 0.001;
  box(0.42, 0.29, 0.012, std(0x0b0b0c, 0.4, 0.5), [0, 0, -0.007], scrG);
  const scr2 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), kvm.mat); scr2.position.set(rackX + 0.08, 1.115, front + 0.33); scr2.rotation.x = -Math.PI / 2 + 0.25; scene.add(scr2);
  const kvmP = new THREE.PointLight(K6500, 0.4, 1.5, 2); kvmP.position.set(rackX, 1.3, front + 0.3); scene.add(kvmP);
  place(scene, 'plastic_monobloc_chair_01', [0.55, 0, 1.0], -2.6, 1);
  place(scene, 'metal_toolbox', [-0.9, 0, 1.2], 0.5, 1);
  place(scene, 'cardboard_box_01', [-1.1, 0, -1.3], 0.2, 0.9);
  place(scene, 'korean_fire_extinguisher_01', [2.1, 0, 2.0], -0.6, 1);
  // 12 troffers in 3 motion zones; the cage's zone clicks on at 2.0 s (a 40 ms ramp) and its key light casts the mesh shadow.
  const trofMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const trofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.03, 0.6), trofMat, 12);
  const zones = [], tm = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 12; i++) { tm.makeTranslation(-4.5 + (i % 4) * 3, 3.38, 2.5 - Math.floor(i / 4) * 3); trofs.setMatrixAt(i, tm); trofs.setColorAt(i, col.setHex(0x111111)); zones.push(Math.floor(i / 4)); }
  scene.add(trofs);
  const fill = [0, 1, 2].map((zz) => { const l = new THREE.PointLight(K4000, 0, 9, 2); l.position.set(0, 3.1, 2.5 - zz * 3); scene.add(l); return l; });
  // Key light under the aisle-zone troffer outside the cage front: it shines through the mesh, so the diamond lands on the rack.
  const key = spot(K4000, 0, [-0.5, 3.3, 2.5], [0.2, 0.9, 0.45], 0.5, 0.35, small ? 1024 : 2048, scene); key.shadow.normalBias = 0.004; key.shadow.bias = -0.0004;
  scene.add(new THREE.HemisphereLight(0x8a96a0, 0x050505, 0.08));
  void kvm2;
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [1.25, 1.62, 1.62], look: [0.15, 1.15, 0.15], mm: 28 }],
    update(t) {
      const u = Math.min(1, Math.max(0, (t - 2.0) / 0.04));
      for (let zz = 0; zz < 3; zz++) {
        const lv = zz <= 1 ? u : 0; fill[zz].intensity = (zz === 0 ? 1.2 : 2.4) * lv;   // the aisle zone you walked through and the cage's zone
        for (let i = 0; i < 12; i++) if (zones[i] === zz) trofs.setColorAt(i, col.setHex(K4000).multiplyScalar(0.07 + 0.93 * lv));
      }
      trofs.instanceColor.needsUpdate = true;
      key.intensity = 48 * u;
      kvm.update(t, 0.12);
    },
  };
}

// =====================================================================================
// 05 · Regulatory: THE CHAMBERS after hours (film_script_v7). Opens on the sealed envelope, clipped to the response
// file; the red is the file tape. No screens: the evidence here is paper, and the paper stays private.
// =====================================================================================
function rod(a, b, r, mat, parent) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); parent.add(m); return m;
}
// Spine canvases: a bare act (title only, read top to bottom) and a law report (gilt bars, an illegible label).
function spineTex(title) {
  return canvasTex(192, 1024, (g, w, h) => {
    g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
    g.save(); g.translate(w / 2 + 2, 70); g.rotate(Math.PI / 2); g.fillStyle = '#111'; g.font = `600 44px ${SANS}`; g.textBaseline = 'middle'; g.fillText(title, 0, 0); g.restore();
  });
}
function reportSpine(r) {
  return canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2e2a8'; for (const y of [0.1, 0.13, 0.86, 0.89]) g.fillRect(4, y * h, w - 8, 3);
    g.fillStyle = '#5a5a5a'; g.fillRect(8, 0.3 * h, w - 16, 0.22 * h);
    g.strokeStyle = '#e6d6a0'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); const y = 0.33 * h + i * 12; g.moveTo(14, y); for (let x = 14; x < w - 14; x += 6) g.lineTo(x, y + (r() - 0.5) * 4); g.stroke(); }
  });
}
function scribble(g, x, y, len, r) {
  g.beginPath(); g.moveTo(x, y); let cx = x;
  while (cx < x + len) { const s = 10 + r() * 22; g.bezierCurveTo(cx + s * 0.3, y - 6 - r() * 8, cx + s * 0.7, y + 4 + r() * 6, cx + s, y + (r() - 0.5) * 3); cx += s; if (r() < 0.12) { cx += 10; g.moveTo(cx, y); } }
  g.stroke();
}
function chambers(env, small, shared) {
  const scene = base(env, 0x050607, new THREE.Fog(0x0a0b0d, 8, 20)); scene.environmentIntensity = 0.07;
  const r = seeded(505), DESK = 0.766;
  // Room: terrazzo, distempered walls, a window in the +x wall.
  const terrazzo = surface(512, 512, (g, w, h) => { g.fillStyle = '#b9b2a3'; g.fillRect(0, 0, w, h); speckle(g, w, h, 26000, ['#8a8174', '#d8d2c6', '#6f6a60', '#a39a8b'], 3, r); }, [6, 7], 0.8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2), std(0xffffff, 0.35, 0, terrazzo)); floor.rotation.x = -Math.PI / 2; floor.position.z = -0.5; floor.receiveShadow = true; scene.add(floor);
  const wallM = std(0xd6cfbf, 0.95), skirt = std(0x8f877a, 0.8);
  box(0.1, 3, 4.2, wallM, [-1.85, 1.5, -0.5], scene); box(3.8, 3, 0.1, wallM, [0, 1.5, -2.65], scene); box(3.8, 3, 0.1, wallM, [0, 1.5, 1.65], scene);
  // +x wall around the window opening (z -2.2..-1.0, y 0.9..2.1)
  box(0.1, 3, 0.4, wallM, [1.85, 1.5, -2.4], scene); box(0.1, 3, 2.6, wallM, [1.85, 1.5, 0.3], scene);
  box(0.1, 0.9, 1.2, wallM, [1.85, 0.45, -1.6], scene); box(0.1, 0.9, 1.2, wallM, [1.85, 2.55, -1.6], scene);
  box(0.02, 0.1, 4.2, skirt, [-1.79, 0.05, -0.5], scene); box(3.6, 0.1, 0.02, skirt, [0, 0.05, -2.59], scene);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2), std(0xe4e0d6, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3, -0.5); scene.add(ceil);
  // Desk: teak top under a float-glass sheet, two pedestals, a modesty panel.
  const teak = surface(1024, 256, (g, w, h) => { g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 220; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '30,16,8' : '110,70,40'},${0.08 + r() * 0.15})`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 10 - 5, w * 0.7, y + r() * 10 - 5, w, y + r() * 6 - 3); g.stroke(); } }, null, 1.2);
  const teakM = std(0xffffff, 0.5, 0, teak);
  box(1.5, 0.04, 0.75, teakM, [0, 0.743, 0], scene);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.006, 0.75), new THREE.MeshStandardMaterial({ color: 0xdfeae4, transparent: true, opacity: 0.14, roughness: 0.05, depthWrite: false })); glass.position.set(0, DESK - 0.003, 0); scene.add(glass);
  const edgeM = std(0x5f8f7a, 0.1); box(1.5, 0.006, 0.006, edgeM, [0, DESK - 0.003, 0.372], scene, { cast: false }); box(1.5, 0.006, 0.006, edgeM, [0, DESK - 0.003, -0.372], scene, { cast: false });
  box(0.006, 0.006, 0.75, edgeM, [0.747, DESK - 0.003, 0], scene, { cast: false }); box(0.006, 0.006, 0.75, edgeM, [-0.747, DESK - 0.003, 0], scene, { cast: false });
  for (const x of [-0.55, 0.55]) box(0.4, 0.72, 0.7, teakM, [x, 0.36, 0], scene);
  box(0.7, 0.5, 0.02, teakM, [0, 0.47, -0.34], scene);
  // Statute row: the two bare acts, then four law reports, between steel L bookends. Spines face the advocate (+z).
  const cream = std(0xe8e0cc, 0.8), pages = std(0xece6d6, 0.9), gT = reportSpine(r);
  [['SALES TAX ACT, 1990', 0.245], ['INCOME TAX ORDINANCE, 2001', 0.245]].forEach(([t, hgt], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.045, hgt, 0.16), [cream, cream, pages, cream, new THREE.MeshStandardMaterial({ map: spineTex(t), roughness: 0.7 }), cream]);
    m.position.set(-0.5375 + i * 0.045, DESK + hgt / 2, -0.18); m.castShadow = m.receiveShadow = true; scene.add(m);
  });
  [0x161616, 0x1f3a2c, 0x1c2740, 0x8a6a45].forEach((c, i) => {
    const cl = std(c, 0.75), m = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.16), [cl, cl, pages, cl, new THREE.MeshStandardMaterial({ map: gT, color: c, roughness: 0.6 }), cl]);
    m.position.set(-0.4475 + i * 0.045, DESK + 0.14, -0.18); m.castShadow = m.receiveShadow = true; scene.add(m);
  });
  const steelM = std(0x3a3c40, 0.4, 0.6);
  for (const x of [-0.575, -0.275]) { box(0.004, 0.16, 0.1, steelM, [x, DESK + 0.08, -0.18], scene); box(0.04, 0.004, 0.1, steelM, [x + (x < -0.4 ? -0.02 : 0.02), DESK + 0.002, -0.18], scene); }
  // The response file, leaning 8° back on the law reports: buff card cover, five tabs, the envelope clipped to its head.
  const file = new THREE.Group(); file.position.set(-0.345, DESK, -0.027); file.rotation.x = -0.1396; scene.add(file);
  const buff = std(0xc9b58a, 0.85);
  const edgeT = canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#ece6d6'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,90,90,.35)'; for (let x = 0; x < w; x += 3) g.fillRect(x, 0, 1, h); });
  const edgeM2 = new THREE.MeshStandardMaterial({ map: edgeT, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.297, 0.035), [edgeM2, buff, pages, pages, buff, buff]); body.position.set(0, 0.1485, -0.0175); body.castShadow = body.receiveShadow = true; file.add(body);
  ['Exhibit index', 's. 33', 's. 34', 'ITO 2001', 'Chain of custody'].forEach((t, i) => {
    const col = ['#d9c69a', '#b9bcbf', '#c8dcc0', '#c4d4e6', '#f2f0ea'][i];
    const tt = canvasTex(128, 240, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.save(); g.translate(w * 0.62, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#1a1a1a'; g.font = `500 21px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); });
    const tab = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.03), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.8, side: THREE.DoubleSide }));
    tab.position.set(0.113, 0.03 + i * 0.055, -0.003); file.add(tab);
  });
  const envM = new THREE.Mesh(new THREE.PlaneGeometry(0.229, 0.162), new THREE.MeshStandardMaterial({ map: shared.envelope, roughness: 0.9 }));
  envM.position.set(0, 0.216, 0.002); envM.castShadow = envM.receiveShadow = true; file.add(envM);
  const clip = shared.clip(); clip.position.set(0, 0.297, -0.002); file.add(clip);
  const evWin = new THREE.Object3D(); evWin.position.set(0, 0.219, 0.0021); evWin.userData.rect = [0.1832, 0.1296]; file.add(evWin);
  // Red cotton file tape, tied once around at 105 mm, a bow and two tails that lift in the fan's draught.
  const tapeM = std(0xb01e22, 0.85);
  box(0.2112, 0.012, 0.0006, tapeM, [0, 0.105, 0.0003], file); box(0.2112, 0.012, 0.0006, tapeM, [0, 0.105, -0.0353], file);
  for (const sx of [-1, 1]) box(0.0006, 0.012, 0.0356, tapeM, [sx * 0.1053, 0.105, -0.0175], file);
  const bow = new THREE.Group(); bow.position.set(0.03, 0.105, 0.001); file.add(bow);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 6, 20), tapeM); l.scale.set(1, 0.55, 0.25); l.position.set(sx * 0.016, 0.003, 0.002); l.rotation.z = sx * 0.3; l.castShadow = true; bow.add(l); }
  box(0.016, 0.014, 0.006, tapeM, [0, 0, 0.003], bow);
  const tail = (len, x, rz) => { const p = new THREE.Group(); p.position.set(x, -0.004, 0.004); p.rotation.z = rz; bow.add(p); box(0.012, len, 0.0006, tapeM, [0, -len / 2, 0], p); return p; };
  const tailA = tail(0.07, -0.004, 0.2), tailB = tail(0.085, 0.005, -0.15);
  // The custody register, open: a header, four column heads, rows of unreadable pen.
  const reg = new THREE.Group(); reg.position.set(0.22, DESK + 0.001, 0.02); reg.rotation.y = -0.12; scene.add(reg);
  const regT = canvasTex(1680, 1200, (g, w, h) => {
    g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h);
    const gut = g.createLinearGradient(w / 2 - 60, 0, w / 2 + 60, 0); gut.addColorStop(0, 'rgba(0,0,0,0)'); gut.addColorStop(0.5, 'rgba(0,0,0,.22)'); gut.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gut; g.fillRect(w / 2 - 60, 0, 120, h);
    g.strokeStyle = 'rgba(70,110,170,.35)'; g.lineWidth = 2; for (let y = 160; y < h - 40; y += 52) { g.beginPath(); g.moveTo(40, y); g.lineTo(w / 2 - 30, y); g.moveTo(w / 2 + 30, y); g.lineTo(w - 40, y); g.stroke(); }
    g.fillStyle = '#1b1b1d'; g.font = `600 44px ${MONO}`; g.fillText('Chain of custody', 60, 80);
    g.font = `500 26px ${MONO}`; [['Item', 60], ['Received', 250], ['Handed to', 470], ['Initials', 690]].forEach(([t, x]) => g.fillText(t, x, 140));
    g.strokeStyle = '#1d2540'; g.lineWidth = 2.2;
    for (let i = 0; i < 18; i++) { const y = 200 + i * 52; scribble(g, 60, y, 140 + r() * 40, r); scribble(g, 250, y, 150 + r() * 40, r); scribble(g, 470, y, 150 + r() * 40, r); scribble(g, 700, y, 50, r); }
    for (let i = 0; i < 9; i++) { const y = 200 + i * 52, x = w / 2 + 60; scribble(g, x, y, 150, r); scribble(g, x + 190, y, 160, r); scribble(g, x + 410, y, 160, r); scribble(g, x + 640, y, 50, r); }
  });
  const regM = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshStandardMaterial({ map: regT, roughness: 0.85 })); regM.rotation.x = -Math.PI / 2; regM.receiveShadow = true; reg.add(regM);
  box(0.43, 0.008, 0.31, std(0x2a2420, 0.7), [0, -0.0045, 0], reg);
  const cT = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#efe9da'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,110,170,.35)'; g.lineWidth = 2; for (let y = 16; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w - 10, y); g.stroke(); } });
  const cGeo = new THREE.PlaneGeometry(0.06, 0.06, 4, 4); cGeo.rotateX(-Math.PI / 2);
  const cBase = cGeo.attributes.position.array.slice();
  const corner = new THREE.Mesh(cGeo, new THREE.MeshStandardMaterial({ map: cT, roughness: 0.85, side: THREE.DoubleSide })); corner.position.set(0.18, 0.0006, -0.12); corner.castShadow = true; reg.add(corner);
  const lift = (a) => { const p = cGeo.attributes.position; for (let i = 0; i < p.count; i++) { const u = cBase[i * 3], v = cBase[i * 3 + 2], s = (u - v) / 0.12 + 0.5; p.setY(i, s > 0.5 ? a * ((s - 0.5) / 0.5) ** 2 : 0); } p.needsUpdate = true; cGeo.computeVertexNormals(); };
  { const pen = new THREE.Group(); pen.position.set(0.012, 0.005, 0.03); pen.rotation.y = 0.35; reg.add(pen);
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 6), std(0xf2f2ee, 0.4)); b2.rotation.x = Math.PI / 2; b2.castShadow = true; pen.add(b2);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.045, 6), std(0x1f3c8a, 0.4)); cap.rotation.x = Math.PI / 2; cap.position.z = -0.05; pen.add(cap); }
  // Tea, finished: a cup and saucer, a dry ring inside.
  { const por = std(0xf4f2ee, 0.25);
    const sau = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.008, 28), por); sau.position.set(0.5, DESK + 0.004, 0.2); sau.castShadow = sau.receiveShadow = true; scene.add(sau);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.065, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.25, side: THREE.DoubleSide })); cup.position.set(0.5, DESK + 0.0405, 0.2); cup.castShadow = true; scene.add(cup);
    const ringT = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(107,74,42,.7)'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); g.stroke(); });
    const fl = new THREE.Mesh(new THREE.CircleGeometry(0.032, 28), new THREE.MeshStandardMaterial({ map: ringT, roughness: 0.3 })); fl.rotation.x = -Math.PI / 2; fl.position.set(0.5, DESK + 0.0085, 0.2); scene.add(fl); }
  // The lamp: black steel, an open shade, a 3000K bulb. It is the key light and casts nothing itself.
  const HEAD = V(-0.47, 1.195, 0.08), AIM = V(-0.33, 0.9, -0.06), dir = AIM.clone().sub(HEAD).normalize();
  { const blk = std(0x111214, 0.4, 0.6), lamp = new THREE.Group(); scene.add(lamp);
    const bs = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 28), blk); bs.position.set(-0.66, DESK + 0.0125, 0.12); lamp.add(bs);
    rod(V(-0.66, 0.79, 0.12), V(-0.62, 1.13, 0.05), 0.006, blk, lamp); rod(V(-0.62, 1.13, 0.05), HEAD, 0.006, blk, lamp);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), dir);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.075, 0.12, 28, 1, true), blk); outer.quaternion.copy(q); outer.position.copy(HEAD).addScaledVector(dir, 0.06); lamp.add(outer);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0745, 0.12, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.8, side: THREE.BackSide })); inner.quaternion.copy(q); inner.position.copy(outer.position); lamp.add(inner);
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(K3000).multiplyScalar(2.5), toneMapped: false })); bulb.position.copy(HEAD).addScaledVector(dir, 0.09); bulb.lookAt(AIM); lamp.add(bulb);
    lamp.traverse((m) => { if (m.isMesh) m.castShadow = false; }); }
  const key = spot(K3000, 0.36, HEAD.toArray(), AIM.toArray(), 0.62, 0.55, small ? 1024 : 2048, scene); key.shadow.normalBias = 0.004; key.shadow.camera.near = 0.05;
  { const b = new THREE.PointLight(K3000, 0.06, 1.2, 2); b.position.set(-0.3, 0.8, 0.12); scene.add(b); }
  // Furniture: the advocate's chair pushed back and empty, two visitor chairs, a carton of records.
  place(scene, 'modern_arm_chair_01', [0.3, 0, 0.8], Math.PI + 0.35, 1);
  place(scene, 'plastic_monobloc_chair_01', [-0.35, 0, -0.8], 0.15, 1);
  place(scene, 'plastic_monobloc_chair_01', [0.4, 0, -0.95], -0.25, 1);
  place(scene, 'cardboard_box_01', [-1.05, 0, 0.3], 0.3, 0.8);
  // The law-report wall on -x: a teak carcass, six shelves, about 300 volumes, spines toward the room. No maroon.
  { const cz = -1.1, cx = -1.59;
    box(0.02, 2.3, 2.4, teakM, [-1.79, 1.15, cz], scene); for (const z of [-2.3, 0.1]) box(0.32, 2.3, 0.025, teakM, [cx, 1.15, z], scene);
    box(0.32, 0.025, 2.4, teakM, [cx, 2.3, cz], scene);
    const shelves = [0.08, 0.45, 0.82, 1.19, 1.56, 1.93]; for (const y of shelves) box(0.32, 0.025, 2.4, teakM, [cx, y, cz], scene);
    const cells = []; for (const y of shelves) { let z = -2.28; while (z < 0.06) { const w = 0.035 + r() * 0.025, h = 0.25 + r() * 0.04; if (z + w > 0.08) break; cells.push([y + 0.0125 + h / 2, z + w / 2, w, h]); z += w + (r() < 0.04 ? 0.03 : 0.001); } }
    const sideM = std(0xffffff, 0.75), spineM = new THREE.MeshStandardMaterial({ map: gT, roughness: 0.6 });
    const vols = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), [spineM, sideM, sideM, sideM, sideM, sideM], cells.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), cols = [0x161616, 0x1f3a2c, 0x1c2740, 0x8a6a45, 0x55585c];
    cells.forEach(([y, z, w, h], i) => { m4.compose(V(-1.43 - 0.095, y, z), q, V(0.17, h, w)); vols.setMatrixAt(i, m4); vols.setColorAt(i, col.setHex(cols[(r() * cols.length) | 0])); });
    vols.castShadow = vols.receiveShadow = true; scene.add(vols);
    box(0.06, 0.04, 1.22, std(0xf2f2f2, 0.6), [-1.76, 2.45, cz], scene, { cast: false });   // a 4-ft tube batten, off
  }
  // The steel almirah on the -z wall, enamel green-grey; the door to the corridor, closed.
  { const en = std(0x6d7a72, 0.45, 0.25);
    box(0.91, 1.83, 0.48, en, [-0.75, 0.915, -2.36], scene);
    box(0.004, 1.7, 0.002, std(0x2a2f2c, 0.6), [-0.75, 0.93, -2.119], scene, { cast: false });
    box(0.012, 0.16, 0.02, std(0xc8ccd0, 0.2, 1), [-0.72, 1.0, -2.11], scene);
    const esc = new THREE.Mesh(new THREE.CircleGeometry(0.012, 16), std(0xb8a060, 0.3, 1)); esc.position.set(-0.78, 1.0, -2.118); scene.add(esc);
    box(0.9, 2.1, 0.04, std(0x5a3a22, 0.55), [1.2, 1.05, -2.58], scene); box(0.1, 0.015, 0.03, std(0xb8a060, 0.3, 1), [0.86, 1.0, -2.545], scene); }
  // Pedestal fan, off-white, oscillating toward the desk: a blur disc, never discrete blades (no strobing).
  const YAW_DESK = -0.293, fan = new THREE.Group(); fan.position.set(0.25, 0, -2.05); scene.add(fan);
  const fanHead = new THREE.Group(); fanHead.position.y = 1.15; fan.add(fanHead);
  let blades;
  { const pl = std(0xe9e6dc, 0.45);
    const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 28), pl); fb.position.y = 0.02; fb.castShadow = true; fan.add(fb);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 10), pl); pole.position.y = 0.565; pole.castShadow = true; fan.add(pole);
    const mot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.14, 20), pl); mot.rotation.x = Math.PI / 2; mot.position.z = -0.06; mot.castShadow = true; fanHead.add(mot);
    const wireT = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#e9e6dc'; g.lineWidth = 2.5; for (let rr = 18; rr < 128; rr += 11) { g.beginPath(); g.arc(128, 128, rr, 0, Math.PI * 2); g.stroke(); } for (let a = 0; a < 24; a++) { g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a / 24 * Math.PI * 2) * 126, 128 + Math.sin(a / 24 * Math.PI * 2) * 126); g.stroke(); } });
    const gM = new THREE.MeshStandardMaterial({ map: wireT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 }), gD = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: wireT, alphaTest: 0.5 });
    for (const z of [0.04, 0.12]) { const gd = new THREE.Mesh(new THREE.CircleGeometry(0.21, 32), gM); gd.position.z = z; gd.castShadow = true; gd.customDepthMaterial = gD; fanHead.add(gd); }
    const blurT = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let a = 0; a < 3; a++) { const a0 = a / 3 * Math.PI * 2; const gr = g.createConicGradient ? g.createConicGradient(a0, 128, 128) : null; if (gr) { gr.addColorStop(0, 'rgba(200,205,210,.9)'); gr.addColorStop(0.2, 'rgba(200,205,210,0)'); gr.addColorStop(1, 'rgba(200,205,210,0)'); g.fillStyle = gr; } else g.fillStyle = 'rgba(200,205,210,.3)'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill(); } });
    blades = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), new THREE.MeshBasicMaterial({ map: blurT, transparent: true, opacity: 0.35, depthWrite: false })); blades.position.z = 0.08; fanHead.add(blades); }
  // The window: white enamel frame, a steel grille (its shadow is the night's), the lane's sodium haze beyond.
  { const wh = std(0xeeeeea, 0.4);
    box(0.06, 0.05, 1.2, wh, [1.8, 0.925, -1.6], scene); box(0.06, 0.05, 1.2, wh, [1.8, 2.075, -1.6], scene); box(0.06, 1.2, 0.05, wh, [1.8, 1.5, -2.175], scene); box(0.06, 1.2, 0.05, wh, [1.8, 1.5, -1.025], scene); box(0.04, 1.2, 0.03, wh, [1.8, 1.5, -1.6], scene);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0x9fb0b8, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false })); gl.rotation.y = -Math.PI / 2; gl.position.set(1.81, 1.5, -1.6); scene.add(gl);
    const grT = canvasTex(512, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#26282a'; for (let x = 0; x < w; x += w / 12) g.fillRect(x, 0, 6, h); for (const y of [h / 3, 2 * h / 3]) g.fillRect(0, y, w, 8); g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); });
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshStandardMaterial({ map: grT, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }));
    grille.rotation.y = -Math.PI / 2; grille.position.set(1.76, 1.5, -1.6); grille.castShadow = true; grille.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: grT, alphaTest: 0.5 }); scene.add(grille);
    const sky = canvasTex(4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1018'); gr.addColorStop(0.6, '#141418'); gr.addColorStop(1, '#3a2610'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: sky, fog: false })); bd.rotation.y = -Math.PI / 2; bd.position.set(4, 1.5, -1.6); scene.add(bd); }
  // The lane's high-pressure sodium lantern, through the grille onto the far wall (desktop shadows only).
  { const s = spot(0xff9a3c, 40, [5, 4.2, 0.4], [0.35, 0.7, -2.6], 0.18, 0.35, small ? 0 : 1024, scene); if (!small) { s.shadow.camera.near = 2; s.shadow.normalBias = 0.01; } }
  scene.add(new THREE.HemisphereLight(0x1a2233, 0x000000, 0.05));
  const FOCUS = new THREE.Vector3(); evWin.updateWorldMatrix(true, false); evWin.getWorldPosition(FOCUS);
  return {
    scene, ev: () => rectOf(evWin),
    // One continuous dolly-and-boom off the envelope, ending just behind the advocate's empty chair (v7 §4).
    pull: [{ t: 3.35, pos: [0.62, 1.48, 1.25], look: [-0.71, 0.9, -0.25], mm: 32 }],
    focus: () => FOCUS,
    dof: (t) => { const k = Math.max(0, Math.min(1, (t - 2.4) / 1.2)); return { aperture: 0.0016 + k * 0.0006, maxblur: 0.006 + k * 0.002 }; },
    update(t, dt) {
      const yaw = YAW_DESK + 0.7 * Math.sin((2 * Math.PI * (t - 3)) / 12);
      fanHead.rotation.y = yaw; blades.rotation.z = t * 2.0;
      const s = dt === 0 ? 0 : Math.pow(Math.max(0, Math.cos(yaw - YAW_DESK)), 6);
      tailA.rotation.x = 0.06 + 0.1 * s * Math.sin(2 * Math.PI * 1.3 * t);
      tailB.rotation.x = 0.04 + 0.12 * s * Math.sin(2 * Math.PI * 1.3 * t + 1.1);
      lift(0.004 + 0.01 * s * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.9 * t)));
    },
  };
}

export const WORLD_INFO = {
  risk: { eyebrow: '01 · Risk', title: 'The room that decides.', lines: ['$1.996M exposure, modelled. $356.9K cut for $18K a year.'], href: 'https://github.com/mirzaworld/grc-risk-advisory' },
  packets: { eyebrow: '02 · Detection', title: 'The quiet move.', lines: ['One lateral move in 1,415 packets, over SMB (T1021.002).'], href: 'https://github.com/mirzaworld/network-security-assessments' },
  signals: { eyebrow: '03 · Wireless', title: 'The air is not private.', lines: ['A signal ~9 dB below the noise, recovered. Code brute-forced in under a second.'], href: 'https://github.com/mirzaworld/wireless-rf-security' },
  privilege: { eyebrow: '04 · Hardening', title: 'Knock. Refused.', lines: ['Password logins refused. Discovery mapped to T1046.'], href: 'https://github.com/mirzaworld/linux-container-security-foundations' },
  regulatory: { eyebrow: '05 · Regulatory', title: 'Every assertion, answered.', lines: ['Response filed on time. Assessment withdrawn in full: ~$21K removed.'], href: null, sealed: 'Client matter · no documents published · privileged' },
};
export const WORLD_ORDER = ['risk', 'packets', 'signals', 'privilege', 'regulatory'];

export function createWorlds(env, small, shared) {
  const make = { risk: boardroom, packets: dataHall, signals: roof, privilege: cage, regulatory: chambers };
  const cache = {};
  return (key) => (cache[key] ||= make[key](env, small, shared));
}
