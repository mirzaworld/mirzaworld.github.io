import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const C = {
  void: 0x07090c, graphite: 0x151a21, steel: 0x7b8794, paper: 0xece7dc,
  red: 0xff4438, cyan: 0x3fd0c9, amber: 0xf2b450,
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
const band = (p, a, b) => clamp01((p - a) / (b - a));

// Seeded random so the world looks the same on every visit.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Chapter origins along a corridor.
const O = {
  table: V(0, 0, 0), risk: V(0, 0, -90), packets: V(0, 0, -180),
  signals: V(0, 0, -270), privilege: V(0, 0, -360), person: V(0, 0, -450),
};

// Camera keyframes per scroll scene: [fromPos, fromLook, toPos, toLook] relative to a chapter origin,
// plus where the shadow-casting key light sits for that scene.
const SHOTS = {
  brief:     { o: 'table', a: [V(-7, 2.4, 7), V(0, 0.2, 0)], b: [V(2.5, 2.6, 6), V(1, 0.2, 0)], light: V(0, 9, 1.5), angle: 0.5 },
  brief2:    { o: 'table', a: [V(2, 3.6, 3.2), V(0.6, 0.2, 0)], b: [V(0.6, 4.6, 1.4), V(0.4, 0.2, -0.2)], light: V(0, 9, 1.5), angle: 0.5 },
  hinge:     { o: 'table', a: [V(0, 4.5, 11), V(0, 4.5, 0)], b: [V(-5, 6, 13), V(0, 5.5, 0)], light: V(-8, 7, 4), angle: 0.75 },
  hinge2:    { o: 'table', a: [V(-3, 7, 18), V(0, 5.5, 0)], b: [V(0, 9, 26), V(0, 5.5, 0)], light: V(-8, 9, 4), angle: 0.8 },
  risk:      { o: 'risk', a: [V(13, 7, 15), V(0, 1.5, 0)], b: [V(-11, 4.5, 11), V(0, 1.2, 0)], light: V(-12, 8, 7), angle: 0.8 },
  packets:   { o: 'packets', a: [V(10, 6, 14), V(0, 1.5, 0)], b: [V(-7, 4, 9), V(2, 1.2, 0)], light: V(0, 11, 2), angle: 0.7 },
  signals:   { o: 'signals', a: [V(0, 6, 16), V(0, 1, 0)], b: [V(3, 0.7, 8), V(0, 0.6, -6)], light: V(-14, 3.5, 2), angle: 0.9 },
  privilege: { o: 'privilege', a: [V(9, 4, 10), V(0, 2, 0)], b: [V(-6, 3, 7), V(0, 2, 0)], light: V(2, 10, 6), angle: 0.6 },
  person:    { o: 'person', a: [V(0, 9, 14), V(0, 0, 0)], b: [V(0, 14, 6), V(0, 0, 0)], light: V(0, 9, 8), angle: 0.8 },
  person2:   { o: 'person', a: [V(0, 16, 4), V(0, 0, 0)], b: [V(0, 18, 0.5), V(0, 0, 0)], light: V(0, 10, 7), angle: 0.8 },
  final:     { o: 'person', a: [V(0, 3, 9), V(0, 1, 0)], b: [V(0, 1.6, 5), V(0, 1, 0)], light: V(0, 8, 5), angle: 0.5 },
};

export function createStage(canvas, { reduced }) {
  const small = innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.void);
  scene.fog = new THREE.FogExp2(C.void, 0.03);

  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 400);
  camera.position.set(-7, 2.4, 7);
  const look = V(0, 0.2, 0);

  // Lights: dim sky fill, one travelling shadow-casting key, and accent lights per chapter.
  scene.add(new THREE.HemisphereLight(0x9fb4c8, 0x050607, 0.22));
  const key = new THREE.SpotLight(0xfff4e6, 110, 60, 0.5, 0.5, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.camera.near = 1; key.shadow.camera.far = 60;
  scene.add(key, key.target);

  // Shared materials
  const M = {
    floor: new THREE.MeshStandardMaterial({ color: 0x0c1015, roughness: 0.85, metalness: 0.1 }),
    graphite: new THREE.MeshStandardMaterial({ color: C.graphite, roughness: 0.55, metalness: 0.6 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xb9b3a7, roughness: 0.95, metalness: 0 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.6, metalness: 0.05 }),
    cyanGlow: new THREE.MeshStandardMaterial({ color: 0x0b2b2a, emissive: C.cyan, emissiveIntensity: 2.2 }),
    redGlow: new THREE.MeshStandardMaterial({ color: 0x2a0b0a, emissive: C.red, emissiveIntensity: 3 }),
    amberGlow: new THREE.MeshStandardMaterial({ color: 0x2a1f0a, emissive: C.amber, emissiveIntensity: 2.4 }),
  };

  // One endless floor receives every shadow.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 600), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.2, -220); floor.receiveShadow = true;
  scene.add(floor);
  const grid = new THREE.GridHelper(600, 300, 0x1a222b, 0x10161c);
  grid.position.set(0, -2.19, -220); grid.material.transparent = true; grid.material.opacity = 0.35;
  scene.add(grid);

  const updaters = []; // per-frame chapter animations: fn(t, dt, p)
  const near = (o) => camera.position.distanceTo(o) < 75;

  // ---------- Chapter A: the table (law) that becomes a network (the breach) ----------
  {
    const g = new THREE.Group(); g.position.copy(O.table); scene.add(g);
    const table = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 5), M.wood);
    table.castShadow = table.receiveShadow = true; g.add(table);
    for (const [x, z] of [[-6.6, -2.2], [6.6, -2.2], [-6.6, 2.2], [6.6, 2.2]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2, 0.25), M.wood);
      leg.position.set(x, -1.17, z); leg.castShadow = true; g.add(leg);
    }
    const ledger = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 1.6), new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.7 }));
    ledger.position.set(-3.8, 0.35, 0.6); ledger.rotation.y = 0.2; ledger.castShadow = true; g.add(ledger);

    const N = small ? 34 : 54;
    const sheetGeo = new THREE.BoxGeometry(0.85, 0.012, 1.15);
    const sheets = [], from = [], to = [], rotFrom = [];
    for (let i = 0; i < N; i++) {
      const stack = i % 6;
      const sx = -1.5 + (stack % 3) * 2.2 + (rand() - 0.5) * 0.3, sz = stack < 3 ? -0.9 : 1.1;
      const y = 0.19 + Math.floor(i / 6) * 0.03;
      from.push(V(sx + (rand() - 0.5) * 0.15, y, sz + (rand() - 0.5) * 0.15));
      rotFrom.push((rand() - 0.5) * 0.5);
      // Network layout: a loose sphere above the table.
      const phi = Math.acos(1 - 2 * (i + 0.5) / N), th = Math.PI * (1 + Math.sqrt(5)) * i;
      to.push(V(Math.cos(th) * Math.sin(phi) * 6.5, 5.5 + Math.cos(phi) * 3.2, Math.sin(th) * Math.sin(phi) * 3.5));
      const m = new THREE.Mesh(sheetGeo, i === 0 ? M.paper.clone() : M.paper);
      m.castShadow = true; m.receiveShadow = true; g.add(m); sheets.push(m);
    }
    // Edges between nearest neighbours in the network layout.
    const pairs = [];
    for (let i = 0; i < N; i++) {
      const d = to.map((v, j) => [v.distanceTo(to[i]), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 3);
      for (const [, j] of d) if (i < j || !pairs.some(([a, b]) => a === j && b === i)) pairs.push([i, j]);
    }
    const edgePos = new Float32Array(pairs.length * 6);
    const edgeGeo = new THREE.BufferGeometry(); edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePos, 3));
    const edgeMat = new THREE.LineBasicMaterial({ color: C.steel, transparent: true, opacity: 0 });
    const edges = new THREE.LineSegments(edgeGeo, edgeMat); g.add(edges);
    // Breach particles travel outward from node 0 along edges (BFS order).
    const order = [0], seen = new Set([0]);
    for (let k = 0; k < order.length; k++) for (const [a, b] of pairs) {
      const n = a === order[k] ? b : b === order[k] ? a : -1;
      if (n >= 0 && !seen.has(n)) { seen.add(n); order.push(n); }
    }
    const pCount = small ? 60 : 140;
    const pGeo = new THREE.BufferGeometry(); const pPos = new Float32Array(pCount * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ color: C.red, size: 0.14, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const parts = new THREE.Points(pGeo, pMat); g.add(parts);
    const pData = Array.from({ length: pCount }, () => ({ e: Math.floor(rand() * pairs.length), s: rand() }));
    const acis = sheets[0].material;

    const tmp = new THREE.Vector3();
    updaters.push((t, dt, p) => {
      if (!near(O.table)) return;
      const lift = smooth(band(p.hinge, 0.05, 0.75));
      const spread = smooth(band(p.hinge2, 0, 0.5));
      for (let i = 0; i < N; i++) {
        const s = sheets[i];
        tmp.lerpVectors(from[i], to[i], lift);
        tmp.y += Math.sin(t * 0.6 + i) * 0.05 * lift;
        s.position.copy(tmp);
        s.rotation.set(lift * (Math.PI / 2 - 0.2) * Math.sin(i), rotFrom[i] * (1 - lift) + lift * t * 0.05, 0);
      }
      for (let k = 0; k < pairs.length; k++) {
        const a = sheets[pairs[k][0]].position, b = sheets[pairs[k][1]].position;
        edgePos.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
      }
      edgeGeo.attributes.position.needsUpdate = true;
      edgeMat.opacity = 0.55 * lift;
      // The unpatched node: amber, then red.
      const hot = band(p.hinge, 0.45, 0.8), breach = band(p.hinge2, 0, 0.35);
      acis.emissive.setHex(breach > 0 ? C.red : C.amber);
      acis.emissiveIntensity = (hot * 2.5 + breach * 1.5) * (0.85 + 0.15 * Math.sin(t * 4));
      // Breach spreading, then frozen.
      const reach = Math.max(1, Math.floor(spread * pairs.length));
      pMat.opacity = breach * (1 - band(p.hinge2, 0.7, 1) * 0.6);
      for (let i = 0; i < pCount; i++) {
        const d = pData[i];
        const e = pairs[d.e % reach];
        d.s = (d.s + dt * 0.5 * (1 - band(p.hinge2, 0.65, 0.8))) % 1;
        const a = sheets[e[0]].position, b = sheets[e[1]].position;
        tmp.lerpVectors(a, b, d.s);
        pPos.set([tmp.x, tmp.y, tmp.z], i * 3);
      }
      pGeo.attributes.position.needsUpdate = true;
    });
  }

  // Cyan firewall planes between chapters.
  const fwMat = new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.06, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const z of [-45, -135, -225, -315, -405]) {
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(40, 18), fwMat); fw.position.set(0, 4, z); scene.add(fw);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(40, 18)), new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.25 }));
    edge.position.copy(fw.position); scene.add(edge);
  }

  // ---------- Chapter B: risk, in dollars (ledger towers whose shadows shorten) ----------
  {
    const g = new THREE.Group(); g.position.copy(O.risk); scene.add(g);
    const cols = 9, rows = 6, count = cols * rows;
    const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 1, 0.8), new THREE.MeshStandardMaterial({ color: 0x8a96a6, roughness: 0.55, metalness: 0.15 }), count);
    bars.castShadow = bars.receiveShadow = true; g.add(bars);
    const heights = [], targeted = [];
    for (let i = 0; i < count; i++) { heights.push(0.6 + Math.pow(rand(), 2.2) * 7); targeted.push(false); }
    // The biggest risks get treated.
    heights.map((h, i) => [h, i]).sort((a, b) => b[0] - a[0]).slice(0, 9).forEach(([, i]) => { targeted[i] = true; });
    const ringGeo = new THREE.TorusGeometry(0.75, 0.05, 8, 40);
    const rings = [];
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      if (!targeted[i]) continue;
      const r = new THREE.Mesh(ringGeo, M.cyanGlow); r.rotation.x = Math.PI / 2; g.add(r); rings.push([r, i]);
    }
    const pos = (i) => V((i % cols - (cols - 1) / 2) * 1.5, 0, (Math.floor(i / cols) - (rows - 1) / 2) * 1.5);
    updaters.push((t, dt, p) => {
      if (!near(O.risk)) return;
      const treat = smooth(band(p.risk, 0.25, 0.8));
      for (let i = 0; i < count; i++) {
        const h = heights[i] * (targeted[i] ? 1 - 0.68 * treat : 1);
        const v = pos(i);
        m4.compose(V(v.x, -2.2 + h / 2, v.z), new THREE.Quaternion(), V(1, h, 1));
        bars.setMatrixAt(i, m4);
        bars.setColorAt(i, col.setHex(targeted[i] ? (treat > 0.95 ? 0x3f7f7b : 0x9a6a2c) : 0x8a96a6));
      }
      bars.instanceMatrix.needsUpdate = true; if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
      for (const [r, i] of rings) {
        const v = pos(i); const h = heights[i] * (1 - 0.68 * treat);
        const y = THREE.MathUtils.lerp(9, -2.2 + h + 0.1, smooth(band(p.risk, 0.15, 0.6)));
        r.position.set(v.x, y, v.z); r.rotation.z = t * 0.8;
      }
    });
    const amber = new THREE.PointLight(C.amber, 30, 18, 2); amber.position.set(4, 3, 4); g.add(amber);
  }

  // ---------- Chapter C: packets don't lie (data-centre bay, attacker isolated) ----------
  {
    const g = new THREE.Group(); g.position.copy(O.packets); scene.add(g);
    const rackGeo = new THREE.BoxGeometry(1.1, 3.2, 1.1);
    const racks = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(rackGeo, M.graphite);
      m.position.set(-5 + i * 2, -0.6, r === 0 ? -2.5 : 2.5); m.castShadow = m.receiveShadow = true; g.add(m); racks.push(m);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.02), M.cyanGlow);
      led.position.set(m.position.x, 0.4 + (i % 3) * 0.25, m.position.z + (r === 0 ? 0.56 : -0.56)); g.add(led);
    }
    const attacker = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), M.redGlow.clone());
    attacker.position.set(7.5, 0.6, -1); attacker.castShadow = true; g.add(attacker);
    const fw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.5, 8), new THREE.MeshStandardMaterial({ color: 0x0b2b2a, emissive: C.cyan, emissiveIntensity: 0.35, transparent: true, opacity: 0.16, depthWrite: false }));
    fw.castShadow = true; g.add(fw);
    // Packet paths from the attacker and between racks.
    const paths = [];
    for (let i = 0; i < 12; i++) paths.push([i < 4 ? attacker.position.clone() : racks[rand() * 12 | 0].position.clone().setY(0.4), racks[rand() * 12 | 0].position.clone().setY(0.4), i < 4]);
    const pk = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 10, 10), new THREE.MeshStandardMaterial({ color: 0x0b2b2a, emissive: C.cyan, emissiveIntensity: 3 }), 48);
    const pkRed = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 10), new THREE.MeshStandardMaterial({ color: 0x2a0b0a, emissive: C.red, emissiveIntensity: 3.5 }), 24);
    g.add(pk, pkRed);
    const lineMat = new THREE.LineBasicMaterial({ color: C.steel, transparent: true, opacity: 0.25 });
    const redLineMat = new THREE.LineBasicMaterial({ color: C.red, transparent: true, opacity: 0.5 });
    for (const [a, b, bad] of paths) g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), bad ? redLineMat : lineMat));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1), tmp = new THREE.Vector3();
    updaters.push((t, dt, p) => {
      if (!near(O.packets)) return;
      const flare = band(p.packets, 0.15, 0.35), wall = smooth(band(p.packets, 0.35, 0.6)), cut = band(p.packets, 0.55, 0.75);
      attacker.material.emissiveIntensity = 0.5 + flare * 1.6 * (0.8 + 0.2 * Math.sin(t * 6));
      attacker.rotation.y = t * 0.4;
      fw.position.set(5.4, 0.1, THREE.MathUtils.lerp(-14, 0, wall));
      redLineMat.opacity = 0.5 * (1 - cut);
      let gi = 0, ri = 0;
      paths.forEach(([a, b, bad], k) => {
        for (let j = 0; j < 4; j++) {
          let s = ((t * 0.35 + j / 4 + k * 0.13) % 1);
          if (bad) {
            const stop = THREE.MathUtils.lerp(1, 0.28, cut); // blocked at the firewall
            s = Math.min(s, stop);
            tmp.lerpVectors(a, b, s);
            m4.compose(tmp, q, cut > 0.98 && s >= stop - 0.001 ? V(0.001, 0.001, 0.001) : one);
            if (ri < 24) pkRed.setMatrixAt(ri++, m4);
          } else {
            tmp.lerpVectors(a, b, s); m4.compose(tmp, q, one);
            if (gi < 48) pk.setMatrixAt(gi++, m4);
          }
        }
      });
      pk.instanceMatrix.needsUpdate = true; pkRed.instanceMatrix.needsUpdate = true;
    });
    const cyan = new THREE.PointLight(C.cyan, 25, 16, 2); cyan.position.set(0, 3, 0); g.add(cyan);
  }

  // ---------- Chapter D: signals below the noise (spectrum terrain) ----------
  {
    const g = new THREE.Group(); g.position.copy(O.signals); scene.add(g);
    const seg = small ? 72 : 120;
    const geo = new THREE.PlaneGeometry(34, 34, seg, seg); geo.rotateX(-Math.PI / 2);
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3a4757, roughness: 0.6, metalness: 0.15, flatShading: true }));
    terrain.castShadow = terrain.receiveShadow = true; terrain.position.y = -1.6; g.add(terrain);
    const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C.cyan, wireframe: true, transparent: true, opacity: 0.06 }));
    wire.position.y = -1.58; g.add(wire);
    const noise = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    noise.rotation.x = -Math.PI / 2; noise.position.y = 1.15; g.add(noise);
    const ridgePts = []; for (let i = 0; i <= 80; i++) ridgePts.push(V(-1.2, 0, 17 - i * 0.425));
    const ridge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ridgePts), 120, 0.07, 6), M.amberGlow);
    g.add(ridge);
    const posAttr = geo.attributes.position, base = posAttr.array.slice();
    updaters.push((t, dt, p) => {
      if (!near(O.signals)) return;
      for (let i = 0; i < posAttr.count; i++) {
        const x = base[i * 3], z = base[i * 3 + 2];
        const zz = z + t * 2.2;
        let h = Math.sin(x * 0.9 + zz * 0.35) * 0.35 + Math.sin(x * 2.3 - zz * 0.8) * 0.18 + Math.sin(zz * 1.7 + x * 0.2) * 0.22;
        h += Math.abs(Math.sin(x * 4.1 + zz * 3.3)) * 0.35;
        posAttr.array[i * 3 + 1] = h * 1.4;
      }
      posAttr.needsUpdate = true; geo.computeVertexNormals();
      ridge.position.y = 0.35 + Math.sin(t * 3) * 0.04;
      M.amberGlow.emissiveIntensity = 0.6 + 2.4 * smooth(band(p.signals, 0.3, 0.75));
      noise.material.opacity = 0.07 - 0.04 * band(p.signals, 0.4, 0.8);
    });
  }

  // ---------- Chapter E: least privilege, proven (rack of isolated containers) ----------
  {
    const g = new THREE.Group(); g.position.copy(O.privilege); scene.add(g);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5, 1.6), M.graphite); rack.position.set(0, 0.3, -1.4); rack.castShadow = rack.receiveShadow = true; g.add(rack);
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8d5, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1 });
    const boxes = [];
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), glass);
      b.position.set((i % 3 - 1) * 2.1, 0.2 + Math.floor(i / 3) * 1.9, 1); b.castShadow = true; g.add(b); boxes.push(b);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), M.cyanGlow); core.position.copy(b.position); g.add(core);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.5 }));
      e.position.copy(b.position); g.add(e);
    }
    const shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(7.6, 5.4, 4.2)), new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.35 }));
    shell.position.set(0, 1.1, 0.4); g.add(shell);
    const probes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.08, 8, 8), M.redGlow, 40); g.add(probes);
    const pd = Array.from({ length: 40 }, () => ({ dir: V(rand() - 0.5, (rand() - 0.3) * 0.6, rand() - 0.5).normalize(), ph: rand() }));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tmp = new THREE.Vector3(), one = V(1, 1, 1);
    updaters.push((t, dt, p) => {
      if (!near(O.privilege)) return;
      const on = band(p.privilege, 0.1, 0.4);
      pd.forEach((d, i) => {
        const s = (t * 0.45 + d.ph) % 1;
        // Fly in from far away, stop at the shell, scatter back.
        const r = s < 0.6 ? THREE.MathUtils.lerp(14, 4.4, s / 0.6) : THREE.MathUtils.lerp(4.4, 7, (s - 0.6) / 0.4);
        tmp.copy(d.dir).multiplyScalar(r); tmp.y += 1.1;
        m4.compose(tmp, q, on > 0 ? one : V(0.001, 0.001, 0.001));
        probes.setMatrixAt(i, m4);
      });
      probes.instanceMatrix.needsUpdate = true;
      shell.material.opacity = 0.25 + 0.3 * Math.abs(Math.sin(t * 2.2)) * on;
      boxes.forEach((b, i) => { b.rotation.y = Math.sin(t * 0.3 + i) * 0.05; });
    });
    const cyan = new THREE.PointLight(C.cyan, 18, 14, 2); cyan.position.set(0, 2, 4); g.add(cyan);
  }

  // ---------- Chapter F: the person (timeline on the floor), and the final node ----------
  {
    const g = new THREE.Group(); g.position.copy(O.person); scene.add(g);
    const tiles = [];
    const tileCols = [C.amber, C.cyan, C.steel, C.cyan];
    for (let i = 0; i < 4; i++) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 2.4), new THREE.MeshStandardMaterial({ color: 0x161c23, emissive: tileCols[i], emissiveIntensity: 0.25, roughness: 0.5, metalness: 0.4 }));
      tile.position.set(-5.4 + i * 3.6, -2, -3.2); tile.castShadow = tile.receiveShadow = true; g.add(tile); tiles.push(tile);
    }
    const line = new THREE.Mesh(new THREE.BoxGeometry(14, 0.04, 0.04), M.cyanGlow); line.position.set(0, -1.95, 1.2); g.add(line);
    const nodes = [];
    for (let i = 0; i < 6; i++) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 24), M.cyanGlow); n.position.set(-6 + i * 2.4, -1.5, 1.2); n.castShadow = true; g.add(n); nodes.push(n);
    }
    const finalNode = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 4), new THREE.MeshStandardMaterial({ color: 0x0b2b2a, emissive: C.cyan, emissiveIntensity: 1.1, roughness: 0.2 }));
    finalNode.position.set(0, small ? -0.6 : -1.2, -1.5); finalNode.castShadow = true; g.add(finalNode);
    updaters.push((t, dt, p) => {
      if (!near(O.person)) return;
      const out = band(p.final, 0.05, 0.6);
      tiles.forEach((tile, i) => { tile.material.emissiveIntensity = 0.25 * (1 - band(out, i * 0.2, i * 0.2 + 0.25)); });
      nodes.forEach((n, i) => { n.position.y = -1.5 + Math.sin(t * 1.2 + i) * 0.06; n.visible = out < 0.9; });
      finalNode.scale.setScalar(0.25 + 0.3 * smooth(band(p.final, 0.1, 0.7)));
      finalNode.rotation.y = t * 0.15; // the only slow motion left
    });
  }

  // ---------- Post-processing ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.6, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Scroll direction ----------
  const p = Object.fromEntries(Object.keys(SHOTS).map((k) => [k, 0]));
  let active = 'brief';
  const target = { pos: camera.position.clone(), look: look.clone(), light: V(0, 9, 1.5), angle: 0.5 };
  function setScroll(scene, localP, progressMap) {
    Object.assign(p, progressMap);
    active = scene in SHOTS ? scene : active;
    const s = SHOTS[active], o = O[s.o], e = smooth(clamp01(localP));
    target.pos.lerpVectors(s.a[0], s.b[0], e).add(o);
    target.look.lerpVectors(s.a[1], s.b[1], e).add(o);
    target.light.copy(s.light).add(o);
    target.angle = s.angle;
  }

  const clock = new THREE.Clock();
  let t = 0, running = false, raf = 0;
  function frame(dt) {
    const k = 1 - Math.exp(-dt * 2.6);
    camera.position.lerp(target.pos, k);
    look.lerp(target.look, k);
    camera.lookAt(look);
    key.position.lerp(target.light, k);
    key.target.position.lerp(target.look, k);
    key.angle += (target.angle - key.angle) * k;
    key.intensity = 3.2 * Math.pow(key.position.distanceTo(key.target.position), 1.6); // same exposure in every chapter
    for (const u of updaters) u(t, dt, p);
    composer.render();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt; frame(dt);
  }
  function snap() { // reduced motion: jump to the shot and draw one still frame
    camera.position.copy(target.pos); look.copy(target.look); key.position.copy(target.light); key.target.position.copy(target.look); key.angle = target.angle;
    key.intensity = 3.2 * Math.pow(key.position.distanceTo(key.target.position), 1.6);
    camera.lookAt(look);
    t = 2.5;
    for (const u of updaters) u(t, 0, p);
    composer.render();
  }
  function start() { if (running || reduced) return; running = true; clock.getDelta(); loop(); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    bloom.resolution.set(innerWidth / 2, innerHeight / 2);
    if (reduced) snap();
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

  return { setScroll, start, stop, snap };
}
