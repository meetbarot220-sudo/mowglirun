import * as THREE from 'three';
import { LANE_WIDTH, LANES, GROUND_Y } from './constants.js';

/**
 * Pooled factory and updater for all Mowgli Run jungle obstacles (animals + environmental).
 * - Shares all primitive BufferGeometries & Materials across instances (zero GPU leaks).
 * - Reuses obstacle rigs from an object pool across endless segment recycling (zero GC spikes).
 * - Every obstacle defines a tight hitbox directly from its rendered mesh dimensions so
 *   collision detection is fair, crisp, and never creates invisible obstacles.
 *
 * Categories:
 *  - 'solid': Dodge lane (rock, woodBlock, tiger, boar)
 *  - 'low':   Jump over OR dodge lane (fallenTreeLow, snake, scorpion)
 *  - 'high':  Slide under OR dodge lane (fallenTreeHigh)
 */
export class ObstacleFactory {
  constructor(textures) {
    this.textures = textures;
    this.pool = new Map(); // key: `${type}:${span}` -> ObstacleEntry[]

    // Shared materials (low draw-call / memory overhead for Android & PC)
    this.mats = {
      tiger: new THREE.MeshStandardMaterial({
        map: textures.tigerFur,
        roughness: 0.72,
      }),
      tigerWhite: new THREE.MeshStandardMaterial({ color: 0xf7ead2, roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1a130e, roughness: 0.7 }),
      amberEye: new THREE.MeshStandardMaterial({
        color: 0xffd24a,
        emissive: 0xff9b00,
        emissiveIntensity: 0.9,
      }),
      boarBody: new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.88 }),
      boarMane: new THREE.MeshStandardMaterial({ color: 0x221712, roughness: 0.95 }),
      tusk: new THREE.MeshStandardMaterial({ color: 0xf5ebd2, roughness: 0.45 }),
      snakeBody: new THREE.MeshStandardMaterial({ color: 0x2d8a3e, roughness: 0.45, metalness: 0.08 }),
      snakeBelly: new THREE.MeshStandardMaterial({ color: 0xd9c255, roughness: 0.55 }),
      snakeEye: new THREE.MeshStandardMaterial({
        color: 0xff4526,
        emissive: 0xcc2000,
        emissiveIntensity: 0.7,
      }),
      scorpShell: new THREE.MeshStandardMaterial({ color: 0x2f1812, roughness: 0.35, metalness: 0.25 }),
      scorpAmber: new THREE.MeshStandardMaterial({
        color: 0xd46a1c,
        emissive: 0x6b2600,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      }),
      bark: new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.92 }),
      woodCrate: new THREE.MeshStandardMaterial({ map: textures.woodCrate, roughness: 0.82 }),
      stone: new THREE.MeshStandardMaterial({ map: textures.stone, roughness: 0.9 }),
      moss: new THREE.MeshStandardMaterial({ color: 0x458b35, roughness: 0.9 }),
      shadow: new THREE.MeshBasicMaterial({
        map: textures.shadowBlob,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      }),
    };

    // Shared reusable geometries (eliminates continuous BufferGeometry allocations & GPU leaks)
    this.geos = {
      shadow: new THREE.PlaneGeometry(2.0, 2.2),
      tigerBody: new THREE.BoxGeometry(0.92, 0.72, 1.85),
      tigerBelly: new THREE.BoxGeometry(0.7, 0.14, 1.55),
      tigerChest: new THREE.SphereGeometry(0.5, 10, 8),
      tigerSkull: new THREE.BoxGeometry(0.66, 0.54, 0.58),
      tigerMuzzle: new THREE.BoxGeometry(0.36, 0.24, 0.26),
      tigerNose: new THREE.BoxGeometry(0.14, 0.1, 0.1),
      tigerEye: new THREE.SphereGeometry(0.06, 7, 7),
      tigerEar: new THREE.ConeGeometry(0.12, 0.2, 5),
      tigerLeg: new THREE.BoxGeometry(0.22, 0.62, 0.24),
      tigerTail: new THREE.CylinderGeometry(0.05, 0.075, 1.1, 6),
      boarBody: new THREE.BoxGeometry(0.95, 0.72, 1.42),
      boarMane: new THREE.BoxGeometry(0.24, 0.24, 1.32),
      boarSnout: new THREE.CylinderGeometry(0.22, 0.34, 0.45, 8),
      boarTusk: new THREE.ConeGeometry(0.065, 0.42, 6),
      boarEye: new THREE.SphereGeometry(0.055, 6, 6),
      boarLeg: new THREE.BoxGeometry(0.2, 0.38, 0.2),
      snakeCoil1: new THREE.TorusGeometry(0.54, 0.15, 8, 18),
      snakeCoil2: new THREE.TorusGeometry(0.36, 0.12, 8, 16),
      snakeStalk: new THREE.CylinderGeometry(0.09, 0.13, 0.52, 8),
      snakeHood: new THREE.SphereGeometry(0.28, 10, 8),
      snakeHoodFront: new THREE.SphereGeometry(0.19, 8, 8),
      snakeHead: new THREE.BoxGeometry(0.22, 0.14, 0.26),
      snakeEye: new THREE.SphereGeometry(0.036, 6, 6),
      scorpThorax: new THREE.BoxGeometry(0.82, 0.28, 0.96),
      scorpStripe: new THREE.BoxGeometry(0.66, 0.08, 0.76),
      scorpLeg: new THREE.BoxGeometry(0.45, 0.08, 0.09),
      scorpArm: new THREE.BoxGeometry(0.16, 0.14, 0.46),
      scorpClaw: new THREE.SphereGeometry(0.17, 7, 7),
      scorpT1: new THREE.CylinderGeometry(0.11, 0.15, 0.44, 6),
      scorpT2: new THREE.CylinderGeometry(0.08, 0.11, 0.46, 6),
      scorpStinger: new THREE.ConeGeometry(0.08, 0.26, 6),
      woodCrate: new THREE.BoxGeometry(LANE_WIDTH * 0.78, 1.65, 1.15),
      woodCap: new THREE.BoxGeometry(LANE_WIDTH * 0.8, 0.18, 1.2),
      rockMain: new THREE.DodecahedronGeometry(0.98, 0),
      rockSub: new THREE.DodecahedronGeometry(0.56, 0),
      rockMoss: new THREE.SphereGeometry(0.55, 8, 6),
      logTuft: new THREE.SphereGeometry(0.24, 7, 6),
      highLogPost: new THREE.CylinderGeometry(0.2, 0.26, 1.82, 7),
      highLogLeaf: new THREE.ConeGeometry(0.18, 0.45, 5),
    };
    this._spanGeoCache = new Map();
  }

  _getGeo(key, factory) {
    let geo = this._spanGeoCache.get(key);
    if (!geo) {
      geo = factory();
      this._spanGeoCache.set(key, geo);
    }
    return geo;
  }

  _addShadow(parent, w = 1.6, d = 1.8) {
    const s = new THREE.Mesh(this.geos.shadow, this.mats.shadow);
    s.rotation.x = -Math.PI / 2;
    s.position.y = 0.03;
    s.scale.set(w / 2, d / 2.2, 1);
    parent.add(s);
  }

  create(type, lane, worldZ, extra = {}) {
    const span = extra.span || 1;
    const poolKey = `${type}:${span}`;
    const bucket = this.pool.get(poolKey);
    let entry = bucket && bucket.length > 0 ? bucket.pop() : null;

    if (!entry) {
      switch (type) {
        case 'tiger':
          entry = this._buildTiger();
          break;
        case 'boar':
          entry = this._buildBoar();
          break;
        case 'snake':
          entry = this._buildSnake();
          break;
        case 'scorpion':
          entry = this._buildScorpion();
          break;
        case 'woodBlock':
          entry = this._buildWoodBlock();
          break;
        case 'rock':
          entry = this._buildRock();
          break;
        case 'fallenTreeLow':
          entry = this._buildFallenTreeLow(span);
          break;
        case 'fallenTreeHigh':
          entry = this._buildFallenTreeHigh(span);
          break;
        default:
          entry = this._buildRock();
      }
      entry.poolKey = poolKey;
      entry.type = type;
      entry.span = span;
    }

    // Reset dynamic state & lane alignment on every acquire
    const baseX = span === 1 ? LANES[lane] : span === 3 ? 0 : (LANES[lane] + LANES[lane + 1]) * 0.5;
    entry.lane = lane;
    entry.active = true;
    entry.passed = false;
    entry.baseZ = worldZ;
    entry.animPhase = Math.random() * Math.PI * 2;
    entry.targetX = baseX;
    entry.startX = baseX;

    if (entry.rig) {
      entry.rig.position.set(0, 0, 0);
      entry.rig.rotation.set(0, 0, 0);
    }

    if (type === 'tiger') {
      const fromSide = lane === 0 ? -1 : lane === 2 ? 1 : extra.side || (Math.random() > 0.5 ? 1 : -1);
      const ambush = Boolean(extra.ambush);
      entry.fromSide = fromSide;
      entry.ambush = ambush;
      entry.startX = ambush ? baseX + fromSide * 4.4 : baseX;
      entry.lungeProgress = ambush ? 0 : 1;
      entry.lungeCuePlayed = false;
      entry.head.position.y = 1.12;
      entry.tail.rotation.z = 0;
      entry.legs.forEach((l) => {
        l.rotation.x = 0;
      });
    } else if (type === 'boar') {
      entry.charging = false;
      entry.legs.forEach((l) => {
        l.rotation.x = 0;
      });
    } else if (type === 'snake') {
      entry.neck.rotation.set(0, 0, 0);
    } else if (type === 'scorpion') {
      entry.tail.rotation.x = 0;
      entry.pincers[0].rotation.y = 0;
      entry.pincers[1].rotation.y = 0;
    } else if (type === 'rock') {
      entry.mainMesh.rotation.set(0.3, Math.random() * Math.PI, 0.18);
    }

    entry.mesh.visible = true;
    entry.mesh.position.set(entry.startX, GROUND_Y, worldZ);
    return entry;
  }

  release(entry) {
    if (!entry) return;
    entry.active = false;
    entry.mesh.visible = false;
    if (!entry.poolKey) return;
    let bucket = this.pool.get(entry.poolKey);
    if (!bucket) {
      bucket = [];
      this.pool.set(entry.poolKey, bucket);
    }
    bucket.push(entry);
  }

  // --- ANIMALS ---

  _buildTiger() {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    this._addShadow(rig, 1.45, 2.35);

    const body = new THREE.Mesh(this.geos.tigerBody, this.mats.tiger);
    body.position.set(0, 0.88, 0);
    body.castShadow = true;
    rig.add(body);

    const belly = new THREE.Mesh(this.geos.tigerBelly, this.mats.tigerWhite);
    belly.position.set(0, 0.52, 0);
    rig.add(belly);

    const chest = new THREE.Mesh(this.geos.tigerChest, this.mats.tiger);
    chest.position.set(0, 0.88, 0.78);
    chest.scale.set(1.0, 0.9, 0.72);
    chest.castShadow = true;
    rig.add(chest);

    const head = new THREE.Group();
    head.position.set(0, 1.12, 1.12);
    const skull = new THREE.Mesh(this.geos.tigerSkull, this.mats.tiger);
    skull.castShadow = true;
    head.add(skull);

    const muzzle = new THREE.Mesh(this.geos.tigerMuzzle, this.mats.tigerWhite);
    muzzle.position.set(0, -0.09, 0.32);
    head.add(muzzle);

    const nose = new THREE.Mesh(this.geos.tigerNose, this.mats.dark);
    nose.position.set(0, -0.02, 0.44);
    head.add(nose);

    const eyeL = new THREE.Mesh(this.geos.tigerEye, this.mats.amberEye);
    eyeL.position.set(-0.18, 0.1, 0.29);
    const eyeR = new THREE.Mesh(this.geos.tigerEye, this.mats.amberEye);
    eyeR.position.set(0.18, 0.1, 0.29);
    head.add(eyeL, eyeR);

    const earL = new THREE.Mesh(this.geos.tigerEar, this.mats.tiger);
    earL.position.set(-0.24, 0.33, 0.04);
    const earR = new THREE.Mesh(this.geos.tigerEar, this.mats.tiger);
    earR.position.set(0.24, 0.33, 0.04);
    head.add(earL, earR);

    rig.add(head);

    const legs = [
      [-0.3, 0.31, 0.66],
      [0.3, 0.31, 0.66],
      [-0.3, 0.31, -0.66],
      [0.3, 0.31, -0.66],
    ].map(([lx, ly, lz]) => {
      const l = new THREE.Mesh(this.geos.tigerLeg, this.mats.tiger);
      l.position.set(lx, ly, lz);
      l.castShadow = true;
      rig.add(l);
      return l;
    });

    const tail = new THREE.Mesh(this.geos.tigerTail, this.mats.tiger);
    tail.position.set(0, 1.02, -1.25);
    tail.rotation.x = -0.92;
    rig.add(tail);

    return {
      mesh: group,
      rig,
      head,
      legs,
      tail,
      category: 'solid',
      halfW: 0.62,
      minY: 0,
      maxY: 1.55,
      halfD: 0.96,
      targetX: 0,
      startX: 0,
      ambush: false,
      lungeProgress: 1,
      lungeCuePlayed: false,
      animPhase: 0,
      fromSide: 1,
    };
  }

  _buildBoar() {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    this._addShadow(rig, 1.4, 1.9);

    const body = new THREE.Mesh(this.geos.boarBody, this.mats.boarBody);
    body.position.set(0, 0.64, 0);
    body.castShadow = true;
    rig.add(body);

    const mane = new THREE.Mesh(this.geos.boarMane, this.mats.boarMane);
    mane.position.set(0, 1.06, -0.02);
    rig.add(mane);

    const snout = new THREE.Mesh(this.geos.boarSnout, this.mats.boarBody);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.58, 0.85);
    rig.add(snout);

    const tuskL = new THREE.Mesh(this.geos.boarTusk, this.mats.tusk);
    tuskL.position.set(-0.24, 0.56, 0.98);
    tuskL.rotation.set(0.45, 0, 0.35);
    const tuskR = new THREE.Mesh(this.geos.boarTusk, this.mats.tusk);
    tuskR.position.set(0.24, 0.56, 0.98);
    tuskR.rotation.set(0.45, 0, -0.35);
    rig.add(tuskL, tuskR);

    const eyeL = new THREE.Mesh(this.geos.boarEye, this.mats.snakeEye);
    eyeL.position.set(-0.26, 0.8, 0.69);
    const eyeR = new THREE.Mesh(this.geos.boarEye, this.mats.snakeEye);
    eyeR.position.set(0.26, 0.8, 0.69);
    rig.add(eyeL, eyeR);

    const legs = [
      [-0.3, 0.19, 0.45],
      [0.3, 0.19, 0.45],
      [-0.3, 0.19, -0.45],
      [0.3, 0.19, -0.45],
    ].map(([lx, ly, lz]) => {
      const l = new THREE.Mesh(this.geos.boarLeg, this.mats.boarMane);
      l.position.set(lx, ly, lz);
      l.castShadow = true;
      rig.add(l);
      return l;
    });

    return {
      mesh: group,
      rig,
      legs,
      category: 'solid',
      halfW: 0.64,
      minY: 0,
      maxY: 1.24,
      halfD: 0.82,
      chargeSpeed: 6.2,
      charging: false,
      animPhase: 0,
    };
  }

  _buildSnake() {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    this._addShadow(rig, 1.8, 1.2);

    const coil1 = new THREE.Mesh(this.geos.snakeCoil1, this.mats.snakeBody);
    coil1.rotation.x = Math.PI / 2;
    coil1.position.y = 0.15;
    coil1.scale.set(1.2, 0.72, 1);
    coil1.castShadow = true;
    rig.add(coil1);

    const coil2 = new THREE.Mesh(this.geos.snakeCoil2, this.mats.snakeBelly);
    coil2.rotation.x = Math.PI / 2;
    coil2.position.y = 0.28;
    coil2.scale.set(1.15, 0.7, 1);
    rig.add(coil2);

    const neck = new THREE.Group();
    neck.position.set(0, 0.3, 0.14);
    const stalk = new THREE.Mesh(this.geos.snakeStalk, this.mats.snakeBody);
    stalk.position.y = 0.22;
    stalk.castShadow = true;
    neck.add(stalk);

    const hood = new THREE.Mesh(this.geos.snakeHood, this.mats.snakeBody);
    hood.position.set(0, 0.44, -0.02);
    hood.scale.set(1.15, 1.1, 0.32);
    hood.castShadow = true;
    neck.add(hood);

    const hoodFront = new THREE.Mesh(this.geos.snakeHoodFront, this.mats.snakeBelly);
    hoodFront.position.set(0, 0.43, 0.05);
    hoodFront.scale.set(1.0, 1.0, 0.26);
    neck.add(hoodFront);

    const head = new THREE.Mesh(this.geos.snakeHead, this.mats.snakeBody);
    head.position.set(0, 0.56, 0.12);
    neck.add(head);

    const eyeL = new THREE.Mesh(this.geos.snakeEye, this.mats.snakeEye);
    eyeL.position.set(-0.075, 0.6, 0.23);
    const eyeR = new THREE.Mesh(this.geos.snakeEye, this.mats.snakeEye);
    eyeR.position.set(0.075, 0.6, 0.23);
    neck.add(eyeL, eyeR);

    rig.add(neck);

    return {
      mesh: group,
      rig,
      neck,
      category: 'low',
      halfW: 0.78,
      minY: 0,
      maxY: 0.9,
      halfD: 0.52,
      animPhase: 0,
    };
  }

  _buildScorpion() {
    const group = new THREE.Group();
    const rig = new THREE.Group();
    group.add(rig);

    this._addShadow(rig, 1.8, 1.4);

    const thorax = new THREE.Mesh(this.geos.scorpThorax, this.mats.scorpShell);
    thorax.position.set(0, 0.28, 0);
    thorax.castShadow = true;
    rig.add(thorax);

    const stripe = new THREE.Mesh(this.geos.scorpStripe, this.mats.scorpAmber);
    stripe.position.set(0, 0.42, -0.04);
    rig.add(stripe);

    for (let i = -1; i <= 1; i++) {
      const l = new THREE.Mesh(this.geos.scorpLeg, this.mats.scorpShell);
      l.position.set(-0.56, 0.16, i * 0.28);
      l.rotation.z = 0.4;
      const r = new THREE.Mesh(this.geos.scorpLeg, this.mats.scorpShell);
      r.position.set(0.56, 0.16, i * 0.28);
      r.rotation.z = -0.4;
      rig.add(l, r);
    }

    const pincers = [-1, 1].map((side) => {
      const p = new THREE.Group();
      p.position.set(side * 0.42, 0.3, 0.5);
      const arm = new THREE.Mesh(this.geos.scorpArm, this.mats.scorpShell);
      arm.position.set(side * 0.12, 0, 0.16);
      arm.rotation.y = side * -0.4;
      const claw = new THREE.Mesh(this.geos.scorpClaw, this.mats.scorpAmber);
      claw.position.set(side * 0.2, 0.02, 0.4);
      claw.scale.set(0.95, 0.75, 1.35);
      claw.castShadow = true;
      p.add(arm, claw);
      rig.add(p);
      return p;
    });

    const tail = new THREE.Group();
    tail.position.set(0, 0.36, -0.44);
    const t1 = new THREE.Mesh(this.geos.scorpT1, this.mats.scorpShell);
    t1.position.set(0, 0.2, -0.1);
    t1.rotation.x = -0.45;
    const t2 = new THREE.Mesh(this.geos.scorpT2, this.mats.scorpAmber);
    t2.position.set(0, 0.52, 0.02);
    t2.rotation.x = 0.52;
    const stinger = new THREE.Mesh(this.geos.scorpStinger, this.mats.snakeEye);
    stinger.position.set(0, 0.68, 0.24);
    stinger.rotation.x = 1.45;
    tail.add(t1, t2, stinger);
    rig.add(tail);

    return {
      mesh: group,
      rig,
      tail,
      pincers,
      category: 'low',
      halfW: 0.85,
      minY: 0,
      maxY: 0.86,
      halfD: 0.58,
      animPhase: 0,
    };
  }

  // --- ENVIRONMENTAL OBSTACLES ---

  _buildWoodBlock() {
    const group = new THREE.Group();
    this._addShadow(group, 2.1, 1.6);

    const crate = new THREE.Mesh(this.geos.woodCrate, this.mats.woodCrate);
    crate.position.y = 0.825;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);

    const cap = new THREE.Mesh(this.geos.woodCap, this.mats.moss);
    cap.position.y = 1.68;
    group.add(cap);

    return {
      mesh: group,
      category: 'solid',
      halfW: LANE_WIDTH * 0.37,
      minY: 0,
      maxY: 1.75,
      halfD: 0.56,
    };
  }

  _buildRock() {
    const group = new THREE.Group();
    this._addShadow(group, 2.1, 1.9);

    const main = new THREE.Mesh(this.geos.rockMain, this.mats.stone);
    main.position.set(0, 0.82, 0);
    main.scale.set(1.02, 1.05, 0.86);
    main.rotation.set(0.3, Math.random() * Math.PI, 0.18);
    main.castShadow = true;
    main.receiveShadow = true;
    group.add(main);

    const sub = new THREE.Mesh(this.geos.rockSub, this.mats.stone);
    sub.position.set(0.42, 0.45, 0.34);
    sub.castShadow = true;
    group.add(sub);

    const moss = new THREE.Mesh(this.geos.rockMoss, this.mats.moss);
    moss.position.set(-0.18, 1.48, 0.05);
    moss.scale.set(1.2, 0.35, 1.0);
    group.add(moss);

    return {
      mesh: group,
      mainMesh: main,
      category: 'solid',
      halfW: 0.88,
      minY: 0,
      maxY: 1.65,
      halfD: 0.72,
    };
  }

  _buildFallenTreeLow(span = 1) {
    const group = new THREE.Group();
    const totalW = span * LANE_WIDTH - 0.35;
    this._addShadow(group, totalW + 0.3, 1.3);

    const logGeo = this._getGeo(`lowLog:${span}`, () => new THREE.CylinderGeometry(0.42, 0.48, totalW, 10));
    const log = new THREE.Mesh(logGeo, this.mats.bark);
    log.rotation.z = Math.PI / 2;
    log.position.y = 0.42;
    log.castShadow = true;
    log.receiveShadow = true;
    group.add(log);

    const tuftCount = Math.max(2, span * 2);
    for (let i = 0; i < tuftCount; i++) {
      const tx = -totalW * 0.38 + (i / (tuftCount - 1)) * totalW * 0.76;
      const tuft = new THREE.Mesh(this.geos.logTuft, this.mats.moss);
      tuft.position.set(tx, 0.76, (Math.random() - 0.5) * 0.25);
      tuft.scale.set(1.25, 0.6, 0.9);
      group.add(tuft);
    }

    return {
      mesh: group,
      category: 'low',
      halfW: totalW * 0.48,
      minY: 0,
      maxY: 0.84,
      halfD: 0.44,
    };
  }

  _buildFallenTreeHigh(span = 1) {
    const group = new THREE.Group();
    const totalW = span * LANE_WIDTH - 0.1;

    const logGeo = this._getGeo(
      `highLog:${span}`,
      () => new THREE.CylinderGeometry(0.42, 0.46, totalW + 0.55, 10)
    );
    const log = new THREE.Mesh(logGeo, this.mats.bark);
    log.rotation.z = Math.PI / 2;
    log.position.y = 1.54; // bottom edge is at 1.12m (sliding Mowgli is 0.72m!)
    log.castShadow = true;
    group.add(log);

    const postL = new THREE.Mesh(this.geos.highLogPost, this.mats.stone);
    postL.position.set(-totalW * 0.5 - 0.08, 0.91, 0);
    postL.castShadow = true;
    const postR = new THREE.Mesh(this.geos.highLogPost, this.mats.stone);
    postR.position.set(totalW * 0.5 + 0.08, 0.91, 0);
    postR.castShadow = true;
    group.add(postL, postR);

    for (let i = 0; i < span * 3; i++) {
      const lx = -totalW * 0.42 + (i / Math.max(1, span * 3 - 1)) * totalW * 0.84;
      const leaf = new THREE.Mesh(this.geos.highLogLeaf, this.mats.moss);
      leaf.rotation.x = Math.PI;
      leaf.position.set(lx, 1.24, 0.25);
      group.add(leaf);
    }

    return {
      mesh: group,
      category: 'high',
      halfW: totalW * 0.48,
      minY: 1.08,
      maxY: 2.08,
      halfD: 0.42,
    };
  }

  // Update dynamic animal animations (tiger side ambush, boar charging, snake sway, scorpion pincers)
  updateObstacle(obs, dt, playerZ, sound, particles) {
    if (!obs.active) return;

    obs.animPhase += dt;
    const distToPlayer = playerZ - obs.mesh.position.z;

    if (obs.type === 'tiger') {
      const pace = obs.ambush && obs.lungeProgress < 1 ? 18 : 7.5;
      const swing = Math.sin(obs.animPhase * pace) * 0.42;
      obs.legs[0].rotation.x = swing;
      obs.legs[1].rotation.x = -swing;
      obs.legs[2].rotation.x = swing;
      obs.legs[3].rotation.x = -swing;
      obs.tail.rotation.z = Math.sin(obs.animPhase * 6) * 0.32;
      obs.head.position.y = 1.12 + Math.sin(obs.animPhase * 5) * 0.04;

      if (obs.ambush && obs.lungeProgress < 1 && distToPlayer < 42 && distToPlayer > -2) {
        if (!obs.lungeCuePlayed) {
          obs.lungeCuePlayed = true;
          sound?.playTigerCue();
          particles?.emitDust(obs.mesh.position.x, 0.1, obs.mesh.position.z, 8);
        }
        obs.lungeProgress = Math.min(1, obs.lungeProgress + dt * 3.1);
        const eased = 1 - Math.pow(1 - obs.lungeProgress, 3);
        obs.mesh.position.x = THREE.MathUtils.lerp(obs.startX, obs.targetX, eased);
        obs.rig.position.y = Math.sin(eased * Math.PI) * 1.15;
        obs.rig.rotation.y = obs.fromSide * (1 - eased) * -0.55;
      } else {
        obs.rig.position.y = 0;
        obs.rig.rotation.y = 0;
      }
    } else if (obs.type === 'boar') {
      if (!obs.charging && distToPlayer < 52 && distToPlayer > 2) {
        obs.charging = true;
      }
      if (obs.charging) {
        obs.mesh.position.z += obs.chargeSpeed * dt;
        obs.rig.position.y = Math.abs(Math.sin(obs.animPhase * 18)) * 0.1;
        const swing = Math.sin(obs.animPhase * 22) * 0.58;
        obs.legs[0].rotation.x = swing;
        obs.legs[1].rotation.x = -swing;
        obs.legs[2].rotation.x = -swing;
        obs.legs[3].rotation.x = swing;
      }
    } else if (obs.type === 'snake') {
      obs.neck.rotation.z = Math.sin(obs.animPhase * 4.5) * 0.22;
      obs.neck.rotation.y = Math.sin(obs.animPhase * 3.1) * 0.28;
      obs.rig.rotation.y = Math.sin(obs.animPhase * 2.2) * 0.1;
    } else if (obs.type === 'scorpion') {
      obs.tail.rotation.x = Math.sin(obs.animPhase * 5.2) * 0.14;
      const pinch = Math.sin(obs.animPhase * 6) * 0.18;
      obs.pincers[0].rotation.y = pinch;
      obs.pincers[1].rotation.y = -pinch;
    }
  }

  dispose() {
    this.pool.clear();
    Object.values(this.geos).forEach((g) => g.dispose());
    this._spanGeoCache.forEach((g) => g.dispose());
    this._spanGeoCache.clear();
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}
