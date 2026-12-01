import * as THREE from "three";
import { CONFIG } from "./config.js";
import { pickRandomAnomaly } from "./anomalies.js";

export class PedestrianManager {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.list = [];
  }

  spawn(forceAnomaly = null) {
    const isAnomaly =
      forceAnomaly !== null
        ? forceAnomaly
        : Math.random() < CONFIG.ANOMALY_RATIO;
    const anomaly = isAnomaly ? pickRandomAnomaly() : null;

    const group = new THREE.Group();
    group.scale.setScalar(CONFIG.PERSON_SCALE);

    const coatColors = [0xe2e8f0, 0xcbd5e1, 0xf1f5f9, 0x94a3b8, 0xdbeafe];
    const baseColor = coatColors[Math.floor(Math.random() * coatColors.length)];

    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.55,
      emissive: 0x000000,
    });

    const castShadow = anomaly ? anomaly.hasShadow : true;

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.23, 0.82, 10),
      mat,
    );
    torso.position.y = 1.05;
    torso.castShadow = castShadow;
    group.add(torso);

    const headPivot = new THREE.Group();
    headPivot.position.y = 1.62;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), mat);
    head.scale.set(0.92, 1.08, 0.96);
    head.castShadow = castShadow;

    const faceShadow = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.06, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x1e293b }),
    );
    faceShadow.position.set(0, 0.02, 0.16);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const leftEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 6, 6),
      eyeMat,
    );
    leftEye.position.set(-0.06, 0.02, 0.18);
    const rightEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 6, 6),
      eyeMat,
    );
    rightEye.position.set(0.06, 0.02, 0.18);
    const eyesGroup = new THREE.Group();
    eyesGroup.add(leftEye, rightEye);
    eyesGroup.visible = false;

    headPivot.add(head, faceShadow, eyesGroup);
    if (anomaly && anomaly.headBackward) {
      headPivot.rotation.y = Math.PI;
    }
    group.add(headPivot);

    const limbGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.68, 8);
    const leftLeg = new THREE.Mesh(limbGeo, mat);
    leftLeg.position.set(-0.11, 0.34, 0);
    leftLeg.castShadow = castShadow;

    const rightLeg = new THREE.Mesh(limbGeo, mat);
    rightLeg.position.set(0.11, 0.34, 0);
    rightLeg.castShadow = castShadow;

    const leftArm = new THREE.Mesh(limbGeo, mat);
    leftArm.position.set(-0.26, 1.05, 0);
    leftArm.castShadow = castShadow;

    const rightArm = new THREE.Mesh(limbGeo, mat);
    rightArm.position.set(0.26, 1.05, 0);
    rightArm.castShadow = castShadow;

    group.add(leftLeg, rightLeg, leftArm, rightArm);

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
    group.position.copy(route.start);
    group.rotation.y = Math.atan2(route.dir.x, route.dir.z);

    this.scene.add(group);

    this.list.push({
      group,
      mat,
      baseColor,
      torso,
      headPivot,
      eyesGroup,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      isAnomaly,
      anomaly,
      dir: route.dir.clone(),
      baseSpeed: 2.0 + Math.random() * 0.85,
      walkPhase: Math.random() * Math.PI * 2,
      lifeTime: 0,
      pauseTimer: 0,
      panicTimer: 0,
      twitchTimer: 1.2 + Math.random() * 2.0,
      isCrawling: false,
      climbState: "NONE",
      climbTimer: 0,
      climbTargetX: 0,
    });
  }

  setThermoMode(enabled) {
    for (const p of this.list) {
      if (!enabled) {
        p.mat.color.setHex(p.baseColor);
        p.mat.emissive.setHex(0x000000);
        continue;
      }

      if (p.isAnomaly && p.anomaly.coldThermo) {
        p.mat.color.setHex(0x0284c7);
        p.mat.emissive.setHex(0x0055aa);
      } else {
        p.mat.color.setHex(0xf97316);
        p.mat.emissive.setHex(0x9a3412);
      }
    }
  }

  hasColdAnomalyVisible() {
    return this.list.some((p) => p.isAnomaly && p.anomaly.coldThermo);
  }

  _awakenClimber(p, onGazeDetected) {
    if (p.climbState !== "NONE") return;
    p.climbState = "GAZING";
    p.climbTimer = 1.6;
    p.climbTargetX = THREE.MathUtils.clamp(p.group.position.x, -16, 16);
    p.eyesGroup.visible = true;

    const toCamX = CONFIG.CAMERA_POS.x - p.group.position.x;
    const toCamZ = CONFIG.CAMERA_POS.z - p.group.position.z;
    p.group.rotation.y = Math.atan2(toCamX, toCamZ);
    p.headPivot.rotation.x = -0.65;

    if (onGazeDetected) onGazeDetected();
  }

  reactToPebble(point, callbacks = {}) {
    const { onGazeDetected, onDeafDetected } = callbacks;
    let foundDeaf = false;

    for (const p of this.list) {
      if (p.climbState !== "NONE") continue;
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

      p.pauseTimer = 1.4;
      const dx = point.x - p.group.position.x;
      const dz = point.z - p.group.position.z;
      p.group.rotation.y = Math.atan2(dx, dz);
    }

    if (foundDeaf && onDeafDetected) {
      onDeafDetected();
    }
  }

  triggerPanic(point, onGazeDetected) {
    for (const p of this.list) {
      if (p.climbState !== "NONE") continue;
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
          this.effects.spawnShatter(p.group.position, true);
        } else {
          civiliansHit.push(p);
          this.effects.spawnShatter(p.group.position, false);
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
    const { onAnomalyEscaped, onWindowBreached, onCrawlerTransformed } =
      callbacks;

    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.lifeTime += dt;

      if (p.climbState === "GAZING") {
        p.climbTimer -= dt;
        p.headPivot.rotation.z = (Math.random() - 0.5) * 0.25;
        if (p.climbTimer <= 0) {
          p.climbState = "RUSH_WALL";
          p.headPivot.rotation.z = 0;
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
          p.group.rotation.set(-Math.PI / 2, 0, 0);
          p.headPivot.rotation.x = -0.9;
        } else {
          toWall.normalize();
          p.group.position.addScaledVector(toWall, 6.5 * dt);
          p.group.rotation.y = Math.atan2(toWall.x, toWall.z);
          p.walkPhase += dt * 24;
          const swing = Math.sin(p.walkPhase) * 0.85;
          p.leftLeg.rotation.x = swing;
          p.rightLeg.rotation.x = -swing;
          p.leftArm.rotation.x = -swing;
          p.rightArm.rotation.x = swing;
        }
        continue;
      }

      if (p.climbState === "CLIMBING") {
        p.group.position.y += 3.0 * dt;
        p.walkPhase += dt * 32;
        const scurry = Math.sin(p.walkPhase) * 0.75;
        p.leftLeg.rotation.x = scurry;
        p.rightLeg.rotation.x = -scurry;
        p.leftArm.rotation.x = -scurry;
        p.rightArm.rotation.x = scurry;
        p.group.position.x =
          p.climbTargetX + Math.sin(p.walkPhase * 0.5) * 0.08;

        if (p.group.position.y >= CONFIG.BREACH_HEIGHT) {
          this._removeAt(i);
          if (onWindowBreached) onWindowBreached();
          return;
        }
        continue;
      }

      // 四つん這い変異（発生時にプレイヤーへ通知）
      if (
        p.isAnomaly &&
        p.anomaly.crawler &&
        !p.isCrawling &&
        p.lifeTime > 3.5
      ) {
        p.isCrawling = true;
        p.torso.rotation.x = Math.PI / 2.2;
        p.torso.position.y = 0.42;
        p.headPivot.position.set(0, 0.52, 0.48);
        p.headPivot.rotation.x = -0.35;
        if (onCrawlerTransformed) onCrawlerTransformed();
      }

      if (p.pauseTimer > 0) {
        p.pauseTimer -= dt;
        if (p.pauseTimer <= 0) {
          p.group.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        }
        continue;
      }

      let speed = p.baseSpeed;
      if (p.isCrawling) speed *= 2.1;
      if (p.panicTimer > 0) {
        p.panicTimer -= dt;
        speed *= 2.3;
      }

      p.group.position.addScaledVector(p.dir, speed * dt);

      if (p.isAnomaly && p.anomaly.twitching) {
        p.twitchTimer -= dt;
        if (p.twitchTimer <= 0) {
          p.headPivot.rotation.z = (Math.random() > 0.5 ? 1 : -1) * 0.65;
          p.torso.rotation.z = (Math.random() > 0.5 ? 1 : -1) * 0.25;
          if (p.twitchTimer < -0.14) {
            p.headPivot.rotation.z = 0;
            p.torso.rotation.z = 0;
            p.twitchTimer = 1.4 + Math.random() * 2.2;
          }
        }
      }

      if (!(p.isAnomaly && p.anomaly.noLimbSwing)) {
        p.walkPhase += dt * speed * (p.isCrawling ? 9.5 : 5.4);
        const swing = Math.sin(p.walkPhase) * (p.isCrawling ? 0.85 : 0.55);
        p.leftLeg.rotation.x = swing;
        p.rightLeg.rotation.x = -swing;
        p.leftArm.rotation.x = -swing * 0.8;
        p.rightArm.rotation.x = swing * 0.8;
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
    p.mat.dispose();
    this.list.splice(index, 1);
  }

  reset() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      this._removeAt(i);
    }
  }
}
