import * as THREE from 'three';
import { PALETTE, GROUND_Y } from './constants.js';

/**
 * Stylized articulated 3D Mowgli character facing away from the chase camera (-Z).
 * Features expressive procedural running, jumping, sliding, lane-banking,
 * landing squash-and-stretch, and stumble/fall animations.
 */
export class MowgliCharacter {
  constructor(shadowTexture) {
    this.root = new THREE.Group();
    this.bodyPivot = new THREE.Group();
    this.root.add(this.bodyPivot);

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: PALETTE.skin,
      roughness: 0.68,
      metalness: 0.04,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: PALETTE.hair,
      roughness: 0.85,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: PALETTE.loincloth,
      roughness: 0.72,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      roughness: 0.4,
      metalness: 0.45,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x45b03f,
      roughness: 0.65,
    });

    // --- Pelvis / Hips & Red Loincloth ---
    this.hips = new THREE.Group();
    this.hips.position.y = 0.82;
    this.bodyPivot.add(this.hips);

    const clothBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.27, 0.28, 10),
      clothMat
    );
    clothBase.castShadow = true;
    this.hips.add(clothBase);

    // Iconic trailing red sash flap (visible from behind, flutters backward toward +Z)
    this.clothFlap = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.28, 0.05),
      clothMat
    );
    this.clothFlap.position.set(0, -0.06, 0.24);
    this.clothFlap.rotation.x = -0.25;
    this.clothFlap.castShadow = true;
    this.hips.add(this.clothFlap);

    // Gold waist cord
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.025, 6, 14), goldMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.12;
    this.hips.add(belt);

    // --- Torso ---
    this.torso = new THREE.Group();
    this.torso.position.y = 0.14;
    this.hips.add(this.torso);

    const chest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.2, 0.52, 10),
      skinMat
    );
    chest.position.y = 0.26;
    chest.castShadow = true;
    this.torso.add(chest);

    // Tiny jungle necklace/cord across back & chest
    const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 12), goldMat);
    necklace.rotation.x = Math.PI / 2 - 0.12;
    necklace.position.set(0, 0.5, 0.01);
    this.torso.add(necklace);

    // --- Head & Hair ---
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.12, 8), skinMat);
    neck.position.y = 0.04;
    this.head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
    cranium.position.y = 0.24;
    cranium.scale.set(0.96, 1.04, 1.0);
    cranium.castShadow = true;
    this.head.add(cranium);

    // Ears
    const earGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const leftEar = new THREE.Mesh(earGeo, skinMat);
    leftEar.position.set(-0.22, 0.23, 0);
    const rightEar = new THREE.Mesh(earGeo, skinMat);
    rightEar.position.set(0.22, 0.23, 0);
    this.head.add(leftEar, rightEar);

    // Messy jungle hair cap + spiky tufts (iconic silhouette from behind!)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat
    );
    hairCap.position.set(0, 0.26, 0.02);
    hairCap.rotation.x = 0.28;
    hairCap.castShadow = true;
    this.head.add(hairCap);

    // Back hair volume so rear view looks super expressive
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.18), hairMat);
    hairBack.position.set(0, 0.21, 0.17);
    hairBack.rotation.x = 0.16;
    hairBack.castShadow = true;
    this.head.add(hairBack);

    const tuftGeo = new THREE.ConeGeometry(0.08, 0.19, 6);
    const tufts = [
      [0, 0.49, 0.05, -0.35, 0],
      [-0.12, 0.45, 0.08, -0.2, 0.35],
      [0.12, 0.45, 0.08, -0.2, -0.35],
      [0, 0.39, 0.22, 0.9, 0],
    ];
    tufts.forEach(([x, y, z, rx, rz]) => {
      const t = new THREE.Mesh(tuftGeo, hairMat);
      t.position.set(x, y, z);
      t.rotation.set(rx, 0, rz);
      this.head.add(t);
    });

    // Green jungle leaf headband accent
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.024, 6, 16), clothMat);
    headband.rotation.x = Math.PI / 2 - 0.16;
    headband.position.set(0, 0.31, 0.01);
    this.head.add(headband);

    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 5), leafMat);
    leaf.position.set(0.23, 0.35, 0.08);
    leaf.rotation.z = -0.65;
    leaf.rotation.x = 0.25;
    this.head.add(leaf);

    // --- Arms ---
    this.leftArm = this._buildArm(skinMat, goldMat);
    this.leftArm.position.set(-0.29, 0.45, 0);
    this.torso.add(this.leftArm);

    this.rightArm = this._buildArm(skinMat, goldMat);
    this.rightArm.position.set(0.29, 0.45, 0);
    this.torso.add(this.rightArm);

    // --- Legs ---
    this.leftLeg = this._buildLeg(skinMat);
    this.leftLeg.position.set(-0.14, -0.06, 0);
    this.hips.add(this.leftLeg);

    this.rightLeg = this._buildLeg(skinMat);
    this.rightLeg.position.set(0.14, -0.06, 0);
    this.hips.add(this.rightLeg);

    // --- Projected Contact Shadow (crucial for jumping depth perception!) ---
    const shadowGeo = new THREE.PlaneGeometry(1.35, 1.35);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.shadowBlob = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = GROUND_Y + 0.03;

    // Animation state (smooth pose blending for run <-> slide <-> jump)
    this.runCycle = 0;
    this.squashY = 1;
    this.squashXZ = 1;
    this.slideBlend = 0;
    this.airBlend = 0;
    this.stepCallback = null;
    this.lastStepSign = 1;
  }

  _buildArm(skinMat, goldMat) {
    const shoulder = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.3, 8), skinMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    // Small jungle wristband on forearm pivot
    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.28, 8), skinMat);
    lower.position.y = -0.13;
    lower.castShadow = true;
    elbow.add(lower);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.045, 8), goldMat);
    band.position.y = -0.2;
    elbow.add(band);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 7, 7), skinMat);
    hand.position.y = -0.28;
    elbow.add(hand);

    shoulder.userData.elbow = elbow;
    return shoulder;
  }

  _buildLeg(skinMat) {
    const hip = new THREE.Group();
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.39, 8), skinMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.37;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.36, 8), skinMat);
    shin.position.y = -0.17;
    shin.castShadow = true;
    knee.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.23), skinMat);
    foot.position.set(0, -0.35, -0.05);
    foot.castShadow = true;
    knee.add(foot);

    hip.userData.knee = knee;
    return hip;
  }

  triggerLandSquash() {
    this.squashY = 0.74;
    this.squashXZ = 1.18;
  }

  triggerJumpStretch() {
    this.squashY = 1.18;
    this.squashXZ = 0.88;
  }

  reset() {
    this.runCycle = 0;
    this.squashY = 1;
    this.squashXZ = 1;
    this.slideBlend = 0;
    this.airBlend = 0;
    this.lastStepSign = 1;
    this.bodyPivot.rotation.set(0, 0, 0);
    this.bodyPivot.position.set(0, 0, 0);
    this.bodyPivot.scale.set(1, 1, 1);
    this.hips.position.y = 0.82;
    this.hips.rotation.set(0, 0, 0);
    this.torso.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.leftLeg.rotation.set(0, 0, 0);
    this.leftLeg.userData.knee.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.rightLeg.userData.knee.rotation.set(0, 0, 0);
    this.leftArm.rotation.set(0, 0, 0);
    this.leftArm.userData.elbow.rotation.set(0, 0, 0);
    this.rightArm.rotation.set(0, 0, 0);
    this.rightArm.userData.elbow.rotation.set(0, 0, 0);
    this.clothFlap.rotation.set(-0.25, 0, 0);
  }

  update(dt, state) {
    const {
      x,
      y,
      z,
      speed,
      laneVelocityX,
      isGrounded,
      isSliding,
      isDead,
      deathMode,
      deathTime,
      groundHeight,
      inWater,
    } = state;

    this.root.position.set(x, y, z);

    // Update projected shadow blob on actual ground below Mowgli
    if (groundHeight > -2.0) {
      this.shadowBlob.visible = true;
      const heightAboveGround = Math.max(0, y - groundHeight);
      const scale = Math.max(0.42, 1 - heightAboveGround * 0.14);
      this.shadowBlob.position.set(x, groundHeight + (inWater ? 0.19 : 0.03), z);
      this.shadowBlob.scale.set(scale, scale, 1);
      this.shadowBlob.material.opacity = Math.max(0.18, 0.72 - heightAboveGround * 0.14);
    } else {
      this.shadowBlob.visible = false;
    }

    // Spring squash-and-stretch back to 1
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);
    this.squashXZ += (1 - this.squashXZ) * Math.min(1, dt * 14);
    this.bodyPivot.scale.set(this.squashXZ, this.squashY, this.squashXZ);

    // Death tumble / fall animation
    if (isDead) {
      if (deathMode === 'fall') {
        this.torso.rotation.x = THREE.MathUtils.lerp(this.torso.rotation.x, -0.5, dt * 8);
        this.leftArm.rotation.x = -2.3 + Math.sin(deathTime * 18) * 0.4;
        this.rightArm.rotation.x = -2.3 - Math.sin(deathTime * 18) * 0.4;
        this.leftLeg.rotation.x = 0.5 + Math.sin(deathTime * 14) * 0.3;
        this.rightLeg.rotation.x = -0.3 - Math.sin(deathTime * 14) * 0.3;
      } else {
        const fallAngle = Math.min(Math.PI * 0.48, deathTime * 4.8);
        this.bodyPivot.rotation.x = fallAngle;
        this.bodyPivot.position.y = Math.max(0, Math.sin(deathTime * 8) * 0.25);
        this.leftArm.rotation.x = -1.6;
        this.rightArm.rotation.x = -1.2;
      }
      return;
    }

    // Smooth athletic bank into lane switches (negative Z-rot leans right/+X)
    const bankTarget = THREE.MathUtils.clamp(-laneVelocityX * 0.032, -0.36, 0.36);
    this.bodyPivot.rotation.z += (bankTarget - this.bodyPivot.rotation.z) * Math.min(1, dt * 14);
    this.bodyPivot.rotation.y += (bankTarget * 0.65 - this.bodyPivot.rotation.y) * Math.min(1, dt * 12);

    // Smoothly blend pose weights so transitions between run, jump, and slide never snap or stick
    const blendRate = Math.min(1, dt * 16);
    const targetSlide = isSliding && isGrounded ? 1 : 0;
    const targetAir = !isGrounded ? 1 : 0;
    this.slideBlend += (targetSlide - this.slideBlend) * blendRate;
    this.airBlend += (targetAir - this.airBlend) * Math.min(1, dt * 13);

    // Advance forward running cycle synchronized to ground travel speed
    const cadence = 6.6 + speed * 0.28;
    if (isGrounded && !isSliding) {
      this.runCycle += dt * cadence;
      const s = Math.sin(this.runCycle);
      const sign = s >= 0 ? 1 : -1;
      if (sign !== this.lastStepSign) {
        this.lastStepSign = sign;
        if (this.stepCallback) this.stepCallback(inWater);
      }
    }

    // --- 1. Running Pose (Three.js right-hand rule around +X) ---
    // NOTE for downward-hanging limbs (-Y):
    //   +rotation.x swings FORWARD (-Z),  -rotation.x swings BACKWARD (+Z).
    //   Real knees bend BACKWARD (negative X), real elbows bend FORWARD (positive X).
    // NOTE for upward torso (+Y):
    //   -rotation.x leans FORWARD (-Z),   +rotation.x leans BACKWARD (+Z).
    const s = Math.sin(this.runCycle);
    const c = Math.cos(this.runCycle);
    const speedLean = Math.min(0.12, Math.max(0, speed - 17) * 0.004);

    let hipY = 0.8 + Math.abs(c) * (inWater ? 0.11 : 0.085);
    let hipRX = 0;
    let hipRY = -s * 0.12;
    let torsoRX = -0.22 - speedLean; // lean forward into the run (-Z)
    let torsoRY = s * 0.14;
    let headRX = 0.18; // counter-tilt slightly so eyes face straight down the path
    let headRY = -s * 0.05;

    const highKnee = inWater ? 0.18 : 0;
    let lLegRX = s * (0.82 + highKnee);
    // Knee bends strictly backward (<= 0): straighter on forward reach (s>0), bent on rear kick (s<0)
    let lKneeRX = -0.14 - Math.max(0, -s * 1.05 + 0.18);
    let rLegRX = -s * (0.82 + highKnee);
    let rKneeRX = -0.14 - Math.max(0, s * 1.05 + 0.18);

    // Opposite arms swing naturally with elbows bent strictly forward (> 0)
    let lArmRX = -s * 0.78 - 0.06;
    let lArmRZ = -0.14;
    let lElbowRX = 0.78 + Math.max(0, -s * 0.42);
    let rArmRX = s * 0.78 - 0.06;
    let rArmRZ = 0.14;
    let rElbowRX = 0.78 + Math.max(0, s * 0.42);

    let flapRX = -0.34 - Math.abs(s) * 0.22; // flutter backward behind Mowgli (+Z)
    let flapRZ = c * 0.12;

    // --- 2. Blend into Airborne Jump Pose (smooth takeoff -> tuck -> landing prep) ---
    if (this.airBlend > 0.005) {
      const a = this.airBlend;
      const lerp = THREE.MathUtils.lerp;
      hipY = lerp(hipY, 0.88, a);
      hipRX = lerp(hipRX, -0.08, a);
      hipRY = lerp(hipRY, 0, a);
      torsoRX = lerp(torsoRX, -0.26, a);
      torsoRY = lerp(torsoRY, 0, a);
      headRX = lerp(headRX, 0.2, a);
      headRY = lerp(headRY, 0, a);

      // Lead knee tucked forward & upward; trailing leg stretched back with backward knee bend
      lLegRX = lerp(lLegRX, 0.96, a);
      lKneeRX = lerp(lKneeRX, -1.18, a);
      rLegRX = lerp(rLegRX, -0.62, a);
      rKneeRX = lerp(rKneeRX, -0.82, a);

      // Athletic airborne arms with forward-bent elbows
      lArmRX = lerp(lArmRX, 1.05, a);
      lArmRZ = lerp(lArmRZ, -0.34, a);
      lElbowRX = lerp(lElbowRX, 0.92, a);
      rArmRX = lerp(rArmRX, -0.58, a);
      rArmRZ = lerp(rArmRZ, 0.34, a);
      rElbowRX = lerp(rElbowRX, 0.72, a);

      flapRX = lerp(flapRX, -0.68, a);
      flapRZ = lerp(flapRZ, 0, a);
    }

    // --- 3. Blend into Sleek Forward-Facing Crouching Slide ---
    // Keeps Mowgli upright-forward facing, hips & both legs cleanly above ground (y >= 0.05m),
    // and entire hair tuft (~1.04m) visually BELOW overhead logs (bottom edge at 1.12m).
    if (this.slideBlend > 0.005) {
      const k = this.slideBlend;
      const lerp = THREE.MathUtils.lerp;
      hipY = lerp(hipY, 0.35, k);
      hipRX = lerp(hipRX, 0, k);
      hipRY = lerp(hipRY, 0, k);
      torsoRX = lerp(torsoRX, -1.36, k); // sleek low athletic forward crouch facing -Z
      torsoRY = lerp(torsoRY, 0, k);
      headRX = lerp(headRX, 1.14, k); // eyes look straight ahead down the jungle path
      headRY = lerp(headRY, 0, k);

      // Leading right leg glides straight forward above ground; left leg tucks naturally behind
      rLegRX = lerp(rLegRX, 1.36, k);
      rKneeRX = lerp(rKneeRX, -0.08, k);
      lLegRX = lerp(lLegRX, -1.12, k);
      lKneeRX = lerp(lKneeRX, -0.4, k);

      // Arms sweep back/out for low-profile balance (forward-bent elbows)
      lArmRX = lerp(lArmRX, -0.82, k);
      lArmRZ = lerp(lArmRZ, -0.45, k);
      lElbowRX = lerp(lElbowRX, 0.58, k);
      rArmRX = lerp(rArmRX, -0.82, k);
      rArmRZ = lerp(rArmRZ, 0.45, k);
      rElbowRX = lerp(rElbowRX, 0.58, k);

      flapRX = lerp(flapRX, -1.18, k);
      flapRZ = lerp(flapRZ, 0, k);
    }

    // Apply final blended pose
    this.hips.position.y = hipY;
    this.hips.rotation.set(hipRX, hipRY, 0);
    this.torso.rotation.set(torsoRX, torsoRY, 0);
    this.head.rotation.set(headRX, headRY, 0);

    this.leftLeg.rotation.x = lLegRX;
    this.leftLeg.userData.knee.rotation.x = lKneeRX;
    this.rightLeg.rotation.x = rLegRX;
    this.rightLeg.userData.knee.rotation.x = rKneeRX;

    this.leftArm.rotation.set(lArmRX, 0, lArmRZ);
    this.leftArm.userData.elbow.rotation.x = lElbowRX;
    this.rightArm.rotation.set(rArmRX, 0, rArmRZ);
    this.rightArm.userData.elbow.rotation.x = rElbowRX;

    this.clothFlap.rotation.x = flapRX;
    this.clothFlap.rotation.z = flapRZ;
  }

  dispose() {
    const seen = new Set();
    const disposeObj = (obj) => {
      if (obj.geometry && !seen.has(obj.geometry)) {
        seen.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material && !seen.has(obj.material)) {
        seen.add(obj.material);
        obj.material.dispose();
      }
    };
    this.root.traverse(disposeObj);
    disposeObj(this.shadowBlob);
  }
}
