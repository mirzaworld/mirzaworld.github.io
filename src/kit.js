// Shared set-building kit: seeded randomness, canvas textures, CC0 model loading, skyline, rain,
// screens with an honest SIMULATED / EVIDENCE bug, and real-lens camera rigs.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function seeded(s) { let x = s; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }

// Full-frame lens (24 mm gate) to vertical FOV in degrees; portrait screens widen to keep the subject.
export const lens = (mm) => (2 * Math.atan(12 / mm) * 180) / Math.PI;
export function fovFor(mm, aspect) {
  const v = lens(mm);
  if (aspect >= 1) return v;
  return Math.min(70, (2 * Math.atan(Math.tan((v * Math.PI) / 360) * 1.5 / aspect) * 180) / Math.PI);
}

export function canvasTex(w, h, paint, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
export function speckle(g, w, h, n, cols, size, rnd) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(rnd() * w, rnd() * h, size * rnd() + 0.5, size * rnd() + 0.5); } }

// Normal map from a greyscale height canvas (Sobel), so large surfaces catch light like real material.
export function normalFrom(src, strength = 2) {
  const w = src.width, h = src.height, sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const out = g.createImageData(w, h);
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function surface(w, h, paint, repeat, normalStrength = 2) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const normalMap = normalFrom(c, normalStrength);
  if (repeat) { map.repeat.set(...repeat); normalMap.repeat.set(...repeat); }
  return { map, normalMap };
}

// ---------- Models (CC0, Poly Haven) ----------
const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
const cache = {};
export function model(name) {
  cache[name] ||= new Promise((res) => gltf.load(`models/${name}.glb`, (g) => {
    g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    res(g.scene);
  }, undefined, () => res(null)));
  return cache[name].then((s) => (s ? s.clone(true) : new THREE.Group()));
}
export function place(parent, name, pos, ry = 0, sc = 1) {
  return model(name).then((o) => { o.position.set(...pos); o.rotation.y = ry; if (Array.isArray(sc)) o.scale.set(...sc); else o.scale.setScalar(sc); parent.add(o); return o; });
}

// ---------- One city, one seed: every window in every scene looks at the same skyline ----------
export function skyline(scene, { center = V(0, 0, 0), radius = [60, 220], count = 90, baseY = 0, small = false, fog = true, arc = null } = {}) {
  const r = seeded(2026);
  const n = small ? Math.round(count * 0.6) : count;
  const tex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#07090c'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 12) for (let x = 4; x < w; x += 10) {
      const k = r(); if (k < 0.42) continue;
      g.fillStyle = k < 0.8 ? `rgba(255,206,166,${0.35 + r() * 0.5})` : k < 0.93 ? `rgba(255,180,107,${0.4 + r() * 0.5})` : 'rgba(200,220,255,.6)';
      g.fillRect(x, y, 6, 7);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.6, metalness: 0.3, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, fog });
  const im = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const beacons = [];
  for (let i = 0; i < n; i++) {
    const a = arc ? arc[0] + r() * (arc[1] - arc[0]) : r() * Math.PI * 2, d = radius[0] + r() * (radius[1] - radius[0]);
    const hgt = 30 + Math.pow(r(), 1.6) * 170, wd = 18 + r() * 26;
    p.set(center.x + Math.cos(a) * d, baseY, center.z + Math.sin(a) * d); s.set(wd, hgt, wd * (0.7 + r() * 0.6)); q.setFromAxisAngle(V(0, 1, 0), r() * 0.4);
    m.compose(p, q, s); im.setMatrixAt(i, m);
    if (hgt > 140 && beacons.length < 8) beacons.push({ pos: V(p.x, baseY + hgt + 2, p.z), ph: r() * 2 });
  }
  im.frustumCulled = false; scene.add(im);
  const bGeo = new THREE.SphereGeometry(0.8, 8, 6), bMat = new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false, fog });
  const bIm = new THREE.InstancedMesh(bGeo, bMat, Math.max(1, beacons.length));
  beacons.forEach((b, i) => { m.makeTranslation(b.pos.x, b.pos.y, b.pos.z); bIm.setMatrixAt(i, m); });
  scene.add(bIm);
  return { update(t) { bIm.visible = Math.floor(t * 0.5) % 2 === 0; } };
}

// ---------- Rain: streaks that fall and respawn inside a box around a point ----------
export function rain(scene, { count = 1200, box = [20, 14, 20], center = V(0, 0, 0), speed = 9, color = 0xaab4c8, opacity = 0.35 } = {}) {
  const r = seeded(77), pos = new Float32Array(count * 6), vel = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = center.x + (r() - 0.5) * box[0], y = center.y + r() * box[1], z = center.z + (r() - 0.5) * box[2];
    pos.set([x, y, z, x + 0.02, y - 0.35, z], i * 6); vel[i] = speed * (0.8 + r() * 0.4);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  lines.frustumCulled = false; scene.add(lines);
  return {
    lines,
    update(dt) {
      for (let i = 0; i < count; i++) {
        const o = i * 6, d = vel[i] * dt; pos[o + 1] -= d; pos[o + 4] -= d;
        if (pos[o + 4] < center.y) { const y = center.y + box[1]; pos[o + 1] = y; pos[o + 4] = y - 0.35; }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// ---------- Screens: a canvas that redraws, with the documentary bug in the corner ----------
export function screen(w, h, draw, bug = 'SIMULATED') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  let last = -1, b = bug;
  return {
    mat, tex, canvas: c,
    setBug(x) { b = x; },
    update(t, every = 0.1) {
      if (t - last < every && last >= 0) return; last = t;
      draw(g, w, h, t);
      if (b) { const fs = Math.max(10, Math.round(h * 0.035)); g.font = `600 ${fs}px "IBM Plex Mono", Menlo, monospace`; g.fillStyle = 'rgba(255,255,255,.7)'; const tw = g.measureText(b).width; g.fillText(b, w - tw - fs, h - fs * 0.8); }
      tex.needsUpdate = true;
    },
  };
}

// ---------- Camera rigs: keyframed paths with rig-appropriate motion ----------
// keys: [{ t, pos:[x,y,z], look:[x,y,z], mm }]; rig: 'tripod' | 'dolly' | 'jib' | 'steadicam' | 'handheld'
export function rig(keys, kind = 'dolly') {
  const P = new THREE.Vector3(), L = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    end: keys[keys.length - 1].t,
    apply(camera, t, aspect) {
      let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++;
      const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
      const u = k1.t === k0.t ? 1 : smooth((t - k0.t) / (k1.t - k0.t));
      P.lerpVectors(a.set(...k0.pos), b.set(...k1.pos), u);
      L.lerpVectors(a.set(...k0.look), b.set(...k1.look), u);
      const mm = lerp(k0.mm, k1.mm, u);
      if (kind === 'steadicam') { P.x += Math.sin(t * 3.1) * 0.004; P.y += Math.sin(t * 2.3) * 0.004; }
      if (kind === 'handheld') { P.x += (Math.sin(t * 1.7) + Math.sin(t * 4.3) * 0.4) * 0.006; P.y += (Math.sin(t * 2.1) + Math.sin(t * 5.7) * 0.3) * 0.005; L.x += Math.sin(t * 1.3) * 0.004; }
      camera.position.copy(P); camera.lookAt(L);
      if (kind === 'handheld') camera.rotation.z += Math.sin(t * 0.9) * 0.005;
      const f = fovFor(mm, aspect); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
      return L;
    },
  };
}

// Simple value noise for documentary handheld in the office.
export function wobble(t, amp) { return (Math.sin(t * 1.13) * 0.6 + Math.sin(t * 2.71 + 1.3) * 0.3 + Math.sin(t * 0.37 + 2.1) * 0.1) * amp; }
