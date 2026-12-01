import * as THREE from "three";
import { CONFIG } from "./config.js";
import { pickRandomAnomaly } from "./anomalies.js";

export class PedestrianManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.list = [];

    this.shoeMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
    });
    this.faceShadowMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  }

  _buildHumanoidRig(coatColor, pantsColor, castShadow, anomaly) {
    const group = new THREE.Group();
    group.scale.setScalar(CONFIG.PERSON_SCALE);

    const coatMat = new THREE.MeshStandardMaterial({
      color: coatColor,
      roughness: 0.62,
      emissive: 0x000000,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.75,
      emissive: 0x000000,
    });

    const bodyRoot = new THREE.Group();
    bodyRoot.position.y = 0.86;
    group.add(bodyRoot);

    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.21, 0.28, 12),
      coatMat,
    );
    pelvis.position.y = 0.04;
    pelvis.scale.set(1.05, 1.0, 0.82);
    pelvis.castShadow = castShadow;
    bodyRoot.add(pelvis);

    const chestPivot = new THREE.Group();
    chestPivot.position.y = 0.16;
    bodyRoot.add(chestPivot);

    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.16, 0.48, 12),
      coatMat,
    );
    chest.position.y = 0.24;
    chest.scale.set(1.12, 1.0, 0.78);
    chest.castShadow = castShadow;
    chestPivot.add(chest);

    const neckPivot = new THREE.Group();
    neckPivot.position.y = 0.49;
    chestPivot.add(neckPivot);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.072, 0.11, 10),
      coatMat,
    );
    neck.position.y = 0.04;
    neck.castShadow = castShadow;
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.17;
    neckPivot.add(headPivot);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 14, 14),
      coatMat,
    );
    head.scale.set(0.92, 1.12, 0.98);
    head.castShadow = castShadow;

    const faceShadow = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.048, 0.05),
      this.faceShadowMat,
    );
    faceShadow.position.set(0, 0.015, 0.14);

    const leftEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 6, 6),
      this.eyeMat,
    );
    leftEye.position.set(-0.052, 0.015, 0.16);
    const rightEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 6, 6),
      this.eyeMat,
    );
    rightEye.position.set(0.052, 0.015, 0.16);
    const eyesGroup = new THREE.Group();
    eyesGroup.add(leftEye, rightEye);
    eyesGroup.visible = false;

    headPivot.add(head, faceShadow, eyesGroup);
    if (anomaly && anomaly.headBackward) {
      headPivot.rotation.y = Math.PI;
    }

    const createArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.24, 0.43, 0);
      chestPivot.add(shoulder);

      const upperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.05, 0.3, 8),
        coatMat,
      );
      upperArm.position.y = -0.14;
      upperArm.castShadow = castShadow;
      shoulder.add(upperArm);

      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);

      const foreArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.038, 0.3, 8),
        coatMat,
      );
      foreArm.position.y = -0.14;
      foreArm.castShadow = castShadow;
      elbow.add(foreArm);

      return { shoulder, elbow, upperArm, foreArm };
    };

    const leftArm = createArm(1);
    const rightArm = createArm(-1);

    const createLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, -0.02, 0);
      bodyRoot.add(hip);

      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.074, 0.062, 0.42, 8),
        pantsMat,
      );
      thigh.position.y = -0.2;
      thigh.castShadow = castShadow;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.41;
      hip.add(knee);

      const shin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.046, 0.41, 8),
        pantsMat,
      );
      shin.position.y = -0.2;
      shin.castShadow = castShadow;
      knee.add(shin);

      const shoe = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.06, 0.19),
        this.shoeMat,
      );
      shoe.position.set(0, -0.41, 0.035);
      shoe.castShadow = castShadow;
      knee.add(shoe);

      return { hip, knee, thigh, shin };
    };

    const leftLeg = createLeg(1);
    const rightLeg = createLeg(-1);

    // FPS射撃判定用のメッシュリスト（頭部を最優先）
    const hitMeshes = [
      head,
      chest,
      pelvis,
      leftArm.upperArm,
      rightArm.upperArm,
      leftLeg.thigh,
      rightLeg.thigh,
    ];

    return {
      group,
      coatMat,
      pantsMat,
      bodyRoot,
      chestPivot,
      neckPivot,
      headPivot,
      headMesh: head,
      eyesGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      hitMeshes,
    };
  }

  spawn(forceAnomaly = null, anomalyRatioOverride = null) {
    const ratio =
      anomalyRatioOverride !== null
        ? anomalyRatioOverride
        : CONFIG.ANOMALY_RATIO;
    const isAnomaly =
      forceAnomaly !== null ? forceAnomaly : Math.random() < ratio;
    const anomaly = isAnomaly ? pickRandomAnomaly() : null;

    const outfits = [
      { coat: 0xe2e8f0, pants: 0x334155 },
      { coat: 0xcbd5e1, pants: 0x1e293b },
      { coat: 0xd6d3d1, pants: 0x292524 },
      { coat: 0x94a3b8, pants: 0x1e293b },
      { coat: 0xdbeafe, pants: 0x334155 },
    ];
    const outfit = outfits[Math.floor(Math.random() * outfits.length)];
    const castShadow = anomaly ? anomaly.hasShadow : true;

    const rig = this._buildHumanoidRig(
      outfit.coat,
      outfit.pants,
      castShadow,
      anomaly,
    );

    const routes = [
      {
        start: new THREE.Vector3(-36, 0.24, -8.2),
        dir: new THREE.Vector3(1, 0, 0),
      },
      {
        start: new THREE.Vector3(36, 0.24, -9.5),
        dir: new THREE.Vector3(-1, 0, 0),
      },
      {
        start: new THREE.Vector3(-36, 0.24, 8.2),
        dir: new THREE.Vector3(1, 0, 0),
      },
      {
        start: new THREE.Vector3(36, 0.24, 9.5),
        dir: new THREE.Vector3(-1, 0, 0),
      },
      {
        start: new THREE.Vector3(-20, 0.24, -10.5),
        dir: new THREE.Vector3(0, 0, 1),
      },
      {
        start: new THREE.Vector3(0, 0.24, 10.5),
        dir: new THREE.Vector3(0, 0, -1),
      },
      {
        start: new THREE.Vector3(20, 0.24, -10.5),
        dir: new THREE.Vector3(0, 0, 1),
      },
    ];
    const route = routes[Math.floor(Math.random() * routes.length)];
    rig.group.position.copy(route.start);
    rig.group.rotation.y = Math.atan2(route.dir.x, route.dir.z);

    this.scene.add(rig.group);

    const naturalPitch = 0.04 + Math.random() * 0.07;
    const naturalNeckTilt = (Math.random() - 0.5) * 0.08;

    const ped = {
      ...rig,
      coatColor: outfit.coat,
      pantsColor: outfit.pants,
      naturalPitch,
      naturalNeckTilt,
      isAnomaly,
      anomaly,
      hp: 2,
      dir: route.dir.clone(),
      baseSpeed: 1.95 + Math.random() * 0.8,
      walkPhase: Math.random() * Math.PI * 2,
      lifeTime: 0,
      pauseTimer: 0,
      panicTimer: 0,
      stunTimer: 0,
      exposed: false,
      twitchTimer: 1.1 + Math.random() * 2.0,
      twitchSide: 1,
      isCrawling: false,
      climbState: "NONE",
      climbTimer: 0,
      climbTargetX: 0,
      infectCooldown: 2.0,
    };

    // レイキャスト逆引き用の参照をメッシュに紐付け
    rig.hitMeshes.forEach((m) => {
      m.userData = {
        ped,
        part: m === rig.headMesh ? "HEAD" : "BODY",
      };
    });

    this.list.push(ped);
  }

  getShootableMeshes() {
    const meshes = [];
    for (const p of this.list) {
      for (const m of p.hitMeshes) {
        meshes.push(m);
      }
    }
    return meshes;
  }

  // FPS銃撃の着弾判定（頭部一撃即死 / 胴体2発・1発目で正体暴露＆ひるみ）
  hitByBullet(ped, part) {
    const idx = this.list.indexOf(ped);
    if (idx === -1) return { result: "NONE" };

    const isHeadshot = part === "HEAD";

    // 一般人に誤射した場合
    if (!ped.isAnomaly) {
      this.effects.spawnShatter(ped.group.position, false, isHeadshot);
      this.effects.spawnPaintSplat(ped.group.position);
      this._removeAt(idx);
      return { result: "CIVILIAN" };
    }

    // 異変に命中した場合
    const damage = isHeadshot || ped.exposed ? 2 : 1;
    ped.hp -= damage;

    if (ped.hp <= 0) {
      const anomaly = ped.anomaly;
      this.effects.spawnShatter(ped.group.position, true, isHeadshot);
      this._removeAt(idx);
      return {
        result: "KILLED",
        isHeadshot,
        anomaly,
      };
    }

    // 胴体に1発目命中：正体を露呈させてひるませ、壁登りも中断
    ped.exposed = true;
    ped.eyesGroup.visible = true;
    ped.stunTimer = 1.6;
    if (ped.climbState !== "NONE") {
      ped.climbState = "NONE";
      ped.group.position.y = 0.24;
      ped.group.position.z = Math.min(
        ped.group.position.z,
        CONFIG.WALL_Z - 1.2,
      );
      ped.group.rotation.set(0, Math.atan2(ped.dir.x, ped.dir.z), 0);
    }
    this._resetPose(ped);
    ped.chestPivot.rotation.x = -0.32;
    ped.neckPivot.rotation.z = 0.42;

    return {
      result: "STAGGERED",
      anomaly: ped.anomaly,
    };
  }

  _infectCivilian(victim, onInfection) {
    const newAnomaly = pickRandomAnomaly(true);
    victim.isAnomaly = true;
    victim.anomaly = newAnomaly;
    victim.pauseTimer = 0.55;
    victim.eyesGroup.visible = true;

    if (newAnomaly.headBackward) {
      victim.headPivot.rotation.y = Math.PI;
    }
    if (!newAnomaly.hasShadow) {
      victim.group.traverse((obj) => {
        if (obj.isMesh) obj.castShadow = false;
      });
    }

    this.effects.spawnPebbleRipple(victim.group.position);
    if (onInfection) onInfection(newAnomaly);
  }

  setThermoMode(enabled) {
    for (const p of this.list) {
      if (!enabled) {
        if (p.exposed && p.isAnomaly) {
          p.coatMat.color.setHex(0xf43f5e);
          p.coatMat.emissive.setHex(0x881337);
          p.pantsMat.color.setHex(0x4c0519);
          p.pantsMat.emissive.setHex(0x4c0519);
        } else {
          p.coatMat.color.setHex(p.coatColor);
          p.coatMat.emissive.setHex(0x000000);
          p.pantsMat.color.setHex(p.pantsColor);
          p.pantsMat.emissive.setHex(0x000000);
        }
        continue;
      }

      if (p.isAnomaly && p.anomaly.coldThermo) {
        p.coatMat.color.setHex(0x0284c7);
        p.coatMat.emissive.setHex(0x0055aa);
        p.pantsMat.color.setHex(0x0369a1);
        p.pantsMat.emissive.setHex(0x004488);
      } else {
        p.coatMat.color.setHex(0xf97316);
        p.coatMat.emissive.setHex(0x9a3412);
        p.pantsMat.color.setHex(0xea580c);
        p.pantsMat.emissive.setHex(0x7c2d12);
      }
    }
  }

  hasColdAnomalyVisible() {
    return this.list.some((p) => p.isAnomaly && p.anomaly.coldThermo);
  }

  _resetPose(p) {
    p.bodyRoot.position.set(0, 0.86, 0);
    p.bodyRoot.rotation.set(0, 0, 0);
    p.chestPivot.rotation.set(p.naturalPitch, 0, 0);
    p.neckPivot.rotation.set(-p.naturalPitch * 0.7, 0, p.naturalNeckTilt);
    p.headPivot.rotation.set(
      0,
      p.isAnomaly && p.anomaly.headBackward ? Math.PI : 0,
      0,
    );
    p.leftArm.shoulder.rotation.set(0, 0, 0.05);
    p.rightArm.shoulder.rotation.set(0, 0, -0.05);
    p.leftArm.elbow.rotation.set(-0.18, 0, 0);
    p.rightArm.elbow.rotation.set(-0.18, 0, 0);
    p.leftLeg.hip.rotation.set(0, 0, 0);
    p.rightLeg.hip.rotation.set(0, 0, 0);
    p.leftLeg.knee.rotation.set(0.04, 0, 0);
    p.rightLeg.knee.rotation.set(0.04, 0, 0);
  }

  _applyHumanWalk(p, phase, speedRatio) {
    const stride = Math.min(1.35, 0.85 + speedRatio * 0.25);

    const bounce = -Math.abs(Math.sin(phase)) * 0.055 * stride;
    const swayX = Math.sin(phase) * 0.036;
    p.bodyRoot.position.y = 0.86 + bounce;
    p.bodyRoot.position.x = swayX;
    p.bodyRoot.rotation.z = Math.sin(phase) * 0.035;

    const forwardLean = p.naturalPitch + speedRatio * 0.04;
    p.chestPivot.rotation.x = forwardLean + Math.abs(Math.cos(phase)) * 0.025;
    p.chestPivot.rotation.y = -Math.sin(phase) * 0.095 * stride;

    p.neckPivot.rotation.x = -forwardLean * 0.75 + Math.cos(phase * 2) * 0.02;
    p.neckPivot.rotation.y = Math.sin(phase) * 0.04;
    p.neckPivot.rotation.z = p.naturalNeckTilt - Math.sin(phase) * 0.03;

    const leftSwing = Math.sin(phase);
    const rightSwing = -leftSwing;

    p.leftLeg.hip.rotation.x = -leftSwing * 0.52 * stride;
    p.rightLeg.hip.rotation.x = -rightSwing * 0.52 * stride;

    p.leftLeg.knee.rotation.x =
      Math.max(0, Math.cos(phase)) * 0.68 * stride + 0.06;
    p.rightLeg.knee.rotation.x =
      Math.max(0, -Math.cos(phase)) * 0.68 * stride + 0.06;

    const leftArmSwing = leftSwing * 0.42 * stride;
    const rightArmSwing = rightSwing * 0.42 * stride;

    p.leftArm.shoulder.rotation.x = leftArmSwing;
    p.rightArm.shoulder.rotation.x = rightArmSwing;
    p.leftArm.shoulder.rotation.z = 0.05 + Math.abs(leftSwing) * 0.03;
    p.rightArm.shoulder.rotation.z = -0.05 - Math.abs(rightSwing) * 0.03;

    p.leftArm.elbow.rotation.x = -0.22 - Math.max(0, -leftArmSwing) * 0.75;
    p.rightArm.elbow.rotation.x = -0.22 - Math.max(0, -rightArmSwing) * 0.75;
  }

  _applySpiderCrawl(p, phase) {
    p.bodyRoot.position.y = 0.34 + Math.abs(Math.sin(phase)) * 0.04;
    p.bodyRoot.position.x = Math.sin(phase) * 0.05;
    p.bodyRoot.rotation.x = Math.PI / 2.15;
    p.bodyRoot.rotation.z = Math.sin(phase) * 0.08;

    p.chestPivot.rotation.set(0.08, Math.sin(phase) * 0.14, 0);
    p.neckPivot.rotation.set(-0.95, 0, Math.sin(phase * 0.5) * 0.12);
    p.headPivot.rotation.set(-0.25, 0, 0);

    const s = Math.sin(phase);
    const c = Math.cos(phase);

    p.leftArm.shoulder.rotation.set(-1.35 + s * 0.55, 0, 0.38);
    p.rightArm.shoulder.rotation.set(-1.35 - s * 0.55, 0, -0.38);
    p.leftArm.elbow.rotation.set(-0.65 - Math.max(0, c) * 0.45, 0, 0);
    p.rightArm.elbow.rotation.set(-0.65 - Math.max(0, -c) * 0.45, 0, 0);

    p.leftLeg.hip.rotation.set(-1.15 - s * 0.5, 0, 0.32);
    p.rightLeg.hip.rotation.set(-1.15 + s * 0.5, 0, -0.32);
    p.leftLeg.knee.rotation.set(1.45 - Math.max(0, -c) * 0.5, 0, 0);
    p.rightLeg.knee.rotation.set(1.45 - Math.max(0, c) * 0.5, 0, 0);
  }

  _awakenClimber(p, onGazeDetected) {
    if (p.climbState !== "NONE" || p.stunTimer > 0) return;
    p.climbState = "GAZING";
    p.climbTimer = 1.6;
    p.climbTargetX = THREE.MathUtils.clamp(p.group.position.x, -16, 16);
    p.eyesGroup.visible = true;

    this._resetPose(p);
    const toCamX = CONFIG.CAMERA_POS.x - p.group.position.x;
    const toCamZ = CONFIG.CAMERA_POS.z - p.group.position.z;
    p.group.rotation.y = Math.atan2(toCamX, toCamZ);

    p.chestPivot.rotation.x = -0.12;
    p.neckPivot.rotation.set(-0.55, 0, 0.34);
    p.headPivot.rotation.set(-0.25, 0, 0.18);

    if (onGazeDetected) onGazeDetected();
  }

  reactToFlashbang(point) {
    let exposedCount = 0;
    let climberStopped = false;

    for (const p of this.list) {
      const dx = p.group.position.x - point.x;
      const dz = p.group.position.z - point.z;
      const horizDist = Math.hypot(dx, dz);
      if (horizDist > CONFIG.FLASH_RADIUS) continue;

      if (p.isAnomaly) {
        exposedCount += 1;
        p.exposed = true;
        p.stunTimer = CONFIG.FLASH_STUN_DURATION;
        p.eyesGroup.visible = true;

        if (p.climbState !== "NONE") {
          climberStopped = true;
          p.climbState = "NONE";
          p.group.position.y = 0.24;
          p.group.position.z = Math.min(
            p.group.position.z,
            CONFIG.WALL_Z - 1.2,
          );
          p.group.rotation.set(0, Math.atan2(p.dir.x, p.dir.z), 0);
        }

        this._resetPose(p);
        p.isCrawling = false;
        p.chestPivot.rotation.x = -0.22;
        p.neckPivot.rotation.set(-0.35, 0, 0.35);
        p.leftArm.shoulder.rotation.set(-1.1, 0, 0.45);
        p.rightArm.shoulder.rotation.set(-1.1, 0, -0.45);
        p.leftArm.elbow.rotation.x = -1.25;
        p.rightArm.elbow.rotation.x = -1.25;
      } else {
        p.pauseTimer = Math.max(p.pauseTimer, 1.2);
        this._resetPose(p);
        p.leftArm.shoulder.rotation.set(-1.25, 0, 0.25);
        p.leftArm.elbow.rotation.x = -1.4;
      }
    }

    return { exposedCount, climberStopped };
  }

  reactToPebble(point, callbacks = {}) {
    const { onGazeDetected, onDeafDetected } = callbacks;
    let foundDeaf = false;

    for (const p of this.list) {
      if (p.climbState !== "NONE" || p.stunTimer > 0) continue;
      const dist = p.group.position.distanceTo(point);
      if (dist > CONFIG.PEBBLE_RADIUS) continue;

      if (p.isAnomaly && p.anomaly.ignorePebble) {
        foundDeaf = true;
        continue;
      }

      if (p.isAnomaly && p.anomaly.climber) {
        this._awakenClimber(p, onGazeDetected);
        continue;
      }

      p.pauseTimer = 1.45;
      this._resetPose(p);
      const dx = point.x - p.group.position.x;
      const dz = point.z - p.group.position.z;
      p.group.rotation.y = Math.atan2(dx, dz);
      p.neckPivot.rotation.set(0.18, 0, (Math.random() - 0.5) * 0.14);
    }

    if (foundDeaf && onDeafDetected) {
      onDeafDetected();
    }
  }

  triggerPanic(point, onGazeDetected) {
    for (const p of this.list) {
      if (p.climbState !== "NONE" || p.stunTimer > 0) continue;
      const dist = p.group.position.distanceTo(point);
      if (dist > CONFIG.PANIC_RADIUS) continue;
      if (p.isAnomaly && p.anomaly.ignorePebble) continue;

      if (p.isAnomaly && p.anomaly.climber) {
        this._awakenClimber(p, onGazeDetected);
        continue;
      }

      const away = new THREE.Vector3().subVectors(p.group.position, point);
      away.y = 0;
      if (away.lengthSq() > 0.001) {
        away.normalize();
        p.dir.copy(away);
        p.group.rotation.y = Math.atan2(away.x, away.z);
        p.panicTimer = 2.8;
        p.pauseTimer = 0;
      }
    }
  }

  checkImpact(point) {
    const anomaliesHit = [];
    const civiliansHit = [];

    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const dx = p.group.position.x - point.x;
      const dz = p.group.position.z - point.z;
      const horizDist = Math.hypot(dx, dz);

      if (horizDist <= CONFIG.TRAP_RADIUS && p.group.position.y < 10) {
        if (p.isAnomaly) {
          anomaliesHit.push(p.anomaly);
          this.effects.spawnShatter(p.group.position, true, false);
        } else {
          civiliansHit.push(p);
          this.effects.spawnShatter(p.group.position, false, false);
          this.effects.spawnPaintSplat(p.group.position);
        }
        this._removeAt(i);
      }
    }

    return { anomaliesHit, civiliansHit };
  }

  getActiveClimberTarget() {
    const climber = this.list.find((p) => p.climbState !== "NONE");
    if (!climber) return null;
    if (climber.climbState === "GAZING") {
      return {
        x: climber.group.position.x,
        z: climber.group.position.z,
        state: "GAZING",
      };
    }
    return {
      x: climber.climbTargetX,
      z: CONFIG.WALL_Z - 0.5,
      state: climber.climbState,
    };
  }

  update(dt, thermoEnabled, callbacks = {}) {
    const {
      onAnomalyEscaped,
      onWindowBreached,
      onCrawlerTransformed,
      onInfection,
    } = callbacks;

    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.lifeTime += dt;

      if (p.stunTimer > 0) {
        p.stunTimer -= dt;
        p.bodyRoot.position.x = (Math.random() - 0.5) * 0.08;
        p.neckPivot.rotation.z = 0.35 + (Math.random() - 0.5) * 0.25;
        if (p.stunTimer <= 0) {
          this._resetPose(p);
          p.group.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        }
        continue;
      }

      if (p.climbState === "GAZING") {
        p.climbTimer -= dt;
        p.neckPivot.rotation.z = 0.34 + (Math.random() - 0.5) * 0.18;
        p.headPivot.rotation.y = (Math.random() - 0.5) * 0.14;
        if (p.climbTimer <= 0) {
          p.climbState = "RUSH_WALL";
          this._resetPose(p);
        }
        continue;
      }

      if (p.climbState === "RUSH_WALL") {
        const targetZ = CONFIG.WALL_Z - 0.45;
        const toWall = new THREE.Vector3(
          p.climbTargetX - p.group.position.x,
          0,
          targetZ - p.group.position.z,
        );

        if (toWall.length() < 0.45) {
          p.climbState = "CLIMBING";
          this._resetPose(p);
          p.group.rotation.set(-Math.PI / 2, 0, 0);
          p.neckPivot.rotation.x = -0.85;
        } else {
          toWall.normalize();
          p.group.position.addScaledVector(toWall, 6.5 * dt);
          p.group.rotation.y = Math.atan2(toWall.x, toWall.z);
          p.walkPhase += dt * 15;
          this._applyHumanWalk(p, p.walkPhase, 2.2);
          p.chestPivot.rotation.x = 0.35;
        }
        continue;
      }

      if (p.climbState === "CLIMBING") {
        p.group.position.y += 3.0 * dt;
        p.walkPhase += dt * 22;
        const s = Math.sin(p.walkPhase);

        p.leftArm.shoulder.rotation.x = -2.4 + s * 0.65;
        p.rightArm.shoulder.rotation.x = -2.4 - s * 0.65;
        p.leftArm.elbow.rotation.x = -0.7 - Math.max(0, -s) * 0.6;
        p.rightArm.elbow.rotation.x = -0.7 - Math.max(0, s) * 0.6;

        p.leftLeg.hip.rotation.x = -0.65 - s * 0.55;
        p.rightLeg.hip.rotation.x = -0.65 + s * 0.55;
        p.leftLeg.knee.rotation.x = 0.95 + Math.max(0, s) * 0.65;
        p.rightLeg.knee.rotation.x = 0.95 + Math.max(0, -s) * 0.65;

        p.bodyRoot.rotation.z = s * 0.12;
        p.group.position.x = p.climbTargetX + Math.sin(p.walkPhase * 0.5) * 0.1;

        if (p.group.position.y >= CONFIG.BREACH_HEIGHT) {
          this._removeAt(i);
          if (onWindowBreached) onWindowBreached();
          return;
        }
        continue;
      }

      if (p.isAnomaly && p.anomaly.infector) {
        if (p.infectCooldown > 0) {
          p.infectCooldown -= dt;
        } else {
          let nearestCiv = null;
          let minDist = 6.5;
          for (const other of this.list) {
            if (other === p || other.isAnomaly || other.climbState !== "NONE")
              continue;
            const d = p.group.position.distanceTo(other.group.position);
            if (d < minDist) {
              minDist = d;
              nearestCiv = other;
            }
          }

          if (nearestCiv) {
            const seek = new THREE.Vector3().subVectors(
              nearestCiv.group.position,
              p.group.position,
            );
            seek.y = 0;
            if (seek.length() < 0.95) {
              this._infectCivilian(nearestCiv, onInfection);
              p.infectCooldown = 5.0;
            } else {
              seek.normalize();
              p.dir.lerp(seek, Math.min(1, dt * 4.5)).normalize();
              p.group.rotation.y = Math.atan2(p.dir.x, p.dir.z);
            }
          }
        }
      }

      if (
        p.isAnomaly &&
        p.anomaly.crawler &&
        !p.isCrawling &&
        p.lifeTime > 3.5
      ) {
        p.isCrawling = true;
        if (onCrawlerTransformed) onCrawlerTransformed();
      }

      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        p.chestPivot.rotation.x =
          p.naturalPitch + Math.sin(p.lifeTime * 3.2) * 0.025;
        if (p.pauseTimer <= 0) {
          this._resetPose(p);
          p.group.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        }
        continue;
      }

      let speed = p.baseSpeed;
      let speedRatio = 1.0;
      if (p.isCrawling) {
        speed *= 2.15;
        speedRatio = 2.0;
      } else if (p.panicTimer > 0) {
        p.panicTimer -= dt;
        speed *= 2.25;
        speedRatio = 2.0;
      }

      p.group.position.addScaledVector(p.dir, speed * dt);

      if (p.isCrawling) {
        p.walkPhase += dt * speed * 4.8;
        this._applySpiderCrawl(p, p.walkPhase);
      } else if (p.isAnomaly && p.anomaly.noLimbSwing) {
        this._resetPose(p);
      } else {
        p.walkPhase += dt * speed * 2.85;
        this._applyHumanWalk(p, p.walkPhase, speedRatio);
      }

      if (p.isAnomaly && p.anomaly.twitching && !p.isCrawling) {
        p.twitchTimer -= dt;
        if (p.twitchTimer <= 0) {
          const dir = p.twitchSide;
          p.neckPivot.rotation.z = dir * 0.85;
          p.headPivot.rotation.z = dir * 0.25;
          p.chestPivot.rotation.z = -dir * 0.18;

          if (dir > 0) {
            p.leftArm.shoulder.rotation.set(-0.9, 0, 0.75);
            p.leftArm.elbow.rotation.x = -1.45;
          } else {
            p.rightArm.shoulder.rotation.set(-0.9, 0, -0.75);
            p.rightArm.elbow.rotation.x = -1.45;
          }

          if (p.twitchTimer < -0.22) {
            p.twitchTimer = 1.3 + Math.random() * 2.1;
            p.twitchSide = Math.random() > 0.5 ? 1 : -1;
          }
        }
      }

      if (
        Math.abs(p.group.position.x) > 40 ||
        p.group.position.z < -13 ||
        p.group.position.z > 15.5
      ) {
        if (p.isAnomaly && onAnomalyEscaped) {
          onAnomalyEscaped(p.anomaly);
        }
        this._removeAt(i);
      }
    }

    this.setThermoMode(thermoEnabled);
  }

  _removeAt(index) {
    const p = this.list[index];
    this.scene.remove(p.group);
    p.coatMat.dispose();
    p.pantsMat.dispose();
    this.list.splice(index, 1);
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      this._removeAt(i);
    }
  }
}
