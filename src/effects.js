import * as THREE from "three";

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;
    this.debrisPool = [];
    this.splats = [];
    this.ripples = [];

    this._initDebrisPool(180);
  }

  _initDebrisPool(count) {
    const boxGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const sphereGeo = new THREE.SphereGeometry(0.11, 8, 8);

    for (let i = 0; i < count; i++) {
      const isSphere = i % 2 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff2a55,
        roughness: 0.35,
        emissive: 0x330011,
      });
      const mesh = new THREE.Mesh(isSphere ? sphereGeo : boxGeo, mat);
      mesh.visible = false;
      mesh.castShadow = true;
      this.scene.add(mesh);

      this.debrisPool.push({
        mesh,
        active: false,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
      });
    }
  }

  // 偽物撃破時：赤いビー玉＆黒ボクセルノイズが飛び散る非グロ演出
  spawnShatter(origin, isAnomaly) {
    let spawned = 0;
    const targetCount = isAnomaly ? 34 : 10;

    for (const item of this.debrisPool) {
      if (item.active) continue;
      item.active = true;
      item.life = 4.5 + Math.random() * 2.0;
      item.mesh.visible = true;
      item.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.5,
        0.6 + Math.random() * 0.8,
        origin.z + (Math.random() - 0.5) * 0.5,
      );

      if (isAnomaly) {
        const isBlackCube = spawned % 3 === 0;
        item.mesh.material.color.setHex(isBlackCube ? 0x111118 : 0xff1e42);
        item.mesh.material.emissive.setHex(isBlackCube ? 0x000000 : 0x550011);
      } else {
        item.mesh.material.color.setHex(0xdbeafe);
        item.mesh.material.emissive.setHex(0x000000);
      }

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 6.5;
      item.vel.set(
        Math.cos(angle) * speed,
        4.5 + Math.random() * 6.0,
        Math.sin(angle) * speed,
      );
      item.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );

      spawned++;
      if (spawned >= targetCount) break;
    }
  }

  // 一般人誤射時：地面に赤いペンキ跡を残す
  spawnPaintSplat(origin) {
    const geo = new THREE.CircleGeometry(0.95 + Math.random() * 0.4, 20);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.88,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, 0.025, origin.z);
    this.scene.add(mesh);
    this.splats.push(mesh);
  }

  // 小石着弾の音波リング
  spawnPebbleRipple(origin) {
    const geo = new THREE.RingGeometry(0.15, 0.28, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, 0.04, origin.z);
    this.scene.add(mesh);
    this.ripples.push({ mesh, age: 0, maxAge: 0.65 });
  }

  update(dt) {
    // 破片バウンド物理
    for (const item of this.debrisPool) {
      if (!item.active) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.active = false;
        item.mesh.visible = false;
        continue;
      }

      item.vel.y -= 18.0 * dt;
      item.mesh.position.addScaledVector(item.vel, dt);
      item.mesh.rotation.x += item.rotVel.x * dt;
      item.mesh.rotation.y += item.rotVel.y * dt;
      item.mesh.rotation.z += item.rotVel.z * dt;

      if (item.mesh.position.y < 0.09) {
        item.mesh.position.y = 0.09;
        item.vel.y *= -0.48;
        item.vel.x *= 0.72;
        item.vel.z *= 0.72;
      }
    }

    // 音波リング拡大
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = 1 + t * 18;
      r.mesh.scale.set(scale, scale, 1);
      r.mesh.material.opacity = (1 - t) * 0.85;
    }
  }

  reset() {
    for (const item of this.debrisPool) {
      item.active = false;
      item.mesh.visible = false;
    }
    for (const s of this.splats) {
      this.scene.remove(s);
      s.geometry.dispose();
      s.material.dispose();
    }
    this.splats = [];
  }
}
