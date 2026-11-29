// Bentur Yard — challenge contracts: staged scenes with a goal, a score and
// stars. One job: set a challenge up, watch the world, and say when it is won.
// Free play is the default mode; a challenge is a scene plus a win test.

import { WORLD, CHALLENGES } from './config.js';
import { makePart, partCenter } from './parts.js';

export class ChallengeManager {
  constructor(game) {
    this.game = game;
    this.active = null; // {def, startedAt, progress, done, stars, message}
    this.bombsLeft = 0;
    this.holdTime = 0;
    this.bestCartX = 0;
  }

  list() {
    return CHALLENGES;
  }

  start(id) {
    const def = CHALLENGES.find((c) => c.id === id);
    if (!def) return false;
    const g = this.game;
    g.clearWorld();
    this.active = { def, startedAt: g.engine.time, progress: 0, done: false, stars: 0, message: '' };
    this.bombsLeft = 0;
    this.holdTime = 0;
    this.bestCartX = 0;

    if (id === 'topple') {
      // A tower of crates on a raised platform, with a gap the player must
      // bridge or bomb across. Three bombs, eight crates to knock off.
      g.engine.addSegment(120, 620, 520, 620);
      g.engine.addSegment(120, 620, 120, 760);
      g.engine.addSegment(520, 620, 520, 760);
      const rng = g.rng;
      for (let row = 0; row < 4; row++) {
        const n = 4 - Math.min(row, 2);
        for (let i = 0; i < n; i++) {
          const jitter = (rng() - 0.5) * 6;
          g.spawn('crate', 200 + i * 58 + jitter, 620 - 24 - row * 58, { size: 44 });
        }
      }
      g.spawn('crate', 320, 620 - 24 - 4 * 46, { size: 44 });
      this.bombsLeft = 3;
      g.scrap += 45; // three bombs' worth, on the house
    } else if (id === 'launch') {
      // A launch ramp, a gap, and a red flag on the far side. The player
      // builds the cart; the ramp and flag are part of the scene.
      g.engine.addSegment(60, 700, 430, 700);
      g.engine.addSegment(60, 700, 60, 760);
      g.engine.addSegment(430, 700, 430, 760);
      g.engine.addSegment(880, 700, 1220, 700);
      g.engine.addSegment(880, 700, 880, 760);
      g.engine.addSegment(1220, 700, 1220, 760);
      g.flagX = 1080;
      // A starter chassis so the player is one rocket away from a first run.
      const wheelA = g.spawn('wheel', 180, 668, { r: 26 });
      const wheelB = g.spawn('wheel', 300, 668, { r: 26 });
      const plank = g.spawn('plank', 240, 642, { len: 130, angle: 0 });
      if (wheelA && plank) g.tie(wheelA.particles[0], plank.particles[0]);
      if (wheelB && plank) g.tie(wheelB.particles[0], plank.particles[2]);
      void wheelA; void wheelB; void plank;
      g.scrap += 60;
    } else if (id === 'lift') {
      // A golden crate on the floor, a target line high above it, balloons
      // to tie on. Hold the crate above the line for ten seconds. The two
      // starter balloons arrive already tied to the crate's top corners.
      const gold = g.spawn('crate', 640, WORLD.floorY - 24, { size: 48, golden: true });
      const balA = g.spawn('balloon', 560, 420, {});
      const balB = g.spawn('balloon', 720, 420, {});
      if (gold && balA) g.tie(balA.extra.tail, gold.particles[0]);
      if (gold && balB) g.tie(balB.extra.tail, gold.particles[1]);
      g.liftLineY = 300;
      g.scrap += 40;
    }
    g.mode = 'challenge';
    return true;
  }

  quit() {
    this.active = null;
    this.game.mode = 'free';
    this.game.clearWorld();
    this.game.stageFreePlay();
  }

  // Called every frame while a challenge runs. Returns a fresh event string
  // when something worth announcing happens, else ''.
  update(dt) {
    const g = this.game;
    const a = this.active;
    if (!a || a.done) return '';
    if (a.def.id === 'topple') {
      let off = 0;
      for (const part of g.parts) {
        if (part.kind !== 'crate') continue;
        const c = partCenter(part);
        if (c.y > 640 || c.x < 100 || c.x > 540) off++;
      }
      a.progress = off;
      if (off >= a.def.target) return this.complete(3, `Menara runtuh! ${off} peti jatuh.`);
      if (g.parts.filter((p) => p.kind === 'bomb').length === 0 && this.bombsLeft === 0 && g.engine.time - a.startedAt > 6) {
        // No bombs left and the tower still stands: the run is spent.
        if (off >= 5) return this.complete(1, `Hampir! ${off} peti jatuh — coba lagi.`);
        return this.complete(0, `Menara masih berdiri. ${off} peti jatuh.`);
      }
    } else if (a.def.id === 'launch') {
      let best = 0;
      for (const part of g.parts) {
        if (part.kind === 'wheel' || part.kind === 'plank') {
          const c = partCenter(part);
          best = Math.max(best, c.x);
        }
      }
      this.bestCartX = Math.max(this.bestCartX, best);
      a.progress = this.bestCartX >= (g.flagX ?? 1080) ? 1 : 0;
      if (this.bestCartX >= (g.flagX ?? 1080)) {
        return this.complete(3, 'Kereta melewati bendera merah!');
      }
      if (this.bestCartX > 700) a.progress = 0.5;
    } else if (a.def.id === 'lift') {
      const gold = g.parts.find((p) => p.kind === 'crate' && p.extra.golden);
      if (gold) {
        const c = partCenter(gold);
        if (c.y < (g.liftLineY ?? 300)) {
          this.holdTime += dt;
          a.progress = Math.min(1, this.holdTime / a.def.target);
          if (this.holdTime >= a.def.target) return this.complete(3, 'Peti emas melayang 10 detik!');
        } else {
          this.holdTime = Math.max(0, this.holdTime - dt * 2);
          a.progress = Math.min(1, this.holdTime / a.def.target);
        }
      }
    }
    return '';
  }

  complete(stars, message) {
    const a = this.active;
    a.done = true;
    a.stars = stars;
    a.message = message;
    const g = this.game;
    if (stars > 0) {
      const payout = Math.round(a.def.reward * (stars / 3));
      g.scrap += payout;
      g.score += payout * 10;
      g.announce(`${message} +${payout} scrap`);
    } else {
      g.announce(message);
    }
    g.stats.challengesDone += stars > 0 ? 1 : 0;
    return message;
  }
}
