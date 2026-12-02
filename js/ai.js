// Computer opponent: negamax with alpha-beta, a transposition table and
// iterative deepening. Difficulty controls depth, thinking time and how often
// it makes a "human" mistake so it stays fun to play against.
import { LINES, TOP_SIZE, TOP_OWNER, legalMoves, key } from './rules.js';

const POW = [1, 3, 9];
const WIN = 100000;

export const LEVELS = {
  easy:   { depth: 1, time: 120, blunder: 0.38, noise: 60 },
  medium: { depth: 3, time: 350, blunder: 0.12, noise: 18 },
  hard:   { depth: 10, time: 900, blunder: 0, noise: 0 },
};

// Light state used inside the search (no history map, no cloning).
function make(st) {
  return { cells: st.cells.slice(), reserve: [st.reserve[0].slice(), st.reserve[1].slice()], turn: st.turn };
}

function doMove(s, m) {
  const p = s.turn, d = (p + 1) * POW[m.size];
  if (m.from < 0) s.reserve[p][m.size]--; else s.cells[m.from] -= d;
  s.cells[m.to] += d;
  s.turn = 1 - p;
}
function undoMove(s, m) {
  const p = 1 - s.turn, d = (p + 1) * POW[m.size];
  s.cells[m.to] -= d;
  if (m.from < 0) s.reserve[p][m.size]++; else s.cells[m.from] += d;
  s.turn = p;
}

// Result after the player (1 - s.turn) just moved: returns winner or -1.
function result(s) {
  const mover = 1 - s.turn;
  let a = false, b = false;
  for (const L of LINES) {
    const o = TOP_OWNER[s.cells[L[0]]];
    if (o >= 0 && o === TOP_OWNER[s.cells[L[1]]] && o === TOP_OWNER[s.cells[L[2]]]) { if (o === mover) a = true; else b = true; }
  }
  if (b) return 1 - mover;
  if (a) return mover;
  return -1;
}

// Static evaluation from the point of view of the player to move.
function evaluate(s) {
  const p = s.turn, q = 1 - p, c = s.cells;
  let score = 0;
  for (const L of LINES) {
    let mine = 0, theirs = 0, mw = 0, tw = 0;
    for (const i of L) {
      const o = TOP_OWNER[c[i]];
      if (o === p) { mine++; mw += TOP_SIZE[c[i]] + 1; }
      else if (o === q) { theirs++; tw += TOP_SIZE[c[i]] + 1; }
    }
    if (!theirs) score += [0, 3, 22][mine] + mw;
    if (!mine) score -= [0, 3, 26][theirs] + tw;
  }
  // Big monsters in hand are threats nobody can answer.
  score += 6 * (s.reserve[p][2] - s.reserve[q][2]) + 2 * (s.reserve[p][1] - s.reserve[q][1]);
  const ctr = TOP_OWNER[c[4]];
  if (ctr === p) score += 5; else if (ctr === q) score -= 5;
  return score;
}

function order(s, moves) {
  // Cheap move ordering: eats and big pieces first, centre bias.
  for (const m of moves) {
    let h = m.size * 4 + (m.to === 4 ? 3 : 0);
    const t = TOP_OWNER[s.cells[m.to]];
    if (t === 1 - s.turn) h += 10;
    if (m.from >= 0) h -= 2;
    m.h = h;
  }
  moves.sort((a, b) => b.h - a.h);
  return moves;
}

export function chooseMove(st, level = 'medium', rng = Math.random) {
  const cfg = LEVELS[level] || LEVELS.medium;
  const s = make(st);
  const root = legalMoves(s);
  if (!root.length) return null;

  // Always grab an immediate win (easy only most of the time).
  for (const m of root) {
    doMove(s, m); const r = result(s); undoMove(s, m);
    if (r === st.turn && (level !== 'easy' || rng() < 0.7)) return m;
  }
  if (rng() < cfg.blunder) {
    // A "human" move: random, but avoid handing over an instant win most times.
    const safe = root.filter(m => { doMove(s, m); const r = result(s); undoMove(s, m); return r !== 1 - st.turn; });
    const pool = safe.length && rng() < 0.75 ? safe : root;
    return pool[Math.floor(rng() * pool.length)];
  }

  const tt = new Map();
  const deadline = Date.now() + cfg.time;
  let nodes = 0, timeUp = false;

  function negamax(depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) timeUp = true;
    if (timeUp) return 0;
    const k = key(s.cells, s.turn); // reserves are implied by what is on the board
    const hit = tt.get(k);
    if (hit && hit.d >= depth) {
      if (hit.f === 0) return hit.v;
      if (hit.f === 1 && hit.v >= beta) return hit.v;
      if (hit.f === -1 && hit.v <= alpha) return hit.v;
    }
    if (depth === 0) return evaluate(s);
    const moves = order(s, legalMoves(s));
    if (!moves.length) return 0;
    const a0 = alpha;
    let best = -Infinity;
    for (const m of moves) {
      doMove(s, m);
      const r = result(s);
      let v;
      if (r >= 0) v = (r === 1 - s.turn) ? WIN - ply : -WIN + ply;
      else v = -negamax(depth - 1, -beta, -alpha, ply + 1);
      undoMove(s, m);
      if (timeUp) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    tt.set(k, { d: depth, v: best, f: best <= a0 ? -1 : best >= beta ? 1 : 0 });
    return best;
  }

  let bestMoves = order(s, root.slice());
  let scored = null;
  for (let d = 1; d <= cfg.depth; d++) {
    const res = [];
    for (const m of bestMoves) {
      doMove(s, m);
      const r = result(s);
      let v;
      if (r >= 0) v = (r === st.turn) ? WIN : -WIN;
      else v = -negamax(d - 1, -Infinity, Infinity, 1);
      undoMove(s, m);
      if (timeUp) break;
      res.push({ m, v });
    }
    if (timeUp && res.length < bestMoves.length) break;
    res.sort((a, b) => b.v - a.v);
    scored = res;
    bestMoves = res.map(r => r.m);
    if (Math.abs(res[0].v) > WIN / 2) break;
  }
  if (!scored) scored = root.map(m => ({ m, v: 0 }));
  // Add a little noise among near-equal moves so games differ.
  const top = scored[0].v;
  const pool = Math.abs(top) >= WIN / 2 ? scored.filter(r => r.v === top) : scored.filter(r => r.v >= top - cfg.noise);
  return pool[Math.floor(rng() * pool.length)].m;
}
