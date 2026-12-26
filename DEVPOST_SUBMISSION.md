# Devpost Submission — PULSE//RELAY (Cloud9 x JetBrains: Sky's The Limit Hackathon 2026)

## Project Title
**PULSE//RELAY — 90s Booth-Ready Tactical Esports Mini-Game**

## Category & Bonus Track
- **Primary Category:** Category 3 — **Event Mini-Game**
- **Bonus Track:** **Best AI-Powered Workflow Story** → `https://github.com/saafacac222-dotcom/pulse-relay-game/blob/main/AI_SHOWCASE.md`

## Links
- **Live Game (GitHub Pages HTTPS):** `https://saafacac222-dotcom.github.io/pulse-relay-game/`
- **Public Open-Source Repo (MIT):** `https://github.com/saafacac222-dotcom/pulse-relay-game`
- **Public YouTube Demo Video (< 3 min):** `https://youtu.be/h2CjRQup_t8` (`1:41`, Public, HD, channel `hao ren`)

## Short Tagline
Zero-install 90s tactical esports booth mini-game with Match Seed Ghost Racing, EMP Pulse, Kiosk Auto-Reset, and a PyCharm-verified 10,000-run fairness & telemetry suite.

---

## Inspiration
Live esports activations (LCS, VCT, GDC booths) have one brutal constraint: **every fan in line needs an instant, unforgettable 90-second rush with zero downloads, zero flaky conference Wi-Fi failures, and a clean 1-click reset for the next challenger**. Most hackathon mini-games drop players into bare aim trainers with no progression, no replayability, and no metrics for the event organizers running the booth. We built **PULSE//RELAY** to solve both sides — fan hype on screen and real throughput/fairness data behind the scenes.

## What It Does
**PULSE//RELAY** is a 100% original-IP, zero-dependency, offline-capable tactical booth mini-game:
1. **Phase 1 — `SNAP LOCK` (0–30s):** Hit pulsing hex-nodes inside the shrinking sweet-spot timing ring for `PERFECT` bonuses while avoiding red `X` Decoy Drones (shape-differentiated for colorblind accessibility).
2. **Phase 2 — `UTILITY READ` (30–60s):** Snap amber diamond Defuse Relays while staying clear of active geometric sweep hazard corridors.
3. **Phase 3 — `CLUTCH PROTOCOL` (60–90s):** Track moving magenta Core Breakers and unleash **EMP Pulse** (`Space`, `E`, Right-Click, or touch button) at 100% charge to purge decoys and hazards for massive combo chains.
4. **Deterministic Match Seed Ghost Replay:** Every run uses an FNV-1a + Mulberry32 Match Seed (e.g., `PR-K9Q4-X2M7`). Finishing a run records a local **Champion Ghost** so the next fan — or any judge opening a shared `?seed=` link — races the exact same target sequence side-by-side.
5. **Booth Ergonomics & Kiosk Mode:** Optional **20-second Kiosk Auto-Reset Mode**, live Attract Mode with WCAG pause control, Player Tag entry, local leaderboard, synthesized Web Audio API sound effects (mute toggle), native `<dialog>` rules/results modals, and 1-click **Export Telemetry JSON**.

## How We Built It (JetBrains PyCharm `2025.2.1.1`)
- **Frontend Runtime (`index.html`, `styles.css`, `js/`):** Pure HTML5 Canvas 2D (`devicePixelRatio` scaled), CSS3 dark cyber HUD with `prefers-reduced-motion` support and accessible `:focus-visible` outlines, ES Modules JS (`prng.js`, `scoring.js`, `audio.js`, `game.js`, `main.js`), zero external CDNs or copyrighted assets.
- **Companion Python Suite inside JetBrains PyCharm `2025.2.1.1` (`.idea/` committed):**
  - `python/balance_sim.py`: Runs **10,000 Monte Carlo simulated matches** across 4 skill tiers (`casual_fan` mean `4,696` → `booth_regular` `12,296` → `competitive_gamer` `31,290` → `pro_challenger` `65,949`), proving fair, monotonically separated ranks.
  - `python/telemetry_analyzer.py`: Consumes exported booth JSON logs and generates an organizer recap (players/hour throughput accounting for 18s booth handoffs: `33.3 players/hr`, accuracy, reaction averages, phase balance `P1 28.3% / P2 30.3% / P3 41.4%`, top seeds).
  - **Real Offline PyCharm Inspection (`Build #PY-252.25557.178`, `bin\inspect.bat`, exit `0`):** Caught `MarkdownIncorrectTableFormatting` in `python/out/sample_recap.md`, prompting us to upgrade `render_markdown()` with automatic column-width alignment. Full XML evidence archived under `python/out/pycharm_inspect/`.

## Methodology & Problem Fit
Event mini-games fail when scoring feels arbitrary or setup stalls the queue. Defining a **single scoring contract across JS (`js/scoring.js`) and Python (`python/balance_sim.py`)** let us validate combo caps (`6×`), decoy/hazard penalties, and phase pacing statistically *before* booth deployment. Pairing deterministic Match Seeds with **Champion Ghost** replays drives competitive repeat play without requiring accounts, servers, or external esports APIs.

## Verification Summary
- `node --check js/*.js` — **5/5 clean**
- `node --test tests/engine.test.mjs` — **4/4 passed** (PRNG determinism, sanitizers, phase/combo math, telemetry schema)
- `python -m pytest python/tests -v` — **5/5 passed** (rank monotonicity, tier separation, telemetry validation)
- `PyCharm 2025.2.1.1 inspect.bat` — **exit `0`** (XML archived in `python/out/pycharm_inspect/`)
- **Live Browser QA (`http://127.0.0.1:8090/`):** **`0` console errors**, **`0` failed requests**, **`0` external requests**

## Built With
`html5`, `canvas-2d`, `javascript`, `css3`, `web-audio-api`, `python`, `pytest`, `pycharm`, `jetbrains`
