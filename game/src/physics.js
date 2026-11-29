// Bentur Yard — the physics engine: verlet particles, distance constraints
// and collisions against static segments. One job: step the world forward.
// Bodies are built in parts.js; this file only knows particles, constraints
// and static segments, so the engine stays independent of what things look like.

import { PHYSICS, WORLD } from './config.js';

export class Engine {
  constructor() {
    this.particles = []; // {x,y,px,py,invMass,r,pinned,group,kind,dead}
    this.constraints = []; // {a,b,rest,stiffness,breakAt,broken}
    this.segments = []; // static {x1,y1,x2,y2,oneWay}
    this.gravity = PHYSICS.gravity;
    this.wind = 0; // px/s^2 sideways push, set by the UI
    this.time = 0;
    this.shake = 0; // screen shake, decays every step
    this.events = []; // {type,x,y,power} — impacts and breaks, read by audio/render
  }

  addParticle(p) {
    if (this.particles.length >= PHYSICS.maxParticles) return null;
    const particle = {
      x: p.x, y: p.y, px: p.x, py: p.y,
      invMass: p.invMass ?? 1,
      r: p.r ?? 0,
      pinned: !!p.pinned,
      group: p.group ?? 0,
      kind: p.kind ?? 'dot',
      dead: false,
    };
    this.particles.push(particle);
    return particle;
  }

  addConstraint(a, b, stiffness = 1, breakAt = 0) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rest = Math.hypot(dx, dy) || 1;
    const c = { a, b, rest, stiffness, breakAt, broken: false };
    this.constraints.push(c);
    return c;
  }

  addSegment(x1, y1, x2, y2, oneWay = false) {
    const seg = { x1, y1, x2, y2, oneWay };
    this.segments.push(seg);
    return seg;
  }

  // Remove a whole group (one part) and every constraint touching it.
  removeGroup(group) {
    for (const p of this.particles) if (p.group === group) p.dead = true;
    this.constraints = this.constraints.filter(
      (c) => c.a.group !== group && c.b.group !== group,
    );
    this.particles = this.particles.filter((p) => !p.dead);
  }

  clearDynamic() {
    this.particles = [];
    this.constraints = [];
    this.events = [];
  }

  step(dt) {
    this.time += dt;
    this.events.length = 0;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    // 1. Integrate: verlet with gravity, wind and drag.
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      const vx = (p.x - p.px) * PHYSICS.airDrag;
      const vy = (p.y - p.py) * PHYSICS.airDrag;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + this.wind * dt * dt;
      p.y += vy + this.gravity * dt * dt;
    }

    // 2. Relax constraints, several passes. Breakable ones snap and report.
    for (let iter = 0; iter < PHYSICS.iterations; iter++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const dx = c.b.x - c.a.x;
        const dy = c.b.y - c.a.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        if (c.breakAt > 0 && dist > c.rest * c.breakAt) {
          c.broken = true;
          this.events.push({ type: 'snap', x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2, power: 1 });
          continue;
        }
        const diff = (dist - c.rest) / dist;
        const w1 = c.a.invMass;
        const w2 = c.b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        // Split the correction by inverse mass, so a heavy particle moves
        // less than a light one and a pinned particle not at all.
        const ox = dx * diff * c.stiffness;
        const oy = dy * diff * c.stiffness;
        if (!c.a.pinned) { c.a.x += (ox * w1) / sum; c.a.y += (oy * w1) / sum; }
        if (!c.b.pinned) { c.b.x -= (ox * w2) / sum; c.b.y -= (oy * w2) / sum; }
      }
    }
    // Drop broken constraints so they stop being solved.
    if (this.constraints.some((c) => c.broken)) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }

    // 3. Collisions: particles against static segments, then circle pairs.
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      this.collideSegments(p, dt);
    }
    this.collideCircles(dt);

    // 4. World bounds: floor, walls and ceiling.
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      const r = p.r;
      if (p.y + r > WORLD.floorY) {
        const impact = Math.abs(p.y - p.py);
        if (impact > 7) this.events.push({ type: 'thud', x: p.x, y: WORLD.floorY, power: Math.min(1, impact / 26) });
        p.y = WORLD.floorY - r;
        p.py = p.y + (p.y - p.py) * -PHYSICS.restitution;
        p.px = p.x - (p.x - p.px) * PHYSICS.groundFriction;
      }
      if (p.x - r < WORLD.leftWall) {
        p.x = WORLD.leftWall + r;
        p.px = p.x + (p.x - p.px) * PHYSICS.wallFriction;
      }
      if (p.x + r > WORLD.rightWall) {
        p.x = WORLD.rightWall - r;
        p.px = p.x + (p.x - p.px) * PHYSICS.wallFriction;
      }
      if (p.y - r < 4) {
        p.y = 4 + r;
        p.py = p.y;
      }
    }
  }

  collideSegments(p, dt) {
    const r = p.r;
    for (const s of this.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t;
      const cy = s.y1 + dy * t;
      const ddx = p.x - cx;
      const ddy = p.y - cy;
      const dist = Math.hypot(ddx, ddy);
      if (dist >= r || dist === 0) continue;
      // One-way platforms only catch a particle falling onto them.
      if (s.oneWay && p.py - p.y > 0 === false && p.y - p.py < -1) continue;
      const nx = ddx / (dist || 1);
      const ny = ddy / (dist || 1);
      const push = r - dist;
      p.x += nx * push;
      p.y += ny * push;
      // Reflect the velocity component along the normal, with restitution.
      const vx = p.x - p.px;
      const vy = p.y - p.py;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        const impact = -vn;
        if (impact > 7) this.events.push({ type: 'thud', x: p.x, y: p.y, power: Math.min(1, impact / 26) });
        p.px = p.x - (vx - nx * vn * (1 + PHYSICS.restitution));
        p.py = p.y - (vy - ny * vn * (1 + PHYSICS.restitution));
        // Tangential friction on the bounce.
        p.px = p.x - (p.x - p.px) * PHYSICS.groundFriction;
      }
    }
  }

  collideCircles(dt) {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.dead || a.r <= 0) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.dead || b.r <= 0 || a.group === b.group) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const dist = Math.sqrt(d2);
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (min - dist) / 2;
        const w1 = a.invMass;
        const w2 = b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        if (!a.pinned) { a.x -= nx * overlap * (w1 / sum) * 2; a.y -= ny * overlap * (w1 / sum) * 2; }
        if (!b.pinned) { b.x += nx * overlap * (w2 / sum) * 2; b.y += ny * overlap * (w2 / sum) * 2; }
      }
    }
  }

  // Radial blast: every particle inside the radius is shoved away from (x, y).
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.pinned || p.dead) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > radius) continue;
      const fall = 1 - dist / radius;
      const kick = power * fall * 0.9;
      p.px = p.x - (dx / dist) * kick;
      p.py = p.y - (dy / dist) * kick;
    }
    this.shake = Math.min(14, this.shake + power * 0.05);
    this.events.push({ type: 'boom', x, y, power: 1 });
  }
}
