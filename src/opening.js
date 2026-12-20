// The opening, "Zero-Week" (film_script_v3 §C), 0 to 9.2 s.
// TV-1  0.0-6.0  a late news broadcast on a fictional channel; the live shot is a real render of the tower
//                (RT_T) under the broadcast package. Floor 22's bays turn red inside the clip.
// 6.0            matched transition: the renderer stops drawing the TV room and draws the tower directly,
//                through the same frustum, so the picture continues without a cut.
// EXT  6.0-9.2   the tower cam keeps zooming onto floor 22's corner; a shadow walks along the blinds.
// No people and no rain: a dry, clear night. Everything is procedural; figures are fictional.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { V, seeded, canvasTex, skyline, smooth, clamp01, fovFor } from './kit.js';
import { nycCity } from './city.js';

const FLOOR = 4, LEVEL = 22, HALF = 18, BAYS = 24, BAY = 1.5, PANE_H = 3.0;
const Y22 = (LEVEL - 1) * FLOOR;
const CAM = V(-390, Y22 + 2, 580);                      // rooftop across the river, level with floor 22
// His office is the last bay of the front face, at the tower's east corner: the right-hand silhouette from the lens.
const T0 = V(0, 82, 0), T1 = V(2, Y22 + 1.6, HALF), T2 = V(16.4, Y22 + 1.55, HALF);
// film_script_v4 §1: TV until 34.6 s (live tower cam from 24.7), then the district, our tower, floor 22, the corner bay.
const SANS = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif', MONO = '"IBM Plex Mono", "SF Mono", Menlo, monospace';
// Sound and caption cues on the film clock (voice starts from the measured clip lengths: A1 10.7 s, AN 11.4 s, A2 9.6 s).
export const CUES = [[1.8, 'voice:anchor1'], [13.1, 'voice:analyst'], [24.9, 'voice:anchor2'], [34.6, 'tvOpen'], [34.6, 'credit:on'], [41.1, 'alarm'], [41.4, 'ring0'], [42.0, 'ring1'], [42.7, 'ring2'], [45.1, 'credit:off']];
export const LIVE_CUT = 24.7, TV_END = 34.6, ALARM = 41.1, EXT_END = 45.1;

// Picture vfov of the broadcast camera, in log space: Hermite segments through the spec's knots, smooth zoom speed.
function herm(p0, p1, m0, m1, dt, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * dt * m1;
}
const KN = [[LIVE_CUT, 16], [TV_END, 13], [38.6, 9], [ALARM, 5], [43.1, 3], [EXT_END, 1.2]].map(([t, f]) => [t, Math.log(f)]);
const SLOPE = KN.map((k, i) => (i === 0 || i === KN.length - 1 ? (i === 0 ? (KN[1][1] - KN[0][1]) / (KN[1][0] - KN[0][0]) : 0) : (KN[i + 1][1] - KN[i - 1][1]) / (KN[i + 1][0] - KN[i - 1][0])));
export function pictureFov(t) {
  if (t <= KN[0][0]) return Math.exp(KN[0][1]);
  for (let i = 0; i < KN.length - 1; i++) {
    const [t0, l0] = KN[i], [t1, l1] = KN[i + 1];
    if (t <= t1) return Math.exp(herm(l0, l1, SLOPE[i], SLOPE[i + 1], t1 - t0, (t - t0) / (t1 - t0)));
  }
  return Math.exp(KN[KN.length - 1][1]);
}

// ---------- The tower's glass: procedural interior mapping per pane ----------
const paneVS = /* glsl */`
attribute vec4 aState;   // kind, lit, seed, red
attribute float aS;      // position along the facade (m)
varying vec2 vUv; varying vec3 vView; varying vec4 vState; varying float vS; varying float vDist;
void main() {
  vUv = uv; vState = aState; vS = aS;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  mat3 R = mat3(modelMatrix * instanceMatrix);
  vView = transpose(R) * (wp.xyz - cameraPosition);
  vec4 mv = viewMatrix * wp; vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const paneFS = /* glsl */`
uniform vec4 uWalk; uniform vec3 uFog; uniform float uFogD; uniform float uTime;
varying vec2 vUv; varying vec3 vView; varying vec4 vState; varying float vS; varying float vDist;
const vec3 K40 = vec3(1.0, 0.70, 0.43);
const vec3 K30 = vec3(1.0, 0.52, 0.22);
const vec3 RED = vec3(1.0, 0.055, 0.035);
float hash(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// One open-plan room behind the glass, continuous along the facade (no side walls).
vec3 room(vec2 p, vec3 d, float kind, float lit, float seed, float red) {
  float D = 6.5 + seed * 3.0, H = 3.0;
  vec3 K = kind > 2.5 ? mix(K40, RED * 0.9, red * 0.55) : kind > 1.5 ? K30 : K40;
  float tz = -D / min(d.z, -1e-4);
  float ty = d.y > 0.0 ? (H - p.y) / d.y : -p.y / min(d.y, -1e-4);
  float t = min(tz, ty);
  vec3 h = vec3(p.x + vS + d.x * t, p.y + d.y * t, d.z * t);
  vec3 c;
  if (ty < tz) {
    if (d.y > 0.0) {   // ceiling: recessed troffers on a 1.2 x 1.8 m grid
      vec2 g = vec2(fract(h.x / 1.2), fract(-h.z / 1.8));
      float tr = step(0.2, g.x) * step(g.x, 0.7) * step(0.25, g.y) * step(g.y, 0.6);
      c = K * (0.06 + tr * 2.6) * lit + (kind > 2.5 ? RED * 0.06 * red : vec3(0.0));   // red spill on the ceiling, capped
    } else {           // carpet, brighter under the lights
      c = K * (0.05 + 0.05 * hash2(floor(h.xz * 2.0))) * lit;
    }
  } else {
    c = K * (0.12 + 0.05 * smoothstep(0.0, 3.0, h.y)) * lit;   // back wall
    if (kind > 2.5) { float ws = step(1.1, h.y) * step(h.y, 2.2) * step(0.3, fract(h.x / 4.0 + seed)) * step(fract(h.x / 4.0 + seed), 0.62);   // SOC wall screens: dashboards, not floods
      c += RED * red * ws * (0.08 + 0.14 * step(0.55, fract(h.y * 9.0)) * step(0.2, fract(h.x * 1.7))); }
  }
  // Furniture plane at mid depth: desk tops, monitor screens, partitions.
  float Dm = 2.0 + seed * 1.4, tm = -Dm / min(d.z, -1e-4);
  if (tm < t) {
    vec2 m = vec2(p.x + vS + d.x * tm, p.y + d.y * tm);
    float cell = floor(m.x / 1.6), u = fract(m.x / 1.6), r = hash(cell + seed * 17.0);
    float desk = step(0.70, m.y) * step(m.y, 0.76) * step(0.05, u) * step(u, 0.95);
    float panel = step(m.y, 1.15) * step(0.76, m.y) * step(0.5, r) * step(0.1, u) * step(u, 0.9);
    float mon = step(0.84, m.y) * step(m.y, 1.12) * step(0.25, u) * step(u, 0.55) * step(0.25, r);
    float legs = step(m.y, 0.7) * (step(0.06, u) * step(u, 0.09) + step(0.91, u) * step(u, 0.94));
    if (desk + panel + legs > 0.0) c = K * 0.035 * lit + (kind > 2.5 ? RED * 0.05 * red * (desk > 0.0 ? 1.6 : 0.6) : vec3(0.0));
    if (mon > 0.0) { vec2 mu = vec2((u - 0.40) / 0.15, (m.y - 0.98) / 0.14); float bez = step(max(abs(mu.x), abs(mu.y)), 0.86);
      c = kind > 2.5 ? RED * red * mix(0.12, 1.7 - 0.4 * step(0.5, fract(m.y * 40.0)), bez) : (kind > 1.5 ? K30 * 0.6 : vec3(0.55, 0.72, 1.0) * 0.9) * max(lit, 0.25); }
    // Empty chairs pushed aside from the desks: backs top out at 0.88 m, below and beside every screen.
    float cu = (u - 0.80 - (r - 0.5) * 0.08) / 0.09, cy = m.y - 0.72;
    if (kind > 2.5 && r > 0.3 && abs(cu) < 1.0 && cy > -0.25 && cy < 0.16 - 0.06 * cu * cu) c = RED * 0.012 * red;
  }
  if (kind > 0.5 && kind < 1.5) {          // dark floor: an exit sign, a stand-by monitor
    c = vec3(0.004, 0.005, 0.007);
    if (ty >= tz && h.y > 2.38 && h.y < 2.52 && abs(fract(h.x / 28.0 + seed * 0.1) - 0.5) < 0.008) c = vec3(0.003, 0.034, 0.012);   // exit signs deep in the core
  }
  return c;
}
vec3 office(vec2 p, vec3 d) {
  float D = 4.2, H = 3.0;
  float tz = -D / min(d.z, -1e-4), ty = d.y > 0.0 ? (H - p.y) / d.y : -p.y / min(d.y, -1e-4), t = min(tz, ty);
  vec3 h = vec3(p.x + vS + d.x * t, p.y + d.y * t, d.z * t);
  // Furniture sits on this pane's line of sight from the lens (the long lens looks in at an angle).
  float k = d.x / max(-d.z, 1e-3), front = step(-30.0, vS);
  float lx = vS + k * 1.9 + 0.30;                                      // desk lamp, along-facade metres
  vec3 c;
  if (ty < tz) c = d.y > 0.0 ? K30 * (0.03 + 0.12 * exp(-pow(h.x - lx, 2.0) / 2.0) * front) : K30 * 0.035;   // ceiling, carpet
  else { float r2 = pow(h.x - lx, 2.0) + pow(h.y - 1.2, 2.0) * 1.6; c = K30 * (0.03 + 0.42 * exp(-r2 / 2.2) * front);     // back wall, lamp pool
    float bs = vS + k * D + 0.35; if (abs(h.x - bs) < 0.3 && h.y > 0.2 && h.y < 2.1) c = K30 * 0.06 * (0.55 + 0.45 * step(0.5, fract(h.y * 2.6))) * (0.6 + 0.4 * step(0.5, fract(h.x * 11.0))); }  // bookshelf
  if (front > 0.5) {
    float tm = -1.9 / min(d.z, -1e-4);
    if (tm < t) {
      vec2 m = vec2(p.x + vS + d.x * tm, p.y + d.y * tm);
      float dx = vS + k * 1.9;
      if (m.y > 0.72 && m.y < 0.77 && abs(m.x - dx) < 0.62) c = K30 * 0.26;                                   // desk top, lamp-lit
      if (m.y < 0.72 && abs(abs(m.x - dx) - 0.58) < 0.025) c = K30 * 0.025;                                   // legs
      if (abs(m.x - (dx - 0.22)) < 0.17 && m.y > 0.78 && m.y < 1.0) c = vec3(0.55, 0.72, 1.0) * 1.5 * (0.85 + 0.15 * step(0.5, fract(m.y * 30.0)));   // laptop
      if (abs(m.x - (dx - 0.22)) < 0.17 && m.y > 0.77 && m.y < 0.785) c = vec3(0.12);                          // its base
      if (abs(m.x - lx) < 0.11 && m.y > 1.06 && m.y < 1.2) c = vec3(1.0, 0.66, 0.32) * 3.2;                 // shade (bulb hidden)
      if (abs(m.x - lx - 0.03) < 0.012 && m.y > 0.77 && m.y < 1.08) c = K30 * 0.03;                           // arm
      if (abs(m.x - (dx + 0.12)) < 0.035 && m.y > 0.77 && m.y < 0.85) c = vec3(0.85) * 0.25;                  // the cup
    }
    // The empty chair, turned away from the desk, nearer the glass.
    float tc = -1.2 / min(d.z, -1e-4);
    if (tc < t) { vec2 m = vec2(p.x + vS + d.x * tc, p.y + d.y * tc); float cu = (m.x - (vS + k * 1.2 - 0.50)) / 0.22;
      if (abs(cu) < 1.0 && m.y > 0.45 && m.y < 0.95 - 0.10 * cu * cu) c = K30 * 0.012 + vec3(0.55, 0.72, 1.0) * 0.05 * smoothstep(0.75, 1.0, abs(cu)); }
  }
  return c;
}
void main() {
  float kind = vState.x, lit = vState.y, seed = vState.z, red = vState.w;
  vec2 p = vec2((vUv.x - 0.5) * 1.44, vUv.y * 3.0);
  vec3 d = normalize(vView);
  vec3 col;
  if (kind > 2.5 && kind < 3.5) {
    // Floor 22: the same open plan as every other floor, every screen on it red, the room washed by them.
    // Dark like the rest until the alarm; then the sleeping screens wake red, bay by bay. One amber strobe on the SOC wall.
    vec3 dark = room(p, d, 1.0, 0.0, seed, 0.0);
    vec3 lit22 = room(p, d, 3.0, 0.0, seed, red);
    col = mix(dark, lit22, smoothstep(0.0, 0.25, red));
    if (seed < 0.08) col += vec3(1.0, 0.69, 0.0) * 0.9 * red * step(0.88, fract(uTime * 2.0)) * step(1.9, p.y) * step(p.y, 2.3) * step(abs(p.x), 0.3);
    for (int i = 0; i < 3; i++) {
      float w = uWalk[i];
      float g = exp(-(pow(vS - w, 2.0) / (2.0 * 0.05)) - pow(p.y - 1.0, 2.0) / (2.0 * 0.22));
      col *= 1.0 - 0.6 * g;
    }
  } else if (kind > 3.5) {
    // His corner office: half-open venetian blinds, backlit; through the gaps, a lamp, a laptop, an empty chair.
    col = office(p, d);
    float sl = fract(p.y / 0.065);
    col = mix(col, K30 * 0.055 + col * 0.2, smoothstep(0.58, 0.64, sl) * (1.0 - smoothstep(0.94, 1.0, sl)));
  } else {
    col = room(p, d, kind, lit, seed, 0.0);
  }
  // Glass: grey tint and a Fresnel reflection of the night sky.
  float c = clamp(-d.z, 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - c, 5.0);
  vec3 rr = reflect(d, vec3(0.0, 0.0, 1.0));
  vec3 sky = mix(vec3(0.030, 0.032, 0.042), vec3(0.008, 0.009, 0.013), clamp(rr.y * 3.0, 0.0, 1.0));
  col = col * vec3(0.60, 0.66, 0.70) * (1.0 - F) + sky * F;
  float f = 1.0 - exp(-uFogD * uFogD * vDist * vDist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

function buildTower(small) {
  const r = seeded(2218);
  const scene = new THREE.Scene();
  const fogCol = new THREE.Color(0x1a1f2a);
  scene.fog = new THREE.FogExp2(0x1a1f2a, 0.00058);   // 15% at 700 m, ~43% at 1.3 km
  // Sky: moonless, lit from below by the city (skyglow #B8B4C8, very dim).
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ float h = clamp(vD.y, -0.2, 1.0); vec3 glow = vec3(0.043,0.042,0.047); vec3 top = vec3(0.0021,0.0027,0.0037); gl_FragColor = vec4(mix(glow, top, smoothstep(-0.03, 0.22, h)), 1.0); }',
  }));
  sky.renderOrder = -1; scene.add(sky);
  scene.add(new THREE.HemisphereLight(0x3a4254, 0x07080a, 0.6));
  const glow = new THREE.DirectionalLight(0xb8b4c8, 0.25); glow.position.set(-1, 0.4, 1); scene.add(glow);

  // Panes: two visible faces (front +z, west -x), 24 bays x 40 floors each.
  const panes = [];
  for (const face of ['front', 'west']) {
    for (let f = 1; f <= 40; f++) {
      const y0 = (f - 1) * FLOOR + 0.1;
      // Lights come on in runs of bays, not at random: a team, a meeting room, an empty wing.
      let run = 0, kind = 1, lit = 0;
      for (let k = 0; k < BAYS; k++) {
        if (run <= 0) {
          run = 2 + ((r() * 6) | 0);
          const q = r();
          void q; kind = 1; lit = 0;                 // 21:47: the building has gone home
        }
        run--;
        let kk = kind, ll = lit;
        if (f === LEVEL) { kk = face === 'front' && k === BAYS - 1 ? 4 : 3; ll = 1; }
        if (f === 1) { kk = 2; ll = 0.35; }          // the lobby and the security desk
        const s = face === 'front' ? -HALF + BAY * (k + 0.5) : HALF - BAY * (k + 0.5);
        const pos = face === 'front' ? V(s, y0, HALF + 0.02) : V(-HALF - 0.02, y0, s);
        panes.push({ face, f, k, kind: kk, lit: ll, seed: r(), s: face === 'front' ? s : -s - 40, pos });
      }
    }
  }
  const n = panes.length;
  const g = new THREE.PlaneGeometry(1.44, PANE_H); g.translate(0, PANE_H / 2, 0);
  const state = new Float32Array(n * 4), sArr = new Float32Array(n);
  const uniforms = { uWalk: { value: new THREE.Vector4(-999, -999, -999, -999) }, uFog: { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) }, uFogD: { value: 0.00058 }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: paneVS, fragmentShader: paneFS });
  const im = new THREE.InstancedMesh(g, mat, n);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  panes.forEach((p, i) => {
    Q.setFromAxisAngle(V(0, 1, 0), p.face === 'front' ? 0 : -Math.PI / 2);
    M.compose(p.pos, Q, S1); im.setMatrixAt(i, M);
    state.set([p.kind, p.lit, p.seed, 0], i * 4); sArr[i] = p.s;
  });
  const stateAttr = new THREE.InstancedBufferAttribute(state, 4); stateAttr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aState', stateAttr); g.setAttribute('aS', new THREE.InstancedBufferAttribute(sArr, 1));
  im.frustumCulled = false; scene.add(im);
  const red22 = panes.map((p, i) => (p.f === LEVEL && p.kind === 3 ? { i, at: ALARM + (p.face === 'front' ? BAYS + p.k : BAYS - 1 - p.k) * 0.055 } : null)).filter(Boolean);

  // Mullions (50 mm fins) and spandrel bands, one merged mesh; a dark core closes the other faces.
  const parts = [];
  const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); parts.push(b); };
  for (let k = 0; k <= BAYS; k++) {
    const s = -HALF + k * BAY;
    box(0.06, 160, 0.3, s, 80, HALF + 0.1);
    box(0.3, 160, 0.06, -HALF - 0.1, 80, -s);
  }
  for (let f = 0; f <= 40; f++) {
    const y = f * FLOOR + 0.1 + PANE_H + 0.5 - (f === 40 ? 0 : 0);
    box(36.4, 1.0, 0.24, 0, f * FLOOR - 0.4 + 0.0, HALF + 0.08);
    box(0.24, 1.0, 36.4, -HALF - 0.08, f * FLOOR - 0.4, 0);
    void y;
  }
  box(35.6, 160, 35.6, 0, 80, 0);                       // core
  box(36.6, 2.4, 36.6, 0, 161.2, 0);                     // parapet
  box(12, 6, 10, 4, 165, -4);                            // plant room
  box(0.27, 18, 0.27, -6, 171, 6);                       // mast
  const frame = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x0d1015, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.25 }));
  scene.add(frame);
  // Obstruction light on the mast, 30 flashes a minute.
  const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1f).multiplyScalar(6) }));
  mastLight.position.set(-6, 180.3, 6); scene.add(mastLight);

  // The city: lower Manhattan from the NYC building-footprint survey, extruded to surveyed heights.
  const city = { update() {}, ready: null };
  city.ready = nycCity(scene, { fog: uniforms.uFog.value, fogD: 0.00058, clear: 34, lens: { pos: CAM }, small, origin: [50, 320], rot: 78.9 * Math.PI / 180 })
    .then((c) => { city.update = c.update; city.mesh = c.mesh; })
    .catch(() => { const s = skyline(scene, { center: V(0, 0, 0), radius: [90, 620], count: small ? 34 : 60, baseY: 0, small, arc: [2.64, 7.9] }); city.update = s.update; });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  const cam = new THREE.PerspectiveCamera(15, 16 / 9, 2, 6000);
  cam.position.copy(CAM);
  return { scene, cam, im, stateAttr, panes, red22, uniforms, mastLight, city };
}

// ---------- The TV room ----------
function buildTv(small, env) {
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);
  scene.environment = env; scene.environmentIntensity = 0.05;
  const r = seeded(24);
  const plaster = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#5e5a55'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`; c.fillRect(r() * w, r() * h, 2, 2); } }, { repeat: [4, 2] });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshStandardMaterial({ map: plaster, roughness: 0.95 }));
  wall.position.set(0, 2, -0.08); scene.add(wall);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), wall.material); side.rotation.y = Math.PI / 2; side.position.set(-2.6, 2, 2.4); scene.add(side);
  const floorT = canvasTex(512, 512, (c, w, h) => { for (let i = 0; i < 8; i++) { const b = 26 + r() * 10; c.fillStyle = `rgb(${b + 14},${b + 8},${b})`; c.fillRect(0, i * 64, w, 64); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, i * 64, w, 2); } }, { repeat: [3, 3] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 3; scene.add(floor);
  // Low walnut console under the set; its front edge is the soft foreground at the start.
  const walnut = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.45 });
  const console1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.5), walnut); console1.position.set(0, 0.3, 0.2); scene.add(console1);
  // The set: 65-inch panel, 8 mm gloss bezel; the picture is the tower render.
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.446, 0.816, 0.03), new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.12, metalness: 0.2 }));
  bezel.position.set(0, 1.3, -0.04); scene.add(bezel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.43, 0.80), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.9, 0.9) }));
  screen.position.set(0, 1.3, -0.024); scene.add(screen);
  // Broadcast graphics: their own canvas layer, never baked into the feed.
  const gfx = document.createElement('canvas'); gfx.width = 1280; gfx.height = 720;
  const gtex = new THREE.CanvasTexture(gfx); gtex.colorSpace = THREE.SRGBColorSpace;
  const pkg = new THREE.Mesh(new THREE.PlaneGeometry(1.43, 0.80), new THREE.MeshBasicMaterial({ map: gtex, transparent: true, color: new THREE.Color(0.85, 0.85, 0.85), depthWrite: false }));
  pkg.position.set(0, 1.3, -0.023); scene.add(pkg);
  // The picture is the only light in the room.
  const area = new THREE.RectAreaLight(0x9fb0c8, 3.2, 1.43, 0.8); area.position.set(0, 1.3, -0.02); area.lookAt(0, 1.3, 5); scene.add(area);
  scene.add(new THREE.HemisphereLight(0x223040, 0x000000, 0.04));
  const cam = new THREE.PerspectiveCamera(27, 16 / 9, 0.05, 30);
  return { scene, cam, screen, pkg, gfx, gtex, area };
}

// ---------- ARLOW 24 (fictional channel): the studio and the phone-in, drawn once at load ----------
function drawStudio(p = false) {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'), r = seeded(88);
  const bg = g.createLinearGradient(0, 0, 0, 720); bg.addColorStop(0, '#060b16'); bg.addColorStop(1, '#0b1424'); g.fillStyle = bg; g.fillRect(0, 0, 1280, 720);
  // LED wall: a soft-focus night skyline, blue-cyan wash.
  g.save(); g.filter = 'blur(6px)';
  for (let i = 0; i < 46; i++) { const w = 18 + r() * 46, h = 90 + r() * 300, x = r() * 1280; g.fillStyle = `rgba(${20 + r() * 20},${40 + r() * 30},${80 + r() * 40},.9)`; g.fillRect(x, 470 - h, w, h);
    for (let k = 0; k < 14; k++) { g.fillStyle = r() < 0.5 ? 'rgba(150,200,255,.55)' : 'rgba(255,214,160,.45)'; g.fillRect(x + r() * w, 470 - r() * h, 3, 3); } }
  g.restore();
  const wash = g.createRadialGradient(640, 250, 50, 640, 250, 760); wash.addColorStop(0, 'rgba(40,110,200,.18)'); wash.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = wash; g.fillRect(0, 0, 1280, 720);
  // Voice-over on the video wall, as newsrooms run it: the headline and an explainer, no desk, no empty chair.
  g.fillStyle = 'rgba(4,8,18,.62)'; g.fillRect(0, 0, 1280, 720);
  // Landscape layout, or (p) the same story stacked inside the centre column a phone sees: x 478-802, above the strap at 520.
  const L = p ? { bar: [478, 106, 6, 78], hf: 40, hx: 498, hy: [142, 184], sf: 18, sx: 478, sy: [222, 246], box: [478, 272, 324, 214], tf: 15, tx: 496, ty: 300,
    X0: 512, X1: 768, lab: 496, lf: 14, lo: 30, ff: 13, fo: 26, dot: 7, wo: 24, rows: [[364, 768 - 24, 28 * 0.8], [450, 512 + 110, 17]] }
    : { bar: [96, 116, 8, 96], hf: 54, hx: 128, hy: [160, 214], sf: 24, sx: 98, sy: [266, 298], box: [640, 140, 560, 300], tf: 18, tx: 670, ty: 178,
    X0: 680, X1: 1150, lab: 670, lf: 17, lo: 34, ff: 15, fo: 30, dot: 9, wo: 26, rows: [[266, 1150 - 30, 28], [384, 680 + 120, 20]] };
  g.fillStyle = '#d7263d'; g.fillRect(...L.bar);
  g.fillStyle = '#e4e9f2'; g.font = `800 ${L.hf}px ${SANS}`; g.fillText('AI-DRIVEN', L.hx, L.hy[0]); g.fillText('ATTACKS', L.hx, L.hy[1]);
  g.fillStyle = 'rgba(200,215,235,.75)'; g.font = `500 ${L.sf}px ${SANS}`; g.fillText('Flaws found and exploited', L.sx, L.sy[0]); g.fillText('faster than they are patched', L.sx, L.sy[1]);
  // The patch window, before and now (the analyst's own words: weeks, then hours).
  const { X0, X1 } = L; g.fillStyle = 'rgba(8,14,28,.82)'; g.fillRect(...L.box); g.strokeStyle = 'rgba(120,170,255,.28)'; g.lineWidth = 2; g.strokeRect(...L.box);
  g.fillStyle = '#8fb0d8'; g.font = `700 ${L.tf}px ${SANS}`; g.fillText('THE PATCH WINDOW', L.tx, L.ty);
  const row = (y, x2, lab, when, hot, size) => {
    g.fillStyle = 'rgba(200,215,235,.8)'; g.font = `600 ${L.lf}px ${SANS}`; g.fillText(lab, L.lab, y - L.lo);
    g.strokeStyle = hot ? 'rgba(255,90,90,.9)' : 'rgba(140,190,255,.75)'; g.lineWidth = p ? 3 : 4; g.beginPath(); g.moveTo(X0 + 10, y); g.lineTo(x2, y); g.stroke();
    for (const [x, c] of [[X0 + 10, '#8fd0ff'], [x2, hot ? '#ff5a5a' : '#8fd0ff']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, L.dot, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(200,215,235,.65)'; g.font = `500 ${L.ff}px ${SANS}`; g.fillText('fix released', X0 - 16, y + L.fo); g.fillText('exploited', x2 - (p ? 24 : 30), y + L.fo);
    g.fillStyle = hot ? '#ff7b7b' : '#e4e9f2'; g.font = `800 ${Math.round(size)}px ${SANS}`; g.textAlign = 'right'; g.fillText(when, X1 + 20, y - L.wo); g.textAlign = 'left';
  };
  row(L.rows[0][0], L.rows[0][1], 'BEFORE', 'weeks', false, L.rows[0][2]); row(L.rows[1][0], L.rows[1][1], 'NOW', 'can be hours', true, L.rows[1][2]);   // the analyst hedges; so does the chart
  return c;
}
function drawRemote(p = false) {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d'), r = seeded(17);
  const bg = g.createLinearGradient(0, 0, 1280, 720); bg.addColorStop(0, '#0a1020'); bg.addColorStop(1, '#141b2e'); g.fillStyle = bg; g.fillRect(0, 0, 1280, 720);
  // Left box: the guest's home office, camera-blurred, nobody in frame. Phones: the same tile, scaled into the top of the centre column.
  g.save(); if (p) { const k = 324 / 640; g.translate(478, 96); g.scale(k, k); g.translate(-70, -110); }
  g.beginPath(); g.rect(70, 110, 640, 400); g.clip();
  g.fillStyle = '#3a3128'; g.fillRect(70, 110, 640, 400);
  g.filter = 'blur(5px)';
  g.fillStyle = '#2a2119'; g.fillRect(90, 130, 260, 380);
  for (let sh = 0; sh < 4; sh++) for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(${20 + r() * 30},${20 + r() * 25}%,${18 + r() * 22}%)`; g.fillRect(100 + i * 15, 145 + sh * 90, 12, 70 + r() * 10); }
  const lamp = g.createRadialGradient(560, 220, 5, 560, 220, 240); lamp.addColorStop(0, 'rgba(255,205,140,.9)'); lamp.addColorStop(1, 'rgba(255,205,140,0)'); g.fillStyle = lamp; g.fillRect(70, 110, 640, 400);
  g.fillStyle = '#1d2a1c'; g.beginPath(); g.ellipse(640, 430, 50, 80, 0, 0, 7); g.fill();
  g.fillStyle = '#5a4a3a'; g.fillRect(380, 420, 260, 90);
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.15)'; if (p) g.strokeRect(478, 96, 324, 202); else g.strokeRect(70, 110, 640, 400);
  // Right tile (phones: lower tile): video off, audio only.
  const T = p ? { x: 478, y: 312, w: 324, h: 190, cy: 372, r: 40, f1: 30, o1: 11, y2: 444, f2: 18, y3: 470, f3: 15 } : { x: 750, y: 110, w: 460, h: 400, cy: 270, r: 62, f1: 44, o1: 16, y2: 384, f2: 22, y3: 414, f3: 18 }, cx = T.x + T.w / 2;
  g.fillStyle = '#0d1220'; g.fillRect(T.x, T.y, T.w, T.h); g.strokeStyle = 'rgba(255,255,255,.15)'; g.strokeRect(T.x, T.y, T.w, T.h);
  g.fillStyle = '#26304a'; g.beginPath(); g.arc(cx, T.cy, T.r, 0, 7); g.fill();
  g.fillStyle = '#c9d3ea'; g.font = `600 ${T.f1}px ${SANS}`; g.textAlign = 'center'; g.fillText('RH', cx, T.cy + T.o1);
  g.font = `500 ${T.f2}px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('Video off', cx, T.y2);
  g.font = `400 ${T.f3}px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('Audio only · phone line', cx, T.y3);
  g.textAlign = 'left';
  return c;
}
// The package: bug, two-tier strap, name super, location tag, quantum strap. Drawn on its own layer.
// Phones see only the centre of the picture once the camera closes in, so there it sits inside the centre column.
function drawPackage(g, t, aspect) {
  const W = 1280, portrait = aspect < 1, cw = portrait ? Math.max(300, W * aspect / (16 / 9)) - 24 : 1024, x0 = (W - cw) / 2;   // 10% title-safe
  g.clearRect(0, 0, W, 720);
  const io = (a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
  // Bug: 0.3 in, out 33.9-34.2.
  const bug = io(0.3, 0.6, 33.9, 34.2);
  if (bug > 0) {
    g.globalAlpha = bug; g.font = `600 ${portrait ? 18 : 26}px ${SANS}`; const bw = g.measureText('ARLOW 24').width, bx = x0 + cw - bw - (portrait ? 62 : 84);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('ARLOW 24', bx, portrait ? 59 : 80);
    g.fillStyle = '#e5322d'; g.fillRect(bx + bw + 12, portrait ? 42 : 56, portrait ? 46 : 66, portrait ? 24 : 30);
    g.fillStyle = '#fff'; g.font = `700 ${portrait ? 14 : 18}px ${SANS}`; g.fillText('LIVE', bx + bw + (portrait ? 20 : 25), portrait ? 59 : 78);
  }
  const strap = (y, w1, a1, a2, label, labelBg, head, sub) => {
    let fs1 = portrait ? 22 : 30, fs2 = portrait ? 18 : 26; const h1 = portrait ? 40 : 52, h2 = portrait ? 34 : 46;
    // Never wider than the title-safe column: the type steps down until the strap fits.
    const fit = (txt, fs, w, pad) => { while (fs > 12) { g.font = `${w} ${fs}px ${SANS}`; if (g.measureText(txt).width + pad <= cw) break; fs--; } return fs; };
    fs1 = fit((label || '') + head, fs1, 800, (label ? 28 : 0) + 32); if (sub) fs2 = fit(sub, fs2, 400, 32);
    g.globalAlpha = 1;
    if (a1 > 0) {
      g.font = `800 ${fs1}px ${SANS}`; const lw = label ? g.measureText(label).width + 28 : 0, hw = g.measureText(head).width + 32;
      g.save(); g.beginPath(); g.rect(x0, y, (lw + hw) * a1, h1); g.clip();
      if (label) { g.fillStyle = labelBg; g.fillRect(x0, y, lw, h1); g.fillStyle = '#fff'; g.fillText(label, x0 + 14, y + h1 * 0.72); }
      g.fillStyle = '#f4f4f2'; g.fillRect(x0 + lw, y, hw, h1); g.fillStyle = '#111'; g.fillText(head, x0 + lw + 16, y + h1 * 0.72); g.restore();
    }
    if (a2 > 0 && sub) {
      g.font = `400 ${fs2}px ${SANS}`; const sw = Math.min(cw, g.measureText(sub).width + 32);
      g.save(); g.beginPath(); g.rect(x0, y + h1, sw * a2, h2); g.clip(); g.fillStyle = 'rgba(12,13,16,.92)'; g.fillRect(x0, y + h1, sw, h2);
      g.fillStyle = '#fff'; g.fillText(sub, x0 + 16, y + h1 + h2 * 0.7); g.restore();
    }
  };
  const Y = portrait ? 520 : 560;
  // Tier 1/2: 2.2 / 2.32 in, out 12.6-12.9.
  { const o = 1 - smooth((t - 12.6) / 0.3); if (t > 2.2 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y, 0, smooth((t - 2.2) / 0.35), smooth((t - 2.32) / 0.35), 'BREAKING', '#d7263d', 'AI-DRIVEN ATTACKS', 'Warnings of faster, automated intrusions'); g.restore(); } }
  // Name super: 13.0-21.0, out 21.0-21.4.
  { const o = 1 - smooth((t - 21.0) / 0.4); if (t > 13.0 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y, 0, smooth((t - 13.0) / 0.35), smooth((t - 13.12) / 0.35), 'ON THE LINE', '#2a3550', 'R. Halden', 'Former incident responder'); g.restore(); } }
  // Location tag 24.7 and quantum strap 25.5, both out 33.4-33.9.
  const loc = io(24.7, 25.0, 33.4, 33.9);
  if (loc > 0) { g.globalAlpha = loc; g.font = `500 ${portrait ? 15 : 19}px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('Live  ·  Financial District  ·  21:47', x0 + 4, portrait ? 96 : 80); g.globalAlpha = 1; }
  { const o = 1 - smooth((t - 33.4) / 0.5); if (t > 25.5 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y + (portrait ? 0 : 20), 0, smooth((t - 25.5) / 0.35), 0, null, null, 'QUANTUM DEADLINE: 2035', ''); g.restore(); } }
  g.globalAlpha = 1;
}
const PKG_WINDOWS = [[0.3, 0.6], [2.2, 2.7], [12.6, 12.9], [13.0, 13.5], [21.0, 21.4], [24.7, 25.0], [25.5, 25.9], [33.4, 34.2]];

export function createOpening({ env, small, renderer }) {
  const tower = buildTower(small);
  tower.scene.environment = env; tower.scene.environmentIntensity = 0.3;
  const tv = buildTv(small, env);
  const bufH = () => Math.min(1440, Math.round(renderer.getDrawingBufferSize(new THREE.Vector2()).y));
  const rt = new THREE.WebGLRenderTarget(Math.round(bufH() * 16 / 9), bufH(), { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const feeds = { studio: mk(drawStudio()), remote: mk(drawRemote()), studioP: mk(drawStudio(true)), remoteP: mk(drawRemote(true)), live: rt.texture };
  const feedLight = { studio: 0x7f9cc8, remote: 0xc8b090, live: 0x9fb0c8 };
  // Two screen materials, swapped, never edited in place: a canvas feed and the linear live render need different programs,
  // and an in-place switch would drop one program and compile it again at every cut.
  const matFeed = tv.screen.material; matFeed.map = feeds.studio; matFeed.needsUpdate = true;
  const matLive = matFeed.clone(); matLive.map = rt.texture;
  let feedNow = '';
  let portraitNow = false;
  function setFeed(base, t, t0, t1) {
    const name = base !== 'live' && portraitNow ? base + 'P' : base;
    if (feedNow !== name) { feedNow = name; if (name === 'live') tv.screen.material = matLive; else { tv.screen.material = matFeed; matFeed.map = feeds[name]; } tv.area.color.setHex(feedLight[base]); }
    if (name !== 'live') { const r = 1 - 0.02 * clamp01((t - t0) / (t1 - t0)); feeds[name].repeat.set(r, r); feeds[name].offset.set((1 - r) / 2, (1 - r) / 2); }
  }
  setFeed('studio', 0, 0, 1);
  const g = tv.gfx.getContext('2d');
  let pkgKey = '';
  const look = new THREE.Vector3(), tmp = new THREE.Vector3();

  // Broadcast camera at time t; picture vfov in degrees, with the operator's follow and wind on the head.
  // Look path (film_script_v4 §1): the district with our tower right of centre; a pan that lands it on the right
  // third while tilting toward the lobby; a tilt up to floor 22; floor 22 centred; the corner bay.
  const FWD = V(-CAM.x, 0, -CAM.z).normalize(), LEFT = V(FWD.z, 0, -FWD.x);   // camera's left, horizontal
  const LK = [[LIVE_CUT, V(0, 95, 0).addScaledVector(LEFT, 62)], [TV_END, V(0, 86, 0).addScaledVector(LEFT, 46)], [38.6, V(0, 40, 0).addScaledVector(LEFT, 30)],
    [ALARM, T1.clone()], [43.1, T1.clone().lerp(T2, 0.35)], [EXT_END, T2.clone()]];
  function aimNews(t) {
    const fov = pictureFov(t);
    let i = 0; while (i < LK.length - 2 && t > LK[i + 1][0]) i++;
    const [t0, a] = LK[i], [t1, b] = LK[i + 1], u = smooth(clamp01((t - t0) / (t1 - t0)));
    look.lerpVectors(a, b, u);
    const j = Math.tan((0.0012 * Math.PI) / 180) * CAM.distanceTo(look);
    look.x += (Math.sin(t * 14.5) + Math.sin(t * 23.2)) * 0.5 * j; look.y += (Math.sin(t * 17.9) + Math.sin(t * 12.1)) * 0.5 * j;
    tower.cam.position.copy(CAM); tower.cam.lookAt(look);
    return fov;
  }
  // Floor 22 turns red bay by bay; one shadow walks along the blinds toward the corner.
  function animateTower(t) {
    for (const { i, at } of tower.red22) tower.stateAttr.array[i * 4 + 3] = smooth((t - at) / 0.25);
    tower.stateAttr.needsUpdate = true; tower.uniforms.uTime.value = t;
    tower.uniforms.uWalk.value.set(-999, -999, -999, -999);    // the floor is empty
    tower.mastLight.scale.setScalar((t % 2) < 0.25 ? 1 : 1e-4);   // blink by scale: it stays in every compile, so its first flash never compiles a shader
    tower.city.update(t);
  }
  // TV room camera (50 mm): 3.40 -> 2.10 m over 0-4 s (ease-out), then 2.10 -> 1.67 m to 34.6 s (ease-in-out), scaled so
  // the last frame is the picture covering the frame exactly.
  function aimTv(t, aspect) {
    const fov = fovFor(50, aspect), v = (fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * aspect);
    const dEnd = Math.min(0.40 / Math.tan(v), 0.715 / Math.tan(h)) * 0.995, dMid = dEnd * 2.10 / 1.67, dStart = dEnd * 3.40 / 1.67;
    let d;
    if (t < 4) { const u = clamp01(t / 4); d = dStart + (dMid - dStart) * (1 - Math.pow(1 - u, 3)); }
    else { const u = clamp01((t - 4) / (TV_END - 4)), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; d = dMid + (dEnd - dMid) * e; }
    tv.cam.fov = fov; tv.cam.aspect = aspect; tv.cam.updateProjectionMatrix();
    tv.cam.position.set(0, 1.3, -0.024 + d);
    tv.cam.lookAt(0, 1.3, -0.024);
    return d;
  }
  return {
    tower, tv, rt, END: EXT_END, ready: tower.city.ready,
    // Phase 'tv': the studio, the phone-in, then the live tower cam rendered into RT_T. Phase 'ext': the tower direct.
    update(t, aspect) {
      portraitNow = aspect < 1;
      animateTower(t);
      const fov = aimNews(t);
      if (t < TV_END) {
        if (t >= LIVE_CUT - 1.0) { tower.cam.fov = fov; tower.cam.aspect = 16 / 9; tower.cam.updateProjectionMatrix(); renderer.setRenderTarget(rt); renderer.render(tower.scene, tower.cam); renderer.setRenderTarget(null); }
        if (t < 12.9) setFeed('studio', t, 0, 12.9); else if (t < LIVE_CUT) setFeed('remote', t, 12.9, LIVE_CUT); else setFeed('live', t);
        const anim = PKG_WINDOWS.some(([a, b]) => t >= a - 0.05 && t <= b + 0.6), key = anim ? String(Math.round(t * 30)) : String(PKG_WINDOWS.filter(([a]) => t >= a).length) + (aspect < 1);
        if (key !== pkgKey) { pkgKey = key; drawPackage(g, t, aspect); tv.gtex.needsUpdate = true; }
        tv.area.intensity = 3.2 * (0.92 + 0.08 * Math.sin(t * 7.3) * Math.sin(t * 3.1));
        const dist = aimTv(t, aspect);
        return { phase: 'tv', scene: tv.scene, cam: tv.cam, focus: dist };
      }
      // The visible part of the 16:9 picture: full height when the window is narrower than 16:9.
      const k = aspect > 16 / 9 ? (16 / 9) / aspect : 1;
      tower.cam.fov = (2 * Math.atan(Math.tan((fov * Math.PI) / 360) * k) * 180) / Math.PI;
      tower.cam.aspect = aspect; tower.cam.updateProjectionMatrix();
      return { phase: 'ext', scene: tower.scene, cam: tower.cam, focus: CAM.distanceTo(tmp.copy(look)) };
    },
    resize() { const h = bufH(); rt.setSize(Math.round(h * 16 / 9), h); },
    // Reduced motion: one still of the tower, floor 22 red.
    still(aspect) { animateTower(44); const fov = aimNews(42.5); tower.cam.fov = fov; tower.cam.aspect = aspect; tower.cam.updateProjectionMatrix(); return { scene: tower.scene, cam: tower.cam }; },
    dispose() { rt.dispose(); },
  };
}
