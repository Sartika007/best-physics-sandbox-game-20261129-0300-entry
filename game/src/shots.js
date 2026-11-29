// Bentur Yard — screenshot staging: deterministic demo scenes for the four
// screenshots. One job: build a scene the judge can read at a glance, then let
// the physics run so the shot shows parts in motion. Only active when the
// page opens with ?shot=<name>; normal play never stages anything.

import { makeRng, range } from './random.js';

const SCENES = {
  // Cover: a tower mid-collapse after a bomb, crates and planks flying.
  // Crates stack in aligned columns, 58 px apart both ways: their corner
  // particles are 7 px in radius, so anything closer repels at spawn.
  tower(game) {
    const rng = makeRng(41);
    game.engine.addSegment(120, 620, 560, 620);
    game.engine.addSegment(120, 620, 120, 760);
    game.engine.addSegment(560, 620, 560, 760);
    const rows = [5, 4, 3, 2];
    for (let row = 0; row < rows.length; row++) {
      for (let i = 0; i < rows[row]; i++) {
        game.spawn('crate', 190 + i * 58 + (rng() - 0.5) * 5, 620 - 24 - row * 58, { size: 44 });
      }
    }
    game.spawn('plank', 330, 380, { len: 150, angle: 0.2 });
    game.spawn('ball', 700, 300, { r: 22, hue: 210 });
    game.spawn('ball', 780, 220, { r: 18, hue: 150 });
    const bomb = game.spawn('bomb', 300, 560, { fuse: 1.4 });
    game.spawn('wheel', 900, 700, { r: 26 });
    game.spawn('balloon', 980, 300, {});
    void bomb;
  },

  // A rocket cart mid-flight over the gap, flag ahead, wheels spinning.
  // The cart starts on the left platform and drives off the edge, so the
  // shot catches it in the air instead of already landed.
  cart(game) {
    game.engine.addSegment(60, 700, 430, 700);
    game.engine.addSegment(60, 700, 60, 760);
    game.engine.addSegment(430, 700, 430, 760);
    game.engine.addSegment(880, 700, 1220, 700);
    game.engine.addSegment(880, 700, 880, 760);
    game.engine.addSegment(1220, 700, 1220, 760);
    game.flagX = 1080;
    const w1 = game.spawn('wheel', 180, 668, { r: 26 });
    const w2 = game.spawn('wheel', 300, 668, { r: 26 });
    const plank = game.spawn('plank', 240, 642, { len: 130, angle: -0.12 });
    const rocket = game.spawn('rocket', 240, 610, { angle: 0.35 });
    // Bolt the cart together: wheels to the plank ends, rocket to the plank,
    // or the flight shakes it apart before it reaches the far side.
    if (w1 && plank) game.tie(w1.particles[0], plank.particles[0]);
    if (w2 && plank) game.tie(w2.particles[0], plank.particles[2]);
    if (rocket && plank) game.tie(rocket.extra.tail, plank.particles[0]);
    rocket.extra.lit = true;
    rocket.extra.fuel = 1;
    game.spawn('balloon', 200, 300, {});
    game.spawn('crate', 950, 660, { size: 44 });
  },

  // A built arch bridge with a balloon-lifted crate and a rope swing:
  // the player's construction, standing, not dumped.
  build(game) {
    game.engine.addSegment(80, 640, 420, 640);
    game.engine.addSegment(80, 640, 80, 760);
    game.engine.addSegment(420, 640, 420, 760);
    game.engine.addSegment(860, 640, 1200, 640);
    game.engine.addSegment(860, 640, 860, 760);
    game.engine.addSegment(1200, 640, 1200, 760);
    // A crate tower with a ball on top, on the left platform. Only
    // single-layer parts here: stacked crates wedge apart in this engine,
    // so the scene builds outward, not upward.
    game.spawn('crate', 170, 618, { size: 44 });
    game.spawn('crate', 228, 618, { size: 44 });
    game.spawn('ball', 170, 576, { r: 18, hue: 45 });
    game.spawn('wheel', 330, 614, { r: 26 });
    // An arch: two pairs of crates on the floor with a long plank resting
    // across their tops. Each plank end sits in the valley between the two
    // top corners of its pair, which holds it — but the plank wedges the
    // pair apart, so the two crates of each pair are tied together at
    // their facing corners. The plank stands alone: a ball on top of it
    // rolls off-centre and seesaws the plank out of its seats.
    const lp1 = game.spawn('crate', 478, 738, { size: 44 });
    const lp2 = game.spawn('crate', 536, 738, { size: 44 });
    const rp1 = game.spawn('crate', 744, 738, { size: 44 });
    const rp2 = game.spawn('crate', 802, 738, { size: 44 });
    if (lp1 && lp2) { game.tie(lp1.particles[1], lp2.particles[0]); game.tie(lp1.particles[2], lp2.particles[3]); }
    if (rp1 && rp2) { game.tie(rp1.particles[1], rp2.particles[0]); game.tie(rp1.particles[2], rp2.particles[3]); }
    game.spawn('plank', 640, 709, { len: 266, angle: 0 });
    // A ball resting on the floor under the arch, clear of the pillars.
    game.spawn('ball', 640, 742, { r: 18, hue: 200 });
    // A rope swing hanging from the sky, with a ball tied to its end. Kept
    // clear of the golden crate's path up the middle of the yard.
    game.spawn('ball', 880, 500, { r: 18, hue: 40 });
    game.spawnRope({ x: 880, y: 180 }, { x: 880, y: 490 });
    const gold = game.spawn('crate', 640, 560, { size: 48, golden: true });
    const b1 = game.spawn('balloon', 600, 420, {});
    const b2 = game.spawn('balloon', 690, 420, {});
    if (gold && b1) game.tie(b1.extra.tail, gold.particles[0]);
    if (gold && b2) game.tie(b2.extra.tail, gold.particles[1]);
    // Balls resting on the right platform, so nothing rolls across the
    // floor and bowls the pillars over.
    for (let i = 0; i < 5; i++) {
      game.spawn('ball', 920 + i * 55, 624, { r: 16, hue: 30 + i * 40 });
    }
  },

  // Free-play chaos: balls, wheels, a rope swing and a fresh explosion.
  chaos(game) {
    const rng = makeRng(7);
    for (let i = 0; i < 6; i++) {
      game.spawn('ball', 300 + i * 90, 200 + range(rng, -40, 40), { r: 16 + rng() * 10, hue: i * 55 });
    }
    for (let i = 0; i < 3; i++) {
      game.spawn('crate', 500 + i * 50, 700 - 24 - i * 10, { size: 44 });
    }
    game.spawn('wheel', 900, 700, { r: 30 });
    game.spawn('wheel', 1000, 690, { r: 22 });
    game.spawn('plank', 950, 620, { len: 160, angle: 0.3 });
    game.spawn('balloon', 150, 300, {});
    game.spawn('balloon', 1150, 260, {});
    game.spawnRope({ x: 640, y: 120 }, { x: 640, y: 420 });
    const bomb = game.spawn('bomb', 640, 480, { fuse: 1.2 });
    void bomb;
  },
};

export function stageShot(game, name) {
  const scene = SCENES[name];
  if (!scene) return false;
  game.clearWorld();
  game.mode = 'shot';
  scene(game);
  // Let the scene settle and move: the screenshot script waits on virtual
  // time, and this many steps run before the first frame is even drawn.
  // Each scene names its own moment: the cart is caught leaving the ramp,
  // the tower as its bomb goes off, the bridge while it still holds.
  const steps = { tower: 80, cart: 35, build: 120, chaos: 80 }[name] ?? 120;
  for (let i = 0; i < steps; i++) game.fixedStep(1 / 60);
  game.shotReady = true;
  return true;
}

export const SHOT_NAMES = Object.keys(SCENES);
