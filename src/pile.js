// "Someone keeps dropping files": case folders dropped onto the desk from just out of frame, at a doubling
// rate, more of them AI-driven as the pile grows (film_script_v3 D2). Real rigid-body physics (cannon-es):
// a short fall with air drag, a flat landing, a little slide, then sleep. Nothing is moved by hand on camera:
// the squared FILED stacks replace the pile only while the desk is out of the camera's view.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { seeded } from './kit.js';

const LABELS = ['Unpatched server', 'Vendor breach', 'MFA fatigue', 'Ransomware', 'Cloud misconfig', 'Access recert', 'Deepfake CEO call', 'Prompt injection', 'LLM data leak', 'Model supply chain', 'AI phishing kit', 'Shadow AI', 'Voice clone fraud', 'Agent over-permission', 'Data poisoning', 'Jailbreak'];
const TOTAL = { brief: 1, brief2: 3, hinge: 7, hinge2: 15, risk: 31, packets: 48 };   // cumulative
const SEQ = ['brief', 'brief2', 'hinge', 'hinge2', 'risk', 'packets'];
const GAP = 0.45;   // seconds between drops, never less
const FW = 0.31, FH = 0.014, FD = 0.235; // folder size (m)

function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d');
  const tabs = ['#d9c08c', '#d9c08c', '#c0392b', '#d9c08c', '#2f6db3', '#d9c08c', '#d9c08c', '#d9c08c', '#c0392b', '#d9c08c'];
  const rr = seeded(51);
  LABELS.forEach((lab, i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 512;
    g.fillStyle = '#d9c08c'; g.fillRect(x, y, 512, 512);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(120,90,40,${rr() * 0.06})`; g.fillRect(x + rr() * 512, y + rr() * 512, 2, 2); }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + 470, 512, 4);
    g.fillStyle = tabs[i % tabs.length]; g.fillRect(x + 300, y, 180, 56); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x + 300, y + 54, 180, 3);
    g.fillStyle = '#fbfaf6'; g.fillRect(x + 36, y + 70, 440, 76); g.strokeStyle = 'rgba(0,0,0,.15)'; g.strokeRect(x + 36, y + 70, 440, 76);
    g.fillStyle = '#1d1d1f'; g.font = `600 ${lab.length > 16 ? 34 : 40}px "IBM Plex Mono", Menlo, monospace`; g.fillText(lab, x + 52, y + 122);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createPile({ scene, TOP, small, reduced, blockers }) {
  const r = seeded(1218);
  const CAP = small ? 24 : 48;
  const geo = new THREE.BoxGeometry(FW, FH, FD);
  // Edges are paper edges, not a squashed copy of the cover: point the four side faces at a plain strip.
  { const uv = geo.attributes.uv; for (const f of [0, 1, 4, 5]) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, 0.5, 0.075); uv.needsUpdate = true; }
  const cell = new Float32Array(CAP * 2);
  const mat = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.25 + aCell;\n#endif');
  };
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  const mesh = new THREE.InstancedMesh(geo, mat, CAP); mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);

  // ---------- Physics world: floor, desk top, and the things already on the desk ----------
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0), allowSleep: true });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 20; world.solver.tolerance = 0.0002;
  const paper = new CANNON.Material('paper'), wood = new CANNON.Material('wood');
  world.addContactMaterial(new CANNON.ContactMaterial(paper, paper, { friction: 0.55, restitution: 0.02 }));
  world.addContactMaterial(new CANNON.ContactMaterial(paper, wood, { friction: 0.42, restitution: 0.04 }));
  const fixed = (hx, hy, hz, x, y, z, ry = 0) => {
    const b = new CANNON.Body({ mass: 0, material: wood, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
    b.position.set(x, y, z); b.quaternion.setFromEuler(0, ry, 0); world.addBody(b); return b;
  };
  const floor = new CANNON.Body({ mass: 0, material: wood, shape: new CANNON.Plane() }); floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); world.addBody(floor);
  fixed(0.912, 0.025, 0.455, 0, TOP - 0.025, 0);            // desk top
  fixed(0.33, 0.016, 0.24, 0.05, TOP + 0.016, 0.02);         // laptop base
  fixed(0.33, 0.27, 0.03, 0.05, TOP + 0.27, -0.2, 0);        // laptop screen
  fixed(0.27, 0.12, 0.08, 0.57, TOP + 0.12, -0.34, -0.08);   // encyclopedias
  fixed(0.28, 0.18, 0.03, -0.12, TOP + 0.18, -0.45, 0.15);   // desk monitor
  fixed(0.04, 0.045, 0.04, -0.36, TOP + 0.045, -0.06);       // mug
  fixed(0.06, 0.03, 0.06, -0.62, TOP + 0.03, -0.2);          // lamp base
  fixed(0.13, 0.025, 0.08, 0.70, TOP + 0.045, 0.18, -0.2);   // firewall
  fixed(0.04, 0.005, 0.075, 0.40, TOP + 0.01, 0.30, -0.35);  // phone

  // Landing targets: desk zones that keep the laptop, phone and firewall in view, plus the floor either side.
  const ray = new THREE.Ray(), bb = new THREE.Box3(), hit = new THREE.Vector3();
  let zones = [
    { x: -0.66, z: 0.25, y: TOP }, { x: -0.70, z: 0.0, y: TOP }, { x: 0.68, z: -0.07, y: TOP }, { x: 0.66, z: 0.40, y: TOP }, { x: -0.30, z: 0.39, y: TOP },
  ];
  zones = zones.filter((s) => {
    bb.min.set(s.x - 0.17, s.y, s.z - 0.13); bb.max.set(s.x + 0.17, s.y + 0.18, s.z + 0.13);
    for (const { from, to } of blockers) { ray.origin.copy(from); ray.direction.copy(to).sub(from).normalize(); const p = ray.intersectBox(bb, hit); if (p && p.distanceTo(from) < to.distanceTo(from)) return false; }
    return true;
  });
  const floorZones = [{ x: -1.15, z: -0.05, y: 0 }, { x: 1.1, z: 0.3, y: 0 }];
  // Never start a stack inside something: drop zones whose folder footprint overlaps a fixed body.
  const solids = world.bodies.filter((b) => b.mass === 0 && b.shapes[0] instanceof CANNON.Box && b.position.y > TOP);
  zones = zones.filter((z) => !solids.some((b) => { const he = b.shapes[0].halfExtents, top = b.position.y + he.y; return top > z.y + 0.002 && Math.abs(b.position.x - z.x) < he.x + FW / 2 + 0.02 && Math.abs(b.position.z - z.z) < he.z + FD / 2 + 0.02; }));

  const F = [];
  const shape = new CANNON.Box(new CANNON.Vec3(FW / 2, FH / 2, FD / 2));
  function pickCell(n) { const ai = n > 7 ? r() < 0.8 : r() < 0.15; const i = n === 0 ? 0 : ai ? 6 + ((r() * 10) | 0) : 1 + ((r() * 5) | 0); return [(i % 4) * 0.25, 0.75 - Math.floor(i / 4) * 0.25]; }
  function body() {
    const b = new CANNON.Body({ mass: 0.18, material: paper, shape, linearDamping: 0.08, angularDamping: 0.7, sleepSpeedLimit: 0.05, sleepTimeLimit: 0.3 });
    world.addBody(b); return b;
  }
  function register(b) {
    const n = F.length, [cu, cv] = pickCell(n);
    cell[n * 2] = cu; cell[n * 2 + 1] = cv; geo.attributes.aCell.needsUpdate = true;
    F.push({ b }); mesh.count = F.length;
  }
  // A drop: from just out of frame above and to the left of a zone, short arc, nearly flat, a little yaw.
  const load = new Map();
  function toss() {
    if (F.length >= CAP) return;
    let all = zones.map((z, k) => ({ z, k })).filter(({ k }) => (load.get(k) || 0) < 9);
    if (!all.length) all = floorZones.map((z, k) => ({ z, k: 100 + k }));
    const { z: z0, k } = all[(r() * all.length) | 0]; load.set(k, (load.get(k) || 0) + 1);
    const target = new CANNON.Vec3(z0.x + (r() - 0.5) * 0.06, z0.y + 0.02, z0.z + (r() - 0.5) * 0.06);
    const start = new CANNON.Vec3(target.x - 0.28 - r() * 0.1, TOP + 0.62 + r() * 0.08, target.z + (r() - 0.5) * 0.08), T = 0.5 + r() * 0.06;
    const b = body(); b.position.copy(start);
    b.quaternion.setFromEuler((r() - 0.5) * 0.12, (r() - 0.5) * 0.8, (r() - 0.5) * 0.12);
    b.velocity.set((target.x - start.x) / T, (target.y - start.y) / T + 0.5 * 9.81 * T, (target.z - start.z) / T);
    b.angularVelocity.set((r() - 0.5) * 0.3, (r() - 0.5) * 1.6, (r() - 0.5) * 0.3);
    register(b);
  }
  // Already there (jumping ahead, or reduced motion): squared, sleeping stacks; no interpenetration.
  const height = new Map();
  function place() {
    if (F.length >= CAP) return;
    const all = zones.concat(floorZones), z0 = all[F.length % all.length], k = all.indexOf(z0), h = height.get(k) || 0; height.set(k, h + 1);
    const b = body(); b.position.set(z0.x + (r() - 0.5) * 0.03, z0.y + FH / 2 + h * (FH + 0.0004), z0.z + (r() - 0.5) * 0.03);
    b.quaternion.setFromEuler(0, (r() - 0.5) * 0.35, 0); b.sleep(); register(b);
  }

  // Tidy targets: four squared stacks with FILED bands.
  const stacks = [{ x: -0.66, z: 0.24, y: TOP }, { x: 0.68, z: -0.07, y: TOP }, { x: -1.15, z: -0.05, y: 0 }, { x: 1.1, z: 0.3, y: 0 }];
  const bandTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#efe9dc'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#b3261e'; g.font = '800 40px "IBM Plex Mono", Menlo, monospace'; g.fillText('FILED', 66, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const bands = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, FD + 0.01), new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.8 }), 4); bands.visible = false; scene.add(bands);
  if (reduced) for (let i = 0; i < CAP; i++) place();

  let released = 0, queue = [], reached = -1, filedOn = false, last = -1, nextAt = 0;
  function sectionReached(name, now, instant) {
    const i = SEQ.indexOf(name); if (i <= reached) return;
    const want = Math.min(CAP, TOTAL[SEQ[i]]), add = want - released - queue.length;
    if (instant) { for (let j = 0; j < Math.max(0, add - 3); j++) { place(); released++; } }
    for (let j = 0; j < Math.min(add, instant ? 3 : add); j++) queue.push(1);
    reached = i;
  }
  // FILED: four squared stacks with a band, swapped in only while none of the desk is on screen.
  const deskBox = new THREE.Box3(new THREE.Vector3(-1.4, 0, -0.6), new THREE.Vector3(1.4, TOP + 0.4, 0.7));
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  function file() {
    filedOn = true; queue = [];
    F.forEach((f, i) => { const st = stacks[i % 4], hh = Math.floor(i / 4); f.b.position.set(st.x, st.y + FH / 2 + hh * (FH + 0.0004), st.z); f.b.quaternion.set(0, 0, 0, 1); f.b.velocity.setZero(); f.b.angularVelocity.setZero(); f.b.sleep(); });
    stacks.forEach((st, i) => { const n = Math.ceil((F.length - i) / 4); const hgt = Math.max(0.02, n * (FH + 0.0004) + 0.004); m.compose(p.set(st.x, st.y + hgt / 2, st.z), q.identity(), new THREE.Vector3(1, hgt, 1)); bands.setMatrixAt(i, m); });
    bands.instanceMatrix.needsUpdate = true; bands.visible = F.length >= 4;
  }
  function update(t, active, camera) {
    const dt = last < 0 ? 0 : Math.min(0.05, t - last); last = t;
    if (!reduced && !filedOn) {
      if (active === 'brief' && t > 0.4) sectionReached('brief', t, false);
      else if (SEQ.includes(active) && active !== 'brief') sectionReached(active, t, false);
      else if (['signals', 'privilege', 'person', 'person2', 'final'].includes(active)) sectionReached('packets', t, true);
      if (queue.length && t >= nextAt) { queue.shift(); toss(); released++; nextAt = t + GAP + r() * 0.25; }
      if (dt > 0) world.step(1 / 120, dt, 8);
    }
    if (!filedOn && active === 'final' && camera && F.length) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      if (!frustum.intersectsBox(deskBox)) file();
    }
    for (let i = 0; i < F.length; i++) {
      const b = F[i].b;
      p.set(b.position.x, b.position.y, b.position.z); q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      m.compose(p, q, one); mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { update, count: () => F.length };
}
