// Ember Drift — tuning constants. One place for every number the game balances on,
// so a wave or a weapon can be retuned without touching the logic that uses it.

export const WORLD = {
  width: 960,
  height: 540,
  // Playfield margin the ship may not cross (the HUD lives above it).
  top: 64,
};

export const PLAYER = {
  radius: 15,
  accel: 2600,
  maxSpeed: 340,
  drag: 0.86, // per-frame velocity retention at 60 Hz, applied as Math.pow(drag, dt*60)
  fireInterval: 0.16,
  bulletSpeed: 640,
  bulletRadius: 5,
  bulletDamage: 1,
  dashSpeed: 900,
  dashTime: 0.16,
  dashCooldown: 1.6,
  invulnTime: 2.0,
  startLives: 3,
};

export const COMBO = {
  windowSec: 3.0, // a kill or a pickup inside this window after the last one keeps the chain
  maxMult: 8,
  stepEvery: 4, // every 4 chained actions raise the multiplier by 1
};

export const ENEMIES = {
  mite: { radius: 15, hp: 1, speed: 126, score: 50, coreDrop: 1, color: '#ff5d7a' },
  spinner: { radius: 18, hp: 2, speed: 72, score: 100, coreDrop: 2, color: '#c77dff' },
  splitter: { radius: 26, hp: 3, speed: 52, score: 150, coreDrop: 3, color: '#ff9e4f' },
  mine: { radius: 16, hp: 1, speed: 18, score: 40, coreDrop: 1, color: '#ff3b30', blastRadius: 78 },
};

export const WAVES = {
  // Spawn budget (points) per wave: a mite costs 1, spinner 2, splitter 3, mine 1.
  budgetBase: 8,
  budgetPerWave: 4,
  spawnIntervalBase: 0.8, // seconds between spawns at wave 1
  spawnIntervalMin: 0.3,
  spawnIntervalPerWave: 0.05,
  speedPerWave: 5, // px/s added to every enemy per wave
  // Which types may appear from which wave onward.
  unlockWave: { mite: 1, mine: 2, spinner: 2, splitter: 3 },
  cost: { mite: 1, spinner: 2, splitter: 3, mine: 1 },
  breatherSec: 2.5, // pause between waves
};

export const CORES = {
  radius: 9,
  lifetimeSec: 8,
  baseScore: 25, // multiplied by the combo multiplier on pickup
  magnetRadius: 150,
  magnetSpeed: 420,
};

export const POWERUPS = {
  dropChance: 0.12, // per kill
  lifetimeSec: 10,
  shieldSeconds: 0, // a shield absorbs exactly one hit, no timer
  overdriveSeconds: 8,
  magnetSeconds: 10,
};

export const SCORING = {
  closeKillBonusRadius: 130, // a kill closer than this pays double ("risk pays")
  waveClearBonus: 100, // times the wave number
};

export const COLORS = {
  bgTop: '#0a0e24',
  bgBottom: '#05060f',
  star: '#cdd8ff',
  player: '#7df9ff',
  playerDark: '#1fb6c9',
  bullet: '#ffe45e',
  core: '#ffb02e',
  coreGlow: '#ff7a1a',
  text: '#eef3ff',
  dimText: '#8b98c9',
  danger: '#ff3b30',
  ok: '#58e6a8',
};
