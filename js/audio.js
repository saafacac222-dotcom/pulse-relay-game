// Synthesized Web Audio API feedback engine (zero external audio files, works 100% offline).
// Cleanly unlocks on first user gesture and respects explicit Mute toggle.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  tone(freq, endFreq, duration, type = "triangle", gainPeak = 0.14) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  hit(quality, combo = 1) {
    const pitchBoost = Math.min(combo, 20) * 18;
    if (quality === "perfect") {
      this.tone(540 + pitchBoost, 960 + pitchBoost, 0.13, "triangle", 0.16);
      this.tone(810 + pitchBoost, 1280 + pitchBoost, 0.09, "sine", 0.09);
    } else if (quality === "good") {
      this.tone(420 + pitchBoost, 620 + pitchBoost, 0.1, "triangle", 0.12);
    } else {
      this.tone(310 + pitchBoost, 380 + pitchBoost, 0.08, "sine", 0.08);
    }
  }

  relay() {
    this.tone(480, 740, 0.11, "triangle", 0.13);
    this.tone(720, 1120, 0.16, "sine", 0.1);
  }

  decoyPenalty() {
    this.tone(190, 72, 0.24, "sawtooth", 0.14);
  }

  emp() {
    this.tone(240, 52, 0.36, "sawtooth", 0.16);
    this.tone(880, 140, 0.28, "sine", 0.1);
  }

  phaseShift() {
    this.tone(360, 540, 0.12, "triangle", 0.12);
    setTimeout(() => this.tone(540, 810, 0.18, "triangle", 0.12), 110);
  }

  finish() {
    [440, 554, 659, 880].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f * 1.02, 0.2, "triangle", 0.11), idx * 90);
    });
  }
}
