"""Monte Carlo difficulty & fairness simulator for PULSE//RELAY.

Validates that the 90-second 3-phase scoring curve rewards skill cleanly
(Rookie < Arena Contender < Pro Challenger < Apex Captain < Radiant Ace)
without degenerate infinite-score exploits or unreachable top ranks.
Built and statically inspected in JetBrains PyCharm 2025.2.1.1.
"""

from __future__ import annotations

import json
import math
import random
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List

GAME_DURATION_MS = 90_000
PERFECT_POINTS = 250
GOOD_POINTS = 140
EARLY_POINTS = 80
RELAY_POINTS = 320
CORE_BREAKER_POINTS = 380
EMP_BONUS_POINTS = 180
DECOY_PENALTY = 200
HAZARD_PENALTY = 160
COMBO_STEP = 5
COMBO_CAP = 6


@dataclass(frozen=True)
class PlayerProfile:
    name: str
    hit_rate: float
    perfect_rate: float
    decoy_mistake_rate: float
    hazard_hit_rate: float
    targets_attempted_p1: int
    relays_attempted_p2: int
    cores_attempted_p3: int
    emp_uses_p3: int


PROFILES: List[PlayerProfile] = [
    PlayerProfile("casual_fan", 0.62, 0.22, 0.14, 0.22, 22, 10, 10, 1),
    PlayerProfile("booth_regular", 0.78, 0.38, 0.08, 0.12, 28, 13, 13, 2),
    PlayerProfile("competitive_gamer", 0.90, 0.56, 0.03, 0.05, 33, 16, 16, 3),
    PlayerProfile("pro_challenger", 0.96, 0.74, 0.01, 0.02, 36, 18, 19, 3),
]


def combo_multiplier(combo: int) -> int:
    return min(COMBO_CAP, 1 + max(0, combo) // COMBO_STEP)


def rank_for_score(score: int) -> str:
    if score >= 42_000:
        return "RADIANT ACE"
    if score >= 30_000:
        return "APEX CAPTAIN"
    if score >= 20_000:
        return "PRO CHALLENGER"
    if score >= 12_000:
        return "ARENA CONTENDER"
    return "ROOKIE RUNNER"


def simulate_run(profile: PlayerProfile, rng: random.Random) -> Dict[str, int]:
    score = 0
    combo = 0
    phase_scores = [0, 0, 0]

    # Phase 1: SNAP LOCK (precision ring hits + decoy penalty)
    for _ in range(profile.targets_attempted_p1):
        if rng.random() < profile.decoy_mistake_rate:
            score = max(0, score - DECOY_PENALTY)
            combo = 0
            continue
        if rng.random() < profile.hit_rate:
            combo += 1
            mult = combo_multiplier(combo)
            r = rng.random()
            if r < profile.perfect_rate:
                pts = PERFECT_POINTS * mult
            elif r < profile.perfect_rate + 0.45:
                pts = GOOD_POINTS * mult
            else:
                pts = EARLY_POINTS * mult
            score += pts
            phase_scores[0] += pts
        else:
            combo = 0

    # Phase 2: UTILITY READ (defuse relays + sweep hazards)
    for _ in range(profile.relays_attempted_p2):
        if rng.random() < profile.hazard_hit_rate:
            score = max(0, score - HAZARD_PENALTY)
            combo = 0
            continue
        if rng.random() < profile.hit_rate:
            combo += 1
            pts = RELAY_POINTS * combo_multiplier(combo)
            score += pts
            phase_scores[1] += pts
        else:
            combo = 0

    # Phase 3: CLUTCH PROTOCOL (moving Core Breakers + EMP clears)
    for _ in range(profile.cores_attempted_p3):
        if rng.random() < profile.hazard_hit_rate:
            score = max(0, score - HAZARD_PENALTY)
            combo = 0
        if rng.random() < profile.hit_rate:
            combo += 1
            mult = combo_multiplier(combo)
            pts = (CORE_BREAKER_POINTS if rng.random() < profile.perfect_rate else 260) * mult
            score += pts
            phase_scores[2] += pts
        else:
            combo = 0

    for _ in range(profile.emp_uses_p3):
        cleared = rng.randint(2, 4)
        pts = cleared * EMP_BONUS_POINTS * combo_multiplier(combo)
        score += pts
        phase_scores[2] += pts

    return {
        "total": score,
        "p1": phase_scores[0],
        "p2": phase_scores[1],
        "p3": phase_scores[2],
    }


def run_benchmark(runs_per_profile: int = 2500, seed: int = 2027) -> Dict[str, object]:
    if runs_per_profile <= 0:
        raise ValueError("runs_per_profile must be positive")
    rng = random.Random(seed)
    results = {}
    for profile in PROFILES:
        totals: List[int] = []
        p_sums = [0, 0, 0]
        rank_counts: Dict[str, int] = {}
        for _ in range(runs_per_profile):
            out = simulate_run(profile, rng)
            totals.append(out["total"])
            p_sums[0] += out["p1"]
            p_sums[1] += out["p2"]
            p_sums[2] += out["p3"]
            r = rank_for_score(out["total"])
            rank_counts[r] = rank_counts.get(r, 0) + 1
        totals.sort()
        mean = sum(totals) / len(totals)
        var = sum((x - mean) ** 2 for x in totals) / len(totals)
        results[profile.name] = {
            "profile": asdict(profile),
            "runs": runs_per_profile,
            "mean_score": round(mean, 1),
            "std_dev": round(math.sqrt(var), 1),
            "p10": totals[int(0.10 * len(totals))],
            "p50": totals[int(0.50 * len(totals))],
            "p90": totals[int(0.90 * len(totals))],
            "phase_mean": [round(s / runs_per_profile, 1) for s in p_sums],
            "rank_distribution": rank_counts,
        }
    return {
        "seed": seed,
        "runs_per_profile": runs_per_profile,
        "total_simulated_runs": runs_per_profile * len(PROFILES),
        "profiles": results,
    }


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "out"
    out_dir.mkdir(exist_ok=True)
    report = run_benchmark()
    out_path = out_dir / "balance_report.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Wrote {out_path} ({report['total_simulated_runs']} simulated runs)")
    for name, stats in report["profiles"].items():
        print(
            f"  {name:18s} mean={stats['mean_score']:8.1f}  "
            f"p50={stats['p50']:6d}  p90={stats['p90']:6d}  "
            f"phases={stats['phase_mean']}"
        )


if __name__ == "__main__":
    main()
