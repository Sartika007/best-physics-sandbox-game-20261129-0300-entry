// Bentur Yard — input: mouse and keyboard. One job: turn pointer and key
// events into game actions (grab, spawn, erase, rope, shortcuts).
// The game object owns the world; this file only translates events.

import { PART_COST, TOOLS } from './config.js';
import { partCenter } from './parts.js';

export class Input {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.ropeStart = null; // {x, y} while the player draws a rope
    this.attachEvents();
  }

  attachEvents() {
    const canvas = this.canvas;
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointerleave', () => { this.game.mouse.in = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  pos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  onDown(e) {
    const g = this.game;
    g.sounds.unlock();
    const p = this.pos(e);
    g.mouse.x = p.x;
    g.mouse.y = p.y;
    g.mouse.in = true;
    g.mouse.down = true;

    const tool = g.selectedTool;
    if (tool === 'drag') {
      // Grab the nearest particle within reach and drag it by its old
      // position: verlet dragging that never fights the solver.
      const hit = this.nearestParticle(p.x, p.y, 46);
      if (hit) {
        g.grabbed = { part: hit.part, particle: hit.particle };
        hit.particle.px = hit.particle.x;
        hit.particle.py = hit.particle.y;
      }
      return;
    }
    if (tool === 'erase') {
      this.eraseAt(p.x, p.y);
      return;
    }
    if (tool === 'rope') {
      if (!this.ropeStart) {
        this.ropeStart = { x: p.x, y: p.y };
        g.announce('Rope: click a second point to tie it.');
      } else {
        g.spawnRope(this.ropeStart, { x: p.x, y: p.y });
        this.ropeStart = null;
      }
      return;
    }
    if (tool === 'rocket' || tool === 'bomb' || tool === 'drag') {
      // Rockets and bombs arm on spawn; a second click on one lights it.
      const hit = this.nearestPart(p.x, p.y, 40);
      if (hit && hit.kind === 'rocket' && !hit.extra.lit) {
        hit.extra.lit = true;
        g.sounds.play({ type: 'pop' });
        return;
      }
      if (hit && hit.kind === 'bomb') {
        g.detonate(hit);
        return;
      }
      if (hit && hit.kind === 'wheel') {
        // Clicking a wheel toggles its motor: the cart drives itself.
        hit.extra.motor = !hit.extra.motor;
        g.sounds.play({ type: 'click' });
        g.announce(hit.extra.motor ? 'Wheel motor on.' : 'Wheel motor off.');
        return;
      }
      // No part was hit (or it was already lit): fall through and spawn.
    }
    g.spawnAtTool(p.x, p.y);
  }

  onMove(e) {
    const g = this.game;
    const p = this.pos(e);
    g.mouse.x = p.x;
    g.mouse.y = p.y;
    g.mouse.in = true;
    if (g.mouse.down && g.selectedTool === 'erase') this.eraseAt(p.x, p.y);
    if (g.grabbed) {
      // Drag by moving the particle's previous position toward the cursor:
      // the verlet step then pulls the body along smoothly.
      const pt = g.grabbed.particle;
      pt.px = pt.x - (p.x - pt.x) * 0.35;
      pt.py = pt.y - (p.y - pt.y) * 0.35;
      pt.x = p.x;
      pt.y = p.y;
    }
  }

  onUp() {
    const g = this.game;
    g.mouse.down = false;
    g.grabbed = null;
  }

  onKey(e) {
    const g = this.game;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    const tool = TOOLS.find((t) => t.key === key);
    if (tool) {
      g.selectTool(tool.id);
      return;
    }
    if (key === ' ') { e.preventDefault(); g.togglePause(); }
    else if (key === 'r') { g.resetScene(); }
    else if (key === 'g') { g.flipGravity(); }
    else if (key === 'm') { g.sounds.muted = !g.sounds.muted; g.syncHud(); }
    else if (key === 'w') { g.cycleWind(); }
    else if (key === 's') { g.toggleSlowMo(); }
    else if (key === 'escape') { g.selectTool('drag'); }
  }

  nearestParticle(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const part of this.game.parts) {
      for (const pt of part.particles) {
        if (pt.pinned) continue;
        const d = Math.hypot(pt.x - x, pt.y - y);
        if (d < bestD) { bestD = d; best = { part, particle: pt }; }
      }
    }
    return best;
  }

  nearestPart(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const part of this.game.parts) {
      const c = partCenter(part);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
    return best;
  }

  eraseAt(x, y) {
    const g = this.game;
    const hit = this.nearestPart(x, y, 42);
    if (!hit) return;
    g.removePart(hit);
    g.sounds.play({ type: 'click' });
  }
}

export { PART_COST };
