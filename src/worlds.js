// The four case worlds, built as real places (director's script "The Red Thread", film_script_v2.md §2).
// Each opens on a red light (the match cut from the board's red pin) and holds on an end frame.
import * as THREE from 'three';
import { V, seeded, canvasTex, speckle, surface, place, skyline, rain, screen, rig } from './kit.js';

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
  return canvasTex(256, 852, (g, w, h) => {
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
}

// =====================================================================================
// 01 · Risk: THE BOARDROOM, floor 40 of the same tower. Opens on the speakerphone's red mute LED.
// =====================================================================================
function boardroom(env, small) {
  const scene = base(env, 0x05070a, new THREE.Fog(0x0b0e14, 30, 260));
  const r = seeded(40);
  const carpet = surface(512, 512, (g, w, h) => { g.fillStyle = '#23252b'; g.fillRect(0, 0, w, h); speckle(g, w, h, 30000, ['#1b1d22', '#2b2e35', '#202227'], 2, r); g.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } }, [6, 9], 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), std(0xffffff, 0.95, 0, carpet)); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), std(0x1a1b1f, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.y = 2.9; scene.add(ceil);
  const fabric = surface(256, 256, (g, w, h) => { g.fillStyle = '#3a3a3e'; g.fillRect(0, 0, w, h); speckle(g, w, h, 12000, ['#333337', '#424247', '#2e2e32'], 1.5, r); }, [3, 1], 1);
  box(0.06, 2.9, 9, std(0xffffff, 0.95, 0, fabric), [-3, 1.45, 0], scene);
  box(6, 2.9, 0.06, std(0x2a2b30, 0.8), [0, 1.45, -4.5], scene);
  box(6, 2.9, 0.06, std(0x2a2b30, 0.8), [0, 1.45, 4.5], scene);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.9), new THREE.MeshStandardMaterial({ color: 0x0b1016, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.9, depthWrite: false }));
  glass.rotation.y = -Math.PI / 2; glass.position.set(3, 1.45, 0); scene.add(glass);
  const mull = std(0x1a1c20, 0.4, 0.8);
  for (let z = -4.5; z <= 4.5; z += 1.5) box(0.06, 2.9, 0.05, mull, [3, 1.45, z], scene, { cast: false });
  const sky = skyline(scene, { center: V(140, 0, 0), radius: [60, 240], baseY: -160, small });
  // Car-light streams 160 m below.
  const carN = small ? 40 : 90, cars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ toneMapped: false }), carN);
  const carT = []; for (let i = 0; i < carN; i++) { carT.push({ u: r(), sp: 0.02 + r() * 0.03, lane: r() < 0.5 ? 1 : -1 }); cars.setColorAt(i, new THREE.Color(carT[i].lane > 0 ? 0xfff2dc : 0xff2a1f)); }
  scene.add(cars);
  const walnut = surface(1024, 256, (g, w, h) => { g.fillStyle = '#4a2c18'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${r() < 0.5 ? '30,16,8' : '110,70,40'},${0.08 + r() * 0.15})`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 10 - 5, w * 0.7, y + r() * 10 - 5, w, y + r() * 6 - 3); g.stroke(); } }, null, 1.5);
  walnut.map.rotation = walnut.normalMap.rotation = Math.PI / 2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 5.4), new THREE.MeshPhysicalMaterial({ ...walnut, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  top.position.set(0, 0.715, 0); top.castShadow = top.receiveShadow = true; scene.add(top);
  box(0.5, 0.69, 4.2, std(0x1a1210, 0.6), [0, 0.345, 0], scene);
  const packTex = canvasTex(256, 192, (g, w, h) => { g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1d1f'; g.font = `600 18px ${MONO}`; g.fillText('BOARD PACK · Q4', 20, 40); g.fillStyle = '#b3261e'; g.fillRect(20, 52, 60, 3); g.fillStyle = '#555'; g.font = `400 13px ${MONO}`; g.fillText('CONFIDENTIAL', 20, 170); });
  const packMat = new THREE.MeshStandardMaterial({ map: packTex, roughness: 0.8 }), packGeo = new THREE.BoxGeometry(0.23, 0.012, 0.31);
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
    const p = new THREE.Mesh(packGeo, packMat); p.position.set(px, 0.746, pz); p.rotation.y = ry + (r() - 0.5) * 0.1; p.castShadow = p.receiveShadow = true; scene.add(p);
    const t = new THREE.Mesh(tentGeo, tentMat); t.position.set(px * 0.55, 0.77, pz + (px !== 0 ? 0.18 : 0)); t.rotation.y = ry + Math.PI / 2; scene.add(t);
    const gl = new THREE.Mesh(glassGeo, glassMat); gl.position.set(px * 0.75 + (i % 2 ? 0.05 : -0.05), 0.795, pz - 0.2); scene.add(gl);
  });
  const tracker = canvasTex(420, 560, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; g.font = `600 18px ${MONO}`; g.fillText('REMEDIATION TRACKER', 24, 40); g.font = `400 14px ${MONO}`; for (let i = 0; i < 12; i++) { const y = 80 + i * 38; g.fillStyle = '#222'; g.fillText(`ACTION ${String(i + 1).padStart(2, '0')}`, 24, y); g.fillText('OWNER', 160, y); g.fillStyle = '#111'; g.fillRect(222, y - 12, 60, 14); g.fillStyle = '#222'; g.fillText('DUE', 300, y); g.fillStyle = '#111'; g.fillRect(338, y - 12, 50, 14); } });
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: tracker, roughness: 0.85 })); tr.rotation.x = -Math.PI / 2; tr.rotation.z = 0.12; tr.position.set(0.25, 0.742, 2.25); tr.receiveShadow = true; scene.add(tr);
  // Speakerphone, muted after the call: the red LED is the opening light.
  const sp = new THREE.Group(); sp.position.set(0, 0.74, 0); scene.add(sp);
  const charcoal = std(0x1c1d20, 0.5, 0.2);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const lobe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.03, 24), charcoal); lobe.position.set(Math.cos(a) * 0.08, 0.015, Math.sin(a) * 0.08); lobe.castShadow = true; sp.add(lobe); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.036, 24), charcoal); hub.position.y = 0.018; sp.add(hub);
  redLed(sp, [0, 0.0375, 0], 0.005, 0x30d158); const ledP = new THREE.PointLight(0x30d158, 0.06, 0.3, 2); ledP.position.set(0, 0.05, 0); sp.add(ledP);
  // Phones face up on the walnut: two lit with incoming calls, creeping as they buzz; one face down, rattling.
  const phoneMat = std(0x0e0e10, 0.3, 0.5);
  const phones = [[-0.35, -1.2, 0.3, true], [0.38, 1.1, -0.5, true], [-0.3, 1.7, 2.6, false]].map(([x, z, ry, up], k) => {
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
  for (const z of [-2.2, 0, 2.2]) place(scene, 'modern_ceiling_lamp_01', [0, 1.73, z], 0, 1);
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
  const CAP = [['CFO (remote)', 'Is this the server we were told was patched?'], ['CISO', 'Same flaw class. Different box.'], ['General Counsel', "If it's material, we file within four business days."], ['CEO (remote)', 'Then give me a number. Tonight.'], ['CISO', 'Modelled exposure, $1.996M. A $18K-a-year fix cuts $356.9K.']];
  const IMG = { x: 80, y: 12.5, w: 1440, h: 1440 / ASPECT['gitlab-defense-in-depth-topology'] };
  const proj = screen(1600, 900, (g, w, h, t) => {
    const k = t % 16;
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h);
    if (k < 12) { if (topo.image) g.drawImage(topo.image, IMG.x, IMG.y, IMG.w, IMG.h); }
    else {
      g.fillStyle = '#1d1d1f'; g.font = `600 220px ${SANS}`;
      g.fillText(k < 14 ? '$1.996M' : '$356.9K', 120, 470);
      g.fillStyle = '#5a5f66'; g.font = `500 44px ${SANS}`; g.fillText(k < 14 ? 'MODELLED ANNUAL EXPOSURE · NIST SP 800-30' : 'CUT · $18K A YEAR', 130, 560);
    }
    // Live captions from the call: roll-up, two lines.
    const n = Math.min(CAP.length, Math.floor(k / 2.4) + 1), lines = CAP.slice(Math.max(0, n - 2), n);
    g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, h - 144, w, 144);
    lines.forEach(([who, said], i) => { const y = h - 144 + 56 + i * 56; g.fillStyle = '#fff'; g.font = `600 34px ${SANS}`; g.fillText(who, 60, y); const ww = g.measureText(who).width; g.font = `500 34px ${SANS}`; g.fillText(said, 60 + ww + 22, y); });
  }, null);
  const scrn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: proj.tex, color: new THREE.Color(0.8, 0.8, 0.8) })); scrn.position.set(0, 1.55, -4.2); scene.add(scrn);
  box(2.5, 0.05, 0.08, std(0x1a1b1e, 0.5), [0, 2.25, -4.2], scene, { cast: false });
  const evMesh = new THREE.Object3D(); evMesh.position.set(0, 1.55 + 0.675 - (IMG.y + IMG.h / 2) / (1600 / 2.4), -4.199); evMesh.userData.rect = [IMG.w / (1600 / 2.4), IMG.h / (1600 / 2.4)]; scene.add(evMesh);
  box(0.32, 0.12, 0.28, std(0xdedcd8, 0.5), [0, 2.78, 0.6], scene);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.02, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.rotation.x = Math.PI / 2; beam.position.set(0, 2.72, 0.0); scene.add(beam);
  // The frosted wall to the corridor: two people pace behind it. The door swings shut on its closer.
  const frost = screen(512, 512, (g, w, h, t) => {
    g.fillStyle = '#c7ccd3'; g.fillRect(0, 0, w, h);
    for (const [x, a] of [[150 + Math.sin(t * 0.8) * 110, 0.5], [380 + Math.sin(t * 0.5 + 2) * 70 * (t % 9 < 6 ? 1 : -1), 0.42]]) {
      const gr = g.createRadialGradient(x, h * 0.55, 8, x, h * 0.55, 90); gr.addColorStop(0, `rgba(40,44,50,${a})`); gr.addColorStop(1, 'rgba(40,44,50,0)');
      g.save(); g.translate(x, h * 0.55); g.scale(0.55, 1.9); g.translate(-x, -h * 0.55); g.fillStyle = gr; g.fillRect(x - 90, h * 0.55 - 90, 180, 180); g.restore();
    }
  }, null);
  const doorMat = new THREE.MeshStandardMaterial({ map: frost.tex, roughness: 0.4, emissive: 0xffffff, emissiveMap: frost.tex, emissiveIntensity: 0.12 });
  const fwall = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.4), doorMat); fwall.rotation.y = Math.PI / 2; fwall.position.set(-2.95, 1.2, 0.5); scene.add(fwall);
  const hinge = new THREE.Group(); hinge.position.set(-2.96, 0, -3.5); scene.add(hinge);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.2), doorMat); door.position.set(0.5, 1.1, 0); hinge.add(door);
  spot(K3000, 30, [0, 2.85, 0], [0, 0.7, 0], 0.9, 0.6, small ? 512 : 1024, scene);
  const spill = new THREE.PointLight(K6500, 0.6, 5, 2); spill.position.set(0, 1.45, -3.8); scene.add(spill);
  scene.add(new THREE.HemisphereLight(0x1a2233, 0x000000, 0.15));
  const glow = new THREE.DirectionalLight(SKY, 0.2); glow.position.set(10, 3, 0); scene.add(glow);
  const mm = new THREE.Matrix4();
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [0.6, 1.45, 2.9], look: [0, 1.4, -4.2], mm: 28 }],
    update(t, dt) {
      proj.update(t, 0.1); frost.update(t, 0.1); sky.update(t);
      if (spinner) spinner.o.rotation.y = spinner.a0 + (1.2 / 0.8) * (1 - Math.exp(-0.8 * t));
      // Door closer: 70° to 10° in 2.2 s, then the slow latch phase to 0 by 4.0 s.
      const dA = t < 2.2 ? 70 - 60 * (1 - Math.pow(1 - t / 2.2, 2)) : Math.max(0, 10 * (1 - (t - 2.2) / 1.8));
      hinge.rotation.y = -(dA * Math.PI) / 180;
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
      for (let i = 0; i < carN; i++) { const c = carT[i]; c.u = (c.u + c.sp * dt) % 1; mm.makeTranslation(40 + c.lane * 3, -159, c.lane * (-200 + c.u * 400)); cars.setMatrixAt(i, mm); }
      cars.instanceMatrix.needsUpdate = true;
    },
  };
}

// =====================================================================================
// 02 · Detection: THE DATA HALL, a contained cold aisle. Opens on rack L9's red health LED.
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
  const faces = [0, 1, 2].map((v) => new THREE.InstancedMesh(new THREE.PlaneGeometry(0.6, 2.0), std(0xffffff, 0.55, 0.3, { map: rackFace(v, r) }), RN * 2));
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
    for (let k = 0; k < (small ? 50 : 100); k++) LEDS.push({ x: fx - side * 0.004, y: 0.1 + r() * 1.8, z: z - 0.25 + r() * 0.5, side, kind: r() < 0.6 ? 'drive' : r() < 0.5 ? 'nic' : 'health' });
  }
  faces.forEach((f, v) => { f.count = counts[v]; f.receiveShadow = true; scene.add(f); });
  scene.add(bodies, doors);
  const ledMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.006, 0.004), new THREE.MeshBasicMaterial({ toneMapped: false }), LEDS.length);
  const col = new THREE.Color();
  LEDS.forEach((L, i) => { q.setFromAxisAngle(V(0, 1, 0), L.side < 0 ? Math.PI / 2 : -Math.PI / 2); m.compose(p.set(L.x, L.y, L.z), q, one); ledMesh.setMatrixAt(i, m); ledMesh.setColorAt(i, col.setHex(0x22ff66)); });
  scene.add(ledMesh);
  // L9 (file server): health LED red, critical. L9 and R4 share NIC sync flashes: the two ends of the lateral move.
  const l9z = rackZ(8), r4z = rackZ(3);
  const health = redLed(scene, [-0.594, 1.2, l9z], 0.004);
  const healthP = new THREE.PointLight(RED, 0.15, 0.6, 2); healthP.position.set(-0.55, 1.2, l9z); scene.add(healthP);
  const nicGeo = new THREE.PlaneGeometry(0.008, 0.005);
  const nicL = new THREE.Mesh(nicGeo, new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false })); nicL.rotation.y = Math.PI / 2; nicL.position.set(-0.594, 1.17, l9z + 0.03); scene.add(nicL);
  const nicR = new THREE.Mesh(nicGeo, new THREE.MeshBasicMaterial({ color: 0x22ff66, toneMapped: false })); nicR.rotation.y = -Math.PI / 2; nicR.position.set(0.594, 1.3, r4z); scene.add(nicR);
  // The red patch cord from L9's front patch panel port (SPAN), in a catenary down to the crash cart.
  const a = V(-0.59, 1.96, l9z + 0.1), b = V(0.12, 0.86, -5.55), pts = [];
  for (let i = 0; i <= 24; i++) { const u = i / 24; const pp = a.clone().lerp(b, u); pp.y -= Math.sin(Math.PI * u) * 0.35; pp.x += Math.sin(Math.PI * u) * 0.08; pts.push(pp); }
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.003, 6), std(0xc81e1e, 0.5)); cord.castShadow = true; scene.add(cord);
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
  laptopWith(scene, [-0.14, 0.83, -5.62], 0.35, 0.9, pl.mat);
  // The crash cart's 24-inch monitor, on a stand, facing up the aisle: the Suricata evidence.
  const monG = new THREE.Group(); monG.position.set(0.3, 1.13, -5.75); monG.rotation.y = 0.35; scene.add(monG);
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
    pull: [{ t: 3.35, pos: [0.42, 1.5, -2.6], look: [-0.235, 1.152, -6.5], mm: 35 }],
    update(t, dt) {
      health.visible = Math.floor(t * 2) % 2 === 0; healthP.intensity = health.visible ? 0.15 : 0;
      nicL.material.color.setHex(t % 2.5 < 0.12 ? 0x7dff9f : 0x0a3015); nicR.material.color.copy(nicL.material.color);
      ledT += dt;
      if (ledT > 1 / 12) { ledT = 0; for (let n = 0; n < LEDS.length / 6; n++) { const i = (r() * LEDS.length) | 0, L = LEDS[i], on = r() < 0.6; ledMesh.setColorAt(i, col.setHex(L.kind === 'health' ? 0x22ff66 : L.kind === 'nic' ? (on ? 0x22ff66 : 0x062a12) : on ? (r() < 0.3 ? 0x3a8dff : 0x22ff66) : 0x041a0b)); } ledMesh.instanceColor.needsUpdate = true; }
      const open = t > 7 && t < 9.2 ? Math.sin(Math.min(1, (t - 7) / 0.5, (9.2 - t) / 0.5) * Math.PI / 2) : 0;
      farL.position.x = -0.3 - open * 0.55; farR.position.x = 0.3 + open * 0.55;
      pl.update(t, 0.12);
    },
  };
}

// =====================================================================================
// 03 · Wireless: THE ROOF of the same tower, in drizzle. Opens on the mast's aviation obstruction light.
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
  const chain = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = 'rgba(170,175,180,1)'; g.lineWidth = 3; for (let i = -h; i < w * 2; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); } }, { repeat: [3, 2] });
  const fenceMat = new THREE.MeshStandardMaterial({ map: chain, alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 });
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
  place(scene, 'plastic_crate_01', [7.36, 0, -6.07], 0.9, 1); place(scene, 'plastic_crate_01', [7.36, 0.26, -6.07], 0.85, 1);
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
  box(0.12, 0.03, 0.08, std(0xb9bdc2, 0.35, 0.9), [7.5, 0.535, -6.3], scene).rotation.y = 0.9;
  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.5, 6), std(0x111111, 0.5)); whip.position.set(8.25, 2.35, -6.85); scene.add(whip);
  place(scene, 'security_light', [7.2, 3.0, -6.86], Math.PI, 1);
  spot(K5000, 220, [7.2, 3.0, -6.6], [0, 0.5, 0], 0.45, 0.4, small ? 1024 : 2048, scene);
  scene.add(new THREE.HemisphereLight(SKY, 0x05070a, 0.25));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vp; void main(){ vp=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vp; void main(){ float h=clamp(vp.y/300.,0.,1.); gl_FragColor=vec4(mix(vec3(.055,.045,.048),vec3(.006,.008,.013),pow(h,.45)),1.); }' }));
  scene.add(dome);
  const sky = skyline(scene, { radius: [160, 420], baseY: -175, small });
  const plane = new THREE.Group(); scene.add(plane);
  const nav = [[RED, -1.5], [0x30d158, 1.5], [0xffffff, 0]].map(([c, x]) => redLed(plane, [x, 0, 0], 0.25, c));
  const vTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(220,220,225,.35)'); gr.addColorStop(1, 'rgba(220,220,225,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const vap = []; for (let i = 0; i < 12; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: vTex, transparent: true, depthWrite: false })); s.userData.o = i / 12; scene.add(s); vap.push(s); }
  // Tripod inside the doorway: 200 mm on the beacon, then one continuous zoom-tilt down to the laptop.
  const C = [10.26, 1.2, -7.98];
  const toL = V(9.7 - C[0], 0.62 - C[1], -7.3 - C[2]).normalize(), toM = V(-C[0], 6.35 - C[1], -C[2]).normalize();
  const endLook = V(...C).add(toL.multiplyScalar(0.48).add(toM.multiplyScalar(0.52)).normalize().multiplyScalar(6));
  void C; void endLook;
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [9.4, 1.25, -6.65], look: [0, 0.8, 0], mm: 24 }],
    update(t, dt) {
      const on = t % 2 < 0.9; beacon.visible = on; beaconP.intensity = on ? 10 : 0;
      sky.update(t);
      const k = (t % 14) / 14; plane.position.set(-250 + k * 500, 90, -180); nav[2].visible = Math.floor(t * 1.2) % 2 === 0;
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
  const mesh = canvasTex(128, 128, (g, w, h) => { g.strokeStyle = '#3a3d42'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w / 2, 0); g.lineTo(w, h / 2); g.lineTo(w / 2, h); g.closePath(); g.stroke(); }, { repeat: [24, 18] });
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
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.95), std(0xffffff, 0.55, 0.3, { map: rackFace(1, r) })); face.position.set(rackX, 1.0, front + 0.002); scene.add(face);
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
  // 12 troffers in 3 motion zones that clack on as the camera trips the sensors.
  const trofMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const trofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.03, 0.6), trofMat, 12);
  const zones = [], tm = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 12; i++) { tm.makeTranslation(-4.5 + (i % 4) * 3, 3.38, 2.5 - Math.floor(i / 4) * 3); trofs.setMatrixAt(i, tm); trofs.setColorAt(i, col.setHex(0x111111)); zones.push(Math.floor(i / 4)); }
  scene.add(trofs);
  const fill = [0, 1, 2].map((zz) => { const l = new THREE.PointLight(K4000, 0, 9, 2); l.position.set(0, 3.1, 2.5 - zz * 3); scene.add(l); return l; });
  const key = spot(K4000, 0, [0, 3.3, 0.5], [0.2, 0, 0.8], 0.7, 0.5, small ? 512 : 1024, scene);
  scene.add(new THREE.HemisphereLight(0x8a96a0, 0x050505, 0.08));
  void kvm2;
  return {
    scene, ev: () => rectOf(evMesh),
    pull: [{ t: 3.35, pos: [1.25, 1.62, 1.62], look: [0.15, 1.15, 0.15], mm: 28 }],
    update(t) {
      for (let zz = 0; zz < 3; zz++) {
        const on0 = 0.8 + zz * 0.8; let on = t > on0;
        if (zz === 1 && t > on0 && t < on0 + 0.35) on = Math.floor((t - on0) * 12) % 3 === 0;
        fill[zz].intensity = on ? 5 : 0;
        for (let i = 0; i < 12; i++) if (zones[i] === zz) trofs.setColorAt(i, col.setHex(on ? K4000 : 0x111111));
      }
      trofs.instanceColor.needsUpdate = true;
      key.intensity = t > 1.6 ? 18 : 0;
      kvm.update(t, 0.12);
    },
  };
}

export const WORLD_INFO = {
  risk: { eyebrow: '01 · Risk', title: 'The room that decides.', lines: ['$1.996M exposure, modelled. $356.9K cut for $18K a year.'], href: 'https://github.com/mirzaworld/grc-risk-advisory' },
  packets: { eyebrow: '02 · Detection', title: 'The quiet move.', lines: ['One lateral move in 1,415 packets, over SMB (T1021.002).'], href: 'https://github.com/mirzaworld/network-security-assessments' },
  signals: { eyebrow: '03 · Wireless', title: 'The air is not private.', lines: ['A signal ~9 dB below the noise, recovered. Code brute-forced in under a second.'], href: 'https://github.com/mirzaworld/wireless-rf-security' },
  privilege: { eyebrow: '04 · Hardening', title: 'Knock. Refused.', lines: ['Password logins refused. Discovery mapped to T1046.'], href: 'https://github.com/mirzaworld/linux-container-security-foundations' },
};
export const WORLD_ORDER = ['risk', 'packets', 'signals', 'privilege'];

export function createWorlds(env, small) {
  const make = { risk: boardroom, packets: dataHall, signals: roof, privilege: cage };
  const cache = {};
  return (key) => (cache[key] ||= make[key](env, small));
}
