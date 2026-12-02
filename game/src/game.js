// Ember Drift — the game itself: phases, the update rules, collisions, combo
// scoring, waves and death. Rendering lives in render.js, input in input.js;
// this file decides what happens, never how it looks.

import { WORLD, PLAYER, COMBO, CORES, POWERUPS, SCORING } from './config.js';
import { makeRng, clamp, dist2, angleTo } from './rng.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import {
  makePlayer, makeEnemy, makeBullet, makeOrb, makeCore, makePowerup,
  makeParticle, makePopup, moveEnemy, moveCore,
} from './entities.js';
import { WaveDirector } from './waves.js';

export const PHASES = ['title', 'playing', 'paused', 'gameover'];

export class Game {
  constructor(canvas, seed = null) {
    this.canvas = canvas;
    this.rng = makeRng(seed ?? (Date.now() % 2147483647));
    this.sounds = new SoundBank();
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas, (cx, cy) => this.clientToWorld(cx, cy));
    this.director = new WaveDirector(this.rng);
    this.phase = 'title';
    this.score = 0;
    this.best = this.loadBest();
    this.coresBanked = 0;
    this.kills = 0;
    this.wave = 0;
    this.waveLeft = 0;
    this.comboChain = 0;
    this.comboMult = 1;
    this.comboTimer = 0;
    this.shake = 0;
    this.banner = null; // {text, timer, max}
    this.flashRed = 0;
    this.time = 0;
    this.player = makePlayer();
    this.enemies = [];
    this.bullets = [];
    this.orbs = [];
    this.cores = [];
    this.powerups = [];
    this.particles = [];
    this.popups = [];
    this.ambient = []; // title-screen drifters, never a threat
    this.seedAmbient();
  }

  loadBest() {
    try {
      return Number(window.localStorage.getItem('ember-drift-best') || 0) || 0;
    } catch {
      return 0;
    }
  }

  saveBest() {
    try {
      window.localStorage.setItem('ember-drift-best', String(this.best));
    } catch {
      // A hosted page may refuse storage; the best score is a nicety, not a rule.
    }
  }

  seedAmbient() {
    this.ambient = [];
    for (let i = 0; i < 6; i++) {
      const e = makeEnemy('mite', this.rng.range(60, WORLD.width - 60), this.rng.range(120, WORLD.height - 60), 0, this.rng);
      e.vx = this.rng.range(-40, 40);
      e.vy = this.rng.range(-30, 30);
      e.ambient = true;
      this.ambient.push(e);
    }
    for (let i = 0; i < 8; i++) {
      const c = makeCore(this.rng.range(60, WORLD.width - 60), this.rng.range(120, WORLD.height - 60), this.rng);
      c.life = 999;
      this.ambient.push(c);
    }
  }

  // Restart the randomness from a seed (screenshot staging replays a run from
  // the same seed to land on its busiest frame). The director is rebuilt by
  // startRun from this same stream, so the replay agrees step for step.
  reseed(seed) {
    this.rng = makeRng(seed);
    this.seedAmbient();
  }

  clientToWorld(cx, cy) {
    const rect = this.canvas.getBoundingClientRect();
    const s = Math.min(rect.width / WORLD.width, rect.height / WORLD.height);
    const ox = (rect.width - WORLD.width * s) / 2;
    const oy = (rect.height - WORLD.height * s) / 2;
    return { x: (cx - rect.left - ox) / s, y: (cy - rect.top - oy) / s };
  }

  // --- flow ---------------------------------------------------------------

  startRun() {
    this.sounds.unlock();
    this.score = 0;
    this.time = 0; // a new run starts the clock at zero — the autopilot's
    this.shake = 0; // strafe rhythm reads this clock, so a replayed run
    this.flashRed = 0; // must start from the same instant to agree step for step
    this.coresBanked = 0;
    this.kills = 0;
    this.comboChain = 0;
    this.comboMult = 1;
    this.comboTimer = 0;
    this.enemies = [];
    this.bullets = [];
    this.orbs = [];
    this.cores = [];
    this.powerups = [];
    this.particles = [];
    this.popups = [];
    this.player = makePlayer();
    this.director = new WaveDirector(this.rng);
    this.wave = 1;
    this.director.startWave(1);
    this.showBanner('WAVE 1');
    this.sounds.waveStart();
    this.phase = 'playing';
  }

  toGameOver() {
    this.phase = 'gameover';
    if (this.score > this.best) {
      this.best = this.score;
      this.saveBest();
    }
    this.sounds.gameOver();
    this.burst(this.player.x, this.player.y, '#7df9ff', 46, 260, 0.9, 4);
  }

  showBanner(text) {
    this.banner = { text, timer: 1.6, max: 1.6 };
  }

  // --- scoring --------------------------------------------------------------

  chainAction() {
    this.comboChain++;
    this.comboTimer = COMBO.windowSec;
    this.comboMult = Math.min(COMBO.maxMult, 1 + Math.floor(this.comboChain / COMBO.stepEvery));
  }

  addScore(base, x, y, label) {
    const gained = base * this.comboMult;
    this.score += gained;
    this.popups.push(makePopup(x, y, `+${gained}${label ? ` ${label}` : ''}`, '#ffe45e'));
    return gained;
  }

  burst(x, y, color, count, speed, life, size) {
    this.particles.push(...makeParticle(x, y, color, count, speed, life, size));
  }

  // --- combat ---------------------------------------------------------------

  fireBullet() {
    const p = this.player;
    const nx = p.x + Math.cos(p.angle) * 20;
    const ny = p.y + Math.sin(p.angle) * 20;
    this.bullets.push(makeBullet(nx, ny, p.angle, true));
    p.fireTimer = PLAYER.fireInterval / (p.overdrive > 0 ? 2.5 : 1);
    this.sounds.shoot();
  }

  killEnemy(e, index, award = true) {
    this.enemies.splice(index, 1);
    this.kills++;
    const d2 = dist2(e.x, e.y, this.player.x, this.player.y);
    const close = d2 < SCORING.closeKillBonusRadius * SCORING.closeKillBonusRadius;
    if (award) {
      this.chainAction();
      const base = e.score * (close ? 2 : 1);
      this.addScore(base, e.x, e.y, close ? 'CLOSE!' : '');
    }
    this.burst(e.x, e.y, '#ffb02e', 16, 200, 0.6, 3);
    this.burst(e.x, e.y, '#ffffff', 6, 120, 0.35, 2);
    this.sounds.explosion(e.type === 'splitter');
    if (e.type === 'splitter') {
      for (let i = 0; i < 2; i++) {
        const mite = makeEnemy('mite', e.x + (i === 0 ? -18 : 18), e.y, this.director.speedBonus(), this.rng);
        this.enemies.push(mite);
      }
    }
    if (e.type === 'mine') {
      this.detonateMine(e);
    } else {
      for (let i = 0; i < e.coreDrop; i++) this.cores.push(makeCore(e.x, e.y, this.rng));
      if (this.rng.chance(POWERUPS.dropChance)) {
        const type = this.rng.pick(['shield', 'overdrive', 'magnet']);
        this.powerups.push(makePowerup(e.x, e.y, type, this.rng));
      }
    }
  }

  // A mine's blast hurts the player and every enemy in its radius — chains included.
  detonateMine(mine) {
    const R = 78;
    this.burst(mine.x, mine.y, '#ff3b30', 30, 320, 0.7, 4);
    this.burst(mine.x, mine.y, '#ffb02e', 18, 220, 0.5, 3);
    this.shake = Math.max(this.shake, 10);
    this.sounds.explosion(true);
    const pd2 = dist2(mine.x, mine.y, this.player.x, this.player.y);
    if (pd2 < (R + this.player.radius) * (R + this.player.radius) && this.player.invuln <= 0 && this.player.dashTime <= 0) {
      this.damagePlayer(mine.x, mine.y);
    }
    // Chain: other enemies caught in the blast die too. Snapshot the victims
    // first — a chained mine removes entries while this runs, so indices
    // from a live loop would go stale and read past the array's end.
    const victims = this.enemies.filter((e) => {
      const d2 = dist2(mine.x, mine.y, e.x, e.y);
      return d2 < (R + e.radius) * (R + e.radius);
    });
    for (const e of victims) {
      const idx = this.enemies.indexOf(e);
      if (idx === -1) continue; // already gone in an earlier chain link
      if (e.type === 'mine') {
        this.enemies.splice(idx, 1);
        this.detonateMine(e);
      } else {
        this.killEnemy(e, idx);
      }
    }
  }

  damagePlayer(fromX, fromY) {
    const p = this.player;
    if (p.invuln > 0 || this.phase !== 'playing') return;
    if (p.shield) {
      p.shield = false;
      p.invuln = 1.2;
      this.burst(p.x, p.y, '#58e6a8', 22, 220, 0.6, 3);
      this.popups.push(makePopup(p.x, p.y - 20, 'SHIELD DOWN', '#58e6a8'));
      this.sounds.hurt();
      return;
    }
    p.lives--;
    this.comboChain = 0;
    this.comboMult = 1;
    this.comboTimer = 0;
    this.flashRed = 0.45;
    this.shake = 14;
    this.burst(p.x, p.y, '#ff5d7a', 26, 260, 0.7, 3);
    this.sounds.hurt();
    if (p.lives <= 0) {
      this.toGameOver();
      return;
    }
    p.invuln = PLAYER.invulnTime;
    // Knock the skiff away from whatever hit it, so the death always reads.
    const a = angleTo(fromX, fromY, p.x, p.y);
    p.vx = Math.cos(a) * 420;
    p.vy = Math.sin(a) * 420;
  }

  // --- update ---------------------------------------------------------------

  step(dt) {
    this.time += dt;
    this.renderer.time = this.time;
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 34);
    if (this.flashRed > 0) this.flashRed -= dt;

    if (this.phase === 'title') {
      this.updateAmbient(dt);
      if (this.input.clicked() || this.input.pressed('Enter') || this.input.pressed(' ')) this.startRun();
      this.input.endFrame();
      return;
    }
    if (this.phase === 'gameover') {
      this.updateParticles(dt);
      if (this.input.pressed('r') || this.input.pressed('R') || this.input.pressed('Enter') || this.input.clicked()) this.startRun();
      this.input.endFrame();
      return;
    }
    if (this.phase === 'paused') {
      if (this.input.pressed('p') || this.input.pressed('P') || this.input.pressed('Escape')) this.phase = 'playing';
      this.input.endFrame();
      return;
    }

    // playing
    if (this.input.pressed('p') || this.input.pressed('P') || this.input.pressed('Escape')) {
      this.phase = 'paused';
      this.input.endFrame();
      return;
    }
    if (this.input.pressed('m') || this.input.pressed('M')) this.sounds.toggleMute();

    this.updatePlayer(dt);
    this.updateDirector(dt);
    this.updateEnemies(dt);
    // A death mid-step ends the run here: nothing else may score or spawn
    // after the skiff is gone, or the final score would outrun the best.
    if (this.phase !== 'playing') {
      this.updateParticles(dt);
      this.updatePopups(dt);
      this.input.endFrame();
      return;
    }
    this.updateBullets(dt);
    this.updateOrbs(dt);
    if (this.phase !== 'playing') {
      this.updateParticles(dt);
      this.updatePopups(dt);
      this.input.endFrame();
      return;
    }
    this.updateCores(dt);
    this.updatePowerups(dt);
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.updateCombo(dt);
    this.input.endFrame();
  }

  updateAmbient(dt) {
    for (const a of this.ambient) {
      a.x += (a.vx || 0) * dt;
      a.y += (a.vy || 0) * dt;
      if (a.kind === 'enemy') {
        if (a.x < 30 || a.x > WORLD.width - 30) a.vx *= -1;
        if (a.y < WORLD.top + 20 || a.y > WORLD.height - 30) a.vy *= -1;
        a.pulse += dt * 3;
      } else {
        a.bob += dt * 4;
        if (a.x < 30 || a.x > WORLD.width - 30) a.vx *= -1;
        if (a.y < WORLD.top + 20 || a.y > WORLD.height - 30) a.vy *= -1;
      }
    }
  }

  updatePlayer(dt) {
    const p = this.player;
    const ix = this.input.axisX();
    const iy = this.input.axisY();
    const len = Math.hypot(ix, iy) || 1;
    p.thrust = ix !== 0 || iy !== 0 ? 1 : Math.max(0, p.thrust - dt * 4);
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = p.dashDirX * PLAYER.dashSpeed;
      p.vy = p.dashDirY * PLAYER.dashSpeed;
    } else {
      p.vx += (ix / len) * PLAYER.accel * dt;
      p.vy += (iy / len) * PLAYER.accel * dt;
      const drag = Math.pow(PLAYER.drag, dt * 60);
      p.vx *= drag;
      p.vy *= drag;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > PLAYER.maxSpeed) {
        p.vx = (p.vx / sp) * PLAYER.maxSpeed;
        p.vy = (p.vy / sp) * PLAYER.maxSpeed;
      }
    }
    p.x = clamp(p.x + p.vx * dt, p.radius, WORLD.width - p.radius);
    p.y = clamp(p.y + p.vy * dt, WORLD.top + p.radius, WORLD.height - p.radius);
    p.angle = angleTo(p.x, p.y, this.input.mouse.x, this.input.mouse.y);
    if (p.invuln > 0) p.invuln -= dt;
    if (p.dashCooldown > 0) p.dashCooldown -= dt;
    if (p.overdrive > 0) p.overdrive -= dt;
    if (p.magnet > 0) p.magnet -= dt;
    if (this.input.pressed('Shift') && p.dashCooldown <= 0 && p.dashTime <= 0) {
      const dx = ix !== 0 || iy !== 0 ? ix / len : Math.cos(p.angle);
      const dy = ix !== 0 || iy !== 0 ? iy / len : Math.sin(p.angle);
      p.dashDirX = dx;
      p.dashDirY = dy;
      p.dashTime = PLAYER.dashTime;
      p.dashCooldown = PLAYER.dashCooldown;
      p.invuln = Math.max(p.invuln, PLAYER.dashTime + 0.08);
      this.sounds.dash();
      this.burst(p.x, p.y, '#7df9ff', 10, 140, 0.35, 2);
    }
    if (this.input.firing()) {
      p.fireTimer -= dt;
      if (p.fireTimer <= 0) this.fireBullet();
    } else if (p.fireTimer > 0) {
      p.fireTimer -= dt;
    }
  }

  updateDirector(dt) {
    this.director.alive = this.enemies.length;
    if (this.director.betweenWaves) {
      if (this.director.updateBreather(dt)) {
        this.wave++;
        this.director.startWave(this.wave);
        this.showBanner(`WAVE ${this.wave}`);
        this.sounds.waveStart();
      }
      return;
    }
    const spawned = this.director.update(dt, this.player);
    if (spawned) this.enemies.push(spawned);
    this.waveLeft = this.director.queue.length + this.enemies.length;
    if (this.director.waveCleared()) {
      const bonus = SCORING.waveClearBonus * this.wave;
      this.score += bonus;
      this.popups.push(makePopup(WORLD.width / 2, WORLD.height / 2 - 70, `WAVE CLEAR +${bonus}`, '#58e6a8'));
      this.showBanner(`WAVE ${this.wave} CLEAR`);
      this.director.beginBreather();
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      // A mine chain can remove entries below this index while this loop
      // runs; a stale index reads nothing and is skipped, not crashed on.
      if (!e) continue;
      moveEnemy(e, p, dt, this.rng);
      if (e.type === 'spinner') {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = this.rng.range(1.8, 2.8);
          const a = angleTo(e.x, e.y, p.x, p.y);
          this.orbs.push(makeOrb(e.x, e.y, a));
          this.sounds.tone({ type: 'sine', from: 300, to: 180, dur: 0.12, vol: 0.2 });
        }
      }
      // Touching an enemy hurts — the one rule every death must explain.
      const rr = (e.radius + p.radius) * (e.radius + p.radius);
      if (dist2(e.x, e.y, p.x, p.y) < rr) {
        if (e.type === 'mine') {
          this.killEnemy(e, i, false);
        } else {
          this.damagePlayer(e.x, e.y);
          // The enemy that hit you also breaks apart, so one touch is one life.
          this.killEnemy(e, i, false);
        }
        if (this.phase !== 'playing') return;
      }
    }
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.x < -20 || b.x > WORLD.width + 20 || b.y < -20 || b.y > WORLD.height + 20 || b.life <= 0) {
        this.bullets.splice(i, 1);
        continue;
      }
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (!e) continue; // a chained blast may have removed this index
        const rr = (e.radius + b.radius) * (e.radius + b.radius);
        if (dist2(b.x, b.y, e.x, e.y) < rr) {
          this.bullets.splice(i, 1);
          e.hp -= b.damage;
          e.flash = 0.08;
          this.burst(b.x, b.y, '#ffe45e', 4, 120, 0.25, 2);
          if (e.hp <= 0) this.killEnemy(e, j);
          break;
        }
      }
    }
  }

  updateOrbs(dt) {
    const p = this.player;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.life -= dt;
      if (o.x < -20 || o.x > WORLD.width + 20 || o.y < -20 || o.y > WORLD.height + 20 || o.life <= 0) {
        this.orbs.splice(i, 1);
        continue;
      }
      const rr = (o.radius + p.radius) * (o.radius + p.radius);
      if (dist2(o.x, o.y, p.x, p.y) < rr) {
        this.orbs.splice(i, 1);
        this.damagePlayer(o.x, o.y);
        if (this.phase !== 'playing') return;
      }
    }
  }

  updateCores(dt) {
    const p = this.player;
    for (let i = this.cores.length - 1; i >= 0; i--) {
      const c = this.cores[i];
      moveCore(c, p, p.magnet > 0, dt);
      if (c.life <= 0) {
        this.cores.splice(i, 1);
        continue;
      }
      const rr = (c.radius + p.radius + 6) * (c.radius + p.radius + 6);
      if (dist2(c.x, c.y, p.x, p.y) < rr) {
        this.cores.splice(i, 1);
        this.coresBanked++;
        this.chainAction();
        this.addScore(CORES.baseScore, c.x, c.y, '');
        this.burst(c.x, c.y, '#ffb02e', 6, 120, 0.35, 2);
        this.sounds.pickup(this.comboChain);
      }
    }
  }

  updatePowerups(dt) {
    const p = this.player;
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const u = this.powerups[i];
      u.bob += dt * 4;
      u.y += u.vy * dt;
      u.x += u.vx * dt;
      u.life -= dt;
      if (u.life <= 0 || u.y > WORLD.height + 20) {
        this.powerups.splice(i, 1);
        continue;
      }
      const rr = (u.radius + p.radius + 4) * (u.radius + p.radius + 4);
      if (dist2(u.x, u.y, p.x, p.y) < rr) {
        this.powerups.splice(i, 1);
        if (u.type === 'shield') p.shield = true;
        if (u.type === 'overdrive') p.overdrive = POWERUPS.overdriveSeconds;
        if (u.type === 'magnet') p.magnet = POWERUPS.magnetSeconds;
        this.popups.push(makePopup(p.x, p.y - 24, u.type.toUpperCase() + '!', '#58e6a8'));
        this.sounds.powerup();
      }
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.2, dt);
      p.vy *= Math.pow(0.2, dt);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
  }

  updateCombo(dt) {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboChain = 0;
        this.comboMult = 1;
      }
    }
  }

  // --- render ---------------------------------------------------------------

  render() {
    const r = this.renderer;
    const ctx = r.ctx;
    const { s } = r.frame();
    void s;
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    r.drawBackground(this);
    if (this.phase === 'title') {
      for (const a of this.ambient) {
        if (a.kind === 'enemy') r.drawEnemy(a);
        else r.drawCore(a);
      }
      r.dim(0.25);
      r.drawCentered([
        { text: 'EMBER DRIFT', font: 'bold 64px system-ui, sans-serif', color: '#eef3ff' },
        { text: 'a salvage run in the debris field', font: '20px system-ui, sans-serif', color: '#ffb02e' },
      ], 190, 56);
      r.drawCentered([
        { text: 'Bank the ember cores. Dodge the mines. Scrap the mites.', font: '17px system-ui, sans-serif', color: '#8b98c9' },
        { text: 'WASD / arrows — fly      mouse — aim      hold click / space — fire', font: '16px system-ui, sans-serif', color: '#eef3ff' },
        { text: 'SHIFT — dash through danger      P — pause      M — mute', font: '16px system-ui, sans-serif', color: '#eef3ff' },
        { text: 'Kills up close pay double. Chain pickups to raise your combo.', font: '15px system-ui, sans-serif', color: '#8b98c9' },
        { text: 'CLICK OR PRESS ENTER TO LAUNCH', font: 'bold 20px system-ui, sans-serif', color: '#58e6a8' },
      ], 300, 34);
      return;
    }

    for (const c of this.cores) r.drawCore(c);
    for (const u of this.powerups) r.drawPowerup(u);
    for (const e of this.enemies) r.drawEnemy(e);
    for (const o of this.orbs) r.drawOrb(o);
    for (const b of this.bullets) r.drawBullet(b);
    if (this.phase !== 'gameover') r.drawPlayer(this.player);
    r.drawParticles(this.particles);
    r.drawPopups(this.popups);
    r.drawHud(this);
    if (this.flashRed > 0) {
      ctx.fillStyle = `rgba(255, 40, 40, ${Math.min(0.35, this.flashRed)})`;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    }
    if (this.banner) {
      r.drawWaveBanner(this.banner.text, Math.min(1, this.banner.timer / 0.5));
    }
    if (this.phase === 'paused') {
      r.dim(0.55);
      r.drawCentered([
        { text: 'PAUSED', font: 'bold 48px system-ui, sans-serif', color: '#eef3ff' },
        { text: 'P or ESC to resume', font: '18px system-ui, sans-serif', color: '#8b98c9' },
      ], 230, 50);
    }
    if (this.phase === 'gameover') {
      r.dim(0.6);
      r.drawCentered([
        { text: 'RUN OVER', font: 'bold 56px system-ui, sans-serif', color: '#ff5d7a' },
        { text: 'FINAL SCORE', font: 'bold 18px system-ui, sans-serif', color: '#8b98c9' },
        { text: String(this.score).padStart(6, '0'), font: 'bold 52px system-ui, sans-serif', color: '#ffe45e' },
        { text: `BEST ${String(this.best).padStart(6, '0')}   ·   WAVE ${Math.max(1, this.wave)}   ·   ${this.kills} SCRAPPED   ·   ${this.coresBanked} CORES BANKED`, font: '16px system-ui, sans-serif', color: '#eef3ff' },
        { text: 'PRESS R OR CLICK TO FLY AGAIN', font: 'bold 20px system-ui, sans-serif', color: '#58e6a8' },
      ], 150, 62);
    }
  }

  // A read-only snapshot for the playtest driver (and nothing else).
  snapshot() {
    return {
      phase: this.phase,
      score: this.score,
      best: this.best,
      lives: this.player.lives,
      wave: this.wave,
      waveLeft: this.waveLeft,
      comboMult: this.comboMult,
      coresBanked: this.coresBanked,
      kills: this.kills,
      enemies: this.enemies.length,
      cores: this.cores.length,
      player: { x: Math.round(this.player.x), y: Math.round(this.player.y) },
      nearestEnemy: this.enemies.length > 0
        ? this.enemies.reduce((a, b) => (dist2(a.x, a.y, this.player.x, this.player.y) < dist2(b.x, b.y, this.player.x, this.player.y) ? a : b))
        : null,
    };
  }
}
