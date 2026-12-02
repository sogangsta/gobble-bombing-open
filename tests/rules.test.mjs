import { newState, legalMoves, apply, describe as desc, cloneState } from '../js/rules.js';
import { chooseMove } from '../js/ai.js';
import assert from 'node:assert';
// 1. opening moves: 3 sizes x 9 cells
let st = newState(0);
assert.equal(legalMoves(st).length, 27);
// 2. covering: small then medium on same cell (enemy)
apply(st, {from:-1,size:0,to:4});
let d = desc(st, {from:-1,size:1,to:4});
assert.deepEqual(d.victim, {owner:0,size:0});
apply(st, {from:-1,size:1,to:4});
assert.equal(legalMoves(st).filter(m=>m.to===4 && m.size<=1).length, 0, 'cannot cover with equal/smaller');
// 3. reveal rule: crew0 has small at 0,1 and large... build: crew0 line hidden under crew1 piece, crew1 lifts and reveals
st = newState(0);
const seq = [[0,-1,0,0],[1,-1,1,0],[0,-1,0,1],[1,-1,2,1]]; // p0 S@0, p1 M@0 (eat), p0 S@1, p1 L@1(eat)
for (const [p,f,s,t] of seq) { assert.equal(st.turn,p); apply(st,{from:f,size:s,to:t}); }
apply(st,{from:-1,size:0,to:2}); // p0 S@2 : line 0,1,2 tops are p1,p1,p0 -> no win
assert.equal(st.winner,-1);
// p1 moves medium from 0 to 5 -> reveals p0 small at 0; line 0(p0),1(p1),2(p0) no. 
// p1 moves L from 1 to 7 -> reveals p0 S at 1: line 0 p1? cell0 top p1 M. so no.
let s2 = cloneState(st); apply(s2,{from:0,size:1,to:5}); assert.equal(s2.winner,-1);
// Now p0's turn in s2. p0 plays something, then p1 lifts L from 1 revealing 0,1,2 = p0,p0,p0 -> p0 wins
apply(s2,{from:-1,size:1,to:8});
let s3 = cloneState(s2); apply(s3,{from:1,size:2,to:6}); assert.equal(s3.winner,0,'reveal gives opponent the win');
// but if p1 lifts L from 1 and drops it on 0 or 2 (in the line) it covers -> no win for p0
let s4 = cloneState(s2); apply(s4,{from:1,size:2,to:2}); assert.notEqual(s4.winner,0,'covering in the same line saves');
// 4. AI vs AI full games, all levels
const res = {};
for (const [a,b] of [['hard','easy'],['hard','medium'],['medium','easy'],['hard','hard']]) {
  for (let g=0; g<2; g++) {
    let s = newState(g%2); const lv=[a,b];
    let t0=Date.now(), maxT=0;
    while (s.winner<0) { const t=Date.now(); const m = chooseMove(s, lv[s.turn]); maxT=Math.max(maxT,Date.now()-t); assert.ok(legalMoves(s).some(x=>x.from===m.from&&x.size===m.size&&x.to===m.to)); apply(s,m); }
    const k=`${a} v ${b}`; res[k]=res[k]||{w0:0,w1:0,draw:0,maxT:0,plies:[]};
    if (s.winner===0) res[k].w0++; else if (s.winner===1) res[k].w1++; else res[k].draw++;
    res[k].maxT=Math.max(res[k].maxT,maxT); res[k].plies.push(s.ply);
  }
}
console.log(res);
console.log('all rule tests passed');
