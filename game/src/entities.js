// The things that move in Ember Drift: the salvage skiff, the scrap that hunts
// it, the bolts it fires, the ember cores it banks, and the sparks they all make.
// Plain objects, created by factories; game.js owns the update rules for them.

import { PLAYER, ENEMIES, CORES, POWERUPS, WORLD } from './config.js';
import { clamp, dist2, angleTo } from './rng.js';

export function makePlayer() {
  return {
    kind: 'player',
    x: WORLD.width / 2,
    y: WORLD.height - 110,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    lives: PLAYER.startLives,
    invuln: 0,
    dashTime: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirY: -1,
    fireTimer: 0,
    shield: false,
    overdrive: 0,
    magnet: 0,
    thrust: 0, // 0..1, for the engine-flame drawing
  };
}

export function makeEnemy(type, x, y, speedBonus, rng) {
  const spec = ENEMIES[type];
  const e = {
    kind: 'enemy',
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: rng.range(0, Math.PI * 2),
    radius: spec.radius,
    hp: spec.hp,
    speed: spec.speed + speedBonus + rng.range(-8, 8),
    score: spec.score,
    coreDrop: spec.coreDrop,
    fireTimer: rng.range(1.2, 2.4),
    pulse: rng.range(0, Math.PI * 2), // mine blink phase
    flash: 0, // white hit-flash timer
  };
  if (type === 'mine') {
    // Mines drift on a slow straight course from the edge they spawned on,
    // so they wander into the field instead of piling up where they arrived.
    const a = rng.range(0, Math.PI * 2);
    e.vx = Math.cos(a) * spec.speed;
    e.vy = Math.sin(a) * spec.speed;
  }
  return e;
}

export function makeBullet(x, y, angle, fromPlayer) {
  return {
    kind: 'bullet',
    x,
    y,
    vx: Math.cos(angle) * PLAYER.bulletSpeed,
    vy: Math.sin(angle) * PLAYER.bulletSpeed,
    radius: PLAYER.bulletRadius,
    damage: PLAYER.bulletDamage,
    fromPlayer,
    life: 1.1,
  };
}

// An enemy orb: slow, glowing, dodgeable. Fired only by spinners.
export function makeOrb(x, y, angle) {
  return {
    kind: 'orb',
    x,
    y,
    vx: Math.cos(angle) * 120,
    vy: Math.sin(angle) * 120,
    radius: 7,
    life: 6,
  };
}

export function makeCore(x, y, rng) {
  const a = rng.range(0, Math.PI * 2);
  const sp = rng.range(30, 80);
  return {
    kind: 'core',
    x,
    y,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    radius: CORES.radius,
    life: CORES.lifetimeSec,
    bob: rng.range(0, Math.PI * 2),
  };
}

export function makePowerup(x, y, type, rng) {
  return {
    kind: 'powerup',
    type, // 'shield' | 'overdrive' | 'magnet'
    x,
    y,
    vx: rng.range(-15, 15),
    vy: 24,
    radius: 13,
    life: POWERUPS.lifetimeSec,
    bob: rng.range(0, Math.PI * 2),
  };
}

export function makeParticle(x, y, color, count, speed, life, size) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random() * 0.7);
    parts.push({
      kind: 'particle',
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      radius: size * (0.5 + Math.random() * 0.8),
      color,
      life: life * (0.5 + Math.random() * 0.7),
      maxLife: life,
    });
  }
  return parts;
}

export function makePopup(x, y, text, color) {
  return { kind: 'popup', x, y, text, color, life: 0.9, maxLife: 0.9 };
}

// --- shared movement helpers -------------------------------------------------

export function moveEnemy(e, player, dt, rng) {
  const d2 = dist2(e.x, e.y, player.x, player.y);
  if (e.type === 'mite' || e.type === 'splitter') {
    // Chase, with a wobble so a pack never moves in lockstep.
    const a = angleTo(e.x, e.y, player.x, player.y) + Math.sin(e.pulse * 2 + e.y * 0.01) * 0.35;
    e.vx = Math.cos(a) * e.speed;
    e.vy = Math.sin(a) * e.speed;
    e.angle = a;
  } else if (e.type === 'spinner') {
    // Hold a ring around the player and strafe; fire on its timer.
    const want = 230;
    const d = Math.sqrt(d2) || 1;
    const radial = (d - want) / want;
    const a = angleTo(e.x, e.y, player.x, player.y);
    const strafe = Math.sin(e.pulse) > 0 ? 1 : -1;
    e.vx = (Math.cos(a) * radial + Math.cos(a + Math.PI / 2) * 0.6 * strafe) * e.speed;
    e.vy = (Math.sin(a) * radial + Math.sin(a + Math.PI / 2) * 0.6 * strafe) * e.speed;
    e.angle = a;
  } else {
    // Mine: hold its slow drift course; the walls bounce it back in.
  }
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  e.pulse += dt * 3;
  if (e.flash > 0) e.flash -= dt;
  // Stay inside the playfield; bounce off the walls.
  if (e.x < e.radius + 4) { e.x = e.radius + 4; e.vx = Math.abs(e.vx); }
  if (e.x > WORLD.width - e.radius - 4) { e.x = WORLD.width - e.radius - 4; e.vx = -Math.abs(e.vx); }
  if (e.y < WORLD.top + e.radius) { e.y = WORLD.top + e.radius; e.vy = Math.abs(e.vy); }
  if (e.y > WORLD.height - e.radius - 4) { e.y = WORLD.height - e.radius - 4; e.vy = -Math.abs(e.vy); }
}

export function moveCore(c, player, magnetOn, dt) {
  c.bob += dt * 4;
  if (magnetOn) {
    const d2 = dist2(c.x, c.y, player.x, player.y);
    if (d2 < CORES.magnetRadius * CORES.magnetRadius) {
      const d = Math.sqrt(d2) || 1;
      const pull = CORES.magnetSpeed * (1 - d / CORES.magnetRadius) + 120;
      c.vx += ((player.x - c.x) / d) * pull * dt * 3;
      c.vy += ((player.y - c.y) / d) * pull * dt * 3;
    }
  }
  c.vx *= Math.pow(0.4, dt);
  c.vy *= Math.pow(0.4, dt);
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.x = clamp(c.x, c.radius, WORLD.width - c.radius);
  c.y = clamp(c.y, WORLD.top + c.radius, WORLD.height - c.radius);
  c.life -= dt;
}
