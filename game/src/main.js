// Ember Drift — bootstrap. Fixed-timestep updates (60 Hz) with rendering on
// every animation frame, so the game plays the same on any display. The canvas
// is sized to the window at device pixel ratio; the world is always 960x540
// and letterboxed inside it.

import { Game } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
// A staged run (?shot=...&seed=N) seeds the game from the URL so the still is
// reproducible; a real game seeds from the clock.
const seedParam = new URLSearchParams(window.location.search).get('seed');
const seed = seedParam ? Number(seedParam) || 1 : null;
const game = new Game(canvas, seed);

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  game.renderer.resize(window.innerWidth, window.innerHeight, dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

// A staged screenshot (?shot=...) renders once and stops: the still must not
// keep playing behind the capture.
const staged = stageShot(game);
if (staged) {
  document.title = `Ember Drift — ${staged}`;
} else {
  const STEP = 1 / 60;
  let acc = 0;
  let last = performance.now();
  const loop = (now) => {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // a tab that slept does not fast-forward the run
    acc += dt;
    while (acc >= STEP) {
      game.step(STEP);
      acc -= STEP;
    }
    game.render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Read-only snapshot for playtesting (score, lives, wave, phase). Nothing here
// changes the game; it only reports it.
window.__emberDrift = {
  snapshot: () => game.snapshot(),
  shot: () => staged,
};
