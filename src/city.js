// Lower Manhattan as it is built: every OpenStreetMap building part (ODbL) extruded from its min_height to its height,
// so the real setbacks, towers-on-podiums and roof shapes appear; the real streets with their markings, streetlights
// and traffic. Façades by material (film_script_v5 §2): glass curtain wall, pre-war masonry, post-war concrete, each
// with its own window and a room behind every lit one. The tower in the film is fictional and stands where real
// buildings have been cleared.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const VS = /* glsl */`
attribute vec4 aB;   // seed, wall top height, family (+0.5 copper roof), part base height
attribute vec3 aC;   // albedo (linear)
attribute vec2 aE;   // use (0 office, 1 residential, 2 hotel), crown
varying vec2 vW; varying vec4 vB; varying vec3 vC; varying vec2 vE; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vDist;
void main(){
  vW = uv; vB = aB; vC = aC; vE = aE; vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vV = wp.xyz - cameraPosition;
  vec4 mv = viewMatrix * wp; vDist = -mv.z; gl_Position = projectionMatrix * mv;
}`;

const COMMON = /* glsl */`
uniform vec3 uFog; uniform float uFogD; uniform float uTime; uniform float uPx;
float h1(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
const vec3 K40 = vec3(1.0, 0.80, 0.60), K35 = vec3(1.0, 0.72, 0.48), K27 = vec3(1.0, 0.58, 0.30), K30 = vec3(1.0, 0.64, 0.38);
vec3 fogged(vec3 col, float dist, float y){
  float f = 1.0 - exp(-uFogD * uFogD * dist * dist);
  vec3 haze = mix(uFog, vec3(0.085, 0.066, 0.055), exp(-max(y, 0.0) / 40.0) * 0.7);   // the canyons glow warm low down
  return mix(col, haze, f);
}`;

const FS = /* glsl */`
varying vec2 vW; varying vec4 vB; varying vec3 vC; varying vec2 vE; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vDist;
${COMMON}
// The city and the sky as the glass sees them: a dim sky over a band of other buildings' windows. It fades to its
// average as the pane shrinks on screen, so nothing crawls.
vec3 cityRefl(vec3 r, float seed, float lod){
  float el = r.y, az = atan(r.x, r.z);
  vec3 sky = mix(vec3(0.050, 0.044, 0.046), vec3(0.008, 0.009, 0.012), smoothstep(-0.02, 0.30, el));
  float B = az * 60.0 + seed * 37.0, b = floor(B);
  float hgt = 0.03 + 0.22 * h1(vec3(b, 1.0, seed)) * h1(vec3(b * 0.37, 2.0, 0.0));
  if (el > hgt) return sky;
  vec2 gp = vec2(B * 5.0, el * 180.0), gi = floor(gp), gf = fract(gp);
  float lit = step(0.82, h1(vec3(gi, b))) * step(0.2, gf.x) * step(gf.x, 0.8) * step(0.25, gf.y) * step(gf.y, 0.75);
  vec3 L = mix(K40, vec3(0.85, 0.92, 1.0), step(0.6, h1(vec3(gi.yx, b))));
  return vec3(0.010, 0.010, 0.012) + mix(lit, 0.18 * 0.36, lod) * L * 0.55;
}
// The room behind a lit window: ceiling (troffers in offices, a lamp's falloff at home), back wall, carpet, desks.
vec3 room(vec2 p, vec3 d, vec3 K, float H, float res, float seed){
  float D = 5.0 + 4.0 * seed;
  float tz = -D / min(d.z, -1e-3), ty = d.y > 0.0 ? (H - p.y) / d.y : -p.y / min(d.y, -1e-3), t = min(tz, ty);
  vec3 h = vec3(p.x + d.x * t, p.y + d.y * t, d.z * t);
  vec3 c;
  if (ty < tz) {
    if (d.y > 0.0) { vec2 g = vec2(fract(h.x / 1.2), fract(-h.z / 0.6));
      float tr = step(0.15, g.x) * step(g.x, 0.85) * step(0.2, g.y) * step(g.y, 0.8);
      c = res > 0.5 ? K * (0.10 + 0.35 * exp(-pow(h.z + D * 0.5, 2.0) / 6.0)) : K * (0.08 + tr * (1.4 + seed));
    } else c = K * (0.05 + 0.04 * h1(vec3(floor(h.xz * 2.0), seed)));
  } else c = K * (res > 0.5 ? 0.20 + 0.25 * exp(-pow(h.x - 1.5 - seed * 3.0, 2.0) / 3.0) : 0.16 + 0.06 * smoothstep(0.0, 3.0, h.y));
  float Dm = 2.0 + seed * 1.5, tm = -Dm / min(d.z, -1e-3);
  if (tm < t && res < 0.5) { vec2 m = vec2(p.x + d.x * tm, p.y + d.y * tm); float u = fract(m.x / 1.6);
    if ((m.y > 0.72 && m.y < 0.77 && u > 0.05 && u < 0.95) || (m.y > 0.77 && m.y < 1.2 && u > 0.1 && u < 0.9 && h1(vec3(floor(m.x / 1.6), seed, 3.0)) > 0.5)) c = K * 0.03; }
  return c;
}
void main(){
  float seed = vB.x, H = vB.y, fam = floor(vB.z), base = vB.w, res = vE.x, crown = vE.y;
  vec3 V = normalize(vV), N = normalize(vN);
  vec3 A = vC;
  vec3 col;
  float y = vW.y;
  // Light on the façades at night: the city's glow, the streetlights from below, the crown floods on the tallest.
  vec3 amb = vec3(0.020, 0.019, 0.022) + K30 * 0.42 * exp(-max(y, 0.0) / 16.0) + vec3(0.6, 0.55, 0.6) * 0.012 * (0.5 + 0.5 * N.x);
  vec3 flood = crown * smoothstep(H - 14.0, H - 1.0, y) * step(y, H + 0.1) * (fam < 1.5 ? vec3(0.75, 0.85, 1.0) : K27) * 0.55;
  if (N.y > 0.3) {                         // roofs: tar, copper, and a little floodlight on the crowned
    float cop = step(0.25, fract(vB.z));
    vec3 lt = vec3(0.020, 0.019, 0.022) + crown * K27 * 0.4;
    col = (cop > 0.5 ? vec3(0.10, 0.22, 0.17) * 1.6 : A * 0.5) * lt;
    col += K40 * 0.6 * step(0.9975, h1(vec3(floor(vW * 1.2), seed)));   // a service light on the plant
  } else {
    float fl = fam < 1.5 ? 4.0 : fam < 2.5 ? 3.4 : 3.7;              // storey height by family
    float md = fam < 1.5 ? 1.5 : fam < 2.5 ? 2.2 : 1.5;              // window module
    float fi = floor(y / fl), bi = floor(vW.x / md);
    vec2 q = vec2(fract(vW.x / md), fract(y / fl));
    float px = max(fwidth(vW.x), 1e-4), lod = smoothstep(0.12, 0.38, px);   // metres per pixel: 0 near, 1 when a module is ~4 px
    // Which rooms are lit at 21:47 on a Friday: offices in half-floor runs, homes window by window.
    float runLen = 6.0 + floor(h1(vec3(seed, 7.0, 1.0)) * 12.0), run = floor(bi / runLen);
    float rr = h1(vec3(seed, fi, run + 0.5)), rw = h1(vec3(seed, fi * 1.37, bi));
    float lit = 0.0; vec3 K = K40;
    if (res > 1.5) { lit = step(rw, 0.30) + 0.4 * step(0.30, rw) * step(rw, 0.38); K = rw < 0.15 ? K27 : K30;   // a hotel: 30% of rooms lit, 8% by a bedside lamp
    } else if (res > 0.5) { lit = step(rw, 0.38) + 0.35 * step(0.38, rw) * step(rw, 0.48); K = rw < 0.19 ? K27 : K30;
      if (rw < 0.057) K = mix(K, vec3(0.55, 0.7, 1.0), 0.6 + 0.4 * sin(uTime * (2.0 + rw * 90.0)));   // a television
    } else { lit = step(rr, 0.12) + 0.45 * step(0.12, rr) * step(rr, 0.18) * step(rw, 0.8); K = rr < 0.12 ? K40 : K35; }   // 12% full runs, ~5% half-lit runs
    float inBody = step(base + 0.2, y) * step(y, H - 1.2);
    float ground = step(y, 4.6) * step(base, 1.0);
    lit *= inBody * (1.0 - ground);
    // View into the window, in the wall's frame: x along the wall, y up, z out.
    vec3 T = vec3(N.z, 0.0, -N.x), d = vec3(dot(V, T), V.y, dot(V, N));
    vec3 R = reflect(V, N);
    float Fr = pow(1.0 - clamp(-dot(V, N), 0.0, 1.0), 5.0);
    // Shades and blinds: lit from inside when the room is lit, catching the city's glow when it is not.
    float bl = h1(vec3(seed, fi, bi * 3.1)), shade = bl < 0.45 ? 0.0 : bl < 0.70 ? 0.25 + (bl - 0.45) * 2.0 : bl < 0.85 ? 1.0 : 0.5;
    if (res > 0.5) shade = bl < 0.4 ? 0.0 : bl < 0.85 ? 0.55 + (bl - 0.4) * 0.9 : 1.0;
    if (res > 1.5) shade = bl < 0.3 ? 0.0 : 1.0;   // hotel sheers, drawn
    float winX0, winX1, winY0, winY1;
    if (fam < 1.5)      { winX0 = 0.0;  winX1 = 1.0;  winY0 = 0.0;  winY1 = 0.675; }   // vision glass 2.7 of 4.0 m
    else if (fam < 2.5) { winX0 = 0.23; winX1 = 0.77; winY0 = 0.22; winY1 = 0.75; }   // a punched sash, 1.2 x 1.8 m
    else                { winX0 = 0.0;  winX1 = 1.0;  winY0 = 0.18; winY1 = 0.61; }   // a ribbon window
    float inWin = step(winX0, q.x) * step(q.x, winX1) * step(winY0, q.y) * step(q.y, winY1);
    vec2 wp = vec2((q.x - winX0) * md, (q.y - winY0) * fl);
    float wh = (winY1 - winY0) * fl;
    float wv = (0.6 + 0.7 * h1(vec3(seed, fi, bi * 1.91))) * (0.78 + 0.44 * h1(vec3(seed + 3.0, fi, floor(vW.x / 0.75))));   // no two rooms alike, and two fixtures per module
    vec3 inside = K * (res > 0.5 ? 0.42 : 0.55) * wv * (0.7 + 0.75 * smoothstep(0.62, 0.8, q.y / max(winY1, 0.01)));   // the ceiling's light band at the head
    if (lod < 0.99) inside = mix(room(vec2(wp.x, wp.y + winY0 * fl), d, K * wv * 1.4, fl - 0.6, res, h1(vec3(seed, fi, bi))), inside, lod);
    float sh = step(1.0 - shade, 1.0 - wp.y / wh);   // a roller shade, down from the head
    if (res < 0.5 && bl > 0.85) sh = 0.5 + 0.5 * step(0.5, fract(wp.y / 0.08));   // venetian, tilted
    sh = mix(sh, shade * 0.8, lod);
    vec3 darkIn = vec3(0.0035, 0.0038, 0.0048) + K30 * 0.012 * step(h1(vec3(seed, fi, 9.0)), 0.3) * (1.0 - lod * 0.5);   // a lobby glow deep in the core
    vec3 roomC = mix(darkIn, inside, clamp(lit, 0.0, 1.0));
    vec3 shadeC = lit > 0.0 ? K * (res > 1.5 ? 0.4 : 0.22) * lit :   // sheers glow, blinds less
      vec3(0.014, 0.013, 0.014);
    roomC = mix(roomC, shadeC, sh);
    float F0 = fam < 1.5 ? 0.10 : 0.06;
    vec3 glassC = roomC * (1.0 - F0) + cityRefl(R, seed + fi * 0.013, lod) * (F0 + (1.0 - F0) * Fr) * 1.6;
    if (fam < 1.5) {
      // Curtain wall: anti-aliased mullion caps, back-painted spandrel glass at each slab.
      float mx = min(q.x, 1.0 - q.x) * md, mfw = fwidth(vW.x);
      float mull = 1.0 - smoothstep(0.0325 - mfw, 0.0325 + mfw, mx);
      float spd = step(winY1, q.y);
      vec3 spandrel = vec3(0.011, 0.012, 0.014) + A * amb * 0.6 + cityRefl(R, seed + 0.5, lod) * (0.06 + 0.94 * Fr) * 1.4;
      vec3 frameC = A * 0.08 + amb * 0.05;
      col = mix(glassC, spandrel, spd);
      col = mix(col, frameC, mull * (1.0 - lod * 0.6));
      col += flood * 0.35;
    } else {
      // Masonry and concrete: the wall itself, lit from the street; openings with a reveal on one jamb and the head.
      vec3 wall = A * amb + A * flood;
      float sill = step(winY0 - 0.035, q.y) * step(q.y, winY0) * step(winX0 - 0.03, q.x) * step(q.x, winX1 + 0.03);
      wall *= 1.0 + 0.25 * sill;
      if (fam < 2.5) {
        wall *= 1.0 + 0.35 * step(H - 1.4, y) * step(y, H - 0.5);                   // cornice
        wall *= 1.0 - 0.25 * step(y, base + 13.5) * step(0.9, fract(y / 1.1)) * step(base, 1.0);   // a rusticated base
        if (res > 0.5 && lit < 0.1 && h1(vec3(seed, fi, bi * 7.7)) < 0.18) glassC = mix(glassC, vec3(0.03, 0.031, 0.033) * amb * 8.0, step(wp.y, 0.45) * step(0.25, wp.x) * step(wp.x, 0.95));   // a window AC unit
      }
      float rev = inWin * (1.0 - step(winX0 + 0.05, q.x) * step(q.y, winY1 - 0.05)) * (1.0 - lod);
      col = mix(wall, glassC, inWin);
      col = mix(col, wall * 0.3, rev);
    }
    // Street level: lobbies (lit on most buildings) and storefronts, light only, no names.
    if (ground > 0.5) {
      float sg = h1(vec3(seed, floor(vW.x / 6.0), 11.0)), mfw2 = fwidth(vW.x);
      float lobby = step(sg, 0.8) * step(0.6, y) * step(y, 4.2);
      float mullG = 1.0 - smoothstep(0.03 - mfw2, 0.03 + mfw2, min(fract(vW.x / 2.4), 1.0 - fract(vW.x / 2.4)) * 2.4);
      vec3 store = (sg < 0.4 ? vec3(1.0, 0.86, 0.66) * 0.9 : K30 * 0.32) * (0.6 + 0.4 * h1(vec3(bi, seed, 2.0)));
      col = mix(col, store * (1.0 - mullG * 0.85), lobby);
    }
  }
  gl_FragColor = vec4(fogged(col, vDist, vP.y), 1.0);
}`;

// ---------- Streets ----------
const RVS = /* glsl */`
attribute vec4 aR;   // u along (m), v across (m), half width, length
attribute vec3 aF;   // class, oneway, sidewalk
varying vec4 vR; varying vec3 vF; varying vec3 vP; varying float vDist; varying vec3 vV;
void main(){ vR = aR; vF = aF; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vV = wp.xyz - cameraPosition; vec4 mv = viewMatrix * wp; vDist = -mv.z; gl_Position = projectionMatrix * mv; }`;
const RFS = /* glsl */`
varying vec4 vR; varying vec3 vF; varying vec3 vP; varying float vDist; varying vec3 vV;
${COMMON}
float line(float x, float c, float w){ float fw = fwidth(x); return 1.0 - smoothstep(w * 0.5 - fw, w * 0.5 + fw, abs(x - c)); }
void main(){
  float u = vR.x, v = vR.y, hw = vR.z, len = vR.w, cls = vF.x, ow = vF.y, side = vF.z;
  // Streetlight pools, a cobra-head every 30 m, staggered on two-way streets.
  float pa = (fract(u / 30.0) - 0.5) * 30.0, pb = (fract(u / 30.0 + 0.5) - 0.5) * 30.0;
  float pool = exp(-(pa * pa + pow(v - hw, 2.0)) / 70.0) + (ow > 0.5 ? 0.0 : exp(-(pb * pb + pow(v + hw, 2.0)) / 70.0));
  float sheen = 1.0 + 1.5 * pow(1.0 - abs(normalize(vV).y), 3.0);   // damp asphalt brightens toward grazing
  vec3 col;
  if (side > 0.5) {
    col = vec3(0.030, 0.029, 0.028) * (1.0 + 4.0 * pool);
    col += vec3(0.05) * line(abs(v), hw - 0.12, 0.15);                // the curb's lit edge
  } else {
    col = vec3(0.010, 0.010, 0.012) * (1.0 + 7.0 * pool * sheen);
    float fv = fwidth(v), fade = 1.0 - smoothstep(0.05, 0.25, fv);   // markings fade to nothing before they alias
    float m = 0.0; vec3 mc = vec3(0.0);
    if (ow < 0.5 && cls < 6.0) { float y2 = max(line(v, -0.15, 0.10), line(v, 0.15, 0.10)); mc += vec3(0.9, 0.62, 0.04) * y2; m = max(m, y2); }
    float lanes = max(1.0, floor((hw * 2.0) / 3.2 + 0.2));
    float dash = step(fract(u / 12.1), 0.25);
    for (int k = 1; k < 6; k++) { float fk = float(k); if (fk >= lanes) break;
      float c = ow > 0.5 ? -hw + fk * (2.0 * hw / lanes) : (fk < lanes * 0.5 ? -fk * 3.2 : 1e5); float c2 = ow > 0.5 ? 1e5 : fk * 3.2;
      float w = max(line(v, c, 0.10), line(v, c2, 0.10)) * dash; mc += vec3(0.8) * w; m = max(m, w); }
    float cw = (step(u, 4.0) + step(len - 4.0, u)) * step(cls, 4.5) * step(0.5, fract(v / 1.2)) * step(abs(v), hw - 0.3);   // ladder crosswalks
    mc += vec3(0.8) * cw; m = max(m, cw);
    col = mix(col, mc * (0.06 + 0.3 * pool) * sheen, clamp(m, 0.0, 1.0) * fade);
  }
  gl_FragColor = vec4(fogged(col, vDist, vP.y), 1.0);
}`;

// Points: streetlights, signals and cars, each a few pixels of light (they are 600 m or more away).
const PVS = /* glsl */`
uniform float uPx;
attribute vec3 color; attribute float size; varying vec3 vC; varying float vDist;
void main(){ vC = color; vec4 wp = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * wp; vDist = -mv.z; gl_Position = projectionMatrix * mv; gl_PointSize = size * uPx; }`;
const PFS = /* glsl */`
uniform float uFogD;
varying vec3 vC; varying float vDist;
void main(){ vec2 c = gl_PointCoord - 0.5; float r = dot(c, c) * 4.0; if (r > 1.0) discard; float a = exp(-r * 3.0);
  float f = 1.0 - exp(-uFogD * uFogD * vDist * vDist); gl_FragColor = vec4(vC * a * (1.0 - f), 1.0); }`;

const MAT_ALB = { 1: [0.10, 0.12, 0.14], 2: [0.36, 0.20, 0.14], 3: [0.55, 0.50, 0.42], 4: [0.42, 0.42, 0.40], 5: [0.30, 0.32, 0.34], 6: [0.30, 0.42, 0.36] };
const lin = (c) => Math.pow(c, 2.2);

function seg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return [Math.hypot(px - ax - t * dx, pz - az - t * dz), t];
}

/**
 * Build the district from data/fidi.json (OSM parts and streets, in survey metres x east, z south).
 * clear: radius (m) cleared around the fictional tower at the origin.
 * lens: {pos} - parts in the sightline that would hide the tower's upper floors are left out.
 */
export async function nycCity(scene, { url = 'data/fidi.json', fog, fogD, clear = 34, lens = null, small = false, origin = [0, 0], rot = 0 } = {}) {
  const res = await fetch(url); const data = await res.json();
  const co = Math.cos(rot), si = Math.sin(rot);
  const tf = (arr) => { for (let i = 0; i < arr.length; i += 2) { const x = arr[i] - origin[0], z = arr[i + 1] - origin[1]; arr[i] = x * co - z * si; arr[i + 1] = x * si + z * co; } };
  for (const b of data.b) tf(b[2]);
  for (const r of data.r) tf(r[4]);
  const uniforms = { uFog: { value: fog }, uFogD: { value: fogD }, uTime: { value: 0 }, uPx: { value: Math.min(2, devicePixelRatio || 1) } };

  // ---------- Buildings ----------
  const P = [], N = [], U = [], B = [], C = [], E = [], I = [];
  let vi = 0;
  const push = (x, y, z, nx, ny, nz, u, v, b, c, e) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, v); B.push(b[0], b[1], b[2], b[3]); C.push(c[0], c[1], c[2]); E.push(e[0], e[1]); return vi++; };
  const tops = [], tanks = [], boxes = [];
  const area = (r) => { let a = 0; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n; a += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } return Math.abs(a) / 2; };
  const crownSet = new Set(data.b.map((b, i) => [area(b[2]) > 300 ? b[1] : 0, i]).sort((a, b) => b[0] - a[0]).slice(0, 10).map((x) => x[1]));
  // Parts removed for the tower's plot or its sightline take everything standing on them, so nothing floats.
  const inPoly = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi) c = !c; } return c; };
  const cent = (r) => { let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1]; } return [x / (r.length / 2), z / (r.length / 2)]; };
  const culled = new Set();
  data.b.forEach(([, H, ring], n) => {
    const [cx, cz] = cent(ring);
    let out = Math.hypot(cx, cz) < clear;
    for (let i = 0; i < ring.length && !out; i += 2) if (Math.abs(ring[i]) < clear * 0.75 && Math.abs(ring[i + 1]) < clear * 0.75) out = true;
    if (!out && lens) for (let i = 0; i < ring.length && !out; i += 2) {
      const [d, t] = seg(ring[i], ring[i + 1], lens.pos.x, lens.pos.z, 0, 0);
      if (t > 0.02 && t < 0.99 && d < 6 + 44 * (1 - t) && H > 58 + (lens.pos.y - 58) * t - 4) out = true;
    }
    if (out) culled.add(n);
  });
  const cut = [...culled].map((n) => data.b[n]);
  data.b.forEach(([mn, , ring], n) => { if (culled.has(n) || mn < 3) return; const [cx, cz] = cent(ring); if (cut.some((c) => c[1] <= mn + 1.5 && inPoly(cx, cz, c[2]))) culled.add(n); });
  let slice = performance.now(), kept = 0;
  for (let n = 0; n < data.b.length; n++) {
    if (culled.has(n)) continue;
    if (performance.now() - slice > 10) { await new Promise((r) => setTimeout(r, 0)); slice = performance.now(); }
    const [mn, H, ring, mat, rgb, roof, , use = 0] = data.b[n];
    const h = H - mn; if (h < 2 || ring.length < 6) continue;
    if (small && H < 18) continue;
    const m = ring.length / 2; let cx = 0, cz = 0, area = 0;
    for (let i = 0; i < ring.length; i += 2) { cx += ring[i]; cz += ring[i + 1]; }
    cx /= m; cz /= m;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; area += ring[i * 2] * ring[j * 2 + 1] - ring[j * 2] * ring[i * 2 + 1]; }
    const pts = []; for (let i = 0; i < m; i++) pts.push([ring[i * 2], ring[i * 2 + 1]]);
    if (area < 0) pts.reverse();
    area = Math.abs(area) / 2;
    const seed = (n * 0.61803 + 0.137) % 1;
    // Façade family from the material tag; untagged: glass above 100 m, masonry below, a few post-war slabs between.
    const fam = mat === 1 || mat === 5 ? 1 : mat === 2 || mat === 3 || mat === 6 ? 2 : mat === 4 ? 3 : H > 100 ? 1 : H > 45 && seed > 0.7 ? 3 : 2;
    const alb = rgb >= 0 ? [((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255].map(lin) : MAT_ALB[mat] || (fam === 1 ? MAT_ALB[1] : fam === 3 ? MAT_ALB[4] : (seed > 0.5 ? MAT_ALB[2] : MAT_ALB[3]));
    const gch = (rgb >> 8) & 255, green = rgb >= 0 && gch > ((rgb >> 16) & 255) + 12 && gch > (rgb & 255);
    const copperRoof = mat === 6 || green;
    // Use from the OSM tags (office / residential / hotel); untagged parts fall back to a guess from the facade.
    const resid = use === 3 ? 2 : use === 2 ? 1 : use === 1 ? 0 : fam === 2 && H < 90 && seed < 0.55 ? 1 : 0;
    const crowned = crownSet.has(n) ? 1 : 0;
    // A pitched roof takes its height out of the walls: apex at the part's height.
    const pitched = roof >= 1 && roof <= 5 && area < 6000;
    const rh = pitched ? Math.min(0.32 * Math.sqrt(area), h * 0.6) : 0;
    const wTop = H - rh;
    const b = [seed, wTop, fam + (copperRoof ? 0.5 : 0), mn], c = alb, e = [resid, crowned];
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue;
      const nx = (bz - az) / len, nz = -(bx - ax) / len;
      const a = push(ax, mn, az, nx, 0, nz, u, mn, b, c, e), cc = push(bx, mn, bz, nx, 0, nz, u + len, mn, b, c, e);
      const d = push(bx, wTop, bz, nx, 0, nz, u + len, wTop, b, c, e), ee = push(ax, wTop, az, nx, 0, nz, u, wTop, b, c, e);
      I.push(a, d, cc, a, ee, d); u += len;
    }
    if (pitched) {
      // A pyramid to the apex (pyramidal, hipped, dome and gabled read alike at this distance).
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
        const e1 = new THREE.Vector3(bx - ax, 0, bz - az), e2 = new THREE.Vector3(cx - ax, rh, cz - az), nn = e1.clone().cross(e2).normalize(); if (nn.y < 0) nn.negate();
        const i0 = push(ax, wTop, az, nn.x, nn.y, nn.z, ax, az, b, c, e), i1 = push(bx, wTop, bz, nn.x, nn.y, nn.z, bx, bz, b, c, e), i2 = push(cx, H, cz, nn.x, nn.y, nn.z, cx, cz, b, c, e);
        I.push(i0, i2, i1, i0, i1, i2);
      }
    } else {
      const shape = pts.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(shape, []);
      const base0 = vi;
      for (const [x, z] of pts) push(x, H, z, 0, 1, 0, x, z, b, c, e);
      for (const [p, q, r] of tris) {
        const [px, pz] = pts[p], [qx, qz] = pts[q], [rx, rz] = pts[r];
        const up = (qz - pz) * (rx - px) - (qx - px) * (rz - pz);
        if (up > 0) I.push(base0 + p, base0 + q, base0 + r); else I.push(base0 + p, base0 + r, base0 + q);
      }
      // Rooftop plant on big flat roofs; water tanks on mid-height masonry.
      if (H > 40 && area > 500 && (seed * 3.7) % 1 < 0.7) boxes.push([cx, H, cz, Math.sqrt(area) * 0.32, 3 + seed * 5, seed]);
      if (fam === 2 && H > 20 && H < 120 && (seed * 7.31) % 1 < 0.3) tanks.push([cx, H, cz, seed]);
    }
    if (H > 150) tops.push(new THREE.Vector3(cx, H + 1.5, cz));
    kept++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4));
  geo.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3));
  geo.setAttribute('aE', new THREE.Float32BufferAttribute(E, 2));
  geo.setIndex(vi > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: FS }));
  mesh.frustumCulled = false; scene.add(mesh);

  // Rooftop plant: dark boxes, faintly lit from the street.
  if (boxes.length) {
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.9, emissive: 0x15161a, emissiveIntensity: 0.6 }), boxes.length);
    const TM = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Pp = new THREE.Vector3();
    boxes.forEach(([x, y, z, w, hh, sd], i) => { Q.setFromAxisAngle(Y, sd * 6.28); S.set(w, hh, w * (0.6 + sd * 0.5)); TM.compose(Pp.set(x, y, z), Q, S); bm.setMatrixAt(i, TM); });
    scene.add(bm);
  }
  if (tanks.length) {
    const tg = [new THREE.CylinderGeometry(3.0, 3.0, 4.5, 14).translate(0, 6.25, 0), new THREE.ConeGeometry(3.2, 1.6, 14).translate(0, 9.3, 0),
      ...[[2.0, 2.0], [-2.0, 2.0], [2.0, -2.0], [-2.0, -2.0]].map(([x, z]) => new THREE.BoxGeometry(0.25, 4.0, 0.25).translate(x, 2.0, z))];
    const tim = new THREE.InstancedMesh(mergeGeometries(tg), new THREE.MeshStandardMaterial({ color: 0x4e3d31, roughness: 0.9, emissive: 0x4e3d31, emissiveIntensity: 0.45, fog: true }), tanks.length);
    const TM = new THREE.Matrix4(); tanks.forEach(([x, y, z, sd], i) => { TM.makeRotationY(sd * 6.28).setPosition(x + (sd - 0.5) * 6, y, z + (sd * 3.7 % 1 - 0.5) * 6); tim.setMatrixAt(i, TM); });
    scene.add(tim);
  }
  const bIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1f).multiplyScalar(4), fog: true }), Math.max(1, tops.length));
  const M = new THREE.Matrix4(); tops.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); bIm.setMatrixAt(i, M); });
  bIm.count = tops.length; scene.add(bIm);

  // ---------- Streets: ribbons with markings, sidewalks, streetlights, signals, traffic ----------
  const WID = [7.0, 6.4, 6.4, 5.2, 4.8, 4.2, 2.6, 3.0];   // half widths by class (lanes x 3.2 m, plus parking)
  const RP = [], RA = [], RFl = [], RI = []; let ri = 0;
  const lights = [], ways = [];
  for (const [cls, lanes, ow, layer, line] of data.r) {
    const n = line.length / 2; if (n < 2) continue;
    const hw = lanes ? Math.max(2.6, lanes * 1.6 + (cls >= 3 && cls <= 5 ? 2.4 : 0)) : WID[cls];
    const y = layer > 0 ? layer * 7 : 0.06 + cls * 0.002;
    const pts = []; for (let i = 0; i < n; i++) pts.push([line[i * 2], line[i * 2 + 1]]);
    const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = cum[n - 1]; if (len < 3) continue;
    const ribbon = (half, yy, side) => {
      const b0 = ri;
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], dl = Math.hypot(dx, dz) || 1;
        const nx = -dz / dl, nz = dx / dl;
        for (const s of [-1, 1]) { RP.push(pts[i][0] + nx * half * s, yy, pts[i][1] + nz * half * s); RA.push(cum[i], half * s, half, len); RFl.push(cls, ow ? 1 : 0, side); ri++; }
      }
      for (let i = 0; i < n - 1; i++) { const k = b0 + i * 2; RI.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    };
    if (cls !== 7 && cls !== 0 && layer <= 0) ribbon(hw + 3.6, y - 0.03, 1);   // sidewalks first, under the roadway
    ribbon(hw, y, 0);
    ways.push({ pts, cum, len, cls, ow, hw, y });
    if (cls <= 6) for (let s = 15; s < len; s += 30) lights.push([s, ways.length - 1, (Math.round(s / 30) % 2 || ow) ? 1 : -1]);
  }
  const rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.Float32BufferAttribute(RP, 3));
  rgeo.setAttribute('aR', new THREE.Float32BufferAttribute(RA, 4));
  rgeo.setAttribute('aF', new THREE.Float32BufferAttribute(RFl, 3));
  rgeo.setIndex(ri > 65535 ? new THREE.Uint32BufferAttribute(RI, 1) : new THREE.Uint16BufferAttribute(RI, 1));
  const roads = new THREE.Mesh(rgeo, new THREE.ShaderMaterial({ uniforms, vertexShader: RVS, fragmentShader: RFS, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  roads.frustumCulled = false; roads.renderOrder = 1; scene.add(roads);

  const at = (w, s, off) => {   // a point on a way at distance s, offset to its right by off
    let i = 1; while (i < w.cum.length - 1 && w.cum[i] < s) i++;
    const a = w.pts[i - 1], b = w.pts[i], t = (s - w.cum[i - 1]) / Math.max(1e-3, w.cum[i] - w.cum[i - 1]);
    const dx = b[0] - a[0], dz = b[1] - a[1], dl = Math.hypot(dx, dz) || 1;
    return [a[0] + dx * t - (dz / dl) * off, a[1] + dz * t + (dx / dl) * off, dx / dl, dz / dl];
  };
  // Streetlights (9 m cobra-heads, 3000/4000 K) and signals at the ends of the main streets.
  const sl = [], slC = [], slS = [];
  for (const [s, wi, side] of lights) { const w = ways[wi]; const [x, z] = at(w, s, side * (w.hw + 1.2)); sl.push(x, w.y + 9, z); const warm = (s * 7.3) % 1 < 0.6; slC.push(...(warm ? [2.2, 1.45, 0.8] : [1.9, 1.8, 1.6])); slS.push(2.6); }
  const sig = [];
  ways.forEach((w, wi) => { if (w.cls >= 2 && w.cls <= 4) for (const s of [2, w.len - 2]) { const [x, z] = at(w, s, w.hw - 0.5); sl.push(x, w.y + 5, z); slC.push(0, 0, 0); slS.push(2.2); sig.push([sl.length / 3 - 1, wi, s]); } });
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.Float32BufferAttribute(sl, 3));
  const slCol = new THREE.Float32BufferAttribute(slC, 3); slCol.setUsage(THREE.DynamicDrawUsage);
  lgeo.setAttribute('color', slCol); lgeo.setAttribute('size', new THREE.Float32BufferAttribute(slS, 1));
  const pmat = new THREE.ShaderMaterial({ uniforms, vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const lpts = new THREE.Points(lgeo, pmat); lpts.frustumCulled = false; lpts.renderOrder = 2; scene.add(lpts);

  // Traffic, Friday night: right-hand traffic, one-ways in their tagged direction.
  const DENS = [30, 30, 45, 70, 90, 120, 400, 1e9], SPD = [15, 13, 11.2, 11.2, 11.2, 9, 6, 0];
  const cars = []; let cr = 7;
  const crand = () => ((cr = (cr * 16807) % 2147483647) / 2147483647);
  ways.forEach((w) => {
    if (w.cls > 6) return;
    const lanesEach = w.ow ? Math.max(1, Math.round((w.hw * 2) / 3.2) - (w.cls >= 3 ? 1 : 0)) : 1;
    const nPer = w.len / DENS[w.cls];
    for (const dir of w.ow ? [w.ow] : [1, -1]) for (let l = 0; l < lanesEach; l++) {
      for (let k = 0; k < nPer; k++) { if (cars.length >= (small ? 160 : 400)) return;
        cars.push({ w, dir, s: ((k + crand()) / Math.max(1, nPer)) * w.len, v: SPD[w.cls] * (0.85 + crand() * 0.3), off: w.ow ? -w.hw + 1.6 + l * 3.2 + (w.cls >= 3 ? 2.4 : 0) : 1.6 });
      }
    }
  });
  const cp = new Float32Array(Math.max(1, cars.length) * 3), cc = new Float32Array(Math.max(1, cars.length) * 3), cs = new Float32Array(Math.max(1, cars.length)).fill(2.4);
  const cgeo = new THREE.BufferGeometry();
  const cpA = new THREE.BufferAttribute(cp, 3), ccA = new THREE.BufferAttribute(cc, 3); cpA.setUsage(THREE.DynamicDrawUsage); ccA.setUsage(THREE.DynamicDrawUsage);
  cgeo.setAttribute('position', cpA); cgeo.setAttribute('color', ccA); cgeo.setAttribute('size', new THREE.BufferAttribute(cs, 1));
  const cpts = new THREE.Points(cgeo, pmat); cpts.frustumCulled = false; cpts.renderOrder = 3; scene.add(cpts);
  // Pavement for blocks with neither building nor street.
  const pave = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShaderMaterial({ uniforms,
    vertexShader: 'varying float vDist; varying vec3 vP; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vP = wp.xyz; vec4 mv = viewMatrix * wp; vDist = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying float vDist; varying vec3 vP; ${COMMON} void main(){ gl_FragColor = vec4(fogged(vec3(0.011, 0.011, 0.012), vDist, 0.0), 1.0); }` }));
  pave.rotation.x = -Math.PI / 2; scene.add(pave);

  let lastT = null;
  function update(t, cam) {
    uniforms.uTime.value = t;
    bIm.visible = Math.floor(t * 0.5 + 0.25) % 2 === 0;
    const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
    // Signals: a 90 s cycle, green-waved along each street at 11 m/s; exactly one aspect lit.
    for (const [pi, wi, s] of sig) { const ph = (((t + s / 11 + wi * 7.3) % 90) + 90) % 90 / 90; const g = ph < 0.45, a = ph >= 0.45 && ph < 0.483;
      slC[pi * 3] = g ? 0.25 : a ? 2.2 : 2.4; slC[pi * 3 + 1] = g ? 2.0 : a ? 1.1 : 0.15; slC[pi * 3 + 2] = g ? 1.3 : 0.02; }
    slCol.array.set(slC); slCol.needsUpdate = true;
    const cx = cam ? cam.position.x : 0, cz = cam ? cam.position.z : 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      c.s += c.v * dt * c.dir;
      if (c.s > c.w.len) c.s -= c.w.len; if (c.s < 0) c.s += c.w.len;
      const [x, z, dx, dz] = at(c.w, c.s, c.off * (c.w.ow ? 1 : c.dir));
      cp[i * 3] = x; cp[i * 3 + 1] = c.w.y + 0.8; cp[i * 3 + 2] = z;
      // Headlights toward the lens, tail lights away from it.
      if (((cx - x) * dx + (cz - z) * dz) * c.dir > 0) { cc[i * 3] = 2.6; cc[i * 3 + 1] = 2.5; cc[i * 3 + 2] = 2.3; } else { cc[i * 3] = 1.9; cc[i * 3 + 1] = 0.12; cc[i * 3 + 2] = 0.07; }
    }
    cpA.needsUpdate = true; ccA.needsUpdate = true;
  }
  return { mesh, uniforms, kept, roads, credit: data.src, update };
}
