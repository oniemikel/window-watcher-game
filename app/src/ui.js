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

    // 円形リロードカーソル
    this.reloadCursorEl = document.getElementById("reload-cursor");
    this.rcProgressEl = document.getElementById("rc-progress");

    this.sniperScopeEl = document.getElementById("sniper-scope");

    // 真四角中央警告ポップアップ
    this.squareAlertEl = document.getElementById("square-alert");
    this.sqHeaderEl = document.getElementById("sq-header");
    this.sqIconEl = document.getElementById("sq-icon");
    this.sqTitleEl = document.getElementById("sq-title");
    this.sqBodyEl = document.getElementById("sq-body");
    this.squareAlertTimeout = null;

    // [1] 狙撃銃
    this.rifleStatusEl = document.getElementById("rifle-status");
    this.bulletPips = Array.from(
      document.querySelectorAll("#bullet-pips .b-pip"),
    );
    this.rifleReloadBarEl = document.getElementById("rifle-reload-bar");

    // [2] 落下物
    this.ammoPips = Array.from(document.querySelectorAll("#ammo-pips .pip"));
    this.ammoBarEl = document.getElementById("ammo-bar");

    // [3] 小石投擲
    this.pebblePips = Array.from(
      document.querySelectorAll("#pebble-pips .p-pip"),
    );
    this.pebbleBarEl = document.getElementById("pebble-bar");

    // [4] 閃光弾
    this.flashStatusEl = document.getElementById("flash-status");
    this.flashCdBarEl = document.getElementById("flash-cd-bar");

    // サーモ
    this.thermoBarEl = document.getElementById("thermo-bar");
    this.thermoStatusEl = document.getElementById("thermo-status");
    this.thermoOverlayEl = document.getElementById("thermo-overlay");
    this.blackoutOverlayEl = document.getElementById("blackout-overlay");
    this.flashOverlayEl = document.getElementById("flash-overlay");

    // ツールスロット
    this.toolRifleEl = document.getElementById("tool-rifle");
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

  updateReloadCursor(clientX, clientY, isReloading, progress) {
    if (!isReloading) {
      this.reloadCursorEl.classList.add("hidden");
      return;
    }
    this.reloadCursorEl.classList.remove("hidden");
    this.reloadCursorEl.style.left = `${clientX}px`;
    this.reloadCursorEl.style.top = `${clientY}px`;
    const circumference = 113.1;
    const offset = circumference * (1 - Math.max(0, Math.min(1, progress)));
    this.rcProgressEl.style.strokeDashoffset = String(offset);
  }

  showSquareAlert({
    header = "⚠ CRITICAL ALERT",
    icon = "!",
    title,
    body,
    tone = "red",
    duration = 2600,
  }) {
    if (this.squareAlertTimeout) {
      clearTimeout(this.squareAlertTimeout);
    }
    this.sqHeaderEl.textContent = header;
    this.sqIconEl.textContent = icon;
    this.sqTitleEl.textContent = title;
    this.sqBodyEl.textContent = body;

    this.squareAlertEl.className = tone === "amber" ? "tone-amber" : "";
    void this.squareAlertEl.offsetWidth;

    this.squareAlertTimeout = setTimeout(() => {
      this.squareAlertEl.classList.add("hidden");
    }, duration);
  }

  hideSquareAlert() {
    if (this.squareAlertTimeout) clearTimeout(this.squareAlertTimeout);
    this.squareAlertEl.classList.add("hidden");
  }

  update(state) {
    this.shiftEl.textContent = `NIGHT ${state.shiftLevel}`;
    this.timerEl.textContent = Math.max(0, state.timeLeft).toFixed(1);
    this.scoreEl.textContent = state.score;
    this.mistakesEl.textContent = `${state.mistakes} / ${state.maxMistakes}`;

    this.sniperScopeEl.classList.toggle("hidden", !state.isZooming);

    if (state.combo >= 2) {
      this.comboBoxEl.classList.remove("hidden");
      const mult = (1 + (state.combo - 1) * 0.25).toFixed(2);
      this.comboEl.textContent = `${state.combo} (x${mult})`;
    } else {
      this.comboBoxEl.classList.add("hidden");
    }

    // [1] 狙撃銃ピップ＆リロードゲージ
    this.bulletPips.forEach((pip, idx) => {
      pip.classList.toggle("ready", idx < state.bullets);
    });
    this.rifleStatusEl.textContent = `${state.bullets} / ${CONFIG.RIFLE_MAG_SIZE}`;
    this.rifleStatusEl.classList.toggle(
      "ready",
      !state.isReloading && state.bullets > 0,
    );
    this.rifleReloadBarEl.style.width = state.isReloading
      ? `${state.reloadProgress * 100}%`
      : "0%";

    // [2] 落下物ピップ
    this.ammoPips.forEach((pip, idx) => {
      pip.classList.toggle("ready", idx < state.ammo);
    });
    this.ammoBarEl.style.width = `${state.ammoChargeRatio * 100}%`;

    // [3] 小石ストックピップ＆補充バー
    this.pebblePips.forEach((pip, idx) => {
      pip.classList.toggle("ready", idx < state.pebbles);
    });
    this.pebbleBarEl.style.width = `${state.pebbleChargeRatio * 100}%`;

    // [4] 閃光弾クールダウン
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

    this.toolRifleEl.classList.toggle("active", state.tool === "RIFLE");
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

    setTimeout(() => {
      if (div.parentNode) div.remove();
    }, 2400);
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
