import { newState, legalMoves, apply as applyMove, describe, TOP_OWNER, TOP_SIZE, LINES } from './rules.js';
import { chooseMove } from './ai.js';
import { CREWS, LAYOUTS, Table, Piece, preload, spriteUrl, mouthOf, chalkPath, gridLines } from './scene.js';
import { FX, stamp } from './fx.js';
import { initAudio, sfx, setMuted, isMuted } from './audio.js';

const $ = (s) => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Settings ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('gb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('gb.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const cfg = {
  humanCrew: store.get('crew', 0),
  level: store.get('level', 'medium'),
  speed: store.get('speed', reduced ? 2 : 1),
  muted: store.get('muted', false),
  mode: 'cpu',
};

// ---------- DOM ----------
const stage = $('#stage'), bg = $('#bg'), svg = $('#tablesvg'), piecesLayer = $('#pieces');
const fx = new FX($('#fxc'), stage, $('#splats'));
fx.reduced = reduced;

let layoutKey = null, L = null, table = null, k = 1, ox = 0, oy = 0;
let st = null, first = 0, scores = [0, 0], gameOn = false;
let busy = false, curTL = null, sel = null, drag = null, lastVariant = -1, moveCount = 0;
const P = [[[], [], []], [[], [], []]]; // all pieces by crew/size
let stacks = [], reserve = [];

for (let c = 0; c < 2; c++) for (let s = 0; s < 3; s++) for (let i = 0; i < 3; i++) P[c][s].push(new Piece(piecesLayer, c, s, i));
const allPieces = () => P.flat(2);
for (const p of allPieces()) { p.el.style.setProperty('--tilt', rand(-3, 3).toFixed(1) + 'deg'); p.el.style.setProperty('--b', rand(0.93, 1.06).toFixed(2)); }

// ---------- Layout ----------
function sideOf(c) { return cfg.mode === 'cpu' ? (c === cfg.humanCrew ? 0 : 1) : c; }
const SPREAD = { land: [[-0.04, 0.004], [0.04, 0.004]], port: [[0.03, 0.03], [-0.03, -0.022]] };

function crewUV(c, s, n) {
  const side = sideOf(c), base = L.crews[side][s], sp = SPREAD[layoutKey][side];
  return [base[0] + sp[0] * n, base[1] + sp[1] * n];
}
function crewPos(c, s, n) {
  const [u, v] = crewUV(c, s, n);
  const [x, y] = table.toWorld(u, v);
  return { x, y, h: table.heightAt(s, u, v) * (layoutKey === 'land' ? 0.8 : 0.94) };
}
function cellPos(i, s) { const [x, y] = table.cellCenter(i); return { x, y, h: table.pieceHeight(s, i) }; }

// The camera can crop a little off the sides on phones (the table corners
// are expendable) and punch in on captures.
const cam = { z: 1, cx: 0, cy: 0 };
function setCam() {
  stage.style.transform = `translate(${ox}px, ${oy}px) scale(${k}) translate(${cam.cx}px, ${cam.cy}px) scale(${cam.z}) translate(${-cam.cx}px, ${-cam.cy}px)`;
}
function fit() {
  const vw = innerWidth, vh = innerHeight;
  const crop = layoutKey === 'port' ? 56 : 0;
  k = Math.min(vw / (L.W - crop * 2), vh / L.H);
  ox = (vw - L.W * k) / 2;
  oy = layoutKey === 'port' ? vh - L.H * k : (vh - L.H * k) / 2;
  stage.style.width = L.W + 'px'; stage.style.height = L.H + 'px';
  setCam();
  fx.resize(L.W, L.H, k);
}
function punch(x, y, z = 1.07) {
  if (reduced) return;
  gsap.killTweensOf(cam);
  gsap.timeline({ onUpdate: setCam })
    .to(cam, { z, cx: x, cy: y, duration: 0.16, ease: 'power2.out', onUpdate: setCam })
    .to(cam, { z: 1, duration: 0.7, ease: 'power2.inOut', onUpdate: setCam }, '+=0.45');
}

function applyLayout(force) {
  const key = innerWidth / innerHeight < 1 ? 'port' : 'land';
  if (key === layoutKey && !force) { fit(); return; }
  if (curTL) curTL.progress(1);
  layoutKey = key; L = LAYOUTS[key]; table = new Table(L);
  bg.src = L.bg; $('#backdrop').style.backgroundImage = `url(${L.bg})`;
  svg.setAttribute('viewBox', `0 0 ${L.W} ${L.H}`); $('#topsvg').setAttribute('viewBox', `0 0 ${L.W} ${L.H}`);
  const rg = $('#radioGlow'); rg.style.left = L.radio[0] + 'px'; rg.style.top = L.radio[1] + 'px';
  const [tcx, tcy] = table.toWorld(0.5, 0.55), pool = $('#pool');
  pool.style.setProperty('--px', (tcx / L.W * 100).toFixed(1) + '%'); pool.style.setProperty('--py', (tcy / L.H * 100).toFixed(1) + '%');
  pool.style.setProperty('--pw', key === 'port' ? '62%' : '50%'); pool.style.setProperty('--ph', key === 'port' ? '30%' : '46%');
  $('#splats').innerHTML = ''; $('#winline').innerHTML = '';
  fit(); drawGrid(); layoutAll(); clearHints();
}

// Chalk grid, redrawn a few times a second for a hand-drawn line boil.
let gridDefs = [];
function drawGrid() {
  gridDefs = gridLines(table);
  boil();
}
function boil() {
  const g = $('#chalkGrid');
  g.innerHTML = gridDefs.map(([a, b]) => {
    const d = chalkPath(table, a, b, 2.6);
    return `<path class="chalkline ghost" d="${d}"/><path class="chalkline" d="${chalkPath(table, a, b, 2.2)}"/>`;
  }).join('');
}
if (!reduced) setInterval(() => { if (table && document.visibilityState === 'visible') boil(); }, 160);

function layoutAll() {
  for (const p of allPieces()) { p.el.classList.add('covered'); }
  if (!st) return;
  for (let c = 0; c < 2; c++) for (let s = 0; s < 3; s++) reserve[c][s].forEach((p, n) => {
    const q = crewPos(c, s, n); p.setHeight(q.h); p.place(q.x, q.y); p.where = -1; p.el.classList.remove('covered');
  });
  stacks.forEach((stk, i) => stk.forEach((p, j) => {
    const q = cellPos(i, p.size); p.setHeight(q.h); p.place(q.x, q.y); p.where = i;
    p.el.classList.toggle('covered', j !== stk.length - 1);
  }));
  refreshDim();
}

// ---------- Idle life ----------
function breathe(p) {
  if (p.breath) p.breath.kill();
  gsap.set(p.br, { scaleX: 1, scaleY: 1 });
  if (reduced) return;
  p.breath = gsap.to(p.br, {
    scaleY: 1.035, scaleX: 0.985, duration: rand(1.4, 2.3), yoyo: true, repeat: -1,
    ease: p.crew === 1 ? 'steps(5)' : 'sine.inOut', delay: rand(0, 1.5),
  });
}
allPieces().forEach(breathe);

function idleFidget() {
  if (busy || !gameOn || reduced || drag) return;
  const vis = allPieces().filter(p => !p.el.classList.contains('covered') && p !== (sel && sel.piece));
  if (!vis.length) return;
  const p = pick(vis), r = Math.random();
  if (r < 0.4) {
    gsap.timeline().to(p.sq, { y: -p.h * 0.12, scaleY: 1.08, scaleX: 0.94, duration: 0.14, ease: 'power2.out' })
      .to(p.sq, { y: 0, scaleY: 1, scaleX: 1, duration: 0.4, ease: 'bounce.out' });
  } else if (r < 0.65) {
    const prev = p.pose; p.setPose('scared');
    gsap.to(p.sq, { x: 3, duration: 0.05, yoyo: true, repeat: 7, onComplete: () => { gsap.set(p.sq, { x: 0 }); if (p.pose === 'scared') p.setPose(prev === 'scared' ? 'idle' : prev); } });
  } else {
    gsap.timeline().to(p.sq, { rotation: rand(-7, 7), duration: 0.18 }).to(p.sq, { rotation: 0, duration: 0.6, ease: 'elastic.out(1, 0.35)' });
  }
}
setInterval(idleFidget, 2600);

function refreshDim() {
  for (const p of allPieces()) p.el.classList.toggle('dim', gameOn && st && st.winner < 0 && p.where === -1 && p.crew !== st.turn);
}

// ---------- Radio DJ ----------
const DJ = {
  open: ['Two crews, one card table. Somebody\'s walking home light tonight.', 'Folding table\'s up behind the bodega. Put up or shut up.', 'Bulb\'s on in the alley. Crews, show your colours.'],
  eat: ['{a} went over {b}. Cold.', '{b} just got gone over.', '{a} ate {b}. No receipt.', 'Somebody tell {b}\'s mother.', '{a} put {b} in the black book.'],
  own: ['{a} sits on its own crew. Bold.', '{a} hides {b} under its coat.'],
  reveal: ['{b} crawls back out. Seeing stars.', 'Spat out. {b} is still breathing.'],
  threat: ['Two in a row for {c}. Somebody answer that.', '{c} are one move from the table.'],
  win: ['Table goes to {c}.', '{c} run the block tonight.', 'Fold it up. {c} own the alley.'],
  draw: ['Nobody budges. The table folds.'],
};
let djTimer = null, typeTimer = null;
function say(kind, vars = {}) {
  let line = pick(DJ[kind]).replace(/\{(\w)\}/g, (_, v) => vars[v] || '');
  line = line.charAt(0).toUpperCase() + line.slice(1);
  const el = $('#dj');
  clearTimeout(djTimer); clearInterval(typeTimer);
  el.textContent = ''; gsap.to(el, { opacity: 1, duration: 0.2 });
  sfx('static', 0, 0.2);
  gsap.fromTo('#radioGlow', { opacity: 0.9 }, { opacity: 0, duration: 1.8, ease: 'power2.out' });
  if (reduced) el.textContent = line;
  else { let i = 0; typeTimer = setInterval(() => { el.textContent = line.slice(0, ++i); if (i >= line.length) clearInterval(typeTimer); }, 22); }
  djTimer = setTimeout(() => gsap.to(el, { opacity: 0, duration: 0.6 }), 3800);
}
const nameOf = (p) => CREWS[p.crew].names[p.size];
const crewName = (c) => c === 1 ? 'the Darned' : 'the Slappers';

// ---------- HUD ----------
function setTurnSign() {
  const ts = $('#turnSign'), c = st.turn;
  ts.className = `card tape t${c}`;
  $('#turnFace').src = spriteUrl(c, 2, 'idle');
  let t;
  if (cfg.mode === 'cpu') t = c === cfg.humanCrew ? 'Your move' : 'Computer\'s thinking';
  else t = c === 0 ? 'Slappers\' move' : 'Darned\'s move';
  $('#turnText').textContent = t;
  gsap.fromTo(ts, { rotation: -6, scale: 1.08 }, { rotation: -2, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
}
function tally() {
  $('#score').textContent = `Slappers ${scores[0]}, Darned ${scores[1]}`;
}
function setSpeed(v) {
  cfg.speed = v; store.set('speed', v);
  gsap.globalTimeline.timeScale(v);
  document.querySelectorAll('[data-speed]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.speed === v)));
}
function setSound(muted) {
  cfg.muted = muted; store.set('muted', muted); setMuted(muted);
  $('#mSoundOn').setAttribute('aria-pressed', String(!muted));
  $('#mSoundOff').setAttribute('aria-pressed', String(muted));
}

// ---------- Hints & selection ----------
function clearHints() {
  $('#hints').innerHTML = '';
  for (const p of allPieces()) if (p.pose === 'scared' && !busy) p.setPose('idle');
}
function movesFor(s) {
  return legalMoves(st).filter(m => s.from >= 0 ? m.from === s.from : (m.from < 0 && m.size === s.size));
}
function showHints() {
  clearHints();
  if (!sel) return;
  const ms = movesFor(sel);
  $('#hints').innerHTML = ms.map(m => {
    const top = stacks[m.to][stacks[m.to].length - 1];
    const eat = top && top.crew !== st.turn;
    if (eat) top.setPose('scared');
    const pts = table.cellPoly(m.to, 0.1).map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    return `<polygon class="hint${eat ? ' eat' : ''}" points="${pts}"/>`;
  }).join('');
}
function select(s) {
  deselect();
  sel = s;
  const p = s.piece;
  if (p.breath) p.breath.pause();
  const hungry = movesFor(s).some(m => stacks[m.to].length && stacks[m.to][stacks[m.to].length - 1].crew !== p.crew);
  if (hungry) p.setPose('gape');
  sfx('squeak', 0, 1 + (2 - p.size) * 0.18);
  p.el.style.zIndex = 3000;
  sel.bob = gsap.timeline()
    .to(p.sq, { y: -p.h * 0.16, scaleY: 1.06, scaleX: 0.95, duration: 0.16, ease: 'back.out(3)' })
    .to(p.sq, { y: -p.h * 0.1, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  gsap.to(p.shd, { scale: 0.75, opacity: 0.6, duration: 0.2 });
  showHints();
}
function deselect() {
  if (!sel) return;
  const p = sel.piece;
  sel.bob && sel.bob.kill();
  gsap.to(p.sq, { y: 0, x: 0, scaleX: 1, scaleY: 1, duration: 0.3, ease: 'bounce.out' });
  gsap.to(p.shd, { scale: 1, opacity: 1, duration: 0.2 });
  p.el.style.zIndex = Math.round(p.y);
  if (p.pose === 'gape') p.setPose('idle');
  if (p.breath) p.breath.resume();
  sel = null; clearHints();
}
function nope(p) {
  sfx('nope');
  if (p) gsap.timeline().to(p.sq, { rotation: 8, duration: 0.06 }).to(p.sq, { rotation: -8, duration: 0.08, yoyo: true, repeat: 3 }).to(p.sq, { rotation: 0, duration: 0.1 });
}

// ---------- Input ----------
function worldOf(e) { return [(e.clientX - ox) / k, (e.clientY - oy) / k]; }
function pieceAt(e) {
  let best = null, bz = -1;
  for (const p of allPieces()) {
    if (p.el.classList.contains('covered')) continue;
    const r = p.rect();
    // Trim the transparent margins a little.
    const ix = r.width * 0.12, iy = r.height * 0.08;
    if (e.clientX > r.left + ix && e.clientX < r.right - ix && e.clientY > r.top + iy && e.clientY < r.bottom) {
      const z = +p.el.style.zIndex || 0; if (z > bz) { bz = z; best = p; }
    }
  }
  return best;
}
const humanTurn = () => gameOn && st.winner < 0 && (cfg.mode === 'local' || st.turn === cfg.humanCrew);

function onDown(e) {
  if (e.button > 0) return;
  initAudio();
  if (!gameOn) return;
  if (busy) { if (curTL) curTL.timeScale(4); return; }
  if (!humanTurn()) return;
  const [wx, wy] = worldOf(e);
  const p = pieceAt(e);
  let cell = p && p.where >= 0 ? p.where : (p ? -2 : table.cellAt(wx, wy));

  if (p && p.where === -1) {
    if (p.crew !== st.turn) { nope(p); return; }
    const front = reserve[p.crew][p.size][0];
    if (sel && sel.from < 0 && sel.size === p.size) { deselect(); return; }
    select({ from: -1, size: p.size, piece: front });
    drag = { x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
    return;
  }
  if (cell >= 0) {
    if (sel) {
      const m = movesFor(sel).find(mm => mm.to === cell);
      if (m) { doMove(m, sel.piece); return; }
    }
    const top = stacks[cell][stacks[cell].length - 1];
    if (top && top.crew === st.turn) {
      if (sel && sel.from === cell) { deselect(); return; }
      if (legalMoves(st).some(m => m.from === cell)) {
        select({ from: cell, size: top.size, piece: top });
        drag = { x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
      } else nope(top);
      return;
    }
    if (sel) { nope(sel.piece); return; }
    if (top) nope(top);
    return;
  }
  deselect();
}
function onMove(e) {
  if (!drag || !sel || e.pointerId !== drag.id) return;
  if (!drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 10) {
    drag.on = true; sel.bob && sel.bob.kill();
    gsap.to(sel.piece.sq, { y: 0, duration: 0.1 });
  }
  if (drag.on) {
    const [wx, wy] = worldOf(e), p = sel.piece;
    gsap.to(p.el, { x: wx, y: wy + p.h * 0.35, duration: 0.08, overwrite: 'auto' });
    p.el.style.zIndex = 4500;
  }
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.on || !sel) return;
  const [wx, wy] = worldOf(e);
  const cell = table.cellAt(wx, wy + sel.piece.h * 0.35);
  const m = cell >= 0 && movesFor(sel).find(mm => mm.to === cell);
  if (m) { doMove(m, sel.piece, true); return; }
  const p = sel.piece;
  const home = p.where >= 0 ? cellPos(p.where, p.size) : crewPos(p.crew, p.size, 0);
  gsap.to(p.el, { x: home.x, y: home.y, duration: 0.35, ease: 'elastic.out(1, 0.5)' });
  nope(p); deselect();
}
const vp = $('#viewport');
vp.addEventListener('pointerdown', onDown);
addEventListener('pointermove', onMove);
addEventListener('pointerup', onUp);
addEventListener('pointercancel', onUp);
vp.addEventListener('contextmenu', e => e.preventDefault());

// ---------- Moves & choreography ----------
function hop(tl, p, to, { arc = 1, at = '>', pose = null, onAir = null } = {}) {
  const from = { x: +gsap.getProperty(p.el, 'x'), y: +gsap.getProperty(p.el, 'y') };
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const D = Math.min(0.62, 0.3 + dist / 2600);
  const peak = Math.min(from.y, to.y) - (90 + dist * 0.22) * arc;
  tl.addLabel('crouch', at)
    .to(p.sq, { y: 0, scaleY: 0.78, scaleX: 1.16, rotation: 0, duration: 0.12, ease: 'power2.out' }, 'crouch')
    .add(() => { p.el.style.zIndex = 4600; if (pose) p.setPose(pose); sfx('whoosh'); if (onAir) onAir(); })
    .addLabel('air')
    .to(p.sq, { scaleY: 1.16, scaleX: 0.88, duration: 0.14, ease: 'power2.out' }, 'air')
    .to(p.shd, { scale: 0.5, opacity: 0.4, duration: D * 0.5 }, 'air')
    .to(p.el, { x: to.x, duration: D, ease: 'power1.inOut' }, 'air')
    .to(p.el, { '--h': to.h + 'px', duration: D, ease: 'none' }, 'air')
    .to(p.el, { y: peak, duration: D * 0.5, ease: 'power2.out' }, 'air')
    .to(p.el, { y: to.y, duration: D * 0.5, ease: 'power2.in' }, `air+=${D * 0.5}`)
    .to(p.shd, { scale: 1, opacity: 1, duration: D * 0.5 }, `air+=${D * 0.5}`)
    .addLabel('land', `air+=${D}`);
  p.h = to.h; p.x = to.x; p.y = to.y;
  return tl;
}
function squashLand(tl, p, hard = 1, at = 'land') {
  return tl.to(p.sq, { scaleY: 1 - 0.28 * hard, scaleX: 1 + 0.3 * hard, rotation: 0, duration: 0.07, ease: 'power2.out' }, at)
    .to(p.sq, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.4)' });
}
function mouthWorld(p) {
  const [mx, my] = mouthOf(p.crew, p.size);
  const ih = p.h * (parseFloat(p.el.style.getPropertyValue('--r')) || 1);
  const iw = ih * (p.img.naturalWidth / p.img.naturalHeight || 0.8);
  return [p.x + (mx - 0.5) * iw, p.y - (1 - my) * ih];
}
function bitsFor(c) { return c === 1 ? { kind: 'fluff', cols: ['#f6f1e4', '#efe2c8', '#fff8ea'] } : { kind: 'shred', cols: ['#2fa8ff', '#f6f1e4', '#ff4fa3', '#a8e6ff'] }; }

function doMove(m, piece) {
  initAudio();
  const desc = describe(st, m);
  // Model: take the piece, find victim/revealed, apply rules.
  const c = st.turn;
  if (m.from < 0) reserve[c][m.size].shift(); else stacks[m.from].pop();
  const victim = stacks[m.to][stacks[m.to].length - 1] || null;
  const revealed = m.from >= 0 ? stacks[m.from][stacks[m.from].length - 1] || null : null;
  stacks[m.to].push(piece);
  piece.where = m.to;
  applyMove(st, m);
  moveCount++;

  // Visuals
  if (sel) { sel.bob && sel.bob.kill(); sel = null; }
  clearHints(); busy = true; refreshDim();
  if (piece.breath) piece.breath.pause();
  gsap.set(piece.sq, { y: 0, x: 0 });
  const tl = gsap.timeline({ onComplete: () => finishMove(desc, piece) });
  curTL = tl;
  const to = cellPos(m.to, piece.size);

  const onAir = revealed ? () => doReveal(revealed) : null;

  if (!victim) {
    hop(tl, piece, to, { onAir });
    tl.add(() => { sfx('thud', 0, 1 + piece.size * 0.3); fx.burst(to.x, to.y - 4, 'dust', ['rgba(230,215,180,.5)', 'rgba(180,160,130,.45)'], 8, -Math.PI / 2, Math.PI * 1.6, [80, 220]); fx.shake(0.1 + piece.size * 0.06); }, 'land');
    squashLand(tl, piece, 0.8 + piece.size * 0.15);
  } else if (victim.crew === piece.crew) {
    hop(tl, piece, to, { onAir });
    tl.add(() => { sfx('pop'); sfx('thud', 0.02, 1.4); hide(victim); say('own', { a: nameOf(piece), b: nameOf(victim) }); }, 'land');
    squashLand(tl, piece, 0.6);
  } else {
    let v; do { v = Math.floor(Math.random() * 3); } while (v === lastVariant && Math.random() < 0.85);
    if (window.__forceVariant != null) v = window.__forceVariant;
    lastVariant = v;
    [chomp, slam, sprayOver][v](tl, piece, victim, to, onAir);
    tl.add(() => say('eat', { a: nameOf(piece), b: nameOf(victim) }), '>-0.2');
  }
  // Crew shuffles forward to fill the gap (absolute times, alongside the jump).
  if (m.from < 0) reserve[c][m.size].forEach((q, n) => {
    const qp = crewPos(c, m.size, n);
    tl.to(q.el, { x: qp.x, y: qp.y, '--h': qp.h + 'px', duration: 0.35, ease: 'power2.inOut', onComplete: () => { q.place(qp.x, qp.y); q.setHeight(qp.h); } }, 0.3 + n * 0.06);
  });
  tl.add(() => { piece.setPose('idle'); piece.place(to.x, to.y); piece.setHeight(to.h); breathe(piece); });
}

function hide(p) {
  p.el.classList.add('covered'); p.el.classList.remove('painted');
  gsap.set(p.sq, { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 });
  gsap.set(p.el, { opacity: 1 });
  p.setPose('idle');
  const q = cellPos(p.where, p.size); p.place(q.x, q.y); p.setHeight(q.h);
}

function doReveal(r) {
  r.el.classList.remove('covered');
  r.setPose('dazed');
  const q = cellPos(r.where, r.size); r.place(q.x, q.y); r.setHeight(q.h);
  gsap.timeline()
    .fromTo(r.sq, { scaleY: 0.4, scaleX: 1.3 }, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1.2, 0.35)' })
    .to(r.sq, { rotation: 7, duration: 0.25, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 0.1)
    .to(r.sq, { rotation: 0, duration: 0.2 })
    .add(() => { if (r.pose === 'dazed' && st.winner < 0) r.setPose('idle'); }, '+=0.7');
  sfx('boing');
  setTimeout(() => say('reveal', { b: nameOf(r) }), 300);
}

// Variant 1: classic chomp. Mouth open in the air, victim sucked in, chew, burp.
function chomp(tl, a, v, to, onAir) {
  tl.add(() => { v.setPose('scared'); gsap.to(v.sq, { x: 4, duration: 0.04, yoyo: true, repeat: 9 }); });
  hop(tl, a, to, { pose: 'gape', onAir });
  tl.add(() => {
    const [mx, my] = mouthWorld(a);
    v.el.style.zIndex = 4700;
    gsap.to(v.el, { x: mx, y: my + v.h * 0.25, duration: 0.16, ease: 'power3.in' });
    gsap.to(v.sq, { scale: 0.15, rotation: 260, duration: 0.16, ease: 'power3.in' });
    gsap.to(v.shd, { opacity: 0, duration: 0.1 });
  }, 'land-=0.12');
  tl.add(() => { hide(v); gsap.set(v.shd, { opacity: 1 }); sfx('chomp'); fx.shake(0.32); punch(to.x, to.y - a.h * 0.5); bigStamp(to.x, to.y - a.h * 1.1, 'CHOMP!', CREWS[a.crew].ink, -8, 1.1); }, 'land+=0.04')
    .to({}, { duration: 0.08 }) // hit-stop
    .to(a.sq, { scaleY: 0.86, scaleX: 1.14, duration: 0.08, yoyo: true, repeat: 3, ease: 'power1.inOut' })
    .add(() => { a.setPose('idle'); sfx('gulp'); })
    .to(a.sq, { scaleY: 1.12, scaleX: 0.92, duration: 0.12 })
    .add(() => {
      sfx('burp'); const [mx, my] = mouthWorld(a); const b = bitsFor(v.crew);
      fx.burst(mx, my, b.kind, b.cols, v.crew === 1 ? 10 : 22, -Math.PI / 2, Math.PI * 0.9, [200, 520]);
      if (v.crew === 1) fx.burst(mx, my, 'button', ['#c9b48d', '#9d8a66'], 1, -Math.PI / 2, 1.2, [400, 600]);
      fx.splat(to.x, to.y, table.cellWidth(v.where), CREWS[v.crew].ink);
    })
    .to(a.sq, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
}

// Variant 2: body slam from way up. Victim pancakes.
function slam(tl, a, v, to, onAir) {
  tl.add(() => { v.setPose('scared'); });
  hop(tl, a, to, { arc: 2.1, onAir });
  tl.to(v.sq, { y: 6, duration: 0.2, yoyo: true, repeat: 1 }, 'air')
    .add(() => { a.setPose('gape'); }, 'land-=0.18')
    .to(v.sq, { scaleY: 0.12, scaleX: 1.8, duration: 0.06, ease: 'power4.in' }, 'land-=0.03')
    .add(() => {
      sfx('thud', 0, 0.7); sfx('squeak', 0.02, 0.6); fx.shake(0.6); punch(to.x, to.y - a.h * 0.4, 1.09);
      fx.burst(to.x, to.y, 'dust', ['rgba(230,215,180,.55)', 'rgba(190,170,140,.5)'], 16, -Math.PI / 2, Math.PI * 1.8, [160, 380]);
      const b = bitsFor(v.crew); fx.burst(to.x, to.y - 10, b.kind, b.cols, 14, -Math.PI / 2, Math.PI * 1.4, [260, 560]);
      bigStamp(to.x, to.y - a.h * 1.15, 'FLATTENED', CREWS[a.crew].ink, 6, 0.95);
      fx.splat(to.x, to.y, table.cellWidth(v.where) * 1.15, CREWS[v.crew].ink);
    }, 'land')
    .add(() => hide(v), 'land+=0.08');
  squashLand(tl, a, 1.4);
  tl.add(() => a.setPose('idle'), '-=0.2');
}

// Variant 3: "going over". Land in front, paint the victim out, then climb on.
function sprayOver(tl, a, v, to, onAir) {
  const cw = table.cellWidth(v.where), side = a.x < to.x ? -1 : 1;
  const front = { x: to.x + side * cw * 0.78, y: to.y + cw * 0.06, h: to.h };
  hop(tl, a, front, { onAir });
  squashLand(tl, a, 0.7);
  tl.add(() => { v.setPose('scared'); sfx('spray'); a.setPose('gape'); }, 'land+=0.1')
    .to(a.sq, { rotation: 6, duration: 0.07, yoyo: true, repeat: 5 }, 'land+=0.1')
    .add(() => {
      const [mx, my] = mouthWorld(a);
      const dir = Math.atan2((to.y - v.h * 0.5) - my, to.x - mx);
      for (let i = 0; i < 4; i++) setTimeout(() => fx.burst(mx, my, 'spray', [CREWS[a.crew].ink, '#ffffff', CREWS[a.crew].ink], 26, dir, 0.5, [520, 900]), i * 90);
      v.el.classList.add('painted'); punch(to.x, to.y - v.h * 0.5, 1.06);
      bigStamp(to.x, to.y - v.h * 1.2, 'GONE OVER', '#c9ccd1', -5, 0.9);
    }, 'land+=0.45')
    .to({}, { duration: 0.55 });
  const on = cellPos(v.where, a.size);
  tl.add(() => { a.setPose('idle'); });
  hop(tl, a, on, { arc: 0.5, pose: 'gape' });
  tl.add(() => { hide(v); sfx('chomp'); fx.shake(0.25); fx.splat(on.x, on.y, table.cellWidth(v.where), CREWS[a.crew].ink); }, 'land');
  squashLand(tl, a, 0.9);
}

function bigStamp(x, y, text, color, rot, size) { stamp($('#stamps'), x, y, text, color, rot, size * Math.max(1, 0.7 / k)); }

function finishMove(desc, piece) {
  curTL = null; busy = false;
  piece.el.style.zIndex = Math.round(piece.y);
  fx.ageSplats();
  refreshDim();
  if (st.winner >= 0) { endRound(); return; }
  // Threat call-out now and then.
  const mover = 1 - st.turn;
  if (Math.random() < 0.5 && hasThreat(mover)) say('threat', { c: crewName(mover) });
  nextTurn();
}
function hasThreat(c) {
  for (const L3 of LINES) {
    let mine = 0, open = -1;
    for (const i of L3) { if (TOP_OWNER[st.cells[i]] === c) mine++; else open = i; }
    if (mine === 2 && open >= 0) {
      const ts = TOP_SIZE[st.cells[open]];
      if (ts < 2 && (st.reserve[c][2] > 0 || ts < 1)) return true;
    }
  }
  return false;
}

// ---------- Computer opponent ----------
let worker = null, reqId = 0;
try { worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' }); } catch { worker = null; }
function think() {
  const snapshot = { cells: st.cells.slice(), reserve: [st.reserve[0].slice(), st.reserve[1].slice()], turn: st.turn };
  const id = ++reqId, t0 = performance.now();
  return new Promise(res => {
    const done = (m) => setTimeout(() => res(m), Math.max(0, 650 / cfg.speed - (performance.now() - t0)));
    if (worker) {
      const onMsg = (e) => { if (e.data.id !== id) return; worker.removeEventListener('message', onMsg); done(e.data.move); };
      worker.addEventListener('message', onMsg);
      worker.onerror = () => { worker = null; done(chooseMove(snapshot, cfg.level)); };
      worker.postMessage({ id, state: snapshot, level: cfg.level });
    } else setTimeout(() => done(chooseMove(snapshot, cfg.level)), 30);
  });
}

async function nextTurn() {
  setTurnSign(); refreshDim();
  if (cfg.mode === 'cpu' && st.turn !== cfg.humanCrew) {
    busy = true;
    const round = st;
    const m = await think();
    if (st !== round || !gameOn) return;
    busy = false;
    while (paused) { await new Promise(r => setTimeout(r, 200)); if (st !== round) return; }
    const piece = m.from < 0 ? reserve[st.turn][m.size][0] : stacks[m.from][stacks[m.from].length - 1];
    // Telegraph: lift the piece for a beat first.
    gsap.timeline().to(piece.sq, { y: -piece.h * 0.14, duration: 0.18, ease: 'back.out(3)' }).to(piece.sq, { y: 0, duration: 0.12 });
    sfx('squeak', 0, 1 + (2 - piece.size) * 0.15);
    setTimeout(() => doMove(m, piece), 260 / cfg.speed);
  }
}

// ---------- Round flow ----------
function resetModel() {
  st = newState(first);
  stacks = Array.from({ length: 9 }, () => []);
  reserve = [[[], [], []], [[], [], []]];
  for (let c = 0; c < 2; c++) for (let s = 0; s < 3; s++) reserve[c][s] = P[c][s].slice();
  for (const p of allPieces()) { p.where = -1; p.el.classList.remove('covered', 'painted'); p.setPose('idle'); gsap.set(p.sq, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }); }
  $('#splats').innerHTML = ''; $('#winline').innerHTML = '';
  moveCount = 0; sel = null; lastVariant = -1;
}

function crewArrives() {
  const tl = gsap.timeline();
  allPieces().forEach((p, i) => {
    tl.fromTo(p.el, { y: p.y - 260, opacity: 0 }, { y: p.y, opacity: 1, duration: 0.45, ease: 'power2.in' }, 0.05 + (i % 9) * 0.05 + Math.floor(i / 9) * 0.12)
      .add(() => { sfx('thud', 0, 1.3 + p.size * 0.2); }, '>-0.02')
      .fromTo(p.sq, { scaleY: 0.7, scaleX: 1.3 }, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.4)' }, '<');
  });
  return tl;
}

function startRound() {
  gsap.killTweensOf(allPieces().map(p => p.el));
  resetModel(); layoutAll(); gameOn = true;
  $('#panel').hidden = true;
  crewArrives();
  say('open');
  setTimeout(nextTurn, 900 / cfg.speed);
}

function endRound() {
  const w = st.winner;
  busy = true; refreshDim();
  const tl = gsap.timeline({ onComplete: () => { busy = false; showPanel(); } });
  curTL = tl;
  if (w === 2) {
    say('draw'); sfx('static', 0, 0.6);
    for (const p of allPieces()) if (!p.el.classList.contains('covered')) p.setPose('dazed');
    tl.to({}, { duration: 1.4 });
  } else {
    scores[w]++; tally();
    $('#turnText').textContent = cfg.mode === 'cpu' ? (w === cfg.humanCrew ? 'You took the table' : 'Computer took it') : (w === 0 ? 'Slappers take it' : 'Darned take it');
    drawWinLine(tl, st.line, CREWS[w].ink);
    tl.add(() => { sfx('sting'); fx.shake(0.35); say('win', { c: crewName(w) }); });
    for (const p of allPieces()) {
      if (p.el.classList.contains('covered')) continue;
      if (p.crew === w) {
        tl.add(() => p.setPose('gape'), 0.5);
        tl.to(p.sq, { y: -p.h * 0.22, duration: 0.2, yoyo: true, repeat: 5, ease: 'power2.out' }, 0.5 + Math.random() * 0.2);
      } else {
        tl.add(() => p.setPose('dazed'), 0.6);
        tl.to(p.sq, { scaleY: 0.86, scaleX: 1.08, duration: 0.5, ease: p.crew === 1 ? 'steps(4)' : 'power2.out' }, 0.6);
      }
    }
    tl.to({}, { duration: 0.6 });
  }
}

function drawWinLine(tl, line, color) {
  const a = table.cellCenter(line[0]), b = table.cellCenter(line[2]);
  const ext = 0.22, dx = b[0] - a[0], dy = b[1] - a[1];
  const x0 = a[0] - dx * ext, y0 = a[1] - dy * ext, x1 = b[0] + dx * ext, y1 = b[1] + dy * ext;
  const lift = -table.cellWidth(line[1]) * 0.25;
  const d = `M${x0} ${y0 + lift} Q${(x0 + x1) / 2 + 14} ${(y0 + y1) / 2 + lift - 22} ${x1} ${y1 + lift}`;
  const g = $('#winline');
  const drips = Array.from({ length: 5 }, (_, i) => {
    const t = (i + 0.5) / 5, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + lift + 10;
    const len = 20 + Math.random() * 60;
    return `<path class="drip" d="M${x.toFixed(0)} ${y.toFixed(0)} v${len.toFixed(0)}" stroke="${color}" stroke-width="9" stroke-linecap="round" fill="none"/>`;
  }).join('');
  g.innerHTML = `<path d="${d}" stroke="${color}" stroke-width="56" stroke-linecap="round" fill="none" opacity=".45" filter="url(#overspray)" class="ws"/>
    <path d="${d}" stroke="${color}" stroke-width="30" stroke-linecap="round" fill="none" class="ws"/>
    <path d="${d}" stroke="#f3ecd9" stroke-width="6" stroke-linecap="round" fill="none" class="ws" opacity=".85" transform="translate(-4 -7)"/>
    <path d="${d}" stroke="#141116" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7" class="ws" transform="translate(0 16)"/>${drips}`;
  const len = Math.hypot(x1 - x0, y1 - y0) * 1.1;
  g.querySelectorAll('.ws').forEach(p => { p.style.strokeDasharray = len; p.style.strokeDashoffset = len; });
  g.querySelectorAll('.drip').forEach(p => { const l = p.getTotalLength(); p.style.strokeDasharray = l; p.style.strokeDashoffset = l; });
  tl.add(() => sfx('spray', 0, 0.5), 0.1)
    .to(g.querySelectorAll('.ws'), { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 0.4)
    .to(g.querySelectorAll('.drip'), { strokeDashoffset: 0, duration: 1.2, ease: 'power1.in', stagger: 0.12 }, 0.9);
}

const CAPTIONS = ['Rivington St., 3:12 a.m.', 'Under the el, last call', 'Off Delancey, after hours', 'Same alley, 4 a.m.'];
function showPanel() {
  const w = st.winner, panel = $('#panel');
  $('#caption').textContent = pick(CAPTIONS);
  const v = $('#verdict'), sub = $('#sub');
  const n = Math.ceil(moveCount / 2);
  if (w === 2) { v.textContent = 'Table folds, nobody wins'; sub.textContent = 'Witnesses say both crews stared at each other until the bulb went out.'; }
  else {
    v.textContent = w === 0 ? 'Slappers take the table' : 'Darned hold the block';
    const loser = CREWS[1 - w].short;
    if (cfg.mode === 'cpu') sub.textContent = w === cfg.humanCrew ? `${loser} sent home in ${n} moves. Police have no comment.` : `You got hustled in ${n} moves. The table is still warm.`;
    else sub.textContent = `${loser} sent home in ${n} moves. Police have no comment.`;
  }
  panel.hidden = false;
  sfx('whoosh');
  gsap.fromTo('.paper', { scale: 0.2, rotation: -540, opacity: 0 }, { scale: 1, rotation: -2.5, opacity: 1, duration: 0.6, ease: 'power3.out' });
  $('#bAgain').focus({ preventScroll: true });
}

// ---------- Menu ----------
function syncChips() {
  document.querySelectorAll('[data-crew]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.crew === cfg.humanCrew)));
  document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === cfg.level)));
}
document.querySelectorAll('[data-crew]').forEach(b => b.addEventListener('click', () => { cfg.humanCrew = +b.dataset.crew; store.set('crew', cfg.humanCrew); syncChips(); sfx('squeak'); }));
document.querySelectorAll('[data-level]').forEach(b => b.addEventListener('click', () => { cfg.level = b.dataset.level; store.set('level', cfg.level); syncChips(); sfx('pop'); }));
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  initAudio(); setMuted(cfg.muted);
  const mode = b.dataset.mode;
  if (mode !== cfg.mode) scores = [0, 0];
  cfg.mode = mode; first = 0; tally(); paused = false; $('#bResume').hidden = true;
  $('#menu').hidden = true; $('#hud').hidden = false;
  sfx('spray', 0, 0.25);
  applyLayout(true);
  startRound();
}));
let paused = false;
$('#bMenu').addEventListener('click', () => { if (busy && curTL) curTL.progress(1); paused = true; deselect(); $('#bResume').hidden = false; $('#menu').hidden = false; $('#hud').hidden = true; });
$('#bResume').addEventListener('click', () => { paused = false; $('#menu').hidden = true; $('#hud').hidden = false; });
$('#mSoundOn').addEventListener('click', () => { initAudio(); setSound(false); sfx('pop'); });
$('#mSoundOff').addEventListener('click', () => setSound(true));
document.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => { setSpeed(+b.dataset.speed); sfx('tick'); }));
$('#bAgain').addEventListener('click', () => { first = 1 - first; startRound(); });
$('#bHome').addEventListener('click', () => { $('#panel').hidden = true; gameOn = false; $('#bResume').hidden = true; $('#menu').hidden = false; $('#hud').hidden = true; });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#panel').hidden) return; deselect(); }
  if (e.key === ' ' && busy && curTL) { curTL.timeScale(4); e.preventDefault(); }
});

// ---------- Film grain ----------
(function grain() {
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const g = c.getContext('2d'), d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  const el = $('#grain'); el.style.backgroundImage = `url(${c.toDataURL()})`;
  if (!reduced) setInterval(() => { el.style.backgroundPosition = `${Math.random() * 160 | 0}px ${Math.random() * 160 | 0}px`; }, 90);
})();

// ---------- Boot ----------
setSpeed(cfg.speed); setSound(cfg.muted); syncChips(); tally();
resetModel();
applyLayout(true);
addEventListener('resize', () => applyLayout(false));
preload(f => { $('#loadBar').textContent = f < 1 ? `Setting up the table… ${Math.round(f * 100)}%` : ''; }).then(() => {
  $('#loadBar').textContent = '';
});
// Debug hook for automated checks.
window.__gb = { get st() { return st; }, get busy() { return busy; }, doMove: (m) => { const piece = m.from < 0 ? reserve[st.turn][m.size][0] : stacks[m.from][stacks[m.from].length - 1]; doMove(m, piece); }, legal: () => legalMoves(st), stacks: () => stacks, cfg };
