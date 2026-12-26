import assert from "node:assert/strict";
import test from "node:test";
import { createRng, hashSeed, sanitizePlayerTag, sanitizeSeed } from "../js/prng.js";
import {
  comboMultiplier,
  computeShotPoints,
  evaluateRingTiming,
  getPhaseAt,
  rankForScore,
  summarizeTelemetry,
} from "../js/scoring.js";

test("seeded PRNG produces identical target sequences for the same Match Seed", () => {
  const a = createRng("PR-K9Q4-X2M7");
  const b = createRng("pr-k9q4-x2m7");
  const c = createRng("PR-ZZZZ-9999");

  const seqA = Array.from({ length: 8 }, () => a.next());
  const seqB = Array.from({ length: 8 }, () => b.next());
  const seqC = Array.from({ length: 8 }, () => c.next());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.equal(hashSeed("PR-DEMO"), hashSeed(" pr-demo "));
});

test("sanitizers strip unsafe characters and clamp length", () => {
  assert.equal(sanitizeSeed("pr-12<script>!"), "PR-12SCRIPT");
  assert.equal(sanitizeSeed("x"), null);
  assert.equal(sanitizePlayerTag("nova_labs_999999"), "NOVA_LABS_99");
  assert.equal(sanitizePlayerTag("   "), "GUEST");
});

test("phases, timing, combo cap, and rank thresholds behave consistently", () => {
  assert.equal(getPhaseAt(0).id, "snap_lock");
  assert.equal(getPhaseAt(35_000).id, "utility_read");
  assert.equal(getPhaseAt(75_000).id, "clutch_protocol");
  assert.equal(getPhaseAt(90_000).id, "clutch_protocol");

  assert.equal(evaluateRingTiming(1.0), "perfect");
  assert.equal(evaluateRingTiming(0.7), "good");
  assert.equal(evaluateRingTiming(0.1), "early");

  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(5), 2);
  assert.equal(comboMultiplier(40), 6);

  assert.equal(computeShotPoints("hex", "perfect", 5), 500);
  assert.equal(computeShotPoints("relay", "good", 10), 960);
  assert.equal(rankForScore(42_500).tier, "RADIANT ACE");
});

test("telemetry summary computes accuracy, perfect %, reaction avg, and schema version", () => {
  const s = summarizeTelemetry({
    seed: "PR-K9Q4-X2M7",
    playerTag: "TESTER",
    score: 21_400,
    shotsFired: 20,
    hits: 16,
    misses: 4,
    perfectHits: 8,
    reactionTimesMs: [280, 320, 360],
    phaseScores: [6000, 6400, 9000],
  });
  assert.equal(s.schemaVersion, "1.0.0");
  assert.equal(s.accuracyPct, 80);
  assert.equal(s.perfectPct, 50);
  assert.equal(s.avgReactionMs, 320);
  assert.equal(s.rank, "PRO CHALLENGER");
});
