"""Pytest suite for PULSE//RELAY balance simulator and telemetry analyzer."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from balance_sim import combo_multiplier, rank_for_score, run_benchmark
from telemetry_analyzer import analyze_records, render_markdown, validate_record


def test_combo_multiplier_scales_and_caps() -> None:
    assert combo_multiplier(0) == 1
    assert combo_multiplier(4) == 1
    assert combo_multiplier(5) == 2
    assert combo_multiplier(25) == 6
    assert combo_multiplier(99) == 6


def test_rank_thresholds_monotonic() -> None:
    assert rank_for_score(0) == "ROOKIE RUNNER"
    assert rank_for_score(12_000) == "ARENA CONTENDER"
    assert rank_for_score(20_000) == "PRO CHALLENGER"
    assert rank_for_score(30_000) == "APEX CAPTAIN"
    assert rank_for_score(42_000) == "RADIANT ACE"


def test_skill_tiers_separate_cleanly() -> None:
    report = run_benchmark(runs_per_profile=400, seed=1337)
    profiles = report["profiles"]
    assert profiles["casual_fan"]["mean_score"] < profiles["booth_regular"]["mean_score"]
    assert profiles["booth_regular"]["mean_score"] < profiles["competitive_gamer"]["mean_score"]
    assert profiles["competitive_gamer"]["mean_score"] < profiles["pro_challenger"]["mean_score"]
    assert profiles["pro_challenger"]["mean_score"] > 30_000


def test_telemetry_validation_and_summary() -> None:
    sample = [
        {
            "seed": "PR-ABCD-2345",
            "playerTag": "NOVA",
            "durationMs": 90_000,
            "score": 28_400,
            "accuracyPct": 89.2,
            "avgReactionMs": 310,
            "phaseScores": [7_200, 8_400, 12_800],
        },
        {
            "seed": "PR-WXYZ-6789",
            "playerTag": "KAI",
            "durationMs": 90_000,
            "score": 19_600,
            "accuracyPct": 76.5,
            "avgReactionMs": 420,
            "phaseScores": [5_600, 6_000, 8_000],
        },
    ]
    summary = analyze_records(sample)
    assert summary["totalRuns"] == 2
    assert summary["uniquePlayers"] == 2
    assert summary["avgScore"] == 24_000.0
    assert summary["topRuns"][0]["playerTag"] == "NOVA"
    assert summary["estimatedThroughputPerHour"] == pytest.approx(33.3, abs=0.2)
    md = render_markdown(summary)
    assert "NOVA" in md and "PR-ABCD-2345" in md


def test_telemetry_rejects_invalid_records() -> None:
    with pytest.raises(ValueError, match="missing required fields"):
        validate_record({"seed": "PR-1234"})
    with pytest.raises(ValueError, match="3-element list"):
        validate_record(
            {
                "seed": "PR-1234-5678",
                "playerTag": "TEST",
                "score": 100,
                "accuracyPct": 50.0,
                "avgReactionMs": 400,
                "phaseScores": [10, 20],
            }
        )
