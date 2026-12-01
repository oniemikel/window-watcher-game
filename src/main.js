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

const state = {
  running: false,
  timeLeft: CONFIG.SHIFT_DURATION,
  score: 0,
  kills: 0,
  escaped: 0,
  mistakes: 0,
  maxMistakes: CONFIG.MAX_MISTAKES,
  tool: "DROP",
  thermoEnergy: 100,
  thermoHeld: false,
  thermoActive: false,
  thermoOverheated: false,
  isZooming: false,
  spawnTimer: 0,
  pebbleCooldown: 0,
  hitstopTimer: 0,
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
    "⚠ 緊急事態：異変がこちらに気づいた！赤いマーカー地点に落下物を落とせ！",
    true,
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

  // リアル着弾エフェクト（瞬間閃光・砂煙・火花・ひび割れ・衝撃波）
  effects.spawnImpactExplosion(impactPoint, anomaliesHit.length > 0);

  sound.playImpact(anomaliesHit.length > 0, civiliansHit.length > 0);
  gameScene.triggerShake(anomaliesHit.length > 0 ? 0.52 : 0.25, 0.24);
  hud.triggerFlash();
  state.hitstopTimer = CONFIG.HITSTOP_DURATION;

  anomaliesHit.forEach((anomaly) => {
    state.kills += 1;
    state.score += CONFIG.SCORE_ANOMALY;
    hud.pushFeed(
      `始末成功【${anomaly.name}】— ${anomaly.detail} (+${CONFIG.SCORE_ANOMALY})`,
    );
  });

  civiliansHit.forEach(() => {
    state.mistakes += 1;
    state.score = Math.max(0, state.score + CONFIG.SCORE_CIVILIAN_PENALTY);
    hud.pushFeed(
      `警告: 一般人を巻き込みました (${state.mistakes}/${CONFIG.MAX_MISTAKES})`,
      true,
    );
  });

  if (state.mistakes >= CONFIG.MAX_MISTAKES) {
    endShift("MISTAKES");
  }
});

function setTool(toolName) {
  state.tool = toolName;
  gameScene.setReticleColor(toolName === "DROP" ? 0x38bdf8 : 0xfacc15);
}

function startShift() {
  sound.init();
  pedestrians.reset();
  traps.reset();
  effects.reset();
  gameScene.setClimberTarget(null);

  glassCrack.classList.add("hidden");
  terrorVignette.style.opacity = "0";

  state.running = true;
  state.timeLeft = CONFIG.SHIFT_DURATION;
  state.score = 0;
  state.kills = 0;
  state.escaped = 0;
  state.mistakes = 0;
  state.thermoEnergy = 100;
  state.thermoOverheated = false;
  state.spawnTimer = 0.2;
  state.tempGuideTimer = 0;
  setTool("DROP");

  pedestrians.spawn(false);
  pedestrians.spawn(false);
  pedestrians.spawn(true);

  hud.hideOverlay();
  hud.pushFeed("監視シフト開始 // 歩行者の違和感を見極めて始末せよ");
}

function endShift(reason) {
  state.running = false;
  state.thermoActive = false;
  state.isZooming = false;
  terrorVignette.style.opacity = "0";
  gameScene.setClimberTarget(null);

  let title = "SHIFT COMPLETE";
  let desc = "深夜の監視シフトを無事に完了しました。";

  if (reason === "MISTAKES") {
    title = "TERMINATED";
    desc = "一般人への被害が許容限界を超えたため、任務は強制終了されました。";
  } else if (reason === "BREACHED") {
    title = "WINDOW BREACHED";
    desc = "「何か」が外壁をよじ登り、監視窓のガラスが突き破られました。";
  }

  const stats = `
    異変始末数: <strong>${state.kills} 体</strong> ／ 見逃し: <strong>${state.escaped} 体</strong><br/>
    誤射回数: <strong>${state.mistakes} 回</strong> ／ 最終スコア: <strong>${state.score}</strong>
  `;
  hud.showOverlay(title, desc, stats, "次のシフトへ");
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
      traps.dropAt(point);
    } else if (state.tool === "PEBBLE" && state.pebbleCooldown <= 0) {
      state.pebbleCooldown = CONFIG.PEBBLE_COOLDOWN;
      sound.playPebble();
      effects.spawnPebbleRipple(point);
      pedestrians.reactToPebble(point, {
        onGazeDetected: handleGazeDetected,
        onDeafDetected: handleDeafDetected,
      });
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 2) state.isZooming = false;
});

window.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("wheel", () => {
  if (!state.running) return;
  setTool(state.tool === "DROP" ? "PEBBLE" : "DROP");
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Digit1") setTool("DROP");
  if (e.code === "Digit2") setTool("PEBBLE");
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

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      pedestrians.spawn();
      state.spawnTimer = CONFIG.SPAWN_INTERVAL;
    }

    if (state.pebbleCooldown > 0) {
      state.pebbleCooldown -= dt;
    }

    traps.update(dt);
    pedestrians.update(dt, state.thermoActive, {
      onAnomalyEscaped: () => {
        state.escaped += 1;
      },
      onCrawlerTransformed: () => {
        showTemporaryGuide(
          "！ 異常変異：四つん這いで高速移動する個体が現れた ➔ 進行方向を読んで【落下物 [1]】で潰せ！",
          "alert",
          3.5,
        );
      },
      onWindowBreached: () => {
        sound.playGlassShatter();
        gameScene.triggerShake(1.4, 0.55);
        glassCrack.classList.remove("hidden");
        endShift("BREACHED");
      },
    });

    const climberTarget = pedestrians.getActiveClimberTarget();
    gameScene.setClimberTarget(climberTarget);

    if (climberTarget) {
      terrorVignette.style.opacity = String(
        0.55 + Math.sin(now * 0.015) * 0.35,
      );
      hud.setActionGuide(
        "⚠ 緊急：視線に気づかれた！壁を登られる前に赤いマーカー地点へ【落下物 [1]】を落とせ！",
        "warn",
      );
    } else {
      terrorVignette.style.opacity = "0";
      if (state.tempGuideTimer > 0) {
        state.tempGuideTimer -= dt;
        hud.setActionGuide(state.tempGuideText, state.tempGuideLevel);
      } else if (state.thermoActive && pedestrians.hasColdAnomalyVisible()) {
        hud.setActionGuide(
          "❄ サーモ検知：青く光る無体温の個体がいる ➔【落下物 [1]】で始末せよ！",
          "info",
        );
      } else {
        hud.setActionGuide(
          "観察中：歩き方・影・体温に違和感のある個体を【落下物 [1]】で始末せよ（[2]小石で反応テスト）",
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
