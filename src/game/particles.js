import * as THREE from 'three';

// Pooled sprite-based particle system for dust, water splashes, leaves, sparks & ambient fireflies.
// Zero per-frame allocations and idle GPU upload skipping => silky 60 FPS on PC and Android.

const MAX_PARTICLES = 260;

export class ParticleSystem {
  constructor(scene, softTexture) {
    this.scene = scene;
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.lifetimes = new Float32Array(MAX_PARTICLES);
    this.maxLifetimes = new Float32Array(MAX_PARTICLES);
    this.velocities = new Float32Array(MAX_PARTICLES * 3);
    this.gravities = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;
    this.activeCount = 0;

    // Hide all slots initially
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.positions[i * 3 + 1] = -999;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 0.42,
      map: softTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);

    // Floating sunlit jungle pollen / fireflies anchored around player
    this._createAmbientMotes(softTexture);
  }

  _createAmbientMotes(softTexture) {
    const count = 70;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.moteSeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = (Math.random() - 0.5) * 28;
      pos[i3 + 1] = 0.8 + Math.random() * 8.5;
      pos[i3 + 2] = -Math.random() * 55 + 6;
      const warm = Math.random() > 0.35;
      col[i3] = warm ? 1.0 : 0.72;
      col[i3 + 1] = warm ? 0.92 : 1.0;
      col[i3 + 2] = warm ? 0.48 : 0.62;
      this.moteSeeds[i] = Math.random() * Math.PI * 2;
    }
    this.moteGeo = new THREE.BufferGeometry();
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.moteMat = new THREE.PointsMaterial({
      size: 0.24,
      map: softTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(this.moteGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  _spawn(x, y, z, vx, vy, vz, life, r, g, b, gravity = 12) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    if (this.lifetimes[i] <= 0) {
      this.activeCount += 1;
    }

    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    this.colors[i3] = r;
    this.colors[i3 + 1] = g;
    this.colors[i3 + 2] = b;

    this.lifetimes[i] = life;
    this.maxLifetimes[i] = life;
    this.gravities[i] = gravity;
  }

  emitDust(x, y, z, count = 4, color = [0.76, 0.59, 0.38]) {
    for (let i = 0; i < count; i++) {
      this._spawn(
        x + (Math.random() - 0.5) * 0.45,
        y + 0.08 + Math.random() * 0.14,
        z + (Math.random() - 0.5) * 0.35,
        (Math.random() - 0.5) * 1.8,
        0.9 + Math.random() * 1.6,
        1.2 + Math.random() * 1.8,
        0.34 + Math.random() * 0.25,
        color[0],
        color[1],
        color[2],
        2.5
      );
    }
  }

  emitSplash(x, y, z, count = 10) {
    for (let i = 0; i < count; i++) {
      const bright = Math.random() > 0.35;
      this._spawn(
        x + (Math.random() - 0.5) * 0.5,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 4.4,
        2.6 + Math.random() * 3.8,
        (Math.random() - 0.5) * 3.5 + 1.0,
        0.42 + Math.random() * 0.24,
        bright ? 0.85 : 0.38,
        bright ? 0.96 : 0.82,
        1.0,
        14.0
      );
    }
  }

  emitLeaves(x, y, z, count = 8) {
    for (let i = 0; i < count; i++) {
      const gold = Math.random() > 0.68;
      this._spawn(
        x + (Math.random() - 0.5) * 0.8,
        y + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 4.5,
        1.5 + Math.random() * 3.2,
        (Math.random() - 0.5) * 2.5,
        0.55 + Math.random() * 0.35,
        gold ? 0.85 : 0.28,
        gold ? 0.68 : 0.72,
        gold ? 0.22 : 0.2,
        5.5
      );
    }
  }

  emitCollision(x, y, z, count = 26) {
    for (let i = 0; i < count; i++) {
      const spark = Math.random() > 0.42;
      this._spawn(
        x + (Math.random() - 0.5) * 0.5,
        y + 0.2 + Math.random() * 0.6,
        z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 9.5,
        2.5 + Math.random() * 6.5,
        (Math.random() - 0.5) * 7.5,
        0.45 + Math.random() * 0.42,
        spark ? 1.0 : 0.68,
        spark ? 0.82 : 0.46,
        spark ? 0.24 : 0.25,
        16.0
      );
    }
  }

  update(dt, playerZ, elapsedTime) {
    if (this.activeCount > 0) {
      let dirty = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (this.lifetimes[i] <= 0) continue;
        dirty = true;
        const i3 = i * 3;
        this.lifetimes[i] -= dt;
        if (this.lifetimes[i] <= 0) {
          this.positions[i3 + 1] = -999;
          this.activeCount -= 1;
          continue;
        }
        this.velocities[i3 + 1] -= this.gravities[i] * dt;
        this.positions[i3] += this.velocities[i3] * dt;
        this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
        this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

        // Fade brightness smoothly near end of life
        const ratio = this.lifetimes[i] / this.maxLifetimes[i];
        if (ratio < 0.35) {
          const fade = 0.94 + (ratio / 0.35) * 0.06;
          this.colors[i3] *= fade;
          this.colors[i3 + 1] *= fade;
          this.colors[i3 + 2] *= fade;
        }
      }

      if (dirty) {
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.attributes.color.needsUpdate = true;
      }
    }

    // Move ambient sunlit motes/fireflies gently along with player
    const mPos = this.moteGeo.attributes.position.array;
    for (let i = 0; i < this.moteSeeds.length; i++) {
      const i3 = i * 3;
      const s = this.moteSeeds[i];
      mPos[i3] += Math.sin(elapsedTime * 0.9 + s) * dt * 0.55;
      mPos[i3 + 1] += Math.cos(elapsedTime * 1.15 + s * 1.3) * dt * 0.32;
      if (mPos[i3 + 2] > playerZ + 10) {
        mPos[i3 + 2] -= 62;
        mPos[i3] = (Math.random() - 0.5) * 28;
        mPos[i3 + 1] = 1.0 + Math.random() * 7.5;
      } else if (mPos[i3 + 2] < playerZ - 58) {
        mPos[i3 + 2] += 62;
      }
    }
    this.moteGeo.attributes.position.needsUpdate = true;
  }

  reset() {
    if (this.activeCount === 0) return;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.lifetimes[i] = 0;
      this.positions[i * 3 + 1] = -999;
    }
    this.activeCount = 0;
    this.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points, this.motes);
    this.geometry.dispose();
    this.material.dispose();
    this.moteGeo.dispose();
    this.moteMat.dispose();
  }
}
