// Bentur Yard — the renderer: everything the player sees inside the canvas.
// One job: draw the world. The DOM toolbar and HUD live in index.html; this
// file draws the sky, the platforms, every part, the effects and the guides.

import { WORLD, PALETTE, PART_COST } from './config.js';
import { partCenter, partAngle } from './parts.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.fx = []; // {x,y,vx,vy,life,max,size,color,kind}
    this.sparkSeed = 0;
  }

  burst(x, y, n, color, speed = 160, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.fx.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0, max: 0.5 + Math.random() * 0.5, size: size * (0.6 + Math.random() * 0.8),
        color, kind: 'dot',
      });
    }
  }

  smoke(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.fx.push({
        x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 30, vy: -30 - Math.random() * 40,
        life: 0, max: 0.9 + Math.random() * 0.6, size: 10 + Math.random() * 14,
        color: 'smoke', kind: 'smoke',
      });
    }
  }

  stepFx(dt) {
    for (const p of this.fx) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.vx *= 0.98;
    }
    this.fx = this.fx.filter((p) => p.life < p.max);
    if (this.fx.length > 400) this.fx.length = 400;
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const engine = game.engine;
    const W = WORLD.width;
    const H = WORLD.height;
    this.stepFx(dt);

    ctx.save();
    if (engine.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * engine.shake, (Math.random() - 0.5) * engine.shake);
    }

    this.drawSky(ctx, W, H, game);
    this.drawSegments(ctx, engine);
    this.drawGuides(ctx, game);
    for (const part of game.parts) this.drawPart(ctx, part, game);
    this.drawFx(ctx);
    this.drawGhost(ctx, game);
    ctx.restore();
  }

  drawSky(ctx, W, H, game) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, H + 40);

    // Distant hills and a sleepy sun, drawn once per frame from fixed arcs.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(-20, WORLD.floorY);
    ctx.quadraticCurveTo(300, 560, 640, WORLD.floorY);
    ctx.quadraticCurveTo(980, 600, 1300, WORLD.floorY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hillNear;
    ctx.beginPath();
    ctx.moveTo(-20, WORLD.floorY);
    ctx.quadraticCurveTo(220, 640, 520, WORLD.floorY);
    ctx.quadraticCurveTo(900, 660, 1300, WORLD.floorY);
    ctx.closePath();
    ctx.fill();

    // Crane silhouette on the horizon: the yard's own landmark.
    ctx.strokeStyle = 'rgba(10,16,30,0.55)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(1050, WORLD.floorY);
    ctx.lineTo(1050, 420);
    ctx.lineTo(1230, 420);
    ctx.moveTo(1050, 420);
    ctx.lineTo(950, 420);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1180, 420);
    ctx.lineTo(1180, 520);
    ctx.stroke();
    ctx.fillStyle = 'rgba(10,16,30,0.55)';
    ctx.fillRect(1042, 420, 16, 8);
    ctx.fillRect(1168, 520, 24, 18);

    // Floor: dirt with a wooden top edge and a faint build grid.
    ctx.fillStyle = PALETTE.floor;
    ctx.fillRect(-20, WORLD.floorY, W + 40, H - WORLD.floorY + 20);
    ctx.fillStyle = PALETTE.floorTop;
    ctx.fillRect(-20, WORLD.floorY, W + 40, 10);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD.floorY); ctx.stroke();
    }
    for (let y = 64; y < WORLD.floorY; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    void game;
  }

  drawSegments(ctx, engine) {
    for (const s of engine.segments) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(s.x1, s.y1);
      ctx.rotate(ang);
      ctx.fillStyle = s.oneWay ? '#7d6a4f' : '#5d4a33';
      ctx.fillRect(0, -6, len, 12);
      ctx.fillStyle = '#8a6f4d';
      ctx.fillRect(0, -6, len, 4);
      ctx.restore();
    }
  }

  drawGuides(ctx, game) {
    const ch = game.challenges.active;
    if (game.mode === 'challenge' && ch) {
      if (ch.def.id === 'launch' && game.flagX) {
        // The red flag the cart must pass.
        ctx.strokeStyle = '#c9ced6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(game.flagX, 700);
        ctx.lineTo(game.flagX, 600);
        ctx.stroke();
        ctx.fillStyle = PALETTE.danger;
        ctx.beginPath();
        ctx.moveTo(game.flagX, 600);
        ctx.lineTo(game.flagX + 44, 614);
        ctx.lineTo(game.flagX, 628);
        ctx.closePath();
        ctx.fill();
      }
      if (ch.def.id === 'lift' && game.liftLineY) {
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = PALETTE.balloonGold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, game.liftLineY);
        ctx.lineTo(WORLD.width, game.liftLineY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = PALETTE.balloonGold;
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('TARGET LINE — hold the golden crate above it', 24, game.liftLineY - 10);
      }
    }
  }

  drawPart(ctx, part, game) {
    const ps = part.particles;
    if (!ps.length) return;
    ctx.save();
    if (part.kind === 'crate') {
      const [tl, tr, br, bl] = ps;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fillStyle = part.extra.golden ? PALETTE.crateGold : PALETTE.wood;
      ctx.fill();
      ctx.strokeStyle = PALETTE.woodDark;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Cross planks and grain, so the crate reads as built, not flat.
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y); ctx.lineTo(br.x, br.y);
      ctx.moveTo(tr.x, tr.y); ctx.lineTo(bl.x, bl.y);
      ctx.strokeStyle = 'rgba(90,60,25,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (part.extra.golden) {
        ctx.fillStyle = '#7a5b12';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const c = partCenter(part);
        ctx.fillText('★', c.x, c.y + 1);
      }
    } else if (part.kind === 'plank') {
      const a = ps[0];
      const b = ps[ps.length - 1];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const len = part.extra.len;
      ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
      ctx.rotate(ang);
      ctx.fillStyle = PALETTE.woodLight;
      ctx.fillRect(-len / 2, -7, len, 14);
      ctx.strokeStyle = PALETTE.woodDark;
      ctx.lineWidth = 2;
      ctx.strokeRect(-len / 2, -7, len, 14);
      ctx.strokeStyle = 'rgba(90,60,25,0.5)';
      ctx.beginPath();
      ctx.moveTo(-len / 2 + 6, 0); ctx.lineTo(len / 2 - 6, 0);
      ctx.stroke();
    } else if (part.kind === 'ball') {
      const p = ps[0];
      const r = part.extra.r;
      const hue = part.extra.hue || 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = `hsl(${hue}, 62%, 55%)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x - r * 0.3, p.y - r * 0.35, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
    } else if (part.kind === 'wheel') {
      const p = ps[0];
      const r = part.extra.r;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.rubber;
      ctx.fill();
      ctx.strokeStyle = PALETTE.metalDark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.metal;
      ctx.fill();
      // Spokes rotate with the wheel's spin so motion reads on screen.
      const spin = part.extra.spin || 0;
      ctx.strokeStyle = PALETTE.rubberMark;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * r * 0.85, p.y + Math.sin(a) * r * 0.85);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.rubberMark;
      ctx.fill();
    } else if (part.kind === 'balloon') {
      const top = part.extra.top;
      const tail = part.extra.tail;
      if (top && tail) {
        ctx.strokeStyle = PALETTE.rope;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(top.x, top.y + 22);
        ctx.stroke();
      }
      if (top) {
        ctx.beginPath();
        ctx.ellipse(top.x, top.y, 24, 28, 0, 0, Math.PI * 2);
        ctx.fillStyle = part.extra.hue === 1 ? PALETTE.balloonBlue : PALETTE.balloonRed;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(top.x - 7, top.y - 9, 7, 9, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fill();
      }
    } else if (part.kind === 'rocket') {
      const a = part.extra.tail;
      const b = part.extra.nose;
      if (a && b) {
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        if (part.extra.lit && part.extra.fuel > 0) {
          // Exhaust flame, flickering with the frame.
          const fl = 26 + Math.random() * 18;
          ctx.beginPath();
          ctx.moveTo(-20, -6);
          ctx.lineTo(-20 - fl, 0);
          ctx.lineTo(-20, 6);
          ctx.closePath();
          ctx.fillStyle = PALETTE.rocketFlame;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-20, -3);
          ctx.lineTo(-20 - fl * 0.55, 0);
          ctx.lineTo(-20, 3);
          ctx.closePath();
          ctx.fillStyle = '#ffe08a';
          ctx.fill();
        }
        ctx.fillStyle = PALETTE.rocketBody;
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(10, -8);
        ctx.lineTo(-18, -8);
        ctx.lineTo(-24, 0);
        ctx.lineTo(-18, 8);
        ctx.lineTo(10, 8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PALETTE.metalDark;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = PALETTE.rocketFin;
        ctx.beginPath();
        ctx.moveTo(-14, -8); ctx.lineTo(-24, -16); ctx.lineTo(-20, -6);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-14, 8); ctx.lineTo(-24, 16); ctx.lineTo(-20, 6);
        ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.arc(8, 0, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#3e8ede';
        ctx.fill();
      }
    } else if (part.kind === 'bomb') {
      const p = part.extra.body;
      if (p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.bombBody;
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = PALETTE.bombFuse;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x + 8, p.y - 10);
        ctx.quadraticCurveTo(p.x + 16, p.y - 20, p.x + 10, p.y - 24);
        ctx.stroke();
        // The fuse spark: brighter as the fuse runs down.
        const f = Math.max(0, part.extra.fuse);
        const sparkR = 3 + Math.random() * 3 + (2.2 - f);
        ctx.beginPath();
        ctx.arc(p.x + 10, p.y - 24, sparkR, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd23e';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.toFixed(1), p.x, p.y + 4);
      }
    } else if (part.kind === 'rope') {
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ps[0].x, ps[0].y);
      for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
      ctx.stroke();
    } else if (part.kind === 'pin') {
      const p = ps[0];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.pin;
      ctx.fill();
      ctx.strokeStyle = '#7a5b12';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - 3, p.y); ctx.lineTo(p.x + 3, p.y);
      ctx.moveTo(p.x, p.y - 3); ctx.lineTo(p.x, p.y + 3);
      ctx.strokeStyle = '#7a5b12';
      ctx.stroke();
    }
    ctx.restore();

    // A picked-up part gets a soft outline so the grab reads.
    if (game.grabbed && game.grabbed.id === part.id) {
      const c = partCenter(part);
      ctx.save();
      ctx.strokeStyle = 'rgba(242,193,78,0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    void partAngle;
  }

  drawFx(ctx) {
    for (const p of this.fx) {
      const t = 1 - p.life / p.max;
      if (p.kind === 'smoke') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (1 - t)), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(200,200,210,${0.35 * t})`;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * t), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = t;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  drawGhost(ctx, game) {
    // While a spawn tool is armed, show where the part would land.
    const tool = game.selectedTool;
    if (!tool || tool === 'drag' || tool === 'erase' || !game.mouse.in) return;
    const cost = PART_COST[tool] ?? 0;
    const ok = game.scrap >= cost;
    ctx.save();
    ctx.globalAlpha = ok ? 0.45 : 0.18;
    ctx.strokeStyle = ok ? PALETTE.accent : PALETTE.danger;
    ctx.fillStyle = ok ? PALETTE.accent : PALETTE.danger;
    ctx.lineWidth = 2;
    const { x, y } = game.mouse;
    if (tool === 'crate') ctx.strokeRect(x - 22, y - 22, 44, 44);
    else if (tool === 'plank') ctx.strokeRect(x - 60, y - 7, 120, 14);
    else if (tool === 'ball') { ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke(); }
    else if (tool === 'wheel') { ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.stroke(); }
    else if (tool === 'balloon') { ctx.beginPath(); ctx.ellipse(x, y, 24, 28, 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (tool === 'rocket') ctx.strokeRect(x - 23, y - 8, 46, 16);
    else if (tool === 'bomb') { ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.stroke(); }
    else if (tool === 'pin') { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
}
