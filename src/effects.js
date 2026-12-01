import * as THREE from "three";
import { CONFIG } from "./config.js";

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;
    this.debrisPool = [];
    this.smokePool = [];
    this.sparkPool = [];
    this.decals = [];
    this.ripples = [];

    this.textures = this._createProceduralTextures();

    this.flashLight = new THREE.PointLight(0xffb74d, 0, 26);
    this.flashLight.position.set(0, 1.5, 0);
    this.scene.add(this.flashLight);
    this.flashTimer = 0;
    this.flashMaxIntensity = 42;
    this.flashMaxDuration = 0.18;

    this._initDebrisPool(180);
    this._initSmokePool(65);
    this._initSparkPool(75);
  }

  _createProceduralTextures() {
    const smokeCanvas = document.createElement("canvas");
    smokeCanvas.width = 64;
    smokeCanvas.height = 64;
    const sCtx = smokeCanvas.getContext("2d");
    const sGrad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sGrad.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    sGrad.addColorStop(0.45, "rgba(220, 225, 235, 0.42)");
    sGrad.addColorStop(1, "rgba(200, 210, 220, 0)");
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 64, 64);

    const splatCanvas = document.createElement("canvas");
    splatCanvas.width = 128;
    splatCanvas.height = 128;
    const pCtx = splatCanvas.getContext("2d");
    pCtx.fillStyle = "#ffffff";
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = Math.random() * 14;
      const r = 14 + Math.random() * 14;
      pCtx.beginPath();
      pCtx.arc(
        64 + Math.cos(ang) * dist,
        64 + Math.sin(ang) * dist,
        r,
        0,
        Math.PI * 2,
      );
      pCtx.fill();
    }
    for (let i = 0; i < 42; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 38;
      const r = 1.5 + Math.random() * 5.5;
      pCtx.beginPath();
      pCtx.ellipse(
        64 + Math.cos(ang) * dist,
        64 + Math.sin(ang) * dist,
        r * 1.4,
        r * 0.7,
        ang,
        0,
        Math.PI * 2,
      );
      pCtx.fill();
    }

    const craterCanvas = document.createElement("canvas");
    craterCanvas.width = 128;
    craterCanvas.height = 128;
    const cCtx = craterCanvas.getContext("2d");
    const cGrad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 56);
    cGrad.addColorStop(0, "rgba(10, 12, 16, 0.88)");
    cGrad.addColorStop(0.55, "rgba(20, 24, 32, 0.45)");
    cGrad.addColorStop(1, "rgba(20, 24, 32, 0)");
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, 128, 128);

    cCtx.strokeStyle = "rgba(8, 10, 14, 0.9)";
    cCtx.lineWidth = 1.6;
    for (let i = 0; i < 16; i++) {
      let cx = 64;
      let cy = 64;
      let ang = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      cCtx.beginPath();
      cCtx.moveTo(cx, cy);
      const steps = 4 + Math.floor(Math.random() * 4);
      for (let s = 0; s < steps; s++) {
        const len = 7 + Math.random() * 9;
        ang += (Math.random() - 0.5) * 0.7;
        cx += Math.cos(ang) * len;
        cy += Math.sin(ang) * len;
        cCtx.lineTo(cx, cy);
      }
      cCtx.stroke();
    }

    return {
      smoke: new THREE.CanvasTexture(smokeCanvas),
      splat: new THREE.CanvasTexture(splatCanvas),
      crater: new THREE.CanvasTexture(craterCanvas),
    };
  }

  _initDebrisPool(count) {
    const boxGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const crystalGeo = new THREE.OctahedronGeometry(0.12, 0);

    for (let i = 0; i < count; i++) {
      const isCrystal = i % 2 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff1e42,
        roughness: 0.22,
        metalness: 0.15,
        emissive: 0x330011,
      });
      const mesh = new THREE.Mesh(isCrystal ? crystalGeo : boxGeo, mat);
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

  _initSmokePool(count) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.smoke,
        color: 0x94a3b8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);

      this.smokePool.push({
        sprite,
        active: false,
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 3,
        maxOpacity: 0.5,
      });
    }
  }

  _initSparkPool(count) {
    const geo = new THREE.BoxGeometry(0.035, 0.035, 0.34);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffedd5,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);

      this.sparkPool.push({
        mesh,
        active: false,
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.5,
      });
    }
  }

  _addDecal(mesh) {
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > 36) {
      const old = this.decals.shift();
      this.scene.remove(old);
      old.geometry.dispose();
      old.material.dispose();
    }
  }

  spawnImpactExplosion(origin, hitAnomaly = false) {
    this.flashLight.position.set(origin.x, 1.8, origin.z);
    this.flashLight.color.setHex(hitAnomaly ? 0xff4d6d : 0xffb74d);
    this.flashLight.distance = 22;
    this.flashMaxIntensity = 42;
    this.flashMaxDuration = 0.18;
    this.flashLight.intensity = 42;
    this.flashTimer = 0.18;

    const craterGeo = new THREE.PlaneGeometry(3.4, 3.4);
    const craterMat = new THREE.MeshBasicMaterial({
      map: this.textures.crater,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.rotation.x = -Math.PI / 2;
    crater.rotation.z = Math.random() * Math.PI * 2;
    crater.position.set(origin.x, 0.255, origin.z);
    this._addDecal(crater);

    const shockGeo = new THREE.RingGeometry(0.25, 0.55, 36);
    const shockMat = new THREE.MeshBasicMaterial({
      color: hitAnomaly ? 0xfda4af : 0xe2e8f0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const shock = new THREE.Mesh(shockGeo, shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(origin.x, 0.28, origin.z);
    this.scene.add(shock);
    this.ripples.push({ mesh: shock, age: 0, maxAge: 0.38, maxScale: 11 });

    let smokeSpawned = 0;
    for (const s of this.smokePool) {
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.maxAge = 0.85 + Math.random() * 0.65;
      s.startScale = 0.9 + Math.random() * 0.6;
      s.endScale = 3.2 + Math.random() * 1.8;
      s.maxOpacity = 0.42 + Math.random() * 0.18;

      s.sprite.visible = true;
      s.sprite.material.color.setHex(0x8896ab);
      s.sprite.material.opacity = s.maxOpacity;
      s.sprite.material.rotation = Math.random() * Math.PI * 2;
      s.sprite.position.set(
        origin.x + (Math.random() - 0.5) * 1.2,
        0.45 + Math.random() * 0.4,
        origin.z + (Math.random() - 0.5) * 1.2,
      );
      s.sprite.scale.setScalar(s.startScale);

      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 4.5;
      s.vel.set(
        Math.cos(ang) * spd,
        1.2 + Math.random() * 2.2,
        Math.sin(ang) * spd,
      );

      smokeSpawned++;
      if (smokeSpawned >= 16) break;
    }

    let sparksSpawned = 0;
    for (const sp of this.sparkPool) {
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.maxAge = 0.28 + Math.random() * 0.32;
      sp.mesh.visible = true;
      sp.mesh.material.color.setHex(Math.random() > 0.35 ? 0xfdba74 : 0xffffff);
      sp.mesh.material.opacity = 1;
      sp.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.6,
        0.4 + Math.random() * 0.3,
        origin.z + (Math.random() - 0.5) * 0.6,
      );

      const ang = Math.random() * Math.PI * 2;
      const spd = 5.5 + Math.random() * 9.5;
      sp.vel.set(
        Math.cos(ang) * spd,
        4.0 + Math.random() * 7.5,
        Math.sin(ang) * spd,
      );

      sparksSpawned++;
      if (sparksSpawned >= 26) break;
    }
  }

  // 閃光弾炸裂：強烈な青白い閃光＋広範囲衝撃波リング＋光の粒子バースト
  spawnFlashbang(origin) {
    this.flashLight.position.set(origin.x, 2.4, origin.z);
    this.flashLight.color.setHex(0xe0f2fe);
    this.flashLight.distance = 36;
    this.flashMaxIntensity = 85;
    this.flashMaxDuration = 0.32;
    this.flashLight.intensity = 85;
    this.flashTimer = 0.32;

    // 効果範囲いっぱいまで広がる2重の閃光波リング
    for (let i = 0; i < 2; i++) {
      const ringGeo = new THREE.RingGeometry(0.3, 0.65, 48);
      const ringMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffffff : 0x7dd3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(origin.x, 0.3, origin.z);
      this.scene.add(ring);
      this.ripples.push({
        mesh: ring,
        age: -i * 0.08,
        maxAge: 0.45,
        maxScale: CONFIG.FLASH_RADIUS * 1.55,
      });
    }

    // 閃光スパーク粒子を放射状に放出
    let sparksSpawned = 0;
    for (const sp of this.sparkPool) {
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.maxAge = 0.35 + Math.random() * 0.25;
      sp.mesh.visible = true;
      sp.mesh.material.color.setHex(Math.random() > 0.4 ? 0xffffff : 0x7dd3fc);
      sp.mesh.material.opacity = 1;
      sp.mesh.position.set(origin.x, 0.7, origin.z);

      const ang = Math.random() * Math.PI * 2;
      const spd = 8.0 + Math.random() * 14.0;
      sp.vel.set(
        Math.cos(ang) * spd,
        2.5 + Math.random() * 6.5,
        Math.sin(ang) * spd,
      );

      sparksSpawned++;
      if (sparksSpawned >= 34) break;
    }
  }

  spawnShatter(origin, isAnomaly) {
    let spawned = 0;
    const targetCount = isAnomaly ? 42 : 12;

    for (const item of this.debrisPool) {
      if (item.active) continue;
      item.active = true;
      item.life = 5.0 + Math.random() * 2.5;
      item.mesh.visible = true;
      item.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        0.55 + Math.random() * 0.9,
        origin.z + (Math.random() - 0.5) * 0.45,
      );
      item.mesh.scale.setScalar(0.75 + Math.random() * 0.65);

      if (isAnomaly) {
        const isBlackCube = spawned % 3 === 0;
        item.mesh.material.color.setHex(isBlackCube ? 0x090b10 : 0xe11d48);
        item.mesh.material.emissive.setHex(isBlackCube ? 0x000000 : 0x4c0519);
      } else {
        item.mesh.material.color.setHex(0xe2e8f0);
        item.mesh.material.emissive.setHex(0x000000);
      }

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.8 + Math.random() * 7.2;
      item.vel.set(
        Math.cos(angle) * speed,
        4.8 + Math.random() * 6.5,
        Math.sin(angle) * speed,
      );
      item.rotVel.set(
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
        (Math.random() - 0.5) * 16,
      );

      spawned++;
      if (spawned >= targetCount) break;
    }

    if (isAnomaly) {
      let darkSmoke = 0;
      for (const s of this.smokePool) {
        if (s.active) continue;
        s.active = true;
        s.age = 0;
        s.maxAge = 1.1 + Math.random() * 0.6;
        s.startScale = 0.8;
        s.endScale = 3.0;
        s.maxOpacity = 0.65;

        s.sprite.visible = true;
        s.sprite.material.color.setHex(
          darkSmoke % 2 === 0 ? 0x18181b : 0x881337,
        );
        s.sprite.material.opacity = s.maxOpacity;
        s.sprite.position.set(origin.x, 0.9, origin.z);
        s.sprite.scale.setScalar(s.startScale);

        const ang = Math.random() * Math.PI * 2;
        s.vel.set(
          Math.cos(ang) * 1.6,
          1.8 + Math.random() * 1.5,
          Math.sin(ang) * 1.6,
        );

        darkSmoke++;
        if (darkSmoke >= 8) break;
      }
    }
  }

  spawnPaintSplat(origin) {
    for (let i = 0; i < 2; i++) {
      const size = (1.6 + Math.random() * 0.9) * (i === 0 ? 1 : 0.65);
      const geo = new THREE.PlaneGeometry(size, size);
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.splat,
        color: 0x991b1b,
        roughness: 0.14,
        metalness: 0.1,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.random() * Math.PI * 2;
      mesh.position.set(
        origin.x + (i === 0 ? 0 : (Math.random() - 0.5) * 1.1),
        0.26,
        origin.z + (i === 0 ? 0 : (Math.random() - 0.5) * 1.1),
      );
      mesh.receiveShadow = true;
      this._addDecal(mesh);
    }
  }

  spawnPebbleRipple(origin) {
    for (let i = 0; i < 2; i++) {
      const geo = new THREE.RingGeometry(0.14, 0.25, 32);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(origin.x, 0.27, origin.z);
      this.scene.add(mesh);
      this.ripples.push({
        mesh,
        age: -i * 0.12,
        maxAge: 0.65,
        maxScale: 22,
      });
    }
  }

  update(dt) {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flashLight.intensity = Math.max(
        0,
        (this.flashTimer / this.flashMaxDuration) * this.flashMaxIntensity,
      );
    }

    for (const item of this.debrisPool) {
      if (!item.active) continue;
      item.life -= dt;
      if (item.life <= 0) {
        item.active = false;
        item.mesh.visible = false;
        continue;
      }

      item.vel.y -= 20.0 * dt;
      item.mesh.position.addScaledVector(item.vel, dt);
      item.mesh.rotation.x += item.rotVel.x * dt;
      item.mesh.rotation.y += item.rotVel.y * dt;
      item.mesh.rotation.z += item.rotVel.z * dt;

      if (item.mesh.position.y < 0.31) {
        item.mesh.position.y = 0.31;
        item.vel.y *= -0.42;
        item.vel.x *= 0.72;
        item.vel.z *= 0.72;
        item.rotVel.multiplyScalar(0.65);
      }
    }

    for (const s of this.smokePool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      const t = s.age / s.maxAge;
      s.vel.x *= 0.94;
      s.vel.z *= 0.94;
      s.vel.y *= 0.97;
      s.sprite.position.addScaledVector(s.vel, dt);

      const scale =
        s.startScale + (s.endScale - s.startScale) * (1 - Math.pow(1 - t, 2));
      s.sprite.scale.setScalar(scale);
      s.sprite.material.opacity = s.maxOpacity * (1 - t);
    }

    for (const sp of this.sparkPool) {
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        sp.mesh.visible = false;
        continue;
      }
      const t = sp.age / sp.maxAge;
      sp.vel.y -= 22.0 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);

      const lookTarget = sp.mesh.position.clone().add(sp.vel);
      sp.mesh.lookAt(lookTarget);
      sp.mesh.material.opacity = 1 - t;

      if (sp.mesh.position.y < 0.28) {
        sp.mesh.position.y = 0.28;
        sp.vel.y *= -0.5;
        sp.vel.x *= 0.75;
        sp.vel.z *= 0.75;
      }
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      if (r.age < 0) continue;
      if (r.age >= r.maxAge) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.ripples.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      const eased = 1 - Math.pow(1 - t, 2);
      const scale = 1 + eased * r.maxScale;
      r.mesh.scale.set(scale, scale, 1);
      r.mesh.material.opacity = (1 - t) * 0.85;
    }
  }

  reset() {
    this.flashLight.intensity = 0;
    for (const item of this.debrisPool) {
      item.active = false;
      item.mesh.visible = false;
    }
    for (const s of this.smokePool) {
      s.active = false;
      s.sprite.visible = false;
    }
    for (const sp of this.sparkPool) {
      sp.active = false;
      sp.mesh.visible = false;
    }
    for (const d of this.decals) {
      this.scene.remove(d);
      d.geometry.dispose();
      d.material.dispose();
    }
    this.decals = [];
  }
}
