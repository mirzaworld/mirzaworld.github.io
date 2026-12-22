// "Someone keeps dropping files": case folders dropped onto the desk from just out of frame, at a doubling
// rate, more of them AI-driven as the pile grows (film_script_v3 D2). Real rigid-body physics (cannon-es):
// a short fall with air drag, a flat landing, a little slide, then sleep. Nothing is moved by hand on camera:
// hand-squared stacks replace the pile only while the desk is out of the camera's view.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './kit.js';

const LABELS = ['Unpatched server', 'Vendor breach', 'MFA fatigue', 'Ransomware', 'Cloud misconfig', 'Access recert', 'Deepfake CEO call', 'Prompt injection', 'LLM data leak', 'Model supply chain', 'AI phishing kit', 'Shadow AI', 'Voice clone fraud', 'Agent over-permission', 'Data poisoning', 'Jailbreak'];
const TOTAL = { brief: 1, brief2: 3, hinge: 6, hinge2: 12, risk: 24, packets: 30 };   // cumulative (film_script_v4 §4)
const SEQ = ['brief', 'brief2', 'hinge', 'hinge2', 'risk', 'packets'];
const GAP = 0.45;   // seconds between drops, never less
const FW = 0.31, FH = 0.014, FD = 0.235; // folder size (m)

function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d');
  const tabs = ['#d9b77e', '#d9b77e', '#c0392b', '#d9b77e', '#2f6db3', '#d9b77e', '#d9b77e', '#d9b77e', '#c0392b', '#d9b77e'];
  const rr = seeded(51);
  LABELS.forEach((lab, i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 512;
    g.fillStyle = '#d9b77e'; g.fillRect(x, y, 512, 512);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(120,90,40,${rr() * 0.06})`; g.fillRect(x + rr() * 512, y + rr() * 512, 2, 2); }
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y + 470, 512, 4);
    g.fillStyle = tabs[i % tabs.length]; g.fillRect(x + 300, y, 180, 56); g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(x + 300, y + 54, 180, 3);
    g.fillStyle = '#fbfaf6'; g.fillRect(x + 36, y + 70, 440, 76); g.strokeStyle = 'rgba(0,0,0,.15)'; g.strokeRect(x + 36, y + 70, 440, 76);
    g.fillStyle = '#1d1d1f'; g.font = `600 ${lab.length > 16 ? 34 : 40}px "IBM Plex Mono", Menlo, monospace`; g.fillText(lab, x + 52, y + 122);
    // Handling wear: darker, fibrous corners and one soft crease.
    for (const [cx, cy] of [[x, y], [x + 512, y], [x, y + 512], [x + 512, y + 512]]) { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 70); gr.addColorStop(0, 'rgba(90,60,25,.35)'); gr.addColorStop(1, 'rgba(90,60,25,0)'); g.fillStyle = gr; g.fillRect(cx - 70, cy - 70, 140, 140); }
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 40 + rr() * 300, y, 3, 512);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function createPile({ scene, TOP, small, reduced, blockers }) {
  const r = seeded(1218);
  const CAP = small ? 20 : 30;
  // ---------- Visual: richer than the collider (film_script_v4 §4). Same pose for every part. ----------
  // Covers: manila back panel, front cover 12 mm lower so the tab shows, hinged open a few degrees on the paper.
  const covUV = (g, u0, u1, v0, v1) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return g; };
  const sideUV = (g) => { const uv = g.attributes.uv; for (const f of [0, 1, 4, 5]) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, 0.5, 0.6); return g; };
  const T = 0.0007, y0 = -FH / 2, y1 = FH / 2;
  // Folders land face-down: the taller back panel on top, resting on the paper and open 1 degree at the fold (+z),
  // its third-cut tab and label past the far edge; the front panel underneath is 12 mm shorter. `lid` puts a part on that panel.
  const lid = (g) => g.rotateX(THREE.MathUtils.degToRad(1)).translate(0, y1 - T, FD / 2);
  const front = lid(sideUV(new THREE.BoxGeometry(FW, T, FD)).translate(0, T / 2, -FD / 2));
  const back = sideUV(new THREE.BoxGeometry(FW - 0.004, T, FD - 0.012)).translate(0, y0 + T / 2, 0.006);
  const geo = mergeGeometries([back, front]);
  const cell = new Float32Array(CAP * 2);
  const mat = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vMapUv * 0.25 + aCell;\n#endif');
  };
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  const mesh = new THREE.InstancedMesh(geo, mat, CAP); mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  scene.add(mesh);
  // The paper block (t - 1 mm), its edges showing sheet lines; and three loose top sheets, offset 1-3 mm and about 1 degree.
  // Sheet lines on the edges only (canvas rows 0-95); rows 96-127 are plain paper for the faces.
  const linesTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f2efe6'; g.fillRect(0, 0, 64, 128); for (let y = 0; y < 96; y += 3) { g.fillStyle = `rgba(0,0,0,${0.06 + ((y * 7) % 5) * 0.025})`; g.fillRect(0, y, 64, 1); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const paperUV = (g, edges) => { const uv = g.attributes.uv; for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; if (edges && f !== 2 && f !== 3) uv.setXY(i, uv.getX(i), 0.25 + uv.getY(i) * 0.75); else uv.setXY(i, 0.5, 0.1); } return g; };
  // Letter paper (216 mm) is shorter than the folder: the block sits against the fold, the back panel shows beyond it.
  const PD = 0.216, paperG = paperUV(new THREE.BoxGeometry(FW - 0.012, FH - 0.0016, PD), true).translate(0.0025, -T / 2, FD / 2 - 0.002 - PD / 2);
  const sheetsG = mergeGeometries([[0.004, 0.002, 0.016], [-0.002, 0.005, -0.012], [0.007, -0.002, 0.008]].map(([dx, dz, a], k) => paperUV(new THREE.BoxGeometry(FW - 0.014, 0.0002, PD - 0.004), false).rotateY(a).translate(dx, y1 - T - 0.0016 - k * 0.0003, FD / 2 - 0.004 - PD / 2 + dz * 0.2)));
  const paperMat = new THREE.MeshStandardMaterial({ map: linesTex, roughness: 0.9 });
  const paperM = new THREE.InstancedMesh(mergeGeometries([paperG, sheetsG]), paperMat, CAP); paperM.count = 0; paperM.castShadow = paperM.receiveShadow = true; paperM.frustumCulled = false; scene.add(paperM);
  // A third-cut tab with a white label on the back panel: left, centre or right by hash (one instanced call).
  const tabG = lid(new THREE.BoxGeometry(0.10, T, 0.012).translate(0, T / 2, -FD - 0.006));
  const tabM = new THREE.InstancedMesh(tabG, new THREE.MeshStandardMaterial({ color: 0xd9b77e, roughness: 0.8 }), CAP); tabM.count = 0; tabM.castShadow = true; tabM.frustumCulled = false; scene.add(tabM);
  const tabX = new Float32Array(CAP);
  const labelM = new THREE.InstancedMesh(lid(new THREE.BoxGeometry(0.08, 0.0003, 0.008).translate(0, T + 0.00015, -FD - 0.006)), new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.7 }), CAP); labelM.count = 0; labelM.frustumCulled = false; scene.add(labelM);
  // 30% carry a flattened red-brown rubber band; 20% a 32 mm black binder clip on the long edge.
  const bandG = mergeGeometries([
    lid(new THREE.BoxGeometry(0.007, 0.0008, FD + 0.002).translate(0, T + 0.0004, -FD / 2)), new THREE.BoxGeometry(0.007, 0.0008, FD + 0.002).translate(0, y0 - 0.0004, 0),
    new THREE.BoxGeometry(0.007, FH + 0.0016, 0.0008).translate(0, 0, FD / 2 + 0.001), new THREE.BoxGeometry(0.007, FH + 0.0016 + Math.sin(THREE.MathUtils.degToRad(1)) * FD, 0.0008).translate(0, Math.sin(THREE.MathUtils.degToRad(1)) * FD / 2, -FD / 2 - 0.001),
  ]).translate(0.07, 0, 0);
  const rubber = new THREE.InstancedMesh(bandG, new THREE.MeshStandardMaterial({ color: 0x7a2e1e, roughness: 0.65 }), CAP); rubber.count = 0; rubber.frustumCulled = false; scene.add(rubber);
  const clipBody = new THREE.CylinderGeometry(0.010, 0.010, 0.032, 3, 1).rotateZ(Math.PI / 2).scale(1, (FH + 0.006) / 0.02, 1).translate(0, 0, 0);
  const wire = (sx) => new THREE.TorusGeometry(0.011, 0.0008, 4, 12, Math.PI).rotateY(Math.PI / 2).translate(sx, 0.006, -0.008);
  const clipG = mergeGeometries([clipBody, wire(-0.012), wire(0.012)]).translate(-0.06, 0, -FD / 2 + 0.004);
  const clips = new THREE.InstancedMesh(clipG, new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.35, metalness: 0.6 }), CAP); clips.count = 0; clips.castShadow = true; clips.frustumCulled = false; scene.add(clips);
  const hasBand = new Uint8Array(CAP), hasClip = new Uint8Array(CAP);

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
    tabX[n] = [-0.09, 0, 0.09][(n * 7) % 3]; hasBand[n] = r() < 0.3 ? 1 : 0; hasClip[n] = !hasBand[n] && r() < 0.29 ? 1 : 0;
    F.push({ b }); mesh.count = paperM.count = tabM.count = labelM.count = F.length;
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
    b.quaternion.setFromEuler(0, (r() - 0.5) * 0.35, 0); b.sleep(); register(b);   // labels read from the chair, tabs at the far edge
  }

  // Tidy targets: four hand-squared stacks, tabs toward the room (each folder keeps its own band or clip).
  const stacks = [{ x: -0.66, z: 0.24, y: TOP }, { x: 0.68, z: -0.07, y: TOP }, { x: -1.15, z: -0.05, y: 0 }, { x: 1.1, z: 0.3, y: 0 }];
  if (reduced) for (let i = 0; i < CAP; i++) place();

  let released = 0, queue = [], reached = -1, filedOn = false, last = -1, nextAt = 0;
  function sectionReached(name, now, instant) {
    const i = SEQ.indexOf(name); if (i <= reached) return;
    const want = Math.min(CAP, TOTAL[SEQ[i]]), add = want - released - queue.length;
    // Jumping ahead (past the case files) the folders are simply already there: no tosses through a later shot.
    if (instant) { for (let j = 0; j < Math.max(0, add); j++) { place(); released++; } }
    else for (let j = 0; j < add; j++) queue.push(1);
    reached = i;
  }
  // Filing: four hand-squared stacks, swapped in only while none of the desk is on screen.
  const deskBox = new THREE.Box3(new THREE.Vector3(-1.4, 0, -0.6), new THREE.Vector3(1.4, TOP + 0.4, 0.7));
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  const m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), tOff = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  function file() {
    filedOn = true; queue = [];
    F.forEach((f, i) => { const st = stacks[i % 4], hh = Math.floor(i / 4), j = ((i * 37) % 11) / 11 - 0.5; f.b.position.set(st.x + j * 0.008, st.y + FH / 2 + hh * (FH + 0.0004), st.z - j * 0.006); f.b.quaternion.setFromEuler(0, Math.PI + j * 0.07, 0); f.b.velocity.setZero(); f.b.angularVelocity.setZero(); f.b.sleep(); });
  }
  function update(t, active, camera) {
    const dt = last < 0 ? 0 : Math.min(0.05, t - last); last = t;
    if (!reduced && !filedOn) {
      if (active === 'brief' && t > 0.4) sectionReached('brief', t, false);
      else if (SEQ.includes(active) && active !== 'brief') sectionReached(active, t, false);
      else if (['signals', 'privilege', 'regulatory', 'person', 'person2', 'final'].includes(active)) sectionReached('packets', t, true);
      if (queue.length && !SEQ.includes(active)) { while (queue.length) { queue.shift(); place(); released++; } }   // never toss into a later shot
      if (queue.length && t >= nextAt) { queue.shift(); toss(); released++; nextAt = t + GAP + r() * 0.25; }
      if (dt > 0) world.step(1 / 120, dt, 8);
    }
    if (!filedOn && active === 'final' && camera && F.length) {
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      if (!frustum.intersectsBox(deskBox)) file();
    }
    let nb = 0, nc = 0;
    for (let i = 0; i < F.length; i++) {
      const b = F[i].b;
      p.set(b.position.x, b.position.y, b.position.z); q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      m.compose(p, q, one); mesh.setMatrixAt(i, m); paperM.setMatrixAt(i, m);
      tabM.setMatrixAt(i, m2.copy(m).multiply(tOff.makeTranslation(tabX[i], 0, 0))); labelM.setMatrixAt(i, m2);
      if (hasBand[i]) rubber.setMatrixAt(nb++, m); if (hasClip[i]) clips.setMatrixAt(nc++, m);
    }
    rubber.count = nb; clips.count = nc;
    mesh.instanceMatrix.needsUpdate = paperM.instanceMatrix.needsUpdate = tabM.instanceMatrix.needsUpdate = labelM.instanceMatrix.needsUpdate = rubber.instanceMatrix.needsUpdate = clips.instanceMatrix.needsUpdate = true;
  }
  return { update, count: () => F.length };
}
