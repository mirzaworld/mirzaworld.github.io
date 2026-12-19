// Floor 22 outside his office (film_script_v3 §C2 INT-1, §C6), built in the office scene so the walk,
// the door and the push onto the laptop are one continuous take. Nobody is here: everyone went into the
// meeting room. People exist only as evidence: chairs pushed back, one still turning, phones ringing,
// a steaming cup, shadows behind frosted glass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, seeded, canvasTex, smooth, clamp01, fovFor } from './kit.js';

const FRONT = 3.3, DOOR_X = 1.6, DOOR_W = 1.0, DOOR_H = 2.4, CEIL = 2.7, FACADE = 3.1;
const SANS = '-apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif', MONO = '"IBM Plex Mono", Menlo, monospace';
const ROWS = [0.0, -1.7, -3.4, -5.1], DESK_Z = [5.4, 7.0, 8.6, 10.2];

function blobTex() {
  return canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, { srgb: false });
}

export function createCorridor(scene, { small }) {
  const r = seeded(2147);
  const root = new THREE.Group(); scene.add(root);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
  const std = (color, roughness = 0.7, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  // ---------- Shell: carpet, ceiling with troffers, facade blinds, the far wall ----------
  const carpet = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#34363b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = ['#2d2f33', '#3b3d42', '#303237'][(r() * 3) | 0]; g.fillRect(r() * w, r() * h, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.22)'; g.strokeRect(0, 0, w, h); }, { repeat: [16, 13] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 7.7), std(0xffffff, 0.95, 0, { map: carpet }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(-1.45, 0.003, FRONT + 3.85); floor.receiveShadow = true; root.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 7.7), std(0x8a8986, 0.9));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(-1.45, CEIL, FRONT + 3.85); root.add(ceil);
  const troffers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.6, 1.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.08, 0.98) }), 15);
  for (let i = 0; i < 15; i++) { M.makeRotationX(Math.PI / 2).setPosition(-4.8 + (i % 5) * 1.8, CEIL - 0.004, FRONT + 1.3 + Math.floor(i / 5) * 2.4); troffers.setMatrixAt(i, M); }
  root.add(troffers);
  const farWall = new THREE.Mesh(new THREE.PlaneGeometry(7.7, CEIL), std(0x4b4c50, 0.9)); farWall.rotation.y = Math.PI / 2; farWall.position.set(-6, CEIL / 2, FRONT + 3.85); root.add(farWall);
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(9.1, CEIL), std(0x4b4c50, 0.9)); backWall.rotation.y = Math.PI; backWall.position.set(-1.45, CEIL / 2, 11); root.add(backWall);
  // Roller blinds down along the facade, lit red by the screens facing them.
  const blindTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#b9b2a8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(r() * w, r() * h, 1, 3); } for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, 0, 2, h); } }, { repeat: [5, 1] });
  const blindMat = std(0xffffff, 0.95, 0, { map: blindTex, emissive: new THREE.Color(0xff3020), emissiveIntensity: 0 });
  const blinds = new THREE.Mesh(new THREE.PlaneGeometry(7.7, CEIL - 0.1), blindMat); blinds.rotation.y = -Math.PI / 2; blinds.position.set(FACADE - 0.05, (CEIL - 0.1) / 2, FRONT + 3.85); root.add(blinds);

  // ---------- The office front: glass wall, header, the sliding door with his name ----------
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xc9d4dc, transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0.2, envMapIntensity: 1.2, depthWrite: false, side: THREE.DoubleSide });
  const alu = std(0x9a9ea3, 0.35, 0.9);
  const wallParts = [], frostParts = [];
  const addBox = (arr, w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); arr.push(b); };
  for (const [x0, x1] of [[-3.4, DOOR_X - DOOR_W / 2], [DOOR_X + DOOR_W / 2, FACADE]]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, DOOR_H + 0.2), glassMat); pane.position.set((x0 + x1) / 2, (DOOR_H + 0.2) / 2, FRONT); root.add(pane);
    for (let x = x0; x <= x1 + 1e-3; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.25))) addBox(wallParts, 0.04, DOOR_H + 0.2, 0.06, x, (DOOR_H + 0.2) / 2, FRONT);
    for (const y of [0.9, 1.5]) addBox(frostParts, x1 - x0, 0.05, 0.002, (x0 + x1) / 2, y, FRONT + 0.004);
  }
  addBox(wallParts, 6.5, 0.18, 0.16, -0.15, DOOR_H + 0.29, FRONT + 0.05);          // steel header box
  addBox(wallParts, 6.5, 0.04, 0.08, -0.15, 0.02, FRONT);                           // floor channel
  const bulk = new THREE.Mesh(new THREE.BoxGeometry(6.5, CEIL - DOOR_H - 0.38, 0.12), std(0x3d3e42, 0.9)); bulk.position.set(-0.15, (CEIL + DOOR_H + 0.38) / 2, FRONT); root.add(bulk);
  root.add(new THREE.Mesh(mergeGeometries(wallParts), alu));
  const frostMat = new THREE.MeshStandardMaterial({ color: 0xeef1f3, transparent: true, opacity: 0.55, roughness: 0.9 });
  root.add(new THREE.Mesh(mergeGeometries(frostParts), frostMat));
  // The door: 12 mm tempered glass, top-hung, two safety bands, frosted-vinyl lettering at eye level.
  const door = new THREE.Group(); door.position.set(DOOR_X, 0, FRONT + 0.05); root.add(door);
  const dGlass = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, DOOR_H, 0.012), glassMat); dGlass.position.y = DOOR_H / 2 + 0.01; door.add(dGlass);
  const bands = mergeGeometries([0.9, 1.5].map((y) => { const b = new THREE.BoxGeometry(DOOR_W, 0.05, 0.002); b.translate(0, y, 0.008); return b; }));
  door.add(new THREE.Mesh(bands, frostMat));
  const letter = canvasTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(244,246,248,.92)';
    g.font = `500 112px ${SANS}`; g.fillText('Mirza Baig', 60, 210);
    g.font = `400 52px ${SANS}`; g.fillStyle = 'rgba(244,246,248,.8)'; g.fillText('Cyber Risk & GRC', 64, 300);
  });
  const name = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.44), new THREE.MeshStandardMaterial({ map: letter, transparent: true, roughness: 0.8, depthWrite: false }));
  name.position.set(-0.02, 1.34, 0.0075); name.castShadow = true; door.add(name);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 12), alu); handle.position.set(0.4, 1.05, 0.03); door.add(handle);
  // Badge reader on the wall right of the door.
  const reader = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.025), std(0x16171a, 0.4, 0.3)); reader.position.set(DOOR_X + DOOR_W / 2 + 0.22, 1.2, FRONT + 0.05); root.add(reader);
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.006, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.15, 0.1) })); led.position.set(reader.position.x, 1.24, FRONT + 0.064); root.add(led);

  // ---------- The security floor: desks with legs, triple monitors, chairs left where they were ----------
  const deskGeo = mergeGeometries([
    Object.assign(new THREE.BoxGeometry(0.8, 0.03, 1.58)).translate(0, 0.735, 0),
    new THREE.BoxGeometry(0.7, 0.72, 0.03).translate(0, 0.36, 0.76), new THREE.BoxGeometry(0.7, 0.72, 0.03).translate(0, 0.36, -0.76),
    new THREE.BoxGeometry(0.14, 0.06, 1.4).translate(-0.26, 0.62, 0), new THREE.BoxGeometry(0.02, 0.4, 1.5).translate(-0.39, 0.5, 0),
  ]);
  const deskList = [];
  for (const x of ROWS) for (const z of DESK_Z) deskList.push({ x, z });
  const desks = new THREE.InstancedMesh(deskGeo, std(0xc9c4bb, 0.55), deskList.length);
  deskList.forEach((d, i) => { M.makeTranslation(d.x, 0, d.z); desks.setMatrixAt(i, M); });
  desks.castShadow = desks.receiveShadow = true; root.add(desks);
  // Monitors: a 2-cell atlas (dashboard, alert); each flips once, row by row away from the walk.
  const atlas = canvasTex(1024, 300, (g, w, h) => {
    g.fillStyle = '#e9eef3'; g.fillRect(0, 0, 512, h); g.fillStyle = '#c4cdd7'; g.fillRect(0, 0, 512, 28);
    g.strokeStyle = '#6c7d90'; g.lineWidth = 3; g.beginPath(); for (let x = 20; x < 492; x += 10) g.lineTo(x, 120 - Math.sin(x * 0.05) * 30 - r() * 20); g.stroke();
    g.fillStyle = '#93a2b2'; for (let y = 170; y < 280; y += 18) g.fillRect(20, y, 200 + r() * 240, 8);
    g.fillStyle = '#3a0d0b'; g.fillRect(512, 0, 512, h); g.fillStyle = '#ff4438'; g.fillRect(512, 0, 512, 34);
    g.fillStyle = '#ffd6d2'; g.font = `600 30px ${MONO}`; g.fillText('CRITICAL', 540, 90); g.font = `400 20px ${MONO}`;
    for (let i = 0; i < 7; i++) { g.fillStyle = i % 3 === 0 ? '#ff8a80' : '#c9706a'; g.fillText(`21:47:${String(2 + i * 3).padStart(2, '0')} ALERT host-${10 + i * 7}`, 540, 130 + i * 24); }
  });
  const monGeo = new THREE.PlaneGeometry(0.53, 0.31);
  const monCell = new Float32Array(deskList.length * 3); const monCellAttr = new THREE.InstancedBufferAttribute(monCell, 1); monCellAttr.setUsage(THREE.DynamicDrawUsage);
  monGeo.setAttribute('aCell', monCellAttr);
  const monMat = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color(1.05, 1.05, 1.05) });
  monMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(vMapUv.x * 0.5 + aCell * 0.5, vMapUv.y);'); };
  const mons = new THREE.InstancedMesh(monGeo, monMat, deskList.length * 3);
  const monBodyGeo = mergeGeometries([new THREE.BoxGeometry(0.55, 0.33, 0.025).translate(0, 0, -0.014), new THREE.BoxGeometry(0.04, 0.2, 0.03).translate(0, -0.25, -0.03), new THREE.BoxGeometry(0.2, 0.012, 0.16).translate(0, -0.345, -0.03)]);
  const monBodies = new THREE.InstancedMesh(monBodyGeo, std(0x141518, 0.45, 0.4), deskList.length * 3);
  const monInfo = [];
  deskList.forEach((d, i) => {
    for (let k = -1; k <= 1; k++) {
      const j = i * 3 + k + 1;
      Q.setFromAxisAngle(V(0, 1, 0), Math.PI / 2 - k * 0.22);
      P.set(d.x - 0.22 + Math.abs(k) * 0.04, 1.105, d.z + k * 0.53); M.compose(P, Q, S); mons.setMatrixAt(j, M); monBodies.setMatrixAt(j, M);
      monInfo.push({ at: 9.55 + ROWS.indexOf(d.x) * 0.38 + r() * 0.22 });
    }
  });
  monBodies.castShadow = true; root.add(mons, monBodies);
  // Office chairs: seat, back, gas column, five-star base with casters.
  const chairGeo = mergeGeometries([
    new THREE.BoxGeometry(0.48, 0.07, 0.46).translate(0, 0.47, 0), new THREE.BoxGeometry(0.46, 0.56, 0.05).translate(0, 0.82, -0.23),
    new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8).translate(0, 0.27, 0),
    ...[0, 1, 2, 3, 4].map((k) => new THREE.BoxGeometry(0.035, 0.03, 0.3).translate(0, 0.07, 0.15).rotateY((k / 5) * Math.PI * 2)),
    ...[0, 1, 2, 3, 4].map((k) => new THREE.SphereGeometry(0.025, 8, 6).translate(0, 0.025, 0.29).rotateY((k / 5) * Math.PI * 2)),
  ]);
  const chairs = new THREE.InstancedMesh(chairGeo, std(0x1d1e22, 0.8), deskList.length);
  const chairInfo = deskList.map((d, i) => {
    const pushed = i === 1 || i === 6, ang = -Math.PI / 2 + (r() - 0.5) * 1.4;
    return { x: d.x + 0.75 + (pushed ? 0.55 + r() * 0.2 : r() * 0.15), z: d.z + (r() - 0.5) * 0.5, ang };
  });
  const SPIN = 2; // the chair still turning, nearest row
  const setChair = (i, ang) => { const c = chairInfo[i]; Q.setFromAxisAngle(V(0, 1, 0), ang); P.set(c.x, 0, c.z); M.compose(P, Q, S); chairs.setMatrixAt(i, M); };
  chairInfo.forEach((c, i) => setChair(i, c.ang));
  chairs.castShadow = true; root.add(chairs);
  // Soft contact shadows under desks and chairs; no hard discs.
  const blob = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: 0.28, depthWrite: false, color: 0x000000 });
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blob, deskList.length * 2);
  deskList.forEach((d, i) => { M.compose(P.set(d.x, 0.005, d.z), Q.identity(), V(1.1, 1, 1.9)); blobs.setMatrixAt(i, M); const c = chairInfo[i]; M.compose(P.set(c.x, 0.006, c.z), Q.identity(), V(0.7, 1, 0.7)); blobs.setMatrixAt(deskList.length + i, M); });
  root.add(blobs);
  // Desk phones that light and ring in turn, and a coffee left steaming.
  const phones = [3, 9, 12].map((di, k) => {
    const d = deskList[di];
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.22), std(0x1b1c1f, 0.5)); body.position.set(d.x + 0.2, 0.775, d.z - 0.55); body.rotation.y = 0.2; root.add(body);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.04), new THREE.MeshBasicMaterial({ color: 0x0a1018 })); scr.rotation.set(-Math.PI / 2 + 0.5, 0.2, 0); scr.position.set(d.x + 0.2, 0.805, d.z - 0.58); root.add(scr);
    return { body, scr, at: 9.45 + k * 0.85 };
  });
  const cup = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.042, 0.033, 0.12, 20).translate(0, 0.06, 0), new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20).translate(0, 0.124, 0)]), std(0xf0ede6, 0.7));
  cup.position.set(ROWS[0] + 0.15, 0.75, DESK_Z[1] + 0.3); cup.castShadow = true; root.add(cup);
  const steamN = 18, steamPos = new Float32Array(steamN * 3), steamGeo = new THREE.BufferGeometry();
  for (let i = 0; i < steamN; i++) steamPos.set([cup.position.x, 0.9 + r() * 0.15, cup.position.z], i * 3);
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamTex = canvasTex(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); });
  root.add(new THREE.Points(steamGeo, new THREE.PointsMaterial({ size: 0.03, map: steamTex, transparent: true, opacity: 0.12, depthWrite: false })));
  // The meeting room: frosted glass; two soft shadows pace behind it.
  const frost = document.createElement('canvas'); frost.width = 512; frost.height = 256; const fg = frost.getContext('2d');
  const frostTex = new THREE.CanvasTexture(frost); frostTex.colorSpace = THREE.SRGBColorSpace;
  const meet = new THREE.Mesh(new THREE.PlaneGeometry(5.0, CEIL - 0.05), new THREE.MeshStandardMaterial({ map: frostTex, emissive: 0xffffff, emissiveMap: frostTex, emissiveIntensity: 0.35, roughness: 0.8 }));
  meet.position.set(-3.5, (CEIL - 0.05) / 2, 4.7); root.add(meet);
  const meetSide = new THREE.Mesh(new THREE.PlaneGeometry(1.4, CEIL - 0.05), meet.material); meetSide.rotation.y = Math.PI / 2; meetSide.position.set(-1.0, (CEIL - 0.05) / 2, 4.0); root.add(meetSide);
  function drawFrost(t) {
    fg.fillStyle = '#cfd4d8'; fg.fillRect(0, 0, 512, 256);
    for (const [x, a] of [[180 + Math.sin(t * 0.9) * 120, 0.42], [360 + Math.sin(t * 0.55 + 2) * 60 - Math.max(0, t - 11) * 18, 0.36]]) {
      const gr = fg.createRadialGradient(x, 150, 6, x, 150, 70); gr.addColorStop(0, `rgba(40,44,50,${a})`); gr.addColorStop(1, 'rgba(40,44,50,0)');
      fg.save(); fg.scale(1, 1.8); fg.fillStyle = gr; fg.beginPath(); fg.ellipse(x, 150 / 1.8 + 30, 40, 70, 0, 0, 7); fg.fill(); fg.restore();
    }
    for (const y of [0.9, 1.5]) { fg.fillStyle = 'rgba(255,255,255,.35)'; fg.fillRect(0, 256 - (y / (CEIL - 0.05)) * 256 - 3, 512, 5); }
    frostTex.needsUpdate = true;
  }
  // The video wall at the far end: every panel red.
  const vwTex = canvasTex(256, 144, (g, w, h) => { g.fillStyle = '#3a0907'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff4438'; g.fillRect(0, 0, w, 14); g.fillStyle = '#ff8a80'; for (let i = 0; i < 18; i++) g.fillRect(10, 26 + i * 6, 40 + r() * 180, 3); });
  const vw = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.18, 0.66), new THREE.MeshBasicMaterial({ map: vwTex, color: new THREE.Color(1.6, 1.6, 1.6) }), 9);
  for (let i = 0; i < 9; i++) { M.makeRotationY(Math.PI / 2).setPosition(-5.97, 2.12 - Math.floor(i / 3) * 0.68, 6.6 + (i % 3) * 1.2); vw.setMatrixAt(i, M); }
  root.add(vw);

  // ---------- Light: one 4000K key over the nearest row, troffer fill, the red wall ----------
  const key = new THREE.SpotLight(0xffe2c4, 0, 7, 0.6, 0.7, 1.6); key.position.set(0.3, CEIL - 0.05, 7.2); key.target.position.set(0.0, 0, 6.6); root.add(key, key.target);
  const fill = new THREE.PointLight(0xffd9b0, 0, 9, 1.6); fill.position.set(-2, CEIL - 0.3, 7); root.add(fill);
  const redWall = new THREE.PointLight(0xff3b30, 0, 8, 1.6); redWall.position.set(-5.4, 1.6, 7.8); root.add(redWall);

  // ---------- The take: POV from the corridor through the door to square-on with the laptop ----------
  let path = null, pathLen = 0, sDoor = 0, endPos = null, endLook = null;
  function setEnd(pos, look) {
    endPos = pos.clone(); endLook = look.clone();
    const n = pos.clone().sub(look).normalize();
    const pts = [V(DOOR_X, 1.6, 7.75), V(DOOR_X, 1.6, 5.4), V(DOOR_X, 1.58, FRONT), V(DOOR_X - 0.35, 1.5, 2.2), pos.clone().addScaledVector(n, 0.9), pos.clone()];
    path = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); pathLen = path.getLength();
    // arc length to the door plane
    const lens = path.getLengths(400); for (let i = 0; i < lens.length; i++) { if (path.getPointAt(lens[i] / pathLen).z <= FRONT) { sDoor = lens[i]; break; } }
  }
  const fwd = new THREE.Vector3(), lookTmp = new THREE.Vector3();
  // Speed: 1.3 m/s to the door plane (12.6 s), then easing to rest on the laptop at 15.4 s.
  function arcAt(t) {
    const v = 1.3, tDoor = 12.6, s0 = sDoor - v * (tDoor - 9.2);
    if (t <= tDoor) return Math.max(0, s0 + v * (t - 9.2));
    const L = pathLen - sDoor, T = 15.4 - tDoor, u = clamp01((t - tDoor) / T);
    const m0 = (v * T) / L, u2 = u * u, u3 = u2 * u;
    return sDoor + L * ((u3 - 2 * u2 + u) * Math.min(2.8, m0) + (-2 * u3 + 3 * u2));
  }
  function aim(cam, t, aspect) {
    const s = arcAt(t), u = Math.min(1, s / pathLen);
    cam.position.copy(path.getPointAt(u));
    cam.position.y += Math.sin(t * Math.PI) * 0.004 * (1 - smooth((t - 14) / 1.2)); cam.position.x += Math.sin(t * 2.1) * 0.003 * (1 - smooth((t - 14) / 1.2));
    path.getTangentAt(Math.min(0.999, u), fwd);
    lookTmp.copy(cam.position).addScaledVector(fwd, 3);
    lookTmp.lerp(endLook, smooth((t - 12.3) / 2.2));
    cam.lookAt(lookTmp);
    const mm = 35 + 15 * smooth((t - 14.4) / 1.0), f = fovFor(mm, aspect);
    if (Math.abs(cam.fov - f) > 0.001) { cam.fov = f; cam.updateProjectionMatrix(); }
    return lookTmp;
  }

  // ---------- Everything that moves on the floor, by film time ----------
  let lastCue = 9.2;
  const CUES = [[9.45, 'ring0'], [10.3, 'ring1'], [10.9, 'beep'], [11.0, 'door'], [11.15, 'ring2'], [12.5, 'doorClose'], [13.6, 'thud']];
  function update(t, onCue) {
    const on = t < 14.2 ? 1 : 0;
    key.intensity = on * 9; fill.intensity = on * 2.2; redWall.intensity = on * 3.5; blindMat.emissiveIntensity = on * 0.05;
    for (let j = 0; j < monInfo.length; j++) monCell[j] = t >= monInfo[j].at ? 1 : 0;
    monCellAttr.needsUpdate = true;
    const dt = Math.max(0, t - 9.2);
    setChair(SPIN, chairInfo[SPIN].ang + (1.2 / 0.8) * (1 - Math.exp(-0.8 * dt))); chairs.instanceMatrix.needsUpdate = true;
    for (const p of phones) {
      const k = (t - p.at) % 2.4, ring = t >= p.at && k < 1.2;
      p.scr.material.color.setHex(ring ? 0x9fd0ff : 0x0a1018);
      p.body.position.y = 0.775 + (ring && k < 0.5 ? Math.sin(t * 160) * 0.0006 : 0);
    }
    const open = smooth((t - 11.0) / 1.1) * (1 - smooth((t - 12.5) / 1.1));
    door.position.x = DOOR_X - DOOR_W * open;
    led.material.color.setRGB(t >= 10.9 ? 0.1 : 3, t >= 10.9 ? 3 : 0.15, 0.1);
    for (let i = 0; i < steamN; i++) { let y = steamPos[i * 3 + 1] + 0.004; if (y > 1.05) y = 0.89; steamPos[i * 3 + 1] = y; steamPos[i * 3] = cup.position.x + Math.sin(y * 30 + i) * 0.01; }
    steamGeo.attributes.position.needsUpdate = true;
    if (Math.floor(t * 15) !== drawFrost.f) { drawFrost.f = Math.floor(t * 15); drawFrost(t); }
    if (onCue) for (const [at, name] of CUES) if (at > lastCue && at <= t) onCue(name);
    lastCue = t;
  }
  // After the opening: the floor is dark beyond the glass, the door shut, the lights off.
  function rest() { key.intensity = 0; fill.intensity = 0; redWall.intensity = 0; blindMat.emissiveIntensity = 0; door.position.x = DOOR_X; lastCue = 9.2; }
  drawFrost(0); rest();
  void small;
  return { root, setEnd, aim, update, rest, get ready() { return !!path; }, endPos: () => endPos };
}
