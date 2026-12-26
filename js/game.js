// 60fps Canvas 2D gameplay engine for PULSE//RELAY.
// 100% original geometric visuals, zero external assets, deterministic seeded spawning,
// ghost cursor replay, attract mode, and booth-safe instant reset.

import { createRng, generateMatchSeed } from "./prng.js";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  GAME_DURATION_MS,
  PHASES,
  SCORE_CONFIG,
  comboMultiplier,
  computeShotPoints,
  evaluateRingTiming,
  getPhaseAt,
  summarizeTelemetry,
} from "./scoring.js";

const MAX_GHOST_SAMPLES = 360;

export class PulseRelayGame {
  constructor(canvas, sound, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = "attract"; // "attract" | "playing" | "paused" | "finished"
    this.seed = generateMatchSeed();
    this.playerTag = "GUEST";
    this.rng = createRng(this.seed);
    this.reducedMotion = typeof window !== "undefined"
      && window.matchMedia
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.attractPaused = false;

    this.rafId = 0;
    this.lastFrameTime = 0;
    this.attractTime = 0;
    this.elapsedMs = 0;
    this.spawnTimerMs = 0;
    this.hazardTimerMs = 0;
    this.phaseIndex = 0;
    this.phaseBannerMs = 0;
    this.hitstopMs = 0;
    this.shakeMs = 0;
    this.shakeMag = 0;
    this.empWave = null;

    this.pointer = { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, active: false };
    this.targets = [];
    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.nextId = 1;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.empCharge = 0;
    this.empActivations = 0;
    this.shotsFired = 0;
    this.hits = 0;
    this.misses = 0;
    this.decoyHits = 0;
    this.hazardHits = 0;
    this.perfectHits = 0;
    this.reactionTimesMs = [];
    this.phaseScores = [0, 0, 0];

    this.ghostSamples = [];
    this.ghostAccumulatorMs = 0;
    this.activeGhost = null; // Array of {t, x, y, k} from champion run on same seed

    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = ARENA_WIDTH * dpr;
    this.canvas.height = ARENA_HEIGHT * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setReducedMotion(flag) {
    this.reducedMotion = Boolean(flag);
  }

  setAttractPaused(paused) {
    this.attractPaused = Boolean(paused);
  }

  setGhost(samples) {
    this.activeGhost = Array.isArray(samples) && samples.length > 0 ? samples : null;
  }

  startLoop() {
    if (this.rafId) return;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = now - this.lastFrameTime;
      this.lastFrameTime = now;
      const dtMs = Math.min(50, Math.max(0, rawDt));
      this.update(dtMs);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  startMatch({ seed, playerTag, ghostSamples }) {
    this.sound.unlock();
    this.seed = seed || generateMatchSeed();
    this.playerTag = playerTag || "GUEST";
    this.rng = createRng(this.seed);
    this.activeGhost = Array.isArray(ghostSamples) && ghostSamples.length > 0 ? ghostSamples : null;

    this.mode = "playing";
    this.elapsedMs = 0;
    this.spawnTimerMs = 220;
    this.hazardTimerMs = 1500;
    this.phaseIndex = 0;
    this.phaseBannerMs = 2000;
    this.hitstopMs = 0;
    this.shakeMs = 0;
    this.empWave = null;

    this.targets = [];
    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.nextId = 1;

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.empCharge = 30;
    this.empActivations = 0;
    this.shotsFired = 0;
    this.hits = 0;
    this.misses = 0;
    this.decoyHits = 0;
    this.hazardHits = 0;
    this.perfectHits = 0;
    this.reactionTimesMs = [];
    this.phaseScores = [0, 0, 0];
    this.ghostSamples = [];
    this.ghostAccumulatorMs = 0;

    // Seed an inviting immediate target pair so first second feels crisp.
    this.spawnTarget("hex", ARENA_WIDTH * 0.36, ARENA_HEIGHT * 0.5);
    this.spawnTarget("hex", ARENA_WIDTH * 0.64, ARENA_HEIGHT * 0.45);
    this.sound.phaseShift();
    this.emitHud();
  }

  returnToAttract() {
    this.mode = "attract";
    this.targets = [];
    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.empWave = null;
    this.emitHud();
  }

  togglePause() {
    if (this.mode === "playing") {
      this.mode = "paused";
      this.emitHud();
    } else if (this.mode === "paused") {
      this.mode = "playing";
      this.lastFrameTime = performance.now();
      this.emitHud();
    }
  }

  setPointerFromClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointer.x = ((clientX - rect.left) / rect.width) * ARENA_WIDTH;
    this.pointer.y = ((clientY - rect.top) / rect.height) * ARENA_HEIGHT;
    this.pointer.active = true;
  }

  spawnTarget(kind, fixedX = null, fixedY = null) {
    const marginX = 110;
    const marginTop = 128;
    const marginBottom = 86;
    const x = fixedX !== null ? fixedX : this.rng.range(marginX, ARENA_WIDTH - marginX);
    const y = fixedY !== null ? fixedY : this.rng.range(marginTop, ARENA_HEIGHT - marginBottom);

    let radius = 34;
    let sweetSpotMs = 1050;
    let lifetimeMs = 2150;
    let vx = 0;
    let vy = 0;

    if (kind === "decoy") {
      radius = 30;
      sweetSpotMs = 1000;
      lifetimeMs = 2300;
    } else if (kind === "relay") {
      radius = 36;
      sweetSpotMs = 1150;
      lifetimeMs = 2650;
    } else if (kind === "core_breaker") {
      radius = 32;
      sweetSpotMs = 950;
      lifetimeMs = 2400;
      const angle = this.rng.range(0, Math.PI * 2);
      const speed = this.rng.range(95, 160);
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
    }

    this.targets.push({
      id: this.nextId++,
      kind,
      x,
      y,
      vx,
      vy,
      radius,
      ageMs: 0,
      sweetSpotMs,
      lifetimeMs,
      trail: [],
    });
  }

  spawnHazard() {
    const horizontal = this.rng.next() > 0.5;
    if (horizontal) {
      const y = this.rng.range(160, ARENA_HEIGHT - 160);
      this.hazards.push({
        id: this.nextId++,
        orientation: "h",
        pos: y,
        thickness: 94,
        ageMs: 0,
        warnMs: 1150,
        activeMs: 750,
        detonated: false,
      });
    } else {
      const x = this.rng.range(190, ARENA_WIDTH - 190);
      this.hazards.push({
        id: this.nextId++,
        orientation: "v",
        pos: x,
        thickness: 108,
        ageMs: 0,
        warnMs: 1150,
        activeMs: 750,
        detonated: false,
      });
    }
  }

  triggerEmp() {
    if (this.mode !== "playing") return false;
    if (this.empCharge < SCORE_CONFIG.empMaxCharge) return false;

    this.empCharge = 0;
    this.empActivations += 1;
    this.empWave = { x: this.pointer.x, y: this.pointer.y, r: 24, alpha: 1 };
    this.sound.emp();
    this.triggerShake(180, 9);
    this.hitstopMs = this.reducedMotion ? 0 : 40;

    let cleared = 0;
    const mult = comboMultiplier(this.combo);
    for (const t of this.targets) {
      if (t.kind === "decoy") {
        this.spawnBurst(t.x, t.y, "#ff4d6d", 12);
      } else {
        cleared += 1;
        this.hits += 1;
        this.spawnBurst(t.x, t.y, "#00f0ff", 16);
        const pts = SCORE_CONFIG.empTargetBonus * mult;
        this.addPoints(pts, t.x, t.y, `EMP +${pts}`, "#00f0ff");
      }
    }
    this.targets = [];
    if (this.hazards.length > 0) {
      this.hazards = [];
      this.addPopup(ARENA_WIDTH / 2, 160, "HAZARDS PURGED", "#f59e0b", 22);
    }
    this.recordGhostSample("emp");
    if (cleared > 0) {
      this.combo += cleared;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
    }
    this.emitHud();
    return true;
  }

  handleShot(x, y) {
    if (this.mode !== "playing") return;
    this.sound.unlock();
    this.pointer.x = x;
    this.pointer.y = y;
    this.shotsFired += 1;

    // Hit active sweep hazard check (Phase 2 & 3 spatial read penalty).
    for (const h of this.hazards) {
      const isHot = h.ageMs >= h.warnMs && h.ageMs < h.warnMs + h.activeMs;
      if (!isHot) continue;
      const inBand = h.orientation === "h"
        ? Math.abs(y - h.pos) <= h.thickness * 0.5
        : Math.abs(x - h.pos) <= h.thickness * 0.5;
      if (inBand) {
        this.hazardHits += 1;
        this.combo = 0;
        this.score = Math.max(0, this.score - SCORE_CONFIG.hazardPenaltyPoints);
        this.sound.decoyPenalty();
        this.triggerShake(140, 7);
        this.addPopup(x, y, `JAMMED -${SCORE_CONFIG.hazardPenaltyPoints}`, "#f59e0b", 18);
        this.spawnBurst(x, y, "#f59e0b", 12);
        this.recordGhostSample("haz");
        this.emitHud();
        return;
      }
    }

    // Check top-most target collision with generous booth hitbox (+10px).
    for (let i = this.targets.length - 1; i >= 0; i -= 1) {
      const t = this.targets[i];
      const dx = x - t.x;
      const dy = y - t.y;
      if (dx * dx + dy * dy <= (t.radius + 10) * (t.radius + 10)) {
        this.targets.splice(i, 1);

        if (t.kind === "decoy") {
          this.decoyHits += 1;
          this.combo = 0;
          this.score = Math.max(0, this.score - SCORE_CONFIG.decoyPenaltyPoints);
          this.sound.decoyPenalty();
          this.triggerShake(160, 8);
          this.spawnBurst(t.x, t.y, "#ff4d6d", 16);
          this.addPopup(t.x, t.y, `DECOY -${SCORE_CONFIG.decoyPenaltyPoints}`, "#ff4d6d", 18);
          this.recordGhostSample("decoy");
          this.emitHud();
          return;
        }

        const progress = t.ageMs / t.sweetSpotMs;
        const quality = t.kind === "relay" ? "good" : evaluateRingTiming(progress);
        this.hits += 1;
        this.combo += 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.reactionTimesMs.push(Math.round(t.ageMs));

        if (quality === "perfect") {
          this.perfectHits += 1;
          this.empCharge = Math.min(SCORE_CONFIG.empMaxCharge, this.empCharge + SCORE_CONFIG.empChargePerPerfect);
          this.hitstopMs = this.reducedMotion ? 0 : 22;
        } else if (t.kind === "relay") {
          this.empCharge = Math.min(SCORE_CONFIG.empMaxCharge, this.empCharge + SCORE_CONFIG.empChargePerRelay);
        } else {
          this.empCharge = Math.min(SCORE_CONFIG.empMaxCharge, this.empCharge + SCORE_CONFIG.empChargePerHit);
        }

        const pts = computeShotPoints(t.kind, quality, this.combo);
        const color = quality === "perfect"
          ? "#38f9d7"
          : t.kind === "relay"
            ? "#f59e0b"
            : t.kind === "core_breaker"
              ? "#ff2e93"
              : "#00aeef";
        const label = quality === "perfect"
          ? `PERFECT +${pts}`
          : t.kind === "relay"
            ? `RELAY +${pts}`
            : `+${pts}`;
        if (t.kind === "relay") {
          this.sound.relay();
        } else {
          this.sound.hit(quality, this.combo);
        }
        this.addPoints(pts, t.x, t.y, label, color);
        this.spawnBurst(t.x, t.y, color, quality === "perfect" ? 18 : 11);
        this.recordGhostSample("hit");
        this.emitHud();
        return;
      }
    }

    // Missed click resets combo gently (zero point deduction so casual fans still enjoy playing).
    this.misses += 1;
    this.combo = 0;
    this.spawnBurst(x, y, "#64748b", 6);
    this.addPopup(x, y, "MISS", "#94a3b8", 13);
    this.recordGhostSample("miss");
    this.emitHud();
  }

  addPoints(pts, x, y, label, color) {
    this.score += pts;
    this.phaseScores[this.phaseIndex] += pts;
    this.addPopup(x, y, label, color, pts >= 500 ? 20 : 16);
  }

  addPopup(x, y, text, color, size = 16) {
    this.popups.push({ x, y, text, color, size, ageMs: 0, maxMs: 720 });
  }

  spawnBurst(x, y, color, count) {
    const actualCount = this.reducedMotion ? Math.min(4, count) : count;
    for (let i = 0; i < actualCount; i += 1) {
      const a = (Math.PI * 2 * i) / actualCount + Math.random() * 0.4;
      const spd = 70 + Math.random() * 210;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        r: 2.5 + Math.random() * 3.5,
        ageMs: 0,
        maxMs: 360 + Math.random() * 260,
      });
    }
  }

  triggerShake(ms, mag) {
    if (this.reducedMotion) return;
    this.shakeMs = Math.max(this.shakeMs, ms);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  recordGhostSample(kind) {
    if (this.ghostSamples.length >= MAX_GHOST_SAMPLES) return;
    this.ghostSamples.push({
      t: Math.round(this.elapsedMs),
      x: Math.round(this.pointer.x),
      y: Math.round(this.pointer.y),
      k: kind,
    });
  }

  update(dtMs) {
    if (this.mode === "attract") {
      if (!this.attractPaused && !this.reducedMotion) {
        this.attractTime += dtMs;
      }
      return;
    }

    if (this.mode === "paused" || this.mode === "finished") {
      this.updateEffects(dtMs * 0.4);
      return;
    }

    if (this.hitstopMs > 0) {
      this.hitstopMs = Math.max(0, this.hitstopMs - dtMs);
      this.updateEffects(dtMs * 0.3);
      return;
    }

    this.elapsedMs += dtMs;
    if (this.elapsedMs >= GAME_DURATION_MS) {
      this.elapsedMs = GAME_DURATION_MS;
      this.mode = "finished";
      this.sound.finish();
      const summary = summarizeTelemetry({
        seed: this.seed,
        playerTag: this.playerTag,
        durationMs: this.elapsedMs,
        score: this.score,
        maxCombo: this.maxCombo,
        shotsFired: this.shotsFired,
        hits: this.hits,
        misses: this.misses,
        decoyHits: this.decoyHits,
        hazardHits: this.hazardHits,
        empActivations: this.empActivations,
        perfectHits: this.perfectHits,
        reactionTimesMs: this.reactionTimesMs,
        phaseScores: [...this.phaseScores],
        ghostSamples: this.ghostSamples,
      });
      if (this.callbacks.onFinish) {
        this.callbacks.onFinish(summary);
      }
      this.emitHud();
      return;
    }

    const phase = getPhaseAt(this.elapsedMs);
    if (phase.index !== this.phaseIndex) {
      this.phaseIndex = phase.index;
      this.phaseBannerMs = 2200;
      this.sound.phaseShift();
      this.empCharge = Math.min(SCORE_CONFIG.empMaxCharge, this.empCharge + 25);
    }
    this.phaseBannerMs = Math.max(0, this.phaseBannerMs - dtMs);

    // Record periodic cursor sample for Ghost Replay racing.
    this.ghostAccumulatorMs += dtMs;
    if (this.ghostAccumulatorMs >= 260) {
      this.ghostAccumulatorMs = 0;
      this.recordGhostSample("mv");
    }

    // Spawner logic tuned to match Python Monte Carlo difficulty curve.
    this.spawnTimerMs -= dtMs;
    if (this.spawnTimerMs <= 0) {
      if (this.phaseIndex === 0) {
        const isDecoy = this.rng.next() < 0.2 && this.targets.some((t) => t.kind !== "decoy");
        this.spawnTarget(isDecoy ? "decoy" : "hex");
        this.spawnTimerMs = this.rng.range(640, 880);
      } else if (this.phaseIndex === 1) {
        const roll = this.rng.next();
        if (roll < 0.56) {
          this.spawnTarget("relay");
        } else if (roll < 0.78) {
          this.spawnTarget("hex");
        } else {
          this.spawnTarget("decoy");
        }
        this.spawnTimerMs = this.rng.range(700, 980);
      } else {
        const roll = this.rng.next();
        if (roll < 0.55) {
          this.spawnTarget("core_breaker");
        } else if (roll < 0.8) {
          this.spawnTarget("relay");
        } else {
          this.spawnTarget("decoy");
        }
        this.spawnTimerMs = this.rng.range(560, 820);
      }
    }

    if (this.phaseIndex >= 1) {
      this.hazardTimerMs -= dtMs;
      if (this.hazardTimerMs <= 0) {
        this.spawnHazard();
        this.hazardTimerMs = this.phaseIndex === 2 ? this.rng.range(2600, 3600) : this.rng.range(3100, 4200);
      }
    }

    // Advance targets & bounce Core Breakers off arena walls.
    for (let i = this.targets.length - 1; i >= 0; i -= 1) {
      const t = this.targets[i];
      t.ageMs += dtMs;
      if (t.vx || t.vy) {
        t.trail.push({ x: t.x, y: t.y });
        if (t.trail.length > 10) t.trail.shift();
        t.x += (t.vx * dtMs) / 1000;
        t.y += (t.vy * dtMs) / 1000;
        if (t.x < 90 || t.x > ARENA_WIDTH - 90) t.vx *= -1;
        if (t.y < 120 || t.y > ARENA_HEIGHT - 80) t.vy *= -1;
        t.x = Math.max(90, Math.min(ARENA_WIDTH - 90, t.x));
        t.y = Math.max(120, Math.min(ARENA_HEIGHT - 80, t.y));
      }
      if (t.ageMs >= t.lifetimeMs) {
        this.targets.splice(i, 1);
      }
    }

    // Advance hazard sweep bands.
    for (let i = this.hazards.length - 1; i >= 0; i -= 1) {
      const h = this.hazards[i];
      h.ageMs += dtMs;
      if (h.ageMs >= h.warnMs + h.activeMs) {
        this.hazards.splice(i, 1);
      }
    }

    this.updateEffects(dtMs);
    this.emitHud();
  }

  updateEffects(dtMs) {
    this.shakeMs = Math.max(0, this.shakeMs - dtMs);
    if (this.empWave) {
      this.empWave.r += dtMs * 1.9;
      this.empWave.alpha -= dtMs / 460;
      if (this.empWave.alpha <= 0) this.empWave = null;
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.ageMs += dtMs;
      p.x += (p.vx * dtMs) / 1000;
      p.y += (p.vy * dtMs) / 1000;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.ageMs >= p.maxMs) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i];
      pop.ageMs += dtMs;
      pop.y -= dtMs * 0.055;
      if (pop.ageMs >= pop.maxMs) this.popups.splice(i, 1);
    }
  }

  emitHud() {
    if (!this.callbacks.onHud) return;
    const phase = getPhaseAt(this.elapsedMs);
    this.callbacks.onHud({
      mode: this.mode,
      seed: this.seed,
      score: this.score,
      combo: this.combo,
      multiplier: comboMultiplier(this.combo),
      timeLeftSec: Math.max(0, (GAME_DURATION_MS - this.elapsedMs) / 1000),
      phaseName: phase.name,
      phaseIndex: phase.index,
      phaseAccent: phase.accent,
      empCharge: Math.round(this.empCharge),
      accuracyPct: this.shotsFired > 0 ? Math.round((this.hits / this.shotsFired) * 100) : 100,
      hasGhost: Boolean(this.activeGhost),
    });
  }

  render() {
    const ctx = this.ctx;
    ctx.save();

    if (this.shakeMs > 0) {
      const s = this.shakeMag * (this.shakeMs / 180);
      ctx.translate((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2);
    }

    // Background obsidian gradient + subtle tactical grid.
    const bg = ctx.createRadialGradient(
      ARENA_WIDTH * 0.5,
      ARENA_HEIGHT * 0.35,
      60,
      ARENA_WIDTH * 0.5,
      ARENA_HEIGHT * 0.5,
      ARENA_WIDTH * 0.72
    );
    bg.addColorStop(0, "#0b1930");
    bg.addColorStop(0.55, "#070f1e");
    bg.addColorStop(1, "#040811");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    this.drawGrid(ctx);

    if (this.mode === "attract") {
      this.drawAttractScene(ctx);
      ctx.restore();
      return;
    }

    this.drawHazards(ctx);
    this.drawGhost(ctx);
    this.drawTargets(ctx);
    this.drawEmpWave(ctx);
    this.drawParticles(ctx);
    this.drawPopups(ctx);
    this.drawReticle(ctx);

    if (this.phaseBannerMs > 0) {
      const phase = PHASES[this.phaseIndex];
      const alpha = Math.min(1, this.phaseBannerMs / 450);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(6, 12, 24, 0.76)";
      ctx.fillRect(ARENA_WIDTH * 0.5 - 300, 18, 600, 68);
      ctx.strokeStyle = phase.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(ARENA_WIDTH * 0.5 - 300, 18, 600, 68);
      ctx.fillStyle = phase.accent;
      ctx.font = "800 22px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`PHASE ${phase.index + 1} // ${phase.name}`, ARENA_WIDTH * 0.5, 48);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "500 13px system-ui, -apple-system, sans-serif";
      ctx.fillText(phase.tagline, ARENA_WIDTH * 0.5, 70);
      ctx.restore();
    }

    ctx.restore();
  }

  drawGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = "rgba(0, 174, 239, 0.08)";
    ctx.lineWidth = 1;
    const step = 60;
    for (let x = 0; x <= ARENA_WIDTH; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= ARENA_HEIGHT; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }
    // Corner arena brackets (clean tactical aesthetic).
    ctx.strokeStyle = "rgba(0, 174, 239, 0.38)";
    ctx.lineWidth = 2.5;
    const m = 24;
    const b = 34;
    const corners = [
      [m, m, 1, 1],
      [ARENA_WIDTH - m, m, -1, 1],
      [m, ARENA_HEIGHT - m, 1, -1],
      [ARENA_WIDTH - m, ARENA_HEIGHT - m, -1, -1],
    ];
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * b, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * b);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawAttractScene(ctx) {
    const t = this.attractTime / 1000;
    const nodes = [
      { x: 240, y: 260 + Math.sin(t * 1.1) * 18, c: "#00aeef", r: 34, label: "SNAP" },
      { x: 960, y: 240 + Math.cos(t * 0.9) * 20, c: "#f59e0b", r: 36, label: "READ" },
      { x: 290, y: 520 + Math.cos(t * 1.2) * 14, c: "#ff4d6d", r: 28, decoy: true },
      { x: 910, y: 510 + Math.sin(t * 1.3) * 16, c: "#ff2e93", r: 34, label: "CLUTCH" },
    ];
    // Draw gentle orbiting ring lines connecting arena periphery.
    ctx.save();
    ctx.strokeStyle = "rgba(56, 249, 215, 0.12)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, 290, t * 0.15, t * 0.15 + Math.PI * 1.65);
    ctx.stroke();
    ctx.restore();

    for (const n of nodes) {
      const progress = (t * 0.55 + n.x * 0.001) % 1.3;
      this.drawHexNode(ctx, n.x, n.y, n.r, n.decoy ? "decoy" : "hex", n.c, progress);
    }
  }

  drawHazards(ctx) {
    for (const h of this.hazards) {
      const isHot = h.ageMs >= h.warnMs;
      const warnRatio = Math.min(1, h.ageMs / h.warnMs);
      ctx.save();
      if (isHot) {
        ctx.fillStyle = "rgba(245, 158, 11, 0.30)";
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 3;
      } else {
        ctx.fillStyle = `rgba(245, 158, 11, ${0.06 + warnRatio * 0.12})`;
        ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
      }

      if (h.orientation === "h") {
        ctx.fillRect(0, h.pos - h.thickness * 0.5, ARENA_WIDTH, h.thickness);
        ctx.strokeRect(0, h.pos - h.thickness * 0.5, ARENA_WIDTH, h.thickness);
        ctx.setLineDash([]);
        ctx.fillStyle = "#fde68a";
        ctx.font = "700 12px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(isHot ? "ACTIVE HAZARD — DO NOT CLICK INSIDE" : "INCOMING SWEEP", 36, h.pos + 4);
      } else {
        ctx.fillRect(h.pos - h.thickness * 0.5, 0, h.thickness, ARENA_HEIGHT);
        ctx.strokeRect(h.pos - h.thickness * 0.5, 0, h.thickness, ARENA_HEIGHT);
        ctx.setLineDash([]);
        ctx.fillStyle = "#fde68a";
        ctx.font = "700 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isHot ? "ACTIVE" : "SWEEP", h.pos, 108);
      }
      ctx.restore();
    }
  }

  drawGhost(ctx) {
    if (!this.activeGhost || this.activeGhost.length < 2) return;
    let prev = this.activeGhost[0];
    let next = prev;
    for (let i = 0; i < this.activeGhost.length; i += 1) {
      if (this.activeGhost[i].t <= this.elapsedMs) {
        prev = this.activeGhost[i];
      } else {
        next = this.activeGhost[i];
        break;
      }
    }
    const span = Math.max(1, next.t - prev.t);
    const alpha = Math.min(1, Math.max(0, (this.elapsedMs - prev.t) / span));
    const gx = prev.x + (next.x - prev.x) * alpha;
    const gy = prev.y + (next.y - prev.y) * alpha;

    ctx.save();
    ctx.strokeStyle = "rgba(167, 139, 250, 0.72)";
    ctx.fillStyle = "rgba(167, 139, 250, 0.16)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(gx, gy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ddd6fe";
    ctx.font = "700 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("GHOST", gx, gy - 26);
    ctx.restore();
  }

  drawTargets(ctx) {
    for (const t of this.targets) {
      if (t.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 46, 147, 0.35)";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        t.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
        ctx.restore();
      }
      const progress = t.ageMs / t.sweetSpotMs;
      const color = t.kind === "decoy"
        ? "#ff4d6d"
        : t.kind === "relay"
          ? "#f59e0b"
          : t.kind === "core_breaker"
            ? "#ff2e93"
            : "#00aeef";
      this.drawHexNode(ctx, t.x, t.y, t.radius, t.kind, color, progress);
    }
  }

  drawHexNode(ctx, x, y, r, kind, color, progress) {
    ctx.save();
    ctx.translate(x, y);

    // Outer shrinking timing ring (sweet spot when outerRadius ~= r).
    if (kind !== "decoy") {
      const clamped = Math.max(0.75, 2.25 - progress * 1.25);
      const isSweet = Math.abs(progress - 1.0) <= SCORE_CONFIG.perfectRingThreshold;
      ctx.strokeStyle = isSweet ? "#38f9d7" : color;
      ctx.globalAlpha = isSweet ? 0.95 : 0.45;
      ctx.lineWidth = isSweet ? 4 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * clamped, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    // Hexagon body.
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = kind === "decoy" ? "rgba(127, 29, 29, 0.72)" : "rgba(10, 22, 42, 0.85)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = kind === "core_breaker" ? 4 : 3;
    ctx.stroke();

    // Inner glyph (accessible shape differentiation in addition to color).
    ctx.strokeStyle = kind === "decoy" ? "#fecaca" : "#f8fafc";
    ctx.lineWidth = 2.5;
    if (kind === "decoy") {
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.moveTo(10, -10);
      ctx.lineTo(-10, 10);
      ctx.stroke();
    } else if (kind === "relay") {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.stroke();
    } else if (kind === "core_breaker") {
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#ff2e93";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#38f9d7";
      ctx.fill();
    }
    ctx.restore();
  }

  drawEmpWave(ctx) {
    if (!this.empWave) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.empWave.alpha);
    ctx.strokeStyle = "#38f9d7";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(this.empWave.x, this.empWave.y, this.empWave.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.ageMs / p.maxMs);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * a, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPopups(ctx) {
    for (const pop of this.popups) {
      const a = Math.max(0, 1 - pop.ageMs / pop.maxMs);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pop.color;
      ctx.font = `800 ${pop.size}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  drawReticle(ctx) {
    if (!this.pointer.active || this.mode !== "playing") return;
    const { x, y } = this.pointer;
    ctx.save();
    ctx.strokeStyle = this.empCharge >= SCORE_CONFIG.empMaxCharge ? "#38f9d7" : "rgba(248, 250, 252, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 19, y);
    ctx.lineTo(x - 8, y);
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 19, y);
    ctx.moveTo(x, y - 19);
    ctx.lineTo(x, y - 8);
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x, y + 19);
    ctx.stroke();
    ctx.restore();
  }
}
