import * as THREE from "three";
import { CONFIG } from "./config.js";

export class TrapManager {
  constructor(scene, sound, onImpact) {
    this.scene = scene;
    this.sound = sound;
    this.onImpact = onImpact;
    this.activeTraps = [];
  }

  dropAt(point) {
    this.sound.playDropWhistle();

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.9, 1.0),
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.4,
        metalness: 0.6,
      }),
    );
    box.position.set(point.x, 20, point.z);
    box.castShadow = true;
    this.scene.add(box);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(CONFIG.TRAP_RADIUS - 0.16, CONFIG.TRAP_RADIUS, 36),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(point.x, 0.26, point.z);
    this.scene.add(ring);

    this.activeTraps.push({
      box,
      ring,
      target: point.clone(),
      elapsed: 0,
    });
  }

  update(dt) {
    for (let i = this.activeTraps.length - 1; i >= 0; i--) {
      const t = this.activeTraps[i];
      t.elapsed += dt;
      const progress = Math.min(1, t.elapsed / CONFIG.TRAP_DELAY);

      const eased = progress * progress;
      t.box.position.y = 20 * (1 - eased) + 0.55;
      t.box.rotation.z = progress * 0.45;
      t.ring.material.opacity = 0.4 + Math.sin(progress * Math.PI * 6) * 0.4;

      if (progress >= 1) {
        this.scene.remove(t.box);
        this.scene.remove(t.ring);
        t.box.geometry.dispose();
        t.box.material.dispose();
        t.ring.geometry.dispose();
        t.ring.material.dispose();
        this.activeTraps.splice(i, 1);

        if (this.onImpact) {
          this.onImpact(t.target);
        }
      }
    }
  }

  reset() {
    for (const t of this.activeTraps) {
      this.scene.remove(t.box);
      this.scene.remove(t.ring);
    }
    this.activeTraps = [];
  }
}
