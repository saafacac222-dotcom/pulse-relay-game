# AI_SHOWCASE — Building & Balancing PULSE//RELAY with JetBrains PyCharm 2025.2.1.1 + Agentic Coding

> Entry for the **Best AI-Powered Workflow Story** Bonus Prize (**Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**).

## Goal
Build a zero-install, booth-ready 90-second esports mini-game that feels crisp on day one, runs 100% offline with zero copyrighted assets, and backs every scoring constant with real quantitative simulation instead of guesswork.

## How We Paired AI Coding Agents with JetBrains PyCharm

1. **Dual-Language Contract First (`js/scoring.js` ↔ `python/balance_sim.py`)**
   - Instead of tuning point values blindly in the browser, we defined one clean scoring contract (`perfect=250`, `good=140`, `relay=320`, `core_breaker=380`, `decoy=-200`, `hazard=-160`, `combo_cap=6×`) across both the JavaScript runtime and a Python Monte Carlo simulator inside the **PyCharm 2025.2.1.1** project (`.idea/pulse-relay-game.iml`).
   - Running **10,000 simulated matches** across 4 player profiles (`casual_fan`, `booth_regular`, `competitive_gamer`, `pro_challenger`) immediately validated skill separation before manual QA:
     - `casual_fan`: mean `4,696` (`ROOKIE RUNNER`, p90 `6,400`)
     - `booth_regular`: mean `12,296` (`ARENA CONTENDER`, p90 `16,120`)
     - `competitive_gamer`: mean `31,290` (`APEX CAPTAIN`, p90 `43,300`)
     - `pro_challenger`: mean `65,949` (`RADIANT ACE`, p90 `92,170`)

2. **Organizer Value Beyond the Canvas (`python/telemetry_analyzer.py`)**
   - Event teams don't just need a game — they need crowd throughput and engagement numbers. Our PyCharm companion script ingests the game's exported JSON telemetry and generates a Markdown activation recap covering unique player tags, estimated **players/hour throughput** (accounting for 18-second booth handoff resets), accuracy/reaction averages, and phase-by-phase score share.

3. **Zero-Friction Automated Verification + Real Offline PyCharm Inspection (`Build #PY-252.25557.178`)**
   - Paired `pytest` (5 Python tests) and `node --test` (4 JS tests covering deterministic PRNG/seed/sanitizer/telemetry parity) so every rule change stays synchronized across JS and Python.
   - Ran **PyCharm `2025.2.1.1` `bin\inspect.bat`** locally offline against the project (`.idea/` committed, output XMLs archived in `python/out/pycharm_inspect/`):
     - **`MarkdownIncorrectTableFormatting` (caught real formatting gap!):** flagged unpadded columns in `python/out/sample_recap.md` — fixed `render_markdown()` in `python/telemetry_analyzer.py` to auto-compute column widths.
     - **`PyClassHasNoInitInspection`:** noted `@dataclass(frozen=True)` `PlayerProfile` in `balance_sim.py` (clean stdlib dataclass synthesized `__init__`, verified headless SDK-less CLI limitation).
     - **`PyTypeHintsInspection`:** flagged `-> None` in headless mode without an attached IDE SDK interpreter (`PyInterpreterInspection.xml`), confirming zero real logic defects in the actual Python 3.13 runtime (`pytest` 5/5 passed).

4. **Accessibility & Booth Ergonomics**
   - Applied modern web standards (`<dialog>` modals with native focus containment, `prefers-reduced-motion` support, explicit background animation pause button, keyboard + mouse + touch EMP controls, shape-differentiated decoys for colorblind players, and optional 20-second **Kiosk Auto-Reset Mode**).

## Reproducible Verification Summary
- `node --test tests/engine.test.mjs` — checks seeded PRNG determinism, sanitizers, phase transitions, combo caps, and telemetry schema.
- `python -m pytest python/tests -v` — checks Python balance fairness, monotonic rank tiers, and telemetry validator rejection paths.
- `python python/balance_sim.py` — writes `python/out/balance_report.json` (`10,000` simulated matches).
- `python python/telemetry_analyzer.py python/sample_booth_telemetry.json --out-md python/out/sample_recap.md` — generates organizer recap report.
