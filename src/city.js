// Lower Manhattan from the city's own footprint survey (NYC Open Data, Building Footprints, NYC OTI).
// Every building is extruded to its surveyed roof height; one geometry, one draw call.
// The tower in the film is fictional and stands where real buildings have been cleared.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const VS = `
attribute vec3 aB;            // seed, height, glass
varying vec2 vW; varying vec3 vB; varying vec3 vN; varying float vDist; varying vec3 vV;
void main(){
  vW = uv; vB = aB; vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vV = cameraPosition - wp.xyz;
  vec4 mv = viewMatrix * wp; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FS = `
uniform vec3 uFog; uniform float uFogD; uniform float uLit;
varying vec2 vW; varying vec3 vB; varying vec3 vN; varying float vDist; varying vec3 vV;
float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main(){
  float seed = vB.x, H = vB.y, glass = mod(vB.z, 2.0), crown = step(1.5, vB.z);
  vec3 V = normalize(vV);
  vec3 col;
  float y = vW.y;
  if (vN.y > 0.5) {                       // roofs: tar and plant, a few warm service lights
    col = vec3(0.010, 0.011, 0.013) * (0.7 + 0.6 * h1(vec3(floor(vW * 0.25), seed)));
    col += vec3(1.0, 0.7, 0.4) * 0.6 * step(0.9985, h1(vec3(floor(vW * 1.5), seed)));
  } else {
    float fh = glass > 0.5 ? 4.0 : 3.4;   // storey: curtain wall vs. pre-war stone
    float bw = glass > 0.5 ? 1.5 : 2.0;   // bay
    float fl = floor(y / fh), bay = floor(vW.x / bw);
    vec2 q = vec2(fract(vW.x / bw), fract(y / fh));
    float inBody = step(5.0, y) * step(y, H - 2.0);
    // 21:47, Friday: 85% dark; 11% cleaning crews (4000K) in half-floor runs; 4% warm 3000K singles.
    float run = floor(bay / 18.0);
    float crew = step(h1(vec3(seed, fl, run + 0.5)), 0.06);
    float warm = (1.0 - crew) * step(h1(vec3(seed, fl * 1.37, bay)), 0.015);
    float wv = 0.55 + 0.45 * h1(vec3(seed, fl, bay * 1.7));   // blinds, desks, a dimmer fixture: no two windows the same
    vec3 light = (crew * vec3(1.0, 0.86, 0.66) * (0.42 + 0.2 * h1(vec3(seed, fl, run))) + warm * vec3(1.0, 0.66, 0.38) * 0.55) * wv;
    float lit = max(crew, warm) * uLit;
    // Night sky reflected in the glass: brighter toward the top, a tint per building.
    float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, vN), 0.0, 1.0), 5.0);
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), mix(vec3(0.75, 1.0, 0.92), vec3(1.0, 0.85, 0.7), step(0.5, h1(vec3(seed, 3.0, 1.0)))), step(0.45, h1(vec3(seed, 2.0, 9.0))));
    vec3 skyR = mix(vec3(0.008, 0.008, 0.010), vec3(0.022, 0.021, 0.025), smoothstep(0.0, max(H, 1.0), y)) * tint;
    vec3 inside = light * (0.75 + 0.35 * step(0.78, q.y));   // the ceiling's light band reads at the head of each window
    if (glass > 0.5) {
      float mull = 1.0 - step(0.035, q.x) * step(q.x, 0.965);
      float span = 1.0 - step(0.0, q.y) * step(q.y, 0.78);   // spandrel band at each slab
      vec3 pane = mix(vec3(0.004, 0.005, 0.007) * tint, inside, lit);
      pane = pane * (1.0 - F) + skyR * (0.35 + F * 2.0);
      vec3 frameC = vec3(0.014, 0.015, 0.018) * tint;
      col = mix(pane, frameC, max(mull, span * 0.85)) ;
      col = mix(frameC * 0.8, col, inBody);
    } else {
      float win = step(0.22, q.x) * step(q.x, 0.78) * step(0.26, q.y) * step(q.y, 0.86) * inBody;
      float reveal = win * (1.0 - step(0.27, q.x) * step(q.x, 0.73) * step(0.31, q.y) * step(q.y, 0.81));
      vec3 stone = vec3(0.25, 0.21, 0.16) * (0.085 + 0.03 * h1(vec3(seed, 1.0, 2.0)));
      stone += vec3(1.0, 0.72, 0.45) * 0.05 * exp(-y / 14.0);      // street light from below
      stone *= 0.9 + 0.1 * step(0.94, q.y);                          // a sill line per storey
      vec3 pane = mix(vec3(0.004, 0.0045, 0.006), inside, lit) * (1.0 - F) + skyR * F;
      col = mix(stone, pane, win);
      col = mix(col, stone * 0.35, reveal);
    }
    col += vec3(1.0, 0.78, 0.5) * 0.07 * smoothstep(5.0, 0.0, y) * step(0.45, h1(vec3(seed, bay, 11.0)));   // lobbies and delis
    col += vec3(1.0, 0.706, 0.42) * 0.55 * crown * smoothstep(H - 8.0, H, y) * step(y, H);   // floodlit crown: one even wash per tower, its top edge the parapet
    col *= 0.85 + 0.15 * clamp(vN.x * 0.5 + 0.5, 0.0, 1.0);
  }
  float f = 1.0 - exp(-uFogD * uFogD * vDist * vDist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

// Distance from point p to segment ab on the ground plane, and the fraction along ab.
function seg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return [Math.hypot(px - ax - t * dx, pz - az - t * dz), t];
}

/**
 * Build the district from data/fidi.json.
 * clear: radius (m) cleared around the fictional tower at the origin.
 * lens: {pos: Vector3, look: Vector3} - buildings in the sightline that would hide the tower's upper floors are left out.
 */
export async function nycCity(scene, { url = 'data/fidi.json', fog, fogD, clear = 34, lens = null, small = false, origin = [0, 0], rot = 0 } = {}) {
  const res = await fetch(url); const data = await res.json();
  // Survey metres (x east, z south) -> scene: the fictional tower's plot at the origin, the city turned so the lens looks across the river.
  const co = Math.cos(rot), si = Math.sin(rot);
  for (const b of data.b) { const r = b[2]; for (let i = 0; i < r.length; i += 2) { const x = r[i] - origin[0], z = r[i + 1] - origin[1]; r[i] = x * co - z * si; r[i + 1] = x * si + z * co; } }
  const P = [], N = [], U = [], B = [], I = [];
  let vi = 0;
  const push = (x, y, z, nx, ny, nz, u, v, b) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, v); B.push(b[0], b[1], b[2]); return vi++; };
  let kept = 0; const tops = [], tanks = [];
  const crownSet = new Set(data.b.map((b, i) => [b[0] + b[1], i]).sort((a, b) => b[0] - a[0]).slice(0, 8).map((x) => x[1]));
  // Time-sliced: never more than ~10 ms of building at a time, so the title card and its button never stall.
  let slice = performance.now();
  for (let n = 0; n < data.b.length; n++) {
    if (performance.now() - slice > 10) { await new Promise((r) => setTimeout(r, 0)); slice = performance.now(); }
    const [h, g, ring] = data.b[n];
    if (h < 4 || ring.length < 6) continue;
    if (small && h < 18) continue;
    let cx = 0, cz = 0, m = ring.length / 2;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cz += ring[i + 1]; }
    cx /= m; cz /= m;
    // Clear the plot for the fictional tower.
    let near = Math.hypot(cx, cz) < clear;
    for (let i = 0; i < ring.length && !near; i += 2) if (Math.abs(ring[i]) < clear * 0.75 && Math.abs(ring[i + 1]) < clear * 0.75) near = true;
    if (near) continue;
    // Keep the sightline: anything between the lens and the tower taller than the line to its 15th floor goes.
    if (lens) {
      let block = false;
      for (let i = 0; i < ring.length && !block; i += 2) {
        const [d, t] = seg(ring[i], ring[i + 1], lens.pos.x, lens.pos.z, 0, 0);
        const half = 6 + 44 * (1 - t);                       // the tower's width, widening toward it
        const lineY = 58 + (lens.pos.y - 58) * t;            // sightline from the lens to floor 15
        if (t > 0.02 && t < 0.99 && d < half && g + h > lineY - 4) block = true;
      }
      if (block) continue;
    }
    // Orient the ring counter-clockwise seen from above (x east, z south).
    let area = 0;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; area += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
    const pts = [];
    for (let i = 0; i < m; i++) pts.push([ring[i * 2], ring[i * 2 + 1]]);
    if (area < 0) pts.reverse();
    const seed = (n * 0.61803) % 1, glass = h > 90 || (seed > 0.62 && h > 40) ? 1 : 0;
    const crowned = crownSet.has(n);   // only the tallest towers floodlight their tops
    const y0 = g, y1 = g + h, b = [seed, y1, glass + (crowned ? 2 : 0)];   // the shader works in world height, so it gets the roof's absolute height
    if (!glass && h > 18 && h < 125 && (seed * 7.31) % 1 < 0.5) tanks.push([cx, y1, cz, seed]);
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len;      // outward for this winding
      const a = push(ax, y0, az, nx, 0, nz, u, 0, b), c = push(bx, y0, bz, nx, 0, nz, u + len, 0, b);
      const d = push(bx, y1, bz, nx, 0, nz, u + len, h, b), e = push(ax, y1, az, nx, 0, nz, u, h, b);
      I.push(a, d, c, a, e, d);
      u += len;
    }
    const shape = pts.map(([x, z]) => new THREE.Vector2(x, z));
    const tris = THREE.ShapeUtils.triangulateShape(shape, []);
    const base = vi;
    for (const [x, z] of pts) push(x, y1, z, 0, 1, 0, x, z, b);
    for (const [p, q, r] of tris) {
      const [px, pz] = pts[p], [qx, qz] = pts[q], [rx, rz] = pts[r];
      const up = (qz - pz) * (rx - px) - (qx - px) * (rz - pz);   // y of (q-p)x(r-p)
      if (up > 0) I.push(base + p, base + q, base + r); else I.push(base + p, base + r, base + q);
    }
    if (h > 150) tops.push(new THREE.Vector3(cx, y1 + 1.5, cz));
    kept++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3));
  geo.setIndex(vi > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  geo.computeBoundingSphere();
  const uniforms = { uFog: { value: fog }, uFogD: { value: fogD }, uLit: { value: 1 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: FS }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  // Water tanks: wood barrel on steel legs, conical roof; one instanced draw.
  if (tanks.length) {
    // r 3.0 m x 4.5 m barrel, 1.6 m cone, four 4 m legs. Lit faintly from the street below, so they read as shapes.
    const tg = [new THREE.CylinderGeometry(3.0, 3.0, 4.5, 14).translate(0, 6.25, 0), new THREE.ConeGeometry(3.2, 1.6, 14).translate(0, 9.3, 0),
      ...[[2.0, 2.0], [-2.0, 2.0], [2.0, -2.0], [-2.0, -2.0]].map(([x, z]) => new THREE.BoxGeometry(0.25, 4.0, 0.25).translate(x, 2.0, z))];
    const tim = new THREE.InstancedMesh(mergeGeometries(tg), new THREE.MeshStandardMaterial({ color: 0x4e3d31, roughness: 0.9, emissive: 0x4e3d31, emissiveIntensity: 0.55, fog: true }), tanks.length);
    const TM = new THREE.Matrix4(); tanks.forEach(([x, y, z, sd], i) => { TM.makeRotationY(sd * 6.28).setPosition(x + (sd - 0.5) * 6, y, z + (sd * 3.7 % 1 - 0.5) * 6); tim.setMatrixAt(i, TM); });
    scene.add(tim);
  }
  // Aircraft obstruction lights on the tall roofs, 30 flashes a minute.
  const bIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1f).multiplyScalar(4), fog: true }), Math.max(1, tops.length));
  const M = new THREE.Matrix4(); tops.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); bIm.setMatrixAt(i, M); });
  bIm.count = tops.length; scene.add(bIm);
  return { mesh, uniforms, kept, credit: data.src, update(t) { bIm.visible = Math.floor(t * 0.5 + 0.25) % 2 === 0; } };
}
