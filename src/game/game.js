import * as THREE from 'three';
import {
  BASE_SPEED,
  FALL_DEATH_Y,
  FAST_FALL_GRAVITY,
  GAME_STATE,
  GRAVITY,
  GROUND_Y,
  INPUT_BUFFER_TIME,
  JUMP_VELOCITY,
  LANES,
  LANE_SWITCH_SPEED,
  MAX_SPEED,
  PLAYER_HALF_DEPTH,
  PLAYER_HALF_WIDTH,
  PLAYER_SLIDE_HEIGHT,
  PLAYER_STAND_HEIGHT,
  SLIDE_DURATION,
  SPEED_ACCEL,
  STORAGE_KEYS,
} from './constants.js';
import { createGameTextures, disposeGameTextures } from './textures.js';
import { SoundEffects } from './audio.js';
import { ParticleSystem } from './particles.js';
import { MowgliCharacter } from './mowgli.js';
import { JungleWorld } from './world.js';
import { GameControls } from './controls.js';

const OBSTACLE_LABELS = {
  tiger: 'Ambushed by a Tiger!',
  boar: 'Charged by a Wild Boar!',
  snake: 'Bitten by a Jungle Snake!',
  scorpion: 'Stung by a Scorpion!',
  woodBlock: 'Crashed into a Wooden Block!',
  fallenTreeLow: 'Tripped on a Fallen Tree!',
  fallenTreeHigh: 'Hit an Overhead Log!',
  rock: 'Smashed into a Boulder!',
  water: 'Fell into the Water!',
  fall: 'Fell into a Jungle Gap!',
};

/**
 * Main controller for Mowgli Run:
 * Manages Three.js renderer, scene, game loop, physics, collision, camera & UI callbacks.
 */
export class MowgliRunGame {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui; // { onHud, onStateChange, onGameOver, onMuteChange }

    // Renderer tuned for consistent 60 FPS across PC and Android
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x76b8a2);

    this.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, this.aspect, 0.2, 260);

    // Core systems
    this.textures = createGameTextures();
    this.sound = new SoundEffects();
    this.particles = new ParticleSystem(this.scene, this.textures.particleSoft);
    this.world = new JungleWorld(this.scene, this.textures);
    this.mowgli = new MowgliCharacter(this.textures.shadowBlob);
    this.scene.add(this.mowgli.root);
    this.scene.add(this.mowgli.shadowBlob);

    this.mowgli.stepCallback = (inWater) => {
      if (this.state !== GAME_STATE.PLAYING) return;
      this.sound.playStep(inWater);
      if (inWater) {
        this.particles.emitSplash(this.playerX, GROUND_Y + 0.16, this.playerZ, 8);
      } else {
        this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ + 0.15, 3);
      }
    };

    // Saved records
    this.bestScore = this._readStorageInt(STORAGE_KEYS.BEST_SCORE);
    this.bestDistance = this._readStorageInt(STORAGE_KEYS.BEST_DIST);

    // Runtime state
    this.state = GAME_STATE.READY;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.elapsedTime = 0;
    this.hudTimer = 0;

    // Player physics state
    this.resetVars();

    // Camera state
    this.camX = 0;
    this.camY = 4.6;
    this.camZ = 7.6;
    this.shakeIntensity = 0;
    this.gameOverOrbit = 0;

    // Populate initial live scenic jungle (obstacle-free attract mode!)
    this.world.reset(true);
    this._syncReadyCamera(0);

    // Controls
    this.controls = new GameControls(canvas, {
      onLeft: () => this.requestLaneShift(-1),
      onRight: () => this.requestLaneShift(1),
      onJump: () => this.requestJump(),
      onSlide: () => this.requestSlide(),
      onPause: () => this.togglePause(),
      onConfirm: () => {
        if (this.state === GAME_STATE.READY || this.state === GAME_STATE.GAME_OVER) {
          this.startGame();
        } else if (this.state === GAME_STATE.PAUSED) {
          this.togglePause();
        }
      },
      shouldConfirmOnSpace: () =>
        this.state === GAME_STATE.READY || this.state === GAME_STATE.GAME_OVER,
    });

    this._onResize = this._onResize.bind(this);
    this._onVisibility = this._onVisibility.bind(this);
    this._loop = this._loop.bind(this);

    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._onVisibility);

    // Initial HUD emit
    this.ui.onMuteChange?.(this.sound.muted);
    this.ui.onStateChange?.(this.state);
    this._emitHud();

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _readStorageInt(key) {
    try {
      return Math.max(0, parseInt(localStorage.getItem(key) || '0', 10) || 0);
    } catch {
      return 0;
    }
  }

  _writeStorageInt(key, val) {
    try {
      localStorage.setItem(key, String(Math.floor(val)));
    } catch {
      // ignore storage errors
    }
  }

  resetVars() {
    this.lane = 1; // middle
    this.playerX = LANES[1];
    this.laneVelocityX = 0;
    this.playerY = GROUND_Y;
    this.playerZ = 0;
    this.velY = 0;
    this.speed = BASE_SPEED;
    this.isGrounded = true;
    this.activeJumpValid = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.fastFalling = false;
    this.inWater = false;
    this.groundHeight = GROUND_Y;

    // Input buffers for snappy combos
    this.jumpBuffer = 0;
    this.slideBuffer = 0;

    // Run stats
    this.distance = 0;
    this.score = 0;
    this.bonusScore = 0;
    this.nextMilestone = 250;
    this.deathMode = null;
    this.deathReason = '';
    this.deathTime = 0;
    this.gameOverTimer = 0;
    this.gameOverShown = false;
    this.shakeIntensity = 0;
    this.gameOverOrbit = 0;
  }

  // --- Public API ---

  startGame() {
    this.sound.unlock();
    this.resetVars();
    this.particles.reset();
    this.world.reset();
    this.mowgli.reset();
    this.state = GAME_STATE.PLAYING;
    this.camX = 0;
    this.camY = 4.6;
    this.camZ = 7.4;
    this.ui.onStateChange?.(this.state);
    this._emitHud();
  }

  togglePause() {
    if (this.state === GAME_STATE.PLAYING) {
      this.state = GAME_STATE.PAUSED;
      this.ui.onStateChange?.(this.state);
    } else if (this.state === GAME_STATE.PAUSED) {
      this.state = GAME_STATE.PLAYING;
      this.lastFrameTime = performance.now();
      this.ui.onStateChange?.(this.state);
    }
  }

  toggleMute() {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    this.ui.onMuteChange?.(muted);
  }

  requestLaneShift(delta) {
    if (this.state !== GAME_STATE.PLAYING) return;
    this.sound.unlock();
    const next = THREE.MathUtils.clamp(this.lane + delta, 0, 2);
    if (next !== this.lane) {
      this.lane = next;
      this.sound.playLaneSwitch();
      if (this.isGrounded && !this.inWater) {
        this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ, 3);
      }
    }
  }

  requestJump() {
    if (this.state !== GAME_STATE.PLAYING) return;
    this.sound.unlock();
    this.jumpBuffer = INPUT_BUFFER_TIME;
  }

  requestSlide() {
    if (this.state !== GAME_STATE.PLAYING) return;
    this.sound.unlock();
    this.slideBuffer = INPUT_BUFFER_TIME;
  }

  _executeJump() {
    this.jumpBuffer = 0;
    this.isGrounded = false;
    this.activeJumpValid = true;
    this.isSliding = false;
    this.slideTimer = 0;
    this.fastFalling = false;
    this.velY = JUMP_VELOCITY;
    this.mowgli.triggerJumpStretch();
    this.sound.playJump();
    if (this.inWater) {
      this.particles.emitSplash(this.playerX, GROUND_Y + 0.16, this.playerZ, 12);
    } else {
      this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ, 6);
    }
  }

  _executeSlide() {
    this.slideBuffer = 0;
    if (!this.isGrounded) {
      // Mid-air swipe down triggers crisp fast-fall straight into slide on landing
      this.fastFalling = true;
      this.velY = Math.min(this.velY, -14);
      this.slideTimer = SLIDE_DURATION;
      this.isSliding = true;
      this.sound.playSlide();
      return;
    }
    this.isSliding = true;
    this.slideTimer = SLIDE_DURATION;
    this.sound.playSlide();
    if (this.inWater) {
      this.particles.emitSplash(this.playerX, GROUND_Y + 0.16, this.playerZ, 10);
    } else {
      this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ, 6);
    }
  }

  // --- Loop & Update ---

  _loop(now) {
    this.rafId = requestAnimationFrame(this._loop);

    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.state === GAME_STATE.PAUSED) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedTime += dt;

    if (this.state === GAME_STATE.READY) {
      this._updateReadyAttract(dt);
    } else if (this.state === GAME_STATE.PLAYING) {
      this._updatePlaying(dt);
    } else if (this.state === GAME_STATE.GAME_OVER) {
      this._updateGameOver(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateReadyAttract(dt) {
    // Gentle scenic jungle jog behind Mowgli on the title screen!
    const previewSpeed = 10;
    this.playerZ -= previewSpeed * dt;
    this.world.update(dt, this.playerZ, 0, null, null, true);
    this.particles.update(dt, this.playerZ, this.elapsedTime);

    const gState = this.world.getGroundState(0, this.playerZ);
    this.mowgli.update(dt, {
      x: 0,
      y: GROUND_Y,
      z: this.playerZ,
      speed: previewSpeed,
      laneVelocityX: 0,
      isGrounded: true,
      isSliding: false,
      isDead: false,
      groundHeight: GROUND_Y,
      inWater: gState.inWater,
    });
    this._syncReadyCamera(dt);
  }

  _syncReadyCamera() {
    const sway = Math.sin(this.elapsedTime * 0.55) * 1.1;
    const targetX = sway;
    const targetY = 3.95 + Math.sin(this.elapsedTime * 0.8) * 0.2;
    const targetZ = this.playerZ + 6.9;
    this.camera.position.set(targetX, targetY, targetZ);
    this.camera.lookAt(0, 0.95, this.playerZ - 14);
  }

  _updatePlaying(dt) {
    // Gradual speed & difficulty ramp
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_ACCEL * dt);
    const difficulty = Math.min(1, (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED));

    // Advance forward along -Z
    const stepZ = this.speed * dt;
    this.playerZ -= stepZ;
    this.distance += stepZ;

    // Check active ground surface (solid road, water crossing, or carved chasm/bridge gap)
    const ground = this.world.getGroundState(this.playerX, this.playerZ);
    this.inWater = ground.inWater;
    this.groundHeight = ground.isGap ? -99 : ground.groundY;

    // Input buffer decay
    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (this.slideBuffer > 0) this.slideBuffer -= dt;

    // Water crossing / gap hazard enforcement:
    // - Player MUST initiate a valid jump BEFORE entering ANY water crossing, chasm, or broken bridge gap.
    // - Jumping is strictly forbidden once inside the hazard zone.
    // - Entering without a valid jump triggers immediate fall + Game Over (never snaps back up onto the far bank!).
    if (ground.isGap) {
      this.jumpBuffer = 0; // disallow late jump after entering water/gap
      const enteringWithoutJump =
        this.isGrounded || !this.activeJumpValid || (this.playerY <= GROUND_Y + 0.08 && this.velY <= 0);
      if (enteringWithoutJump) {
        this.isGrounded = false;
        this.isSliding = false;
        this.slideTimer = 0;
        this.activeJumpValid = false;
        this.velY = Math.min(this.velY, -4.5);
        this.particles.emitSplash(this.playerX, GROUND_Y + 0.12, this.playerZ, 22);
        this._triggerGameOver('fall', ground.isWaterHazard ? 'water' : 'fall');
        return;
      }
    }

    // Execute buffered jump ONLY on solid ground before any gap/water hazard
    if (this.jumpBuffer > 0 && this.isGrounded && !ground.isGap) {
      this._executeJump();
    }

    // Execute buffered slide
    if (this.slideBuffer > 0 && !this.isSliding && !ground.isGap) {
      this._executeSlide();
    }

    // Slide countdown (always terminates cleanly so Mowgli never gets stuck sliding)
    if (this.isSliding && this.isGrounded) {
      this.slideTimer -= dt;
      if (Math.random() < 0.35) {
        if (this.inWater) {
          this.particles.emitSplash(this.playerX, GROUND_Y + 0.16, this.playerZ, 2);
        } else {
          this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ + 0.25, 1);
        }
      }
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
      }
    }

    // Smooth responsive lateral lane switching
    const targetX = LANES[this.lane];
    const dx = targetX - this.playerX;
    const moveFactor = 1 - Math.exp(-LANE_SWITCH_SPEED * dt);
    const nextX = this.playerX + dx * moveFactor;
    this.laneVelocityX = (nextX - this.playerX) / dt;
    this.playerX = nextX;

    // Re-evaluate ground after lateral lane switch so stepping sideways into a gap/water catches immediately!
    const postGround = this.world.getGroundState(this.playerX, this.playerZ);
    this.inWater = postGround.inWater;
    this.groundHeight = postGround.isGap ? -99 : postGround.groundY;

    if (postGround.isGap) {
      this.jumpBuffer = 0;
      const touchingHazard =
        this.isGrounded || !this.activeJumpValid || (this.playerY <= GROUND_Y + 0.08 && this.velY <= 0);
      if (touchingHazard) {
        this.isGrounded = false;
        this.isSliding = false;
        this.slideTimer = 0;
        this.activeJumpValid = false;
        this.velY = Math.min(this.velY, -4.5);
        this.particles.emitSplash(this.playerX, GROUND_Y + 0.12, this.playerZ, 22);
        this._triggerGameOver('fall', postGround.isWaterHazard ? 'water' : 'fall');
        return;
      }
    }

    if (!this.isGrounded) {
      const g = this.fastFalling ? FAST_FALL_GRAVITY : GRAVITY;
      this.velY -= g * dt;
      this.playerY += this.velY * dt;

      // Landing on solid surface (reject snapping up if player somehow dropped deep below the lip)
      if (!postGround.isGap && this.playerY <= GROUND_Y && this.velY < 0) {
        if (!this.activeJumpValid || this.playerY < -0.35) {
          this.particles.emitSplash(this.playerX, GROUND_Y + 0.12, this.playerZ, 20);
          this._triggerGameOver('fall', 'fall');
          return;
        }
        this.playerY = GROUND_Y;
        this.velY = 0;
        this.isGrounded = true;
        this.activeJumpValid = false;
        this.fastFalling = false;
        this.mowgli.triggerLandSquash();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
        this.sound.playLand(this.inWater);
        if (this.inWater) {
          this.particles.emitSplash(this.playerX, GROUND_Y + 0.16, this.playerZ, 16);
        } else {
          this.particles.emitDust(this.playerX, GROUND_Y, this.playerZ, 8);
        }
      }

      // Fell into ravine/river below gap!
      if (this.playerY < FALL_DEATH_Y) {
        this._triggerGameOver('fall', 'fall');
        return;
      }
    }

    // Score progression (distance + speed multiplier + dodge bonuses)
    this.score = Math.floor(this.distance * (1 + difficulty * 0.5) + this.bonusScore);

    // Subtle milestone chime every 250m
    if (this.distance >= this.nextMilestone) {
      this.nextMilestone += 250;
      this.sound.playMilestone();
    }

    // Update world chunks & dynamic animals
    this.world.update(dt, this.playerZ, difficulty, this.sound, this.particles);

    // Check collisions against active obstacles
    this._checkCollisions();

    // Update character & particles
    this.mowgli.update(dt, {
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      speed: this.speed,
      laneVelocityX: this.laneVelocityX,
      isGrounded: this.isGrounded,
      isSliding: this.isSliding,
      isDead: false,
      groundHeight: this.groundHeight,
      inWater: this.inWater,
    });
    this.particles.update(dt, this.playerZ, this.elapsedTime);

    // Smooth third-person chase camera with dynamic speed FOV
    this._updateChaseCamera(dt, difficulty);

    // Throttled HUD updates (keeps DOM light & crisp)
    this.hudTimer += dt;
    if (this.hudTimer >= 0.06) {
      this.hudTimer = 0;
      this._emitHud();
    }
  }

  _checkCollisions() {
    // Hitbox strictly matches Mowgli's crouched slide vs standing pose
    const pMinX = this.playerX - PLAYER_HALF_WIDTH;
    const pMaxX = this.playerX + PLAYER_HALF_WIDTH;
    const pMinY = this.playerY;
    const crouched = this.isSliding && this.isGrounded;
    const pMaxY = this.playerY + (crouched ? PLAYER_SLIDE_HEIGHT : PLAYER_STAND_HEIGHT);
    const pMinZ = this.playerZ - PLAYER_HALF_DEPTH;
    const pMaxZ = this.playerZ + PLAYER_HALF_DEPTH;

    for (const seg of this.world.segments) {
      // Quick segment Z cull
      if (seg.zMax < this.playerZ - 26 || seg.zMin > this.playerZ + 12) continue;

      for (const obs of seg.obstacles) {
        if (!obs.active) continue;
        const ox = obs.mesh.position.x;
        const oz = obs.mesh.position.z;

        // Award clean dodge/jump/slide bonus when Mowgli safely passes an obstacle!
        if (!obs.passed && oz > this.playerZ + 1.2) {
          obs.passed = true;
          this.bonusScore += obs.category === 'high' || obs.category === 'low' ? 15 : 8;
          if (obs.category === 'high') {
            this.particles.emitLeaves(this.playerX, 1.35, this.playerZ, 5);
          }
          continue;
        }

        // Exact tight AABB overlap against visible obstacle geometry
        const oMinX = ox - obs.halfW;
        const oMaxX = ox + obs.halfW;
        const oMinY = obs.minY;
        const oMaxY = obs.maxY;
        const oMinZ = oz - obs.halfD;
        const oMaxZ = oz + obs.halfD;

        if (
          pMaxX > oMinX &&
          pMinX < oMaxX &&
          pMaxY > oMinY &&
          pMinY < oMaxY &&
          pMaxZ > oMinZ &&
          pMinZ < oMaxZ
        ) {
          this._triggerGameOver('hit', obs.type);
          return;
        }
      }
    }
  }

  _triggerGameOver(mode, reasonKey) {
    this.state = GAME_STATE.GAME_OVER;
    this.deathMode = mode;
    this.deathReason = OBSTACLE_LABELS[reasonKey] || 'Watch out for jungle hazards!';
    this.deathTime = 0;
    this.isSliding = false;
    this.slideTimer = 0;
    this.activeJumpValid = false;
    this.gameOverTimer = 0;
    this.gameOverShown = false;
    this.shakeIntensity = mode === 'hit' ? 0.68 : 0.35;

    if (mode === 'hit') {
      this.sound.playCrash();
      this.particles.emitCollision(this.playerX, this.playerY + 0.9, this.playerZ, 30);
    } else {
      this.sound.playFall();
      this.particles.emitSplash(this.playerX, -2.5, this.playerZ, 18);
    }

    // Persist best records
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this._writeStorageInt(STORAGE_KEYS.BEST_SCORE, this.bestScore);
    }
    const distInt = Math.floor(this.distance);
    if (distInt > this.bestDistance) {
      this.bestDistance = distInt;
      this._writeStorageInt(STORAGE_KEYS.BEST_DIST, this.bestDistance);
    }

    this._emitHud();
    this.ui.onStateChange?.(this.state);
  }

  _updateGameOver(dt) {
    this.deathTime += dt;
    this.gameOverTimer += dt;
    this.gameOverOrbit += dt * 0.5;

    if (this.deathMode === 'fall') {
      this.playerY = Math.max(-7.5, this.playerY - 12 * dt);
    }

    this.mowgli.update(dt, {
      x: this.playerX,
      y: this.playerY,
      z: this.playerZ,
      speed: 0,
      laneVelocityX: 0,
      isGrounded: false,
      isSliding: false,
      isDead: true,
      deathMode: this.deathMode,
      deathTime: this.deathTime,
      groundHeight: this.deathMode === 'fall' ? -99 : GROUND_Y,
      inWater: this.inWater,
    });

    this.particles.update(dt, this.playerZ, this.elapsedTime);

    // Dramatic pull-back camera shake fading smoothly
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;
    const targetZ = this.playerZ + 8.8;
    const targetX = this.playerX * 0.6 + Math.sin(this.gameOverOrbit) * 1.8;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetX, dt * 3.5) + sx;
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 5.2, dt * 3.0) + sy;
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, targetZ, dt * 3.5);
    this.camera.lookAt(this.playerX, Math.max(0.4, this.playerY + 0.8), this.playerZ - 2);

    if (!this.gameOverShown && this.gameOverTimer > 0.52) {
      this.gameOverShown = true;
      this.ui.onGameOver?.({
        score: this.score,
        distance: Math.floor(this.distance),
        bestScore: this.bestScore,
        bestDistance: this.bestDistance,
        reason: this.deathReason,
      });
    }
  }

  _updateChaseCamera(dt, difficulty) {
    // Dynamic portrait/landscape FOV adjustment so all 3 lanes stay crystal clear on phones!
    const aspect = this.aspect;
    const portraitBoost = aspect < 0.85 ? (0.85 - aspect) * 28 : 0;
    const targetFov = 60 + difficulty * 9 + portraitBoost;
    const nextFov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4));
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Gentle follow keeping Mowgli centered slightly low so obstacles far ahead read effortlessly
    const targetX = this.playerX * 0.62;
    const targetY = 4.65 + Math.max(0, this.playerY * 0.42) + (this.isSliding ? -0.35 : 0);
    const targetZ = this.playerZ + (aspect < 0.8 ? 8.6 : 7.5);

    this.camX = THREE.MathUtils.lerp(this.camX, targetX, Math.min(1, dt * 9.5));
    this.camY = THREE.MathUtils.lerp(this.camY, targetY, Math.min(1, dt * 7.5));
    this.camZ = THREE.MathUtils.lerp(this.camZ, targetZ, Math.min(1, dt * 16));

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity;

    this.camera.position.set(this.camX + sx, this.camY + sy, this.camZ);
    this.camera.lookAt(
      this.playerX * 0.48,
      1.35 + Math.max(0, this.playerY * 0.25),
      this.playerZ - 14
    );
  }

  _emitHud() {
    this.ui.onHud?.({
      score: this.score,
      distance: Math.floor(this.distance),
      speedKmh: Math.round(this.speed * 1.8), // pleasing arcade display scale (~32–76 km/h)
      bestScore: this.bestScore,
    });
  }

  _onResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _onVisibility() {
    if (document.hidden && this.state === GAME_STATE.PLAYING) {
      this.togglePause();
    }
  }

  dispose() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.controls.dispose();
    this.world.dispose();
    this.particles.dispose();
    this.mowgli.dispose();
    disposeGameTextures(this.textures);
    this.sound.dispose();
    this.renderer.dispose();
  }
}
