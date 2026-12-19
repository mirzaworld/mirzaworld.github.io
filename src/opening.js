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

const FLOOR = 4, LEVEL = 22, HALF = 18, BAYS = 24, BAY = 1.5, PANE_H = 3.0;
const Y22 = (LEVEL - 1) * FLOOR;
const CAM = V(-390, Y22 + 2, 580);                      // rooftop across the river, level with floor 22
const T0 = V(0, 82, 0), T1 = V(-6, Y22 + 1.6, HALF), T2 = V(-13.0, Y22 + 1.55, HALF);
const L0 = Math.log(15), L1 = Math.log(3.2), L2 = Math.log(0.5);
const SANS = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif', MONO = '"IBM Plex Mono", "SF Mono", Menlo, monospace';
export const TV_END = 6.0, EXT_END = 9.2;

// Picture vfov of the broadcast camera, in log space: Hermite segments with a continuous zoom speed at 6.0 s.
function herm(p0, p1, m0, m1, dt, u) {
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * dt * m1;
}
export function pictureFov(t) {
  const v = -0.5;
  let L;
  if (t <= 1) L = L0;
  else if (t <= 6) L = herm(L0, L1, 0, v, 5, (t - 1) / 5);
  else if (t <= 8.6) L = herm(L1, L2, v, 0, 2.6, (t - 6) / 2.6);
  else L = L2;
  return Math.exp(L);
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
      c = K * (0.06 + tr * 2.6) * lit;
    } else {           // carpet, brighter under the lights
      c = K * (0.05 + 0.05 * hash2(floor(h.xz * 2.0))) * lit;
    }
  } else {
    c = K * (0.12 + 0.05 * smoothstep(0.0, 3.0, h.y)) * lit;   // back wall
    if (kind > 2.5) c += RED * 0.3 * red * step(1.1, h.y) * step(h.y, 2.2) * step(0.3, fract(h.x / 4.0 + seed)) * step(fract(h.x / 4.0 + seed), 0.62);   // wall screens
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
    if (desk + panel + legs > 0.0) c = K * 0.035 * lit;
    if (mon > 0.0) c = (kind > 2.5 ? mix(vec3(0.55, 0.72, 1.0) * 0.9, RED * 1.5, red) : kind > 1.5 ? K30 * 0.6 : vec3(0.55, 0.72, 1.0) * 0.9) * max(lit, 0.25);
  }
  if (kind > 0.5 && kind < 1.5) {          // dark floor: an exit sign, a stand-by monitor
    c = vec3(0.004, 0.005, 0.007);
    if (ty >= tz && h.y > 2.35 && h.y < 2.55 && abs(fract(h.x / 9.0) - 0.5) < 0.02) c = vec3(0.004, 0.05, 0.016);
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
    col = room(p, d, 3.0, 1.0, seed, red);
    for (int i = 0; i < 3; i++) {
      float w = uWalk[i];
      float g = exp(-(pow(vS - w, 2.0) / (2.0 * 0.05)) - pow(p.y - 1.0, 2.0) / (2.0 * 0.22));
      col *= 1.0 - 0.6 * g;
    }
  } else if (kind > 3.5) {
    // His corner office: venetian blinds half open over a warm room with a desk lamp.
    vec3 r = room(p, d, 2.0, 0.85, seed, 0.0);
    float slat = step(0.5, fract(p.y / 0.065));
    col = mix(r, K30 * 0.55, slat * 0.65);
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
  const fogCol = new THREE.Color(0x141922);
  scene.fog = new THREE.FogExp2(0x141922, 0.0011);
  // Sky: moonless, lit from below by the city (skyglow #B8B4C8, very dim).
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vD; void main(){ float h = clamp(vD.y, -0.2, 1.0); vec3 glow = vec3(0.026,0.021,0.022); vec3 top = vec3(0.0025,0.003,0.005); gl_FragColor = vec4(mix(glow, top, smoothstep(-0.03, 0.22, h)), 1.0); }',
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
          kind = q < 0.42 ? 0 : q < 0.5 ? 2 : 1;
          lit = kind === 1 ? 0 : 0.6 + r() * 0.4;
        }
        run--;
        let kk = kind, ll = lit;
        if (f === LEVEL) { kk = k === 0 ? 4 : 3; ll = 1; }
        if (f === 40) { kk = 2; ll = 0.9; }
        const s = face === 'front' ? -HALF + BAY * (k + 0.5) : HALF - BAY * (k + 0.5);
        const pos = face === 'front' ? V(s, y0, HALF + 0.02) : V(-HALF - 0.02, y0, s);
        panes.push({ face, f, k, kind: kk, lit: ll, seed: r(), s: face === 'front' ? s : -s - 40, pos });
      }
    }
  }
  const n = panes.length;
  const g = new THREE.PlaneGeometry(1.44, PANE_H); g.translate(0, PANE_H / 2, 0);
  const state = new Float32Array(n * 4), sArr = new Float32Array(n);
  const uniforms = { uWalk: { value: new THREE.Vector4(-999, -999, -999, -999) }, uFog: { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) }, uFogD: { value: 0.0011 }, uTime: { value: 0 } };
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
  const red22 = panes.map((p, i) => (p.f === LEVEL && p.kind === 3 ? { i, at: 2.4 + (p.face === 'front' ? (BAYS - 1 - p.k) : BAYS - 1 + p.k) * 0.06 } : null)).filter(Boolean);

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

  // The city: neighbours everywhere except between the lens and the tower; the river and road lights below.
  const city = skyline(scene, { center: V(0, 0, 0), radius: [90, 620], count: small ? 34 : 60, baseY: 0, small, arc: [2.64, 7.9] });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(3000, 220), new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.15, metalness: 0.6, envMapIntensity: 0.3 }));
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.05, 260); scene.add(river);
  const lampsTex = canvasTex(1024, 8, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let x = 4; x < w; x += 16) { c.fillStyle = '#ffb46b'; c.fillRect(x, 2, 3, 4); } }, { repeat: [12, 1] });
  const roads = new THREE.Mesh(mergeGeometries([0, 1].map((i) => { const b = new THREE.PlaneGeometry(3000, 1.2); b.rotateX(-Math.PI / 2); b.translate(0, 0.3, 40 + i * 104); return b; })), new THREE.MeshBasicMaterial({ map: lampsTex, color: new THREE.Color(2, 2, 2), fog: true }));
  scene.add(roads);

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
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.43, 0.80), new THREE.MeshBasicMaterial({ color: 0xffffff }));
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

// The ARLOW 24 package (fictional channel): bug, location tag, two-tier strap, roll-up captions.
// Portrait screens see only the middle of the 16:9 picture once the camera closes in, so on a phone the same
// package is laid out the way broadcasters build a vertical-safe version: everything inside the centre column.
function wrap(g, text, max) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const tryL = line ? line + ' ' + w : w; if (g.measureText(tryL).width > max && line) { out.push(line); line = w; } else line = tryL; }
  if (line) out.push(line); return out;
}
function drawPackagePortrait(g, t, aspect) {
  const W = 1280, H = 720, cw = Math.max(260, W * aspect / (16 / 9)) - 24, x0 = (W - cw) / 2;
  g.clearRect(0, 0, W, H);
  const capOut = smooth((t - 4.8) / 0.2), strapOut = smooth((t - 5.0) / 0.3), bugOut = smooth((t - 5.1) / 0.3);
  g.globalAlpha = 1 - bugOut;
  g.fillStyle = '#ff4438'; g.fillRect(x0 + cw - 50, 40, 50, 24); g.fillStyle = '#fff'; g.font = `700 14px ${SANS}`; g.fillText('LIVE', x0 + cw - 41, 57);
  g.font = `600 18px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.9)'; const bw = g.measureText('ARLOW 24').width; g.fillText('ARLOW 24', x0 + cw - 58 - bw, 59);
  const lines = CAPS.filter(([at]) => t >= at).map(([, s]) => s).slice(-1);
  if (lines.length && capOut < 1) {
    g.globalAlpha = 1 - capOut; g.font = `500 17px ${MONO}`;
    const ls = wrap(g, lines[0], cw - 20);
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(x0, 82, cw, ls.length * 26 + 14);
    g.fillStyle = '#fff'; ls.forEach((s, i) => g.fillText(s, x0 + 10, 106 + i * 26));
  }
  g.globalAlpha = 1;
  const in1 = smooth((t - 0.8) / 0.35), in2 = smooth((t - 0.92) / 0.35), y0 = 500 + strapOut * 240;
  g.save(); g.beginPath(); g.rect(0, 0, W, 660); g.clip();
  if (in1 > 0) {
    g.font = `500 13px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.88)'; g.fillText('LIVE · FINANCIAL DISTRICT · 21:47', x0, y0 - 10);
    g.fillStyle = '#f4f4f2'; g.fillRect(x0, y0, cw * 0.62 * in1, 38);
    g.save(); g.beginPath(); g.rect(x0, y0, cw * 0.62 * in1, 38); g.clip(); g.fillStyle = '#111'; g.font = `700 22px ${SANS}`; g.fillText('ZERO-WEEK', x0 + 12, y0 + 27); g.restore();
  }
  if (in2 > 0) {
    g.font = `400 18px ${SANS}`; const ls = wrap(g, 'AI and quantum computing find flaws faster than fixes ship', cw - 24);
    g.fillStyle = 'rgba(12,13,16,.92)'; g.fillRect(x0, y0 + 38, cw * in2, ls.length * 26 + 14);
    g.save(); g.beginPath(); g.rect(x0, y0 + 38, cw * in2, ls.length * 26 + 14); g.clip(); g.fillStyle = '#fff'; ls.forEach((s, i) => g.fillText(s, x0 + 12, y0 + 63 + i * 26)); g.restore();
  }
  g.restore();
}
const CAPS = [[0.6, ">> THEY'RE CALLING IT A ZERO-WEEK."], [2.2, 'SEVEN DAYS OF UNPATCHED ATTACKS, NOT ONE.'], [3.6, '>> ONE TOWER DOWNTOWN IS ON RED ALERT.']];
function drawPackage(g, t) {
  const W = 1280, H = 720;
  g.clearRect(0, 0, W, H);
  const out = smooth((t - 4.8) / 0.6);
  const capOut = smooth((t - 4.8) / 0.2), strapOut = smooth((t - 5.0) / 0.3), bugOut = smooth((t - 5.1) / 0.3);
  void out;
  // Bug, top right.
  g.globalAlpha = 1 - bugOut;
  g.font = `600 26px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.9)';
  const bw = g.measureText('ARLOW 24').width;
  g.save(); g.translate(W - 64 - bw - 84, 54); g.fillText('ARLOW 24', 0, 26);
  g.fillStyle = '#ff4438'; g.fillRect(bw + 14, 2, 66, 30); g.fillStyle = '#fff'; g.font = `700 18px ${SANS}`; g.fillText('LIVE', bw + 25, 24); g.restore();
  // Strap, lower third: wipes in from the left at 0.8 s, slides down on the way out.
  const in1 = smooth((t - 0.8) / 0.35), in2 = smooth((t - 0.92) / 0.35);
  const y0 = 548 + strapOut * 200;
  g.globalAlpha = 1;
  g.save(); g.beginPath(); g.rect(0, 0, W, 640); g.clip();
  if (in1 > 0) {
    g.font = `500 17px ${SANS}`; g.fillStyle = 'rgba(255,255,255,.88)';
    g.fillText('LIVE  ·  FINANCIAL DISTRICT  ·  21:47', 72, y0 - 14);
    g.fillStyle = '#f4f4f2'; g.fillRect(64, y0, 300 * in1, 48);
    g.fillStyle = '#111'; g.font = `700 28px ${SANS}`; g.save(); g.beginPath(); g.rect(64, y0, 300 * in1, 48); g.clip(); g.fillText('ZERO-WEEK', 82, y0 + 34); g.restore();
  }
  if (in2 > 0) {
    g.fillStyle = 'rgba(12,13,16,.92)'; g.fillRect(64, y0 + 48, 1010 * in2, 46);
    g.save(); g.beginPath(); g.rect(64, y0 + 48, 1010 * in2, 46); g.clip();
    g.fillStyle = '#fff'; g.font = `400 25px ${SANS}`; g.fillText('AI and quantum computing find flaws faster than fixes ship', 82, y0 + 80); g.restore();
  }
  g.restore();
  // Closed captions: roll-up, two lines, top left.
  const lines = CAPS.filter(([at]) => t >= at).map(([, s]) => s).slice(-2);
  if (lines.length && capOut < 1) {
    g.globalAlpha = 1 - capOut;
    g.font = `500 22px ${MONO}`;
    const lw = Math.max(...lines.map((s) => g.measureText(s).width));
    g.fillStyle = 'rgba(0,0,0,.8)'; g.fillRect(64, 60, lw + 28, lines.length * 34 + 16);
    g.fillStyle = '#fff'; lines.forEach((s, i) => g.fillText(s, 78, 92 + i * 34));
  }
  g.globalAlpha = 1;
}

export function createOpening({ env, small, renderer }) {
  const tower = buildTower(small);
  tower.scene.environment = env; tower.scene.environmentIntensity = 0.3;
  const tv = buildTv(small, env);
  const bufH = () => Math.min(1440, Math.round(renderer.getDrawingBufferSize(new THREE.Vector2()).y));
  const rt = new THREE.WebGLRenderTarget(Math.round(bufH() * 16 / 9), bufH(), { type: THREE.HalfFloatType, samples: small ? 0 : 4 });
  tv.screen.material.map = rt.texture; tv.screen.material.needsUpdate = true;
  const g = tv.gfx.getContext('2d');
  const look = new THREE.Vector3(), tmp = new THREE.Vector3();

  // Broadcast camera at time t; picture vfov in degrees, with the operator's follow and wind on the head.
  function aimNews(t) {
    const fov = pictureFov(t);
    const z = (L0 - Math.log(fov)) / (L0 - L2), z1 = (L0 - L1) / (L0 - L2);
    if (z <= z1) look.lerpVectors(T0, T1, smooth(z / z1)); else look.lerpVectors(T1, T2, (z - z1) / (1 - z1));
    look.x -= 0.9 * smooth((t - 8.4) / 0.8);
    const j = Math.tan((0.0012 * Math.PI) / 180) * CAM.distanceTo(look);
    look.x += (Math.sin(t * 14.5) + Math.sin(t * 23.2)) * 0.5 * j; look.y += (Math.sin(t * 17.9) + Math.sin(t * 12.1)) * 0.5 * j;
    tower.cam.position.copy(CAM); tower.cam.lookAt(look);
    return fov;
  }
  // Floor 22 turns red bay by bay; one shadow walks along the blinds toward the corner.
  function animateTower(t) {
    for (const { i, at } of tower.red22) tower.stateAttr.array[i * 4 + 3] = smooth((t - at) / 0.3);
    tower.stateAttr.needsUpdate = true;
    const w = tower.uniforms.uWalk.value;
    const corner2 = -HALF + BAY * 2.5;
    w.x = t > 7.2 ? corner2 + 1.4 * (EXT_END - t) : -999;           // reaches the second bay at the cut
    w.y = -HALF + BAY * 14 + Math.sin(t * 0.6) * 2.5;                // someone pacing further along
    w.z = -HALF + BAY * 19.5 - Math.max(0, t - 5) * 0.4;
    tower.mastLight.visible = (t % 2) < 0.25;
    tower.city.update(t);
  }
  // TV room camera: a slider push from about half-width framing to the picture covering the frame.
  function aimTv(t, aspect) {
    const fov = fovFor(50, aspect), v = (fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * aspect);
    const dEnd = Math.min(0.40 / Math.tan(v), 0.715 / Math.tan(h)) * 0.995;
    const dStart = Math.min(4.2, 0.715 / ((aspect < 1 ? 0.85 : 0.55) * Math.tan(h)));
    const u = clamp01(t / TV_END), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    tv.cam.fov = fov; tv.cam.aspect = aspect; tv.cam.updateProjectionMatrix();
    tv.cam.position.set(0, 1.3, -0.024 + dStart + (dEnd - dStart) * e);
    tv.cam.lookAt(0, 1.3, -0.024);
    return tv.cam.position.z + 0.024;
  }
  return {
    tower, tv, rt, END: EXT_END,
    // Phase 'tv': render the live feed into RT_T, then draw the room. Phase 'ext': the tower direct.
    update(t, aspect) {
      animateTower(t);
      const fov = aimNews(t);
      if (t < TV_END) {
        tower.cam.fov = fov; tower.cam.aspect = 16 / 9; tower.cam.updateProjectionMatrix();
        renderer.setRenderTarget(rt); renderer.render(tower.scene, tower.cam); renderer.setRenderTarget(null);
        (aspect < 1 ? drawPackagePortrait : drawPackage)(g, t, aspect); tv.gtex.needsUpdate = true;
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
    still(aspect) { animateTower(4.5); const fov = aimNews(3.0); tower.cam.fov = fov; tower.cam.aspect = aspect; tower.cam.updateProjectionMatrix(); return { scene: tower.scene, cam: tower.cam }; },
    dispose() { rt.dispose(); },
  };
}
