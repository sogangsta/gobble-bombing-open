// All sound is synthesised with Web Audio: no files. Everything routes
// through one compressor so stacked effects don't clip.
let ctx = null, master = null, noiseBuf = null, ambience = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4;
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startAmbience();
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

const now = () => ctx.currentTime;
const jit = (v, amt = 0.06) => v * (1 + (Math.random() * 2 - 1) * amt);

function env(g, t, a, peak, hold, rel) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
}
function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
function noise() { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n; }
function filt(type, f, q = 1) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }

function noiseBurst(t, dur, type, f, q, peak) {
  const n = noise(), b = filt(type, f, q), g = ctx.createGain();
  env(g, t, 0.003, peak, 0, dur);
  chain(n, b, g, master); n.start(t, Math.random()); n.stop(t + dur + 0.05);
}

const S = {
  squeak(t, pitch = 1) {
    const o = osc('triangle', 1100 * pitch), lfo = osc('sine', 35), lg = ctx.createGain(), b = filt('bandpass', 2000, 4), g = ctx.createGain();
    o.frequency.setValueAtTime(jit(1100 * pitch), t);
    o.frequency.exponentialRampToValueAtTime(jit(1700 * pitch), t + 0.06);
    o.frequency.exponentialRampToValueAtTime(jit(1000 * pitch), t + 0.15);
    lg.gain.value = 60; lfo.connect(lg); lg.connect(o.frequency);
    env(g, t, 0.005, 0.35, 0.02, 0.16);
    chain(o, b, g, master); o.start(t); lfo.start(t); o.stop(t + 0.3); lfo.stop(t + 0.3);
  },
  thud(t, size = 1) {
    const o = osc('sine', 150 / size), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
    env(g, t, 0.004, 0.55, 0, 0.22);
    chain(o, g, master); o.start(t); o.stop(t + 0.3);
    noiseBurst(t, 0.06, 'lowpass', 900, 1, 0.25);
  },
  chomp(t) {
    for (const dt of [0, 0.09]) {
      noiseBurst(t + dt, 0.04, 'lowpass', 1200, 1, 0.5);
      const o = osc('square', 140), g = ctx.createGain();
      o.frequency.exponentialRampToValueAtTime(60, t + dt + 0.06);
      env(g, t + dt, 0.003, 0.28, 0, 0.07);
      chain(o, filt('lowpass', 1500), g, master); o.start(t + dt); o.stop(t + dt + 0.12);
    }
  },
  gulp(t) {
    const o = osc('sine', 380), b = filt('bandpass', 900, 8), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(110, t + 0.18);
    b.frequency.exponentialRampToValueAtTime(300, t + 0.2);
    env(g, t, 0.01, 0.6, 0, 0.2);
    chain(o, b, g, master); o.start(t); o.stop(t + 0.3);
  },
  burp(t) {
    const o = osc('sawtooth', jit(105)), am = osc('square', 28), amg = ctx.createGain(), vca = ctx.createGain(), lp = filt('lowpass', 700, 5), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(70, t + 0.6);
    vca.gain.value = 0.65; amg.gain.value = 0.35; am.connect(amg); amg.connect(vca.gain);
    const w = osc('sine', 6), wg = ctx.createGain(); wg.gain.value = 200; w.connect(wg); wg.connect(lp.frequency);
    env(g, t, 0.03, 0.4, 0.42, 0.15);
    chain(o, vca, lp, g, master); [o, am, w].forEach(n => { n.start(t); n.stop(t + 0.7); });
  },
  spray(t, len = 0.35) {
    for (let i = 0; i < 4; i++) noiseBurst(t + i * 0.07 + Math.random() * 0.015, 0.015, 'bandpass', 3000, 10, 0.4);
    const t2 = t + 0.3, n = noise(), h = filt('highpass', 4000), b = filt('bandpass', 7000, 0.8), g = ctx.createGain();
    env(g, t2, 0.02, 0.22, len, 0.08);
    chain(n, h, b, g, master); n.start(t2); n.stop(t2 + len + 0.15);
  },
  pop(t) {
    const o = osc('sine', jit(900)), g = ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(180, t + 0.04);
    env(g, t, 0.002, 0.5, 0, 0.07);
    chain(o, g, master); o.start(t); o.stop(t + 0.12);
    noiseBurst(t, 0.005, 'highpass', 2000, 1, 0.2);
  },
  boing(t) {
    const o = osc('triangle', 180), v = osc('sine', 12), vg = ctx.createGain(), g = ctx.createGain();
    o.frequency.linearRampToValueAtTime(320, t + 0.4);
    vg.gain.setValueAtTime(90, t); vg.gain.linearRampToValueAtTime(0, t + 0.5);
    v.connect(vg); vg.connect(o.frequency);
    env(g, t, 0.005, 0.3, 0.05, 0.45);
    chain(o, g, master); o.start(t); v.start(t); o.stop(t + 0.6); v.stop(t + 0.6);
  },
  whoosh(t) {
    const n = noise(), b = filt('bandpass', 400, 2), g = ctx.createGain();
    b.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
    env(g, t, 0.06, 0.18, 0.05, 0.14);
    chain(n, b, g, master); n.start(t); n.stop(t + 0.35);
  },
  nope(t) {
    for (const dt of [0, 0.12]) {
      const o = osc('square', 220), g = ctx.createGain();
      env(g, t + dt, 0.004, 0.12, 0.05, 0.05);
      chain(o, filt('lowpass', 900), g, master); o.start(t + dt); o.stop(t + dt + 0.15);
    }
  },
  static(t, dur = 0.25) { noiseBurst(t, dur, 'bandpass', 2500, 0.6, 0.12); },
  sting(t) {
    // Win sting: a detuned synth stab with a falling bass, late-70s night-chase flavour.
    const notes = [196, 233.1, 293.7, 392];
    notes.forEach((f, i) => {
      const a = osc('sawtooth', f), b = osc('sawtooth', f * 1.006), lp = filt('lowpass', 2400, 2), g = ctx.createGain();
      lp.frequency.setValueAtTime(2400, t + i * 0.11); lp.frequency.exponentialRampToValueAtTime(500, t + i * 0.11 + 0.5);
      env(g, t + i * 0.11, 0.01, 0.09, i === 3 ? 0.5 : 0.06, 0.3);
      a.connect(lp); b.connect(lp); chain(lp, g, master);
      [a, b].forEach(o => { o.start(t + i * 0.11); o.stop(t + i * 0.11 + 1.2); });
    });
    const bass = osc('square', 98), bg = ctx.createGain();
    bass.frequency.setValueAtTime(98, t + 0.33); bass.frequency.exponentialRampToValueAtTime(49, t + 1.3);
    env(bg, t + 0.33, 0.01, 0.16, 0.6, 0.4);
    chain(bass, filt('lowpass', 400), bg, master); bass.start(t + 0.33); bass.stop(t + 1.6);
  },
  tick(t) { noiseBurst(t, 0.01, 'bandpass', 5000, 8, 0.15); },
};

export function sfx(name, delay = 0, ...args) {
  if (!ctx || muted) return;
  if (ctx.state === 'suspended') ctx.resume();
  const fn = S[name]; if (fn) fn(now() + 0.01 + delay, ...args);
}

// Low city hum, a far-off train now and then.
function startAmbience() {
  const n = noise(), lp = filt('lowpass', 180, 0.7), g = ctx.createGain();
  g.gain.value = 0.05;
  chain(n, lp, g, master); n.start();
  ambience = { g };
  const train = () => {
    if (ctx && !muted) {
      const t = now(), nn = noise(), b = filt('bandpass', 140, 1.5), gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.exponentialRampToValueAtTime(0.16, t + 2.5);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + 6);
      const lfo = osc('square', 7), lg = ctx.createGain(); lg.gain.value = 40; lfo.connect(lg); lg.connect(b.frequency);
      chain(nn, b, gg, master); nn.start(t); lfo.start(t); nn.stop(t + 6.2); lfo.stop(t + 6.2);
    }
    setTimeout(train, 25000 + Math.random() * 30000);
  };
  setTimeout(train, 9000);
}
