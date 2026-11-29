// Bentur Yard — part factories: every thing the player can spawn, built from
// the engine's particles and constraints. One job: turn a spawn request into
// a group of particles with a render record. A part is identified by its
// group id; the renderer and the challenges read part.kind and part.particles.

import { WORLD } from './config.js';

let nextGroup = 1;

export function makePart(engine, kind, x, y, opts = {}) {
  const group = nextGroup++;
  const part = { id: group, kind, x, y, angle: opts.angle ?? 0, opts, particles: [], extra: {} };
  const add = (p) => {
    const particle = engine.addParticle({ ...p, group });
    if (particle) part.particles.push(particle);
    return particle;
  };
  const link = (a, b, stiffness = 1, breakAt = 0) =>
    a && b ? engine.addConstraint(a, b, stiffness, breakAt) : null;

  if (kind === 'crate') {
    // A rigid box: four corner particles, edges plus both diagonals.
    const s = opts.size ?? 44;
    const m = 1 / (opts.mass ?? 1.2);
    const hw = s / 2;
    const c = Math.cos(part.angle);
    const sn = Math.sin(part.angle);
    const corner = (lx, ly) => add({
      x: x + lx * c - ly * sn, y: y + lx * sn + ly * c,
      invMass: m, r: 7, kind: 'crate',
    });
    const tl = corner(-hw, -hw);
    const tr = corner(hw, -hw);
    const br = corner(hw, hw);
    const bl = corner(-hw, hw);
    link(tl, tr); link(tr, br); link(br, bl); link(bl, tl);
    link(tl, br, 0.9); link(tr, bl, 0.9);
    part.extra.size = s;
    part.extra.golden = !!opts.golden;
  } else if (kind === 'plank') {
    // A beam: end particles, a middle particle so it can rest on a support
    // anywhere along its length, and a stiff spine, breakable under strain.
    const len = opts.len ?? 120;
    const m = 1 / (opts.mass ?? 0.8);
    const c = Math.cos(part.angle);
    const sn = Math.sin(part.angle);
    const at = (t) => add({
      x: x + (len / 2) * t * c, y: y + (len / 2) * t * sn,
      invMass: m, r: 5, kind: 'plank',
    });
    const a = at(-1);
    const mid = at(0);
    const b = at(1);
    link(a, mid, 1, 0);
    link(mid, b, 1, 0);
    link(a, b, 1, 1.7);
    part.extra.len = len;
  } else if (kind === 'ball') {
    const r = opts.r ?? 20;
    add({ x, y, invMass: 1 / (opts.mass ?? 1), r, kind: 'ball' });
    part.extra.r = r;
    part.extra.hue = opts.hue ?? 0;
  } else if (kind === 'wheel') {
    // A motor wheel: a rolling circle. When its motor is on it spins itself
    // forward, so a plank on two wheels becomes a cart.
    const r = opts.r ?? 26;
    const w = add({ x, y, invMass: 1 / (opts.mass ?? 1.4), r, kind: 'wheel' });
    part.extra.r = r;
    part.extra.motor = false;
    part.extra.spin = 0;
    part.extra.wheel = w;
  } else if (kind === 'balloon') {
    // A lifting balloon: one particle pulled upward, with a string particle
    // below it that other parts can hang from. The lift is an upward
    // acceleration applied to the balloon and to whatever it is tied to, so
    // a balloon can lift a load heavier than itself.
    const lift = opts.lift ?? 1850;
    const top = add({ x, y, invMass: 1 / 0.4, r: 24, kind: 'balloon' });
    const tail = add({ x, y: y + 46, invMass: 1 / 0.3, r: 4, kind: 'balloon' });
    link(top, tail, 1, 0);
    part.extra.lift = lift;
    part.extra.top = top;
    part.extra.tail = tail;
  } else if (kind === 'rocket') {
    // A thrust tube: two particles so it has a direction, lit by the player.
    const len = 46;
    const c = Math.cos(part.angle);
    const sn = Math.sin(part.angle);
    const a = add({ x: x - (len / 2) * c, y: y - (len / 2) * sn, invMass: 1 / 0.6, r: 6, kind: 'rocket' });
    const b = add({ x: x + (len / 2) * c, y: y + (len / 2) * sn, invMass: 1 / 0.6, r: 6, kind: 'rocket' });
    link(a, b, 1, 0);
    part.extra.len = len;
    part.extra.lit = false;
    part.extra.fuel = 1;
    part.extra.nose = b;
    part.extra.tail = a;
  } else if (kind === 'bomb') {
    const b = add({ x, y, invMass: 1 / 0.9, r: 14, kind: 'bomb' });
    part.extra.fuse = opts.fuse ?? 2.2;
    part.extra.body = b;
  } else if (kind === 'rope') {
    // A rope between two points: a chain of small particles. When the second
    // point names a part, the rope ties onto it; otherwise it pins to the sky.
    const from = opts.from ?? { x, y };
    const to = opts.to ?? { x: x + 90, y: y + 60 };
    const segs = opts.segs ?? 7;
    let prev = engine.addParticle({ x: from.x, y: from.y, invMass: 0, r: 3, pinned: true, group, kind: 'rope' });
    if (prev) part.particles.push(prev);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const p = add({
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        invMass: 1 / 0.25, r: 3, kind: 'rope',
      });
      link(prev, p, 1, 0);
      prev = p;
    }
    part.extra.end = prev;
  } else if (kind === 'pin') {
    add({ x, y, invMass: 0, r: 6, pinned: true, kind: 'pin' });
  }

  part.engine = engine;
  return part;
}

// The centre of a part, for scoring, labels and the camera.
export function partCenter(part) {
  if (!part.particles.length) return { x: part.x, y: part.y };
  let sx = 0;
  let sy = 0;
  for (const p of part.particles) { sx += p.x; sy += p.y; }
  return { x: sx / part.particles.length, y: sy / part.particles.length };
}

// The angle of a two-particle part (plank, rocket), for drawing.
export function partAngle(part) {
  if (part.particles.length < 2) return part.angle;
  const a = part.particles[0];
  const b = part.particles[part.particles.length - 1];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export { WORLD };
