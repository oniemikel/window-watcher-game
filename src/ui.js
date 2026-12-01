import { CONFIG } from "./config.js";

export class HUD {
  constructor() {
    this.shiftEl = document.getElementById("hud-shift");
    this.timerEl = document.getElementById("hud-timer");
    this.scoreEl = document.getElementById("hud-score");
    this.comboBoxEl = document.getElementById("combo-box");
    this.comboEl = document.getElementById("hud-combo");
    this.mistakesEl = document.getElementById("hud-mistakes");
    this.actionGuideEl = document.getElementById("action-guide");

    this.ammoPips = Array.from(document.querySelectorAll("#ammo-pips .pip"));
    this.ammoBarEl = document.getElementById("ammo-bar");

    this.flashStatusEl = document.getElementById("flash-status");
    this.flashCdBarEl = document.getElementById("flash-cd-bar");

    this.thermoBarEl = document.getElementById("thermo-bar");
    this.thermoStatusEl = document.getElementById("thermo-status");
    this.thermoOverlayEl = document.getElementById("thermo-overlay");
    this.blackoutOverlayEl = document.getElementById("blackout-overlay");
    this.flashOverlayEl = document.getElementById("flash-overlay");

    this.toolDropEl = document.getElementById("tool-drop");
    this.toolPebbleEl = document.getElementById("tool-pebble");
    this.toolFlashEl = document.getElementById("tool-flash");
    this.feedLogEl = document.getElementById("feed-log");

    this.overlayEl = document.getElementById("overlay");
    this.overlayTagEl = document.getElementById("overlay-tag");
    this.overlayTitleEl = document.getElementById("overlay-title");
    this.overlayDescEl = document.getElementById("overlay-desc");
    this.overlayStatsEl = document.getElementById("overlay-stats");
    this.startBtnEl = document.getElementById("start-btn");
  }

  setActionGuide(text, level = "normal") {
    if (this.actionGuideEl.textContent !== text) {
      this.actionGuideEl.textContent = text;
    }
    this.actionGuideEl.className = `guide-${level}`;
  }

  update(state) {
    this.shiftEl.textContent = `NIGHT ${state.shiftLevel}`;
    this.timerEl.textContent = Math.max(0, state.timeLeft).toFixed(1);
    this.scoreEl.textContent = state.score;
    this.mistakesEl.textContent = `${state.mistakes} / ${state.maxMistakes}`;

    if (state.combo >= 2) {
      this.comboBoxEl.classList.remove("hidden");
      const mult = (1 + (state.combo - 1) * 0.25).toFixed(2);
      this.comboEl.textContent = `${state.combo} (x${mult})`;
    } else {
      this.comboBoxEl.classList.add("hidden");
    }

    // 落下物ストックピップ＆リチャージゲージ
    this.ammoPips.forEach((pip, idx) => {
      pip.classList.toggle("ready", idx < state.ammo);
    });
    this.ammoBarEl.style.width = `${state.ammoChargeRatio * 100}%`;

    // 閃光弾クールダウンゲージ
    const flashReady = state.flashCooldown <= 0;
    const flashRatio = flashReady
      ? 1
      : 1 - state.flashCooldown / CONFIG.FLASH_COOLDOWN;
    this.flashCdBarEl.style.width = `${Math.max(0, Math.min(1, flashRatio)) * 100}%`;
    this.flashCdBarEl.style.background = flashReady ? "#a5f3fc" : "#64748b";
    this.flashStatusEl.textContent = flashReady
      ? "READY"
      : `${state.flashCooldown.toFixed(1)}s`;
    this.flashStatusEl.classList.toggle("ready", flashReady);

    // サーモレンズ
    this.thermoBarEl.style.width = `${state.thermoEnergy}%`;
    if (state.thermoOverheated) {
      this.thermoBarEl.style.background = "#ef4444";
      this.thermoStatusEl.textContent = "OVERHEAT";
    } else if (state.thermoActive) {
      this.thermoBarEl.style.background = "#7dd3fc";
      this.thermoStatusEl.textContent = "ACTIVE";
    } else {
      this.thermoBarEl.style.background = "#38bdf8";
      this.thermoStatusEl.textContent = "READY";
    }

    this.thermoOverlayEl.classList.toggle("hidden", !state.thermoActive);
    this.blackoutOverlayEl.classList.toggle("hidden", !state.blackoutActive);
    this.toolDropEl.classList.toggle("active", state.tool === "DROP");
    this.toolPebbleEl.classList.toggle("active", state.tool === "PEBBLE");
    this.toolFlashEl.classList.toggle("active", state.tool === "FLASH");
  }

  triggerFlash(strength = 0.35) {
    this.flashOverlayEl.style.opacity = String(strength);
    setTimeout(
      () => {
        this.flashOverlayEl.style.opacity = "0";
      },
      strength > 0.5 ? 110 : 60,
    );
  }

  pushFeed(message, tone = "normal") {
    while (this.feedLogEl.children.length >= 2) {
      this.feedLogEl.firstElementChild.remove();
    }

    const div = document.createElement("div");
    div.className = `feed-item${tone !== "normal" ? ` ${tone}` : ""}`;
    div.textContent = message;
    this.feedLogEl.appendChild(div);

    const duration = tone === "warn" ? 3600 : 2800;
    setTimeout(() => {
      if (div.parentNode) div.remove();
    }, duration);
  }

  showOverlay(tag, title, desc, statsHtml, btnText) {
    this.overlayTagEl.textContent = tag;
    this.overlayTitleEl.textContent = title;
    this.overlayDescEl.innerHTML = desc;
    this.overlayStatsEl.innerHTML = statsHtml;
    this.startBtnEl.textContent = btnText;
    this.overlayEl.classList.remove("hidden");
  }

  hideOverlay() {
    this.overlayEl.classList.add("hidden");
  }
}
