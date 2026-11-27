// Fading pointer-trail texture: soft radial dabs drawn into a small canvas
// that age out. Sampled by the hero shader to smear the mask edge.
import * as THREE from 'three';

const circOut = (x) => Math.sqrt(1 - Math.pow(x - 1, 2));

export class TrailTexture {
  constructor({ size = 512, maxAge = 600, radius = 0.095, intensity = 0.1, minForce = 0.5, blend = 'difference' } = {}) {
    Object.assign(this, { size, maxAge, radius, intensity, minForce, blend });
    this.trail = [];
    this.force = 0;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.clear();
  }

  clear() {
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = 'black';
    this.ctx.fillRect(0, 0, this.size, this.size);
  }

  add(x, y) {
    const last = this.trail[this.trail.length - 1];
    let force = this.force;
    if (last) {
      const dx = last.x - x, dy = last.y - y;
      force = Math.max(this.minForce, Math.min((dx * dx + dy * dy) * 1e4, 1));
      this.force = force;
    }
    this.trail.push({ x, y, age: 0, force });
  }

  update(dt) {
    this.clear();
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].age += dt * 1000;
      if (this.trail[i].age > this.maxAge) this.trail.splice(i, 1);
    }
    if (!this.trail.length) this.force = 0;
    const ctx = this.ctx;
    ctx.globalCompositeOperation = this.blend;
    for (const p of this.trail) {
      const a = p.age < this.maxAge * 0.3
        ? circOut(p.age / (this.maxAge * 0.3))
        : circOut(1 - (p.age - this.maxAge * 0.3) / (this.maxAge * 0.7));
      const r = this.size * this.radius * a * p.force;
      if (r <= 0) continue;
      const cx = p.x * this.size, cy = (1 - p.y) * this.size;
      const g = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${this.intensity})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }
}
