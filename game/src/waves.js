// Wave director for Ember Drift: turns a wave number into a spawn queue, then
// drips that queue into the field. Each wave costs more, spawns faster, and
// unlocks new scrap types, so the shape of the fight changes as the run goes on.

import { WAVES, WORLD } from './config.js';
import { makeEnemy } from './entities.js';

const TYPES = ['mite', 'mine', 'spinner', 'splitter'];

export class WaveDirector {
  constructor(rng) {
    this.rng = rng;
    this.wave = 0;
    this.queue = []; // enemy types waiting to spawn
    this.spawnTimer = 0;
    this.spawned = 0;
    this.alive = 0; // enemies currently on the field (kept by game.js)
    this.breather = 0; // seconds left before the next wave starts
    this.betweenWaves = false;
  }

  startWave(n) {
    this.wave = n;
    this.queue = this.buildQueue(n);
    this.spawnTimer = 0.4;
    this.spawned = 0;
    this.betweenWaves = false;
    this.breather = 0;
    return this.queue.length;
  }

  buildQueue(n) {
    let budget = WAVES.budgetBase + WAVES.budgetPerWave * (n - 1);
    const unlocked = TYPES.filter((t) => n >= WAVES.unlockWave[t]);
    const queue = [];
    // Spend the budget on a shuffled mix weighted toward the cheap chasers.
    while (budget > 0) {
      const affordable = unlocked.filter((t) => WAVES.cost[t] <= budget);
      const type = this.rng.pick(affordable);
      queue.push(type);
      budget -= WAVES.cost[type];
    }
    // Shuffle so the wave never arrives in cost order.
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.next() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    return queue;
  }

  spawnInterval() {
    const t = WAVES.spawnIntervalBase - WAVES.spawnIntervalPerWave * (this.wave - 1);
    return Math.max(WAVES.spawnIntervalMin, t);
  }

  speedBonus() {
    return WAVES.speedPerWave * (this.wave - 1);
  }

  // Pick an edge spawn point away from the player so nothing appears on top of them.
  spawnPoint(player) {
    const margin = 30;
    for (let tries = 0; tries < 8; tries++) {
      const edge = this.rng.int(0, 3);
      let x;
      let y;
      if (edge === 0) { x = this.rng.range(margin, WORLD.width - margin); y = WORLD.top + margin; }
      else if (edge === 1) { x = this.rng.range(margin, WORLD.width - margin); y = WORLD.height - margin; }
      else if (edge === 2) { x = margin; y = this.rng.range(WORLD.top + margin, WORLD.height - margin); }
      else { x = WORLD.width - margin; y = this.rng.range(WORLD.top + margin, WORLD.height - margin); }
      const dx = x - player.x;
      const dy = y - player.y;
      if (dx * dx + dy * dy > 220 * 220) return { x, y };
    }
    return { x: WORLD.width / 2, y: WORLD.top + margin };
  }

  // Advance the director one tick. Returns a freshly spawned enemy, or null.
  // game.js calls this only while the wave is live (not during the breather).
  update(dt, player) {
    if (this.queue.length === 0) return null;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return null;
    this.spawnTimer = this.spawnInterval() * this.rng.range(0.7, 1.3);
    const type = this.queue.shift();
    const p = this.spawnPoint(player);
    this.spawned++;
    return makeEnemy(type, p.x, p.y, this.speedBonus(), this.rng);
  }

  waveCleared() {
    return this.queue.length === 0 && this.alive === 0;
  }

  beginBreather() {
    this.betweenWaves = true;
    this.breather = WAVES.breatherSec;
  }

  updateBreather(dt) {
    if (!this.betweenWaves) return false;
    this.breather -= dt;
    if (this.breather <= 0) {
      this.betweenWaves = false;
      return true; // time to start the next wave
    }
    return false;
  }
}
