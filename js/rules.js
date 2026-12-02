// Gobble Bombing rules engine.
// 3x3 board, two crews, 3 sizes x 3 monsters each. A bigger monster can cover
// ("eat") any strictly smaller one. Only the top monster in a cell counts.
//
// Cell encoding: each cell is an int 0..26. For size s (0 small, 1 medium,
// 2 large) the base-3 digit s is 0 (absent), 1 (crew 0) or 2 (crew 1).
// A cell can hold at most one monster of each size, which is always true
// because a monster may only land on something strictly smaller.

export const SIZES = 3;
export const PER_SIZE = 3;
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
const POW = [1, 3, 9];

// Lookup tables for the 27 possible cell values.
export const TOP_SIZE = new Int8Array(27);
export const TOP_OWNER = new Int8Array(27);
export const UNDER = []; // per cell value: list of {owner,size} bottom->top
for (let v = 0; v < 27; v++) {
  TOP_SIZE[v] = -1; TOP_OWNER[v] = -1;
  const stack = [];
  for (let s = 0; s < SIZES; s++) {
    const d = Math.floor(v / POW[s]) % 3;
    if (d) { TOP_SIZE[v] = s; TOP_OWNER[v] = d - 1; stack.push({ owner: d - 1, size: s }); }
  }
  UNDER.push(stack);
}

export function newState(first = 0) {
  return {
    cells: new Array(9).fill(0),
    reserve: [[PER_SIZE, PER_SIZE, PER_SIZE], [PER_SIZE, PER_SIZE, PER_SIZE]],
    turn: first,
    ply: 0,
    winner: -1,      // -1 none, 0/1 crew, 2 draw
    line: null,      // winning line indices
    history: new Map(),
  };
}

export function cloneState(st) {
  return {
    cells: st.cells.slice(),
    reserve: [st.reserve[0].slice(), st.reserve[1].slice()],
    turn: st.turn, ply: st.ply, winner: st.winner, line: st.line,
    history: new Map(st.history),
  };
}

export function key(cells, turn) {
  let k = 0;
  for (let i = 0; i < 9; i++) k = k * 27 + cells[i];
  return k * 2 + turn;
}

// A move: {from: -1 (crew tray) or cell index, size, to}
export function legalMoves(st, p = st.turn) {
  const out = [];
  const { cells } = st;
  for (let s = SIZES - 1; s >= 0; s--) {
    if (st.reserve[p][s] <= 0) continue;
    for (let c = 0; c < 9; c++) if (TOP_SIZE[cells[c]] < s) out.push({ from: -1, size: s, to: c });
  }
  for (let f = 0; f < 9; f++) {
    const v = cells[f];
    if (TOP_OWNER[v] !== p) continue;
    const s = TOP_SIZE[v];
    for (let c = 0; c < 9; c++) if (c !== f && TOP_SIZE[cells[c]] < s) out.push({ from: f, size: s, to: c });
  }
  return out;
}

export function isLegal(st, m) {
  return legalMoves(st).some(x => x.from === m.from && x.size === m.size && x.to === m.to);
}

// Which crews own a full visible line. Returns [lineFor0|null, lineFor1|null]
export function lines(cells) {
  const res = [null, null];
  for (const L of LINES) {
    const o = TOP_OWNER[cells[L[0]]];
    if (o >= 0 && o === TOP_OWNER[cells[L[1]]] && o === TOP_OWNER[cells[L[2]]] && !res[o]) res[o] = L;
  }
  return res;
}

// Describe what a move does before applying it (for the animation layer).
export function describe(st, m) {
  const p = st.turn;
  const dest = st.cells[m.to];
  const victim = TOP_SIZE[dest] >= 0 ? { owner: TOP_OWNER[dest], size: TOP_SIZE[dest] } : null;
  let revealed = null;
  if (m.from >= 0) {
    const after = st.cells[m.from] - (p + 1) * POW[m.size];
    if (TOP_SIZE[after] >= 0) revealed = { owner: TOP_OWNER[after], size: TOP_SIZE[after] };
  }
  return { owner: p, size: m.size, from: m.from, to: m.to, victim, revealed };
}

// Apply a move in place. The mover's opponent wins if they hold a line after
// the move (e.g. lifting a monster revealed their row and the mover did not
// cover it), otherwise the mover wins with a line.
export function apply(st, m) {
  const p = st.turn, q = 1 - p, d = (p + 1) * POW[m.size];
  if (m.from < 0) st.reserve[p][m.size]--; else st.cells[m.from] -= d;
  st.cells[m.to] += d;
  st.ply++;
  st.turn = q;
  const ln = lines(st.cells);
  if (ln[q]) { st.winner = q; st.line = ln[q]; }
  else if (ln[p]) { st.winner = p; st.line = ln[p]; }
  else {
    const k = key(st.cells, st.turn);
    const n = (st.history.get(k) || 0) + 1;
    st.history.set(k, n);
    if (n >= 3 || st.ply >= 120 || legalMoves(st).length === 0) st.winner = 2;
  }
  return st;
}
