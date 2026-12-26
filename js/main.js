// UI wiring, localStorage leaderboard, URL seed sharing, kiosk auto-reset,
// and JSON telemetry exporter for PULSE//RELAY.

import { SoundEngine } from "./audio.js";
import { PulseRelayGame } from "./game.js";
import { generateMatchSeed, sanitizePlayerTag, sanitizeSeed } from "./prng.js";
import { rankForScore } from "./scoring.js";

const STORAGE_KEY = "pulse_relay_leaderboard_v1";
const KIOSK_RESET_SECONDS = 20;

const el = {
  canvas: document.getElementById("arena"),
  hudScore: document.getElementById("hud-score"),
  hudCombo: document.getElementById("hud-combo"),
  hudPhase: document.getElementById("hud-phase"),
  hudTime: document.getElementById("hud-time"),
  hudEmpBar: document.getElementById("hud-emp-bar"),
  hudEmpText: document.getElementById("hud-emp-text"),
  hudAcc: document.getElementById("hud-acc"),
  hudSeedPill: document.getElementById("hud-seed-pill"),
  overlayMenu: document.getElementById("overlay-menu"),
  overlayPause: document.getElementById("overlay-pause"),
  playerTag: document.getElementById("player-tag"),
  seedInput: document.getElementById("seed-input"),
  seedStatus: document.getElementById("seed-status"),
  btnPlay: document.getElementById("btn-play"),
  btnRandomSeed: document.getElementById("btn-random-seed"),
  btnToggleAttract: document.getElementById("btn-toggle-attract"),
  btnEmp: document.getElementById("btn-emp"),
  btnPause: document.getElementById("btn-pause"),
  btnResume: document.getElementById("btn-resume"),
  btnRestartPause: document.getElementById("btn-restart-pause"),
  btnMenuPause: document.getElementById("btn-menu-pause"),
  btnMute: document.getElementById("btn-mute"),
  btnKiosk: document.getElementById("btn-kiosk"),
  btnRules: document.getElementById("btn-rules"),
  btnLeaderboard: document.getElementById("btn-leaderboard"),
  rulesDialog: document.getElementById("rules-dialog"),
  boardDialog: document.getElementById("board-dialog"),
  boardBody: document.getElementById("board-body"),
  resultsDialog: document.getElementById("results-dialog"),
  resultsBody: document.getElementById("results-body"),
  kioskCountdown: document.getElementById("kiosk-countdown"),
  btnRaceGhost: document.getElementById("btn-race-ghost"),
  btnNextPlayer: document.getElementById("btn-next-player"),
  btnCopyLink: document.getElementById("btn-copy-link"),
  btnExportRun: document.getElementById("btn-export-run"),
  btnExportAll: document.getElementById("btn-export-all"),
  announcer: document.getElementById("live-announcer"),
};

function loadBoard() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBoard(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 50)));
  } catch {
    // Ignore storage quota issues on locked kiosk tabs.
  }
}

function getBestGhostForSeed(seed) {
  const matches = loadBoard().filter((item) => item.seed === seed && Array.isArray(item.ghostSamples) && item.ghostSamples.length > 0);
  if (!matches.length) return null;
  matches.sort((a, b) => b.score - a.score);
  return matches[0].ghostSamples;
}

function announce(msg) {
  el.announcer.textContent = msg;
}

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const sound = new SoundEngine();
let kioskMode = false;
let kioskTimer = 0;
let lastSummary = null;
let currentSeed = sanitizeSeed(new URLSearchParams(window.location.search).get("seed")) || generateMatchSeed();

el.seedInput.value = currentSeed;
if (getBestGhostForSeed(currentSeed)) {
  el.seedStatus.textContent = `Champion Ghost found on ${currentSeed} — hit Play to race it!`;
} else {
  el.seedStatus.textContent = `Match Seed ${currentSeed} ready — 100% offline-capable.`;
}

function clearKioskTimer() {
  if (kioskTimer) {
    clearInterval(kioskTimer);
    kioskTimer = 0;
  }
  el.kioskCountdown.hidden = true;
}

function renderResults(summary) {
  const rank = rankForScore(summary.score);
  const pMax = Math.max(1, ...summary.phaseScores);
  const phaseLabels = [
    ["P1 SNAP LOCK", "#00aeef", summary.phaseScores[0]],
    ["P2 UTILITY READ", "#f59e0b", summary.phaseScores[1]],
    ["P3 CLUTCH", "#ff2e93", summary.phaseScores[2]],
  ];

  el.resultsBody.innerHTML = `
    <p style="margin:0 0 8px;color:${rank.color};font-weight:800;letter-spacing:0.08em;">
      ${escapeHtml(rank.tier)} &mdash; ${escapeHtml(summary.playerTag)} &bull; ${escapeHtml(summary.seed)}
    </p>
    <div class="results-grid">
      <div class="stat-tile"><span>Final Score</span><strong>${summary.score.toLocaleString("en-US")}</strong></div>
      <div class="stat-tile"><span>Max Combo</span><strong>${summary.maxCombo}&times;</strong></div>
      <div class="stat-tile"><span>Accuracy</span><strong>${summary.accuracyPct.toFixed(1)}%</strong></div>
      <div class="stat-tile"><span>Perfect Hits</span><strong>${summary.perfectPct.toFixed(1)}%</strong></div>
      <div class="stat-tile"><span>Avg Reaction</span><strong>${summary.avgReactionMs} ms</strong></div>
      <div class="stat-tile"><span>EMP Clears</span><strong>${summary.empActivations}</strong></div>
    </div>
    <div class="phase-bars">
      ${phaseLabels.map(([name, color, val]) => `
        <div class="phase-bar-row">
          <span>${name}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((val / pMax) * 100)}%;background:${color};"></div></div>
          <strong style="text-align:right;">${val.toLocaleString("en-US")}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

function renderLeaderboard() {
  const rows = loadBoard().slice().sort((a, b) => b.score - a.score).slice(0, 12);
  if (!rows.length) {
    el.boardBody.innerHTML = `<p style="color:#94a3b8;">No local runs recorded yet. Finish a 90s match to claim the Champion Ghost!</p>`;
    return;
  }
  el.boardBody.innerHTML = `
    <table class="board-table">
      <caption>Top local booth runs saved in this browser</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Player</th>
          <th scope="col">Score</th>
          <th scope="col">Acc</th>
          <th scope="col">Seed</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(r.playerTag)}</strong></td>
            <td>${Number(r.score || 0).toLocaleString("en-US")}</td>
            <td>${Number(r.accuracyPct || 0).toFixed(1)}%</td>
            <td><code>${escapeHtml(r.seed)}</code></td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

const game = new PulseRelayGame(el.canvas, sound, {
  onHud(h) {
    el.hudScore.textContent = h.score.toLocaleString("en-US");
    el.hudCombo.textContent = `${h.combo} (${h.multiplier}×)`;
    el.hudPhase.textContent = h.mode === "attract" ? "READY" : h.mode === "paused" ? "PAUSED" : h.mode === "finished" ? "DONE" : h.phaseName;
    el.hudPhase.style.color = h.phaseAccent;
    el.hudTime.textContent = `${h.timeLeftSec.toFixed(1)}s`;
    el.hudEmpBar.value = h.empCharge;
    el.hudEmpText.textContent = `${h.empCharge}%`;
    el.hudAcc.textContent = `${h.accuracyPct}%`;
    el.hudSeedPill.textContent = `SEED: ${h.seed}${h.hasGhost ? " · GHOST ON" : ""}`;

    el.btnEmp.disabled = h.mode !== "playing" || h.empCharge < 100;
    el.btnEmp.textContent = h.empCharge >= 100 ? "EMP PULSE READY [Space]" : `EMP Pulse [Space] — ${h.empCharge}%`;
    el.overlayMenu.hidden = h.mode !== "attract";
    el.overlayPause.hidden = h.mode !== "paused";
    el.btnPause.hidden = h.mode !== "playing" && h.mode !== "paused";
    el.btnPause.textContent = h.mode === "paused" ? "Resume [P]" : "Pause [P]";
  },
  onFinish(summary) {
    lastSummary = summary;
    const entries = loadBoard();
    entries.push(summary);
    entries.sort((a, b) => b.score - a.score);
    saveBoard(entries);

    renderResults(summary);
    el.resultsDialog.showModal();
    announce(`Match complete. ${summary.playerTag} scored ${summary.score} points, rank ${summary.rank}.`);

    if (kioskMode) {
      let left = KIOSK_RESET_SECONDS;
      el.kioskCountdown.hidden = false;
      el.kioskCountdown.textContent = `Kiosk auto-reset in ${left}s for the next player...`;
      clearKioskTimer();
      kioskTimer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearKioskTimer();
          if (el.resultsDialog.open) el.resultsDialog.close();
          currentSeed = generateMatchSeed();
          el.seedInput.value = currentSeed;
          game.returnToAttract();
        } else {
          el.kioskCountdown.textContent = `Kiosk auto-reset in ${left}s for the next player...`;
        }
      }, 1000);
    }
  },
});

// Fallback for browsers without Invoker Commands (`commandfor`).
if (!("commandForElement" in HTMLButtonElement.prototype)) {
  el.btnRules.addEventListener("click", () => el.rulesDialog.showModal());
  el.btnLeaderboard.addEventListener("click", () => {
    renderLeaderboard();
    el.boardDialog.showModal();
  });
}
el.btnLeaderboard.addEventListener("click", renderLeaderboard);

for (const dlg of [el.rulesDialog, el.boardDialog, el.resultsDialog]) {
  dlg.addEventListener("close", () => {
    dlg.returnValue = "";
    if (dlg === el.resultsDialog) clearKioskTimer();
  });
}

function launchMatch(seedOverride = null) {
  clearKioskTimer();
  if (el.resultsDialog.open) el.resultsDialog.close();
  const tag = sanitizePlayerTag(el.playerTag.value);
  el.playerTag.value = tag;
  currentSeed = seedOverride || sanitizeSeed(el.seedInput.value) || generateMatchSeed();
  el.seedInput.value = currentSeed;
  const ghost = getBestGhostForSeed(currentSeed);
  game.startMatch({ seed: currentSeed, playerTag: tag, ghostSamples: ghost });
  announce(`Match started on seed ${currentSeed}.`);
}

el.btnPlay.addEventListener("click", () => launchMatch());
el.btnRandomSeed.addEventListener("click", () => {
  currentSeed = generateMatchSeed();
  el.seedInput.value = currentSeed;
  el.seedStatus.textContent = `Generated fresh Match Seed ${currentSeed}.`;
});
el.btnToggleAttract.addEventListener("click", () => {
  const paused = !game.attractPaused;
  game.setAttractPaused(paused);
  el.btnToggleAttract.textContent = paused ? "Resume Background" : "Pause Background";
});
el.btnEmp.addEventListener("click", () => game.triggerEmp());
el.btnPause.addEventListener("click", () => game.togglePause());
el.btnResume.addEventListener("click", () => game.togglePause());
el.btnRestartPause.addEventListener("click", () => launchMatch(currentSeed));
el.btnMenuPause.addEventListener("click", () => game.returnToAttract());

el.btnMute.addEventListener("click", () => {
  const next = !sound.muted;
  sound.setMuted(next);
  el.btnMute.setAttribute("aria-pressed", String(next));
  el.btnMute.textContent = next ? "Sound: Off" : "Sound: On";
});

el.btnKiosk.addEventListener("click", () => {
  kioskMode = !kioskMode;
  el.btnKiosk.setAttribute("aria-pressed", String(kioskMode));
  el.btnKiosk.textContent = kioskMode ? "Kiosk Auto-Reset: On" : "Kiosk Auto-Reset: Off";
});

el.btnRaceGhost.addEventListener("click", () => launchMatch(lastSummary?.seed || currentSeed));
el.btnNextPlayer.addEventListener("click", () => {
  currentSeed = generateMatchSeed();
  el.seedInput.value = currentSeed;
  el.playerTag.value = "GUEST";
  launchMatch(currentSeed);
});
el.btnCopyLink.addEventListener("click", async () => {
  const seed = lastSummary?.seed || currentSeed;
  const shareUrl = `${window.location.origin}${window.location.pathname}?seed=${encodeURIComponent(seed)}`;
  try {
    await navigator.clipboard.writeText(shareUrl);
    el.btnCopyLink.textContent = "Copied!";
    setTimeout(() => { el.btnCopyLink.textContent = "Copy Challenge Link"; }, 1800);
  } catch {
    window.prompt("Copy challenge link:", shareUrl);
  }
});
el.btnExportRun.addEventListener("click", () => {
  if (!lastSummary) return;
  downloadJson(`pulse-relay-${lastSummary.seed}-${lastSummary.playerTag}.json`, lastSummary);
});
el.btnExportAll.addEventListener("click", () => {
  downloadJson("pulse-relay-booth-telemetry.json", loadBoard());
});

// Pointer + touch + right-click EMP bindings on canvas.
el.canvas.addEventListener("pointermove", (e) => {
  game.setPointerFromClient(e.clientX, e.clientY);
});
el.canvas.addEventListener("pointerdown", (e) => {
  if (e.button === 2) {
    game.triggerEmp();
    return;
  }
  game.setPointerFromClient(e.clientX, e.clientY);
  game.handleShot(game.pointer.x, game.pointer.y);
});
el.canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
});

window.addEventListener("keydown", (e) => {
  if (el.rulesDialog.open || el.boardDialog.open || el.resultsDialog.open) return;
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  if (e.code === "Space" || e.key === "e" || e.key === "E") {
    if (game.mode === "playing") {
      e.preventDefault();
      game.triggerEmp();
    }
  } else if (e.key === "p" || e.key === "P") {
    game.togglePause();
  }
});

window.addEventListener("resize", () => game.resize());

// Respect system reduced-motion preference dynamically.
if (window.matchMedia) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener?.("change", (ev) => game.setReducedMotion(ev.matches));
}

// Start live attract-mode animation loop immediately.
game.emitHud();
game.startLoop();
