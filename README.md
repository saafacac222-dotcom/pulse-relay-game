# PULSE//RELAY — Booth-Ready 90-Second Tactical Esports Mini-Game

Built for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (**Category 3: Event Mini-Game** + **Best AI-Powered Workflow Story Bonus**).

**PULSE//RELAY** is a zero-install, offline-capable, 90-second esports booth mini-game designed for high-energy LAN, VCT/LCS, and GDC activations. Fans step up, type a tag, race a deterministic **Match Seed** against the **Champion Ghost**, and hand off cleanly in one click (or automatically via **Kiosk Auto-Reset Mode**).

- **100% Original IP & Assets:** Pure procedural Canvas 2D geometry and synthesized Web Audio API feedback (zero copyrighted Riot assets, zero external CDNs, zero MP3 downloads — works even on flaky conference Wi-Fi).
- **Complete 3-Phase Booth Loop (90 seconds):**
  1. **Phase 1 — `SNAP LOCK` (0–30s):** Hit pulsing hex-nodes inside the shrinking sweet-spot timing ring for `PERFECT` bonuses while avoiding red `X` Decoy Drones.
  2. **Phase 2 — `UTILITY READ` (30–60s):** Snap amber diamond Defuse Relays while dodging active geometric sweep hazard corridors.
  3. **Phase 3 — `CLUTCH PROTOCOL` (60–90s):** Track moving magenta Core Breakers and unleash **EMP Pulse** (`Space`, `E`, Right-Click, or touch button) at 100% charge to clear decoys and hazards for massive combo bursts.
- **Deterministic Seeded Replay & Ghost Racing:** Every match runs on an FNV-1a + Mulberry32 **Match Seed** (e.g., `PR-K9Q4-X2M7`). Finishing a run records a lightweight Champion Ghost so the next fan (or judge via `?seed=`) races the exact same target sequence side-by-side!
- **Companion JetBrains PyCharm Suite (`python/`):**
  - `python/balance_sim.py` runs **10,000 Monte Carlo simulated runs** across 4 skill tiers to verify fair score separation and reachable top ranks (`python/out/balance_report.json`).
  - `python/telemetry_analyzer.py` converts exported booth JSON match logs into an organizer activation recap (players/hour throughput, accuracy, reaction averages, phase share, leaderboard).
  - Verified with `pytest` and offline **JetBrains PyCharm 2025.2.1.1** static inspection (`inspect.bat`).

## JetBrains Tooling Used

- **JetBrains PyCharm `2025.2.1.1`** (`.idea/` committed in repo):
  - Authored and tested the Python Monte Carlo scoring simulator (`balance_sim.py`), booth telemetry analyzer (`telemetry_analyzer.py`), and `pytest` suite (`python/tests/test_pulse_relay.py`).
  - Ran offline PyCharm static inspection (`bin\inspect.bat`) on the Python module to catch type/style/dead-code issues before packaging.

See [`AI_SHOWCASE.md`](./AI_SHOWCASE.md) for the complete **Best AI-Powered Workflow Story** case study.

## Quick Local Run & Verification

Zero npm installs or build steps required!

```powershell
# 1. Start a local static server
python -m http.server 8090
# Open http://127.0.0.1:8090/

# 2. Verify JS syntax & deterministic engine unit tests (Node 22+)
npm run check
npm test

# 3. Verify Python balance simulation, telemetry analyzer & pytest
python python/balance_sim.py
python python/telemetry_analyzer.py python/sample_booth_telemetry.json --out-md python/out/sample_recap.md
python -m pytest python/tests -v
```

## License

[MIT License](./LICENSE)
