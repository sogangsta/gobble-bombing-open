// Particles (spray, stuffing, sticker shreds, buttons), screen shake,
// permanent paint splats, and comic "stamp" words. All in world units.

export class FX {
  constructor(canvas, stageEl, splatLayer) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.stage = stageEl; this.splats = splatLayer;
    this.ps = []; this.running = false; this.trauma = 0; this.reduced = false;
    this.W = 1; this.H = 1; this.dpr = 1;
  }
  resize(W, H, scale) {
    this.W = W; this.H = H;
    this.dpr = Math.min(2, (window.devicePixelRatio || 1)) * scale;
    this.c.width = Math.round(W * this.dpr); this.c.height = Math.round(H * this.dpr);
  }
  burst(x, y, kind, colors, n = 24, dir = -Math.PI / 2, cone = Math.PI * 0.9, speed = [260, 620]) {
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * cone, sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      const col = colors[Math.floor(Math.random() * colors.length)];
      const p = { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.6, kind, col, r: 3 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, g: 1300, drag: 0.9 };
      if (kind === 'fluff') { p.r = 8 + Math.random() * 12; p.g = -40; p.drag = 0.86; p.max = 0.9 + Math.random() * 0.5; }
      if (kind === 'spray') { p.r = 1.5 + Math.random() * 3.5; p.g = 200; p.drag = 0.88; p.max = 0.35 + Math.random() * 0.3; }
      if (kind === 'shred') { p.r = 6 + Math.random() * 9; p.g = 700; p.drag = 0.93; }
      if (kind === 'button') { p.r = 7 + Math.random() * 4; p.g = 1600; p.drag = 0.97; p.max = 1.1; }
      if (kind === 'dust') { p.r = 10 + Math.random() * 16; p.g = -20; p.drag = 0.84; p.max = 0.7; }
      this.ps.push(p);
    }
    if (this.ps.length > 420) this.ps.splice(0, this.ps.length - 420);
    this.kick();
  }
  shake(amount) { if (!this.reduced) { this.trauma = Math.min(1, this.trauma + amount); this.kick(); } }
  kick() { if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(t => this.tick(t)); } }
  tick(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000) * (window.gsap ? gsap.globalTimeline.timeScale() : 1);
    this.last = t;
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.W, this.H);
    this.ps = this.ps.filter(p => (p.life += dt) < p.max);
    for (const p of this.ps) {
      p.vx *= Math.pow(p.drag, dt * 60); p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const k = 1 - p.life / p.max;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.min(1, k * 1.6);
      g.fillStyle = p.col; g.strokeStyle = '#141116'; g.lineWidth = 2;
      if (p.kind === 'fluff' || p.kind === 'dust') {
        const r = p.r * (0.6 + 0.6 * (1 - k));
        g.beginPath(); for (let i = 0; i < 4; i++) g.arc((i - 1.5) * r * 0.45, Math.sin(i * 2) * r * 0.3, r * 0.6, 0, 7); g.fill();
      } else if (p.kind === 'shred') {
        g.beginPath(); g.moveTo(-p.r, -p.r * 0.5); g.lineTo(p.r * 0.8, -p.r * 0.7); g.lineTo(p.r, p.r * 0.4); g.lineTo(-p.r * 0.6, p.r * 0.6); g.closePath(); g.fill(); g.stroke();
      } else if (p.kind === 'button') {
        g.beginPath(); g.arc(0, 0, p.r, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#141116'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.arc(a * p.r * 0.3, b * p.r * 0.3, 1.4, 0, 7); g.fill(); }
      } else {
        g.beginPath(); g.arc(0, 0, p.r, 0, 7); g.fill();
      }
      g.restore();
    }
    // Screen shake on the stage (trauma squared, smooth noise).
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
      const s = this.trauma * this.trauma, tt = t / 1000;
      const ox = 14 * s * (Math.sin(tt * 47) + Math.sin(tt * 71) * 0.5), oy = 10 * s * (Math.sin(tt * 53 + 1) + Math.sin(tt * 89) * 0.5);
      this.stage.style.setProperty('--sx', ox.toFixed(1) + 'px'); this.stage.style.setProperty('--sy', oy.toFixed(1) + 'px');
      this.stage.style.setProperty('--sr', (s * 1.2 * Math.sin(tt * 31)).toFixed(2) + 'deg');
    } else {
      this.stage.style.setProperty('--sx', '0px'); this.stage.style.setProperty('--sy', '0px'); this.stage.style.setProperty('--sr', '0deg');
    }
    if (this.ps.length || this.trauma > 0) requestAnimationFrame(tt => this.tick(tt));
    else { this.running = false; g.clearRect(0, 0, this.W, this.H); }
  }
  // A permanent splat of paint on the tabletop, squashed by perspective.
  splat(x, y, w, color) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = this.splats;
    const g = document.createElementNS(ns, 'g');
    let d = '';
    const R = w * 0.32, n = 13;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, r = R * (0.75 + Math.random() * 0.4);
      const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.42;
      d += (i ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
    }
    const body = document.createElementNS(ns, 'path');
    body.setAttribute('d', d + 'Z'); body.setAttribute('fill', color);
    g.appendChild(body);
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, r = R * (1.1 + Math.random() * 0.8);
      const dot = document.createElementNS(ns, 'ellipse');
      dot.setAttribute('cx', (Math.cos(a) * r).toFixed(1)); dot.setAttribute('cy', (Math.sin(a) * r * 0.42).toFixed(1));
      dot.setAttribute('rx', (2 + Math.random() * R * 0.12).toFixed(1)); dot.setAttribute('ry', (1.5 + Math.random() * R * 0.05).toFixed(1));
      dot.setAttribute('fill', color); g.appendChild(dot);
    }
    g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    g.setAttribute('class', 'splat');
    g.dataset.age = '0';
    svg.appendChild(g);
    gsap.fromTo(body, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.18, ease: 'back.out(2)' });
    return g;
  }
  ageSplats() {
    for (const g of [...this.splats.querySelectorAll('.splat')]) {
      const a = +g.dataset.age + 1; g.dataset.age = a;
      gsap.to(g, { opacity: Math.max(0, 0.85 - a * 0.16), duration: 0.6 });
      if (a > 6) g.remove();
    }
  }
}

// Comic stamp word, e.g. "CHOMP!" — HTML so it uses the display font.
export function stamp(layer, x, y, text, color, rot = -8, size = 1) {
  const el = document.createElement('div');
  el.className = 'stamp'; el.textContent = text;
  el.style.setProperty('--c', color); el.style.setProperty('--fs', (64 * size).toFixed(0) + 'px');
  layer.appendChild(el);
  gsap.set(el, { x, y, xPercent: -50, yPercent: -50, rotation: rot });
  gsap.timeline({ onComplete: () => el.remove() })
    .fromTo(el, { scale: 2.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.22, ease: 'back.out(3)' })
    .to(el, { y: y - 40, opacity: 0, duration: 0.5, ease: 'power2.in' }, '+=0.45');
}
