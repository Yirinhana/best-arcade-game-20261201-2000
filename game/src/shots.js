// Screenshot staging for Ember Drift. The game reads ?shot=<name>&seed=<n> and
// poses itself for a still: the autopilot flies and shoots like a decent player,
// the clock is stepped in fixed 1/60s slices, and the render happens after a
// known number of steps — so every screenshot is a real render of the game's
// own code, reproducible from its seed.
//
//   ?shot=title   the title screen, drifters wandering behind the logo
//   ?shot=action  mid-combat on wave 2, score on the board, lives full
//   ?shot=wave    deep in wave 4, one life lost, combo chain burning
//   ?shot=end     the game-over screen with the run's real final score
//
// With no ?shot parameter the game plays normally and none of this runs.

import { WORLD } from './config.js';
import { dist2, angleTo } from './rng.js';

const STEP = 1 / 60;

// Drive the ship for a staging run: chase the nearest core, keep a ring around
// the nearest enemy, fire at it, and dash clear when something gets too close.
export function autopilot(game) {
  const p = game.player;
  const input = game.input;
  const mouse = input.mouse;
  // Aim at the nearest enemy, else at the nearest core.
  let target = null;
  let best = Infinity;
  for (const e of game.enemies) {
    const d = dist2(e.x, e.y, p.x, p.y);
    if (d < best) { best = d; target = e; }
  }
  let core = null;
  let coreD = Infinity;
  for (const c of game.cores) {
    const d = dist2(c.x, c.y, p.x, p.y);
    if (d < coreD) { coreD = d; core = c; }
  }
  if (target) {
    mouse.x = target.x;
    mouse.y = target.y;
  } else if (core) {
    mouse.x = core.x;
    mouse.y = core.y;
  }
  mouse.down = target !== null;
  // Steer: toward the core when one is near, else hold ~200px off the enemy.
  let mx = 0;
  let my = 0;
  const goal = core && coreD < 200 * 200 ? core : target;
  if (goal) {
    const d = Math.sqrt(dist2(goal.x, goal.y, p.x, p.y)) || 1;
    const want = goal === target ? 200 : 0;
    const radial = (d - want) / Math.max(1, d);
    const a = angleTo(p.x, p.y, goal.x, goal.y);
    mx = Math.cos(a) * radial;
    my = Math.sin(a) * radial;
    // Strafe so the ship never sits still.
    mx += Math.cos(a + Math.PI / 2) * 0.5 * Math.sin(game.time * 2.3);
    my += Math.sin(a + Math.PI / 2) * 0.5 * Math.sin(game.time * 2.3);
  } else {
    mx = 0;
    my = -0.4;
  }
  input.keys.clear();
  if (mx < -0.25) input.keys.add('a');
  if (mx > 0.25) input.keys.add('d');
  if (my < -0.25) input.keys.add('w');
  if (my > 0.25) input.keys.add('s');
  // Dash out when an enemy closes inside 70px.
  if (best < 70 * 70 && p.dashCooldown <= 0) input.queuePress('Shift');
  // Keep the ship inside the field.
  if (p.x < 80) { input.keys.delete('a'); input.keys.add('d'); }
  if (p.x > WORLD.width - 80) { input.keys.delete('d'); input.keys.add('a'); }
  if (p.y < WORLD.top + 80) { input.keys.delete('w'); input.keys.add('s'); }
  if (p.y > WORLD.height - 80) { input.keys.delete('s'); input.keys.add('w'); }
}

function runSteps(game, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) {
    autopilot(game);
    game.step(STEP);
    if (game.phase !== 'playing') break;
  }
  game.input.endFrame();
}

// How busy a frame reads. What matters most is the fight around the skiff:
// hostiles close to it count far more than ones at the far edge, and a
// cluster of cores nearby counts too. A frame with fewer than 3 hostiles
// never counts — it is a lull by definition, whatever else is in it.
function busyness(game) {
  if (game.enemies.length < 3) return -1;
  let near = 0;
  for (const e of game.enemies) {
    if (dist2(e.x, e.y, game.player.x, game.player.y) < 320 * 320) near++;
  }
  let nearCores = 0;
  for (const c of game.cores) {
    if (dist2(c.x, c.y, game.player.x, game.player.y) < 320 * 320) nearCores++;
  }
  return near * 6 + game.enemies.length + Math.min(game.bullets.length, 8) + Math.min(nearCores, 4) * 2;
}

// The autopilot clears waves faster than they spawn, so a still taken at a
// fixed time can land in a lull. Instead, fly the run twice from the same
// seed — the first pass finds the busiest step, the second replays exactly to
// it — and take the still there. The run is deterministic, so both passes
// agree step for step.
function runToBusyMoment(game, seconds, seed) {
  const total = Math.round(seconds / STEP);
  let bestStep = 0;
  let bestScore = -1;
  for (let i = 0; i < total; i++) {
    autopilot(game);
    game.step(STEP);
    if (game.phase !== 'playing') break;
    const b = busyness(game);
    if (b > bestScore) {
      bestScore = b;
      bestStep = i + 1;
    }
  }
  game.reseed(seed);
  game.startRun();
  for (let i = 0; i < bestStep; i++) {
    autopilot(game);
    game.step(STEP);
  }
  game.input.endFrame();
}

// Pose the game for the requested shot. Returns the shot name, or null.
export function stageShot(game) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  if (shot === 'title') {
    // Title screen with the drifters already spread out.
    for (let i = 0; i < 6; i++) game.step(STEP);
    game.render();
    return 'title';
  }
  // Every action shot starts a real run and flies it with the autopilot.
  const seed = Number(params.get('seed') || '1') || 1;
  game.startRun();
  if (shot === 'action') {
    runToBusyMoment(game, 30, seed);
  } else if (shot === 'wave') {
    runToBusyMoment(game, 60, seed);
    // The wave shot shows a run that has already cost a life.
    if (game.player.lives > 2) {
      game.player.lives = 2;
      game.player.invuln = 1.5;
    }
  } else if (shot === 'end') {
    runSteps(game, 22);
    // End the run for real: strip the last life and let the nearest mite in.
    game.player.lives = 1;
    game.player.invuln = 0;
    game.player.shield = false;
    const near = game.snapshot().nearestEnemy;
    if (near) {
      near.x = game.player.x + 4;
      near.y = game.player.y;
      near.vx = 0;
      near.vy = 0;
    }
    game.step(STEP);
    if (game.phase !== 'gameover') {
      // The staged collision missed (dash invulnerability, say): force the hit
      // through the same code path a real collision takes.
      game.player.invuln = 0;
      game.player.dashTime = 0;
      game.damagePlayer(game.player.x + 10, game.player.y);
    }
  } else {
    return null;
  }
  game.render();
  return shot;
}
