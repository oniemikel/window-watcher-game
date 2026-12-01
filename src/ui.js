export class HUD {
  constructor() {
    this.timerEl = document.getElementById("hud-timer");
    this.killsEl = document.getElementById("hud-kills");
    this.scoreEl = document.getElementById("hud-score");
    this.mistakesEl = document.getElementById("hud-mistakes");
    this.actionGuideEl = document.getElementById("action-guide");

    this.thermoBarEl = document.getElementById("thermo-bar");
    this.thermoStatusEl = document.getElementById("thermo-status");
    this.thermoOverlayEl = document.getElementById("thermo-overlay");
    this.flashOverlayEl = document.getElementById("flash-overlay");

    this.toolDropEl = document.getElementById("tool-drop");
    this.toolPebbleEl = document.getElementById("tool-pebble");
    this.feedLogEl = document.getElementById("feed-log");

    this.overlayEl = document.getElementById("overlay");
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
    this.timerEl.textContent = Math.max(0, state.timeLeft).toFixed(1);
    this.killsEl.textContent = state.kills;
    this.scoreEl.textContent = state.score;
    this.mistakesEl.textContent = `${state.mistakes} / ${state.maxMistakes}`;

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
    this.toolDropEl.classList.toggle("active", state.tool === "DROP");
    this.toolPebbleEl.classList.toggle("active", state.tool === "PEBBLE");
  }

  triggerFlash() {
    this.flashOverlayEl.style.opacity = "0.35";
    setTimeout(() => {
      this.flashOverlayEl.style.opacity = "0";
    }, 60);
  }

  pushFeed(message, isWarn = false) {
    // 画面中央がポップアップで埋まりすぎないよう最大2件までに制限
    while (this.feedLogEl.children.length >= 2) {
      this.feedLogEl.firstElementChild.remove();
    }

    const div = document.createElement("div");
    div.className = `feed-item${isWarn ? " warn" : ""}`;
    div.textContent = message;
    this.feedLogEl.appendChild(div);

    const duration = isWarn ? 3800 : 2800;
    setTimeout(() => {
      if (div.parentNode) div.remove();
    }, duration);
  }

  showOverlay(title, desc, statsHtml, btnText) {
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
