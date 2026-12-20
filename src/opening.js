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
// film_script_v5 §1-2: TV until 25.2 s (guest on a video call 8.6-17.3, live tower cam from 17.3), then the district, our tower, floor 22, the corner bay.
const SANS = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif', MONO = '"IBM Plex Mono", "SF Mono", Menlo, monospace';
// Sound and caption cues on the film clock.
// film_script_v5 §1: measured clips A1 7.61 s, GN 8.21 s, A2 7.01 s (Kokoro, speed 1.0).
export const GUEST_CUT = 8.6, GN_AT = 8.9, LIVE_CUT = 17.3, TV_END = 17.5 + 7.01 + 0.8,   // the last line's measured end + 0.8 s
  ALARM = 30.8, EXT_END = 34.8;
export const CUES = [[0.9, 'voice:anchor1'], [8.9, 'voice:guest'], [17.5, 'voice:anchor2'], [TV_END, 'tvOpen'], [TV_END, 'credit:on'], [30.8, 'alarm'], [31.1, 'ring0'], [31.7, 'ring1'], [32.4, 'ring2'], [34.8, 'credit:off']];

// Picture vfov of the broadcast camera, in log space: Hermite segments through the spec's knots, smooth zoom speed.
function herm(p0, p1, m0, m1, dt, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * dt * m1;
}
const KN = [[LIVE_CUT, 13.5], [TV_END, 11], [28.6, 8.5], [ALARM, 5], [32.8, 3], [EXT_END, 1.2]].map(([t, f]) => [t, Math.log(f)]);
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
float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
// The district as this glass reflects it (as city.js): a dim sky over a band of other towers' windows; it fades to its
// average as the pane shrinks, so nothing crawls.
vec3 cityRefl(vec3 r, float seed, float lod){
  float el = r.y, az = atan(r.x, r.z);
  vec3 sky = mix(vec3(0.050, 0.044, 0.046), vec3(0.008, 0.009, 0.012), smoothstep(-0.02, 0.30, el));
  float B = az * 60.0 + seed * 37.0, b = floor(B);
  float hgt = 0.03 + 0.22 * h3(vec3(b, 1.0, seed)) * h3(vec3(b * 0.37, 2.0, 0.0));
  if (el > hgt) return sky;
  vec2 gp = vec2(B * 5.0, el * 180.0), gi = floor(gp), gf = fract(gp);
  float lit = step(0.82, h3(vec3(gi, b))) * step(0.2, gf.x) * step(gf.x, 0.8) * step(0.25, gf.y) * step(gf.y, 0.75);
  vec3 L = mix(vec3(1.0, 0.8, 0.6), vec3(0.85, 0.92, 1.0), step(0.6, h3(vec3(gi.yx, b))));
  return vec3(0.010, 0.010, 0.012) + mix(lit, 0.18 * 0.36, lod) * L * 0.55;
}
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
  if (kind > 0.5 && kind < 1.5) {          // a dark floor is not black: city spill on the ceiling, the core, an exit sign
    c = vec3(0.0035, 0.004, 0.0055);
    if (ty < tz && d.y > 0.0) { vec2 g = vec2(fract(h.x / 1.2), fract(-h.z / 1.8)); c += vec3(0.010, 0.010, 0.012) * (1.0 - smoothstep(0.0, 6.0, -h.z)) * (0.6 + 0.4 * step(0.2, g.x) * step(g.x, 0.7)); }
    if (ty >= tz && seed < 0.3) c += vec3(1.0, 0.64, 0.38) * 0.010;                                              // an elevator-lobby glow deep in the core
    if (ty >= tz && h.y > 2.38 && h.y < 2.52 && abs(fract(h.x / 28.0 + seed * 0.1) - 0.5) < 0.008) c = vec3(0.034, 0.003, 0.002);   // red exit signs deep in the core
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
    if (vS > -15.0 && vS < -13.6) col += vec3(1.0, 0.69, 0.0) * 0.9 * red * step(0.88, fract(uTime * 2.0)) * step(1.9, p.y) * step(p.y, 2.3) * step(abs(p.x), 0.3);
    for (int i = 0; i < 3; i++) {
      float w = uWalk[i];
      float g = exp(-(pow(vS - w, 2.0) / (2.0 * 0.05)) - pow(p.y - 1.0, 2.0) / (2.0 * 0.22));
      col *= 1.0 - 0.6 * g;
    }
  } else if (kind > 3.5 && kind < 4.5) {
    // His corner office: half-open venetian blinds, backlit; through the gaps, a lamp, a laptop, an empty chair.
    col = office(p, d);
    float sl = fract(p.y / 0.065);
    col = mix(col, K30 * 0.055 + col * 0.2, smoothstep(0.58, 0.64, sl) * (1.0 - smoothstep(0.94, 1.0, sl)));
  } else {
    col = room(p, d, kind, lit, seed, 0.0);
  }
  // Roller shades on the dark floors, seeded per bay and floor: they catch the city's spill, so the floor reads.
  if (kind > 0.5 && kind < 1.5) {
    float bl = hash(seed * 91.7), sh = bl < 0.45 ? 0.0 : bl < 0.70 ? 0.25 + (bl - 0.45) : bl < 0.90 ? 0.75 : 1.0;
    float down = step(1.0 - sh, 1.0 - p.y / 3.0);
    col = mix(col, vec3(0.016, 0.015, 0.016) * (0.85 + 0.3 * hash(seed * 13.1)), down);
  }
  // Glass: reflective low-e (F0 0.12), each pane a little out of plane, so the reflected district breaks pane to pane.
  float lod = smoothstep(0.004, 0.02, fwidth(vUv.x));
  vec3 nrm = normalize(vec3((hash(seed * 7.0) - 0.5) * 0.03, (hash(seed * 3.0) - 0.5) * 0.02, 1.0));
  float c = clamp(-dot(d, nrm), 0.0, 1.0);
  float F = 0.12 + 0.88 * pow(1.0 - c, 5.0);
  vec3 rr = reflect(d, nrm);
  col = col * vec3(0.60, 0.66, 0.70) * (1.0 - F) + cityRefl(rr, seed * 0.37, lod) * F * 1.5;
  if (kind > 4.5) {   // a mechanical floor: anodised louvre blades, the street's glow on their undersides
    float sl = fract(p.y / 0.15);
    col = mix(vec3(0.022, 0.023, 0.026), vec3(0.004, 0.004, 0.005), smoothstep(0.55, 0.72, sl) * (1.0 - lod * 0.6)) + vec3(1.0, 0.62, 0.32) * 0.006 * (1.0 - sl);
  }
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
        if (f === 12 || f === 30) { kk = 5; ll = 0; }  // mechanical floors: louvres, not glass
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
  box(36.6, 6, 36.6, 0, 165.4, 0);                       // the crown screen around the plant
  box(0.27, 18, 0.27, -6, 171, 6);                       // mast
  const frame = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x1a1e24, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.6, emissive: 0x0b0c0e, emissiveIntensity: 1 }));
  scene.add(frame);
  // Uplight on the crown screen's lower edge, 2700K, fading upward.
  { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(255,204,158,1)'); gr.addColorStop(1, 'rgba(255,204,158,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(26.0, 26.0, 6.0, 4, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: new THREE.Color(0.13, 0.13, 0.13), side: THREE.DoubleSide }));
    band.rotation.y = Math.PI / 4; band.position.set(0, 165.4, 0); scene.add(band); }
  // Obstruction light on the mast, 30 flashes a minute.
  const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1f).multiplyScalar(6) }));
  mastLight.position.set(-6, 180.3, 6); scene.add(mastLight);

  // The city: lower Manhattan from OpenStreetMap building parts and streets (city.js); the fallback keeps a ground.
  const city = { update() {}, ready: null };
  city.ready = nycCity(scene, { fog: uniforms.uFog.value, fogD: 0.00058, clear: 34, lens: { pos: CAM }, small, origin: [50, 320], rot: 78.9 * Math.PI / 180 })
    .then((c) => { city.update = c.update; city.mesh = c.mesh; })
    .catch(() => { const gr = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9 })); gr.rotation.x = -Math.PI / 2; scene.add(gr); const s = skyline(scene, { center: V(0, 0, 0), radius: [90, 620], count: small ? 34 : 60, baseY: 0, small, arc: [2.64, 7.9] }); city.update = s.update; });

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
// ---------- The guest on a video call (film_script_v5 §1): an identity-protected, backlit silhouette ----------
// No photo, no face: a drawn figure against his lamp-lit room, redrawn at 15 fps like a webcam, moving with his voice.
const TILE = [832, 468];
function drawRoom() {
  const [W, H] = TILE, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = seeded(41);
  const wall = g.createRadialGradient(150, 140, 20, 150, 140, 820); wall.addColorStop(0, '#e8b27a'); wall.addColorStop(0.38, '#9a7150'); wall.addColorStop(0.75, '#5a4232'); wall.addColorStop(1, '#2c2119');
  g.fillStyle = wall; g.fillRect(0, 0, W, H);
  g.filter = 'blur(3px)';
  // A dark window, blinds half down, the city out of focus behind it.
  g.fillStyle = '#10141c'; g.fillRect(548, 34, 196, 168);
  for (let i = 0; i < 12; i++) { const x = 560 + r() * 172, y = 120 + r() * 74, rr = 3 + r() * 6; const b = g.createRadialGradient(x, y, 0, x, y, rr * 2); b.addColorStop(0, r() < 0.6 ? 'rgba(255,214,150,.75)' : 'rgba(170,205,255,.7)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(x - rr * 2, y - rr * 2, rr * 4, rr * 4); }
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#3b3128' : '#4a3d31'; g.fillRect(548, 34 + i * 9, 196, 8); }
  g.strokeStyle = '#2a2119'; g.lineWidth = 8; g.strokeRect(548, 34, 196, 168);
  // A bookshelf edge in shade at right.
  g.fillStyle = '#231a14'; g.fillRect(712, 196, 130, 290);
  for (let sh = 0; sh < 3; sh++) { g.fillStyle = '#1a130e'; g.fillRect(712, 210 + sh * 92, 130, 8); for (let k = 0; k < 9; k++) { g.fillStyle = `hsl(${15 + r() * 35},${18 + r() * 20}%,${12 + r() * 12}%)`; g.fillRect(722 + k * 13, 218 + sh * 92, 11, 64 + r() * 14); } }
  g.filter = 'none';
  return c;
}
function drawChart(g, x, y, w, h, p) {
  g.fillStyle = 'rgba(8,14,28,.86)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(120,170,255,.28)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  const k = w / 320, f = (n) => `${Math.round(n * k)}px ${SANS}`;
  g.fillStyle = '#8fb0d8'; g.font = `700 ${f(15)}`; g.fillText('THE PATCH WINDOW', x + 20 * k, y + 34 * k);
  const rows = [[p ? 0.52 : 0.4, 0.86, 'BEFORE', 'weeks', false], [p ? 0.87 : 0.74, 0.42, 'NOW', 'can be hours', true]];
  for (const [fy, len, lab, when, hot] of rows) {
    const yy = y + h * fy, x0 = x + 24 * k, x1 = x0 + (w - 48 * k) * len;
    g.fillStyle = 'rgba(200,215,235,.8)'; g.font = `600 ${f(13)}`; g.fillText(lab, x0, yy - 26 * k);
    g.fillStyle = hot ? '#ff7b7b' : '#e4e9f2'; g.font = `800 ${f(hot ? 17 : 22)}`; g.textAlign = 'right'; g.fillText(when, x + w - 20 * k, yy - 24 * k); g.textAlign = 'left';
    g.strokeStyle = hot ? 'rgba(255,90,90,.9)' : 'rgba(140,190,255,.75)'; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke();
    for (const [xx, c] of [[x0, '#8fd0ff'], [x1, hot ? '#ff5a5a' : '#8fd0ff']]) { g.fillStyle = c; g.beginPath(); g.arc(xx, yy, 6 * k, 0, 7); g.fill(); }
  }
}
// The feed's fixed parts (backdrop, tile frame, chart), drawn once per layout.
function drawGuestBase(p = false) {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 1280, 720); bg.addColorStop(0, '#0a1020'); bg.addColorStop(1, '#141b2e'); g.fillStyle = bg; g.fillRect(0, 0, 1280, 720);
  if (p) drawChart(g, 478, 300, 324, 170, true); else drawChart(g, 912, 92, 320, 468, false);
  return c;
}
const GUEST_TILE = (p) => (p ? [478, 104, 324, 182] : [64, 92, 832, 468]);
// Value noise for idle motion.
const vn = (t, s) => { const i = Math.floor(t), f = t - i, h = (n) => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }, u = f * f * (3 - 2 * f); return (h(i) * (1 - u) + h(i + 1) * u) * 2 - 1; };
function figurePath(g, P) {
  // Torso, neck and collar as one contour; head, hair and ears as ellipses. All in tile pixels.
  const { hx, hy, sy, yaw, hand } = P;
  g.beginPath();
  g.moveTo(96, 470); g.bezierCurveTo(104, 400, 128, 360, 208, 344 + sy); g.bezierCurveTo(268, 330 + sy, 318, 326 + sy, 344, 318 + sy);
  g.lineTo(334, 344 + sy); g.lineTo(368, 330 + sy); g.lineTo(402, 330 + sy); g.lineTo(436, 344 + sy); g.lineTo(426, 318 + sy);   // the open collar
  g.bezierCurveTo(452, 326 + sy, 502, 330 + sy, 562, 344 + sy); g.bezierCurveTo(642, 360, 664, 400, 672, 470); g.closePath();
  g.moveTo(348, 332 + sy); g.quadraticCurveTo(356, 300, hx - 30, 250 + hy * 0.6); g.lineTo(hx + 30, 250 + hy * 0.6); g.quadraticCurveTo(414, 300, 424, 332 + sy); g.closePath();   // neck, tapering
  // Head: one egg-shaped contour, the jaw narrowing to the chin, short hair breaking the line at the crown.
  const cy = hy + 186, A = 70 * yaw, Bh = 96;
  for (let k = 0; k <= 72; k++) {
    const th = (k / 72) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
    let x = A * sn * (1 - 0.34 * Math.pow(Math.max(0, -c), 1.6)), y = -Bh * c * (c < 0 ? 0.98 : 1);
    if (c > 0.25) { const tuft = (Math.sin(k * 7.3) * 0.5 + Math.sin(k * 3.1 + 1) * 0.5) * 2.2 + 2.5; x += sn * tuft; y -= c * tuft; }
    if (k === 0) g.moveTo(hx + x, cy + y); else g.lineTo(hx + x, cy + y);
  }
  g.closePath();
  for (const sgn of [-1, 1]) { const ex = hx + sgn * 68 * yaw; g.moveTo(ex + 10, cy + 12); g.ellipse(ex, cy + 12, 10, 21, sgn * 0.12, 0, Math.PI * 2); }
  if (hand > 0) {   // his right hand, rising into the lower right of the tile
    const by = 468 - 150 * hand + P.chop, bx = 730;   // clear of the torso, so the rim light finds it
    // Forearm and open hand as one contour (no overlapping sub-paths, so no winding holes).
    g.moveTo(bx + 34, 480); g.lineTo(bx + 16, by + 40);
    g.bezierCurveTo(bx + 26, by + 10, bx + 18, by - 34, bx - 6, by - 40);   // thumb side up to the fingertips
    g.bezierCurveTo(bx - 30, by - 44, bx - 44, by - 20, bx - 40, by + 6);  // fingertips over to the little finger
    g.bezierCurveTo(bx - 38, by + 22, bx - 30, by + 34, bx - 24, by + 44); // heel of the hand to the wrist
    g.lineTo(bx - 20, 480); g.closePath();
  }
}
let noiseC = null;
function drawGuestTile(cam, room, t, tg, env) {
  const [W, H] = TILE, g = cam.getContext('2d');
  g.drawImage(room, 0, 0);
  // Breathing, idle head motion, the voice's envelope, nods on "agents", "weeks", "hours", the hand on the last line.
  const breath = Math.sin(t * Math.PI * 2 * 0.23), e = env ? (env.env[Math.floor(tg * 30)] || 0) : 0;
  let nod = 0; for (const s of env ? [env.segs[0]?.[1], env.segs[2]?.[1], env.segs[3]?.[1]] : []) { const u = (tg - (s - 0.22)) / 0.35; if (u > 0 && u < 1) nod += Math.sin(Math.PI * u) * 4; }
  const lean = smooth((t - GUEST_CUT) / 0.4) * 3 - smooth((tg - 8.1) / 0.35) * 2;
  const roll = (vn(t * 0.4, 2) * 1.5 + 0.6 * e) * Math.PI / 180;
  const hx = 383 + vn(t * 0.15, 1) * 5, hy = -2 * breath * 0.4 - lean - 4.5 * e + nod + e * 1;   // r(head, voice) = 0.69 offline
  const yaw = 1 + vn(t * 0.3, 3) * 0.04;
  const s4 = env?.segs[3] || [6.47, 7.97], hand = smooth((tg - (s4[0] - 0.2)) / 0.4) * (1 - smooth((tg - s4[1] - 0.5) / 0.4));
  const chop = hand > 0.9 && tg < s4[1] ? Math.max(0, Math.sin((tg - s4[0]) * Math.PI * 4)) * 12 : 0;
  const P = { hx, hy, sy: -2 * breath, yaw, hand, chop };
  g.save(); g.translate(383, 470); g.rotate(roll); g.translate(-383, -470);
  // Rim light from the lamp behind-left: the figure in warm light, offset, under the dark figure.
  g.save(); g.translate(-3.5, -2.5); g.filter = 'blur(2px)'; figurePath(g, P); g.fillStyle = 'rgba(255,205,145,.75)'; g.fill(); g.restore();
  figurePath(g, P); const sh = g.createLinearGradient(160, 330, 640, 470); sh.addColorStop(0, '#0d0e11'); sh.addColorStop(0.55, '#0b0c0f'); sh.addColorStop(1, '#101115'); g.fillStyle = sh; g.fill();
  // Lamp spill wraps the left edge a little: volume, but no features.
  g.save(); figurePath(g, P); g.clip(); const sp = g.createRadialGradient(hx - 150, hy + 120, 10, hx - 150, hy + 120, 230); sp.addColorStop(0, 'rgba(255,190,130,.13)'); sp.addColorStop(1, 'rgba(255,190,130,0)'); g.fillStyle = sp; g.fillRect(0, 0, W, H);
  const fold = g.createLinearGradient(300, 360, 360, 470); fold.addColorStop(0, 'rgba(255,255,255,0)'); fold.addColorStop(0.5, 'rgba(255,255,255,.035)'); fold.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = fold; g.fillRect(250, 340, 160, 130); g.restore();
  g.restore();
  // Webcam: grain, vignette, a slow auto-exposure drift.
  if (!noiseC) { noiseC = document.createElement('canvas'); noiseC.width = 208; noiseC.height = 117; const n = noiseC.getContext('2d'), d = n.createImageData(208, 117); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } n.putImageData(d, 0, 0); }
  g.globalAlpha = 0.05; g.globalCompositeOperation = 'overlay'; const ox = (Math.floor(t * 15) * 37) % 60, oy = (Math.floor(t * 15) * 23) % 40; g.drawImage(noiseC, -ox, -oy, W + 60, H + 40);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  const ex = Math.sin(t * Math.PI / 2) * 0.02; g.fillStyle = ex > 0 ? `rgba(255,230,200,${ex})` : `rgba(0,0,0,${-ex})`; g.fillRect(0, 0, W, H);
  // Call UI.
  g.font = `600 14px ${SANS}`; const cw = g.measureText('VIDEO CALL').width + 40;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.roundRect(16, 16, cw, 28, 14); g.fill(); g.fillStyle = '#30d158'; g.beginPath(); g.arc(32, 30, 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText('VIDEO CALL', 44, 35);
  const secs = 37 + Math.floor(Math.max(0, t - GUEST_CUT)), tm = `00:${String(secs).padStart(2, '0')}`;
  g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.roundRect(W - 128, 16, 112, 28, 14); g.fill();
  for (let i = 0; i < 4; i++) { g.fillStyle = i < 3 ? '#fff' : 'rgba(255,255,255,.3)'; g.fillRect(W - 116 + i * 7, 38 - (i + 1) * 4, 4, (i + 1) * 4); }
  g.fillStyle = '#fff'; g.font = `500 14px ${SANS}`; g.fillText(tm, W - 72, 35);
  g.font = `500 13px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('Identity protected', 18, H - 18);
}
function drawGuest(feed, base, cam, room, t, env, p) {
  const g = feed.getContext('2d'); g.drawImage(base, 0, 0);
  drawGuestTile(cam, room, t, t - GN_AT, env);
  const [x, y, w, h] = GUEST_TILE(p);
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, p ? 5 : 8); g.clip(); g.drawImage(cam, x, y, w, h); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, h, p ? 5 : 8); g.stroke();
}
// The package: bug, two-tier strap, name super, location tag, quantum strap. Drawn on its own layer.
// Phones see only the centre of the picture once the camera closes in, so there it sits inside the centre column.
function drawPackage(g, t, aspect) {
  const W = 1280, portrait = aspect < 1, cw = portrait ? Math.max(300, W * aspect / (16 / 9)) - 24 : 1024, x0 = (W - cw) / 2;   // 10% title-safe
  g.clearRect(0, 0, W, 720);
  const io = (a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
  // Bug: 0.3 in, out 24.4-24.7.
  const bug = io(0.3, 0.6, 24.4, 24.7);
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
  // Tier 1/2: 1.2 / 1.32 in, out 7.9-8.2.
  { const o = 1 - smooth((t - 7.9) / 0.3); if (t > 1.2 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y, 0, smooth((t - 1.2) / 0.35), smooth((t - 1.32) / 0.35), 'BREAKING', '#d7263d', 'AI-DRIVEN ATTACKS', 'Warnings of faster, automated intrusions'); g.restore(); } }
  // Name super: 8.7 in, out 16.4-16.8.
  { const o = 1 - smooth((t - 16.4) / 0.4); if (t > 8.7 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y, 0, smooth((t - 8.7) / 0.35), smooth((t - 8.82) / 0.35), 'VIA VIDEO CALL', '#2a3550', 'R. Halden', 'Former incident responder'); g.restore(); } }
  // Location tag 17.3 and quantum strap 17.8, both out 24.0-24.4.
  const loc = io(17.3, 17.6, 24.0, 24.4);
  if (loc > 0) { g.globalAlpha = loc; g.font = `500 ${portrait ? 15 : 19}px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('Live  ·  Financial District  ·  21:47', x0 + 4, portrait ? 96 : 80); g.globalAlpha = 1; }
  { const o = 1 - smooth((t - 24.0) / 0.4); if (t > 17.8 && o > 0) { g.save(); g.translate(0, (1 - o) * 120); strap(Y + (portrait ? 0 : 20), 0, smooth((t - 17.8) / 0.35), 0, null, null, 'QUANTUM DEADLINE: 2035', ''); g.restore(); } }
  g.globalAlpha = 1;
}
const PKG_WINDOWS = [[0.3, 0.6], [1.2, 1.7], [7.9, 8.2], [8.7, 9.2], [16.4, 16.8], [17.3, 17.6], [17.8, 18.2], [24.0, 24.7]];

export function createOpening({ env, small, renderer }) {
  const tower = buildTower(small);
  tower.scene.environment = env; tower.scene.environmentIntensity = 0.3;
  const tv = buildTv(small, env);
  const bufH = () => Math.min(1440, Math.round(renderer.getDrawingBufferSize(new THREE.Vector2()).y));
  const rt = new THREE.WebGLRenderTarget(Math.round(bufH() * 16 / 9), bufH(), { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  const mk = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  // The guest's feed is a live canvas: base (backdrop, chart) once per layout, the webcam tile redrawn at 15 fps.
  const room = drawRoom(), cam = document.createElement('canvas'); cam.width = TILE[0]; cam.height = TILE[1];
  const gBase = { L: drawGuestBase(false), P: drawGuestBase(true) }, gFeed = { L: document.createElement('canvas'), P: document.createElement('canvas') };
  for (const k of ['L', 'P']) { gFeed[k].width = 1280; gFeed[k].height = 720; }
  let gEnv = null; fetch('data/gn_env.json').then((r) => r.json()).then((j) => { gEnv = j; }).catch(() => {});
  drawGuest(gFeed.L, gBase.L, cam, room, GUEST_CUT, null, false); drawGuest(gFeed.P, gBase.P, cam, room, GUEST_CUT, null, true);
  const feeds = { studio: mk(drawStudio()), remote: mk(gFeed.L), studioP: mk(drawStudio(true)), remoteP: mk(gFeed.P), live: rt.texture };
  let gFrame = -1;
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
  // v5 §2.4: pitch locked on floor 22 (no tilt to the lobby), so the ground only shows far off, between buildings.
  const PY = Y22 + 1.6;
  const LK = [[LIVE_CUT, V(0, PY + 46, 0).addScaledVector(LEFT, 62)], [TV_END, V(0, PY + 22, 0).addScaledVector(LEFT, 46)],   // open on the crowns and setbacks, settle level by 28.6 [28.6, V(0, PY, 0).addScaledVector(LEFT, 8)],
    [ALARM, T1.clone()], [32.8, T1.clone().lerp(T2, 0.35)], [EXT_END, T2.clone()]];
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
    tower.city.update(t, tower.cam);
  }
  // TV room camera (50 mm): 3.40 -> 2.10 m over 0-3 s (ease-out), then 2.10 -> 1.67 m to 25.2 s (ease-in-out), scaled so
  // the last frame is the picture covering the frame exactly.
  function aimTv(t, aspect) {
    const fov = fovFor(50, aspect), v = (fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * aspect);
    const dEnd = Math.min(0.40 / Math.tan(v), 0.715 / Math.tan(h)) * 0.995, dMid = dEnd * 2.10 / 1.67, dStart = dEnd * 3.40 / 1.67;
    let d;
    if (t < 3) { const u = clamp01(t / 3); d = dStart + (dMid - dStart) * (1 - Math.pow(1 - u, 3)); }
    else { const u = clamp01((t - 3) / (TV_END - 3)), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; d = dMid + (dEnd - dMid) * e; }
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
        if (t < GUEST_CUT) setFeed('studio', t, 0, GUEST_CUT); else if (t < LIVE_CUT) setFeed('remote', t, GUEST_CUT, LIVE_CUT); else setFeed('live', t);
        if (t >= GUEST_CUT && t < LIVE_CUT) { const f = Math.floor(t * 15), k = portraitNow ? 'P' : 'L'; if (f !== gFrame) { gFrame = f; drawGuest(gFeed[k], gBase[k], cam, room, t, gEnv, k === 'P'); feeds[k === 'P' ? 'remoteP' : 'remote'].needsUpdate = true; } }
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
