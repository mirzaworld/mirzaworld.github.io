// "Exhibit A": one continuous set, a lawyer's office at night, filmed in a single scroll-driven take.
// Desk under a lamp -> push into the laptop (the breach) -> up to the evidence board, where red string
// connects the law to the breach to each body of work -> pull back to the whole board -> back to the desk.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorlds } from './worlds.js';
import { lens, fovFor, skyline, screen as kitScreen, wobble, canvasTex as kTex } from './kit.js';
import { createPile } from './pile.js';
import { createOpening } from './opening.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const TOP = 0.8;              // desk surface height (m)
const WALL = -1.85;           // back wall z
const BOARD = { x: 0, y: 1.8, z: WALL + 0.03, w: 3.3, h: 1.7 };
const bz = BOARD.z + 0.035;   // front face of the cork

// Pin anchors on the board, in string order: the law -> the breach -> four bodies of work.
const NODES = {
  law: V(-1.28, 1.36, bz), equifax: V(-1.22, 2.28, bz), risk: V(-0.55, 1.62, bz),
  packets: V(0.08, 2.27, bz), signals: V(0.7, 1.55, bz), privilege: V(1.26, 2.27, bz),
};
const ORDER = ['law', 'equifax', 'risk', 'packets', 'signals', 'privilege'];
const SCENES = ['brief', 'brief2', 'hinge', 'hinge2', 'risk', 'packets', 'signals', 'privilege', 'person', 'person2', 'final'];

// Shots: camera [pos, look] at the start and end of each scroll section; string drawn up to node index;
// where the picture light points; what the laptop shows.
const SHOTS = {
  brief:     { a: [V(2.3, 1.45, 2.9), V(0, 1.0, -0.4)], b: [V(1.25, 1.25, 1.9), V(0.05, 0.98, -0.2)], str: 0, spot: 'law', screen: 'idle' },
  brief2:    { a: [V(-0.9, 1.08, 0.75), V(-0.35, 0.86, 0.05)], b: [V(0.95, 1.06, 0.6), V(-0.12, 0.9, -0.2)], str: 0, spot: 'law', screen: 'idle' },
  hinge:     { a: [V(0.25, 1.38, 1.65), V(0.05, 1.02, 0.0)], b: [V(0.0, 1.16, 0.72), V(-0.2, 1.08, -0.06)], str: 0, spot: 'equifax', screen: 'alert' },
  hinge2:    { a: [V(-0.2, 1.6, 0.6), V(-1.0, 2.0, WALL)], b: [V(-0.95, 2.05, -0.55), V(-1.2, 2.1, WALL)], str: 1, spot: 'equifax', screen: 'alert' },
  risk:      { a: [V(-0.15, 1.75, -0.6), V(-0.55, 1.62, WALL)], b: [V(-0.85, 1.5, -0.75), V(-0.5, 1.64, WALL)], str: 2, spot: 'risk', screen: 'case' },
  packets:   { a: [V(-0.35, 2.0, -0.7), V(0.08, 2.22, WALL)], b: [V(0.45, 2.35, -0.8), V(0.08, 2.22, WALL)], str: 3, spot: 'packets', screen: 'case' },
  signals:   { a: [V(1.05, 1.4, -0.75), V(0.7, 1.55, WALL)], b: [V(0.35, 1.7, -0.8), V(0.72, 1.53, WALL)], str: 4, spot: 'signals', screen: 'case' },
  privilege: { a: [V(0.9, 2.3, -0.75), V(1.26, 2.22, WALL)], b: [V(1.6, 2.05, -0.85), V(1.22, 2.24, WALL)], str: 5, spot: 'privilege', screen: 'case' },
  person:    { a: [V(0, 1.75, 0.6), V(0, 1.8, WALL)], b: [V(0, 1.6, 1.9), V(0, 1.6, WALL)], str: 5, spot: 'all', screen: 'case' },
  person2:   { a: [V(-2.0, 1.55, 2.4), V(0.2, 1.3, -1.0)], b: [V(-1.3, 1.45, 2.0), V(0.2, 1.2, -0.8)], str: 5, spot: 'all', screen: 'final' },
  final:     { a: [V(0.9, 1.25, 1.5), V(-0.15, 1.0, 0)], b: [V(0.55, 1.2, 1.25), V(-0.25, 1.0, 0)], str: 5, spot: 'all', screen: 'final' },
};

// ---------- Procedural textures ----------
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const speckle = (g, w, h, n, cols, size = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rand() * cols.length) | 0]; g.fillRect(rand() * w, rand() * h, size * rand() + 0.5, size * rand() + 0.5); } };
const corkTex = () => { const t = canvasTex(2048, 1024, (g, w, h) => { g.fillStyle = '#8a6239'; g.fillRect(0, 0, w, h); speckle(g, w, h, 160000, ['#6e4a28', '#a57a4c', '#5a3a1e', '#b88a58', '#7c5530'], 1.6); }); t.anisotropy = 8; return t; };
const floorTex = () => canvasTex(1024, 1024, (g, w, h) => {
  const plank = h / 8;
  for (let i = 0; i < 8; i++) {
    const base = 30 + rand() * 18; g.fillStyle = `rgb(${base + 22},${base + 12},${base})`; g.fillRect(0, i * plank, w, plank);
    for (let k = 0; k < 90; k++) { g.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.08})`; g.beginPath(); const y = i * plank + rand() * plank; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rand() * 6 - 3, w * 0.6, y + rand() * 6 - 3, w, y + rand() * 4 - 2); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, i * plank, w, 2); g.fillRect(rand() * w, i * plank, 2, plank);
  }
});
const wallTex = () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#2b2d31'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, ['#26282c', '#303237', '#2a2c30'], 2); });
function typed(g, lines, x, y, lh, font, color) { g.fillStyle = color; g.font = font; lines.forEach((l, i) => g.fillText(l, x, y + i * lh)); }
function cardTex(no, title, lines) {
  return canvasTex(720, 440, (g, w, h) => {
    g.fillStyle = '#f2ecdf'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(200,60,60,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 92); g.lineTo(w, 92); g.stroke();
    g.strokeStyle = 'rgba(90,130,190,.28)'; g.lineWidth = 2; for (let y = 140; y < h; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.font = '600 40px "SF Mono", Menlo, monospace'; const nw = g.measureText(no).width;
    typed(g, [no], 34, 62, 0, '600 40px "SF Mono", Menlo, monospace', '#b3261e');
    typed(g, [title], 34 + nw + 28, 62, 0, '600 34px "SF Mono", Menlo, monospace', '#1d1d1f');
    typed(g, lines, 34, 132, 48, '400 28px "SF Mono", Menlo, monospace', '#2c2c2e');
  });
}
function clippingTex() {
  return canvasTex(700, 880, (g, w, h) => {
    g.fillStyle = '#e9e2d0'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, ['rgba(0,0,0,.05)', 'rgba(120,90,40,.06)'], 2);
    typed(g, ['SEPTEMBER 2017'], 40, 60, 0, '600 24px Georgia, serif', '#444');
    g.fillStyle = '#111'; g.fillRect(40, 78, w - 80, 4);
    typed(g, ['Equifax:', '147 million', 'people exposed'], 40, 160, 72, '700 64px Georgia, serif', '#111');
    typed(g, ['Attackers used a known flaw in', 'Apache Struts (CVE-2017-5638).', 'A fix had been released in March.', 'One system stayed unpatched', 'for months.', '', 'Settlement: up to $700 million.'], 40, 430, 44, '400 30px Georgia, serif', '#222');
    g.globalAlpha = 0.12; g.fillStyle = '#000'; for (let x = 40; x < w - 40; x += 6) g.fillRect(x, 760, 3, 70); g.globalAlpha = 1;
  });
}
// Simulated log feed: documentation address ranges only (RFC 5737), internal hosts in 10.0.0.0/8.
const SIGS = [['pass', 'tls 443 established', '#5f7d6c'], ['pass', 'dns A query corp.example', '#5f7d6c'], ['alert', 'ET SCAN nmap SYN sweep', '#ffb340'], ['pass', 'ssh key auth accepted', '#5f7d6c'],
  ['drop', 'ssh password auth refused', '#ff8a80'], ['pass', 'http 200 GET /health', '#5f7d6c'], ['alert', 'SMB admin share access', '#ffb340'], ['pass', 'ntp sync', '#5f7d6c'], ['drop', 'inbound 3389 blocked', '#ff8a80']];
const EXT = ['198.51.100.', '203.0.113.', '192.0.2.'];
function logLine(n, hot) {
  const h = (x) => (((x * 2654435761) >>> 0) % 997);
  const sig = SIGS[h(n) % SIGS.length], sec = (7200 + n) % 86400;
  const ts = [sec / 3600 | 0, (sec / 60 | 0) % 60, sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
  const src = EXT[h(n + 3) % 3] + (h(n + 5) % 250 + 2), dst = '10.0.' + (h(n + 7) % 9) + '.' + (h(n + 11) % 200 + 10);
  const col = hot && sig[0] !== 'pass' ? '#ff453a' : sig[2];
  return [`${ts} ${sig[0].padEnd(5)} ${src.padEnd(15)} → ${dst.padEnd(11)} ${sig[1]}`, col];
}
function drawScreen(g, w, h, mode, t) {
  g.fillStyle = mode === 'alert' ? '#1a0504' : '#05080a'; g.fillRect(0, 0, w, h);
  g.font = '500 30px "SF Mono", Menlo, monospace';
  const L = {
    idle: [['SIEM · all sources healthy', '#9fb2c2'], ['events/s 14,212 · alerts 0', '#6f8496'], ['vuln scan: 2 high, owners assigned', '#6f8496'], ['access review: 98% signed off', '#6f8496'], ['mirza@soc ~ % _', '#e8eef2']],
    alert: [['CRITICAL  breach notification', '#ff453a'], ['Apache Struts CVE-2017-5638', '#ff9f97'], ['people affected: ~147,000,000', '#ff9f97'], ['regulators: FTC · CFPB · states', '#ffb340'], ['who knew? which control failed?', '#ffd6d2']],
    case: [['mirza@soc ~ % ls evidence/', '#9cffbf'], ['  01-risk  02-detection', '#22ff6e'], ['  03-wireless  04-hardening', '#22ff6e'], ['tail -f /var/log/suricata/fast.log', '#9cffbf'], ['', '#000']],
    final: [['mirza@soc ~ % status', '#9cffbf'], ['logs quiet.', '#22ff6e'], ['evidence filed.', '#22ff6e'], ['chain of custody intact.', '#22ff6e'], ['mirza@soc ~ % _', '#e8eef2']],
  }[mode];
  L.forEach(([txt, col], i) => { g.fillStyle = col; g.fillText(txt.endsWith('_') && Math.floor(t * 2) % 2 ? txt.slice(0, -1) : txt, 48, 90 + i * 62); });
  if (mode !== 'final') {
    const row0 = Math.floor(t * 7);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(48, 382, w - 96, 2);
    g.font = '400 21px "SF Mono", Menlo, monospace';
    for (let i = 0; i < 8; i++) { const [txt, col] = logLine(row0 - i, mode === 'alert'); g.fillStyle = col; g.globalAlpha = 1 - i * 0.1; g.fillText(txt, 48, 618 - i * 29); }
    g.globalAlpha = 1;
  }
  if (mode === 'alert') { g.fillStyle = `rgba(255,59,48,${0.1 + 0.08 * Math.sin(t * 6)})`; g.fillRect(0, 0, w, h); }
}

export function createStage(canvas, { reduced }) {
  const small = innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.6));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030405);
  scene.fog = new THREE.Fog(0x030405, 4, 11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.12;

  const camera = new THREE.PerspectiveCamera(small ? 50 : 38, innerWidth / innerHeight, 0.03, 40);
  camera.position.copy(SHOTS.brief.a[0]);
  const look = SHOTS.brief.a[1].clone();

  // ---------- Room ----------
  const ft = floorTex(); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.62 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wt = wallTex(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), wallMat); back.position.set(0, 3, WALL); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-3.4, 3, 2); left.receiveShadow = true; scene.add(left);
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.6 }));
  skirting.position.set(0, 0.06, WALL + 0.01); scene.add(skirting);
  const tempDesk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 0.92), new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.55 }));
  tempDesk.position.y = TOP - 0.025; tempDesk.castShadow = tempDesk.receiveShadow = true; scene.add(tempDesk);

  // ---------- Evidence board ----------
  const board = new THREE.Group(); scene.add(board);
  const cork = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w, BOARD.h, 0.04), new THREE.MeshStandardMaterial({ map: corkTex(), roughness: 0.95 }));
  cork.position.set(BOARD.x, BOARD.y, BOARD.z + 0.015); cork.receiveShadow = true; board.add(cork);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.5 });
  for (const [w, h, x, y] of [[BOARD.w + 0.1, 0.05, 0, BOARD.h / 2 + 0.025], [BOARD.w + 0.1, 0.05, 0, -BOARD.h / 2 - 0.025], [0.05, BOARD.h, BOARD.w / 2 + 0.025, 0], [0.05, BOARD.h, -BOARD.w / 2 - 0.025, 0]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat); f.position.set(BOARD.x + x, BOARD.y + y, BOARD.z + 0.02); f.castShadow = true; board.add(f);
  }
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xc8211b, roughness: 0.35, metalness: 0.1 });
  const needleMat = new THREE.MeshStandardMaterial({ color: 0xbbbbbb, metalness: 0.9, roughness: 0.3 });
  const pinGeo = new THREE.SphereGeometry(0.011, 16, 12), needleGeo = new THREE.CylinderGeometry(0.0015, 0.0015, 0.03, 6);
  function pin(p) {
    const g = new THREE.Group(); g.position.copy(p);
    const head = new THREE.Mesh(pinGeo, pinMat); head.position.z = 0.022; head.castShadow = true; g.add(head);
    const n = new THREE.Mesh(needleGeo, needleMat); n.rotation.x = Math.PI / 2; n.position.z = 0.008; g.add(n);
    board.add(g);
  }
  function sheet(map, w, h, pos, rot, z = 0.004) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.75 }));
    m.position.set(pos.x, pos.y, bz + z); m.rotation.z = rot; m.castShadow = true; m.receiveShadow = true; board.add(m); return m;
  }
  const loader = new THREE.TextureLoader();
  const photos = [];
  function photo(src, pos, rot, w) {
    const g = new THREE.Group(); g.position.set(pos.x, pos.y, bz + 0.007); g.rotation.z = rot; board.add(g); photos.push({ g, rot, ph: rand() * 6, f: 0.2 + rand() * 0.15 });
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.03, w * 0.7), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.8 }));
    fr.castShadow = fr.receiveShadow = true; g.add(fr);
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.62), new THREE.MeshStandardMaterial({ roughness: 0.45 }));
    ph.position.z = 0.0015; g.add(ph);
    loader.load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ph.material.map = t; ph.material.needsUpdate = true;
      const hh = w * (t.image.height / t.image.width);
      ph.geometry.dispose(); ph.geometry = new THREE.PlaneGeometry(w, hh);
      fr.geometry.dispose(); fr.geometry = new THREE.PlaneGeometry(w + 0.03, hh + 0.06); fr.position.y = -0.012;
    });
    pin(V(pos.x, pos.y + w * 0.28, bz));
  }
  sheet(cardTex('LAW', 'Before security', ['LL.B. (Hons), Sussex', 'Dual LL.M., Dundee / CY Cergy', 'Advocate, Sindh High Court', '4 yrs regulatory practice']), 0.42, 0.26, NODES.law, 0.04); pin(NODES.law.clone().setY(NODES.law.y + 0.11));
  sheet(clippingTex(), 0.34, 0.43, NODES.equifax, -0.05); pin(NODES.equifax.clone().setY(NODES.equifax.y + 0.19));
  const CASES = [
    ['risk', '01', 'Risk assessment', ['$1.996M modelled exposure', '$356.9K cut for $18K/yr', '12 owned actions'], [['gitlab-defense-in-depth-topology', 0.3, -0.04, 0.06]]],
    ['packets', '02', 'Detection', ['1,415 packets triaged', '13 Suricata rules', '5 evasion gaps found'], [['honeypot-tcp-conversations', -0.34, -0.06, -0.05], ['suricata-rules-loaded-log', 0.34, -0.04, 0.05], ['ntopng-alerts-explorer-last-day', 0.02, -0.33, -0.02]]],
    ['signals', '03', 'Wireless / RF', ['DSSS ~9 dB below noise', '10-chip code < 1 s', '433 MHz replay'], [['dsss-baseline-below-noise', -0.34, 0.14, 0.05], ['remote-spectrum-fft-peak', 0.32, 0.12, -0.06], ['cafe-eapol-handshake-sequence', 0.0, -0.3, 0.03]]],
    ['privilege', '04', 'Hardening', ['Ed25519 key-only SSH', 'ACL least privilege', 'nmap → T1046'], [['nmap-syn-scan', -0.3, -0.3, 0.05], ['containers-running-and-ping-by-name', 0.04, -0.38, -0.04], ['macos-filevault-status', 0.0, 0.24, 0.06]]],
  ];
  const cardMeshes = [];
  for (const [key, no, title, lines, photos] of CASES) {
    const n = NODES[key];
    for (const [src, dx, dy, rot] of photos) photo(`img/evidence/${src}.jpg`, V(n.x + dx, n.y + dy, bz), rot, small ? 0.26 : 0.28);
    cardMeshes.push({ key, mesh: sheet(cardTex(no, title, lines), 0.36, 0.22, n, (rand() - 0.5) * 0.08, 0.016) }); pin(n.clone().setY(n.y + 0.104));
  }
  // Red string with a slight sag between pins, drawn progressively.
  const pts = [];
  ORDER.forEach((k, i) => {
    const p = NODES[k].clone().setZ(bz + 0.034); if (i === 0) { pts.push(p); return; }
    const a = NODES[ORDER[i - 1]].clone().setZ(bz + 0.034);
    for (let st = 1; st <= 12; st++) { const tt = st / 12; const q = a.clone().lerp(p, tt); q.y -= Math.sin(Math.PI * tt) * 0.025; pts.push(q); }
  });
  const strCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  const strGeo = new THREE.TubeGeometry(strCurve, 500, 0.0022, 6, false);
  const string = new THREE.Mesh(strGeo, new THREE.MeshStandardMaterial({ color: 0xb0171a, emissive: 0x5a0000, emissiveIntensity: 0.6, roughness: 0.6 }));
  string.castShadow = true; board.add(string);
  const strTotal = strGeo.index.count; strGeo.setDrawRange(0, 0);
  let strShown = 0;

  // ---------- Lights ----------
  scene.add(new THREE.HemisphereLight(0x8899aa, 0x080706, 0.06));
  const lamp = new THREE.SpotLight(0xffbf7a, 6.5, 7, 0.75, 0.55, 2);
  lamp.position.set(-0.52, TOP + 0.62, -0.08); lamp.target.position.set(0.1, TOP, 0.08);
  lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.01; lamp.shadow.radius = 4;
  lamp.shadow.camera.near = 0.05; lamp.shadow.camera.far = 6;
  scene.add(lamp, lamp.target);
  const bulb = new THREE.PointLight(0xffb066, 0.35, 2.2, 2); bulb.position.copy(lamp.position); scene.add(bulb);
  const moon = new THREE.DirectionalLight(0xb8b4c8, 0.35); // overcast: urban skyglow, not moonlight
  moon.position.set(5.2, 3.4, 1.6); moon.target.position.set(-0.6, 1.3, WALL);
  moon.castShadow = !small; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -4, right: 4, top: 3, bottom: -2, near: 0.5, far: 14 }); moon.shadow.bias = -0.0004; moon.shadow.radius = 8;
  scene.add(moon, moon.target);
  const barMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const win = new THREE.Group(); win.position.set(3.1, 1.95, 0.6); win.rotation.y = -0.25; scene.add(win);
  for (const [h, y] of [[0.05, 0.3], [0.05, -0.35]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 1.3), barMat); b.position.set(0, y, 0); b.castShadow = true; win.add(b); }
  for (const z of [-0.65, 0, 0.65]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.8, 0.05), barMat); b.position.set(0, 0, z); b.castShadow = true; win.add(b); }
  const wetTex = kTex(256, 384, (g, w, h) => { for (let i = 0; i < 140; i++) { const x = rand() * w, y = rand() * h, l = 6 + rand() * 30; g.strokeStyle = `rgba(200,210,230,${0.1 + rand() * 0.2})`; g.lineWidth = 1 + rand(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand() * 2 - 1, y + l); g.stroke(); } });
  wetTex.wrapT = THREE.RepeatWrapping;
  const wetGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.8), new THREE.MeshBasicMaterial({ map: wetTex, transparent: true, depthWrite: false })); wetGlass.rotation.y = -Math.PI / 2; wetGlass.position.x = 0.02; win.add(wetGlass);
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.003, 1.28), new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.6 }), 14);
  { const sm = new THREE.Matrix4(), sq = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.7); for (let i = 0; i < 14; i++) { sm.compose(V(-0.04, 0.82 - i * 0.12, 0), sq, V(1, 1, 1)); slats.setMatrixAt(i, sm); } }
  slats.castShadow = true; win.add(slats);
  const city = skyline(scene, { center: V(30, 0, 0.6), radius: [70, 220], baseY: -88, small, fog: false, arc: [-0.9, 0.9] });
  const beaconLight = new THREE.SpotLight(0xff2a1f, 0.8, 0, 0.35, 0.6, 0); beaconLight.position.set(12, 2.4, 2.8); beaconLight.target.position.set(0, 1.9, WALL);
  if (!small) { beaconLight.castShadow = true; beaconLight.shadow.mapSize.set(512, 512); }
  scene.add(beaconLight, beaconLight.target);
  const boardSpot = new THREE.SpotLight(0xffe0b0, 7, 6, 0.42, 0.75, 2);
  boardSpot.position.set(0, 3.25, -0.7); boardSpot.target.position.copy(NODES.law);
  boardSpot.castShadow = true; boardSpot.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024); boardSpot.shadow.bias = -0.0003; boardSpot.shadow.radius = 3;
  scene.add(boardSpot, boardSpot.target);
  const glow = new THREE.PointLight(0x5fa8ff, 0.45, 1.6, 2); glow.position.set(0.05, TOP + 0.25, 0.25); scene.add(glow);

  // Dust in the lamp beam.
  const dustN = small ? 140 : 320, dustPos = new Float32Array(dustN * 3), dustV = [];
  for (let i = 0; i < dustN; i++) { dustPos.set([-0.6 + rand() * 1.4, TOP + rand() * 0.75, -0.45 + rand() * 0.9], i * 3); dustV.push(V((rand() - 0.5) * 0.01, (rand() - 0.4) * 0.008, (rand() - 0.5) * 0.01)); }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dg = dc.getContext('2d');
  const grd = dg.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = grd; dg.fillRect(0, 0, 32, 32);
  scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffd7a0, size: 0.0025, map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ---------- The room never goes quiet ----------
  const glowTex = new THREE.CanvasTexture(dc);
  const glowSpr = (color, size) => { const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s2.scale.setScalar(size); return s2; };
  // Traffic running along the red string, case to case.
  const pulses = [];
  for (let i = 0; i < (small ? 10 : 18); i++) { const sp = glowSpr(i % 4 === 0 ? 0xffb340 : 0xff5a4f, 0.035); sp.visible = false; board.add(sp); pulses.push({ sp, u: rand(), v: 0.05 + rand() * 0.08 }); }
  // Wall screens: a threat map and an alert queue, both simulated.
  function wallScreen(x, title, draw) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const bez = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.62, 0.04), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.4, metalness: 0.5 }));
    bez.position.set(x, 2.86, WALL + 0.03); bez.castShadow = true; scene.add(bez);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.56), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(x, 2.86, WALL + 0.052); scene.add(face);
    const light = new THREE.PointLight(0x3a8fd0, 0.35, 2.2, 2); light.position.set(x, 2.86, WALL + 0.5); scene.add(light);
    return (tt) => { g.fillStyle = '#03070b'; g.fillRect(0, 0, 640, 360); g.font = '600 18px "SF Mono", Menlo, monospace'; g.fillStyle = '#7fa6c0'; g.fillText(title, 20, 30); g.fillStyle = '#ff453a'; if (Math.floor(tt * 2) % 2) g.fillRect(612, 18, 10, 10); draw(g, tt); tex.needsUpdate = true; };
  }
  const mapDots = []; for (let i = 0; i < 520; i++) { const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()); const x = 320 + Math.cos(a) * rr * 290 * (0.7 + 0.3 * Math.sin(a * 3)), y = 200 + Math.sin(a) * rr * 130; mapDots.push([x, y]); }
  const arcs = []; for (let i = 0; i < 14; i++) arcs.push({ a: mapDots[(rand() * 520) | 0], b: mapDots[(rand() * 520) | 0], o: rand(), sp: 0.25 + rand() * 0.5, red: rand() < 0.35 });
  const drawMap = wallScreen(-2.45, 'THREAT MAP · SIMULATED', (g, tt) => {
    g.fillStyle = '#1b3a4f'; for (const [x, y] of mapDots) g.fillRect(x, y, 3, 3);
    for (const A of arcs) {
      const k = (tt * A.sp + A.o) % 1, mx = (A.a[0] + A.b[0]) / 2, my = Math.min(A.a[1], A.b[1]) - 70;
      g.strokeStyle = A.red ? 'rgba(255,69,58,.35)' : 'rgba(90,200,250,.3)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(A.a[0], A.a[1]); g.quadraticCurveTo(mx, my, A.b[0], A.b[1]); g.stroke();
      const x = (1 - k) * (1 - k) * A.a[0] + 2 * (1 - k) * k * mx + k * k * A.b[0], y = (1 - k) * (1 - k) * A.a[1] + 2 * (1 - k) * k * my + k * k * A.b[1];
      g.fillStyle = A.red ? '#ff453a' : '#5ac8fa'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      if (k > 0.92) { g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(A.b[0], A.b[1], 6 + (k - 0.92) * 200, 0, 7); g.stroke(); }
    }
  });
  const SEV = [['HIGH', '#ff453a'], ['MED', '#ffb340'], ['LOW', '#5ac8fa'], ['MED', '#ffb340'], ['LOW', '#5ac8fa']];
  const TIT = ['SMB admin share from workstation', 'nmap SYN sweep, 10.0.4.0/24', 'ssh password auth refused x14', 'DNS to newly seen domain', 'service account off-hours login', 'outbound 4444 blocked', 'TLS cert expiring in 7 days', 'EDR: unsigned binary quarantined'];
  const drawQueue = wallScreen(2.45, 'ALERT QUEUE · SIMULATED', (g, tt) => {
    const top = Math.floor(tt * 0.8);
    g.font = '400 17px "SF Mono", Menlo, monospace';
    for (let i = 0; i < 9; i++) { const n = top - i, sv = SEV[((n * 7) % 5 + 5) % 5], ti = TIT[((n * 3) % 8 + 8) % 8]; const y = 64 + i * 33; g.fillStyle = i === 0 && (tt * 0.8) % 1 < 0.4 ? 'rgba(255,255,255,.08)' : 'transparent'; g.fillRect(14, y - 22, 612, 30); g.fillStyle = sv[1]; g.fillText(sv[0], 20, y); g.fillStyle = '#c9d6df'; g.fillText(ti, 90, y); g.fillStyle = '#56707f'; g.fillText(i < 2 ? 'new' : i < 5 ? 'triage' : 'closed', 548, y); }
  });
  // Desk: a phone that keeps buzzing, a firewall with busy port lights.
  const phone = new THREE.Group(); phone.position.set(0.4, TOP + 0.005, 0.3); phone.rotation.y = -0.35; scene.add(phone);
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.009, 0.155), new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.3, metalness: 0.6 })); pBody.castShadow = true; phone.add(pBody);
  const pc = document.createElement('canvas'); pc.width = 256; pc.height = 512; const pg = pc.getContext('2d');
  const pTex = new THREE.CanvasTexture(pc); pTex.colorSpace = THREE.SRGBColorSpace;
  const pScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), new THREE.MeshBasicMaterial({ map: pTex, toneMapped: false })); pScreen.rotation.x = -Math.PI / 2; pScreen.position.y = 0.0047; phone.add(pScreen);
  const pLight = new THREE.PointLight(0x9fd0ff, 0, 0.6, 2); pLight.position.set(0, 0.08, 0); phone.add(pLight);
  const NOTES = [['On-call', 'P2 incident opened'], ['SIEM', '3 new high alerts'], ['Audit', 'Access review due today'], ['Change', 'Patch window 02:00'], ['SOC', 'Phishing report, 1 click']];
  let pNote = -1;
  function drawPhone(on) {
    pg.fillStyle = '#000'; pg.fillRect(0, 0, 256, 512);
    if (on) { const [a, b] = NOTES[pNote % NOTES.length]; pg.fillStyle = '#0d1b2a'; pg.fillRect(0, 0, 256, 512); pg.fillStyle = 'rgba(255,255,255,.14)'; pg.fillRect(16, 150, 224, 110); pg.fillStyle = '#fff'; pg.font = '600 26px -apple-system, sans-serif'; pg.fillText(a, 32, 192); pg.fillStyle = '#c7d3dd'; pg.font = '400 21px -apple-system, sans-serif'; pg.fillText(b, 32, 232); pg.font = '200 64px -apple-system, sans-serif'; pg.fillStyle = '#fff'; pg.fillText('21:47', 50, 100); }
    pTex.needsUpdate = true;
  }
  drawPhone(false);
  const fw = new THREE.Group(); fw.position.set(0.70, TOP + 0.02, 0.18); fw.rotation.y = -0.2; scene.add(fw);
  const fwBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.15), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.45, metalness: 0.7 })); fwBody.castShadow = fwBody.receiveShadow = true; fw.add(fwBody);
  const fwLeds = [];
  for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, 0.002), new THREE.MeshBasicMaterial({ color: 0x25ff7a, toneMapped: false })); l.position.set(-0.098 + i * 0.026, 0.004, 0.0755); fw.add(l); fwLeds.push(l); }

  // Coffee, half drunk, still steaming a little at 21:47.
  const mugPts = []; for (let i = 0; i <= 8; i++) mugPts.push(new THREE.Vector2(0.036 + (i === 0 ? -0.036 : 0), i * 0.0115));
  const mug = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.034, 0), new THREE.Vector2(0.037, 0.09), new THREE.Vector2(0.034, 0.09), new THREE.Vector2(0.031, 0.006), new THREE.Vector2(0, 0.006)], 28), new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.35 }));
  mug.position.set(-0.36, TOP, -0.06); mug.castShadow = true; scene.add(mug);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.031, 24), new THREE.MeshStandardMaterial({ color: 0x2a160b, roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.set(-0.36, TOP + 0.055, -0.06); scene.add(coffee);
  void mugPts;
  const steamN = 25, steamPos = new Float32Array(steamN * 3), steamGeo = new THREE.BufferGeometry();
  for (let i = 0; i < steamN; i++) steamPos.set([-0.36, TOP + 0.06 + rand() * 0.12, -0.06], i * 3);
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  scene.add(new THREE.Points(steamGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.02, map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.1, depthWrite: false })));
  // A 24-inch desk monitor behind the laptop: events per second, simulated.
  const spark = []; for (let i = 0; i < 90; i++) spark.push(0.5);
  const deskMon = kitScreen(512, 300, (g, w, h, tt) => {
    g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fa6c0'; g.font = '600 16px "IBM Plex Mono", Menlo, monospace'; g.fillText('EVENTS / S', 16, 26);
    spark.shift(); spark.push(0.35 + Math.random() * 0.3 + (Math.sin(tt * 0.7) > 0.95 ? 0.3 : 0));
    g.strokeStyle = '#30d158'; g.lineWidth = 2; g.beginPath(); spark.forEach((v, i) => { const x = 16 + i * ((w - 32) / 89), y = h - 30 - v * (h - 80); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = '#ece7dc'; g.font = '600 30px "IBM Plex Mono", Menlo, monospace'; g.fillText((14000 + Math.round(Math.random() * 900)).toLocaleString('en-US'), w - 150, 34);
  });
  const monG = new THREE.Group(); monG.position.set(-0.12, TOP, -0.44); monG.rotation.y = 0.15; scene.add(monG);
  const monScr = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.31), deskMon.mat); monScr.position.set(0, 0.36, 0.012); monG.add(monScr);
  const monBez = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.33, 0.02), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.4, metalness: 0.5 })); monBez.position.y = 0.36; monBez.castShadow = true; monG.add(monBez);
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.03), monBez.material); monStand.position.set(0, 0.1, -0.01); monG.add(monStand);
  const monFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.14), monBez.material); monFoot.position.y = 0.005; monG.add(monFoot);
  // The pile: folders keep landing; sightlines to the laptop, phone and firewall stay clear.
  const sightTargets = [V(0.05, TOP + 0.28, -0.2), V(0.4, TOP + 0.01, 0.3), V(0.7, TOP + 0.03, 0.255)];
  const blockers = [];
  for (const k of ['brief', 'brief2', 'hinge', 'final', 'person2']) for (const ab of ['a', 'b']) for (const to of sightTargets) blockers.push({ from: SHOTS[k][ab][0], to });
  const pile = createPile({ scene, TOP, small, reduced, blockers });
  let activeScene = 'brief';

  // ---------- Laptop screen ----------
  const scr = document.createElement('canvas'); scr.width = 1024; scr.height = 640;
  const sg = scr.getContext('2d');
  const screenTex = new THREE.CanvasTexture(scr); screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  let screenMode = 'idle', lastScreenDraw = -1, laptopScreen = null;
  drawScreen(sg, 1024, 640, 'idle', 0); screenTex.needsUpdate = true;

  // ---------- Models (CC0, Poly Haven) ----------
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
  const place = [
    ['wooden_table_02', [0, 0, 0], 0, [1.6, 1, 1.3]],
    ['classic_laptop', [0.05, TOP, 0.02], 0, 1],
    ['desk_lamp_arm_01', [-0.62, TOP, -0.2], 0.9, 1],
    ['book_encyclopedia_set_01', [0.32, TOP, -0.36], -0.08, 1],
    ['binder_notebook', [-0.42, TOP, 0.2], 0.35, 1],
    ['office_notepads', [-0.08, TOP, 0.33], 0.1, 0.32],
    ['vintage_stapler', [-0.12, TOP, -0.3], 1.1, 1],
    ['modern_arm_chair_01', [0.02, 0, 0.92], Math.PI, 1],
    ['wooden_bookshelf_worn', [-2.45, 0, WALL + 0.3], 0, 1],
    ['potted_plant_02', [2.45, 0, WALL + 0.5], 0.4, 1],
  ];
  const ready = Promise.all(place.map(([name, p, ry, sc]) => new Promise((resolve) => {
    gl.load(`models/${name}.glb`, (g) => {
      const o = g.scene; o.position.set(...p); o.rotation.y = ry;
      if (Array.isArray(sc)) o.scale.set(...sc); else o.scale.setScalar(sc);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        if (m.name === 'classic_laptop_screen' || (m.material && m.material.name === 'classic_laptop_screen')) {
          // The source mesh ships without UVs: project them from its flat XY extent.
          const g = m.geometry, pos = g.attributes.position; g.computeBoundingBox();
          const bb = g.boundingBox, w = bb.max.x - bb.min.x || 1, h = bb.max.y - bb.min.y || 1;
          const uv = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - bb.min.x) / w; uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / h; }
          g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          m.material = screenMat; m.castShadow = false; laptopScreen = m;
        }
      });
      if (name === 'wooden_table_02') tempDesk.visible = false;
      scene.add(o); resolve();
    }, undefined, () => resolve());
  })));

  // ---------- Post-processing ----------
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.26, 0.45, 0.95);
  composer.addPass(bloom);
  let bokeh = null;
  if (!small && !reduced) { bokeh = new BokehPass(scene, camera, { focus: 1.5, aperture: 0.0016, maxblur: 0.006 }); composer.addPass(bokeh); }
  composer.addPass(new OutputPass());

  // ---------- Direction ----------
  const camBase = camera.position.clone();
  const target = { pos: camera.position.clone(), look: look.clone(), spot: NODES.law.clone(), str: 0, screen: 'idle', fov: camera.fov };
  const spotFor = (k) => (k === 'all' ? V(0, 1.85, bz) : NODES[k]);
  let lastLocal = 0;
  function setScroll(sceneName, localP) {
    activeScene = sceneName; lastLocal = localP;
    if (dive) return;
    const s = SHOTS[sceneName] || SHOTS.brief, e = smooth(clamp01(localP));
    target.pos.lerpVectors(s.a[0], s.b[0], e);
    target.look.lerpVectors(s.a[1], s.b[1], e);
    // Portrait phones: panels sit at the bottom, so lift the subject into the upper half of the frame.
    if (small) target.look.y -= target.pos.distanceTo(target.look) * 0.22;
    target.spot.copy(spotFor(s.spot));
    const prev = SHOTS[SCENES[Math.max(0, SCENES.indexOf(sceneName) - 1)]].str;
    target.str = THREE.MathUtils.lerp(Math.min(prev, s.str), s.str, clamp01(localP * 1.6));
    target.screen = s.screen;
    boardSpot.angle = s.spot === 'all' ? 0.75 : 0.42;
  }

  const clock = new THREE.Clock();
  let t = 0, running = false, raf = 0;
  function frame(dt, camHeld = false) {
    const k = 1 - Math.exp(-dt * 2.2);
    if (!camHeld) {
      camBase.lerp(target.pos, k); look.lerp(target.look, k);
      const amp = reduced ? 0 : (camBase.z < -0.3 ? 0.005 : 0.003);
      camera.position.set(camBase.x + wobble(t, amp), camBase.y + wobble(t + 7.1, amp * 0.8), camBase.z + wobble(t + 3.3, amp * 0.5)); camera.lookAt(look);
      if (Math.abs(camera.fov - target.fov) > 0.01) { camera.fov += (target.fov - camera.fov) * k; camera.updateProjectionMatrix(); }
    }
    applyGrade();
    boardSpot.target.position.lerp(target.spot, k);
    strShown += (target.str - strShown) * Math.min(1, k * 1.4);
    strGeo.setDrawRange(0, Math.floor(clamp01(strShown / (ORDER.length - 1)) * strTotal / 6) * 6);
    if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(look);
    if (op && op.phase === 'office') op.tex.needsUpdate = true;
    if (target.screen !== screenMode || t - lastScreenDraw > 0.14) {
      screenMode = target.screen; lastScreenDraw = t;
      drawScreen(sg, 1024, 640, screenMode, t); screenTex.needsUpdate = true;
      drawMap(t); drawQueue(t);
      glow.color.setHex(screenMode === 'alert' ? 0xff3b30 : screenMode === 'idle' ? 0x6fa8ff : screenMode === 'final' ? 0x7fd9a0 : 0x4fe08a);
    }
    glow.intensity = (screenMode === 'final' ? 0.22 : 0.4) + (screenMode === 'alert' ? 0.25 * Math.sin(t * 6) : 0);
    for (let i = 0; i < dustN; i++) {
      const v = dustV[i]; let x = dustPos[i * 3] + v.x * dt * 6, y = dustPos[i * 3 + 1] + v.y * dt * 6, z = dustPos[i * 3 + 2] + v.z * dt * 6;
      if (y > TOP + 0.8 || y < TOP) y = TOP + 0.05 + rand() * 0.7;
      if (x < -0.7 || x > 0.9) x = -0.6 + rand() * 1.4;
      if (z < -0.5 || z > 0.5) z = -0.45 + rand() * 0.9;
      dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    }
    dustGeo.attributes.position.needsUpdate = true;
    for (let i = 0; i < steamN; i++) { let y = steamPos[i * 3 + 1] + dt * 0.03; if (y > TOP + 0.2) y = TOP + 0.06; steamPos[i * 3 + 1] = y; steamPos[i * 3] = -0.36 + Math.sin(y * 40 + i) * 0.008; }
    steamGeo.attributes.position.needsUpdate = true;
    deskMon.update(t, 0.2); city.update(t);
    beaconLight.intensity = t % 2 < 0.6 ? 0.8 : 0;
    wetTex.offset.y = (t * 0.05) % 1;
    for (const ph of photos) ph.g.rotation.z = ph.rot + Math.sin(t * ph.f * Math.PI * 2 + ph.ph) * 0.0105;
    pile.update(t, activeScene);
    const shown = clamp01(strShown / (ORDER.length - 1));
    for (const p of pulses) { p.u = (p.u + p.v * dt) % 1; p.sp.visible = shown > 0.04; if (p.sp.visible) p.sp.position.copy(strCurve.getPointAt(p.u * shown)); }
    const cyc = t % 5, ci = Math.floor(t / 5);
    if (ci !== phone.userData.ci) { phone.userData.ci = ci; pNote++; }
    const on = pNote >= 0 && cyc < 2.6;
    if (on !== phone.userData.on) { phone.userData.on = on; drawPhone(on); }
    pLight.intensity = on ? 0.25 : 0;
    phone.position.x = 0.4 + (on && cyc < 0.6 ? Math.sin(t * 90) * 0.0012 : 0);
    if (Math.floor(t * 12) !== fw.userData.f) { fw.userData.f = Math.floor(t * 12); for (const l of fwLeds) { const q = rand(); l.material.color.setHex(q < 0.08 ? 0xffb020 : q < 0.6 ? 0x25ff7a : 0x062a12); } }
    composer.render();
  }
  function loop() { raf = requestAnimationFrame(loop); const dt = Math.min(clock.getDelta(), 0.05); t += dt; if (op) openingFrame(dt); else if (world) worldFrame(dt); else frame(dt); }

  // ---------- Case worlds: match cut on red (film_script_v2 §3) ----------
  const getWorld = createWorlds(scene.environment, small);
  const worldCam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.02, 600);
  let world = null, worldT = 0, dive = null, fx = null;
  const baseFov = camera.fov, MACRO = lens(100);
  // fx: a timed exposure dip + defocus, used by every cut.
  function grade(t0, dur, from, to, blurFrom, blurTo) { fx = { t0: performance.now() / 1000, dur, from, to, blurFrom, blurTo }; void t0; }
  function applyGrade() {
    if (!fx) return;
    const k = Math.min(1, (performance.now() / 1000 - fx.t0) / fx.dur), e = k * k * (3 - 2 * k);
    renderer.toneMappingExposure = fx.from + (fx.to - fx.from) * e;
    if (bokeh) bokeh.uniforms.maxblur.value = fx.blurFrom + (fx.blurTo - fx.blurFrom) * e;
    if (k >= 1) fx = null;
  }
  function worldFrame(dt) {
    worldT += dt; world.update(worldT, dt);
    const lookAt = world.cam.apply(worldCam, Math.min(worldT, world.cam.end + 30), worldCam.aspect);
    if (bokeh) bokeh.uniforms.focus.value = worldCam.position.distanceTo(lookAt);
    applyGrade(); composer.render();
  }
  function use(sc, cam) {
    renderPass.scene = sc; renderPass.camera = cam;
    if (bokeh) { bokeh.scene = sc; bokeh.camera = cam; bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far; bokeh.uniforms.aspect.value = cam.aspect; }
  }
  // ---------- The opening (film_script_v2 §1.3): tower, floor 22, then the office push onto the laptop ----------
  let op = null;
  function playOpening({ canvas, onOffice }) {
    return new Promise((resolve) => {
      const o = createOpening({ env: scene.environment, small });
      op = { o, t: 0, phase: 'ext', canvas, onOffice, resolve, tex: null };
      worldCam.aspect = innerWidth / innerHeight; worldCam.updateProjectionMatrix();
      use(o.scene, worldCam); renderer.toneMappingExposure = 1; fx = null;
      if (bokeh) bokeh.uniforms.maxblur.value = 0.004;
      start();
    });
  }
  function toOffice() {
    use(scene, camera);
    if (!laptopScreen) { endOpening(); return; }
    op.phase = 'office'; op.t0 = op.t;
    op.tex = new THREE.CanvasTexture(op.canvas); op.tex.colorSpace = THREE.SRGBColorSpace; screenMat.map = op.tex; screenMat.needsUpdate = true;
    // The push ends square on the screen, close enough that it fills a 50 mm frame (never under 0.30 m).
    laptopScreen.updateWorldMatrix(true, false);
    const bb = new THREE.Box3().setFromObject(laptopScreen), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const n = new THREE.Vector3(0, 0.42, 1).normalize(), h = Math.max(0.12, Math.hypot(sz.y, sz.z));
    const fov50 = fovFor(50, camera.aspect) * Math.PI / 180;
    const d = Math.max(0.3, (h / 2) / Math.tan(fov50 / 2) * 0.92);
    op.from = V(-0.6, 1.30, 1.5); op.fromLook = c.clone().add(V(0.15, -0.05, 0)); op.to = c.clone().addScaledVector(n, d); op.toLook = c;
    op.onOffice?.();
  }
  function openingFrame(dt) {
    op.t += dt;
    if (op.phase === 'ext') {
      const L = op.o.update(op.t, dt, worldCam);
      if (bokeh) bokeh.uniforms.focus.value = worldCam.position.distanceTo(L);
      composer.render();
      if (op.t >= op.o.END) toOffice();
      return;
    }
    const u = Math.min(1, (op.t - op.t0) / 1.5), e = u * u * (3 - 2 * u);
    camera.position.lerpVectors(op.from, op.to, e);
    camera.position.x += wobble(op.t, 0.004 * (1 - e)); camera.position.y += wobble(op.t + 7.1, 0.003 * (1 - e));
    look.lerpVectors(op.fromLook, op.toLook, e); camera.lookAt(look);
    camera.fov = fovFor(35 + 15 * e, camera.aspect); camera.updateProjectionMatrix();
    if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(look);
    frame(dt, true);
    if (u >= 1) endOpening();
  }
  function endOpening() {
    if (!op) return;
    const o = op; op = null;
    screenMat.map = screenTex; screenMat.needsUpdate = true; o.tex?.dispose();
    use(scene, camera); camBase.copy(camera.position); target.fov = baseFov;
    if (o.phase !== 'office') o.onOffice?.();
    stop(); o.resolve();
  }
  function cancelOpening() { if (!op) return; endOpening(); snap(); camera.fov = baseFov; camera.updateProjectionMatrix(); }
  function prefetch(key) { if (NODES[key]) getWorld(key); }
  // Dive: push in and zoom to a 100 mm macro, ending 0.30 m from the card's pin head; light falls away.
  function diveTo(key) {
    const n = NODES[key]; if (!n) return;
    dive = key; const pinHead = n.clone().setY(n.y + 0.104).setZ(bz + 0.022);
    target.pos.copy(pinHead).add(V(0, 0, 0.30)); target.look.copy(pinHead); target.spot.copy(n); target.fov = MACRO;
    boardSpot.angle = 0.25;
    if (!reduced) setTimeout(() => grade(0, 0.25, 1, 0.15, 0.006, 0.03), 450);
  }
  function show(key) {
    world = getWorld(key); worldT = 0; world.reset?.();
    worldCam.aspect = innerWidth / innerHeight;
    if (reduced) { worldT = world.cam.end; world.update(worldT, 0); world.cam.apply(worldCam, worldT, worldCam.aspect); use(world.scene, worldCam); renderer.toneMappingExposure = 1; composer.render(); return; }
    world.update(0, 0); world.cam.apply(worldCam, 0, worldCam.aspect); use(world.scene, worldCam);
    renderer.toneMappingExposure = 0.15; grade(0, 0.6, 0.15, 1, 0.03, 0.006);
  }
  // Out: the world camera backs off into the dark, then the office reopens on the pin, in macro, and eases out.
  function exitWorld() {
    if (!world) return;
    if (!reduced) grade(0, 0.35, renderer.toneMappingExposure, 0.15, bokeh ? bokeh.uniforms.maxblur.value : 0, 0.03);
  }
  function leave() {
    world = null; dive = null; use(scene, camera);
    if (reduced) { renderer.toneMappingExposure = 1; target.fov = baseFov; snap(); return; }
    renderer.toneMappingExposure = 0.15; grade(0, 0.55, 0.15, 1, 0.03, 0.006);
    target.fov = baseFov; boardSpot.angle = 0.42;
  }
  // Each visited case card gets a red-ink FILED stamp.
  const filed = new Set();
  function stamp(key) {
    if (filed.has(key)) return; filed.add(key);
    const c = cardMeshes.find((x) => x.key === key); if (!c) return;
    const img = c.mesh.material.map.image, g = img.getContext('2d');
    g.save(); g.translate(img.width * 0.68, img.height * 0.68); g.rotate(-0.14);
    g.globalAlpha = 0.85; g.strokeStyle = '#b3261e'; g.fillStyle = '#b3261e'; g.lineWidth = 6;
    g.strokeRect(-130, -46, 260, 92); g.font = '800 64px "IBM Plex Mono", Menlo, monospace'; g.textAlign = 'center'; g.fillText('FILED', 0, 23);
    g.restore(); c.mesh.material.map.needsUpdate = true;
    if (!running && !world) snap();
  }
  // Click on the board: which case card is under the pointer?
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitCards = cardMeshes.map((c) => c.mesh);
  function pick(x, y) {
    if (world) return null;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hitCards, false)[0];
    return h ? cardMeshes.find((c) => c.mesh === h.object).key : null;
  }
  function snap() {
    camBase.copy(target.pos); camera.position.copy(target.pos); look.copy(target.look); camera.lookAt(look);
    boardSpot.target.position.copy(target.spot); strShown = target.str;
    t = 1;
    // Reduced motion: one still of the tower (EXT-1 at 2 s, floor 22 half red) behind the first panel.
    if (reduced && !world && activeScene === 'brief' && scrollY < innerHeight * 0.3) {
      still ||= createOpening({ env: scene.environment, small });
      worldCam.aspect = innerWidth / innerHeight; still.update(2.0, 0, worldCam);
      use(still.scene, worldCam); composer.render(); use(scene, camera); return;
    }
    frame(0.016);
  }
  let still = null;
  function start() { if (running || reduced) return; running = true; clock.getDelta(); loop(); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  ready.then(() => { if (reduced) snap(); });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    worldCam.aspect = innerWidth / innerHeight; worldCam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    if (reduced) { if (world) worldFrame(0); else snap(); }
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  return { setScroll, start, stop, snap, ready, diveTo, show, leave, exitWorld, pick, prefetch, stamp, playOpening, cancelOpening };
}
