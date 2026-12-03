import * as THREE from "three";
import { CONFIG } from "./config.js";

export class TrapManager {
  constructor(scene, sound, onImpact, onPebbleLanded) {
    this.scene = scene;
    this.sound = sound;
    this.onImpact = onImpact;
    this.onPebbleLanded = onPebbleLanded;
    this.activeDrops = [];
    this.activePebbles = [];

    this.unitMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.55,
    });
    this.fanMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    this.pebbleMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x854d0e,
      roughness: 0.4,
    });
  }

  _createACUnitMesh() {
    const group = new THREE.Group();

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.78, 0.52),
      this.unitMat,
    );
    body.castShadow = true;
    group.add(body);

    const grill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.04, 16),
      this.fanMat,
    );
    grill.rotation.x = Math.PI / 2;
    grill.position.set(-0.2, 0, 0.26);
    group.add(grill);

    return group;
  }

  dropAt(targetPoint) {
    const mesh = this._createACUnitMesh();
    const startY = 17.5;
    mesh.position.set(targetPoint.x, startY, targetPoint.z);
    this.scene.add(mesh);

    const ringGeo = new THREE.RingGeometry(0.1, CONFIG.TRAP_RADIUS, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const warningRing = new THREE.Mesh(ringGeo, ringMat);
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.set(targetPoint.x, 0.26, targetPoint.z);
    this.scene.add(warningRing);

    this.sound.playDropWhistle();

    this.activeDrops.push({
      mesh,
      warningRing,
      target: targetPoint.clone(),
      startY,
      elapsed: 0,
      rotSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * 5,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 5,
      ),
    });
  }

  // 窓辺（startPoint）からターゲット地点（targetPoint）へ放物線で小石を投げる
  throwPebbleAt(startPoint, targetPoint) {
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11, 0),
      this.pebbleMat,
    );
    mesh.position.copy(startPoint);
    this.scene.add(mesh);

    // 飛行軌跡のトレイルライン
    const trailPoints = [startPoint.clone(), startPoint.clone()];
    const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPoints);
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.75,
    });
    const trail = new THREE.Line(trailGeo, trailMat);
    this.scene.add(trail);

    this.sound.playPebbleThrow();

    const dist = startPoint.distanceTo(targetPoint);
    const arcHeight = Math.max(2.6, dist * 0.14);

    this.activePebbles.push({
      mesh,
      trail,
      trailHistory: [startPoint.clone()],
      start: startPoint.clone(),
      target: targetPoint.clone(),
      arcHeight,
      elapsed: 0,
      landed: false,
      bounceTimer: 0,
    });
  }

  update(dt) {
    // 1. 落下トラップ更新
    for (let i = this.activeDrops.length - 1; i >= 0; i--) {
      const d = this.activeDrops[i];
      d.elapsed += dt;
      const t = Math.min(1, d.elapsed / CONFIG.TRAP_DELAY);
      const eased = t * t;

      d.mesh.position.y = d.startY * (1 - eased) + 0.35 * eased;
      d.mesh.rotation.x += d.rotSpeed.x * dt;
      d.mesh.rotation.y += d.rotSpeed.y * dt;
      d.mesh.rotation.z += d.rotSpeed.z * dt;

      d.warningRing.scale.setScalar(1 - t * 0.5);
      d.warningRing.material.opacity = 0.25 + t * 0.65;

      if (t >= 1) {
        this.scene.remove(d.mesh);
        this.scene.remove(d.warningRing);
        d.warningRing.geometry.dispose();
        d.warningRing.material.dispose();
        this.activeDrops.splice(i, 1);

        if (this.onImpact) {
          this.onImpact(d.target);
        }
      }
    }

    // 2. 投擲小石の放物線飛行＆着弾バウンド更新
    for (let i = this.activePebbles.length - 1; i >= 0; i--) {
      const pb = this.activePebbles[i];

      if (!pb.landed) {
        pb.elapsed += dt;
        const t = Math.min(1, pb.elapsed / CONFIG.PEBBLE_FLIGHT_TIME);

        // 線形補間 ＋ 放物線アーク
        pb.mesh.position.lerpVectors(pb.start, pb.target, t);
        pb.mesh.position.y += 4 * pb.arcHeight * t * (1 - t);
        pb.mesh.rotation.x += 18 * dt;
        pb.mesh.rotation.z += 14 * dt;

        // 飛行軌跡更新
        pb.trailHistory.push(pb.mesh.position.clone());
        if (pb.trailHistory.length > 10) pb.trailHistory.shift();
        pb.trail.geometry.setFromPoints(pb.trailHistory);

        if (t >= 1) {
          pb.landed = true;
          pb.bounceTimer = 0;
          pb.mesh.position.set(pb.target.x, 0.3, pb.target.z);
          this.scene.remove(pb.trail);
          pb.trail.geometry.dispose();
          pb.trail.material.dispose();
          pb.trail = null;

          // 着弾した瞬間に初めて音・波紋・歩行者の気付きを発動！
          this.sound.playPebbleImpact();
          if (this.onPebbleLanded) {
            this.onPebbleLanded(pb.target);
          }
        }
      } else {
        // 着弾後の小さな跳ね返り＆フェードアウト
        pb.bounceTimer += dt;
        const bt = pb.bounceTimer;
        if (bt < 0.35) {
          const hop =
            Math.abs(Math.sin((bt / 0.35) * Math.PI * 2)) * (0.35 - bt) * 1.4;
          pb.mesh.position.y = 0.3 + hop;
        } else {
          pb.mesh.position.y = 0.3;
        }
        pb.mesh.scale.setScalar(Math.max(0.01, 1 - bt / 0.9));

        if (bt >= 0.9) {
          this.scene.remove(pb.mesh);
          pb.mesh.geometry.dispose();
          this.activePebbles.splice(i, 1);
        }
      }
    }
  }

  reset() {
    for (const d of this.activeDrops) {
      this.scene.remove(d.mesh);
      this.scene.remove(d.warningRing);
      d.warningRing.geometry.dispose();
      d.warningRing.material.dispose();
    }
    this.activeDrops = [];

    for (const pb of this.activePebbles) {
      this.scene.remove(pb.mesh);
      pb.mesh.geometry.dispose();
      if (pb.trail) {
        this.scene.remove(pb.trail);
        pb.trail.geometry.dispose();
        pb.trail.material.dispose();
      }
    }
    this.activePebbles = [];
  }
}
