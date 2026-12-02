// All sound in Ember Drift is synthesised live with WebAudio: short oscillator
// blips and filtered noise bursts. No audio files, no network, nothing to load.
// The context is created on the first user gesture (start click / keypress),
// because browsers refuse audio before one.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  // Call from a user gesture. Safe to call repeatedly; it resumes a suspended context.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    return this.muted;
  }

  tone({ type = 'square', from = 440, to = null, dur = 0.08, vol = 0.5, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.2, vol = 0.5, cutoff = 1200, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  shoot() {
    this.tone({ type: 'square', from: 880, to: 320, dur: 0.07, vol: 0.22 });
  }

  explosion(big = false) {
    this.noise({ dur: big ? 0.45 : 0.22, vol: big ? 0.7 : 0.45, cutoff: big ? 900 : 1600 });
    this.tone({ type: 'sawtooth', from: 160, to: 40, dur: big ? 0.4 : 0.2, vol: 0.3 });
  }

  pickup(comboStep = 0) {
    const base = 660 + Math.min(comboStep, 12) * 40;
    this.tone({ type: 'sine', from: base, to: base * 1.5, dur: 0.1, vol: 0.35 });
    this.tone({ type: 'sine', from: base * 1.5, to: base * 2, dur: 0.09, vol: 0.25, when: 0.06 });
  }

  hurt() {
    this.tone({ type: 'sawtooth', from: 220, to: 55, dur: 0.35, vol: 0.5 });
    this.noise({ dur: 0.25, vol: 0.4, cutoff: 800 });
  }

  dash() {
    this.noise({ dur: 0.12, vol: 0.25, cutoff: 3200 });
  }

  waveStart() {
    this.tone({ type: 'triangle', from: 392, dur: 0.12, vol: 0.4 });
    this.tone({ type: 'triangle', from: 523, dur: 0.16, vol: 0.4, when: 0.11 });
  }

  powerup() {
    [523, 659, 784].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.12, vol: 0.35, when: i * 0.07 }));
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone({ type: 'triangle', from: f, dur: 0.22, vol: 0.4, when: i * 0.16 }));
  }
}
