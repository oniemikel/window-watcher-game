import * as THREE from "three";
import { CONFIG } from "./config.js";
import { SoundFX } from "./audio.js";
import { GameScene } from "./scene.js";
import { EffectsSystem } from "./effects.js";
import { PedestrianManager } from "./pedestrian.js";
import { TrapManager } from "./traps.js";
import { HUD } from "./ui.js";

const canvas = document.getElementById("game-canvas");
const terrorVignette = document.getElementById("terror-vignette");
const glassCrack = document.getElementById("glass-crack");

const gameScene = new GameScene(canvas);
const sound = new SoundFX();
const effects = new EffectsSystem(gameScene.scene);
const pedestrians = new PedestrianManager(gameScene.scene, effects);
const hud = new HUD();

const TOOLS = ["DROP", "PEBBLE", "FLASH"];

const state = {
  running: false,
  shiftLevel: 1,
  timeLeft: CONFIG.SHIFT_DURATION,
  score: 0,
  kills: 0,
  escaped: 0,
  mistakes: 0,
  maxMistakes: CONFIG.MAX_MISTAKES,
  combo: 0,
  maxCombo: 0,

  ammo: CONFIG.MAX_AMMO,
  ammoTimer: 0,
  ammoChargeRatio: 0,

  tool: "DROP",
  flashCooldown: 0,
  thermoEnergy: 100,
  thermoHeld: false,
  thermoActive: false,
  thermoOverheated: false,
  isZooming: false,

  spawnTimer: 0,
  pebbleCooldown: 0,
  hitstopTimer: 0,

  blackoutTriggered: false,
  blackoutActive: false,
  blackoutTimer: 0,
  rushTriggered: false,

  tempGuideText: "",
  tempGuideLevel: "normal",
  tempGuideTimer: 0,
};

const mouseNDC = new THREE.Vector2(0, 0);

function showTemporaryGuide(text, level, duration = 3.2) {
  state.tempGuideText = text;
  state.tempGuideLevel = level;
  state.tempGuideTimer = duration;
}

function handleGazeDetected() {
  sound.playGazeStinger();
  hud.pushFeed(
    "⚠ 緊急事態：異変がこちらに気づいた！赤いマーカー地点に落下物か閃光弾を撃ち込め！",
    "warn",
  );
}

function handleDeafDetected() {
  showTemporaryGuide(
    "？ 音に完全無反応な個体がいる ➔ 動かない個体を【落下物 [1]】で始末せよ！",
    "alert",
    3.5,
  );
  hud.pushFeed("検知：小石の物音に反応しない個体が範囲内にいます");
}

const traps = new TrapManager(gameScene.scene, sound, (impactPoint) => {
  const { anomaliesHit, civiliansHit } = pedestrians.checkImpact(impactPoint);
  pedestrians.triggerPanic(impactPoint, handleGazeDetected);

  effects.spawnImpactExplosion(impactPoint, anomaliesHit.length > 0);

  sound.playImpact(anomaliesHit.length > 0, civiliansHit.length > 0);
  gameScene.triggerShake(anomaliesHit.length > 0 ? 0.55 : 0.25, 0.24);
  hud.triggerFlash(0.35);
  state.hitstopTimer = CONFIG.HITSTOP_DURATION;

  if (anomaliesHit.length >= 2) {
    const bonus = CONFIG.SCORE_MULTI_KILL_BONUS * (anomaliesHit.length - 1);
    state.score += bonus;
    hud.pushFeed(
      `★ DOUBLE KILL! ${anomaliesHit.length}体同時始末ボーナス (+${bonus})`,
      "gold",
    );
  }

  anomaliesHit.forEach((anomaly) => {
    state.kills += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);

    const multiplier = 1 + (state.combo - 1) * CONFIG.COMBO_STEP;
    const gained = Math.round(CONFIG.SCORE_ANOMALY * multiplier);
    state.score += gained;

    const comboTag =
      state.combo >= 2
        ? ` [${state.combo} COMBO x${multiplier.toFixed(2)}]`
        : "";
    hud.pushFeed(
      `始末成功【${anomaly.name}】— ${anomaly.detail} (+${gained})${comboTag}`,
    );
  });

  civiliansHit.forEach(() => {
    state.mistakes += 1;
    state.combo = 0;
    state.score = Math.max(0, state.score + CONFIG.SCORE_CIVILIAN_PENALTY);
    hud.pushFeed(
      `警告: 一般人を巻き込みました！コンボ消滅 (${state.mistakes}/${CONFIG.MAX_MISTAKES})`,
      "warn",
    );
  });

  if (state.mistakes >= CONFIG.MAX_MISTAKES) {
    endShift("MISTAKES");
  }
});

function setTool(toolName) {
  state.tool = toolName;
  gameScene.setReticleTool(toolName);
}

function startShift() {
  sound.init();
  pedestrians.reset();
  traps.reset();
  effects.reset();
  gameScene.setClimberTarget(null);
  gameScene.setBlackout(false);

  glassCrack.classList.add("hidden");
  terrorVignette.style.opacity = "0";

  state.running = true;
  state.timeLeft = CONFIG.SHIFT_DURATION;
  state.kills = 0;
  state.escaped = 0;
  state.mistakes = 0;
  state.combo = 0;
  state.maxCombo = 0;

  state.ammo = CONFIG.MAX_AMMO;
  state.ammoTimer = 0;
  state.ammoChargeRatio = 0;
  state.flashCooldown = 0;

  state.thermoEnergy = 100;
  state.thermoOverheated = false;
  state.spawnTimer = 0.2;
  state.tempGuideTimer = 0;

  state.blackoutTriggered = false;
  state.blackoutActive = false;
  state.blackoutTimer = 0;
  state.rushTriggered = false;

  setTool("DROP");

  pedestrians.spawn(false);
  pedestrians.spawn(false);
  pedestrians.spawn(true);

  hud.hideOverlay();
  hud.pushFeed(
    `NIGHT ${state.shiftLevel} 監視開始 // [3] 閃光弾で周囲の異変を一時硬直＆正体暴露可能`,
  );
}

function calculateRank() {
  if (
    state.mistakes === 0 &&
    state.kills >= 9 + state.shiftLevel &&
    state.escaped <= 2
  )
    return "S";
  if (state.mistakes <= 1 && state.kills >= 6 + state.shiftLevel) return "A";
  if (state.kills >= 4) return "B";
  return "C";
}

function endShift(reason) {
  state.running = false;
  state.thermoActive = false;
  state.blackoutActive = false;
  state.isZooming = false;
  terrorVignette.style.opacity = "0";
  gameScene.setBlackout(false);
  gameScene.setClimberTarget(null);

  if (reason === "COMPLETE") {
    const rank = calculateRank();
    const completedNight = state.shiftLevel;
    state.shiftLevel += 1;

    const stats = `
      <div class="rank-badge">RANK ${rank}</div><br/>
      異変始末数: <strong>${state.kills} 体</strong> ／ 最大コンボ: <strong>${state.maxCombo}</strong><br/>
      見逃し: <strong>${state.escaped} 体</strong> ／ 誤射: <strong>${state.mistakes} 回</strong><br/>
      累計スコア: <strong>${state.score}</strong>
    `;
    hud.showOverlay(
      `NIGHT ${completedNight} CLEAR`,
      `深夜の監視シフトを生き延びた。次の夜はさらに異変の密度が増す。`,
      stats,
      `NIGHT ${state.shiftLevel} へ進む`,
    );
    return;
  }

  let title = "TERMINATED";
  let desc = "一般人への被害が許容限界を超えたため、任務は強制終了されました。";
  if (reason === "BREACHED") {
    title = "WINDOW BREACHED";
    desc = "「何か」が外壁をよじ登り、監視窓のガラスが突き破られました。";
  }

  const stats = `
    到達シフト: <strong>NIGHT ${state.shiftLevel}</strong> ／ 異変始末数: <strong>${state.kills} 体</strong><br/>
    最大コンボ: <strong>${state.maxCombo}</strong> ／ 最終スコア: <strong>${state.score}</strong>
  `;
  state.shiftLevel = 1;
  state.score = 0;
  hud.showOverlay(title, desc, stats, "NIGHT 1 からやり直す");
}

window.addEventListener("mousemove", (e) => {
  mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

window.addEventListener("mousedown", (e) => {
  if (!state.running) return;
  if (e.button === 2) {
    state.isZooming = true;
    return;
  }
  if (e.button === 0) {
    const point = gameScene.raycastGround(mouseNDC);
    if (!point) return;

    if (state.tool === "DROP") {
      if (state.ammo <= 0) {
        showTemporaryGuide(
          "⏳ 落下物リロード中！ストックが回復するまで待て（[3]閃光弾で時間稼ぎ可能）",
          "alert",
          1.8,
        );
        return;
      }
      state.ammo -= 1;
      traps.dropAt(point);
    } else if (state.tool === "PEBBLE" && state.pebbleCooldown <= 0) {
      state.pebbleCooldown = CONFIG.PEBBLE_COOLDOWN;
      sound.playPebble();
      effects.spawnPebbleRipple(point);
      pedestrians.reactToPebble(point, {
        onGazeDetected: handleGazeDetected,
        onDeafDetected: handleDeafDetected,
      });
    } else if (state.tool === "FLASH") {
      if (state.flashCooldown > 0) {
        showTemporaryGuide(
          `⏳ 閃光弾チャージ中（あと ${state.flashCooldown.toFixed(1)} 秒）`,
          "alert",
          1.4,
        );
        return;
      }
      state.flashCooldown = CONFIG.FLASH_COOLDOWN;
      sound.playFlashbang();
      effects.spawnFlashbang(point);
      gameScene.triggerShake(0.45, 0.28);
      hud.triggerFlash(0.68);

      const { exposedCount, climberStopped } =
        pedestrians.reactToFlashbang(point);

      if (climberStopped) {
        hud.pushFeed(
          "⚡ 閃光弾命中！壁登り中の異変を地上へ叩き落として硬直させた！",
          "gold",
        );
        showTemporaryGuide(
          "⚡ 緊急阻止成功！地上で硬直している異変を【落下物 [1]】で始末せよ！",
          "info",
          3.6,
        );
      } else if (exposedCount > 0) {
        hud.pushFeed(
          `⚡ 閃光弾炸裂！${exposedCount}体の異変が硬直し正体を露呈した！`,
          "gold",
        );
        showTemporaryGuide(
          `⚡ ${exposedCount}体の異変を硬直＆暴露！赤く光る個体を【落下物 [1]】で一掃せよ！`,
          "info",
          3.6,
        );
      } else {
        hud.pushFeed("閃光弾炸裂：範囲内に異変はいませんでした");
      }

      // 閃光弾使用後はすぐ落下物を落とせるよう自動で [1] に戻す
      setTool("DROP");
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 2) state.isZooming = false;
});

window.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("wheel", (e) => {
  if (!state.running) return;
  const idx = TOOLS.indexOf(state.tool);
  const dir = e.deltaY >= 0 ? 1 : -1;
  const nextIdx = (idx + dir + TOOLS.length) % TOOLS.length;
  setTool(TOOLS[nextIdx]);
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Digit1") setTool("DROP");
  if (e.code === "Digit2") setTool("PEBBLE");
  if (e.code === "Digit3") setTool("FLASH");
  if (e.code === "Space") {
    e.preventDefault();
    state.thermoHeld = true;
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") state.thermoHeld = false;
});

hud.startBtnEl.addEventListener("click", startShift);

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  gameScene.raycastGround(mouseNDC);
  gameScene.update(dt, mouseNDC, state.isZooming);

  if (state.running) {
    if (state.hitstopTimer > 0) {
      state.hitstopTimer -= dt;
      gameScene.render();
      return;
    }

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      hud.update(state);
      endShift("COMPLETE");
      gameScene.render();
      return;
    }

    // 1. 落下物ストックのリチャージ
    if (state.ammo < CONFIG.MAX_AMMO) {
      state.ammoTimer += dt;
      state.ammoChargeRatio = Math.min(
        1,
        state.ammoTimer / CONFIG.AMMO_RECHARGE_TIME,
      );
      if (state.ammoTimer >= CONFIG.AMMO_RECHARGE_TIME) {
        state.ammo += 1;
        state.ammoTimer = 0;
        state.ammoChargeRatio = 0;
      }
    } else {
      state.ammoTimer = 0;
      state.ammoChargeRatio = 0;
    }

    // 2. 閃光弾クールダウン
    if (state.flashCooldown > 0) {
      state.flashCooldown = Math.max(0, state.flashCooldown - dt);
    }

    // 3. 突発イベント
    if (!state.blackoutTriggered && state.timeLeft <= 46) {
      state.blackoutTriggered = true;
      state.blackoutActive = true;
      state.blackoutTimer = 7.5;
      gameScene.setBlackout(true);
      sound.playThermo(false);
      hud.pushFeed(
        "⚡ 突発イベント：街灯がショートして停電！サーモや[3]閃光弾で異変を暴け！",
        "warn",
      );
    }

    if (state.blackoutActive) {
      state.blackoutTimer -= dt;
      if (state.blackoutTimer <= 0) {
        state.blackoutActive = false;
        gameScene.setBlackout(false);
        hud.pushFeed("💡 街灯の電力が復旧しました");
      }
    }

    if (!state.rushTriggered && state.timeLeft <= 22) {
      state.rushTriggered = true;
      hud.pushFeed(
        "👥 深夜の通行ラッシュ発生！群衆に紛れた異変を見逃すな！",
        "gold",
      );
    }

    // 4. サーモレンズ管理
    const prevThermo = state.thermoActive;
    if (state.thermoHeld && !state.thermoOverheated && state.thermoEnergy > 0) {
      state.thermoActive = true;
      state.thermoEnergy = Math.max(
        0,
        state.thermoEnergy - CONFIG.THERMO_DRAIN_RATE * dt,
      );
      if (state.thermoEnergy === 0) {
        state.thermoOverheated = true;
        state.thermoActive = false;
      }
    } else {
      state.thermoActive = false;
      state.thermoEnergy = Math.min(
        100,
        state.thermoEnergy + CONFIG.THERMO_RECHARGE_RATE * dt,
      );
      if (state.thermoOverheated && state.thermoEnergy >= 40) {
        state.thermoOverheated = false;
      }
    }
    if (prevThermo !== state.thermoActive) {
      sound.playThermo(state.thermoActive);
    }

    // 5. スポーン制御
    const difficultyBoost = Math.max(0.55, 1 - (state.shiftLevel - 1) * 0.12);
    const rushFactor = state.timeLeft <= 22 ? 0.58 : 1.0;
    const anomalyRatio = Math.min(
      0.65,
      CONFIG.ANOMALY_RATIO + (state.shiftLevel - 1) * 0.05,
    );

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      pedestrians.spawn(null, anomalyRatio);
      state.spawnTimer = CONFIG.SPAWN_INTERVAL * difficultyBoost * rushFactor;
    }

    if (state.pebbleCooldown > 0) {
      state.pebbleCooldown -= dt;
    }

    traps.update(dt);
    pedestrians.update(dt, state.thermoActive, {
      onAnomalyEscaped: () => {
        state.escaped += 1;
        state.combo = 0;
      },
      onCrawlerTransformed: () => {
        showTemporaryGuide(
          "！ 異常変異：四つん這いで高速移動する個体が現れた ➔ [3]閃光弾で止めるか【落下物 [1]】で潰せ！",
          "alert",
          3.5,
        );
      },
      onInfection: () => {
        showTemporaryGuide(
          "☣ 感染発生：擬態者が一般人に接触して異変へすり替えた！増殖する前に始末せよ！",
          "warn",
          3.6,
        );
        hud.pushFeed("☣ 警告：一般人が「何か」にすり替えられました！", "warn");
      },
      onWindowBreached: () => {
        sound.playGlassShatter();
        gameScene.triggerShake(1.4, 0.55);
        glassCrack.classList.remove("hidden");
        endShift("BREACHED");
      },
    });

    // 6. 行動ガイドの優先度更新
    const climberTarget = pedestrians.getActiveClimberTarget();
    gameScene.setClimberTarget(climberTarget);

    if (climberTarget) {
      terrorVignette.style.opacity = String(
        0.55 + Math.sin(now * 0.015) * 0.35,
      );
      hud.setActionGuide(
        "⚠ 緊急：視線に気づかれた！赤いマーカー地点へ【落下物 [1]】か【閃光弾 [3]】を撃ち込め！",
        "warn",
      );
    } else {
      terrorVignette.style.opacity = "0";
      if (state.tempGuideTimer > 0) {
        state.tempGuideTimer -= dt;
        hud.setActionGuide(state.tempGuideText, state.tempGuideLevel);
      } else if (state.blackoutActive) {
        hud.setActionGuide(
          "⚡ 停電発生中！[SPACE]サーモレンズや[3]閃光弾で暗闇の異変を見抜け！",
          "alert",
        );
      } else if (state.thermoActive && pedestrians.hasColdAnomalyVisible()) {
        hud.setActionGuide(
          "❄ サーモ検知：青く光る無体温の個体がいる ➔【落下物 [1]】で始末せよ！",
          "info",
        );
      } else {
        const flashHint = state.flashCooldown <= 0 ? "／ [3]閃光弾 READY" : "";
        hud.setActionGuide(
          `観察中（室外機 ${state.ammo}/${CONFIG.MAX_AMMO} ${flashHint}）：違和感・接触感染を見極めて始末せよ`,
          "normal",
        );
      }
    }

    effects.update(dt);
    hud.update(state);
  }

  gameScene.render();
}

requestAnimationFrame(animate);
