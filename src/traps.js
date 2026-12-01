import * as THREE from "three";
import { CONFIG } from "./config.js";

export class TrapManager {
  constructor(scene, sound, onImpact) {
    this.scene = scene;
    this.sound = sound;
    this.onImpact = onImpact;
    this.activeTraps = [];

    // 共有マテリアル＆ジオメトリで軽量化
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.38,
      metalness: 0.65,
    });
    this.darkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.6,
      metalness: 0.4,
    });
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.35,
    });
  }

  _createAcUnitMesh() {
    const group = new THREE.Group();

    // 室外機本体
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.92, 0.72),
      this.bodyMat,
    );
    body.castShadow = true;
    group.add(body);

    // 大型ファンカバー
    const fanGrill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16),
      this.darkMat,
    );
    fanGrill.rotation.x = Math.PI / 2;
    fanGrill.position.set(-0.22, 0, 0.36);
    group.add(fanGrill);

    // 放熱ルーバーパネル
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.72, 0.05),
      this.darkMat,
    );
    panel.position.set(0.36, 0, 0.36);
    group.add(panel);

    // 落下中の風切りストリーク（3本の空気抵抗ライン）
    const trailGeo = new THREE.BoxGeometry(0.03, 3.6, 0.03);
    const offsets = [
      [-0.6, 2.1, -0.3],
      [0.6, 2.3, 0.3],
      [0.0, 2.5, -0.35],
    ];
    offsets.forEach(([ox, oy, oz]) => {
      const trail = new THREE.Mesh(trailGeo, this.trailMat);
      trail.position.set(ox, oy, oz);
      group.add(trail);
    });

    return group;
  }

  dropAt(point) {
    this.sound.playDropWhistle();

    const unit = this._createAcUnitMesh();
    unit.position.set(point.x, 22, point.z);
    unit.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(unit);

    // 外周の着弾範囲リング
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(CONFIG.TRAP_RADIUS - 0.14, CONFIG.TRAP_RADIUS, 36),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(point.x, 0.265, point.z);
    this.scene.add(outerRing);

    // 着弾タイミングに合わせて中心へ収束するカウントダウンリング
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(CONFIG.TRAP_RADIUS - 0.08, CONFIG.TRAP_RADIUS, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfca5a5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(point.x, 0.27, point.z);
    this.scene.add(innerRing);

    this.activeTraps.push({
      unit,
      outerRing,
      innerRing,
      target: point.clone(),
      elapsed: 0,
    });
  }

  update(dt) {
    for (let i = this.activeTraps.length - 1; i >= 0; i--) {
      const t = this.activeTraps[i];
      t.elapsed += dt;
      const progress = Math.min(1, t.elapsed / CONFIG.TRAP_DELAY);

      // 重力加速落下
      const eased = progress * progress;
      t.unit.position.y = 22 * (1 - eased) + 0.46;
      t.unit.rotation.z = progress * 0.55;
      t.unit.rotation.x = progress * 0.25;

      // 内側リングが中心へ収束して着弾の瞬間を伝える
      const shrink = Math.max(0.05, 1 - progress);
      t.innerRing.scale.set(shrink, shrink, 1);
      t.outerRing.material.opacity =
        0.5 + Math.sin(progress * Math.PI * 8) * 0.35;

      if (progress >= 1) {
        this.scene.remove(t.unit);
        this.scene.remove(t.outerRing);
        this.scene.remove(t.innerRing);
        t.outerRing.geometry.dispose();
        t.outerRing.material.dispose();
        t.innerRing.geometry.dispose();
        t.innerRing.material.dispose();
        this.activeTraps.splice(i, 1);

        if (this.onImpact) {
          this.onImpact(t.target);
        }
      }
    }
  }

  reset() {
    for (const t of this.activeTraps) {
      this.scene.remove(t.unit);
      this.scene.remove(t.outerRing);
      this.scene.remove(t.innerRing);
    }
    this.activeTraps = [];
  }
}
