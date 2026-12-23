// "Exhibit A": one continuous set, a lawyer's office at night, filmed in a single scroll-driven take.
// Desk under a lamp -> push into the laptop (the breach) -> up to the evidence board, where red string
// connects the law to the breach to each body of work -> pull back to the whole board -> back to the desk.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createWorlds, WORLD_ORDER } from './worlds.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fovFor, skyline, screen as kitScreen, wobble, canvasTex as kTex, rig } from './kit.js';
import { createPile } from './pile.js';
import { createOpening, CUES } from './opening.js';
import { createFax } from './fax.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => t * t * (3 - 2 * t);
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const TOP = 0.8;              // desk surface height (m)
const WALL = -1.85;           // back wall z
// The board (film_script_v4 §4): cork 2.40 x 1.20 m, bottom edge 0.95 m above the floor.
// Board-local coordinates: u right, v up, metres, origin at the cork's bottom-left.
const BOARD = { x: 0, y: 1.55, z: WALL + 0.03, w: 2.4, h: 1.2 };
const bz = BOARD.z + 0.035;   // front face of the cork
const BU = (u, v, z = 0) => V(u - BOARD.w / 2, 0.95 + v, bz + z);
const ROWS = [1.03, 0.81, 0.59, 0.37, 0.15];   // five rows at 0.22 m (film_script_v6_case05 §1)
const KEYS = ['risk', 'packets', 'signals', 'privilege', 'regulatory'];
// Exhibits (left) and findings (right): image aspect h/w is fixed so pins and strings are placed exactly.
const EXH = [
  { src: 'gitlab-defense-in-depth-topology', ar: 390 / 768, tag: 'topology' },
  { src: 'suricata-rules-loaded-log', ar: 566 / 768, tag: 'Suricata log' },
  { src: 'dsss-baseline-below-noise', ar: 356 / 691, tag: 'RF baseline' },
  { src: 'nmap-syn-scan', ar: 528 / 768, tag: 'nmap scan' },
  { sealed: true, w: 0.229, h: 0.162, tag: 'privileged · withheld' },   // privileged: a sealed C5 envelope, nothing loaded
];
const F_W = 0.297, F_H = 0.21, F_U = 2.08, EX_U = 0.78, REPORT = { u: 0.22, v: 0.905, w: 0.21, h: 0.297 };
const NODES = { equifax: BU(REPORT.u, REPORT.v) };
KEYS.forEach((k, i) => { NODES[k] = BU((EX_U + F_U) / 2, ROWS[i]); });
const SCENES = ['brief', 'brief2', 'hinge', 'hinge2', 'risk', 'packets', 'signals', 'privilege', 'regulatory', 'person', 'person2', 'final'];

// Board framing: place a board rectangle in the part of the frame the text panel leaves free.
// Desktop: the panel sits bottom-left, so a tall subject rides at 66% across. Phones: the upper half.
// Phones: the subject sits in the free band between the panels (from main.js), never smaller than a fifth of the frame.
// Phones: put a subject of width w (m) at 88% of the screen width, centred in the free band above the panel.
const phoneAt = (c, t, dir, w) => {
  const v = Math.tan((c.fov * Math.PI) / 360), pb = phoneBand(c), d = w / (0.88 * 2 * v * c.aspect);
  const look = t.clone(); look.y -= (0.5 - pb.c) * 2 * d * v;
  return [t.clone().addScaledVector(dir.clone().normalize(), d), look];
};
const phoneBand = (cam) => { const [b0, b1] = cam.band || [0.08, 0.5]; const hgt = Math.max(0.2, b1 - b0), c = Math.min(Math.max((b0 + b1) / 2, 0.06 + hgt / 2), 0.94 - hgt / 2); return { hgt, c }; };
function fitBoard(cam, cx, cy, w, h, fillH, clear = true) {
  const v = Math.tan((cam.fov * Math.PI) / 360), a = cam.aspect, desk = a >= 1, pb = desk ? null : phoneBand(cam);
  const uw = desk ? (clear ? 0.62 : 0.94) : 0.94, uh = desk ? fillH : Math.min(fillH, pb.hgt * 0.92);
  const d = Math.max(h / (uh * 2 * v), w / (uw * 2 * v * a));
  const H = 2 * d * v, W = H * a;
  const lx = desk && clear ? cx - 0.16 * W : cx;
  const ly = desk ? (clear ? cy : cy - 0.08 * H) : cy - (0.5 - pb.c) * H;
  return [V(lx, ly, bz + d), V(lx, ly, bz)];
}
const exRect = (i) => { const e = EXH[i]; if (e.sealed) return [EX_U - BOARD.w / 2, 0.95 + ROWS[i] + 0.017, 0.241, 0.212];   // envelope, clip and sticker
  const iw = Math.min(0.228, 0.15 / e.ar); return [EX_U - BOARD.w / 2, 0.95 + ROWS[i], iw + 0.012, iw * e.ar + 0.012]; };
const fRect = (i) => [F_U - BOARD.w / 2, 0.95 + ROWS[i], F_W, F_H];
const rowRect = (i) => [(EX_U - 0.13 + F_U + F_W / 2) / 2 - BOARD.w / 2, 0.95 + ROWS[i], F_U + F_W / 2 - EX_U + 0.13 + 0.04, 0.27];
const repRect = () => [REPORT.u - BOARD.w / 2, 0.95 + REPORT.v + 0.01, REPORT.w, REPORT.h + 0.02];
// The whole board fills the frame width. The camera stands high enough that the laptop and the desk monitor
// stay under the bottom of frame.
const WHOLE = (c) => {
  const v = Math.tan((c.fov * Math.PI) / 360);
  if (c.aspect >= 1) { const d = 2.47 / (0.94 * 2 * v * c.aspect); return [V(0, 1.74, bz + d), V(0, 1.70, bz)]; }
  const d = 2.0; return [V(0, 1.78, bz + d), V(0, 1.55 - (0.5 - phoneBand(c).c) * 2 * d * v, bz)];
};
const caseShot = (i) => ({
  a: (c) => fitBoard(c, ...exRect(i), 0.7),
  // Phones cannot hold the 1.6 m row in a portrait frame: their middle key follows the string into its finding sheet.
  m: (c) => (c.aspect >= 1 ? fitBoard(c, ...rowRect(i), 0.3, false) : fitBoard(c, F_U - F_W / 2 - 0.07 - BOARD.w / 2, 0.95 + ROWS[i] + 0.06, 0.36, 0.2, 0.5)),
  b: (c) => fitBoard(c, ...fRect(i), 0.85),
  str: i + 1, spot: KEYS[i], screen: 'case', board: true,
});

// The bookshelf key: square on to the labelled run, spines readable, the run on the right of frame.
const shelfAt = (back, lift) => (c) => {
  const I = shelfAt.info; if (!I || I.lx0 === undefined) return back ? [V(-1.7, 1.42, 0.35), V(-2.62, 1.0, -1.55)] : [V(-1.95, 1.25, -0.3), V(-2.66, 0.98, -1.55)];
  const v = Math.tan((c.fov * Math.PI) / 360), cx = (I.lx0 + I.lx1) / 2, cy = I.eyeY + 0.16;
  // Phones, close key: the five labelled spines fill 88% of the width, in the band above the panel.
  const d = c.aspect < 0.8 && back < 1.5 ? Math.max(0.5, (I.lx1 - I.lx0) / (0.88 * 2 * v * c.aspect)) : back, W = 2 * d * v * c.aspect;
  const lx = c.aspect >= 1 ? cx - 0.2 * W : cx, ly = c.aspect >= 1 ? cy : cy - (0.5 - phoneBand(c).c) * 2 * d * v;
  return [V(lx + 0.12, ly + lift, I.z + d), V(lx, ly, I.z)];
};
shelfAt.info = null;
// Shots: camera [pos, look] at the start (a), optional middle (m) and end (b) of each scroll section, or a
// function of the camera for board keys; strings shown up to span n; where the track spot points; the laptop.
const SHOTS = {
  brief:     { a: [V(2.3, 1.45, 2.9), V(0, 1.0, -0.4)], b: [V(1.25, 1.25, 1.9), V(0.05, 0.98, -0.2)], str: 0, spot: 'all', screen: 'idle' },
  brief2:    { a: [V(-0.9, 1.08, 0.75), V(-0.35, 0.86, 0.05)], b: [V(0.95, 1.06, 0.6), V(-0.12, 0.9, -0.2)], str: 0, spot: 'all', screen: 'idle' },
  hinge:     { a: (c) => fitBoard(c, ...repRect(), 0.5), b: (c) => fitBoard(c, ...repRect(), 0.8), str: 0, spot: 'equifax', screen: 'alert', board: true },
  hinge2:    { a: (c) => { const [p, l] = fitBoard(c, -0.75, 1.69, 0.8, 0.5, 0.6); return [p, l]; }, b: WHOLE, str: 0, spot: 'all', screen: 'alert', board: true },
  risk: caseShot(0), packets: caseShot(1), signals: caseShot(2), privilege: caseShot(3), regulatory: caseShot(4),
  person:    { a: WHOLE, b: [V(0, 1.6, 1.9), V(0, 1.42, WALL)], str: 5, spot: 'all', screen: 'case' },
  person2:   { a: shelfAt(1.9, 0.3), b: shelfAt(1.15, 0.12), str: 5, spot: 'all', screen: 'final' },
  // Final: the room, then the laptop's prompt with the fax beside it (at 0.8), then a short truck onto the fax: MEMORY RX.
  final:     { a: WHOLE, m: [V(1.05, 1.5, 2.0), V(0.7, 0.92, -0.3)], mIn: 0.6, mAt: 0.8, b: (c) => (c.aspect < 0.8 ? phoneAt(c, V(1.39, 0.85, -0.52), V(-0.15, 0.8, 0.6), 0.2) : [V(1.16, 1.22, 0.02), V(1.37, 0.83, -0.56)]), str: 5, spot: 'all', screen: 'final' },
};
const shotKey = (s, ab, cam) => (typeof s[ab] === 'function' ? s[ab](cam) : s[ab]);

// ---------- Procedural textures ----------
function canvasTex(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const speckle = (g, w, h, n, cols, size = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(rand() * cols.length) | 0]; g.fillRect(rand() * w, rand() * h, size * rand() + 0.5, size * rand() + 0.5); } };
const corkTex = () => { const t = canvasTex(2048, 1024, (g, w, h) => { g.fillStyle = '#8a6239'; g.fillRect(0, 0, w, h); speckle(g, w, h, 160000, ['#6e4a28', '#a57a4c', '#5a3a1e', '#b88a58', '#7c5530'], 1.6); }); t.anisotropy = 8; return t; };
const floorTex = () => canvasTex(1024, 1024, (g, w, h) => {
  const plank = h / 8;
  for (let i = 0; i < 8; i++) {
    const base = 30 + rand() * 18; g.fillStyle = `rgb(${base + 22},${base + 12},${base})`; g.fillRect(0, i * plank, w, plank);
    for (let k = 0; k < 90; k++) { g.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.08})`; g.beginPath(); const y = i * plank + rand() * plank; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rand() * 6 - 3, w * 0.6, y + rand() * 6 - 3, w, y + rand() * 4 - 2); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, i * plank, w, 2); g.fillRect(rand() * w, i * plank, 2, plank);
  }
});
const wallTex = () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#2b2d31'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, ['#26282c', '#303237', '#2a2c30'], 2); });
function typed(g, lines, x, y, lh, font, color) { g.fillStyle = color; g.font = font; lines.forEach((l, i) => g.fillText(l, x, y + i * lh)); }
const MONO = '"Plex Mono", Menlo, Consolas, monospace', HAND = '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
// Grey bars for body text nobody is meant to read at this distance (no invented sentences).
function greek(g, x, y, w, rows, lh, col = 'rgba(40,40,44,.22)') {
  g.fillStyle = col;
  for (let i = 0; i < rows; i++) { let cx = x; const end = x + w * (i % 5 === 4 ? 0.45 + rand() * 0.2 : 1); while (cx < end - 30) { const ww = 20 + rand() * 70; g.fillRect(cx, y + i * lh, Math.min(ww, end - cx), lh * 0.34); cx += ww + 12; } }
}
// Finding sheet, A4 landscape at 6 px/mm, 12 pt mono (film_script_v4 §4, text verbatim from screenplay_v4 §D).
const FINDINGS = [
  ['F-01 · RISK, MODELLED', 'EX. 1 topology', [['Condition', 'Scenario built on GitLab’s public architecture.'], ['', 'Control states are assumed, not observed.'], ['Criteria', 'NIST SP 800-30 Rev. 1 · SLE = AV × EF · ALE = SLE × ARO'], ['Effect', '$1.996M modelled annual exposure'], ['Action', '$18K a year of controls cuts $356.9K. 12 actions, each owned.']]],
  ['F-02 · DETECTION', 'EX. 2 Suricata log', [['Condition', 'One lateral move over SMB inside 1,415 packets'], ['Criteria', 'MITRE ATT&CK T1021.002'], ['Effect', 'With valid credentials it looks like routine admin traffic.'], ['Action', '13 Suricata rules written. 5 evasion gaps documented.']]],
  ['F-03 · WIRELESS', 'EX. 3 RF baseline', [['Condition', '433 MHz replay: a captured code, sent again, accepted'], ['Criteria', 'A static code is not authentication'], ['Effect', 'Signal recovered ~9 dB below the noise. Code brute-forced in <1 s.'], ['Action', 'Rolling codes. 15/16 RF & Wi-Fi CTF solved.']]],
  ['F-04 · HARDENING', 'EX. 4 nmap scan', [['Condition', 'Host locked down, then attacked'], ['Criteria', 'Least privilege · key-only SSH'], ['Effect', 'auth.log: password logins refused. ACLs denied as designed.'], ['Action', 'Discovery mapped to ATT&CK T1046.']]],
  ['F-05 · REGULATORY', 'EX. 5 privileged · withheld', [['Condition', 'A revenue authority issued a show-cause notice with an adverse'], ['', 'finding already recorded against the client.'], ['Criteria', 'Sales Tax Act 1990, ss. 33 and 34 ·'], ['', 'Income Tax Ordinance, 2001 ·'], ['', 'statutory response deadline'], ['Effect', 'The finding stood unless it could be answered on the record,'], ['', 'in full, within the statutory window.'], ['Action', 'Built the evidence file, mapped each assertion to the controlling'], ['', 'provision, documented the chain of custody for every record, and'], ['', 'filed on time. The assessment was withdrawn in full.']]],
];
function findingPaint(f) {
  const [title, ref, rows] = f;
  return (g, w, h) => {
    g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2500, ['rgba(0,0,0,.035)', 'rgba(120,100,60,.05)'], 2);
    const m = 100, fs = 32, lh = 58, col = 250;
    g.fillStyle = '#1d1d1f'; g.font = `600 40px ${MONO}`; g.fillText(title, m, m + 30);
    g.fillStyle = '#1d1d1f'; g.fillRect(m, m + 58, w - 2 * m, 4);
    let y = m + 150;
    rows.forEach(([k, val], i) => {
      if (k && i) { y += 26; g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(m, y - lh + 8, w - 2 * m, 2); }
      g.fillStyle = '#1d1d1f'; g.font = `600 ${fs}px ${MONO}`; if (k) g.fillText(k, m, y);
      g.font = `400 ${fs}px ${MONO}`; g.fillStyle = '#232327'; g.fillText(val, m + col, y);
      y += lh;
    });
    y += 26; g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(m, y - lh + 8, w - 2 * m, 2);
    g.fillStyle = '#6b6b70'; g.font = `600 ${fs}px ${MONO}`; g.fillText('Exhibit', m, y); g.font = `400 ${fs}px ${MONO}`; g.fillText(ref.replace(/^EX\. /, 'EX. '), m + col, y);
    g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(m, h - m - 34, w - 2 * m, 2);
    g.fillStyle = '#8a8a90'; g.font = `400 22px ${MONO}`; g.fillText('CONDITION · CRITERIA · EFFECT · ACTION', m, h - m);
    g.textAlign = 'right'; g.fillText(title.slice(0, 4) + ' / ' + FINDINGS.length, w - m, h - m); g.textAlign = 'left';
  };
}
// The precedent: his after-action report on Equifax, open at the page the hinge macro reads.
function reportPaint(g, w, h) {
  g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); speckle(g, w, h, 3000, ['rgba(0,0,0,.03)', 'rgba(120,100,60,.05)'], 2);
  const m = 120;
  g.fillStyle = '#7a7a80'; g.font = `400 24px ${MONO}`; g.fillText('POST-INCIDENT ANALYSIS', m, 210); g.textAlign = 'right'; g.fillText('2', w - m, 210); g.textAlign = 'left';
  g.fillStyle = '#16161a'; g.font = '700 50px Georgia, "Times New Roman", serif'; g.fillText('POST-INCIDENT ANALYSIS', m, 300);
  g.font = '400 33px Georgia, "Times New Roman", serif'; g.fillStyle = '#26262a'; g.fillText('Equifax, 2017 · Apache Struts · CVE-2017-5638', m, 356);
  g.font = 'italic 400 29px Georgia, "Times New Roman", serif'; g.fillStyle = '#4a4a50'; g.fillText('Prepared by Mirza Baig, from the public record', m, 404);
  g.fillStyle = '#16161a'; g.fillRect(m, 440, w - 2 * m, 3);
  g.font = '700 34px Georgia, serif'; g.fillText('Timeline and impact', m, 528);
  g.font = '400 40px Georgia, "Times New Roman", serif'; g.fillStyle = '#1d1d21';
  ['Patch available: March 2017.', 'Attackers in: from May 2017.', 'People affected: ~147M.', 'Settlement: up to $700M.'].forEach((l, i) => g.fillText(l, m, 610 + i * 66));
  g.font = '700 40px Georgia, "Times New Roman", serif';
  ['Root cause: a known fix that', 'never reached the system', 'that needed it.'].forEach((l, i) => g.fillText(l, m, 930 + i * 62));
  // His pen: a bracket beside the root cause and the note in the margin, blue-black ink.
  g.strokeStyle = 'rgba(28,42,96,.88)'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(m - 30, 892); g.quadraticCurveTo(m - 52, 960, m - 30, 1056); g.stroke();
  g.beginPath(); g.moveTo(m + 2, 1068); g.bezierCurveTo(m + 200, 1062, m + 420, 1074, m + 600, 1064); g.stroke();
  g.save(); g.translate(m + 610, 900); g.rotate(-0.05); g.fillStyle = 'rgba(28,42,96,.92)'; g.font = `600 44px ${HAND}`;
  ['→ inventory,', 'ownership,', 'verification'].forEach((l, i) => g.fillText(l, 0, i * 56)); g.restore();
  greek(g, m, 1180, w - 2 * m, 9, 50);
  g.fillStyle = '#8a8a90'; g.font = `400 22px ${MONO}`; g.textAlign = 'center'; g.fillText('2', w / 2, h - 90); g.textAlign = 'left';
}
function clippingPaint(g, w, h) {
  g.fillStyle = '#e6dfcb'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, ['rgba(0,0,0,.05)', 'rgba(120,90,40,.06)'], 2);
  typed(g, ['SEPTEMBER 2017'], 36, 60, 0, '600 24px Georgia, serif', '#444');
  g.fillStyle = '#111'; g.fillRect(36, 78, w - 72, 4);
  typed(g, ['Equifax:', '147 million', 'people', 'exposed'], 36, 160, 70, '700 62px Georgia, serif', '#111');
  typed(g, ['Attackers used a known flaw', 'in Apache Struts', '(CVE-2017-5638). A fix', 'had been released in', 'March. One system', 'stayed unpatched for', 'months.'], 36, 470, 44, '400 30px Georgia, serif', '#222');
  g.globalAlpha = 0.14; g.fillStyle = '#000'; for (let x = 36; x < w - 36; x += 6) g.fillRect(x, 820, 3, 90); g.globalAlpha = 1;
}
// Label tape, embossed: white raised letters on black 12 mm tape.
const TAPE_FONT = `700 50px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
const tapePaint = (txt) => (g, w, h) => {
  g.fillStyle = '#121214'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 4, w, 3);
  g.font = TAPE_FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = '6px';
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(txt, w / 2 + 2, h / 2 + 3);
  g.fillStyle = '#eceae4'; g.fillText(txt, w / 2, h / 2 + 1);
};
function stickerPaint(n) {
  return (g, w, h) => {
    g.fillStyle = '#f0cf2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h - 10, w, 10);
    g.fillStyle = '#1a1a1a'; g.font = `700 22px ${MONO}`; g.textAlign = 'center'; g.fillText('EXHIBIT', w / 2, 46);
    g.font = '800 74px Georgia, serif'; g.fillText(String(n), w / 2, 128);
  };
}
// EX.5, privileged: a closed buff C5 envelope at 6.67 px/mm (the tape's density). Flap, a plain paper seal strip and
// the board's own label tape. Nothing else: no names, numbers, seals or letterhead (film_script_v6_case05 §2).
function envelopePaint(g, w, h) {
  const mm = w / 229;
  g.fillStyle = '#cdb27c'; g.fillRect(0, 0, w, h); speckle(g, w, h, 12600, ['#bfa36d', '#d8bf8c', '#b8995f', '#c7ab73'], 1.6);
  g.fillStyle = 'rgba(0,0,0,.03)'; g.fillRect(0, 0, w, 38 * mm);
  const sh = g.createLinearGradient(0, 38 * mm, 0, 38 * mm + 6); sh.addColorStop(0, 'rgba(0,0,0,.12)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh; g.fillRect(0, 38 * mm, w, 6); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 38 * mm - 1, w, 2);
  g.fillStyle = '#e8e3d4'; g.fillRect(w / 2 - 15 * mm, 30 * mm, 30 * mm, 20 * mm);
  const txt = 'PRIVILEGED · WITHHELD';
  g.font = TAPE_FONT; if ('letterSpacing' in g) g.letterSpacing = '6px';
  const tw = Math.ceil(g.measureText(txt).width + 24 * mm), th = 12 * mm;
  g.save(); g.translate((w - tw) / 2, 95 * mm - th / 2); tapePaint(txt)(g, tw, th); g.restore();
}
// Old pin holes and a torn corner: someone used this board before.
function holesPaint(g, w, h) {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = 20 + rand() * (w - 40), y = 20 + rand() * (h - 40), r = 2.2 + rand() * 1.6;
    g.fillStyle = 'rgba(30,18,8,.75)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(200,160,110,.25)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, r + 1.6, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(236,232,220,.92)'; g.beginPath(); g.moveTo(60, 40); g.lineTo(92, 36); g.lineTo(88, 58); g.lineTo(74, 70); g.closePath(); g.fill();
}
// After the film the laptop keeps one screen: the same tmux session, now on 6:lessons, clock running on from 21:53.
// The lower pane tails eve.json in grey: flows only, documentation and private addresses, no alerts, no figures.
const EVE_EV = ['flow', 'dns', 'tls', 'flow', 'http', 'flow', 'tls', 'dns'];
const EVE_APP = ['tls', 'dns', 'tls', 'ssh', 'http', 'tls', 'ntp', 'dns'];   // flow records carry any app; dns/http/tls events carry their own
function eveLine(n) {
  const h = (k) => ((n * 2654435761 + k * 40503) >>> 0) % 1000;
  const sec = 12 + Math.floor(n / 1.5), ts = `21:${String(53 + Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const src = '10.0.' + (h(1) % 9) + '.' + (h(2) % 200 + 10), dst = ['192.0.2.', '198.51.100.', '203.0.113.'][h(3) % 3] + (h(4) % 250 + 2);
  const ev = EVE_EV[h(5) % 8], app = ev === 'flow' ? EVE_APP[h(6) % 8] : ev;
  return `{"t":"${ts}","ev":"${ev}","src":"${src}","dst":"${dst}","app":"${app}"}`;
}
function drawScreen(g, w, h, mode, t) {
  g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, w, h);
  const blink = Math.floor(t * 2) % 2 === 0, tail = mode === 'idle' || mode === 'case';
  g.font = '400 26px "Plex Mono", "SF Mono", Menlo, monospace'; g.fillStyle = '#e8eef2';
  g.fillText('mirza@ir-jump ~ %', 36, 64);
  if (blink || tail) { g.fillStyle = tail ? 'rgba(232,238,242,.35)' : '#e8eef2'; g.fillRect(36 + g.measureText('mirza@ir-jump ~ % ').width, 42, 15, 28); }
  if (tail) {
    g.fillStyle = '#1f3d2b'; g.fillRect(0, 250, w, 2);
    g.font = '400 19px "Plex Mono", "SF Mono", Menlo, monospace';
    // The jq filter is what turns eve.json's long keys into the short ones below; it wraps, as a terminal would.
    g.fillStyle = '#8c8a84'; g.fillText("mirza@ir-jump ~ % tail -f /var/log/suricata/eve.json | jq -c '{t:.timestamp[11:", 36, 282);
    g.fillText("19],ev:.event_type,src:.src_ip,dst:.dest_ip,app:(.app_proto // .event_type)}'", 36, 306);
    const n0 = Math.floor(t * 1.5);
    g.fillStyle = '#c9c6bf';
    for (let i = 0; i < 9; i++) g.fillText(eveLine(n0 - 8 + i), 36, 342 + i * 26);
  }
  // tmux status bar, as in the film
  g.fillStyle = '#1f3d2b'; g.fillRect(0, h - 40, w, 40);
  g.font = '400 20px "Plex Mono", "SF Mono", Menlo, monospace'; g.fillStyle = '#cfe9d6';
  let x = 16; const yb = h - 13;
  const m = 53 + Math.floor(t / 60), clock = `${21 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  let wins = ['0:auth', '1:detect', '2:contain', '3:evidence', '4:eradicate', '5:recover', '6:lessons'];
  const fits = (list) => [...list, '[IR-2026-1218-01]'].reduce((a, s) => a + g.measureText(s).width + 18, 16) + g.measureText(clock).width + 16 + 2 * g.measureText('0').width <= w;
  while (!fits(['<', ...wins]) && wins.length > 1) wins = wins.slice(1);
  if (wins.length < 7) wins = ['<', ...wins];
  for (const [s, on] of [['[IR-2026-1218-01]', 0], ...wins.map((s) => [s, s === '6:lessons' ? 1 : 0])]) {
    const tw = g.measureText(s).width;
    if (on) { g.fillStyle = '#9be8b4'; g.fillRect(x - 5, h - 37, tw + 10, 34); g.fillStyle = '#0d1a12'; g.fillText(s, x, yb); g.fillStyle = '#cfe9d6'; }
    else g.fillText(s, x, yb);
    x += tw + 18;
  }
  g.textAlign = 'right'; g.fillText(clock, w - 16, yb); g.textAlign = 'left';
}

export function createStage(canvas, { reduced }) {
  const small = innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.6));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.15;
  const EXPO = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030405);
  scene.fog = new THREE.Fog(0x030405, 4, 11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.12;

  const camera = new THREE.PerspectiveCamera(small ? 50 : 38, innerWidth / innerHeight, 0.03, 40);
  camera.position.copy(SHOTS.brief.a[0]);
  const look = SHOTS.brief.a[1].clone();

  // ---------- Room ----------
  const ft = floorTex(); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.62 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wt = wallTex(); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), wallMat); back.position.set(0, 3, WALL); back.receiveShadow = true; scene.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 6), wallMat); left.rotation.y = Math.PI / 2; left.position.set(-3.4, 3, 0.15); left.receiveShadow = true; scene.add(left);
  const skirting = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.6 }));
  skirting.position.set(0, 0.06, WALL + 0.01); scene.add(skirting);
  const tempDesk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 0.92), new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.55 }));
  tempDesk.position.y = TOP - 0.025; tempDesk.castShadow = tempDesk.receiveShadow = true; scene.add(tempDesk);

  // ---------- Evidence board: "Evidence -> Findings" (film_script_v4 §4) ----------
  // Left, the exhibits with yellow exhibit stickers; right, one finding sheet per case; a red string from each
  // exhibit to the finding it supports. Top left, the precedent: his Equifax report in a bulldog clip.
  const board = new THREE.Group(); scene.add(board);
  const cork = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w, BOARD.h, 0.04), new THREE.MeshStandardMaterial({ map: corkTex(), roughness: 0.95 }));
  cork.position.set(BOARD.x, BOARD.y, BOARD.z + 0.015); cork.receiveShadow = true; board.add(cork);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x7a5634, roughness: 0.55 });   // oak, 25 mm
  const FR = 0.025;
  for (const [w, h, x, y] of [[BOARD.w + 2 * FR, FR, 0, BOARD.h / 2 + FR / 2], [BOARD.w + 2 * FR, FR, 0, -BOARD.h / 2 - FR / 2], [FR, BOARD.h, BOARD.w / 2 + FR / 2, 0], [FR, BOARD.h, -BOARD.w / 2 - FR / 2, 0]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), frameMat); f.position.set(BOARD.x + x, BOARD.y + y, BOARD.z + 0.02); f.castShadow = f.receiveShadow = true; board.add(f);
  }
  // Map pins: a 4 mm head on a steel shaft, all in one instanced mesh (filled once the board is laid out).
  const pinList = [];
  const pin = (p) => pinList.push(p.clone());
  function sheet(map, w, h, pos, rot = 0, z = 0.004, opts = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...opts }));
    m.position.set(pos.x, pos.y, bz + z); m.rotation.z = rot; m.castShadow = !opts.transparent; m.receiveShadow = true; board.add(m); return m;
  }
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xeceae2, roughness: 0.85 });
  const loader = new THREE.TextureLoader();
  // A placeholder map, so materials whose photo arrives later compile their final shader during warm-up.
  const blankMap = new THREE.DataTexture(new Uint8Array([236, 234, 226, 255]), 1, 1); blankMap.colorSpace = THREE.SRGBColorSpace; blankMap.needsUpdate = true;
  const photos = [];
  // A printed exhibit: white print border, the image, pinned at top centre 10 mm below the edge. It hangs from
  // that pin, so the group's pivot is the pin and a draught swings it about the pin, never off it.
  function exhibit(i) {
    const e = EXH[i], [cx, cy, ow, oh] = exRect(i), iw = ow - 0.012, ih = oh - 0.012;
    const pinP = V(cx, cy + oh / 2 - 0.01, bz);
    const g = new THREE.Group(); g.position.set(pinP.x, pinP.y, bz + 0.006); board.add(g);
    const rot = [0.012, -0.018, 0.008, -0.01][i];
    const rec = { g, rot, ph: rand() * 6, f: 0.2 + rand() * 0.15, src: e.src }; photos.push(rec);
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(ow, oh), paperMat); fr.position.y = -(oh / 2 - 0.01); fr.castShadow = fr.receiveShadow = true; g.add(fr);
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), new THREE.MeshStandardMaterial({ roughness: 0.5, map: blankMap }));
    ph.position.set(0, fr.position.y, 0.0012); g.add(ph); rec.img = ph; rec.w = iw; rec.h = ih;
    loader.load(`img/evidence/${e.src}.jpg`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; ph.material.map = t; });   // same program: no recompile
    // Yellow exhibit sticker, 45 x 22 mm, over the lower-right corner by 8 mm.
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.022), new THREE.MeshStandardMaterial({ map: canvasTex(360, 176, stickerPaint(i + 1)), roughness: 0.6 }));
    st.position.set(ow / 2 - 0.0145, fr.position.y - oh / 2 + 0.003, 0.0022); st.rotation.z = -0.03; g.add(st);
    pin(pinP); rec.pin = pinP;
    return pinP;
  }
  // EX.5: the sealed envelope, held by a bulldog clip like the precedent report (nothing pierces it); the pin goes
  // through the clip's wire loop. Static: it is the one exhibit the draught does not move.
  const sealedHits = [], sealedWin = new THREE.Object3D(); let envTex = null;   // painted in sealedExhibit, in its old place in the random sequence
  // A black bulldog clip gripping at y = 0 (its jaw 4.5 mm proud of a sheet at z 0.004): steel and wire, two meshes.
  function bulldogClip() {
    const steel = [], wire = [], cy = 0;
    const jaw = new THREE.BoxGeometry(0.076, 0.03, 0.006); jaw.translate(0, cy - 0.011, 0.0085); steel.push(jaw);
    const lip = new THREE.BoxGeometry(0.076, 0.006, 0.012); lip.translate(0, cy + 0.003, 0.007); steel.push(lip);
    for (const sx of [-1, 1]) wire.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(sx * 0.03, cy + 0.004, 0.012), V(sx * 0.032, cy + 0.03, 0.016), V(sx * 0.02, cy + 0.042, 0.013)]), 10, 0.0011, 5));
    const bar = new THREE.CylinderGeometry(0.0011, 0.0011, 0.04, 5); bar.rotateZ(Math.PI / 2); bar.translate(0, cy + 0.042, 0.013); wire.push(bar);
    for (const gg of [...steel, ...wire]) gg.deleteAttribute('uv');
    const sm = new THREE.Mesh(mergeGeometries(steel.map((x) => x.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.35, metalness: 0.8 }));
    const wm = new THREE.Mesh(mergeGeometries(wire.map((x) => x.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 1 }));
    sm.castShadow = wm.castShadow = true; const cg = new THREE.Group(); cg.add(sm, wm); return cg;
  }
  function sealedExhibit(i) {
    const e = EXH[i], c = V(EX_U - BOARD.w / 2, 0.95 + ROWS[i], bz), top = e.h / 2;
    const pinP = V(c.x, c.y + top + 0.0215, bz);
    const g = new THREE.Group(); g.position.set(pinP.x, pinP.y, bz); g.rotation.z = -0.006; board.add(g);
    const oy = -(top + 0.0215);   // envelope centre, relative to the pin
    const env = new THREE.Mesh(new THREE.PlaneGeometry(e.w, e.h), new THREE.MeshStandardMaterial({ map: (envTex = canvasTex(1528, 1080, envelopePaint)), roughness: 0.9 }));
    env.position.set(0, oy, 0.004); env.castShadow = env.receiveShadow = true; g.add(env); sealedHits.push({ key: KEYS[i], mesh: env });
    // The match window for the dive (film_script_v7 §4): 183 x 130 mm, 3 mm above the envelope's centre, sticker out of frame.
    sealedWin.position.set(0, oy + 0.003, 0.0041); sealedWin.userData.rect = [0.1832, 0.1296]; g.add(sealedWin);
    const clip = bulldogClip(); clip.position.y = oy + top; g.add(clip);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.022), new THREE.MeshStandardMaterial({ map: canvasTex(360, 176, stickerPaint(i + 1)), roughness: 0.6 }));
    st.position.set(e.w / 2 - 0.0145, oy - top + 0.003, 0.0052); st.rotation.z = -0.03; g.add(st);
    pin(pinP);
    return pinP;
  }
  // Finding sheets: two pins along the top, the string's 12 mm in from the top-left corner.
  const cardMeshes = [], fPaint = [];
  function finding(i) {
    const [cx, cy] = fRect(i), paint = findingPaint(FINDINGS[i]);
    const tex = canvasTex(1782, 1260, paint); tex.anisotropy = 8; fPaint.push([tex, paint]);
    const m = sheet(tex, F_W, F_H, V(cx, cy, 0), [-0.006, 0.004, -0.003, 0.007, -0.005][i], 0.004);
    cardMeshes.push({ key: KEYS[i], mesh: m });
    const sp = V(cx - F_W / 2 + 0.012, cy + F_H / 2 - 0.012, bz); pin(sp); pin(V(cx + F_W / 2 - 0.012, cy + F_H / 2 - 0.012, bz));
    return sp;
  }
  // The precedent report: two sheets under the open page (its thickness), a black bulldog clip, one pin.
  {
    const c = BU(REPORT.u, REPORT.v);
    for (const [dx, dy, z] of [[0.003, -0.004, 0.002], [-0.002, -0.0025, 0.003]]) { const u = new THREE.Mesh(new THREE.PlaneGeometry(REPORT.w, REPORT.h), paperMat); u.position.set(c.x + dx, c.y + dy, bz + z); u.castShadow = u.receiveShadow = true; board.add(u); }
    const rt = canvasTex(1260, 1782, reportPaint); rt.anisotropy = 8; fPaint.push([rt, reportPaint]);
    sheet(rt, REPORT.w, REPORT.h, c, 0, 0.0042);
    const clipMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.35, metalness: 0.8 });
    const top = c.y + REPORT.h / 2;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.03, 0.006), clipMat); jaw.position.set(c.x, top - 0.011, bz + 0.0085); jaw.castShadow = true; board.add(jaw);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.006, 0.012), clipMat); lip.position.set(c.x, top + 0.003, bz + 0.007); lip.castShadow = true; board.add(lip);
    const wireMat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.3, metalness: 1 });
    for (const sx of [-1, 1]) {
      const pts = [V(c.x + sx * 0.03, top + 0.004, bz + 0.012), V(c.x + sx * 0.032, top + 0.03, bz + 0.016), V(c.x + sx * 0.02, top + 0.042, bz + 0.013)];
      const wg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0011, 5); const wm = new THREE.Mesh(wg, wireMat); wm.castShadow = true; board.add(wm);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.04, 5), wireMat); bar.rotation.z = Math.PI / 2; bar.position.set(c.x, top + 0.042, bz + 0.013); board.add(bar);
    pin(BU(REPORT.u, 1.075));
  }
  // The newspaper clipping, two pins at its top corners; old pin holes below it; the label tape, glued.
  { const c = BU(0.24, 0.5), rot = -0.026; sheet(canvasTex(640, 960, clippingPaint), 0.16, 0.24, c, rot, 0.003);
    for (const sx of [-1, 1]) pin(V(c.x + sx * 0.072 * Math.cos(rot) - 0.112 * Math.sin(rot), c.y + 0.112 * Math.cos(rot) + sx * 0.072 * Math.sin(rot), bz)); }
  sheet(canvasTex(500, 400, holesPaint), 0.10, 0.08, BU(0.24, 0.2), 0, 0.0008, { transparent: true, depthWrite: false });
  { const tp = sheet(canvasTex(2400, 80, tapePaint('CONDITION · CRITERIA · EFFECT · ACTION')), 0.36, 0.012, BU(2.08, 1.15), 0.004, 0.0018); tp.material.roughness = 0.4; }
  const exPins = KEYS.map((_, i) => (EXH[i].sealed ? sealedExhibit(i) : exhibit(i))), fPins = KEYS.map((_, i) => finding(i));
  // Real fonts, once loaded, for the typed sheets (first paint used the fallback).
  document.fonts?.load(`400 25px "Plex Mono"`).then(() => { for (const [tex, paint] of fPaint) { const g = tex.image.getContext('2d'); paint(g, tex.image.width, tex.image.height); tex.needsUpdate = true; } }).catch(() => {});
  {
    const head = new THREE.SphereGeometry(0.004, 14, 10); head.translate(0, 0, 0.026);
    const shaft = new THREE.CylinderGeometry(0.0006, 0.0006, 0.03, 6); shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, 0.008);
    head.deleteAttribute('uv'); shaft.deleteAttribute('uv');
    const hm = new THREE.InstancedMesh(head, new THREE.MeshPhysicalMaterial({ color: 0xc42b22, roughness: 0.25, clearcoat: 1 }), pinList.length);
    const sm = new THREE.InstancedMesh(shaft, new THREE.MeshStandardMaterial({ color: 0xb8bcc0, metalness: 0.9, roughness: 0.3 }), pinList.length);
    const m4 = new THREE.Matrix4();
    pinList.forEach((p, i) => { m4.makeTranslation(p.x, p.y, bz); hm.setMatrixAt(i, m4); sm.setMatrixAt(i, m4); });
    hm.castShadow = sm.castShadow = true; board.add(hm, sm);
  }
  // Red string: five parallel spans, EX.n pin -> F-0n pin, wrapped round each shaft just under the head,
  // a catenary between (sag 0.015 L + 0.002), tube r 0.7 mm. Each span fades in whole, never ends in mid-air.
  const strParts = [];
  KEYS.forEach((_, i) => {
    const a = exPins[i].clone().setZ(bz + 0.0195), p = fPins[i].clone().setZ(bz + 0.0195);
    for (const q of [a, p]) { const wrap = new THREE.TorusGeometry(0.0022, 0.0008, 5, 16); wrap.translate(q.x, q.y, q.z); wrap.deleteAttribute('uv'); wrap.setAttribute('aSpan', new THREE.Float32BufferAttribute(new Array(wrap.attributes.position.count).fill(i), 1)); strParts.push(wrap); }
    const L = a.distanceTo(p), sag = 0.015 * L + 0.002, pts = [];
    for (let st = 0; st <= 24; st++) { const u = st / 24, q = a.clone().lerp(p, u); q.y -= 4 * sag * u * (1 - u); pts.push(q); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.0007, 5, false); tube.deleteAttribute('uv');
    tube.setAttribute('aSpan', new THREE.Float32BufferAttribute(new Array(tube.attributes.position.count).fill(i), 1)); strParts.push(tube);
  });
  const strMat = new THREE.MeshStandardMaterial({ color: 0xb01e1e, roughness: 0.75, transparent: true });
  const strU = { value: 0 }, strGrow = { value: 0 };
  strMat.onBeforeCompile = (sh) => {
    sh.uniforms.uShown = strU; sh.uniforms.uGrow = strGrow;
    // uGrow thickens the string along its normals so it never drops under ~1.2 screen px and breaks into dashes.
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSpan; varying float vSpan; uniform float uGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpan = aSpan; transformed += objectNormal * uGrow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShown; varying float vSpan;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= clamp(uShown - vSpan, 0.0, 1.0);');
  };
  { const sm = new THREE.Mesh(mergeGeometries(strParts), strMat); sm.castShadow = true; board.add(sm); }
  let strShown = 0, strFade = 1;

  // ---------- Lights ----------
  scene.add(new THREE.HemisphereLight(0x8899aa, 0x080706, 0.06));
  const lamp = new THREE.SpotLight(0xffbf7a, 6.5, 7, 0.75, 0.55, 2);
  lamp.position.set(-0.52, TOP + 0.62, -0.08); lamp.target.position.set(0.1, TOP, 0.08);
  lamp.castShadow = true; lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); lamp.shadow.bias = -0.0002; lamp.shadow.normalBias = 0.01; lamp.shadow.radius = 4;
  lamp.shadow.camera.near = 0.05; lamp.shadow.camera.far = 6;
  scene.add(lamp, lamp.target);
  const bulb = new THREE.PointLight(0xffb066, 0.12, 1.6, 2); bulb.position.copy(lamp.position).add(V(0.04, -0.06, 0.04)); scene.add(bulb);
  const moon = new THREE.DirectionalLight(0xb8b4c8, 0.35); // overcast: urban skyglow, not moonlight
  moon.position.set(5.2, 3.4, 1.6); moon.target.position.set(-0.6, 1.3, WALL);
  moon.castShadow = !small; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -4, right: 4, top: 3, bottom: -2, near: 0.5, far: 14 }); moon.shadow.bias = -0.0004; moon.shadow.radius = 8;
  scene.add(moon, moon.target);
  const barMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.6 });   // aluminium window frame
  const win = new THREE.Group(); win.position.set(3.1, 1.95, 0.6); win.rotation.y = -0.25; scene.add(win);
  for (const [h, y] of [[0.05, 0.3], [0.05, -0.35]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 1.3), barMat); b.position.set(0, y, 0); b.castShadow = true; win.add(b); }
  for (const z of [-0.65, 0, 0.65]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.8, 0.05), barMat); b.position.set(0, 0, z); b.castShadow = true; win.add(b); }
  // Venetian blinds as they are made: 50 mm slats every 47 mm, a head rail, two ladder cords.
  const NS = 34, slatMat = new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.55 });
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.0015, 1.26), slatMat, NS);
  { const sm = new THREE.Matrix4(), sq = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.45); for (let i = 0; i < NS; i++) { sm.compose(V(-0.04, 0.8 - i * 0.047, 0), sq, V(1, 1, 1)); slats.setMatrixAt(i, sm); } }
  { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 1.3), slatMat); rail.position.set(-0.04, 0.86, 0); win.add(rail);
    for (const z of [-0.42, 0.42]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.002, 1.62, 0.002), new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.9 })); c.position.set(-0.04, 0.05, z); win.add(c); } }
  slats.castShadow = true; win.add(slats);
  const city = skyline(scene, { center: V(30, 0, 0.6), radius: [70, 220], baseY: -88, small, fog: false, arc: [-0.9, 0.9] });
  const boardSpot = new THREE.SpotLight(0xffe0b0, 7, 6, 0.42, 0.75, 2);
  boardSpot.position.set(0, 3.05, -0.55); boardSpot.target.position.set(0, 1.55, bz);
  boardSpot.castShadow = true; boardSpot.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024); boardSpot.shadow.bias = -0.0003; boardSpot.shadow.radius = 3;
  scene.add(boardSpot, boardSpot.target);
  const glow = new THREE.PointLight(0x5fa8ff, 0.45, 1.6, 2); glow.position.set(0.05, TOP + 0.25, 0.25); scene.add(glow);

  // Dust in the lamp beam.
  const dustN = small ? 140 : 320, dustPos = new Float32Array(dustN * 3), dustV = [];
  for (let i = 0; i < dustN; i++) { dustPos.set([-0.6 + rand() * 1.4, TOP + rand() * 0.75, -0.45 + rand() * 0.9], i * 3); dustV.push(V((rand() - 0.5) * 0.01, (rand() - 0.4) * 0.008, (rand() - 0.5) * 0.01)); }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dg = dc.getContext('2d');
  const grd = dg.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = grd; dg.fillRect(0, 0, 32, 32);
  scene.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffd7a0, size: 0.0025, map: new THREE.CanvasTexture(dc), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ---------- The room never goes quiet ----------
  const glowTex = new THREE.CanvasTexture(dc);
  const glowSpr = (color, size) => { const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s2.scale.setScalar(size); return s2; };
  // Wall screens: a threat map and an alert queue, both simulated.
  function wallScreen(x, title, draw) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const bez = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.62, 0.04), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.4, metalness: 0.5 }));
    bez.position.set(x, 2.86, WALL + 0.03); bez.castShadow = true; scene.add(bez);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.56), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(x, 2.86, WALL + 0.052); scene.add(face);
    const light = new THREE.PointLight(0x3a8fd0, 0.35, 2.2, 2); light.position.set(x, 2.86, WALL + 0.5); scene.add(light);
    return (tt) => { g.fillStyle = '#03070b'; g.fillRect(0, 0, 640, 360); g.font = '600 18px "SF Mono", Menlo, monospace'; g.fillStyle = '#7fa6c0'; g.fillText(title, 20, 30); g.fillStyle = '#ff453a'; if (Math.floor(tt * 2) % 2) g.fillRect(612, 18, 10, 10); draw(g, tt); tex.needsUpdate = true; };
  }
  const mapDots = []; for (let i = 0; i < 520; i++) { const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()); const x = 320 + Math.cos(a) * rr * 290 * (0.7 + 0.3 * Math.sin(a * 3)), y = 200 + Math.sin(a) * rr * 130; mapDots.push([x, y]); }
  const arcs = []; for (let i = 0; i < 14; i++) arcs.push({ a: mapDots[(rand() * 520) | 0], b: mapDots[(rand() * 520) | 0], o: rand(), sp: 0.25 + rand() * 0.5, red: rand() < 0.35 });
  const drawMap = wallScreen(-2.45, 'THREAT MAP · SIMULATED', (g, tt) => {
    g.fillStyle = '#1b3a4f'; for (const [x, y] of mapDots) g.fillRect(x, y, 3, 3);
    for (const A of arcs) {
      const k = (tt * A.sp + A.o) % 1, mx = (A.a[0] + A.b[0]) / 2, my = Math.min(A.a[1], A.b[1]) - 70;
      g.strokeStyle = A.red ? 'rgba(255,69,58,.35)' : 'rgba(90,200,250,.3)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(A.a[0], A.a[1]); g.quadraticCurveTo(mx, my, A.b[0], A.b[1]); g.stroke();
      const x = (1 - k) * (1 - k) * A.a[0] + 2 * (1 - k) * k * mx + k * k * A.b[0], y = (1 - k) * (1 - k) * A.a[1] + 2 * (1 - k) * k * my + k * k * A.b[1];
      g.fillStyle = A.red ? '#ff453a' : '#5ac8fa'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      if (k > 0.92) { g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(A.b[0], A.b[1], 6 + (k - 0.92) * 200, 0, 7); g.stroke(); }
    }
  });
  const SEV = [['HIGH', '#ff453a'], ['MED', '#e6e4df'], ['LOW', '#5ac8fa'], ['MED', '#e6e4df'], ['LOW', '#5ac8fa']];
  const TIT = ['SMB admin share from workstation', 'nmap SYN sweep, 10.0.4.0/24', 'ssh password auth refused x14', 'DNS to newly seen domain', 'service account off-hours login', 'outbound 4444 blocked', 'TLS cert expiring in 7 days', 'EDR: unsigned binary quarantined'];
  const drawQueue = wallScreen(2.45, 'ALERT QUEUE · SIMULATED', (g, tt) => {
    const top = Math.floor(tt * 0.8);
    g.font = '400 17px "SF Mono", Menlo, monospace';
    for (let i = 0; i < 9; i++) { const n = top - i, sv = SEV[((n * 7) % 5 + 5) % 5], ti = TIT[((n * 3) % 8 + 8) % 8]; const y = 64 + i * 33; g.fillStyle = i === 0 && (tt * 0.8) % 1 < 0.4 ? 'rgba(255,255,255,.08)' : 'transparent'; g.fillRect(14, y - 22, 612, 30); g.fillStyle = sv[1]; g.fillText(sv[0], 20, y); g.fillStyle = '#c9d6df'; g.fillText(ti, 90, y); g.fillStyle = '#56707f'; g.fillText(i < 2 ? 'new' : i < 5 ? 'triage' : 'closed', 548, y); }
  });
  // Desk: a phone that keeps buzzing, a firewall with busy port lights.
  const phone = new THREE.Group(); phone.position.set(0.4, TOP + 0.005, 0.3); phone.rotation.y = -0.35; scene.add(phone);
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.009, 0.155), new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.3, metalness: 0.6 })); pBody.castShadow = true; phone.add(pBody);
  const pc = document.createElement('canvas'); pc.width = 256; pc.height = 512; const pg = pc.getContext('2d');
  const pTex = new THREE.CanvasTexture(pc); pTex.colorSpace = THREE.SRGBColorSpace;
  const pScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.145), new THREE.MeshBasicMaterial({ map: pTex, toneMapped: false })); pScreen.rotation.x = -Math.PI / 2; pScreen.position.y = 0.0047; phone.add(pScreen);
  const pLight = new THREE.PointLight(0x9fd0ff, 0, 0.6, 2); pLight.position.set(0, 0.08, 0); phone.add(pLight);
  const NOTES = [['On-call', 'P2 incident opened'], ['SIEM', '3 new high alerts'], ['Audit', 'Access review due today'], ['Change', 'Emergency change approved'], ['SOC', 'Phishing report, 1 click']];
  let pNote = -1;
  function drawPhone(on) {
    pg.fillStyle = '#000'; pg.fillRect(0, 0, 256, 512);
    if (on) { const [a, b] = NOTES[pNote % NOTES.length]; pg.fillStyle = '#0d1b2a'; pg.fillRect(0, 0, 256, 512); pg.fillStyle = 'rgba(255,255,255,.14)'; pg.fillRect(16, 150, 224, 110); pg.fillStyle = '#fff'; pg.font = '600 26px -apple-system, sans-serif'; pg.fillText(a, 32, 192); pg.fillStyle = '#c7d3dd'; pg.font = '400 21px -apple-system, sans-serif'; pg.fillText(b, 32, 232); pg.font = '200 64px -apple-system, sans-serif'; pg.fillStyle = '#fff'; pg.fillText('21:53', 50, 100); }
    pTex.needsUpdate = true;
  }
  drawPhone(false);
  const fw = new THREE.Group(); fw.position.set(0.70, TOP + 0.02, 0.18); fw.rotation.y = -0.2; scene.add(fw);
  const fwBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.15), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.45, metalness: 0.7 })); fwBody.castShadow = fwBody.receiveShadow = true; fw.add(fwBody);
  const fwLeds = [];
  for (let i = 0; i < 8; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.005, 0.002), new THREE.MeshBasicMaterial({ color: 0x25ff7a, toneMapped: false })); l.position.set(-0.098 + i * 0.026, 0.004, 0.0755); fw.add(l); fwLeds.push(l); }

  // Coffee, half drunk, still steaming a little at 21:47.
  const mugPts = []; for (let i = 0; i <= 8; i++) mugPts.push(new THREE.Vector2(0.036 + (i === 0 ? -0.036 : 0), i * 0.0115));
  const mug = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.034, 0), new THREE.Vector2(0.037, 0.09), new THREE.Vector2(0.034, 0.09), new THREE.Vector2(0.031, 0.006), new THREE.Vector2(0, 0.006)], 28), new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.35 }));
  mug.position.set(-0.36, TOP, -0.06); mug.castShadow = true; scene.add(mug);
  // Half a torus in the vertical plane, bulging away from the mug; its ends sit 2 mm inside the wall at 25 and 75 mm.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 12, 24, Math.PI), mug.material); handle.rotation.z = Math.PI / 2; handle.position.set(-0.36 - 0.0357 + 0.002, TOP + 0.05, -0.06); handle.castShadow = true; scene.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.031, 24), new THREE.MeshStandardMaterial({ color: 0x2a160b, roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.set(-0.36, TOP + 0.063, -0.06); coffee.material.roughness = 0.1; coffee.material.color.setHex(0x2b1a10); scene.add(coffee);
  void mugPts;
  const sc = document.createElement('canvas'); sc.width = sc.height = 128; { const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128); }
  const steamTex = new THREE.CanvasTexture(sc), STEAM0 = TOP + 0.066, STEAM_H = 0.09 - 0.066 + 0.12;
  const steam = Array.from({ length: 8 }, (_, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false })); sp.userData.k = i / 8; sp.visible = !reduced; scene.add(sp); return sp; });
  // A 24-inch desk monitor behind the laptop: events per second, simulated.
  const spark = []; for (let i = 0; i < 90; i++) spark.push(0.5);
  const deskMon = kitScreen(512, 300, (g, w, h, tt) => {
    g.fillStyle = '#05080a'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fa6c0'; g.font = '600 16px "IBM Plex Mono", Menlo, monospace'; g.fillText('FLOW RATE · eve.json · last 15 min', 16, 26);   // a shape, no figures
    spark.shift(); spark.push(0.35 + Math.random() * 0.3 + (Math.sin(tt * 0.7) > 0.95 ? 0.3 : 0));
    g.strokeStyle = '#30d158'; g.lineWidth = 2; g.beginPath(); spark.forEach((v, i) => { const x = 16 + i * ((w - 32) / 89), y = h - 30 - v * (h - 80); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = '#5c6670'; g.font = '500 14px "IBM Plex Mono", Menlo, monospace'; g.fillText('SIMULATED', w - 104, 26);
  });
  const monG = new THREE.Group(); monG.position.set(-0.12, TOP, -0.44); monG.rotation.y = 0.15; scene.add(monG);
  const monScr = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.31), deskMon.mat); monScr.position.set(0, 0.36, 0.012); monG.add(monScr);
  const monBez = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.33, 0.02), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.4, metalness: 0.5 })); monBez.position.y = 0.36; monBez.castShadow = true; monG.add(monBez);
  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.03), monBez.material); monStand.position.set(0, 0.1, -0.01); monG.add(monStand);
  const monFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.14), monBez.material); monFoot.position.y = 0.005; monG.add(monFoot);
  // The pile: folders keep landing; sightlines to the laptop, phone and firewall stay clear.
  const sightTargets = [V(0.05, TOP + 0.28, -0.2), V(0.4, TOP + 0.01, 0.3), V(0.7, TOP + 0.03, 0.255)];
  const blockers = [];
  for (const k of ['brief', 'brief2', 'final']) for (const ab of (SHOTS[k].m ? ['a', 'm'] : ['a', 'b'])) for (const to of sightTargets) blockers.push({ from: shotKey(SHOTS[k], ab, camera)[0], to });
  const pile = createPile({ scene, TOP, small, reduced, blockers });
  let activeScene = 'brief';

  // The bookshelf (film_script_v4 §4): the owner's five labelled spines on the eye-level shelf, everything else
  // unlabelled binders and archive boxes. One atlas, one instanced mesh; only the spine face carries the atlas.
  const SPINE_CELLS = 16, CW = 160, CH = 640;
  const LABELLED = [
    { t: ['NIST SP 800-30', 'Rev. 1'], body: '#f1efe9', ink: '#1b1b1f', w: 0.075, h: 0.315, tabs: true },
    { t: ['NIST SP 800-53', 'Rev. 5'], body: '#f1efe9', ink: '#1b1b1f', w: 0.075, h: 0.315 },
    { t: ['NIST SP 800-61', 'Rev. 3'], body: '#e9ebee', ink: '#1b1b1f', w: 0.06, h: 0.315 },
    { t: ['ISO/IEC 27001', '2022'], body: '#2d3e55', ink: '#f2f2f2', w: 0.06, h: 0.315 },
    { t: ["BLACK'S LAW", 'DICTIONARY'], body: '#4a1414', ink: '#d9b45a', w: 0.085, h: 0.262, book: true },
  ];
  const PLAIN = [['#141416', 'b'], ['#1f2d4a', 'b'], ['#5d5f63', 'b'], ['#5a1d22', 'b'], ['#d9d6cf', 'b'], ['#9a7a52', 'x'], ['#e6e1d6', 'x'], ['#22382c', 'b']];
  const spineAtlas = kTex(SPINE_CELLS * CW, CH, (g) => {
    PLAIN.forEach(([col, kind], i) => {
      const x = i * CW; g.fillStyle = col; g.fillRect(x, 0, CW, CH);
      g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x + 6, 0, 3, CH); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + CW - 8, 0, 8, CH);
      if (kind === 'b') {   // lever-arch binder: blank label pocket, finger hole
        g.fillStyle = 'rgba(245,243,238,.92)'; g.fillRect(x + 30, 90, CW - 60, 300); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; g.strokeRect(x + 30, 90, CW - 60, 300);
        g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(x + CW / 2, 500, 26, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x + CW / 2, 500, 30, 0, 7); g.stroke();
      } else {               // archive box end: hand hole, blank label
        g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.ellipse(x + CW / 2, 110, 44, 16, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(250,248,242,.9)'; g.fillRect(x + 26, 300, CW - 52, 150);
      }
    });
    LABELLED.forEach((L, j) => {
      const x = (8 + j) * CW; g.fillStyle = L.body; g.fillRect(x, 0, CW, CH);
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + CW - 8, 0, 8, CH); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 4, 0, 3, CH);
      if (L.book) { g.fillStyle = L.ink; for (const y of [40, 52, CH - 60, CH - 48]) g.fillRect(x + 10, y, CW - 20, 5); }
      else { g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x + CW / 2, CH - 90, 24, 0, 7); g.fill(); }
      // Spine text runs top to bottom, as on English-language spines.
      g.save(); g.translate(x + CW / 2, L.book ? 90 : 60); g.rotate(Math.PI / 2); g.fillStyle = L.ink; g.textBaseline = 'middle';
      g.font = `${L.book ? '700 38px Georgia, serif' : `600 40px "Helvetica Neue", Arial, sans-serif`}`; g.fillText(L.t[0], 0, -22);
      g.font = `${L.book ? '700 38px Georgia, serif' : `400 36px "Helvetica Neue", Arial, sans-serif`}`; g.fillText(L.t[1], 0, 26);
      g.restore();
    });
  });
  spineAtlas.anisotropy = 8;
  function fillShelf(o) {
    const bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(new THREE.Vector3());
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    { const uv = geo.attributes.uv; for (let f = 0; f < 6; f++) if (f !== 4) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, 0.015, 0.97); }   // only +z (spine) is textured
    const N = 110, off = new Float32Array(N);
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(off, 1));
    const mat = new THREE.MeshStandardMaterial({ map: spineAtlas, roughness: 0.7 });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aCell) / ${SPINE_CELLS}.0, vMapUv.y);`); };
    const im = new THREE.InstancedMesh(geo, mat, N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let i = 0;
    // Find the real shelf boards: cast rays straight down through the model, keep upward-facing hits.
    o.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(), cz = (bb.min.z + bb.max.z) / 2, ys = [];
    for (const fx of [0.3, 0.5, 0.7]) {
      rc.set(V(bb.min.x + sz.x * fx, bb.max.y + 0.2, cz), V(0, -1, 0));
      for (const h of rc.intersectObject(o, true)) {
        if (!h.face) continue;
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (n.y > 0.7) ys.push(h.point.y);
      }
    }
    ys.sort((a, b) => a - b);
    const boards = [];
    for (const y of ys) if (!boards.length || y - boards[boards.length - 1] > 0.05) boards.push(y);
    const levels = boards.map((y, k) => ({ y, gap: (boards[k + 1] ?? bb.max.y) - y })).filter((l) => l.gap > 0.22 && l.y < bb.max.y - 0.05);
    const eye = levels.reduce((b, l) => (Math.abs(l.y - 0.95) < Math.abs(b.y - 0.95) ? l : b), levels[0] || { y: 0 });
    const depth = Math.min(0.27, sz.z * 0.8), zc = bb.max.z - 0.02 - depth / 2;
    const put = (x, y, w, h, d, cell, z = zc) => { if (i >= N) return; m4.compose(V(x + w / 2, y + 0.001, z), q, V(w - 0.003, h, d)); im.setMatrixAt(i, m4); off[i++] = cell; };
    for (const L of levels) {
      let x = bb.min.x + 0.07;
      if (L === eye) {
        // The labelled run stands at the right-hand end, clear of the text panel on the left of frame.
        const run = LABELLED.reduce((a, b) => a + b.w + 0.002, 0), xr = bb.max.x - 0.07 - run;
        let xe = bb.min.x + 0.07;
        while (xe < xr - 0.09) { const w = rand() < 0.5 ? 0.075 : 0.05; put(xe, L.y, w, Math.min(L.gap - 0.03, 0.315), depth, [0, 1, 2, 3, 4, 7][(rand() * 6) | 0]); xe += w + 0.002; }
        x = xr; shelfInfo = { lx0: xr, lx1: xr + run };
        LABELLED.forEach((b, j) => {
          const h = Math.min(L.gap - 0.03, b.h);
          put(x, L.y, b.w, h, b.book ? 0.2 : depth, 8 + j, b.book ? bb.max.z - 0.02 - 0.1 : zc);
          // The tabbed binder: index tabs peek out above the top edge, behind the spine.
          if (b.tabs) [1, 3, 4, 0].forEach((c, k) => put(x + 0.012 + k * 0.012, L.y + h - 0.012, 0.012, 0.022, 0.03, c, zc - depth / 2 + 0.05 + k * 0.05));
          x += b.w + 0.002;
        });
        continue;
      }
      while (x < bb.max.x - 0.1 && i < N - 6) {
        const box = rand() < 0.3, w = box ? 0.25 : rand() < 0.5 ? 0.075 : 0.05;
        if (x + w > bb.max.x - 0.06) break;
        const h = Math.min(L.gap - 0.03, box ? 0.255 : 0.315);
        const cell = box ? (rand() < 0.6 ? 5 : 6) : [0, 1, 2, 3, 4, 7][(rand() * 6) | 0];
        put(x, L.y, w, h, box ? Math.min(0.37, depth) : depth, cell);
        x += w + (rand() < 0.12 ? 0.06 : 0.002);
      }
    }
    im.count = i; im.instanceMatrix.needsUpdate = true; geo.attributes.aCell.needsUpdate = true;
    im.castShadow = im.receiveShadow = true; scene.add(im);
    Object.assign(shelfInfo || (shelfInfo = {}), { x0: bb.min.x, x1: bb.max.x, eyeY: eye.y, z: bb.max.z });
    shelfAt.info = shelfInfo;
  }
  let shelfInfo = null;
  const fax = createFax(scene, { small, reduced, blocked: [[-0.52, 0.72, -0.18, 0.98]] });   // the floor stack of folders
  const corridor = { ready: false, setEnd() {}, rest() {} };   // v4 cuts from the city straight to his display

  // ---------- Laptop screen ----------
  const scr = document.createElement('canvas'); scr.width = 1024; scr.height = 640;
  const sg = scr.getContext('2d');
  const screenTex = new THREE.CanvasTexture(scr); screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  let screenMode = 'idle', lastScreenDraw = -1, laptopScreen = null, pullTex = null, fadeFrom = null;
  drawScreen(sg, 1024, 640, 'idle', 0); screenTex.needsUpdate = true;

  // ---------- Models (CC0, Poly Haven) ----------
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
  const place = [
    ['wooden_table_02', [0, 0, 0], 0, [1.6, 1, 1.3]],
    ['classic_laptop', [0.05, TOP, 0.02], 0, 1],
    ['desk_lamp_arm_01', [-0.62, TOP, -0.2], 0.9, 1],
    ['book_encyclopedia_set_01', [0.32, TOP, -0.36], -0.08, 1],
    ['binder_notebook', [-0.42, TOP, 0.2], 0.35, 1],
    ['office_notepads', [-0.08, TOP, 0.33], 0.1, 0.32],
    ['vintage_stapler', [-0.12, TOP, -0.3], 1.1, 1],
    ['modern_arm_chair_01', [0.02, 0, 0.92], Math.PI, 1],
    ['wooden_bookshelf_worn', [-2.45, 0, WALL + 0.3], 0, 1],
    ['potted_plant_02', [2.45, 0, WALL + 0.5], 0.4, 1],
  ];
  let bulbMesh = null, laptopObj = null;
  const ready = Promise.all(place.map(([name, p, ry, sc]) => new Promise((resolve) => {
    gl.load(`models/${name}.glb`, (g) => {
      const o = g.scene; o.position.set(...p); o.rotation.y = ry;
      if (Array.isArray(sc)) o.scale.set(...sc); else o.scale.setScalar(sc);
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        // The lamp's bulb glows, it does not blaze: the shade's inside carries the light.
        if (m.material && m.material.name === 'desk_lamp_arm_01_light') { m.material = m.material.clone(); m.material.emissiveIntensity = 0.5; m.castShadow = false; bulbMesh = m; }
        if (m.name === 'classic_laptop_screen' || (m.material && m.material.name === 'classic_laptop_screen')) {
          // The source mesh ships without UVs: project them from its flat XY extent.
          const g = m.geometry, pos = g.attributes.position; g.computeBoundingBox();
          const bb = g.boundingBox, w = bb.max.x - bb.min.x || 1, h = bb.max.y - bb.min.y || 1;
          const uv = new Float32Array(pos.count * 2);
          for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - bb.min.x) / w; uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / h; }
          g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          m.material = screenMat; m.castShadow = false; laptopScreen = m;
        }
      });
      if (name === 'wooden_table_02') tempDesk.visible = false;
      if (name === 'classic_laptop') laptopObj = o;
      if (name === 'wooden_bookshelf_worn') fillShelf(o);
      scene.add(o); resolve();
    }, undefined, () => resolve());
  })));
  // A hardware security key in the laptop's right-hand port: an 18 x 45 x 3.3 mm black body standing ~33 mm proud, with a
  // 6 mm ring hole at its end. Its split ring (25 mm, steel) and a 20 mm brass disc tag lie flat on the desk beside it.
  ready.then(() => {
    if (!laptopObj) return;
    laptopObj.updateMatrixWorld(true);
    // Find the base's right-hand face by casting at port height from the right, a little behind mid-depth.
    const y0 = TOP + 0.022, z0 = -0.03, hit = new THREE.Raycaster(V(0.9, y0, z0), V(-1, 0, 0)).intersectObject(laptopObj, true)[0];
    if (!hit) return;
    const x0 = hit.point.x, desk = TOP - y0;
    const kg = new THREE.Group(); kg.position.set(x0, y0, z0); scene.add(kg);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.0033, 0.018), new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.45 })); body.position.x = 0.0165; body.castShadow = true; kg.add(body);
    const plug = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0045, 0.012), new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.25, metalness: 1 })); plug.position.x = -0.004; kg.add(plug);
    const touch = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 20), new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.3, metalness: 1 })); touch.rotation.x = -Math.PI / 2; touch.position.set(0.014, 0.0017, 0); kg.add(touch);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.003, 16), new THREE.MeshBasicMaterial({ color: 0x050505 })); hole.rotation.x = -Math.PI / 2; hole.position.set(0.027, 0.00168, 0); kg.add(hole);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 1 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.35, metalness: 1 });
    // The split ring is threaded through the key's hole and leans down to the desk (26 deg from vertical, so its 23.8 mm
    // fits the 22 mm drop); the brass tag hangs on its lowest point and lies flat on the desk, 4 mm under the wire.
    const R = 0.0119, H = V(0.028, 0, 0), phi = Math.acos((-desk - 0.0006) / (2 * R)), dn = V(0, -Math.cos(phi), Math.sin(phi));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.0006, 8, 40), steel);
    ring.rotation.x = -phi; ring.position.copy(H).addScaledVector(dn, R); ring.castShadow = true; kg.add(ring);
    const B = H.clone().addScaledVector(dn, 2 * R);
    const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.0008, 32), brass);
    tag.position.set(B.x + 0.001, desk + 0.0005, B.z + 0.006); tag.rotation.set(0.035, 0.4, 0); tag.castShadow = true; kg.add(tag);
  });
  // Phones, final middle key: the laptop's prompt fills the band (caps about 8 px), not the board behind it.
  ready.then(() => {
    if (!laptopScreen) return;
    laptopScreen.updateWorldMatrix(true, false);
    const bb = new THREE.Box3().setFromObject(laptopScreen), sz = bb.getSize(new THREE.Vector3()), cc = bb.getCenter(new THREE.Vector3());
    const deskM = SHOTS.final.m, t = V(bb.min.x + sz.x * 0.5, bb.max.y - sz.y * 0.78, cc.z + sz.z * 0.15);
    SHOTS.final.m = (c) => (c.aspect < 0.8 ? phoneAt(c, t, V(0, 0.3, 1), sz.x * 1.06) : deskM);
  });
  // The light sits in the shade, at the bulb, so the arm is never in front of it.
  ready.then(() => {
    if (!bulbMesh) return;
    scene.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(bulbMesh).getCenter(new THREE.Vector3());
    const dir = lamp.target.position.clone().sub(c).normalize();
    lamp.position.copy(c).addScaledVector(dir, 0.035); bulb.position.copy(c).addScaledVector(dir, 0.02);
    lamp.shadow.camera.near = 0.02; lamp.shadow.camera.updateProjectionMatrix();
  });

  // ---------- Post-processing: MSAA, bloom on true highlights only, AgX, then grain and a soft vignette ----------
  const buf = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(buf.x, buf.y, { type: THREE.HalfFloatType, samples: small ? 0 : 4 }));
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  const renderPass = new RenderPass(scene, camera); composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.2, 0.95);
  composer.addPass(bloom);
  let bokeh = null;
  if (!small && !reduced) { bokeh = new BokehPass(scene, camera, { focus: 1.5, aperture: 0.0016, maxblur: 0.006 }); composer.addPass(bokeh); }
  composer.addPass(new OutputPass());
  const grain = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSeed: { value: 0 }, uGrain: { value: reduced ? 0 : 0.012 }, uVig: { value: 0.1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float uSeed, uGrain, uVig; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); } void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb += (h(gl_FragCoord.xy) - 0.5) * uGrain * 2.0 * (0.4 + l); vec2 d = vUv - 0.5; c.rgb *= 1.0 - uVig * smoothstep(0.2, 0.8, length(d) * 1.25); gl_FragColor = c; }',
  });
  composer.addPass(grain);
  let grainT = 0;
  // Which scene and camera the passes draw: the office, the opening's TV or tower, or a case world.
  function use(sc, cam) { renderPass.scene = sc; renderPass.camera = cam; if (bokeh) { bokeh.scene = sc; bokeh.camera = cam; } }
  const render =() => { const k = Math.floor(performance.now() / 41.7); if (k !== grainT) { grainT = k; grain.uniforms.uSeed.value = (k % 97) * 1.37; } composer.render(); };

  // ---------- Direction ----------
  const camBase = camera.position.clone();
  const target = { pos: camera.position.clone(), look: look.clone(), spot: V(0, 1.55, bz), str: 0, screen: 'idle', fov: camera.fov };
  const spotFor = (k) => (k === 'all' ? V(0, 1.55, bz) : NODES[k]);
  let lastLocal = 0, lastBand = null;
  function setScroll(sceneName, localP, _map, band) {
    activeScene = sceneName; lastLocal = localP;
    if (dive) return;
    const s = SHOTS[sceneName] || SHOTS.brief, P = clamp01(localP), lens = { fov: baseFov, aspect: innerWidth / innerHeight, band: band || lastBand };
    if (band) lastBand = band;
    // Case keys run a -> m -> b; others a -> b. Key a holds still for the section's first 6%; mIn, if set, is where m is reached (held to mAt).
    let A = shotKey(s, 'a', lens), B = shotKey(s, 'b', lens), e = smooth(P);
    if (s.m) { const M = shotKey(s, 'm', lens), h = s.mAt || 0.5, hi = s.mIn || h; if (P < h) { B = M; e = smooth(Math.min(1, Math.max(0, P - 0.06) / (hi - 0.06))); } else { A = M; e = smooth((P - h) / (1 - h)); } }
    target.pos.lerpVectors(A[0], B[0], e);
    target.look.lerpVectors(A[1], B[1], e);
    // Portrait phones: panels sit at the bottom, so lift the subject into the upper half (board keys fit for it).
    if (small && typeof s.a !== 'function') target.look.y -= target.pos.distanceTo(target.look) * 0.22;
    // Shadows that cannot change in this key are not re-rendered: the desk lamp in board keys, the track spot elsewhere.
    lamp.shadow.autoUpdate = !s.board; if (!s.board) lamp.shadow.needsUpdate = true;
    boardSpot.shadow.autoUpdate = !!s.board || s.spot === 'all';
    target.spot.copy(spotFor(s.spot));
    const prev = SHOTS[SCENES[Math.max(0, SCENES.indexOf(sceneName) - 1)]].str;
    target.str = THREE.MathUtils.lerp(Math.min(prev, s.str), s.str, clamp01(localP * 1.6));
    target.screen = s.screen;
    boardSpot.angle = s.spot === 'all' ? 0.75 : 0.42;
  }

  const clock = new THREE.Clock();
  let t = 0, running = false, raf = 0;
  function frame(dt, camHeld = false) {
    const k = 1 - Math.exp(-dt * 2.2);
    if (tween) { stepTween(); camHeld = true; } else if (dive) camHeld = true;
    if (!camHeld) {
      camBase.lerp(target.pos, k); look.lerp(target.look, k);
      const amp = reduced ? 0 : (camBase.z < -0.3 ? 0.005 : 0.003);
      camera.position.set(camBase.x + wobble(t, amp), camBase.y + wobble(t + 7.1, amp * 0.8), camBase.z + wobble(t + 3.3, amp * 0.5)); camera.lookAt(look);
      if (Math.abs(camera.fov - target.fov) > 0.01) { camera.fov += (target.fov - camera.fov) * k; camera.updateProjectionMatrix(); }
    }
    applyGrade();
    boardSpot.target.position.lerp(target.spot, k);
    strShown += (target.str - strShown) * Math.min(1, k * 1.4);
    strU.value = strShown;
    { const px = (2 * Math.abs(camera.position.z - bz) * Math.tan((camera.fov * Math.PI) / 360)) / innerHeight; strGrow.value = Math.max(0, 0.6 * px - 0.0007); }
    // Strings step back while the camera is on a photo, so the photo and its screen match exactly.
    strFade += ((dive ? 0 : 1) - strFade) * Math.min(1, dt * 14); strMat.opacity = strFade;
    if (bokeh) { bokeh.uniforms.focus.value = camera.position.distanceTo(look); bokeh.uniforms.aperture.value = 0.0016; }
    if (op && op.tex) op.tex.needsUpdate = true;
    fax.update(dt, camera, activeScene === 'final');
    if (target.screen !== screenMode || t - lastScreenDraw > (fadeFrom ? 0.03 : 0.14)) {
      screenMode = target.screen; lastScreenDraw = t;
      drawScreen(sg, 1024, 640, screenMode, t);
      if (fadeFrom) { const k = (performance.now() - fadeFrom.t0) / 800; if (k >= 1) fadeFrom = null; else { sg.globalAlpha = 1 - k; sg.drawImage(fadeFrom.c, 0, 0, 1024, 640); sg.globalAlpha = 1; } }
      screenTex.needsUpdate = true;
      drawMap(t); drawQueue(t);
      glow.color.setHex(0x9aa6b4);
    }
    glow.intensity = screenMode === 'idle' || screenMode === 'case' ? 0.18 : 0.12;   // a black terminal lights almost nothing
    for (let i = 0; i < dustN; i++) {
      const v = dustV[i]; let x = dustPos[i * 3] + v.x * dt * 6, y = dustPos[i * 3 + 1] + v.y * dt * 6, z = dustPos[i * 3 + 2] + v.z * dt * 6;
      if (y > TOP + 0.8 || y < TOP) y = TOP + 0.05 + rand() * 0.7;
      if (x < -0.7 || x > 0.9) x = -0.6 + rand() * 1.4;
      if (z < -0.5 || z > 0.5) z = -0.45 + rand() * 0.9;
      dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    }
    dustGeo.attributes.position.needsUpdate = true;
    for (const sp of steam) {
      const f = (sp.userData.k + (t * 0.03) / STEAM_H) % 1, y = STEAM0 + f * STEAM_H, sz = 0.02 + f * 0.04;
      sp.position.set(-0.36 + Math.sin(t * 0.9 + sp.userData.k * 11) * 0.006 * f + Math.sin(y * 31) * 0.004 * f, y, -0.06 + Math.cos(t * 0.7 + sp.userData.k * 7) * 0.004 * f);
      sp.scale.set(sz, sz, 1); sp.material.opacity = 0.05 * Math.min(1, f * 6) * (1 - f);
    }
    deskMon.update(t, 0.2); city.update(t);
    if (!dive) for (const ph of photos) ph.g.rotation.z = ph.rot + Math.sin(t * ph.f * Math.PI * 2 + ph.ph) * 0.0105;
    pile.update(t, activeScene, camera);
    const cyc = t % 5, ci = Math.floor(t / 5);
    if (ci !== phone.userData.ci) { phone.userData.ci = ci; pNote++; }
    const on = pNote >= 0 && cyc < 2.6;
    if (on !== phone.userData.on) { phone.userData.on = on; drawPhone(on); }
    pLight.intensity = on ? 0.25 : 0;
    phone.position.x = 0.4 + (on && cyc < 0.6 ? Math.sin(t * 90) * 0.0012 : 0);
    if (Math.floor(t * 12) !== fw.userData.f) { fw.userData.f = Math.floor(t * 12); for (const l of fwLeds) { const q = rand(); l.material.color.setHex(q < 0.08 ? 0xffb020 : q < 0.6 ? 0x25ff7a : 0x062a12); } }
    render();
  }
  // Adaptive resolution: if frames run long for a second, render fewer pixels rather than stutter.
  const DPR = [renderer.getPixelRatio(), Math.min(renderer.getPixelRatio(), 1.25), 1.0];
  let qLevel = 0, qAcc = 0, qN = 0;
  function quality(raw) {
    qAcc += raw; qN++;
    if (qN < 60) return;
    const avg = qAcc / qN; qAcc = 0; qN = 0;
    if (avg > 0.024 && qLevel < DPR.length - 1 && DPR[qLevel + 1] < renderer.getPixelRatio()) {
      qLevel++; renderer.setPixelRatio(DPR[qLevel]); composer.setPixelRatio(DPR[qLevel]);
      renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    }
  }
  function loop() { raf = requestAnimationFrame(loop); const raw = clock.getDelta(), dt = Math.min(raw, 0.05); t += dt; if (raw < 0.25) quality(raw); if (op) openingFrame(dt); else if (world) worldFrame(dt); else frame(dt); }
  function applyGrade() {}

  // ---------- Camera moves that must land exactly (dives, returns): eased, timed, no drift ----------
  let tween = null;
  function tweenTo(pos, lookAt, fov, up, dur, easeOut = false) {
    return new Promise((res) => { tween = { easeOut, t0: performance.now() / 1000, dur, p0: camera.position.clone(), p1: pos.clone(), l0: look.clone(), l1: lookAt.clone(), f0: camera.fov, f1: fov, u0: camera.up.clone(), u1: up.clone(), res }; start(); });
  }
  function stepTween() {
    const tw = tween, u = Math.min(1, (performance.now() / 1000 - tw.t0) / tw.dur);
    const e = tw.easeOut ? 1 - Math.pow(1 - u, 3) : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    camera.position.lerpVectors(tw.p0, tw.p1, e); look.lerpVectors(tw.l0, tw.l1, e);
    camera.up.lerpVectors(tw.u0, tw.u1, e).normalize(); camera.lookAt(look);
    camera.fov = tw.f0 + (tw.f1 - tw.f0) * e; camera.updateProjectionMatrix();
    if (u >= 1) { tween = null; camBase.copy(camera.position); tw.res(); }
  }

  // ---------- Case worlds (film_script_v3 §E1): photo -> the same image on a screen -> pull back ----------
  const getWorld = createWorlds(scene.environment, small, { envelope: envTex, clip: bulldogClip });
  const worldCam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.02, 600);
  let world = null, worldT = 0, dive = null, rewind = null;
  const baseFov = camera.fov;
  const EVID = { risk: 'gitlab-defense-in-depth-topology', packets: 'suricata-rules-loaded-log', signals: 'dsss-baseline-below-noise', privilege: 'nmap-syn-scan', regulatory: 'sealed' };
  // Crossfade layer: a snapshot of the last frame, faded out over 250 ms while the next one plays underneath.
  const xf = document.createElement('canvas'); xf.className = 'xfade'; xf.setAttribute('aria-hidden', 'true'); document.body.appendChild(xf);
  function snapshot() {
    render();
    xf.width = renderer.domElement.width; xf.height = renderer.domElement.height;
    xf.getContext('2d').drawImage(renderer.domElement, 0, 0);
    xf.style.transition = 'none'; xf.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => { xf.style.transition = 'opacity .25s linear'; xf.style.opacity = '0'; }));
  }
  // Square on to a card's evidence photo, close enough that its image area covers the frame (100 mm).
  // The sealed case: the same move onto the envelope's match window (film_script_v7 §4).
  function photoPose(key) {
    let c, w, hh, rot;
    if (EVID[key] === 'sealed') { sealedWin.updateWorldMatrix(true, false); c = sealedWin.getWorldPosition(new THREE.Vector3()); [w, hh] = sealedWin.userData.rect; rot = -0.006; }
    else {
      const rec = photos.find((p) => p.src === EVID[key]); if (!rec || !rec.img) return null;
      rec.g.rotation.z = rec.rot; rec.g.updateWorldMatrix(true, true);
      c = rec.img.getWorldPosition(new THREE.Vector3()); w = rec.w; hh = rec.h; rot = rec.rot;
    }
    const fov = fovFor(100, camera.aspect), v = (fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * camera.aspect);
    const d = Math.min(w / 2 / Math.tan(h), hh / 2 / Math.tan(v));
    return { pos: c.clone().add(V(0, 0, d)), look: c, fov, up: V(-Math.sin(rot), Math.cos(rot), 0) };
  }
  function setPose(p) { camera.position.copy(p.pos); camBase.copy(p.pos); look.copy(p.look); camera.up.copy(p.up); camera.lookAt(look); camera.fov = p.fov; camera.updateProjectionMatrix(); }
  function diveTo(key) {
    const pose = photoPose(key); if (!pose) return Promise.resolve();
    dive = key; target.spot.copy(NODES[key]); boardSpot.angle = 0.3;
    if (reduced) { setPose(pose); return Promise.resolve(); }
    return tweenTo(pose.pos, pose.look, pose.fov, pose.up, 0.9);
  }
  // Next room: from inside one world, back to its photo, across the board to the next photo.
  function hop(key) {
    if (!reduced) snapshot();
    world = null; use(scene, camera);
    const pose = photoPose(key); dive = key; if (!pose) return Promise.resolve();
    target.spot.copy(NODES[key]);
    if (reduced) { setPose(pose); return Promise.resolve(); }
    return tweenTo(pose.pos, pose.look, pose.fov, pose.up, 1.4);
  }
  function show(key) {
    if (!reduced) snapshot();
    world = getWorld(key); worldT = 0; rewind = null; world.reset?.();
    worldCam.aspect = innerWidth / innerHeight;
    const ev = world.ev(), fov = fovFor(50, worldCam.aspect), v = (fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * worldCam.aspect);
    const d = Math.min(ev.w / 2 / Math.tan(h), ev.h / 2 / Math.tan(v));
    const p0 = ev.c.clone().addScaledVector(ev.n, d).toArray(), l0 = ev.c.toArray();
    // On a portrait screen the panel sits over the lower third: aim a little low so the subject rides high.
    const low = worldCam.aspect < 1 ? 0.4 : 0;
    world.cam = rig([{ t: 0, pos: p0, look: l0, mm: 50 }, { t: 0.25, pos: p0, look: l0, mm: 50 }, ...world.pull.map((k) => ({ ...k, t: k.t + 0.25, look: [k.look[0], k.look[1] - low, k.look[2]] }))], 'dolly');
    if (reduced) worldT = world.cam.end;
    world.update(worldT, 0); world.cam.apply(worldCam, worldT, worldCam.aspect); use(world.scene, worldCam);
    if (reduced) render(); else start();
  }
  function worldFrame(dt) {
    worldT += dt; world.update(worldT, dt);
    let ct = Math.min(worldT, world.cam.end);
    if (rewind) {
      const u = Math.min(1, (performance.now() / 1000 - rewind.t0) / 1.0), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      ct = rewind.from * (1 - e);
      if (u >= 1 && !rewind.done) { rewind.done = true; rewind.res(); }
    }
    const lookAt = world.cam.apply(worldCam, ct, worldCam.aspect);
    if (bokeh) { bokeh.uniforms.focus.value = worldCam.position.distanceTo(world.focus?.(ct) || lookAt); const d = world.dof?.(ct); bokeh.uniforms.aperture.value = d ? d.aperture : 0.0016; bokeh.uniforms.maxblur.value = d ? d.maxblur : 0.006; }
    render();
  }
  // Out: the world camera pushes back into its screen, then the office reopens on the photo and pulls back.
  function exitWorld() {
    if (!world || reduced) return Promise.resolve();
    return new Promise((res) => { rewind = { t0: performance.now() / 1000, from: Math.min(worldT, world.cam.end), res }; });
  }
  function leave() {
    if (!reduced && world) snapshot();
    world = null; use(scene, camera);
    setScroll(activeScene, lastLocal);
    if (reduced) { dive = null; camera.up.set(0, 1, 0); camera.fov = baseFov; target.fov = baseFov; camera.updateProjectionMatrix(); snap(); return Promise.resolve(); }
    target.fov = baseFov; boardSpot.angle = 0.42;
    // The strings return once the camera is off the photo.
    return tweenTo(target.pos, target.look, baseFov, V(0, 1, 0), 1.2).then(() => { dive = null; });
  }

  // ---------- The opening (film_script_v3 §C): TV, tower, floor 22, the door, the laptop ----------
  let op = null, opening = null, warmed = null;
  // The pose that makes the laptop screen cover the film's desktop exactly: on the screen's own axes (flat panel,
  // local XY), its height spanning the height of the 1440x900 desktop as fitted to the window. Phones: width fit.
  function screenAxes() {
    laptopScreen.updateWorldMatrix(true, false);
    const gm = laptopScreen.geometry; if (!gm.boundingBox) gm.computeBoundingBox();
    const b = gm.boundingBox, P = (x, y) => V(x, y, 0).applyMatrix4(laptopScreen.matrixWorld);
    const a0 = P(b.min.x, b.min.y), ax = P(b.max.x, b.min.y), ay = P(b.min.x, b.max.y), c = P((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2);
    const n = new THREE.Vector3().subVectors(ax, a0).cross(new THREE.Vector3().subVectors(ay, a0)).normalize(); if (n.dot(V(0, 0.42, 1)) < 0) n.negate();
    return { c, n, w: ax.distanceTo(a0), h: ay.distanceTo(a0) };
  }
  function laptopCover() {
    const { c, n, w, h } = screenAxes(), fov = fovFor(50, camera.aspect), tv = Math.tan((fov * Math.PI) / 360), th = tv * camera.aspect;
    const frameH = 900 * Math.min(innerWidth / 1440, innerHeight / 900);
    const d = innerWidth < 600 ? w / 2 / th : h / 2 / (tv * frameH / innerHeight);
    return { pos: c.clone().addScaledVector(n, d), look: c };
  }
  function screenAspect() { if (!laptopScreen) return 1.6; const a = screenAxes(); return a.w / a.h; }
  // Warm-up while the headphones card is up: compile every shader, upload every texture, build the passes.
  function warm() {
    if (warmed) return warmed;
    warmed = ready.then(async () => {
      opening ||= createOpening({ env: scene.environment, small, renderer });
      // The city builds in slices; compile and warm only once it stands, so the first broadcast frames never stall.
      await Promise.race([opening.ready, new Promise((r) => setTimeout(r, 8000))]);
      if (laptopScreen) { const c = laptopCover(); corridor.setEnd(c.pos, c.look); }
      const a = innerWidth / innerHeight;
      // Compile against a render target: every frame draws through the post chain, whose shader variants
      // (linear output, no tone mapping) differ from those of a draw straight to the canvas.
      try { await Promise.all([compileRT(opening.tv.scene, opening.tv.cam), compileRT(opening.tower.scene, opening.tower.cam), compileRT(scene, camera),
        compileRT(opening.tv.scene, opening.tv.cam, null), compileRT(opening.tower.scene, opening.tower.cam, null)]); } catch { /* compile on first draw instead */ }   // the last two: straight to the canvas, for draws that skip the post chain
      const keep = { p: camera.position.clone(), f: camera.fov };
      for (const tt of [5, 14, 23.8, 30, 40]) { const r = opening.update(tt, a); use(r.scene, r.cam); render(); }
      camera.position.copy(keep.p); camera.fov = keep.f; camera.updateProjectionMatrix(); camera.lookAt(look);
      // Draw the office once through the chain too (shadow and depth passes included), at the first key and the handoff.
      use(scene, camera); render();
      const c0 = laptopScreen ? laptopCover() : null;
      if (c0) { camera.position.copy(c0.pos); camera.lookAt(c0.look); render(); }
      camera.position.copy(keep.p); camera.fov = keep.f; camera.updateProjectionMatrix(); camera.lookAt(look);
      // The five worlds too, in idle time while the card waits: nothing new compiles once the film runs.
      WORLD_ORDER.forEach((k, i) => setTimeout(() => { if (!op) prefetch(k); }, 200 + i * 700));
    }).catch(() => {});
    return warmed;
  }
  function compileRT(sc, cam, rt = warmRT) {
    // three compiles only what is visible. Things the film reveals later (alarm bays, his office light) are shown for the
    // synchronous part of the compile and hidden again at once; lights stay as they are, so the light count, and with it
    // every program key, matches what the frames will use.
    const shown = new Set(), dark = [];
    sc.traverse((o) => { if (!o.visible && !o.isLight) { o.visible = true; shown.add(o); } });
    sc.traverse((o) => { if (!o.isLight || !o.visible) return; for (let q = o.parent; q; q = q.parent) if (shown.has(q)) { o.visible = false; dark.push(o); break; } });
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt);
    try { return renderer.compileAsync(sc, cam); } finally { renderer.setRenderTarget(prev); shown.forEach((o) => { o.visible = false; }); dark.forEach((o) => { o.visible = true; }); }
  }
  function playOpening({ canvas, onOffice, onCue }) {
    return new Promise((resolve) => {
      warm().then(() => {
        if (!opening) { onOffice?.(); resolve(); return; }
        op = { t: 0, phase: 'tv', canvas, onOffice, onCue, resolve, tex: null, office: false };
        start();
      });
    });
  }
  // v4: the film is the broadcast and the city, then a hard cut to his laptop's display (the 2D desktop).
  function openingFrame(dt) {
    const t0 = op.t; op.t += dt; const tt = op.t;
    for (const [at, name] of CUES) if (at > t0 && at <= tt) op.onCue?.(name);
    if (tt < opening.END) {
      const r = opening.update(tt, innerWidth / innerHeight);
      use(r.scene, r.cam); renderer.toneMappingExposure = 1.0;
      if (bokeh) { bokeh.enabled = r.phase === 'tv'; bokeh.uniforms.focus.value = r.focus; bokeh.uniforms.maxblur.value = 0.004; }
      if (r.phase === 'ext' && op.phase === 'tv') op.phase = 'ext';
      render(); return;
    }
    endOpening();
  }
  function endOpening() {
    if (!op) return;
    const o = op; op = null;
    screenMat.map = pullTex || screenTex; screenMat.needsUpdate = true; o.tex?.dispose();
    corridor.rest(); use(scene, camera); renderer.toneMappingExposure = EXPO;
    if (bokeh) { bokeh.enabled = true; bokeh.uniforms.maxblur.value = 0.006; }
    camBase.copy(camera.position); target.fov = baseFov;
    if (!o.office) o.onOffice?.();
    stop(); o.resolve();
    // The 3D stage is hidden behind the terminal now: build the worlds during the storm, where a dropped
    // frame cannot be seen, not during the calm desktop that opens it.
    WORLD_ORDER.forEach((k, i) => setTimeout(() => prefetch(k), 2600 + i * 1500));
  }
  function cancelOpening() { if (!op) return; endOpening(); snap(); camera.fov = baseFov; camera.updateProjectionMatrix(); }
  const compiled = new Set(), warmRT = new THREE.WebGLRenderTarget(64, 36);
  function prefetch(key) {
    if (!EVID[key]) return;
    if (compiled.has(key)) return; compiled.add(key);
    // Build, compile and draw each world once, off screen and in idle time, so the dive never waits on it.
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    idle(() => {
      if (op) { compiled.delete(key); return; }   // the film started first: build after it, as scheduled in endOpening
      const w = getWorld(key);
      (renderer.compileAsync ? compileRT(w.scene, worldCam) : Promise.resolve()).catch(() => {}).then(() => idle(() => {
        if (world || op) return;
        const ev = w.ev(); worldCam.position.copy(ev.c).addScaledVector(ev.n, 1); worldCam.lookAt(ev.c); worldCam.updateMatrixWorld();
        w.update(0, 0); renderer.setRenderTarget(warmRT); renderer.render(w.scene, worldCam); renderer.setRenderTarget(null);
      }));
    }, { timeout: 2000 });
  }
  // Each visited case card gets a red-ink FILED stamp, already there when we pull back.
  const filed = new Set();
  function stamp(key) {
    if (filed.has(key)) return; filed.add(key);
    const c = cardMeshes.find((x) => x.key === key); if (!c) return;
    const img = c.mesh.material.map.image, g = img.getContext('2d');
    const k = img.width / 720;
    g.save(); g.translate(img.width * 0.8, img.height * (key === 'regulatory' ? 0.80 : 0.74)); g.rotate(-0.14); g.scale(k * 0.75, k * 0.75);
    g.globalAlpha = 0.85; g.strokeStyle = '#b3261e'; g.fillStyle = '#b3261e'; g.lineWidth = 6;
    g.strokeRect(-130, -46, 260, 92); g.font = '800 64px "IBM Plex Mono", Menlo, monospace'; g.textAlign = 'center'; g.fillText('FILED', 0, 23);
    g.restore(); c.mesh.material.map.needsUpdate = true;
    if (!running && !world) snap();
  }
  // Click on the board: which case card or evidence photo is under the pointer?
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitCards = cardMeshes.map((c) => c.mesh);
  function pick(x, y) {
    if (world || op) return null;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(hitCards, false)[0];
    if (h) return cardMeshes.find((c) => c.mesh === h.object).key;
    const hs = ray.intersectObjects(sealedHits.map((c) => c.mesh), false)[0];
    if (hs) return sealedHits.find((c) => c.mesh === hs.object).key;
    const pimgs = photos.filter((p) => p.img && Object.values(EVID).includes(p.src));
    const hp = ray.intersectObjects(pimgs.map((p) => p.img), false)[0];
    if (!hp) return null;
    const src = pimgs.find((p) => p.img === hp.object).src;
    return Object.keys(EVID).find((k) => EVID[k] === src) || null;
  }
  function snap() {
    camBase.copy(target.pos); camera.position.copy(target.pos); look.copy(target.look); camera.up.set(0, 1, 0); camera.lookAt(look);
    boardSpot.target.position.copy(target.spot); strShown = target.str;
    t = 1;
    // Reduced motion opens on the static office (the hero frame), not a film still.
    frame(0.016);
  }
  // Reverse handoff (film_script_v4 §3 C4): the final desktop on the laptop screen at cover distance, then a 5 s
  // ease-out pull-back (50 -> 28 mm) that ends on the first scroll key.
  // A beat before the handoff, under the verdict card: upload the replica and draw the office once from the
  // laptop-cover position, so the first frame of the pull-back draws warm.
  let prepped = null;
  function preparePull(canvas) {
    if (!laptopScreen || reduced || !canvas || op) return;
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; renderer.initTexture(tex); prepped = { canvas, tex };
    // The upload and the cover render go in separate frames, so neither stalls the verdict's fade.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (prepped?.tex !== tex || op) return;
      const keep = { p: camera.position.clone(), l: look.clone(), f: camera.fov }, c = laptopCover(), m = screenMat.map;
      screenMat.map = tex; camera.position.copy(c.pos); camera.lookAt(c.look); camera.fov = fovFor(50, camera.aspect); camera.updateProjectionMatrix();
      use(scene, camera); render();
      screenMat.map = m; camera.position.copy(keep.p); look.copy(keep.l); camera.fov = keep.f; camera.updateProjectionMatrix(); camera.lookAt(look);
    }));
  }
  function pullBack(canvas) {
    return ready.then(() => {
      if (!laptopScreen || reduced || !canvas || scrollY > innerHeight * 0.3) return;
      const tex = prepped?.canvas === canvas ? prepped.tex : new THREE.CanvasTexture(canvas); prepped = null; tex.colorSpace = THREE.SRGBColorSpace; pullTex = tex; screenMat.map = tex; screenMat.needsUpdate = true;
      const c = laptopCover();
      camera.position.copy(c.pos); look.copy(c.look); camera.up.set(0, 1, 0); camera.fov = fovFor(50, camera.aspect); camera.updateProjectionMatrix(); camera.lookAt(look);
      const [p1, l1] = shotKey(SHOTS.brief, 'a', camera);
      // The replica holds for the whole pull-back, then cross-fades (800 ms) into the post-incident pane.
      return tweenTo(p1, l1, baseFov, V(0, 1, 0), 5.0, true).then(() => { pullTex = null; fadeFrom = { c: canvas, t0: performance.now() }; screenMat.map = screenTex; screenMat.needsUpdate = true; tex.dispose(); });
    });
  }
  // Skip during the pull-back: the tween lands on its last frame now.
  function skipPull() { if (tween) tween.t0 = -1e9; }
  function start() { if (running || reduced) return; running = true; clock.getDelta(); loop(); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  ready.then(() => { if (reduced) snap(); });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    worldCam.aspect = innerWidth / innerHeight; worldCam.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); opening?.resize();
    if (reduced) { if (world) worldFrame(0); else snap(); }
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  return { setScroll, start, stop, snap, ready, diveTo, hop, show, leave, exitWorld, pick, prefetch, stamp, playOpening, cancelOpening, warm, pullBack, skipPull, preparePull, screenAspect };
}
