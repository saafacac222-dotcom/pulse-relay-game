"""Booth telemetry analyzer for PULSE//RELAY exported JSON match logs.

Converts exported booth runs into an organizer activation recap (Markdown + JSON)
covering player throughput per hour, accuracy/reaction averages, phase scoring balance,
and top leaderboard seeds. Zero third-party dependencies required.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List


REQUIRED_FIELDS = {"seed", "playerTag", "score", "accuracyPct", "avgReactionMs", "phaseScores"}


def validate_record(record: Dict[str, Any]) -> Dict[str, Any]:
    missing = REQUIRED_FIELDS - set(record.keys())
    if missing:
        raise ValueError(f"Telemetry record missing required fields: {sorted(missing)}")
    phase_scores = record["phaseScores"]
    if not isinstance(phase_scores, list) or len(phase_scores) != 3:
        raise ValueError("phaseScores must be a 3-element list [p1, p2, p3]")
    score = int(record["score"])
    if score < 0:
        raise ValueError("score cannot be negative")
    return record


def analyze_records(records: List[Dict[str, Any]]) -> Dict[str, Any]:
    if not records:
        return {
            "totalRuns": 0,
            "uniquePlayers": 0,
            "estimatedThroughputPerHour": 0.0,
            "avgScore": 0.0,
            "avgAccuracyPct": 0.0,
            "avgReactionMs": 0.0,
            "phaseSharePct": [0.0, 0.0, 0.0],
            "topRuns": [],
        }

    validated = [validate_record(r) for r in records]
    n = len(validated)
    players = {str(r["playerTag"]).upper() for r in validated}
    avg_duration_s = sum(max(1.0, float(r.get("durationMs", 90_000)) / 1000.0) for r in validated) / n
    # Add realistic 18s booth reset/handoff interval between fans in line.
    throughput_hr = 3600.0 / (avg_duration_s + 18.0)

    p_totals = [sum(float(r["phaseScores"][i]) for r in validated) for i in range(3)]
    grand = sum(p_totals) or 1.0
    phase_share = [round((v / grand) * 100.0, 1) for v in p_totals]

    ranked = sorted(validated, key=lambda r: int(r["score"]), reverse=True)[:5]
    top_runs = [
        {
            "playerTag": r["playerTag"],
            "score": int(r["score"]),
            "seed": r["seed"],
            "accuracyPct": float(r["accuracyPct"]),
            "avgReactionMs": int(r["avgReactionMs"]),
        }
        for r in ranked
    ]

    return {
        "totalRuns": n,
        "uniquePlayers": len(players),
        "estimatedThroughputPerHour": round(throughput_hr, 1),
        "avgScore": round(sum(float(r["score"]) for r in validated) / n, 1),
        "avgAccuracyPct": round(sum(float(r["accuracyPct"]) for r in validated) / n, 1),
        "avgReactionMs": round(sum(float(r["avgReactionMs"]) for r in validated) / n, 1),
        "phaseSharePct": phase_share,
        "topRuns": top_runs,
    }


def render_markdown(summary: Dict[str, Any]) -> str:
    lines = [
        "# PULSE//RELAY — Booth Activation Telemetry Recap",
        "",
        f"- **Total Matches:** {summary['totalRuns']}",
        f"- **Unique Player Tags:** {summary['uniquePlayers']}",
        f"- **Estimated Booth Throughput:** {summary['estimatedThroughputPerHour']} players/hr (incl. 18s handoff)",
        f"- **Average Score:** {summary['avgScore']}",
        f"- **Average Accuracy:** {summary['avgAccuracyPct']}%",
        f"- **Average Reaction Time:** {summary['avgReactionMs']} ms",
        f"- **Phase Score Share (P1 / P2 / P3):** {summary['phaseSharePct'][0]}% / {summary['phaseSharePct'][1]}% / {summary['phaseSharePct'][2]}%",
        "",
        "## Top Runs",
        "",
    ]
    rows = [
        (
            str(idx),
            f"`{run['playerTag']}`",
            f"{run['score']:,}",
            f"{run['accuracyPct']:.1f}%",
            f"{run['avgReactionMs']} ms",
            f"`{run['seed']}`",
        )
        for idx, run in enumerate(summary["topRuns"], start=1)
    ]
    headers = ("Rank", "Player", "Score", "Accuracy", "Reaction", "Seed")
    widths = [
        max(len(headers[i]), *(len(r[i]) for r in rows)) if rows else len(headers[i])
        for i in range(len(headers))
    ]
    fmt_row = lambda cols: "| " + " | ".join(cols[i].ljust(widths[i]) for i in range(len(cols))) + " |"
    lines.append(fmt_row(headers))
    lines.append("| " + " | ".join("-" * w for w in widths) + " |")
    for row in rows:
        lines.append(fmt_row(row))
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze exported PULSE//RELAY telemetry JSON files.")
    parser.add_argument("input", nargs="+", type=Path, help="One or more exported telemetry JSON files.")
    parser.add_argument("--out-md", type=Path, default=None, help="Optional Markdown report output path.")
    args = parser.parse_args()

    records: List[Dict[str, Any]] = []
    for path in args.input:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(payload, list):
            records.extend(payload)
        else:
            records.append(payload)

    summary = analyze_records(records)
    md = render_markdown(summary)
    if args.out_md:
        args.out_md.parent.mkdir(parents=True, exist_ok=True)
        args.out_md.write_text(md, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
