// Scene: the alley painting, the perspective tabletop, chalk grid, monster
// sprites and their layout. World units are the background image's pixels.

export const CREWS = [
  { id: 'slappers', name: 'Slappers', short: 'Slappers', chars: ['nib', 'scuff', 'bomba'], names: ['Nib', 'Scuff', 'Big Bomba'], ink: '#2FA8FF', bits: ['#2FA8FF', '#F6F1E4', '#FF4FA3', '#1A5FD1'] },
  { id: 'darned', name: 'The Darned', short: 'Darned', chars: ['lint', 'darnell', 'jumble'], names: ['Lint', 'Darnell', 'Big Jumble'], ink: '#F28C28', bits: ['#F6F1E4', '#F28C28', '#E8C547', '#CBB89A'] },
];
export const POSES = ['idle', 'gape', 'scared', 'dazed'];
// Where the mouth sits on each "gape" sprite, as fractions of its box.
const MOUTH = { nib: [0.5, 0.62], scuff: [0.52, 0.5], bomba: [0.5, 0.6], lint: [0.5, 0.6], darnell: [0.5, 0.42], jumble: [0.5, 0.67] };
// Exported sprite heights (px) per pose; idle heights are 250/310/370 by size.
const IDLE_PX = [250, 310, 370];
const META = {"slappers-nib":{"idle":250,"gape":252,"scared":250,"dazed":223},"slappers-scuff":{"idle":310,"gape":320,"scared":313,"dazed":278},"slappers-bomba":{"idle":370,"gape":374,"scared":367,"dazed":332},"darned-lint":{"idle":250,"gape":250,"scared":256,"dazed":232},"darned-darnell":{"idle":310,"gape":313,"scared":315,"dazed":305},"darned-jumble":{"idle":370,"gape":373,"scared":378,"dazed":369}};
// Display height of each size relative to the local cell width.
export const SIZE_H = [0.98, 1.28, 1.6];

// Tabletop corners in world px: far-left, far-right, near-right, near-left.
export const LAYOUTS = {
  land: {
    W: 1920, H: 1072, bg: 'assets/bg_landscape.webp',
    quad: [[552, 541], [1363, 543], [1686, 934], [252, 938]],
    grid: { u0: 0.265, u1: 0.735, v0: 0.06, v1: 0.95 },
    // crew slots: [crew][size] -> table (u,v) for the group's front piece
    crews: [
      [[0.135, 0.16], [0.13, 0.48], [0.115, 0.86]],
      [[0.865, 0.16], [0.87, 0.48], [0.885, 0.86]],
    ],
    spread: [0, 0.028], // offset between pieces of one group, in (u, v)
    radio: [1282, 512],
  },
  port: {
    W: 1072, H: 1920, bg: 'assets/bg_portrait.webp',
    quad: [[640, 941], [1052, 1066], [522, 1655], [38, 1336]],
    grid: { u0: 0.07, u1: 0.93, v0: 0.24, v1: 0.775 },
    crews: [
      [[0.8, 0.83], [0.5, 0.86], [0.2, 0.9]],   // near crew (bottom-left end)
      [[0.8, 0.06], [0.5, 0.075], [0.2, 0.09]], // far crew (top-right end)
    ],
    spread: [0.055, 0.012],
    radio: [858, 1003],
  },
};

// ---- Homography: unit square (u,v) -> quad, and back. -------------------
function homography(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  return [a, b, c, d, e, f, g, h, 1];
}
function invert3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}
function apply(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

export class Table {
  constructor(L) {
    this.L = L;
    this.H = homography(L.quad);
    this.Hi = invert3(this.H);
  }
  toWorld(u, v) { return apply(this.H, u, v); }
  toTable(x, y) { return apply(this.Hi, x, y); }
  // Width in world px of one table unit around (u,v): used for perspective scale.
  unitWidth(u, v) { const a = this.toWorld(u - 0.01, v), b = this.toWorld(u + 0.01, v); return Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02; }
  gridUV(i, fx = 0.5, fy = 0.5) {
    const { u0, u1, v0, v1 } = this.L.grid;
    const c = i % 3, r = Math.floor(i / 3);
    return [u0 + (u1 - u0) * (c + fx) / 3, v0 + (v1 - v0) * (r + fy) / 3];
  }
  cellCenter(i) { return this.toWorld(...this.gridUV(i)); }
  cellWidth(i) { const [u, v] = this.gridUV(i); const { u0, u1 } = this.L.grid; return this.unitWidth(u, v) * (u1 - u0) / 3; }
  cellPoly(i, inset = 0) {
    return [[inset, inset], [1 - inset, inset], [1 - inset, 1 - inset], [inset, 1 - inset]].map(([fx, fy]) => this.toWorld(...this.gridUV(i, fx, fy)));
  }
  cellAt(x, y) {
    const [u, v] = this.toTable(x, y);
    const { u0, u1, v0, v1 } = this.L.grid;
    const c = Math.floor((u - u0) / (u1 - u0) * 3), r = Math.floor((v - v0) / (v1 - v0) * 3);
    if (c < 0 || c > 2 || r < 0 || r > 2) return -1;
    return r * 3 + c;
  }
  pieceHeight(size, i) { return SIZE_H[size] * this.cellWidth(i); }
  heightAt(size, u, v) { const { u0, u1 } = this.L.grid; return SIZE_H[size] * this.unitWidth(u, v) * (u1 - u0) / 3; }
}

// ---- Chalk grid with line boil -------------------------------------------
const rnd = (a) => (Math.random() * 2 - 1) * a;
export function chalkPath(table, uvA, uvB, wob = 3.2) {
  const n = 9, pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const [x, y] = table.toWorld(uvA[0] + (uvB[0] - uvA[0]) * t, uvA[1] + (uvB[1] - uvA[1]) * t);
    pts.push([x + rnd(wob), y + rnd(wob)]);
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let k = 1; k < pts.length - 1; k++) {
    const mx = (pts[k][0] + pts[k + 1][0]) / 2, my = (pts[k][1] + pts[k + 1][1]) / 2;
    d += ` Q${pts[k][0].toFixed(1)} ${pts[k][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const l = pts[pts.length - 1];
  return d + ` L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
}

export function gridLines(table) {
  const { u0, u1, v0, v1 } = table.L.grid, out = [];
  const ext = 0.012;
  for (const f of [1 / 3, 2 / 3]) {
    const u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f;
    out.push([[u + rnd(0.004), v0 - ext], [u + rnd(0.004), v1 + ext]]);
    out.push([[u0 - ext * 0.6, v + rnd(0.004)], [u1 + ext * 0.6, v + rnd(0.004)]]);
  }
  return out;
}

// ---- Sprites -------------------------------------------------------------
export function spriteUrl(crew, size, pose) {
  return `assets/sprites/${CREWS[crew].id}-${CREWS[crew].chars[size]}-${pose}.webp`;
}
export function mouthOf(crew, size) { return MOUTH[CREWS[crew].chars[size]]; }

export function preload(onProgress) {
  const urls = [];
  for (let c = 0; c < 2; c++) for (let s = 0; s < 3; s++) for (const p of POSES) urls.push(spriteUrl(c, s, p));
  urls.push(LAYOUTS.land.bg, LAYOUTS.port.bg, 'assets/title.webp');
  let done = 0;
  return Promise.all(urls.map(u => new Promise(res => {
    const im = new Image(); im.decoding = 'async';
    im.onload = im.onerror = () => { done++; onProgress && onProgress(done / urls.length); res(); };
    im.src = u;
  })));
}

// A monster on the table. DOM: .pc (position, feet anchored) > .sq (squash,
// origin at the feet) > img. A shadow ellipse sits on the table below it.
export class Piece {
  constructor(layer, crew, size, idx) {
    this.crew = crew; this.size = size; this.idx = idx;
    this.where = -1; // -1 = with the crew, else cell index
    this.covered = false;
    this.pose = 'idle';
    const el = document.createElement('div');
    el.className = `pc crew${crew} s${size}`;
    el.innerHTML = `<div class="shd"></div><div class="sq"><div class="br"><img alt="" draggable="false"></div></div>`;
    this.el = el; this.sq = el.querySelector('.sq'); this.br = el.querySelector('.br'); this.img = el.querySelector('img'); this.shd = el.querySelector('.shd');
    this.img.src = spriteUrl(crew, size, 'idle');
    this.pose = '';
    this.setPose('idle');
    this.label = `${CREWS[crew].names[size]} (${['small', 'medium', 'large'][size]}, ${CREWS[crew].short})`;
    layer.appendChild(el);
    this.x = 0; this.y = 0; this.h = 100;
  }
  setPose(p) {
    if (this.pose === p) return;
    this.pose = p; this.img.src = spriteUrl(this.crew, this.size, p);
    const k = `${CREWS[this.crew].id}-${CREWS[this.crew].chars[this.size]}`;
    this.el.style.setProperty('--r', (META[k][p] / IDLE_PX[this.size]).toFixed(3));
  }
  // Size the sprite so its idle height is h world px.
  setHeight(h) {
    this.h = h;
    this.el.style.setProperty('--h', h.toFixed(1) + 'px');
  }
  place(x, y) { this.x = x; this.y = y; gsap.set(this.el, { x, y }); this.el.style.zIndex = Math.round(y); }
  // Bounding box of the drawn sprite in screen px.
  rect() { return this.img.getBoundingClientRect(); }
}
