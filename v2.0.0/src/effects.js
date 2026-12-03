import * as THREE from "three";
import { CONFIG } from "./config.js";

export class EffectsSystem {
  constructor(scene) {
    this.scene = scene;
    this.debrisPool = [];
    this.smokePool = [];
    this.sparkPool = [];
    this.casingPool = [];
    this.tracers = [];
    this.decals = [];
    this.ripples = [];

    this.textures = this._createProceduralTextures();

    this.flashLight = new THREE.PointLight(0xffb74d, 0, 28);
    this.flashLight.position.set(0, 1.5, 0);
    this.scene.add(this.flashLight);
    this.flashTimer = 0;
    this.flashMaxIntensity = 42;
    this.flashMaxDuration = 0.18;

    this._initDebrisPool(260);
    this._initSmokePool(90);
    this._initSparkPool(120);
    this._initCasingPool(24);
  }

  _createProceduralTextures() {
    const smokeCanvas = document.createElement("canvas");
    smokeCanvas.width = 64;
    smokeCanvas.height = 64;
    const sCtx = smokeCanvas.getContext("2d");
    const sGrad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sGrad.addColorStop(0, "rgba(255, 255, 255, 0.9)");
    sGrad.addColorStop(0.45, "rgba(220, 225, 235, 0.46)");
    sGrad.addColorStop(1, "rgba(200, 210, 220, 0)");
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 64, 64);

    const splatCanvas = document.createElement("canvas");
    splatCanvas.width = 128;
    splatCanvas.height = 128;
    const pCtx = splatCanvas.getContext("2d");
    pCtx.fillStyle = "#ffffff";
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = Math.random() * 15;
      const r = 15 + Math.random() * 15;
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
    for (let i = 0; i < 52; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 22 + Math.random() * 40;
      const r = 1.8 + Math.random() * 6.0;
      pCtx.beginPath();
      pCtx.ellipse(
        64 + Math.cos(ang) * dist,
        64 + Math.sin(ang) * dist,
        r * 1.5,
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
    const cGrad = cCtx.createRadialGradient(64, 64, 4, 64, 64, 58);
    cGrad.addColorStop(0, "rgba(8, 10, 14, 0.94)");
    cGrad.addColorStop(0.55, "rgba(20, 24, 32, 0.5)");
    cGrad.addColorStop(1, "rgba(20, 24, 32, 0)");
    cCtx.fillStyle = cGrad;
    cCtx.fillRect(0, 0, 128, 128);

    cCtx.strokeStyle = "rgba(5, 7, 10, 0.95)";
    cCtx.lineWidth = 1.9;
    for (let i = 0; i < 20; i++) {
      let cx = 64;
      let cy = 64;
      let ang = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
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
    const boxGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    const crystalGeo = new THREE.OctahedronGeometry(0.13, 0);

    for (let i = 0; i < count; i++) {
      const isCrystal = i % 2 === 0;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff1e42,
        roughness: 0.2,
        metalness: 0.15,
        emissive: 0x440011,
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
    const geo = new THREE.BoxGeometry(0.04, 0.04, 0.42);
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

  _initCasingPool(count) {
    const geo = new THREE.CylinderGeometry(0.014, 0.014, 0.065, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0x422006,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.casingPool.push({
        mesh,
        active: false,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
      });
    }
  }

  _addDecal(mesh) {
    this.scene.add(mesh);
    this.decals.push(mesh);
    if (this.decals.length > 42) {
      const old = this.decals.shift();
      this.scene.remove(old);
      old.geometry.dispose();
      old.material.dispose();
    }
  }

  // 凝視者がこちらに気づいた瞬間の不気味な黒赤瘴気＆警告衝撃波バースト
  spawnAwakenBurst(origin) {
    this.flashLight.position.set(origin.x, 1.8, origin.z);
    this.flashLight.color.setHex(0xff1e42);
    this.flashLight.distance = 18;
    this.flashMaxIntensity = 48;
    this.flashMaxDuration = 0.28;
    this.flashLight.intensity = 48;
    this.flashTimer = 0.28;

    for (let i = 0; i < 2; i++) {
      const ringGeo = new THREE.RingGeometry(0.25, 0.55, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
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
        age: -i * 0.1,
        maxAge: 0.55,
        maxScale: 10.5,
      });
    }

    let smokeCount = 0;
    for (const s of this.smokePool) {
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.maxAge = 1.15 + Math.random() * 0.55;
      s.startScale = 0.9;
      s.endScale = 3.2;
      s.maxOpacity = 0.78;

      s.sprite.visible = true;
      s.sprite.material.color.setHex(
        smokeCount % 2 === 0 ? 0x090508 : 0xb91c1c,
      );
      s.sprite.material.opacity = s.maxOpacity;
      s.sprite.position.set(
        origin.x + (Math.random() - 0.5) * 0.6,
        0.7 + Math.random() * 0.8,
        origin.z + (Math.random() - 0.5) * 0.6,
      );
      s.sprite.scale.setScalar(s.startScale);

      const ang = Math.random() * Math.PI * 2;
      s.vel.set(
        Math.cos(ang) * 1.6,
        1.5 + Math.random() * 1.8,
        Math.sin(ang) * 1.6,
      );

      smokeCount++;
      if (smokeCount >= 14) break;
    }
  }

  spawnBulletShot(muzzlePos, hitPoint, cameraRight, hitType = "NONE") {
    const points = [muzzlePos.clone(), hitPoint.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: hitType === "HEAD" ? 0xfda4af : 0xfef08a,
      transparent: true,
      opacity: 0.95,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, age: 0, maxAge: 0.14 });

    for (const c of this.casingPool) {
      if (c.active) continue;
      c.active = true;
      c.life = 1.2;
      c.mesh.visible = true;
      c.mesh.position.copy(muzzlePos).addScaledVector(cameraRight, 0.12);
      c.vel.copy(cameraRight).multiplyScalar(1.8 + Math.random() * 0.9);
      c.vel.y = 1.6 + Math.random() * 0.8;
      c.rotVel.set(22, 18, 26);
      break;
    }

    this.flashLight.position.set(hitPoint.x, hitPoint.y + 0.6, hitPoint.z);
    this.flashLight.color.setHex(hitType === "HEAD" ? 0xff1e42 : 0xfde047);
    this.flashLight.distance = 14;
    this.flashMaxIntensity = hitType === "HEAD" ? 45 : 24;
    this.flashMaxDuration = 0.12;
    this.flashLight.intensity = this.flashMaxIntensity;
    this.flashTimer = 0.12;

    let sparks = 0;
    const sparkCount = hitType === "HEAD" ? 28 : 16;
    for (const sp of this.sparkPool) {
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.maxAge = 0.22 + Math.random() * 0.24;
      sp.mesh.visible = true;
      sp.mesh.material.color.setHex(hitType === "HEAD" ? 0xfb7185 : 0xfef08a);
      sp.mesh.material.opacity = 1;
      sp.mesh.position.copy(hitPoint);

      const ang = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 9.0;
      sp.vel.set(
        Math.cos(ang) * spd,
        2.5 + Math.random() * 6.5,
        Math.sin(ang) * spd,
      );

      sparks++;
      if (sparks >= sparkCount) break;
    }
  }

  spawnImpactExplosion(origin, hitAnomaly = false) {
    this.flashLight.position.set(origin.x, 1.8, origin.z);
    this.flashLight.color.setHex(hitAnomaly ? 0xff4d6d : 0xffb74d);
    this.flashLight.distance = 26;
    this.flashMaxIntensity = 58;
    this.flashMaxDuration = 0.22;
    this.flashLight.intensity = 58;
    this.flashTimer = 0.22;

    const craterGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const craterMat = new THREE.MeshBasicMaterial({
      map: this.textures.crater,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const crater = new THREE.Mesh(craterGeo, craterMat);
    crater.rotation.x = -Math.PI / 2;
    crater.rotation.z = Math.random() * Math.PI * 2;
    crater.position.set(origin.x, 0.255, origin.z);
    this._addDecal(crater);

    for (let i = 0; i < 2; i++) {
      const shockGeo = new THREE.RingGeometry(0.25, 0.65, 36);
      const shockMat = new THREE.MeshBasicMaterial({
        color: hitAnomaly ? 0xfda4af : 0xfed7aa,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const shock = new THREE.Mesh(shockGeo, shockMat);
      shock.rotation.x = -Math.PI / 2;
      shock.position.set(origin.x, 0.28, origin.z);
      this.scene.add(shock);
      this.ripples.push({
        mesh: shock,
        age: -i * 0.06,
        maxAge: 0.42,
        maxScale: 13.5,
      });
    }

    let smokeSpawned = 0;
    for (const s of this.smokePool) {
      if (s.active) continue;
      s.active = true;
      s.age = 0;
      s.maxAge = 0.95 + Math.random() * 0.7;
      s.startScale = 1.0 + Math.random() * 0.7;
      s.endScale = 3.8 + Math.random() * 2.0;
      s.maxOpacity = 0.48 + Math.random() * 0.2;

      s.sprite.visible = true;
      s.sprite.material.color.setHex(0x8896ab);
      s.sprite.material.opacity = s.maxOpacity;
      s.sprite.material.rotation = Math.random() * Math.PI * 2;
      s.sprite.position.set(
        origin.x + (Math.random() - 0.5) * 1.3,
        0.45 + Math.random() * 0.45,
        origin.z + (Math.random() - 0.5) * 1.3,
      );
      s.sprite.scale.setScalar(s.startScale);

      const ang = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.2;
      s.vel.set(
        Math.cos(ang) * spd,
        1.5 + Math.random() * 2.6,
        Math.sin(ang) * spd,
      );

      smokeSpawned++;
      if (smokeSpawned >= 22) break;
    }

    let sparksSpawned = 0;
    for (const sp of this.sparkPool) {
      if (sp.active) continue;
      sp.active = true;
      sp.age = 0;
      sp.maxAge = 0.3 + Math.random() * 0.35;
      sp.mesh.visible = true;
      sp.mesh.material.color.setHex(Math.random() > 0.35 ? 0xfdba74 : 0xffffff);
      sp.mesh.material.opacity = 1;
      sp.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.7,
        0.4 + Math.random() * 0.3,
        origin.z + (Math.random() - 0.5) * 0.7,
      );

      const ang = Math.random() * Math.PI * 2;
      const spd = 6.5 + Math.random() * 11.0;
      sp.vel.set(
        Math.cos(ang) * spd,
        4.5 + Math.random() * 8.5,
        Math.sin(ang) * spd,
      );

      sparksSpawned++;
      if (sparksSpawned >= 36) break;
    }
  }

  spawnFlashbang(origin) {
    this.flashLight.position.set(origin.x, 2.4, origin.z);
    this.flashLight.color.setHex(0xe0f2fe);
    this.flashLight.distance = 36;
    this.flashMaxIntensity = 85;
    this.flashMaxDuration = 0.32;
    this.flashLight.intensity = 85;
    this.flashTimer = 0.32;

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
      if (sparksSpawned >= 38) break;
    }
  }

  spawnShatter(origin, isAnomaly, isHeadshot = false) {
    let spawned = 0;
    const targetCount = isAnomaly ? (isHeadshot ? 72 : 52) : 16;

    for (const item of this.debrisPool) {
      if (item.active) continue;
      item.active = true;
      item.life = 5.2 + Math.random() * 2.5;
      item.mesh.visible = true;
      item.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        (isHeadshot ? 1.15 : 0.65) + Math.random() * 0.85,
        origin.z + (Math.random() - 0.5) * 0.45,
      );
      item.mesh.scale.setScalar(
        (isHeadshot ? 0.95 : 0.8) + Math.random() * 0.75,
      );

      if (isAnomaly) {
        const isBlackCube = spawned % 3 === 0;
        item.mesh.material.color.setHex(isBlackCube ? 0x090b10 : 0xe11d48);
        item.mesh.material.emissive.setHex(isBlackCube ? 0x000000 : 0x6b021d);
      } else {
        item.mesh.material.color.setHex(0xe2e8f0);
        item.mesh.material.emissive.setHex(0x000000);
      }

      const angle = Math.random() * Math.PI * 2;
      const speed = (isHeadshot ? 4.2 : 3.2) + Math.random() * 8.8;
      item.vel.set(
        Math.cos(angle) * speed,
        (isHeadshot ? 6.2 : 5.0) + Math.random() * 7.5,
        Math.sin(angle) * speed,
      );
      item.rotVel.set(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
      );

      spawned++;
      if (spawned >= targetCount) break;
    }

    if (isAnomaly) {
      const burstGeo = new THREE.RingGeometry(0.18, 0.45, 32);
      const burstMat = new THREE.MeshBasicMaterial({
        color: isHeadshot ? 0xff1e42 : 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      });
      const burst = new THREE.Mesh(burstGeo, burstMat);
      burst.rotation.x = -Math.PI / 2;
      burst.position.set(origin.x, 0.28, origin.z);
      this.scene.add(burst);
      this.ripples.push({
        mesh: burst,
        age: 0,
        maxAge: 0.36,
        maxScale: isHeadshot ? 9.5 : 6.5,
      });

      let darkSmoke = 0;
      const smokeTarget = isHeadshot ? 14 : 9;
      for (const s of this.smokePool) {
        if (s.active) continue;
        s.active = true;
        s.age = 0;
        s.maxAge = 1.2 + Math.random() * 0.7;
        s.startScale = 0.9;
        s.endScale = isHeadshot ? 3.8 : 3.1;
        s.maxOpacity = 0.72;

        s.sprite.visible = true;
        s.sprite.material.color.setHex(
          darkSmoke % 2 === 0 ? 0x18181b : 0x9f1239,
        );
        s.sprite.material.opacity = s.maxOpacity;
        s.sprite.position.set(origin.x, 1.0, origin.z);
        s.sprite.scale.setScalar(s.startScale);

        const ang = Math.random() * Math.PI * 2;
        s.vel.set(
          Math.cos(ang) * 2.0,
          2.2 + Math.random() * 2.0,
          Math.sin(ang) * 2.0,
        );

        darkSmoke++;
        if (darkSmoke >= smokeTarget) break;
      }
    }
  }

  spawnPaintSplat(origin) {
    for (let i = 0; i < 3; i++) {
      const size = (1.8 + Math.random() * 1.0) * (i === 0 ? 1 : 0.65);
      const geo = new THREE.PlaneGeometry(size, size);
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.splat,
        color: 0x991b1b,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.random() * Math.PI * 2;
      mesh.position.set(
        origin.x + (i === 0 ? 0 : (Math.random() - 0.5) * 1.4),
        0.26,
        origin.z + (i === 0 ? 0 : (Math.random() - 0.5) * 1.4),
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

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      tr.line.material.opacity = 1 - tr.age / tr.maxAge;
    }

    for (const c of this.casingPool) {
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 15.0 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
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
        item.vel.y *= -0.45;
        item.vel.x *= 0.74;
        item.vel.z *= 0.74;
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
      r.mesh.material.opacity = (1 - t) * 0.88;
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
    for (const c of this.casingPool) {
      c.active = false;
      c.mesh.visible = false;
    }
    for (const d of this.decals) {
      this.scene.remove(d);
      d.geometry.dispose();
      d.material.dispose();
    }
    this.decals = [];
  }
}
