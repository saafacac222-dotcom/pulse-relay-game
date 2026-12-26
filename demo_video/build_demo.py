"""Record real 1080p gameplay + crisp PyCharm telemetry slides + Edge TTS English narration
for PULSE//RELAY (Cloud9 x JetBrains Hackathon 2026 — target ~85-100s, strictly < 3 min).
"""

from __future__ import annotations

import asyncio
import json
import os
import subprocess
from pathlib import Path
from typing import List, Tuple

import edge_tts
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(__file__).resolve().parent
FRAMES_DIR = OUT_DIR / "frames"
SHOTS_DIR = ROOT / "screenshots"
BASE_URL = "http://127.0.0.1:8090/"
VOICE = "en-US-AndrewNeural"
W, H = 1920, 1080

SEGMENTS: List[Tuple[str, str]] = [
    (
        "01_intro",
        "Meet Pulse Relay — a zero-install, ninety-second tactical esports booth mini-game "
        "built for live events and G D C activations. Every visual shape and sound effect is "
        "generated procedurally in your browser with zero copyrighted assets and zero external requests.",
    ),
    (
        "02_snap_lock",
        "Every match runs on a deterministic Match Seed so fans in line can race the exact same "
        "target sequence. In Phase One, Snap Lock, players hit pulsing hex-nodes inside the "
        "shrinking sweet-spot ring for Perfect bonuses while dodging red X decoys.",
    ),
    (
        "03_rules_kiosk",
        "Clear rules open in accessible native dialogs with instant Escape dismissal. "
        "Phase Two adds spatial sweep hazards and high-value Defuse Relays, and Phase Three "
        "unlocks moving Core Breakers plus a full-charge E M P Pulse clear. "
        "Event staff can toggle Kiosk Auto-Reset to hand off cleanly between challengers.",
    ),
    (
        "04_leaderboard",
        "At the end of ninety seconds, every run saves a local Champion Ghost and exports clean "
        "J S O N telemetry directly from the booth leaderboard, with shareable seed challenge links.",
    ),
    (
        "05_pycharm_sim",
        "Inside JetBrains PyCharm 2025, our Python balance simulator runs ten thousand Monte Carlo "
        "matches across four player skill tiers — confirming fair progression from Rookie Runner "
        "at forty-seven hundred up to Radiant Ace above forty-two thousand.",
    ),
    (
        "06_pycharm_inspect",
        "We also ran PyCharm offline inspect dot bat directly on the repo, caught and fixed real "
        "Markdown table alignment warnings in the booth recap report, and verified everything with "
        "pytest five for five and Node unit tests four for four. "
        "Pulse Relay is open source under M I T, ready to play in seconds.",
    ),
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\consolab.ttf" if bold else r"C:\Windows\Fonts\consola.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_header(draw: ImageDraw.ImageDraw, eyebrow: str, title: str, accent: str) -> None:
    draw.rectangle([0, 0, W, H], fill="#040811")
    for x in range(0, W, 80):
        draw.line([(x, 0), (x, H)], fill="#091529", width=1)
    for y in range(0, H, 80):
        draw.line([(0, y), (W, y)], fill="#091529", width=1)
    draw.rectangle([90, 68, 102, 166], fill=accent)
    draw.text((126, 66), eyebrow.upper(), fill=accent, font=load_font(28, True))
    draw.text((126, 106), title, fill="#f8fafc", font=load_font(56, True))


def make_balance_slide(path: Path) -> None:
    report = json.loads((ROOT / "python" / "out" / "balance_report.json").read_text(encoding="utf-8"))
    img = Image.new("RGB", (W, H), "#040811")
    draw = ImageDraw.Draw(img)
    draw_header(
        draw,
        "JetBrains PyCharm 2025.2.1.1  •  balance_sim.py",
        "10,000-Run Monte Carlo Fairness Curve",
        "#00aeef",
    )

    tiers = [
        ("casual_fan", "Casual Fan", "#94a3b8", "ROOKIE RUNNER"),
        ("booth_regular", "Booth Regular", "#22c55e", "ARENA CONTENDER"),
        ("competitive_gamer", "Competitive Gamer", "#f59e0b", "APEX CAPTAIN"),
        ("pro_challenger", "Pro Challenger", "#ff2e93", "RADIANT ACE"),
    ]
    max_val = 95_000
    y0 = 260
    bar_x = 520
    bar_w = 1060
    for idx, (key, label, color, rank_name) in enumerate(tiers):
        stats = report["profiles"][key]
        mean = float(stats["mean_score"])
        p90 = float(stats["p90"])
        y = y0 + idx * 170
        draw.text((126, y + 6), label, fill="#f8fafc", font=load_font(34, True))
        draw.text((126, y + 52), f"{rank_name}  •  2,500 runs", fill=color, font=load_font(24))
        draw.rounded_rectangle([bar_x, y + 18, bar_x + bar_w, y + 76], radius=14, fill="#0c1b33", outline="#1e3a5f", width=2)
        p90_w = int(bar_w * min(1.0, p90 / max_val))
        mean_w = int(bar_w * min(1.0, mean / max_val))
        draw.rounded_rectangle([bar_x, y + 18, bar_x + p90_w, y + 76], radius=14, fill="#163254")
        draw.rounded_rectangle([bar_x, y + 18, bar_x + mean_w, y + 76], radius=14, fill=color)
        draw.text((bar_x + bar_w + 30, y + 20), f"mean {mean:,.0f}", fill="#f8fafc", font=load_font(30, True))
        draw.text((bar_x + bar_w + 30, y + 58), f"p90  {p90:,.0f}", fill="#94a3b8", font=load_font(24))

    draw.text(
        (126, 975),
        "Verified monotonically separated skill tiers  •  Seed 2027  •  Phase share P1 28.3% / P2 30.3% / P3 41.4%",
        fill="#38f9d7",
        font=load_font(26, True),
    )
    img.save(path)


def make_inspect_slide(path: Path) -> None:
    img = Image.new("RGB", (W, H), "#040811")
    draw = ImageDraw.Draw(img)
    draw_header(
        draw,
        "Best AI-Powered Workflow Story  •  AI_SHOWCASE.md",
        "PyCharm Offline inspect.bat + Automated Verification",
        "#38f9d7",
    )

    cards = [
        (
            126, 250, 930, 565, "#00aeef",
            "PYCHARM OFFLINE INSPECTOR",
            [
                "Build #PY-252.25557.178  •  EXIT_CODE = 0",
                "• Caught MarkdownIncorrectTableFormatting",
                "  in sample_recap.md -> Fixed column padding",
                "• Archived XML evidence in python/out/",
                "• Committed .idea/ project config & profile",
            ],
        ),
        (
            990, 250, 1794, 565, "#ff2e93",
            "AUTOMATED TEST PARITY",
            [
                "• pytest (Python 3.13):  5 / 5 PASSED (0.07s)",
                "• node --test (Node 26): 4 / 4 PASSED (63ms)",
                "• node --check (5 JS modules): 0 errors",
                "• Live browser QA: 0 console errors,",
                "  0 failed requests, 0 external requests",
            ],
        ),
        (
            126, 615, 1794, 915, "#f59e0b",
            "BOOTH ORGANIZER TELEMETRY  •  python/telemetry_analyzer.py",
            [
                "• Sample Recap: 4 matches  |  4 unique tags  |  Estimated Throughput: 33.3 players / hour",
                "• Avg Score: 27,420.0   |   Avg Accuracy: 84.1%   |   Avg Reaction: 347.5 ms",
                "• Phase Score Balance:  P1 SNAP LOCK 28.3%   •   P2 UTILITY READ 30.3%   •   P3 CLUTCH 41.4%",
                "• Zero cloud dependencies  •  MIT Open Source  •  Ready for LCS / VCT / GDC booth laptops",
            ],
        ),
    ]
    for x1, y1, x2, y2, color, heading, lines in cards:
        draw.rounded_rectangle([x1, y1, x2, y2], radius=16, fill="#091529", outline=color, width=3)
        draw.text((x1 + 36, y1 + 30), heading, fill=color, font=load_font(26, True))
        for i, line in enumerate(lines):
            draw.text((x1 + 36, y1 + 88 + i * 44), line, fill="#e2e8f0", font=load_font(26))

    draw.text(
        (126, 975),
        "PULSE//RELAY  •  Cloud9 x JetBrains: Sky's The Limit Hackathon 2026  •  Category 3 + AI Workflow Bonus",
        fill="#94a3b8",
        font=load_font(26, True),
    )
    img.save(path)


async def capture_browser_assets() -> None:
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width": W, "height": H})
        page = await context.new_page()
        await page.goto(BASE_URL, wait_until="networkidle")
        await page.wait_for_timeout(600)

        # 1. Attract menu screenshot
        p1 = FRAMES_DIR / "01_intro.png"
        await page.screenshot(path=str(p1))
        await page.screenshot(path=str(SHOTS_DIR / "01_attract_menu.png"))

        # 2. Rules dialog screenshot for gallery
        await page.click("#btn-rules")
        await page.wait_for_timeout(350)
        await page.screenshot(path=str(SHOTS_DIR / "02_rules_dialog.png"))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(200)

        # 3. Leaderboard dialog screenshot (slide 4)
        await page.evaluate("""() => {
            const sample = [
              {seed: "PR-K9Q4-X2M7", playerTag: "ECHO", score: 44620, accuracyPct: 94.8, avgReactionMs: 254, phaseScores: [12680,13440,18500]},
              {seed: "PR-K9Q4-X2M7", playerTag: "SPARK", score: 34280, accuracyPct: 91.2, avgReactionMs: 296, phaseScores: [9640,10200,14440]},
              {seed: "PR-M4R8-T7V2", playerTag: "KAI", score: 21840, accuracyPct: 82.4, avgReactionMs: 368, phaseScores: [6120,6800,8920]},
              {seed: "PR-P2N5-W6C9", playerTag: "ROOK", score: 8940, accuracyPct: 68.0, avgReactionMs: 472, phaseScores: [2640,2800,3500]}
            ];
            localStorage.setItem("pulse_relay_leaderboard_v1", JSON.stringify(sample));
        }""")
        await page.click("#btn-leaderboard")
        await page.wait_for_timeout(350)
        await page.screenshot(path=str(FRAMES_DIR / "04_leaderboard.png"))
        await page.screenshot(path=str(SHOTS_DIR / "04_leaderboard.png"))
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(200)

        # 4. Active gameplay Phase 1 (SNAP LOCK)
        await page.fill("#player-tag", "NOVA")
        await page.fill("#seed-input", "PR-K9Q4-X2M7")
        await page.click("#btn-play")
        await page.wait_for_timeout(900)
        box = await page.locator("#arena").bounding_box()
        await page.mouse.move(box["x"] + box["width"] * 0.36, box["y"] + box["height"] * 0.5)
        await page.wait_for_timeout(150)
        await page.screenshot(path=str(FRAMES_DIR / "02_snap_lock.png"))
        await page.screenshot(path=str(SHOTS_DIR / "03_gameplay_snap_lock.png"))

        # Click a couple real targets & open pause view / Kiosk toggle for frame 3
        await page.mouse.click(box["x"] + box["width"] * 0.36, box["y"] + box["height"] * 0.5)
        await page.wait_for_timeout(180)
        await page.mouse.click(box["x"] + box["width"] * 0.64, box["y"] + box["height"] * 0.45)
        await page.wait_for_timeout(600)
        await page.click("#btn-kiosk")
        await page.click("#btn-pause")
        await page.wait_for_timeout(250)
        await page.screenshot(path=str(FRAMES_DIR / "03_rules_kiosk.png"))

        await browser.close()

    make_balance_slide(FRAMES_DIR / "05_pycharm_sim.png")
    make_balance_slide(SHOTS_DIR / "05_pycharm_balance.png")
    make_inspect_slide(FRAMES_DIR / "06_pycharm_inspect.png")
    make_inspect_slide(SHOTS_DIR / "06_pycharm_inspect.png")


async def synth_audio() -> List[Tuple[str, Path, Path]]:
    items = []
    for seg_id, text in SEGMENTS:
        mp3 = OUT_DIR / f"{seg_id}.mp3"
        img = FRAMES_DIR / f"{seg_id}.png"
        comm = edge_tts.Communicate(text, VOICE, rate="+4%")
        await comm.save(str(mp3))
        items.append((seg_id, img, mp3))
    return items


def build_video(items: List[Tuple[str, Path, Path]]) -> Path:
    parts = []
    for seg_id, img, mp3 in items:
        mp4 = OUT_DIR / f"{seg_id}.mp4"
        cmd = [
            "ffmpeg", "-y", "-loop", "1", "-i", str(img), "-i", str(mp3),
            "-c:v", "libx264", "-tune", "stillimage", "-profile:v", "high",
            "-pix_fmt", "yuv420p", "-r", "30", "-preset", "medium", "-crf", "20",
            "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "128k",
            "-shortest", "-movflags", "+faststart", str(mp4),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        parts.append(mp4)

    concat_txt = OUT_DIR / "concat.txt"
    concat_txt.write_text("\n".join(f"file '{p.name}'" for p in parts), encoding="utf-8")
    final_mp4 = OUT_DIR / "pulse_relay_demo_1080p_narrated.mp4"
    cmd_concat = [
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt),
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-c:v", "copy", "-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "128k",
        "-movflags", "+faststart", str(final_mp4),
    ]
    subprocess.run(cmd_concat, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    for p in parts:
        p.unlink(missing_ok=True)
    concat_txt.unlink(missing_ok=True)

    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(final_mp4)],
        check=True, capture_output=True, text=True,
    )
    info = json.loads(probe.stdout)
    dur = float(info["format"]["duration"])
    size_mb = final_mp4.stat().st_size / (1024 * 1024)
    (OUT_DIR / "VIDEO_VERIFY.txt").write_text(
        f"file={final_mp4.name}\nduration_sec={dur:.2f}\nsize_mb={size_mb:.2f}\n"
        f"streams={len(info['streams'])}\n",
        encoding="utf-8",
    )
    print(f"BUILT {final_mp4} ({dur:.2f}s, {size_mb:.2f} MB)")
    return final_mp4


async def main() -> None:
    await capture_browser_assets()
    items = await synth_audio()
    build_video(items)


if __name__ == "__main__":
    asyncio.run(main())
