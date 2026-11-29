// Bentur Yard — the game: owns the engine, the parts, the economy, the loop
// and the HUD. One job: wire the modules together and run the frame.
// Play: pick a tool, click to spawn, drag to move, click a rocket to light
// it, click a bomb to blow it, click a wheel to start its motor.

import { WORLD, PHYSICS, PALETTE, TOOLS, PART_COST, STARTING_SCRAP, SCRAP_TRICKLE } from './config.js';
import { Engine } from './physics.js';
import { makePart, partCenter } from './parts.js';
import { makeRng } from './random.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { ChallengeManager } from './challenges.js';
import { stageShot } from './shots.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.engine = new Engine();
    this.renderer = new Renderer(canvas);
    this.sounds = new SoundBank();
    this.challenges = new ChallengeManager(this);
    this.parts = [];
    this.rng = makeRng(20261129);
    this.mode = 'free';
    this.selectedTool = 'drag';
    this.scrap = STARTING_SCRAP;
    this.score = 0;
    this.paused = false;
    this.slowMo = false;
    this.windLevel = 0;
    this.gravityFlipped = false;
    this.mouse = { x: 0, y: 0, in: false, down: false };
    this.grabbed = null;
    this.flagX = 0;
    this.liftLineY = 0;
    this.shotReady = false;
    this.stats = { spawned: 0, removed: 0, explosions: 0, challengesDone: 0 };
    this.announceTimer = 0;
    this.input = new Input(this, canvas);
    this.lastTime = 0;
    this.accumulator = 0;
  }

  // ---- world setup -------------------------------------------------------

  clearWorld() {
    this.engine.clearDynamic();
    this.engine.segments = [];
    this.parts = [];
    this.grabbed = null;
    this.flagX = 0;
    this.liftLineY = 0;
  }

  stageFreePlay() {
    // The opening yard: two platforms, a starter tower, loose balls and a
    // wheel, so the first screen already shows a sandbox in motion.
    this.engine.addSegment(120, 640, 460, 640);
    this.engine.addSegment(820, 640, 1160, 640);
    this.engine.addSegment(120, 640, 120, 760);
    this.engine.addSegment(460, 640, 460, 760);
    this.engine.addSegment(820, 640, 820, 760);
    this.engine.addSegment(1160, 640, 1160, 760);
    // Two crates side by side (58 px apart, so their corner particles
    // touch without overlapping), a ball, a wheel and a balloon to play
    // with. Nothing stacked: stacked crates wedge apart in this engine.
    this.spawn('crate', 200, 616, { size: 44 });
    this.spawn('crate', 258, 616, { size: 44 });
    this.spawn('ball', 640, 300, { r: 20, hue: 200 });
    this.spawn('ball', 700, 220, { r: 16, hue: 40 });
    this.spawn('wheel', 980, 700, { r: 26 });
    this.spawn('balloon', 1080, 300, {});
    this.mode = 'free';
  }

  resetScene() {
    this.clearWorld();
    this.challenges.active = null;
    this.stageFreePlay();
    this.announce('Yard reset.');
    this.syncHud();
  }

  // ---- spawning ----------------------------------------------------------

  spawn(kind, x, y, opts = {}) {
    if (this.parts.length >= PHYSICS.maxParts) {
      this.announce('Too many parts — erase something first.');
      return null;
    }
    const part = makePart(this.engine, kind, x, y, opts);
    if (!part || !part.particles.length) return null;
    this.parts.push(part);
    this.stats.spawned++;
    return part;
  }

  spawnAtTool(x, y) {
    const tool = this.selectedTool;
    if (tool === 'drag' || tool === 'erase' || tool === 'rope') return null;
    const cost = PART_COST[tool] ?? 0;
    if (this.scrap < cost) {
      this.announce(`Not enough scrap — ${tool} costs ${cost}.`);
      this.sounds.play({ type: 'click' });
      return null;
    }
    const opts = {};
    if (tool === 'ball') opts.hue = Math.floor(this.rng() * 360);
    if (tool === 'balloon') opts.hue = this.rng() < 0.5 ? 0 : 1;
    if (tool === 'plank') opts.angle = 0;
    if (tool === 'rocket') opts.angle = 0;
    const part = this.spawn(tool, x, y, opts);
    if (!part) return null;
    this.scrap -= cost;
    this.score += 2;
    if (tool === 'balloon') this.attachBalloon(part);
    if (tool === 'bomb' && this.challenges.active?.def.id === 'topple') {
      this.challenges.bombsLeft = Math.max(0, this.challenges.bombsLeft - 1);
    }
    this.sounds.play({ type: 'pop' });
    this.syncHud();
    return part;
  }

  // A balloon spawned near a part ties its tail to that part, so the player
  // can lift crates by dropping a balloon on top of them.
  attachBalloon(balloon) {
    const tail = balloon.extra.tail;
    if (!tail) return;
    let best = null;
    let bestD = 90;
    for (const part of this.parts) {
      if (part === balloon) continue;
      for (const p of part.particles) {
        const d = Math.hypot(p.x - tail.x, p.y - tail.y);
        if (d < bestD) { bestD = d; best = p; }
      }
    }
    if (best) {
      this.engine.addConstraint(tail, best, 1, 0);
      this.announce('Balloon tied on.');
    }
  }

  tie(a, b) {
    return this.engine.addConstraint(a, b, 1, 0);
  }

  spawnRope(from, to) {
    const cost = PART_COST.rope;
    if (this.scrap < cost) {
      this.announce(`Not enough scrap — rope costs ${cost}.`);
      return null;
    }
    // Either end near a part ties onto it instead of pinning to the sky.
    const fromPt = this.nearestParticle(from.x, from.y, 70);
    const toPt = this.nearestParticle(to.x, to.y, 70);
    const part = this.spawn('rope', 0, 0, {
      from: fromPt ? { x: fromPt.x, y: fromPt.y } : from,
      to: toPt ? { x: toPt.x, y: toPt.y } : to,
      segs: 7,
    });
    if (!part) return null;
    if (fromPt) {
      // Replace the pinned first particle with a tie to the part.
      const first = part.particles[0];
      first.pinned = false;
      first.invMass = fromPt.invMass;
      this.engine.addConstraint(first, fromPt, 1, 0);
    }
    if (toPt) this.engine.addConstraint(part.extra.end, toPt, 1, 0);
    this.scrap -= cost;
    this.score += 2;
    this.syncHud();
    return part;
  }

  nearestParticle(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const part of this.parts) {
      for (const pt of part.particles) {
        if (pt.pinned) continue;
        const d = Math.hypot(pt.x - x, pt.y - y);
        if (d < bestD) { bestD = d; best = pt; }
      }
    }
    return best;
  }

  removePart(part) {
    this.engine.removeGroup(part.id);
    this.parts = this.parts.filter((p) => p !== part);
    if (this.grabbed?.part === part) this.grabbed = null;
    this.stats.removed++;
    this.syncHud();
  }

  detonate(bomb) {
    const c = partCenter(bomb);
    this.engine.explode(c.x, c.y, 190, 26);
    this.renderer.burst(c.x, c.y, 42, '#ff9d2e', 320, 5);
    this.renderer.burst(c.x, c.y, 24, '#e5484d', 220, 4);
    this.renderer.smoke(c.x, c.y, 10);
    this.sounds.play({ type: 'boom' });
    this.stats.explosions++;
    this.removePart(bomb);
  }

  // ---- simulation ----------------------------------------------------------

  fixedStep(dt) {
    // Per-part forces, applied before the engine integrates.
    for (const part of this.parts) {
      if (part.kind === 'balloon' && part.extra.top) {
        // Buoyancy: the lift acceleration goes to the balloon and to every
        // particle tied to its tail, so the whole load rises together.
        const lifted = new Set([part.extra.top, part.extra.tail]);
        for (const c of this.engine.constraints) {
          if (c.a === part.extra.tail) lifted.add(c.b);
          else if (c.b === part.extra.tail) lifted.add(c.a);
        }
        for (const p of lifted) {
          if (p) p.py += part.extra.lift * dt * dt;
        }
      } else if (part.kind === 'rocket' && part.extra.lit && part.extra.fuel > 0) {
        const nose = part.extra.nose;
        const tail = part.extra.tail;
        if (nose && tail) {
          const dx = nose.x - tail.x;
          const dy = nose.y - tail.y;
          const len = Math.hypot(dx, dy) || 1;
          const thrust = 2600 * dt * dt;
          for (const p of part.particles) {
            p.px -= (dx / len) * thrust;
            p.py -= (dy / len) * thrust;
          }
          part.extra.fuel -= dt / 3.5;
          if (Math.random() < 0.6) {
            this.renderer.fx.push({
              x: tail.x, y: tail.y, vx: -(dx / len) * 120, vy: -(dy / len) * 120 + 40,
              life: 0, max: 0.4, size: 5, color: '#ffb14e', kind: 'dot',
            });
          }
          if (part.extra.fuel <= 0) part.extra.lit = false;
        }
      } else if (part.kind === 'wheel' && part.extra.motor) {
        const w = part.extra.wheel;
        if (w) {
          w.px -= 620 * dt * dt;
          part.extra.spin = (part.extra.spin || 0) + dt * 9;
        }
      } else if (part.kind === 'bomb') {
        part.extra.fuse -= dt;
        if (part.extra.fuse <= 0) this.detonate(part);
      }
    }

    for (let s = 0; s < PHYSICS.substeps; s++) this.engine.step(dt / PHYSICS.substeps);

    // Engine events become sound and effects.
    for (const ev of this.engine.events) {
      if (ev.type === 'thud' && ev.power > 0.45) {
        this.sounds.play(ev);
        this.renderer.burst(ev.x, ev.y, 3, 'rgba(200,190,170,0.8)', 60, 3);
      } else if (ev.type === 'boom') {
        this.sounds.play(ev);
      } else if (ev.type === 'snap') {
        this.sounds.play(ev);
      }
    }

    if (this.mode === 'free') this.scrap += SCRAP_TRICKLE * dt;
    if (this.mode === 'challenge') this.challenges.update(dt);
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000 || 0.016);
    this.lastTime = now;
    if (!this.paused) {
      const scaled = this.slowMo ? dt * 0.35 : dt;
      this.accumulator += scaled;
      const step = 1 / 60;
      let n = 0;
      while (this.accumulator >= step && n < 4) {
        this.fixedStep(step);
        this.accumulator -= step;
        n++;
      }
      if (n === 4) this.accumulator = 0;
    }
    this.renderer.draw(this, dt);
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) this.hideAnnounce();
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  start() {
    const params = new URLSearchParams(window.location.search);
    const shot = params.get('shot');
    if (shot) {
      this.clearWorld();
      stageShot(this, shot);
      this.selectTool('drag');
    } else {
      this.stageFreePlay();
    }
    this.syncHud();
    this.buildToolbar();
    this.buildChallengePanel();
    requestAnimationFrame((t) => {
      this.lastTime = t;
      this.frame(t);
    });
  }

  // ---- controls ------------------------------------------------------------

  selectTool(id) {
    this.selectedTool = id;
    this.input.ropeStart = null;
    this.syncHud();
  }

  togglePause() {
    this.paused = !this.paused;
    this.announce(this.paused ? 'Paused.' : 'Playing.');
    this.syncHud();
  }

  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    this.announce(this.slowMo ? 'Slow motion on.' : 'Slow motion off.');
    this.syncHud();
  }

  flipGravity() {
    this.gravityFlipped = !this.gravityFlipped;
    this.engine.gravity = this.gravityFlipped ? -PHYSICS.gravity : PHYSICS.gravity;
    this.announce(this.gravityFlipped ? 'Gravity flipped — up is down!' : 'Gravity normal.');
    this.syncHud();
  }

  cycleWind() {
    this.windLevel = (this.windLevel + 1) % 3;
    this.engine.wind = [0, 260, -260][this.windLevel];
    this.announce(['Wind calm.', 'Wind blowing right.', 'Wind blowing left.'][this.windLevel]);
    this.syncHud();
  }

  // ---- HUD (DOM) -------------------------------------------------------------

  $(id) {
    return document.getElementById(id);
  }

  announce(text) {
    const el = this.$('announce');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    this.announceTimer = 2.6;
  }

  hideAnnounce() {
    const el = this.$('announce');
    if (el) el.classList.remove('show');
  }

  buildToolbar() {
    const bar = this.$('toolbar');
    if (!bar) return;
    bar.innerHTML = '';
    for (const tool of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tool';
      b.dataset.tool = tool.id;
      b.title = `${tool.label} [${tool.key}] — ${tool.cost} scrap`;
      b.innerHTML = `<span class="tool-name">${tool.label}</span><span class="tool-cost">${tool.cost ? tool.cost + '⛏' : 'free'}</span>`;
      b.addEventListener('click', () => {
        this.sounds.unlock();
        this.selectTool(tool.id);
      });
      bar.appendChild(b);
    }
    const actions = [
      ['pause', '⏸ Pause', () => this.togglePause()],
      ['slow', '🐢 Slow-mo', () => this.toggleSlowMo()],
      ['grav', '↕ Flip gravity', () => this.flipGravity()],
      ['wind', '🌬 Wind', () => this.cycleWind()],
      ['reset', '↺ Reset', () => this.resetScene()],
      ['mute', '🔊 Sound', () => { this.sounds.muted = !this.sounds.muted; this.syncHud(); }],
    ];
    for (const [id, label, fn] of actions) {
      const b = document.createElement('button');
      b.className = 'tool action';
      b.id = `act-${id}`;
      b.textContent = label;
      b.addEventListener('click', () => { this.sounds.unlock(); fn(); });
      bar.appendChild(b);
    }
  }

  buildChallengePanel() {
    const panel = this.$('challenges');
    if (!panel) return;
    panel.innerHTML = '<h2>Contracts</h2>';
    for (const def of this.challenges.list()) {
      const row = document.createElement('div');
      row.className = 'challenge';
      row.innerHTML = `<b>${def.name}</b><span>${def.blurb}</span><em>Reward ${def.reward} scrap</em>`;
      const btn = document.createElement('button');
      btn.textContent = 'Start';
      btn.addEventListener('click', () => {
        this.sounds.unlock();
        this.challenges.start(def.id);
        this.announce(`${def.name} — ${def.blurb}`);
        this.syncHud();
      });
      row.appendChild(btn);
      panel.appendChild(row);
    }
    const quit = document.createElement('button');
    quit.className = 'quit';
    quit.textContent = '← Back to free play';
    quit.addEventListener('click', () => this.challenges.quit());
    panel.appendChild(quit);
  }

  syncHud() {
    const set = (id, text) => {
      const el = this.$(id);
      if (el) el.textContent = text;
    };
    set('scrap', `⛏ ${Math.floor(this.scrap)}`);
    set('score', `★ ${Math.floor(this.score)}`);
    set('parts', `Parts ${this.parts.length}/${PHYSICS.maxParts}`);
    set('mode', this.mode === 'challenge' ? 'Contract' : this.mode === 'shot' ? 'Showcase' : 'Free play');
    document.querySelectorAll('#toolbar .tool[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === this.selectedTool);
      const cost = PART_COST[b.dataset.tool] ?? 0;
      b.classList.toggle('poor', this.scrap < cost);
    });
    const pauseBtn = this.$('act-pause');
    if (pauseBtn) pauseBtn.textContent = this.paused ? '▶ Play' : '⏸ Pause';
    const slowBtn = this.$('act-slow');
    if (slowBtn) slowBtn.classList.toggle('active', this.slowMo);
    const gravBtn = this.$('act-grav');
    if (gravBtn) gravBtn.classList.toggle('active', this.gravityFlipped);
    const muteBtn = this.$('act-mute');
    if (muteBtn) muteBtn.textContent = this.sounds.muted ? '🔇 Muted' : '🔊 Sound';
    const ch = this.challenges.active;
    const panel = this.$('challenge-status');
    if (panel) {
      if (ch) {
        const pct = Math.round((ch.progress || 0) * 100);
        panel.innerHTML = ch.done
          ? `<b>${ch.def.name}</b> — ${ch.message} ${'★'.repeat(ch.stars)}${'☆'.repeat(3 - ch.stars)}`
          : `<b>${ch.def.name}</b> — ${ch.def.blurb} <span class="bar"><i style="width:${pct}%"></i></span> ${pct}%` +
            (ch.def.id === 'topple' ? ` · bombs left: ${this.challenges.bombsLeft}` : '');
        panel.classList.add('show');
      } else {
        panel.classList.remove('show');
        panel.innerHTML = '';
      }
    }
    void PALETTE;
    void WORLD;
  }
}
