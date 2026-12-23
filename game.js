/* Comet Game: rotation, thrust, firing, lives, score, reset and distance-based collisions.
   One class runs three ways: ambient sky, self-playing preview, and the playable game. */
window.CometGame = class {
  constructor(canvas, { mode = 'ambient', floor = 1, count = 5, scale = 1 } = {}) {
    Object.assign(this, { canvas, mode, floor, count, scale, keys: {}, on: {}, night: 0 });
    this.g = canvas.getContext('2d');
    this.stars = Array.from({ length: 130 }, () => [Math.random(), Math.random() * .75, Math.random() * 1.3 + .4]);
    this.resize(); this.reset();
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2), r = this.canvas;
    this.w = r.clientWidth || 1; this.h = r.clientHeight || 1;
    r.width = this.w * d; r.height = this.h * d; this.g.setTransform(d, 0, 0, d, 0, 0);
    this.H = this.h * this.floor;
  }
  reset(mode = this.mode) {
    this.mode = mode; this.score = 0; this.lives = 3; this.wave = 0;
    this.bullets = []; this.sparks = []; this.comets = [];
    this.spawnShip(); this.nextWave(); this.tell();
  }
  tell() { this.on.change?.(this.score, this.lives); }
  spawnShip() { this.ship = { x: this.w / 2, y: this.H / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 2.2, cool: 0 }; }
  nextWave() {
    this.wave++;
    const n = this.mode === 'play' ? 3 + this.wave : this.count;
    for (let i = 0; i < n; i++) {
      const ambient = this.mode === 'ambient', left = Math.random() < .5;
      this.addComet(ambient ? Math.random() * this.w : left ? 0 : this.w, Math.random() * this.H, (ambient ? 9 + Math.random() * 13 : 30) * this.scale);
    }
  }
  addComet(x, y, r) {
    const slow = this.mode === 'ambient', sp = (slow ? 14 : 34 + 12 * Math.min(this.wave, 6)) * (1.5 - r / 60), a = slow ? 2.75 + Math.random() * .3 : Math.random() * 7;
    this.comets.push({ x, y, r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: 0, spin: Math.random() - .5,
      pts: Array.from({ length: 9 }, () => .78 + Math.random() * .3) });
  }
  fire() {
    const s = this.ship; if (s.cool > 0) return; s.cool = .2;
    this.bullets.push({ x: s.x + Math.cos(s.a) * 16, y: s.y + Math.sin(s.a) * 16, vx: Math.cos(s.a) * 460 + s.vx, vy: Math.sin(s.a) * 460 + s.vy, t: .95 });
  }
  burst(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 30 + Math.random() * 130; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: .7 }); } }
  autopilot(dt) {
    const s = this.ship; let best, bd = 1e9;
    for (const c of this.comets) { const d = Math.hypot(c.x - s.x, c.y - s.y); if (d < bd) { bd = d; best = c; } }
    if (!best) return;
    const lead = bd / 460, want = Math.atan2(best.y + best.vy * lead - s.y, best.x + best.vx * lead - s.x);
    const diff = Math.atan2(Math.sin(want - s.a), Math.cos(want - s.a));
    s.a += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff));
    if (Math.abs(diff) < .06 && Math.random() < dt * 3) this.fire();
  }
  step(dt) {
    const wrap = (o, m) => { if (o.x < -m) o.x = this.w + m; if (o.x > this.w + m) o.x = -m; if (o.y < -m) o.y = this.H + m; if (o.y > this.H + m) o.y = -m; };
    const move = o => { o.x += o.vx * dt; o.y += o.vy * dt; };
    for (const c of this.comets) { move(c); c.rot += c.spin * dt; wrap(c, c.r * 2); }
    for (const p of this.sparks) { move(p); p.t -= dt; }
    this.sparks = this.sparks.filter(p => p.t > 0);
    if (this.mode === 'ambient' || this.lives <= 0) return;

    const s = this.ship, k = this.keys;
    s.cool -= dt; s.safe -= dt;
    if (this.mode === 'auto') this.autopilot(dt);
    else {
      if (k.left) s.a -= 3.9 * dt;
      if (k.right) s.a += 3.9 * dt;
      if (k.up) { s.vx += Math.cos(s.a) * 300 * dt; s.vy += Math.sin(s.a) * 300 * dt; }
      if (k.fire) this.fire();
      const drag = Math.exp(-.7 * dt); s.vx *= drag; s.vy *= drag;
      move(s); wrap(s, 10);
    }
    for (const b of this.bullets) { move(b); b.t -= dt; wrap(b, 0); }
    for (const b of this.bullets) for (const c of this.comets) {
      if (c.dead || b.t <= 0 || Math.hypot(b.x - c.x, b.y - c.y) > c.r) continue;
      c.dead = true; b.t = 0; this.score += c.r > 20 * this.scale ? 20 : 50; this.burst(c.x, c.y, 12);
      if (c.r > 20 * this.scale) { this.addComet(c.x, c.y, c.r * .56); this.addComet(c.x, c.y, c.r * .56); }
      this.tell();
    }
    this.bullets = this.bullets.filter(b => b.t > 0);
    this.comets = this.comets.filter(c => !c.dead);
    if (this.mode === 'play' && s.safe <= 0 && this.comets.some(c => Math.hypot(c.x - s.x, c.y - s.y) < c.r + 9)) {
      this.burst(s.x, s.y, 26); this.lives--; this.tell();
      if (this.lives > 0) this.spawnShip(); else this.on.over?.(this.score);
    }
    if (!this.comets.length) this.nextWave();
  }
  draw(t) {
    const g = this.g; g.clearRect(0, 0, this.w, this.h);
    if (this.night > 0) { g.fillStyle = '#fff'; for (const [x, y, r] of this.stars) { g.globalAlpha = this.night * (.45 + r * .4); g.fillRect(x * this.w, y * this.h, r * 1.4, r * 1.4); } g.globalAlpha = 1; }
    for (const c of this.comets) {
      const v = Math.hypot(c.vx, c.vy) || 1, ux = -c.vx / v, uy = -c.vy / v, L = c.r * 5;
      const f = g.createLinearGradient(c.x, c.y, c.x + ux * L, c.y + uy * L);
      f.addColorStop(0, '#fff0f7cc'); f.addColorStop(.35, '#ff9cc677'); f.addColorStop(1, '#ff9cc600');
      g.fillStyle = f; g.beginPath(); g.moveTo(c.x - uy * c.r * .9, c.y + ux * c.r * .9); g.lineTo(c.x + ux * L, c.y + uy * L); g.lineTo(c.x + uy * c.r * .9, c.y - ux * c.r * .9); g.fill();
      const pt = i => { const a = c.rot + i / 9 * Math.PI * 2, r = c.r * c.pts[i % 9]; return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, a]; };
      for (let i = 0; i < 9; i++) {
        const p = pt(i), q = pt(i + 1), lit = .5 + .5 * Math.cos(p[2] + 2.4);
        g.fillStyle = g.strokeStyle = `hsl(${325 + lit * 12} ${58 + lit * 30}% ${36 + lit * 46}%)`; g.lineWidth = .7;
        g.beginPath(); g.moveTo(c.x - c.r * .15, c.y - c.r * .15); g.lineTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.closePath(); g.fill(); g.stroke();
      }
    }
    for (const p of this.sparks) { g.globalAlpha = p.t / .7; g.fillStyle = '#fff'; g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
    g.globalAlpha = 1;
    if (this.mode === 'ambient' || this.lives <= 0) return;
    g.fillStyle = '#fff'; for (const b of this.bullets) { g.beginPath(); g.arc(b.x, b.y, 3, 0, 7); g.fill(); }
    const s = this.ship; if (this.mode === 'play' && s.safe > 0 && Math.floor(t * 9) % 2) return;
    g.save(); g.translate(s.x, s.y); g.rotate(s.a); g.lineJoin = 'round';
    const poly = (fill, ...p) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i+1]); g.closePath(); g.fill(); };
    if (this.keys.up && this.mode === 'play') poly('#ffd84d', -10, -5, -22 - Math.random() * 10, 0, -10, 5);
    poly('#b5376f', -4, -6, -15, -13, -11, 0, -15, 13, -4, 6);
    poly('#fff', 20, 0, 8, -7, -11, -6, -11, 6, 8, 7); poly('#d9d4f5', 20, 0, -11, 0, -11, 6, 8, 7);
    g.fillStyle = '#1d3fc4'; g.beginPath(); g.arc(5, 0, 3.2, 0, 7); g.fill(); g.restore();
  }
};
