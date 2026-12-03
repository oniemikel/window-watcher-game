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

const TOOLS = ["RIFLE", "DROP", "PEBBLE", "FLASH"];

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

  // [1] FPS狙撃銃
  bullets: CONFIG.RIFLE_MAG_SIZE,
  fireCooldown: 0,
  isReloading: false,
  reloadTimer: 0,
  reloadProgress: 0,

  // [2] 落下物
  ammo: CONFIG.MAX_AMMO,
  ammoTimer: 0,
  ammoChargeRatio: 0,

  // [3] 小石投擲（ストック制）
  pebbles: CONFIG.MAX_PEBBLES,
  pebbleTimer: 0,
  pebbleChargeRatio: 0,

  tool: "RIFLE",
  flashCooldown: 0,
  thermoEnergy: 100,
  thermoHeld: false,
  thermoActive: false,
  thermoOverheated: false,
  isZooming: false,

  spawnTimer: 0,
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
const mouseClient = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
const panOffset = new THREE.Vector2(0, 0);
const keysHeld = {};

function showTemporaryGuide(text, level, duration = 3.0) {
  state.tempGuideText = text;
  state.tempGuideLevel = level;
  state.tempGuideTimer = duration;
}

function triggerSquareWarning(opts) {
  sound.playSquareAlert();
  hud.showSquareAlert(opts);
}

function handleGazeDetected() {
  sound.playGazeStinger();
  triggerSquareWarning({
    header: "⚠ EMERGENCY // GAZE DETECTED",
    icon: "👁",
    title: "視線に気づかれた！",
    body: "異変が監視窓へ突進中！赤く発光する個体を[1]狙撃銃か[4]閃光弾で阻止せよ！",
    tone: "red",
    duration: 2800,
  });
}

function handleDeafDetected() {
  showTemporaryGuide(
    "？ 音に完全無反応な個体がいる ➔ 動かない個体を【狙撃銃 [1]】で撃ち抜け！",
    "alert",
    3.4,
  );
  hud.pushFeed("検知：小石の物音に反応しない個体が範囲内にいます");
}

function awardAnomalyKill(anomaly, isHeadshot = false) {
  state.kills += 1;
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);

  const multiplier = 1 + (state.combo - 1) * CONFIG.COMBO_STEP;
  const base =
    CONFIG.SCORE_ANOMALY + (isHeadshot ? CONFIG.SCORE_HEADSHOT_BONUS : 0);
  const gained = Math.round(base * multiplier);
  state.score += gained;

  const hsTag = isHeadshot ? "🎯 HEADSHOT! " : "";
  const comboTag =
    state.combo >= 2 ? ` [${state.combo} COMBO x${multiplier.toFixed(2)}]` : "";
  hud.pushFeed(
    `${hsTag}始末成功【${anomaly.name}】(+${gained})${comboTag}`,
    isHeadshot ? "gold" : "normal",
  );
}

function registerCivilianMistake() {
  state.mistakes += 1;
  state.combo = 0;
  state.score = Math.max(0, state.score + CONFIG.SCORE_CIVILIAN_PENALTY);

  triggerSquareWarning({
    header: `⚠ CIVILIAN CASUALTY (${state.mistakes}/${CONFIG.MAX_MISTAKES})`,
    icon: "✕",
    title: "一般人を誤射した！",
    body: "コンボが消滅した。一般人への被害が限界に達すると任務即終了となる！",
    tone: "red",
    duration: 2400,
  });

  if (state.mistakes >= CONFIG.MAX_MISTAKES) {
    endShift("MISTAKES");
  }
}

const traps = new TrapManager(
  gameScene.scene,
  sound,
  // 落下トラップ着弾時のコールバック
  (impactPoint) => {
    const { anomaliesHit, civiliansHit } = pedestrians.checkImpact(impactPoint);
    pedestrians.triggerPanic(impactPoint, handleGazeDetected);

    effects.spawnImpactExplosion(impactPoint, anomaliesHit.length > 0);

    sound.playImpact(anomaliesHit.length > 0, civiliansHit.length > 0);
    gameScene.triggerShake(anomaliesHit.length > 0 ? 0.65 : 0.3, 0.26);
    hud.triggerFlash(0.38);
    state.hitstopTimer = CONFIG.HITSTOP_DURATION;

    if (anomaliesHit.length >= 2) {
      const bonus = CONFIG.SCORE_MULTI_KILL_BONUS * (anomaliesHit.length - 1);
      state.score += bonus;
      hud.pushFeed(
        `★ MULTI KILL! ${anomaliesHit.length}体同時始末ボーナス (+${bonus})`,
        "gold",
      );
    }

    anomaliesHit.forEach((anomaly) => awardAnomalyKill(anomaly, false));
    civiliansHit.forEach(() => registerCivilianMistake());
  },
  // 小石が放物線を描いて着弾した瞬間のコールバック
  (landedPoint) => {
    effects.spawnPebbleRipple(landedPoint);
    pedestrians.reactToPebble(landedPoint, {
      onGazeDetected: handleGazeDetected,
      onDeafDetected: handleDeafDetected,
    });
  },
);

function startReload() {
  if (state.isReloading || state.bullets >= CONFIG.RIFLE_MAG_SIZE) return;
  state.isReloading = true;
  state.reloadTimer = CONFIG.RIFLE_RELOAD_TIME;
  state.reloadProgress = 0;
  sound.playReload();
}

function fireRifle() {
  if (state.isReloading) return;
  if (state.fireCooldown > 0) return;
  if (state.bullets <= 0) {
    sound.playEmptyClick();
    startReload();
    return;
  }

  state.bullets -= 1;
  state.fireCooldown = CONFIG.RIFLE_FIRE_COOLDOWN;

  const shootableMeshes = pedestrians.getShootableMeshes();
  const hitInfo = gameScene.raycastBullet(mouseNDC, shootableMeshes);
  const targetPoint = hitInfo ? hitInfo.point : new THREE.Vector3(0, 0, -20);

  let hitOutcome = { result: "NONE" };
  if (hitInfo && hitInfo.type === "PEDESTRIAN") {
    hitOutcome = pedestrians.hitByBullet(hitInfo.ped, hitInfo.part);
  }

  const isHeadshot = hitOutcome.result === "KILLED" && hitOutcome.isHeadshot;
  const hitType = isHeadshot
    ? "HEAD"
    : hitOutcome.result !== "NONE"
      ? "BODY"
      : "NONE";

  sound.playGunshot(isHeadshot);
  gameScene.triggerWeaponRecoil();
  gameScene.triggerShake(isHeadshot ? 0.42 : 0.22, isHeadshot ? 0.2 : 0.12);
  hud.triggerFlash(isHeadshot ? 0.28 : 0.12);

  const { muzzlePos, right } = gameScene.getMuzzleWorldData();
  effects.spawnBulletShot(muzzlePos, targetPoint, right, hitType);

  pedestrians.triggerPanic(targetPoint, handleGazeDetected);

  if (hitOutcome.result === "KILLED") {
    state.hitstopTimer = isHeadshot
      ? CONFIG.HITSTOP_DURATION * 1.3
      : CONFIG.HITSTOP_DURATION * 0.7;
    awardAnomalyKill(hitOutcome.anomaly, isHeadshot);
  } else if (hitOutcome.result === "STAGGERED") {
    hud.pushFeed(
      `命中！【${hitOutcome.anomaly.name}】が正体を露呈して怯んだ — 追撃せよ！`,
    );
  } else if (hitOutcome.result === "CIVILIAN") {
    registerCivilianMistake();
  }

  if (state.bullets === 0 && state.running) {
    startReload();
  }
}

function setTool(toolName) {
  state.tool = toolName;
  gameScene.setReticleTool(toolName);
}

function startShift() {
  sound.init();
  pedestrians.reset();
  traps.reset();
  effects.reset();
  hud.hideSquareAlert();
  hud.updateReloadCursor(0, 0, false, 0);
  gameScene.setClimberTarget(null);
  gameScene.setBlackout(false);

  glassCrack.classList.add("hidden");
  terrorVignette.style.opacity = "0";
  panOffset.set(0, 0);

  state.running = true;
  state.timeLeft = CONFIG.SHIFT_DURATION;
  state.kills = 0;
  state.escaped = 0;
  state.mistakes = 0;
  state.combo = 0;
  state.maxCombo = 0;

  state.bullets = CONFIG.RIFLE_MAG_SIZE;
  state.fireCooldown = 0;
  state.isReloading = false;
  state.reloadTimer = 0;
  state.reloadProgress = 0;

  state.ammo = CONFIG.MAX_AMMO;
  state.ammoTimer = 0;
  state.ammoChargeRatio = 0;

  state.pebbles = CONFIG.MAX_PEBBLES;
  state.pebbleTimer = 0;
  state.pebbleChargeRatio = 0;

  state.flashCooldown = 0;
  state.thermoEnergy = 100;
  state.thermoOverheated = false;
  state.spawnTimer = 0.2;
  state.tempGuideTimer = 0;

  state.blackoutTriggered = false;
  state.blackoutActive = false;
  state.blackoutTimer = 0;
  state.rushTriggered = false;

  setTool("RIFLE");

  pedestrians.spawn(false);
  pedestrians.spawn(false);
  pedestrians.spawn(true);

  hud.hideOverlay();
  hud.pushFeed(
    `NIGHT ${state.shiftLevel} 監視開始 // [1]狙撃銃で頭部を撃ち抜け（右クリック長押しでスコープ）`,
  );
}

function calculateRank() {
  if (
    state.mistakes === 0 &&
    state.kills >= 10 + state.shiftLevel &&
    state.escaped <= 2
  )
    return "S";
  if (state.mistakes <= 1 && state.kills >= 7 + state.shiftLevel) return "A";
  if (state.kills >= 4) return "B";
  return "C";
}

function endShift(reason) {
  state.running = false;
  state.thermoActive = false;
  state.blackoutActive = false;
  state.isZooming = false;
  state.isReloading = false;
  terrorVignette.style.opacity = "0";
  hud.hideSquareAlert();
  hud.updateReloadCursor(0, 0, false, 0);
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
  mouseClient.x = e.clientX;
  mouseClient.y = e.clientY;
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
    if (state.tool === "RIFLE") {
      fireRifle();
      return;
    }

    const point = gameScene.raycastGround(mouseNDC);
    if (!point) return;

    if (state.tool === "DROP") {
      if (state.ammo <= 0) {
        sound.playEmptyClick();
        return;
      }
      state.ammo -= 1;
      traps.dropAt(point);
    } else if (state.tool === "PEBBLE") {
      if (state.pebbles <= 0) {
        sound.playEmptyClick();
        return;
      }
      state.pebbles -= 1;
      const startPos = gameScene.getThrowOriginWorld();
      traps.throwPebbleAt(startPos, point);
    } else if (state.tool === "FLASH") {
      if (state.flashCooldown > 0) {
        sound.playEmptyClick();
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
          "⚡ 緊急阻止成功！硬直した異変を【狙撃銃 [1]】で撃ち抜け！",
          "info",
          3.4,
        );
      } else if (exposedCount > 0) {
        hud.pushFeed(
          `⚡ 閃光弾炸裂！${exposedCount}体の異変が硬直し正体を露呈した！`,
          "gold",
        );
        showTemporaryGuide(
          `⚡ ${exposedCount}体の異変が硬直！赤く光る個体を【狙撃銃 [1]】で一掃せよ！`,
          "info",
          3.4,
        );
      } else {
        hud.pushFeed("閃光弾炸裂：範囲内に異変はいませんでした");
      }

      setTool("RIFLE");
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
  keysHeld[e.code] = true;
  if (e.code === "Digit1") setTool("RIFLE");
  if (e.code === "Digit2") setTool("DROP");
  if (e.code === "Digit3") setTool("PEBBLE");
  if (e.code === "Digit4") setTool("FLASH");
  if (e.code === "KeyR" && state.running) startReload();
  if (e.code === "Space") {
    e.preventDefault();
    state.thermoHeld = true;
  }
});

window.addEventListener("keyup", (e) => {
  keysHeld[e.code] = false;
  if (e.code === "Space") state.thermoHeld = false;
});

hud.startBtnEl.addEventListener("click", startShift);

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  // WASD / 矢印キーによる視点パン操作
  if (state.running) {
    const panSpeed = 1.45;
    if (keysHeld["KeyA"] || keysHeld["ArrowLeft"]) panOffset.x -= panSpeed * dt;
    if (keysHeld["KeyD"] || keysHeld["ArrowRight"])
      panOffset.x += panSpeed * dt;
    if (keysHeld["KeyW"] || keysHeld["ArrowUp"]) panOffset.y += panSpeed * dt;
    if (keysHeld["KeyS"] || keysHeld["ArrowDown"]) panOffset.y -= panSpeed * dt;
    panOffset.x = THREE.MathUtils.clamp(panOffset.x, -0.85, 0.85);
    panOffset.y = THREE.MathUtils.clamp(panOffset.y, -0.65, 0.65);
  }

  gameScene.raycastGround(mouseNDC);
  gameScene.update(
    dt,
    mouseNDC,
    panOffset,
    state.isZooming,
    state.tool,
    state.isReloading,
    state.reloadProgress,
  );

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

    // 1. 狙撃銃のクールダウン＆リロード進行（カーソル円形ゲージで表示）
    if (state.fireCooldown > 0) {
      state.fireCooldown = Math.max(0, state.fireCooldown - dt);
    }
    if (state.isReloading) {
      state.reloadTimer -= dt;
      state.reloadProgress =
        1 - Math.max(0, state.reloadTimer) / CONFIG.RIFLE_RELOAD_TIME;
      if (state.reloadTimer <= 0) {
        state.isReloading = false;
        state.reloadProgress = 0;
        state.bullets = CONFIG.RIFLE_MAG_SIZE;
      }
    }
    hud.updateReloadCursor(
      mouseClient.x,
      mouseClient.y,
      state.isReloading,
      state.reloadProgress,
    );

    // 2. 落下物ストックのリチャージ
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

    // 3. 小石ストックのリチャージ
    if (state.pebbles < CONFIG.MAX_PEBBLES) {
      state.pebbleTimer += dt;
      state.pebbleChargeRatio = Math.min(
        1,
        state.pebbleTimer / CONFIG.PEBBLE_RECHARGE_TIME,
      );
      if (state.pebbleTimer >= CONFIG.PEBBLE_RECHARGE_TIME) {
        state.pebbles += 1;
        state.pebbleTimer = 0;
        state.pebbleChargeRatio = 0;
      }
    } else {
      state.pebbleTimer = 0;
      state.pebbleChargeRatio = 0;
    }

    // 4. 閃光弾クールダウン
    if (state.flashCooldown > 0) {
      state.flashCooldown = Math.max(0, state.flashCooldown - dt);
    }

    // 5. 突発イベント（停電＆通行ラッシュ）
    if (!state.blackoutTriggered && state.timeLeft <= 46) {
      state.blackoutTriggered = true;
      state.blackoutActive = true;
      state.blackoutTimer = 7.5;
      gameScene.setBlackout(true);
      triggerSquareWarning({
        header: "⚡ POWER OUTAGE // BLACKOUT",
        icon: "⚡",
        title: "街灯電力喪失（停電）",
        body: "視界が暗転した！[SPACE]サーモレンズと[4]閃光弾で暗闇の異変を炙り出せ！",
        tone: "amber",
        duration: 2500,
      });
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

    // 6. サーモレンズ管理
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

    // 7. スポーン制御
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

    traps.update(dt);
    pedestrians.update(dt, state.thermoActive, {
      onAnomalyEscaped: () => {
        state.escaped += 1;
        state.combo = 0;
      },
      onCrawlerTransformed: () => {
        showTemporaryGuide(
          "！ 異常変異：四つん這いで高速移動する個体が現れた ➔ [1]狙撃銃か[4]閃光弾で止めろ！",
          "alert",
          3.4,
        );
      },
      onInfection: () => {
        triggerSquareWarning({
          header: "☣ BIO-MIMIC INFECTION",
          icon: "☣",
          title: "接触感染が発生！",
          body: "擬態者が一般人に接触して異変へすり替えた！増殖する前に排除せよ！",
          tone: "red",
          duration: 2400,
        });
      },
      onWindowBreached: () => {
        sound.playGlassShatter();
        gameScene.triggerShake(1.4, 0.55);
        glassCrack.classList.remove("hidden");
        endShift("BREACHED");
      },
    });

    // 8. 行動ガイドの優先度更新
    const climberTarget = pedestrians.getActiveClimberTarget();
    gameScene.setClimberTarget(climberTarget);

    if (climberTarget) {
      terrorVignette.style.opacity = String(
        0.55 + Math.sin(now * 0.015) * 0.35,
      );
      hud.setActionGuide(
        "⚠ 緊急：視線に気づかれた！赤熱発光する個体を【狙撃銃 [1]】か【閃光弾 [4]】で撃ち抜け！",
        "warn",
      );
    } else {
      terrorVignette.style.opacity = "0";
      if (state.tempGuideTimer > 0) {
        state.tempGuideTimer -= dt;
        hud.setActionGuide(state.tempGuideText, state.tempGuideLevel);
      } else if (state.blackoutActive) {
        hud.setActionGuide(
          "⚡ 停電発生中！[SPACE]サーモレンズや[4]閃光弾で暗闇の異変を見抜け！",
          "alert",
        );
      } else if (state.thermoActive && pedestrians.hasColdAnomalyVisible()) {
        hud.setActionGuide(
          "❄ サーモ検知：青く光る無体温の個体がいる ➔【狙撃銃 [1]】で頭部を撃ち抜け！",
          "info",
        );
      } else {
        hud.setActionGuide(
          "観察中：歩き方・影・体温・接触行動に違和感のある個体を排除せよ",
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
