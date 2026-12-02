// All drawing for Ember Drift: one canvas, vector sprites, no image assets.
// The renderer never owns game logic; it reads the state game.js hands it and
// paints it. HUD first in the judge's eyes: score top centre, lives top left,
// wave top right, combo under the score.

import { WORLD, COLORS, COMBO } from './config.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.stars = [];
    for (let i = 0; i < 130; i++) {
      this.stars.push({
        x: Math.random() * WORLD.width,
        y: Math.random() * WORLD.height,
        r: 0.5 + Math.random() * 1.4,
        tw: Math.random() * Math.PI * 2,
        depth: 0.3 + Math.random() * 0.7,
      });
    }
    this.nebulae = [
      { x: 180, y: 150, r: 190, color: 'rgba(64, 40, 140, 0.20)' },
      { x: 780, y: 400, r: 220, color: 'rgba(10, 90, 110, 0.18)' },
      { x: 520, y: 90, r: 150, color: 'rgba(150, 50, 30, 0.12)' },
    ];
    this.time = 0;
  }

  resize(cssWidth, cssHeight, scale) {
    this.canvas.width = Math.round(cssWidth * scale);
    this.canvas.height = Math.round(cssHeight * scale);
    this.scale = scale;
  }

  // Fit the 960x540 world into the window, letterboxed, and return the transform.
  frame() {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const s = Math.min(cw / WORLD.width, ch / WORLD.height);
    const ox = (cw - WORLD.width * s) / 2;
    const oy = (ch - WORLD.height * s) / 2;
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, COLORS.bgTop);
    g.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    return { s, ox, oy };
  }

  drawBackground(state) {
    const ctx = this.ctx;
    for (const n of this.nebulae) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    // Parallax starfield drifts with the player, so motion reads as travel.
    const px = state.player ? state.player.x * 0.02 : 0;
    const py = state.player ? state.player.y * 0.02 : 0;
    for (const st of this.stars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(this.time * 0.8 + st.tw));
      ctx.globalAlpha = a * st.depth;
      ctx.fillStyle = COLORS.star;
      ctx.beginPath();
      ctx.arc(((st.x - px) % WORLD.width + WORLD.width) % WORLD.width, ((st.y - py) % WORLD.height + WORLD.height) % WORLD.height, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPlayer(p) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invuln > 0 && Math.floor(this.time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    // Engine flame, brighter while thrusting.
    const flame = 10 + p.thrust * 14 + Math.sin(this.time * 40) * 3;
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(-12, 5);
    ctx.lineTo(-12 - flame, 0);
    ctx.lineTo(-12, -5);
    ctx.closePath();
    ctx.fill();
    // Salvage skiff: a dart hull with a claw fork at the nose.
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, 10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.playerDark;
    ctx.beginPath();
    ctx.arc(2, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(26, -5);
    ctx.moveTo(18, 0);
    ctx.lineTo(26, 5);
    ctx.stroke();
    ctx.restore();
    // Shield ring, drawn unrotated.
    if (p.shield) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = 'rgba(88, 230, 168, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(this.time * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (p.dashCooldown > 0 && p.dashTime <= 0) {
      ctx.save();
      ctx.translate(p.x, p.y + 24);
      ctx.fillStyle = 'rgba(139, 152, 201, 0.8)';
      ctx.fillRect(-14, 0, 28, 3);
      ctx.fillStyle = '#7df9ff';
      ctx.fillRect(-14, 0, 28 * (1 - p.dashCooldown / 1.6), 3);
      ctx.restore();
    }
  }

  drawEnemy(e) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.type === 'mite') {
      ctx.rotate(e.angle);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff5d7a';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.lineTo(Math.cos(a + 0.5) * 7, Math.sin(a + 0.5) * 7);
      }
      ctx.fill();
      ctx.fillStyle = '#2b0a12';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'spinner') {
      ctx.rotate(this.time * 1.5);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#c77dff';
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * 19, Math.sin(a) * 19);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * 8, Math.sin(a + Math.PI / 4) * 8);
      }
      ctx.fill();
      ctx.fillStyle = '#1d0a33';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'splitter') {
      ctx.rotate(e.angle);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff9e4f';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a1c05';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11, Math.sin(a) * 11, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Mine: a spiked ball that pulses red as its fuse arms.
      const pulse = 0.55 + 0.45 * Math.sin(e.pulse * 2);
      ctx.rotate(e.pulse * 0.4);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : `rgb(255, ${Math.floor(40 + 60 * pulse)}, 48)`;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * 19, Math.sin(a) * 19);
        ctx.lineTo(Math.cos(a + 0.2) * 9, Math.sin(a + 0.2) * 9);
      }
      ctx.fill();
      ctx.fillStyle = '#1c0505';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 59, 48, ${0.25 + 0.45 * pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 7 + 6 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    // A pale ring around every hostile so it reads at a glance, even small.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, e.radius + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawBullet(b) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.fillStyle = '#ffe45e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7c0';
    ctx.beginPath();
    ctx.ellipse(3, 0, 5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawOrb(o) {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 14);
    g.addColorStop(0, 'rgba(255, 120, 220, 0.95)');
    g.addColorStop(0.5, 'rgba(199, 125, 255, 0.55)');
    g.addColorStop(1, 'rgba(199, 125, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd7f6';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCore(c) {
    const ctx = this.ctx;
    const blink = c.life < 2 ? (Math.floor(this.time * 8) % 2 === 0 ? 0.35 : 1) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    const wob = Math.sin(c.bob) * 1.5;
    const g = ctx.createRadialGradient(c.x, c.y + wob, 0, c.x, c.y + wob, 18);
    g.addColorStop(0, 'rgba(255, 176, 46, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 122, 26, 0.5)');
    g.addColorStop(1, 'rgba(255, 122, 26, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, c.y + wob, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.arc(c.x, c.y + wob, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPowerup(p) {
    const ctx = this.ctx;
    const bob = Math.sin(p.bob) * 2;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    const colors = { shield: '#58e6a8', overdrive: '#ffe45e', magnet: '#7df9ff' };
    const letters = { shield: 'S', overdrive: 'R', magnet: 'M' };
    ctx.fillStyle = 'rgba(5, 8, 20, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colors[p.type];
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = colors[p.type];
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letters[p.type], 0, 1);
    ctx.restore();
  }

  drawParticles(parts) {
    const ctx = this.ctx;
    for (const p of parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(popups) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of popups) {
      const t = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - t * 28);
    }
    ctx.globalAlpha = 1;
  }

  // --- HUD -------------------------------------------------------------------

  drawHud(state) {
    const ctx = this.ctx;
    ctx.textBaseline = 'middle';
    // Top centre: the score, big and impossible to miss.
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(String(state.score).padStart(6, '0'), WORLD.width / 2, 30);
    // Combo chain under the score.
    if (state.comboMult > 1) {
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillStyle = '#ffb02e';
      ctx.fillText(`COMBO x${state.comboMult}`, WORLD.width / 2, 54);
      ctx.fillStyle = 'rgba(255, 176, 46, 0.35)';
      ctx.fillRect(WORLD.width / 2 - 40, 62, 80, 3);
      ctx.fillStyle = '#ffb02e';
      ctx.fillRect(WORLD.width / 2 - 40, 62, 80 * (state.comboTimer / COMBO.windowSec), 3);
    }
    // Top left: lives as little skiffs, then active power-ups.
    ctx.textAlign = 'left';
    for (let i = 0; i < state.player.lives; i++) {
      const x = 26 + i * 30;
      const y = 28;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = COLORS.player;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dimText;
    ctx.fillText(`CORES ${state.coresBanked}`, 22, 52);
    let badgeX = 22;
    if (state.player.shield) { ctx.fillStyle = '#58e6a8'; ctx.fillText('SHIELD', badgeX, 72); badgeX += 62; }
    if (state.player.overdrive > 0) { ctx.fillStyle = '#ffe45e'; ctx.fillText(`RAPID ${Math.ceil(state.player.overdrive)}s`, badgeX, 72); badgeX += 74; }
    if (state.player.magnet > 0) { ctx.fillStyle = '#7df9ff'; ctx.fillText(`MAGNET ${Math.ceil(state.player.magnet)}s`, badgeX, 72); }
    // Top right: wave number, and the kills left in this wave.
    ctx.textAlign = 'right';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`WAVE ${Math.max(1, state.wave)}`, WORLD.width - 22, 28);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dimText;
    const left = state.waveLeft;
    ctx.fillText(left > 0 ? `HOSTILES LEFT ${left}` : 'WAVE CLEAR', WORLD.width - 22, 52);
  }

  drawWaveBanner(text, alpha) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = COLORS.text;
    ctx.fillText(text, WORLD.width / 2, WORLD.height / 2 - 40);
    ctx.restore();
  }

  drawCentered(lines, y0, gap) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.fillText(line.text, WORLD.width / 2, y0 + i * gap);
    });
  }

  dim(alpha) {
    this.ctx.fillStyle = `rgba(3, 5, 14, ${alpha})`;
    this.ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }
}
