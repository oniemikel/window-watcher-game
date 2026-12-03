import * as THREE from "three";
import { CONFIG } from "./config.js";

export class GameScene {
  constructor(canvas) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.FogExp2(0x0f172a, 0.0085);

    this.camera = new THREE.PerspectiveCamera(
      CONFIG.FOV_NORMAL,
      window.innerWidth / window.innerHeight,
      0.1,
      160,
    );
    this.camera.position.set(
      CONFIG.CAMERA_POS.x,
      CONFIG.CAMERA_POS.y,
      CONFIG.CAMERA_POS.z,
    );
    this.camera.lookAt(
      CONFIG.CAMERA_LOOK.x,
      CONFIG.CAMERA_LOOK.y,
      CONFIG.CAMERA_LOOK.z,
    );
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    this.raycaster = new THREE.Raycaster();
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.elapsed = 0;

    this.recoilKick = 0;
    this.muzzleFlashTimer = 0;

    this.streetSpots = [];
    this.lampBulbs = [];
    this.lampCones = [];

    this._buildLights();
    this._buildEnvironment();
    this._buildStreetProps();
    this._buildRain();
    this._buildReticle();
    this._buildAlertMarker();
    this._buildFirstPersonRifle();

    window.addEventListener("resize", () => this._onResize());
  }

  _buildFirstPersonRifle() {
    this.weaponGroup = new THREE.Group();
    this.weaponGroup.position.set(0.32, -0.25, -0.58);
    this.camera.add(this.weaponGroup);

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.82,
      roughness: 0.28,
    });
    const polymerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.25,
      roughness: 0.72,
    });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.085, 0.44),
      polymerMat,
    );
    receiver.position.set(0, 0, 0.04);
    this.weaponGroup.add(receiver);

    // 着脱アニメーション用マガジン
    this.magMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.14, 0.09),
      metalMat,
    );
    this.magMesh.position.set(0, -0.09, -0.02);
    this.magMesh.rotation.x = 0.18;
    this.weaponGroup.add(this.magMesh);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.018, 0.56, 12),
      metalMat,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.44);
    this.weaponGroup.add(barrel);

    const suppressor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.2, 12),
      polymerMat,
    );
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.018, -0.78);
    this.weaponGroup.add(suppressor);

    const scopeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.022, 0.28, 12),
      metalMat,
    );
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.075, -0.02);
    this.weaponGroup.add(scopeTube);

    const scopeLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.02, 12),
      lensMat,
    );
    scopeLens.position.set(0, 0.075, 0.122);
    this.weaponGroup.add(scopeLens);

    this.muzzleAnchor = new THREE.Object3D();
    this.muzzleAnchor.position.set(0, 0.018, -0.9);
    this.weaponGroup.add(this.muzzleAnchor);

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    this.muzzleMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      flashMat,
    );
    this.muzzleMesh.scale.set(1.2, 1.2, 2.6);
    this.muzzleMesh.visible = false;
    this.muzzleAnchor.add(this.muzzleMesh);
  }

  triggerWeaponRecoil() {
    this.recoilKick = 1.0;
    this.muzzleFlashTimer = 0.065;
    this.muzzleMesh.visible = true;
    this.muzzleMesh.rotation.z = Math.random() * Math.PI * 2;
  }

  getMuzzleWorldData() {
    this.camera.updateMatrixWorld(true);
    const muzzlePos = new THREE.Vector3();
    this.muzzleAnchor.getWorldPosition(muzzlePos);

    const right = new THREE.Vector3(1, 0, 0)
      .applyQuaternion(this.camera.quaternion)
      .normalize();
    return { muzzlePos, right };
  }

  // 小石投擲の開始座標（窓辺の左手付近）を取得
  getThrowOriginWorld() {
    this.camera.updateMatrixWorld(true);
    const localStart = new THREE.Vector3(-0.42, -0.28, -0.85);
    return localStart.applyMatrix4(this.camera.matrixWorld);
  }

  raycastBullet(mouseNDC, pedestrianMeshes) {
    this.raycaster.setFromCamera(mouseNDC, this.camera);

    const pedHits = this.raycaster.intersectObjects(pedestrianMeshes, false);
    if (pedHits.length > 0) {
      const hit = pedHits[0];
      return {
        type: "PEDESTRIAN",
        ped: hit.object.userData.ped,
        part: hit.object.userData.part,
        point: hit.point,
      };
    }

    const groundHits = this.raycaster.intersectObject(this.groundPlane);
    if (groundHits.length > 0) {
      return {
        type: "GROUND",
        point: groundHits[0].point,
      };
    }

    return null;
  }

  _createAsphaltTextures() {
    const size = 512;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext("2d");

    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext("2d");

    cCtx.fillStyle = "#2b3445";
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#a8a8a8";
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const v = 34 + Math.floor(Math.random() * 24);
      cCtx.fillStyle = `rgb(${v},${v + 6},${v + 16})`;
      cCtx.fillRect(x, y, 2, 2);
    }

    for (let i = 0; i < 16; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rx = 25 + Math.random() * 60;
      const ry = 18 + Math.random() * 40;
      const grad = rCtx.createRadialGradient(x, y, 4, x, y, rx);
      grad.addColorStop(0, "#222222");
      grad.addColorStop(1, "rgba(168,168,168,0)");
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
      rCtx.fill();
    }

    const map = new THREE.CanvasTexture(colorCanvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(10, 5);

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(10, 5);

    return { map, roughnessMap };
  }

  _buildLights() {
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 1.55);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xdbeafe, 1.35);
    this.moonLight.position.set(-14, 26, 12);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.width = 2048;
    this.moonLight.shadow.mapSize.height = 2048;
    this.moonLight.shadow.camera.left = -42;
    this.moonLight.shadow.camera.right = 42;
    this.moonLight.shadow.camera.top = 24;
    this.moonLight.shadow.camera.bottom = -24;
    this.moonLight.shadow.camera.near = 5;
    this.moonLight.shadow.camera.far = 65;
    this.moonLight.shadow.bias = -0.0005;
    this.scene.add(this.moonLight);

    const lampXs = [-21, -7, 7, 21];
    lampXs.forEach((lx) => {
      const spot = new THREE.SpotLight(0xffe4b5, 190);
      spot.position.set(lx, 11.5, -5.8);
      spot.target.position.set(lx, 0, -1.5);
      spot.angle = Math.PI / 2.6;
      spot.penumbra = 0.7;
      spot.decay = 1.25;
      spot.distance = 36;
      this.scene.add(spot);
      this.scene.add(spot.target);
      this.streetSpots.push(spot);
    });
  }

  setBlackout(enabled) {
    if (enabled) {
      this.scene.background.setHex(0x03050a);
      this.scene.fog.color.setHex(0x03050a);
      this.hemiLight.intensity = 0.28;
      this.moonLight.intensity = 0.35;
      this.streetSpots.forEach((s) => (s.intensity = 0));
      this.lampBulbs.forEach((b) => b.material.color.setHex(0x1e293b));
      this.lampCones.forEach((c) => (c.visible = false));
    } else {
      this.scene.background.setHex(0x0f172a);
      this.scene.fog.color.setHex(0x0f172a);
      this.hemiLight.intensity = 1.55;
      this.moonLight.intensity = 1.35;
      this.streetSpots.forEach((s) => (s.intensity = 190));
      this.lampBulbs.forEach((b) => b.material.color.setHex(0xfffbeb));
      this.lampCones.forEach((c) => (c.visible = true));
    }
  }

  _buildEnvironment() {
    const { map, roughnessMap } = this._createAsphaltTextures();

    const groundGeo = new THREE.PlaneGeometry(110, 64);
    const groundMat = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      roughness: 0.7,
      metalness: 0.2,
    });
    this.groundPlane = new THREE.Mesh(groundGeo, groundMat);
    this.groundPlane.rotation.x = -Math.PI / 2;
    this.groundPlane.receiveShadow = true;
    this.scene.add(this.groundPlane);

    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0x3b4659,
      roughness: 0.8,
    });
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.75,
    });
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0x161f30,
      roughness: 0.88,
    });

    const farSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.24, 15),
      sidewalkMat,
    );
    farSidewalk.position.set(0, 0.12, -14.0);
    farSidewalk.receiveShadow = true;
    this.scene.add(farSidewalk);

    const farCurb = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.08, 0.35),
      curbMat,
    );
    farCurb.position.set(0, 0.22, -6.5);
    this.scene.add(farCurb);

    const nearSidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.24, 24),
      sidewalkMat,
    );
    nearSidewalk.position.set(0, 0.12, 18.5);
    nearSidewalk.receiveShadow = true;
    this.scene.add(nearSidewalk);

    const nearCurb = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.08, 0.35),
      curbMat,
    );
    nearCurb.position.set(0, 0.22, 6.5);
    this.scene.add(nearCurb);

    const bConfigs = [
      { x: -30, w: 16, h: 17 },
      { x: -12, w: 15, h: 21 },
      { x: 6, w: 16, h: 16 },
      { x: 25, w: 18, h: 20 },
    ];
    bConfigs.forEach((b) => {
      const building = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, 11),
        buildingMat,
      );
      building.position.set(b.x, b.h / 2 + 0.2, -16.5);
      building.castShadow = true;
      building.receiveShadow = true;
      this.scene.add(building);
      this._addBuildingWindows(b.x, -10.95, b.w, b.h);
    });

    const lineMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.6,
    });
    for (let x = -42; x <= 42; x += 4.5) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.24), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.015, 0);
      this.scene.add(dash);
    }

    [-20, 0, 20].forEach((cx) => {
      for (let z = -5.2; z <= 5.2; z += 1.3) {
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(2.8, 0.55),
          lineMat,
        );
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx, 0.015, z);
        stripe.receiveShadow = true;
        this.scene.add(stripe);
      }
    });
  }

  _addBuildingWindows(bx, frontZ, width, height) {
    const litWarm = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const litCool = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const darkWin = new THREE.MeshBasicMaterial({ color: 0x243044 });
    const winGeo = new THREE.PlaneGeometry(1.1, 1.4);

    for (let y = 2.6; y < height - 1.8; y += 2.6) {
      for (let ox = -width / 2 + 1.8; ox <= width / 2 - 1.8; ox += 2.5) {
        const r = Math.random();
        const mat = r < 0.25 ? litWarm : r < 0.36 ? litCool : darkWin;
        const win = new THREE.Mesh(winGeo, mat);
        win.position.set(bx + ox, y, frontZ);
        this.scene.add(win);
      }
    }
  }

  _buildStreetProps() {
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.6,
      roughness: 0.35,
    });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b5,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    [-21, -7, 7, 21].forEach((lx) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 11.5, 10),
        poleMat,
      );
      pole.position.set(lx, 5.75, -6.2);
      pole.castShadow = true;
      this.scene.add(pole);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xfffbeb }),
      );
      bulb.position.set(lx, 11.3, -6.0);
      this.scene.add(bulb);
      this.lampBulbs.push(bulb);

      const lightCone = new THREE.Mesh(
        new THREE.ConeGeometry(5.5, 11.2, 24, 1, true),
        coneMat,
      );
      lightCone.position.set(lx, 5.6, -5.8);
      this.scene.add(lightCone);
      this.lampCones.push(lightCone);
    });

    [-14, 14].forEach((vx) => {
      const vendBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 2.1, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }),
      );
      vendBody.position.set(vx, 1.25, -10.2);
      vendBody.castShadow = true;
      this.scene.add(vendBody);

      const vendFront = new THREE.Mesh(
        new THREE.PlaneGeometry(1.05, 1.4),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
      );
      vendFront.position.set(vx, 1.38, -9.74);
      this.scene.add(vendFront);
    });

    const railMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      metalness: 0.5,
      roughness: 0.4,
    });
    [-28, -10, 10, 28].forEach((gx) => {
      const railFar = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, 0.55, 0.14),
        railMat,
      );
      railFar.position.set(gx, 0.5, -6.6);
      railFar.castShadow = true;
      this.scene.add(railFar);

      const railNear = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, 0.55, 0.14),
        railMat,
      );
      railNear.position.set(gx, 0.5, 6.6);
      railNear.castShadow = true;
      this.scene.add(railNear);
    });
  }

  _buildRain() {
    const count = 650;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 86;
      const y = Math.random() * 24;
      const z = (Math.random() - 0.5) * 38;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.1;
      positions[i * 6 + 4] = y - 0.6;
      positions[i * 6 + 5] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.24,
    });
    this.rain = new THREE.LineSegments(geo, mat);
    this.scene.add(this.rain);
  }

  _buildReticle() {
    this.reticleGroup = new THREE.Group();
    this.reticleGroup.position.y = 0.27;

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    this.reticleInner = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 32),
      innerMat,
    );
    this.reticleInner.rotation.x = -Math.PI / 2;

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    this.reticleOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.54, 8),
      outerMat,
    );
    this.reticleOuter.rotation.x = -Math.PI / 2;

    const areaMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.26,
    });
    this.reticleArea = new THREE.Mesh(
      new THREE.RingGeometry(
        CONFIG.FLASH_RADIUS - 0.16,
        CONFIG.FLASH_RADIUS,
        48,
      ),
      areaMat,
    );
    this.reticleArea.rotation.x = -Math.PI / 2;
    this.reticleArea.visible = false;

    this.reticleGroup.add(
      this.reticleInner,
      this.reticleOuter,
      this.reticleArea,
    );
    this.scene.add(this.reticleGroup);
  }

  _buildAlertMarker() {
    this.alertGroup = new THREE.Group();
    this.alertGroup.visible = false;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.alertRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.45, 32),
      ringMat,
    );
    this.alertRing.rotation.x = -Math.PI / 2;

    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.alertPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 8, 24, 1, true),
      pillarMat,
    );
    this.alertPillar.position.y = 4;

    this.alertGroup.add(this.alertRing, this.alertPillar);
    this.scene.add(this.alertGroup);
  }

  setClimberTarget(target) {
    if (!target) {
      this.alertGroup.visible = false;
      return;
    }
    this.alertGroup.visible = true;
    this.alertGroup.position.set(target.x, 0.28, target.z);
    const pulse = 1 + Math.sin(this.elapsed * 14) * 0.18;
    this.alertRing.scale.set(pulse, pulse, 1);
  }

  setReticleTool(toolName) {
    if (toolName === "RIFLE") {
      this.reticleInner.material.color.setHex(0xf87171);
      this.reticleOuter.material.color.setHex(0xf87171);
      this.reticleInner.scale.setScalar(0.75);
      this.reticleOuter.scale.setScalar(0.75);
      this.reticleArea.visible = false;
    } else if (toolName === "DROP") {
      this.reticleInner.material.color.setHex(0x38bdf8);
      this.reticleOuter.material.color.setHex(0x38bdf8);
      this.reticleInner.scale.setScalar(1.2);
      this.reticleOuter.scale.setScalar(1.2);
      this.reticleArea.visible = false;
    } else if (toolName === "PEBBLE") {
      this.reticleInner.material.color.setHex(0xfacc15);
      this.reticleOuter.material.color.setHex(0xfacc15);
      this.reticleInner.scale.setScalar(1.0);
      this.reticleOuter.scale.setScalar(1.0);
      this.reticleArea.visible = false;
    } else if (toolName === "FLASH") {
      this.reticleInner.material.color.setHex(0xa5f3fc);
      this.reticleOuter.material.color.setHex(0xa5f3fc);
      this.reticleInner.scale.setScalar(1.0);
      this.reticleOuter.scale.setScalar(1.0);
      this.reticleArea.visible = true;
    }
  }

  raycastGround(mouseNDC) {
    this.raycaster.setFromCamera(mouseNDC, this.camera);
    const hits = this.raycaster.intersectObject(this.groundPlane);
    if (hits.length > 0) {
      const p = hits[0].point;
      this.reticleGroup.position.set(p.x, 0.27, p.z);
      return p;
    }
    return null;
  }

  triggerShake(intensity = 0.35, duration = 0.22) {
    this.shakeIntensity = intensity;
    this.shakeTimer = duration;
  }

  update(
    dt,
    mouseNDC,
    panOffset,
    isZooming,
    currentTool = "RIFLE",
    isReloading = false,
    reloadProgress = 0,
  ) {
    this.elapsed += dt;
    this.reticleOuter.rotation.z += dt * 1.8;

    const targetFov = isZooming ? CONFIG.FOV_ZOOM : CONFIG.FOV_NORMAL;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
    this.camera.updateProjectionMatrix();

    // しっかり見渡せるダイナミックな視点移動（マウス＋WASDパン併用）
    const viewX = THREE.MathUtils.clamp(mouseNDC.x + panOffset.x, -1.6, 1.6);
    const viewY = THREE.MathUtils.clamp(mouseNDC.y + panOffset.y, -1.3, 1.3);

    const targetCamX = CONFIG.CAMERA_POS.x + viewX * 9.5;
    const targetCamY = CONFIG.CAMERA_POS.y + viewY * 1.8;
    this.camera.position.x +=
      (targetCamX - this.camera.position.x) * Math.min(1, dt * 8.5);
    this.camera.position.y +=
      (targetCamY - this.camera.position.y) * Math.min(1, dt * 8.5);

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }

    const lookX = CONFIG.CAMERA_LOOK.x + viewX * 19.5;
    const lookZ = CONFIG.CAMERA_LOOK.z - viewY * 9.5;
    this.camera.lookAt(lookX, CONFIG.CAMERA_LOOK.y, lookZ);

    // 一人称ライフルモデル（リロード傾けモーション＋発砲リコイル）
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleMesh.visible = false;
      }
    }
    this.recoilKick = Math.max(0, this.recoilKick - dt * 6.5);

    const showRifle = currentTool === "RIFLE" && !isZooming;
    this.weaponGroup.visible = showRifle;
    if (showRifle) {
      const swayX = Math.sin(this.elapsed * 2.1) * 0.004 - mouseNDC.x * 0.04;
      const swayY = Math.cos(this.elapsed * 4.2) * 0.003 - mouseNDC.y * 0.03;

      if (isReloading) {
        // 銃を傾けてマガジンを抜き差しする3Dリロードアクション
        const tilt = Math.sin(reloadProgress * Math.PI);
        const magDrop = Math.sin(reloadProgress * Math.PI);
        this.weaponGroup.position.set(
          0.26 + swayX,
          -0.31 - tilt * 0.05 + swayY,
          -0.52,
        );
        this.weaponGroup.rotation.set(0.25 * tilt, 0.22 * tilt, 0.58 * tilt);
        this.magMesh.position.y = -0.09 - magDrop * 0.14;
      } else {
        this.weaponGroup.position.set(
          0.32 + swayX,
          -0.25 + swayY + this.recoilKick * 0.03,
          -0.58 + this.recoilKick * 0.14,
        );
        this.weaponGroup.rotation.set(
          this.recoilKick * 0.22,
          -mouseNDC.x * 0.08,
          0,
        );
        this.magMesh.position.y = -0.09;
      }
    }

    const posAttr = this.rain.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i += 2) {
      let y1 = posAttr.getY(i) - 21 * dt;
      let y2 = posAttr.getY(i + 1) - 21 * dt;
      if (y1 < 0) {
        y1 += 24;
        y2 += 24;
      }
      posAttr.setY(i, y1);
      posAttr.setY(i + 1, y2);
    }
    posAttr.needsUpdate = true;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
