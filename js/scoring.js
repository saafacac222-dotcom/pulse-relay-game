// Pure scoring, phase rules, and telemetry contract for PULSE//RELAY.
// Zero DOM dependencies so rules run identically in the browser canvas and Node tests.

export const GAME_DURATION_MS = 90_000;
export const ARENA_WIDTH = 1200;
export const ARENA_HEIGHT = 720;

export const PHASES = [
  {
    index: 0,
    id: "snap_lock",
    name: "SNAP LOCK",
    tagline: "Hit pulsing hex-nodes inside the sweet-spot ring. Avoid red decoys!",
    startMs: 0,
    endMs: 30_000,
    accent: "#00aeef",
  },
  {
    index: 1,
    id: "utility_read",
    name: "UTILITY READ",
    tagline: "Clear safe Defuse Relays before sweep hazards detonate!",
    startMs: 30_000,
    endMs: 60_000,
    accent: "#f59e0b",
  },
  {
    index: 2,
    id: "clutch_protocol",
    name: "CLUTCH PROTOCOL",
    tagline: "Track Core Breakers & fire EMP Pulse [SPACE / Right-Click] when charged!",
    startMs: 60_000,
    endMs: 90_000,
    accent: "#ff2e93",
  },
];

export const SCORE_CONFIG = {
  perfectPoints: 250,
  goodPoints: 140,
  earlyPoints: 80,
  relayPoints: 320,
  coreBreakerPoints: 380,
  empTargetBonus: 180,
  decoyPenaltyPoints: 200,
  hazardPenaltyPoints: 160,
  empMaxCharge: 100,
  empChargePerHit: 18,
  empChargePerPerfect: 28,
  empChargePerRelay: 24,
  comboMultiplierCap: 6,
  comboStep: 5,
  perfectRingThreshold: 0.24,
  goodRingThreshold: 0.48,
};

export function getPhaseAt(elapsedMs) {
  const t = Math.max(0, Math.min(GAME_DURATION_MS - 1, elapsedMs));
  for (const phase of PHASES) {
    if (t >= phase.startMs && t < phase.endMs) return phase;
  }
  return PHASES[PHASES.length - 1];
}

export function comboMultiplier(combo) {
  const steps = Math.floor(Math.max(0, combo) / SCORE_CONFIG.comboStep);
  return Math.min(SCORE_CONFIG.comboMultiplierCap, 1 + steps);
}

/**
 * Evaluate ring-timing precision where progress is 0 (spawned) -> 1 (sweet spot) -> >1 (expired).
 */
export function evaluateRingTiming(ringProgress) {
  const delta = Math.abs(ringProgress - 1.0);
  if (delta <= SCORE_CONFIG.perfectRingThreshold) return "perfect";
  if (delta <= SCORE_CONFIG.goodRingThreshold) return "good";
  return "early";
}

export function computeShotPoints(kind, quality, comboAfterHit) {
  const mult = comboMultiplier(comboAfterHit);
  if (kind === "relay") {
    return SCORE_CONFIG.relayPoints * mult;
  }
  if (kind === "core_breaker") {
    const base = quality === "perfect" ? SCORE_CONFIG.coreBreakerPoints : SCORE_CONFIG.goodPoints + 120;
    return base * mult;
  }
  if (quality === "perfect") return SCORE_CONFIG.perfectPoints * mult;
  if (quality === "good") return SCORE_CONFIG.goodPoints * mult;
  return SCORE_CONFIG.earlyPoints * mult;
}

export function rankForScore(score) {
  if (score >= 42_000) return { tier: "RADIANT ACE", color: "#ff2e93" };
  if (score >= 30_000) return { tier: "APEX CAPTAIN", color: "#00aeef" };
  if (score >= 20_000) return { tier: "PRO CHALLENGER", color: "#f59e0b" };
  if (score >= 12_000) return { tier: "ARENA CONTENDER", color: "#22c55e" };
  return { tier: "ROOKIE RUNNER", color: "#94a3b8" };
}

export function summarizeTelemetry(run) {
  const shots = Math.max(0, run.shotsFired || 0);
  const hits = Math.max(0, run.hits || 0);
  const accuracyPct = shots > 0 ? Math.round((hits / shots) * 1000) / 10 : 0;
  const perfectPct = hits > 0 ? Math.round(((run.perfectHits || 0) / hits) * 1000) / 10 : 0;
  const reactions = Array.isArray(run.reactionTimesMs) ? run.reactionTimesMs : [];
  const avgReactionMs = reactions.length > 0
    ? Math.round(reactions.reduce((acc, v) => acc + v, 0) / reactions.length)
    : 0;
  return {
    schemaVersion: "1.0.0",
    game: "PULSE//RELAY",
    seed: run.seed,
    playerTag: run.playerTag,
    finishedAt: run.finishedAt || new Date().toISOString(),
    durationMs: Math.min(GAME_DURATION_MS, Math.round(run.durationMs || GAME_DURATION_MS)),
    score: Math.max(0, Math.round(run.score || 0)),
    rank: rankForScore(run.score || 0).tier,
    maxCombo: run.maxCombo || 0,
    shotsFired: shots,
    hits,
    misses: Math.max(0, run.misses || 0),
    decoyHits: Math.max(0, run.decoyHits || 0),
    hazardHits: Math.max(0, run.hazardHits || 0),
    empActivations: Math.max(0, run.empActivations || 0),
    accuracyPct,
    perfectPct,
    avgReactionMs,
    phaseScores: run.phaseScores || [0, 0, 0],
    ghostSamples: Array.isArray(run.ghostSamples) ? run.ghostSamples : [],
  };
}
