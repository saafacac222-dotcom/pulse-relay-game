"""Render English narration + assemble pulse_relay_demo_1080p_narrated.mp4 using
existing 1920x1080 frames in demo_video/frames/. Tries Edge TTS first, falls back
cleanly to Windows SAPI offline voice (zero external outage risk).
"""

from __future__ import annotations

import asyncio
import json
import subprocess
from pathlib import Path
from typing import List, Tuple

import edge_tts

OUT_DIR = Path(__file__).resolve().parent
FRAMES_DIR = OUT_DIR / "frames"

SEGMENTS: List[Tuple[str, str]] = [
    (
        "01_intro",
        "Meet Pulse Relay — a zero-install, ninety-second tactical esports booth mini-game "
        "built for live events and GDC activations. Every visual shape and sound effect is "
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
        "unlocks moving Core Breakers plus a full-charge EMP Pulse clear. "
        "Event staff can toggle Kiosk Auto-Reset to hand off cleanly between challengers.",
    ),
    (
        "04_leaderboard",
        "At the end of ninety seconds, every run saves a local Champion Ghost and exports clean "
        "JSON telemetry directly from the booth leaderboard, with shareable seed challenge links.",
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
        "Pulse Relay is open source under MIT, ready to play in seconds.",
    ),
]


def synth_sapi_wav(text: str, wav_path: Path) -> None:
    safe_text = text.replace("'", "''")
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'en-*' } | Select-Object -First 1; "
        "if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }; "
        "$s.Rate = 1; "
        f"$s.SetOutputToWaveFile('{wav_path}'); "
        f"$s.Speak('{safe_text}'); "
        "$s.Dispose();"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], check=True)


async def synth_all() -> List[Tuple[str, Path, Path]]:
    items: List[Tuple[str, Path, Path]] = []
    engine_used = "edge-tts"
    use_sapi = False
    for seg_id, text in SEGMENTS:
        img = FRAMES_DIR / f"{seg_id}.png"
        if not use_sapi:
            mp3 = OUT_DIR / f"{seg_id}.mp3"
            try:
                comm = edge_tts.Communicate(text, "en-US-GuyNeural", rate="+3%")
                await comm.save(str(mp3))
                items.append((seg_id, img, mp3))
                continue
            except Exception as exc:
                print(f"edge-tts failed on {seg_id} ({exc}); switching to Windows SAPI offline voice")
                use_sapi = True
                engine_used = "windows-sapi"
        wav = OUT_DIR / f"{seg_id}.wav"
        synth_sapi_wav(text, wav)
        items.append((seg_id, img, wav))
    print(f"Synthesized {len(items)} segments via {engine_used}")
    return items


def build_video(items: List[Tuple[str, Path, Path]]) -> None:
    parts: List[Path] = []
    for seg_id, img, audio in items:
        mp4 = OUT_DIR / f"{seg_id}.mp4"
        cmd = [
            "ffmpeg", "-y", "-loop", "1", "-i", str(img), "-i", str(audio),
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
    for _, _, audio in items:
        audio.unlink(missing_ok=True)
    concat_txt.unlink(missing_ok=True)

    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(final_mp4)],
        check=True, capture_output=True, text=True,
    )
    info = json.loads(probe.stdout)
    dur = float(info["format"]["duration"])
    size_mb = final_mp4.stat().st_size / (1024 * 1024)
    (OUT_DIR / "VIDEO_VERIFY.txt").write_text(
        f"file={final_mp4.name}\nduration_sec={dur:.2f}\nsize_mb={size_mb:.2f}\nstreams={len(info['streams'])}\n",
        encoding="utf-8",
    )
    print(f"BUILT {final_mp4} ({dur:.2f}s, {size_mb:.2f} MB)")


async def main() -> None:
    items = await synth_all()
    build_video(items)


if __name__ == "__main__":
    asyncio.run(main())
