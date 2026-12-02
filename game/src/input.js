// Keyboard + mouse input for Ember Drift, in game-world coordinates.
// The canvas is letterboxed to the window; this module converts the pointer
// position into world space so aiming works at any window size.

export class Input {
  constructor(canvas, toWorld) {
    this.toWorld = toWorld; // (clientX, clientY) => {x, y} in world coordinates
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };
    this._pressed = new Set(); // edge-triggered keys, consumed once per frame
    this._clicked = false; // edge-triggered mouse click, consumed once per frame
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this._pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    this._onMove = (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    };
    this._onDown = (e) => {
      this._onMove(e);
      this.mouse.down = true;
      this._clicked = true;
    };
    this._onUp = () => {
      this.mouse.down = false;
    };
    this._onContext = (e) => e.preventDefault();
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('contextmenu', this._onContext);
  }

  axisX() {
    return (this.keys.has('d') || this.keys.has('ArrowRight') ? 1 : 0)
      - (this.keys.has('a') || this.keys.has('ArrowLeft') ? 1 : 0);
  }

  axisY() {
    return (this.keys.has('s') || this.keys.has('ArrowDown') ? 1 : 0)
      - (this.keys.has('w') || this.keys.has('ArrowUp') ? 1 : 0);
  }

  firing() {
    return this.mouse.down || this.keys.has(' ');
  }

  // Edge-triggered: true once for the frame the key went down, then cleared.
  pressed(name) {
    return this._pressed.has(name);
  }

  // Queue a synthetic key press (used by the screenshot autopilot).
  queuePress(name) {
    this._pressed.add(name);
  }

  clicked() {
    return this._clicked;
  }

  endFrame() {
    this._pressed.clear();
    this._clicked = false;
  }
}
