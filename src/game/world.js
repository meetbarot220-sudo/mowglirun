import * as THREE from 'three';
import {
  BIOME,
  GROUND_Y,
  LANES,
  LANE_WIDTH,
  RIVER_Y,
  SEGMENT_LENGTH,
  SEGMENTS_AHEAD,
  SEGMENTS_BEHIND,
  TRACK_WIDTH,
} from './constants.js';
import { ObstacleFactory } from './obstacles.js';

/**
 * Seamless endless procedural jungle generator.
 * Pools & recycles segments of length SEGMENT_LENGTH along -Z with zero gaps.
 * Cycles naturally through:
 *  - Sunlit Jungle Trail (muddy 3-lane track, lush trees, bushes, vines)
 *  - Ancient Temple Ruins (carved stone, arches, pillars, braziers)
 *  - Wooden River Bridge (plank decking, rope rails, shimmering jungle lake & broken plank hazards)
 *  - Flooded Jungle Basin (shallow reflective water over the path causing splashes!)
 */
export class JungleWorld {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.obstacles = new ObstacleFactory(textures);

    this.segments = [];
    this.nextSegmentIndex = 0;
    this.currentBiome = BIOME.TRAIL;
    this.biomeSegmentsLeft = 3;
    this.lastGapZ = 999; // ensures generous landing margin after gaps
    this.waterOffset = 0;

    // Shared geometries & materials for crisp performance & zero GPU memory leaks on PC & Android
    this._geoCache = new Map();
    this.shared = this._createSharedAssets();
    this._buildSkyAndLighting();
  }

  _cachedGeo(key, factory) {
    let geo = this._geoCache.get(key);
    if (!geo) {
      geo = factory();
      this._geoCache.set(key, geo);
    }
    return geo;
  }

  _createSharedAssets() {
    return {
      // Materials
      trailMat: new THREE.MeshStandardMaterial({
        map: this.textures.trailPath,
        roughness: 0.92,
      }),
      ruinsMat: new THREE.MeshStandardMaterial({
        map: this.textures.ruinsPath,
        roughness: 0.85,
      }),
      bridgeMat: new THREE.MeshStandardMaterial({
        map: this.textures.bridgePlanks,
        roughness: 0.86,
      }),
      grassMat: new THREE.MeshStandardMaterial({
        map: this.textures.jungleGrass,
        roughness: 0.95,
      }),
      barkMat: new THREE.MeshStandardMaterial({
        map: this.textures.bark,
        roughness: 0.95,
      }),
      stoneMat: new THREE.MeshStandardMaterial({
        map: this.textures.stone,
        roughness: 0.88,
      }),
      waterMat: new THREE.MeshStandardMaterial({
        map: this.textures.water,
        color: 0x3ec2cf,
        roughness: 0.16,
        metalness: 0.25,
        transparent: true,
        opacity: 0.78,
      }),
      deepLakeMat: new THREE.MeshStandardMaterial({
        map: this.textures.water,
        color: 0x1a7f91,
        roughness: 0.18,
        metalness: 0.22,
      }),
      woodMat: new THREE.MeshStandardMaterial({ color: 0x6b4223, roughness: 0.9 }),
      ropeMat: new THREE.MeshStandardMaterial({ color: 0xb8965d, roughness: 0.92 }),
      curbMat: new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.9 }),
      flameMat: new THREE.MeshBasicMaterial({ color: 0xffb336 }),
      leavesMats: [
        new THREE.MeshStandardMaterial({ color: 0x2d8a34, roughness: 0.88 }),
        new THREE.MeshStandardMaterial({ color: 0x42a83d, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0x226a2c, roughness: 0.92 }),
        new THREE.MeshStandardMaterial({ color: 0x6ab83d, roughness: 0.82 }),
      ],
      flowerMat: new THREE.MeshStandardMaterial({ color: 0xff7b4d, roughness: 0.7 }),

      // Reusable Geometries
      trunkGeo: new THREE.CylinderGeometry(0.32, 0.54, 7.2, 7),
      canopyLargeGeo: new THREE.DodecahedronGeometry(2.8, 0),
      canopyMidGeo: new THREE.DodecahedronGeometry(2.0, 0),
      bushGeo: new THREE.DodecahedronGeometry(1.15, 0),
      pillarGeo: new THREE.BoxGeometry(1.3, 5.4, 1.3),
      postGeo: new THREE.CylinderGeometry(0.14, 0.17, 1.55, 6),
      railGeo: new THREE.CylinderGeometry(0.06, 0.06, SEGMENT_LENGTH, 5),
      lilyGeo: new THREE.CylinderGeometry(0.65, 0.65, 0.06, 10),
      roadFullGeo: new THREE.BoxGeometry(TRACK_WIDTH, 1.4, SEGMENT_LENGTH + 0.08),
      floodPlaneGeo: new THREE.PlaneGeometry(TRACK_WIDTH + 0.8, SEGMENT_LENGTH + 0.1),
      floodCrossWaterGeo: new THREE.PlaneGeometry(TRACK_WIDTH + 0.5, 6.2),
      floodDrySlabGeo: new THREE.BoxGeometry(TRACK_WIDTH, 1.4, (SEGMENT_LENGTH - 6.2) * 0.5 + 0.08),
      floodFoamGeo: new THREE.BoxGeometry(TRACK_WIDTH + 0.2, 0.1, 0.34),
      floodBedGeo: new THREE.BoxGeometry(TRACK_WIDTH + 0.2, 0.6, 6.4),
      bankGroundGeo: new THREE.PlaneGeometry(76, SEGMENT_LENGTH + 0.2),
      curbGeo: new THREE.BoxGeometry(0.65, 0.34, SEGMENT_LENGTH + 0.1),
      outerBankGeo: new THREE.BoxGeometry(64, 1.4, SEGMENT_LENGTH + 0.2),
      bridgeBankGeo: new THREE.BoxGeometry(68, 2.2, SEGMENT_LENGTH + 0.2),
      lakeGeo: new THREE.PlaneGeometry(170, SEGMENT_LENGTH + 0.2),
      gapRiverGeo: new THREE.PlaneGeometry(160, SEGMENT_LENGTH + 1),
      lipGeo: new THREE.BoxGeometry(TRACK_WIDTH + 0.35, 0.28, 0.44),
      cautionPostGeo: new THREE.CylinderGeometry(0.14, 0.18, 1.1, 6),
      brokenLaneGeo: new THREE.BoxGeometry(LANE_WIDTH, 0.62, 5.5),
      brokenStubGeo: new THREE.BoxGeometry(LANE_WIDTH * 0.72, 0.22, 0.65),
      bridgeBeamGeo: new THREE.BoxGeometry(0.65, 0.7, 5.5),
      pilingGeo: new THREE.CylinderGeometry(0.28, 0.34, 3.6, 6),
      lotusGeo: new THREE.ConeGeometry(0.2, 0.26, 6),
      ruinsBowlGeo: new THREE.CylinderGeometry(0.42, 0.25, 0.3, 8),
      ruinsFlameGeo: new THREE.OctahedronGeometry(0.28, 0),
      ruinsArchGeo: new THREE.BoxGeometry(TRACK_WIDTH + 4.4, 1.35, 1.55),
      ruinsCrestGeo: new THREE.ConeGeometry(2.1, 1.6, 4),
      boughGeo: new THREE.CylinderGeometry(0.25, 0.32, TRACK_WIDTH + 6.5, 6),
    };
  }

  _buildSkyAndLighting() {
    // Rich sunlit jungle gradient sky dome that travels with the player
    const skyGeo = new THREE.SphereGeometry(220, 20, 14);
    const skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyGradient,
      side: THREE.BackSide,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Warm golden sun disc peeking above distant jungle canopy
    const sunGeo = new THREE.CircleGeometry(18, 24);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      fog: false,
      transparent: true,
      opacity: 0.9,
    });
    this.sunDisc = new THREE.Mesh(sunGeo, sunMat);
    this.sunDisc.position.set(22, 46, -185);
    this.skyDome.add(this.sunDisc);

    // Distant silhouette temple mountain ridge ring so horizon always feels lush
    const ridgeGroup = new THREE.Group();
    const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x3b7667, fog: true });
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const dist = 148 + (i % 3) * 14;
      const h = 24 + (i % 4) * 12;
      const mound = new THREE.Mesh(new THREE.ConeGeometry(28 + (i % 2) * 10, h, 7), ridgeMat);
      mound.position.set(Math.cos(angle) * dist, h * 0.35 - 6, Math.sin(angle) * dist);
      ridgeGroup.add(mound);
    }
    this.skyDome.add(ridgeGroup);

    // Atmospheric fog (warm sunlit emerald mist blending into sky horizon)
    this.scene.fog = new THREE.FogExp2(0x82c4ac, 0.0072);

    // Lighting rig: vibrant sky-to-canopy ambient + warm directional sunlight casting shadows
    this.hemiLight = new THREE.HemisphereLight(0xd9f8f0, 0x356930, 1.22);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0c4, 2.15);
    this.sunLight.position.set(16, 32, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Soft teal bounce fill from opposite side for crisp character readability
    const fillLight = new THREE.DirectionalLight(0x7bd3c6, 0.45);
    fillLight.position.set(-18, 12, -16);
    this.scene.add(fillLight);
  }

  reset(attractMode = false) {
    this.attractMode = attractMode;
    this.segments.forEach((seg) => {
      seg.obstacles.forEach((o) => {
        this.scene.remove(o.mesh);
        this.obstacles.release(o);
      });
      this.scene.remove(seg.group);
    });
    this.segments = [];
    this.nextSegmentIndex = 0;
    this.currentBiome = BIOME.TRAIL;
    this.biomeSegmentsLeft = 3;
    this.lastGapZ = 999;

    // Seed initial seamless track from behind player (+Z) far ahead (-Z)
    for (let i = -SEGMENTS_BEHIND; i < SEGMENTS_AHEAD; i++) {
      const zCenter = -i * SEGMENT_LENGTH;
      // First 2 segments ahead are safe welcome runway so player sees Mowgli & jungle immediately!
      const allowObstacles = !attractMode && i >= 2;
      const seg = this._createSegment(i, zCenter, allowObstacles, 0);
      this.segments.push(seg);
      this.scene.add(seg.group);
      this.nextSegmentIndex = i + 1;
    }
  }

  _pickNextBiome() {
    this.biomeSegmentsLeft -= 1;
    if (this.biomeSegmentsLeft > 0) return this.currentBiome;

    const pool = [BIOME.TRAIL, BIOME.RUINS, BIOME.BRIDGE, BIOME.FLOODED];
    const choices = pool.filter((b) => b !== this.currentBiome);
    this.currentBiome = choices[Math.floor(Math.random() * choices.length)];
    this.biomeSegmentsLeft = this.currentBiome === BIOME.BRIDGE ? 2 : 2 + Math.floor(Math.random() * 2);
    return this.currentBiome;
  }

  _createSegment(segIndex, zCenter, allowObstacles, difficulty) {
    const group = new THREE.Group();
    group.position.set(0, 0, zCenter);

    const biome = segIndex < 2 ? BIOME.TRAIL : this._pickNextBiome();
    const obstaclesList = [];
    const gaps = []; // exact carved holes: { zStart, zEnd, lanes: [0,1,2] } in WORLD Z coords
    const isFlooded = biome === BIOME.FLOODED;

    // World Z bounds of this segment (front/far is zMin, back/near is zMax)
    const zMin = zCenter - SEGMENT_LENGTH * 0.5;
    const zMax = zCenter + SEGMENT_LENGTH * 0.5;

    // Decide whether this segment contains a path gap or broken bridge hole
    let hasFullGap = false;
    let brokenBridgeLanes = null;
    if (allowObstacles && !this.attractMode && zCenter < this.lastGapZ - 32) {
      const gapRoll = Math.random();
      if (biome === BIOME.BRIDGE && gapRoll < 0.62) {
        // Broken wooden bridge: remove 1 or 2 lanes of planks visibly over the lake!
        const missingCount = Math.random() < 0.45 ? 2 : 1;
        const laneIndices = [0, 1, 2];
        // Shuffle
        for (let k = laneIndices.length - 1; k > 0; k--) {
          const j = Math.floor(Math.random() * (k + 1));
          [laneIndices[k], laneIndices[j]] = [laneIndices[j], laneIndices[k]];
        }
        brokenBridgeLanes = laneIndices.slice(0, missingCount).sort();
        this.lastGapZ = zCenter;
      } else if (biome !== BIOME.FLOODED && gapRoll < 0.28 + difficulty * 0.14) {
        // Full path chasm gap across all 3 lanes — jumpable with clear stone/root lips!
        hasFullGap = true;
        this.lastGapZ = zCenter;
      }
    }

    // --- 1. Build Road Surface (with REAL carved holes so no invisible gaps!) ---
    if (hasFullGap) {
      // Quantize gap length slightly so geometry buffers stay cached & reused forever!
      const gapLen = Math.round(Math.min(4.8, 3.6 + difficulty * 1.1) * 5) / 5;
      const localGapCenter = 0; // middle of segment
      const nearLen = SEGMENT_LENGTH * 0.5 - gapLen * 0.5;
      const mat = biome === BIOME.RUINS ? this.shared.ruinsMat : biome === BIOME.BRIDGE ? this.shared.bridgeMat : this.shared.trailMat;
      const slabGeo = this._cachedGeo(`gapSlab:${nearLen.toFixed(2)}`, () => new THREE.BoxGeometry(TRACK_WIDTH, 1.4, nearLen));

      // Near slab (+Z side of gap)
      const nearRoad = new THREE.Mesh(slabGeo, mat);
      nearRoad.position.set(0, GROUND_Y - 0.7, gapLen * 0.5 + nearLen * 0.5);
      nearRoad.receiveShadow = true;
      group.add(nearRoad);

      // Far slab (-Z side of gap)
      const farRoad = new THREE.Mesh(slabGeo, mat);
      farRoad.position.set(0, GROUND_Y - 0.7, -(gapLen * 0.5 + nearLen * 0.5));
      farRoad.receiveShadow = true;
      group.add(farRoad);

      // Carved stone/wood warning lip framing the chasm + dark drop-off wall so the gap reads instantly
      const lipNear = new THREE.Mesh(this.shared.lipGeo, this.shared.woodMat);
      lipNear.position.set(0, GROUND_Y - 0.03, gapLen * 0.5 + 0.16);
      const lipFar = new THREE.Mesh(this.shared.lipGeo, this.shared.woodMat);
      lipFar.position.set(0, GROUND_Y - 0.03, -gapLen * 0.5 - 0.16);
      group.add(lipNear, lipFar);

      // Subtle golden caution marker posts on both sides of the chasm
      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(this.shared.cautionPostGeo, this.shared.flameMat);
        post.position.set(side * (TRACK_WIDTH * 0.5 + 0.25), GROUND_Y + 0.55, gapLen * 0.5 + 0.16);
        group.add(post);
      });

      // Shimmering deep jungle river underneath the gap (spans wide under banks)
      const river = new THREE.Mesh(this.shared.gapRiverGeo, this.shared.deepLakeMat);
      river.rotation.x = -Math.PI / 2;
      river.position.y = RIVER_Y;
      group.add(river);

      gaps.push({
        zMin: zCenter + localGapCenter - gapLen * 0.5,
        zMax: zCenter + localGapCenter + gapLen * 0.5,
        lanes: [0, 1, 2],
        kind: 'gap',
      });
    } else if (brokenBridgeLanes) {
      // Wooden bridge with REAL missing-plank chasm in 1 or 2 lanes!
      const holeLen = 5.4;
      const sideLen = (SEGMENT_LENGTH - holeLen) * 0.5;
      const mat = this.shared.bridgeMat;
      const deckGeo = this._cachedGeo('bridgeDeck', () => new THREE.BoxGeometry(TRACK_WIDTH, 0.65, sideLen));

      // Near & far intact full bridge decks
      const nearDeck = new THREE.Mesh(deckGeo, mat);
      nearDeck.position.set(0, GROUND_Y - 0.325, holeLen * 0.5 + sideLen * 0.5);
      nearDeck.receiveShadow = true;
      group.add(nearDeck);

      const farDeck = new THREE.Mesh(deckGeo, mat);
      farDeck.position.set(0, GROUND_Y - 0.325, -(holeLen * 0.5 + sideLen * 0.5));
      farDeck.receiveShadow = true;
      group.add(farDeck);

      // Middle slice built per-lane so intact lanes visibly show sturdy planks and broken lanes show water!
      for (let lane = 0; lane < 3; lane++) {
        if (!brokenBridgeLanes.includes(lane)) {
          const plankStrip = new THREE.Mesh(this.shared.brokenLaneGeo, mat);
          plankStrip.position.set(LANES[lane], GROUND_Y - 0.31, 0);
          plankStrip.receiveShadow = true;
          group.add(plankStrip);
        } else {
          // Jagged broken stub planks on the lip for dramatic readable visual cue!
          [-1, 1].forEach((dir) => {
            const stub = new THREE.Mesh(this.shared.brokenStubGeo, this.shared.woodMat);
            stub.position.set(LANES[lane], GROUND_Y - 0.12, dir * (holeLen * 0.5 - 0.2));
            stub.rotation.x = dir * 0.24;
            group.add(stub);
          });
        }
      }

      // Add shoulder edge strips beside intact deck
      [-1, 1].forEach((side) => {
        const beam = new THREE.Mesh(this.shared.bridgeBeamGeo, this.shared.woodMat);
        beam.position.set(side * (TRACK_WIDTH * 0.5 - 0.32), GROUND_Y - 0.35, 0);
        group.add(beam);
      });

      gaps.push({
        zMin: zCenter - holeLen * 0.5,
        zMax: zCenter + holeLen * 0.5,
        lanes: brokenBridgeLanes,
        kind: 'gap',
      });
    } else if (isFlooded && !this.attractMode) {
      // Jumpable flooded water crossing across all 3 lanes:
      // Dry mossy approach & landing slabs frame a crisp 6.2m deep shimmering water channel
      // (easily cleared by a valid jump: min jump distance at BASE_SPEED=17.5 is ~13.1m).
      const waterLen = 6.2;
      const dryLen = (SEGMENT_LENGTH - waterLen) * 0.5;
      const nearRoad = new THREE.Mesh(this.shared.floodDrySlabGeo, this.shared.trailMat);
      nearRoad.position.set(0, GROUND_Y - 0.7, waterLen * 0.5 + dryLen * 0.5);
      nearRoad.receiveShadow = true;
      group.add(nearRoad);

      const farRoad = new THREE.Mesh(this.shared.floodDrySlabGeo, this.shared.trailMat);
      farRoad.position.set(0, GROUND_Y - 0.7, -(waterLen * 0.5 + dryLen * 0.5));
      farRoad.receiveShadow = true;
      group.add(farRoad);

      // Submerged dark river bed underneath water channel so depth reads clearly
      const bed = new THREE.Mesh(this.shared.floodBedGeo, this.shared.woodMat);
      bed.position.set(0, GROUND_Y - 1.15, 0);
      group.add(bed);

      // Shimmering turquoise water crossing plane
      const flood = new THREE.Mesh(this.shared.floodCrossWaterGeo, this.shared.waterMat);
      flood.rotation.x = -Math.PI / 2;
      flood.position.y = GROUND_Y - 0.12;
      flood.receiveShadow = true;
      group.add(flood);

      // Clear stone/wood edge borders framing the exact jump takeoff & landing lines
      const lipNear = new THREE.Mesh(this.shared.lipGeo, this.shared.woodMat);
      lipNear.position.set(0, GROUND_Y - 0.03, waterLen * 0.5 + 0.14);
      const lipFar = new THREE.Mesh(this.shared.lipGeo, this.shared.woodMat);
      lipFar.position.set(0, GROUND_Y - 0.03, -waterLen * 0.5 - 0.14);
      group.add(lipNear, lipFar);

      // Subtle glowing caution markers on takeoff edge so players know to jump
      [-1, 1].forEach((side) => {
        const post = new THREE.Mesh(this.shared.cautionPostGeo, this.shared.flameMat);
        post.position.set(side * (TRACK_WIDTH * 0.5 + 0.25), GROUND_Y + 0.55, waterLen * 0.5 + 0.14);
        group.add(post);
      });

      // Foam edge strips right along the water entry & exit
      const foamNear = new THREE.Mesh(this.shared.floodFoamGeo, this.shared.ropeMat);
      foamNear.position.set(0, GROUND_Y - 0.08, waterLen * 0.5 - 0.22);
      const foamFar = new THREE.Mesh(this.shared.floodFoamGeo, this.shared.ropeMat);
      foamFar.position.set(0, GROUND_Y - 0.08, -waterLen * 0.5 + 0.22);
      group.add(foamNear, foamFar);

      gaps.push({
        zMin: zCenter - waterLen * 0.5,
        zMax: zCenter + waterLen * 0.5,
        lanes: [0, 1, 2],
        kind: 'water',
      });
    } else {
      // Continuous seamless roadbed
      const roadMat =
        biome === BIOME.RUINS
          ? this.shared.ruinsMat
          : biome === BIOME.BRIDGE
            ? this.shared.bridgeMat
            : this.shared.trailMat;

      const road = new THREE.Mesh(this.shared.roadFullGeo, roadMat);
      road.position.y = GROUND_Y - 0.7;
      road.receiveShadow = true;
      group.add(road);

      // Shallow decorative shimmer only in non-hazardous attract preview
      if (isFlooded) {
        const flood = new THREE.Mesh(this.shared.floodPlaneGeo, this.shared.waterMat);
        flood.rotation.x = -Math.PI / 2;
        flood.position.y = GROUND_Y + 0.14;
        flood.receiveShadow = true;
        group.add(flood);
      }
    }

    // --- 2. Environment Flanking Scenery by Biome ---
    if (biome === BIOME.BRIDGE) {
      this._decorateBridge(group, hasFullGap);
    } else {
      this._decorateJungleBanks(group, biome);
    }

    // --- 3. Populate Fair Solvable Obstacle Waves ---
    if (allowObstacles) {
      if (hasFullGap) {
        // Only place safe scenic wave far before/after gap (no trap directly on gap lip!)
        if (Math.random() < 0.55) {
          const singleLane = Math.floor(Math.random() * 3);
          const type = Math.random() < 0.5 ? 'rock' : 'snake';
          const obs = this.obstacles.create(type, singleLane, zCenter - SEGMENT_LENGTH * 0.36);
          obstaclesList.push(obs);
          this.scene.add(obs.mesh);
        }
      } else if (brokenBridgeLanes) {
        // Keep broken bridge section clean & readable (maybe 1 rock/crate far after on a safe lane)
        if (Math.random() < 0.4) {
          const safeLane = [0, 1, 2].find((l) => !brokenBridgeLanes.includes(l)) ?? 1;
          const obs = this.obstacles.create('woodBlock', safeLane, zCenter - SEGMENT_LENGTH * 0.38);
          obstaclesList.push(obs);
          this.scene.add(obs.mesh);
        }
      } else if (isFlooded) {
        // Keep the entire water crossing takeoff & landing runway clean and fair!
      } else {
        // Two nicely spaced waves inside a 26m segment (13m apart => always fair reaction!)
        const wavePositions = [zCenter + 6.0, zCenter - 6.8];
        wavePositions.forEach((wz, idx) => {
          if (idx === 1 && Math.random() < 0.12 - difficulty * 0.08) return;
          const wave = this._spawnFairWave(wz, biome, difficulty);
          wave.forEach((obs) => {
            obstaclesList.push(obs);
            this.scene.add(obs.mesh);
          });
        });
      }
    }

    return {
      index: segIndex,
      zCenter,
      zMin,
      zMax,
      biome,
      isFlooded,
      group,
      obstacles: obstaclesList,
      gaps,
    };
  }

  _decorateBridge(group, skipLake) {
    // Wide shimmering tropical lake/river flanking under & beside the bridge
    if (!skipLake) {
      const lake = new THREE.Mesh(this.shared.lakeGeo, this.shared.deepLakeMat);
      lake.rotation.x = -Math.PI / 2;
      lake.position.y = RIVER_Y;
      group.add(lake);
    }

    // Wooden pilings, rope handrails & occasional floating lily pads
    const edgeX = TRACK_WIDTH * 0.5 + 0.12;
    [-1, 1].forEach((side) => {
      const railTop = new THREE.Mesh(this.shared.railGeo, this.shared.ropeMat);
      railTop.rotation.x = Math.PI / 2;
      railTop.position.set(side * edgeX, 1.15, 0);
      group.add(railTop);

      const railMid = new THREE.Mesh(this.shared.railGeo, this.shared.ropeMat);
      railMid.rotation.x = Math.PI / 2;
      railMid.position.set(side * edgeX, 0.65, 0);
      group.add(railMid);

      for (let z = -SEGMENT_LENGTH * 0.42; z <= SEGMENT_LENGTH * 0.42; z += 6.5) {
        const post = new THREE.Mesh(this.shared.postGeo, this.shared.woodMat);
        post.position.set(side * edgeX, 0.55, z);
        post.castShadow = true;
        group.add(post);

        const piling = new THREE.Mesh(this.shared.pilingGeo, this.shared.woodMat);
        piling.position.set(side * (edgeX - 0.35), -1.75, z);
        group.add(piling);
      }

      // Lush distant riverbanks with palm/jungle trees framing the bridge
      const bank = new THREE.Mesh(this.shared.bridgeBankGeo, this.shared.grassMat);
      bank.position.set(side * 47.5, -1.6, 0);
      group.add(bank);

      for (let i = 0; i < 4; i++) {
        const tree = this._makeTree(0.95 + Math.random() * 0.4);
        tree.position.set(
          side * (16.5 + Math.random() * 12),
          -0.6,
          (Math.random() - 0.5) * SEGMENT_LENGTH
        );
        group.add(tree);
      }

      // Floating lily pads on the water
      for (let i = 0; i < 3; i++) {
        const lily = new THREE.Mesh(this.shared.lilyGeo, this.shared.leavesMats[1]);
        lily.position.set(
          side * (7.2 + Math.random() * 5.8),
          RIVER_Y + 0.08,
          (Math.random() - 0.5) * SEGMENT_LENGTH * 0.85
        );
        lily.scale.setScalar(0.8 + Math.random() * 0.7);
        group.add(lily);
      }
    });
  }

  _decorateJungleBanks(group, biome) {
    const bankWidth = 76;
    const edgeOffset = TRACK_WIDTH * 0.5 + bankWidth * 0.5;
    const isFlooded = biome === BIOME.FLOODED;

    [-1, 1].forEach((side) => {
      // Wide continuous lush jungle ground / water basin extending seamlessly into fog
      const ground = new THREE.Mesh(
        this.shared.bankGroundGeo,
        isFlooded ? this.shared.deepLakeMat : this.shared.grassMat
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(side * edgeOffset, isFlooded ? -0.15 : -0.05, 0);
      ground.receiveShadow = true;
      group.add(ground);

      // Curb edging framing the 3-lane track cleanly
      const curb = new THREE.Mesh(
        this.shared.curbGeo,
        biome === BIOME.RUINS ? this.shared.stoneMat : this.shared.curbMat
      );
      curb.position.set(side * (TRACK_WIDTH * 0.5 + 0.3), 0.12, 0);
      curb.receiveShadow = true;
      group.add(curb);

      // Outer forest banks for flooded zone (extends seamlessly to horizon!)
      if (isFlooded) {
        const outerBank = new THREE.Mesh(this.shared.outerBankGeo, this.shared.grassMat);
        outerBank.position.set(side * (TRACK_WIDTH * 0.5 + 41), -0.45, 0);
        group.add(outerBank);

        // Floating lily pads & lotus blossoms on the flooded water beside the path (no floating bushes!)
        for (let i = 0; i < 6; i++) {
          const lx = side * (TRACK_WIDTH * 0.5 + 1.8 + Math.random() * 5.8);
          const lz = (Math.random() - 0.5) * SEGMENT_LENGTH * 0.88;
          const lily = new THREE.Mesh(this.shared.lilyGeo, this.shared.leavesMats[1]);
          lily.position.set(lx, -0.09, lz);
          lily.scale.setScalar(0.75 + Math.random() * 0.65);
          group.add(lily);

          if (Math.random() < 0.35) {
            const lotus = new THREE.Mesh(this.shared.lotusGeo, this.shared.flowerMat);
            lotus.position.set(lx, 0.06, lz);
            group.add(lotus);
          }
        }
      }

      // Layered tropical trees (on solid bank only!)
      const treeCount = 6;
      for (let i = 0; i < treeCount; i++) {
        const depth = isFlooded ? 11.2 + Math.random() * 14 : 3.2 + (i % 2) * 4.8 + Math.random() * 5.2;
        const tree = this._makeTree(0.85 + Math.random() * 0.55);
        tree.position.set(
          side * (TRACK_WIDTH * 0.5 + depth),
          isFlooded ? 0.2 : 0,
          -SEGMENT_LENGTH * 0.45 + (i / treeCount) * SEGMENT_LENGTH * 0.9 + (Math.random() - 0.5) * 2
        );
        group.add(tree);
      }

      // Dense green bushes & tropical ferns along solid ground border
      const bushCount = 6;
      for (let i = 0; i < bushCount; i++) {
        const bush = new THREE.Mesh(
          this.shared.bushGeo,
          this.shared.leavesMats[Math.floor(Math.random() * this.shared.leavesMats.length)]
        );
        const bx = isFlooded
          ? side * (TRACK_WIDTH * 0.5 + 10.6 + Math.random() * 4.2)
          : side * (TRACK_WIDTH * 0.5 + 1.55 + Math.random() * 2.8);
        const bz = (Math.random() - 0.5) * SEGMENT_LENGTH * 0.9;
        bush.position.set(bx, isFlooded ? 0.65 : 0.48, bz);
        bush.scale.set(0.9 + Math.random() * 0.65, 0.7 + Math.random() * 0.4, 0.9 + Math.random() * 0.6);
        bush.castShadow = true;
        group.add(bush);
      }

      // Ancient temple ruins props (weathered pillars & glowing braziers)
      if (biome === BIOME.RUINS) {
        for (let z = -8; z <= 8; z += 16) {
          const pillar = new THREE.Mesh(this.shared.pillarGeo, this.shared.stoneMat);
          pillar.position.set(side * (TRACK_WIDTH * 0.5 + 1.6), 2.7, z);
          pillar.castShadow = true;
          group.add(pillar);

          // Glowing warm torch flame crowning alternate pillars
          if (z > 0) {
            const bowl = new THREE.Mesh(this.shared.ruinsBowlGeo, this.shared.woodMat);
            bowl.position.set(side * (TRACK_WIDTH * 0.5 + 1.6), 5.55, z);
            const flame = new THREE.Mesh(this.shared.ruinsFlameGeo, this.shared.flameMat);
            flame.position.set(side * (TRACK_WIDTH * 0.5 + 1.6), 5.9, z);
            group.add(bowl, flame);
          }
        }
      }
    });

    // Dramatic overhead ancient sandstone arch spanning the ruins path!
    if (biome === BIOME.RUINS) {
      const archBeam = new THREE.Mesh(this.shared.ruinsArchGeo, this.shared.stoneMat);
      archBeam.position.set(0, 5.75, -8);
      archBeam.castShadow = true;
      group.add(archBeam);

      const crest = new THREE.Mesh(this.shared.ruinsCrestGeo, this.shared.stoneMat);
      crest.position.set(0, 7.1, -8);
      crest.rotation.y = Math.PI / 4;
      group.add(crest);
    }

    // Lush overhanging jungle canopy vines framing the sunlit trail
    if (biome === BIOME.TRAIL && Math.random() < 0.45) {
      const archZ = (Math.random() - 0.5) * 8;
      const bough = new THREE.Mesh(this.shared.boughGeo, this.shared.barkMat);
      bough.rotation.z = Math.PI / 2;
      bough.position.set(0, 6.2, archZ);
      group.add(bough);
      const vineGeo = this._cachedGeo('vineGeo', () => new THREE.CylinderGeometry(0.03, 0.04, 2.2, 4));
      for (let x = -4; x <= 4; x += 2) {
        const vine = new THREE.Mesh(vineGeo, this.shared.leavesMats[1]);
        vine.scale.y = 0.8 + Math.random() * 0.5;
        vine.position.set(x, 5.1, archZ);
        group.add(vine);
      }
    }
  }

  _makeTree(scale = 1) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(this.shared.trunkGeo, this.shared.barkMat);
    trunk.position.y = 3.5;
    trunk.rotation.z = (Math.random() - 0.5) * 0.09;
    trunk.castShadow = true;
    tree.add(trunk);

    const leafMat1 = this.shared.leavesMats[Math.floor(Math.random() * this.shared.leavesMats.length)];
    const leafMat2 = this.shared.leavesMats[Math.floor(Math.random() * this.shared.leavesMats.length)];

    const crownMain = new THREE.Mesh(this.shared.canopyLargeGeo, leafMat1);
    crownMain.position.set((Math.random() - 0.5) * 0.6, 7.2, (Math.random() - 0.5) * 0.6);
    crownMain.scale.set(1.25, 0.78, 1.2);
    crownMain.castShadow = true;
    tree.add(crownMain);

    const crownTop = new THREE.Mesh(this.shared.canopyMidGeo, leafMat2);
    crownTop.position.set((Math.random() - 0.5) * 1.2, 8.6, (Math.random() - 0.5) * 1.0);
    crownTop.scale.set(1.15, 0.75, 1.15);
    tree.add(crownTop);

    tree.scale.setScalar(scale);
    return tree;
  }

  /**
   * Guaranteed-solvable fair obstacle wave generator.
   * Every pattern leaves at least ONE clearly reachable escape route (open lane,
   * jumpable low obstacle, or slide-under high log).
   */
  _spawnFairWave(worldZ, biome, difficulty) {
    const result = [];
    const roll = Math.random();

    const pickSolid = () => {
      const r = Math.random();
      if (r < 0.25) return 'tiger';
      if (r < 0.46) return 'boar';
      if (r < 0.73) return 'rock';
      return 'woodBlock';
    };

    const pickLow = () => {
      const r = Math.random();
      if (r < 0.36) return 'snake';
      if (r < 0.68) return 'scorpion';
      return 'fallenTreeLow';
    };

    // Pattern A: Wide jumpable fallen tree across all 3 lanes (pure jump challenge!)
    if (roll < 0.14) {
      result.push(this.obstacles.create('fallenTreeLow', 0, worldZ, { span: 3 }));
      return result;
    }

    // Pattern B: Full-width elevated fallen trunk arch (pure slide-under challenge!)
    if (roll < 0.27) {
      result.push(this.obstacles.create('fallenTreeHigh', 0, worldZ, { span: 3 }));
      return result;
    }

    // Pattern C: Two solid blockers leaving 1 clearly open lane (scales with difficulty)
    if (roll < 0.52 + difficulty * 0.16) {
      const openLane = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === openLane) continue;
        const type = pickSolid();
        const canAmbush = type === 'tiger' && (l === 0 || l === 2) && Math.random() < 0.7;
        result.push(this.obstacles.create(type, l, worldZ, { ambush: canAmbush }));
      }
      return result;
    }

    // Pattern D: Mixed lane combo (1 solid + 1 low jump or 1 high slide + 1 open lane)
    if (roll < 0.8) {
      const lanes = [0, 1, 2];
      // Shuffle
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }
      const solidType = pickSolid();
      const canAmbush = solidType === 'tiger' && (lanes[0] === 0 || lanes[0] === 2);
      result.push(this.obstacles.create(solidType, lanes[0], worldZ, { ambush: canAmbush }));
      const secondType = Math.random() < 0.42 ? 'fallenTreeHigh' : pickLow();
      result.push(this.obstacles.create(secondType, lanes[1], worldZ));
      return result;
    }

    // Pattern E: Single animal/environmental obstacle (great for early flow & tiger ambush showcase)
    const singleLane = Math.floor(Math.random() * 3);
    const singleType = biome === BIOME.FLOODED ? (Math.random() < 0.5 ? 'rock' : 'snake') : pickSolid();
    result.push(
      this.obstacles.create(singleType, singleLane, worldZ, {
        ambush: singleType === 'tiger',
      })
    );
    return result;
  }

  /**
   * Returns exact ground status at world position (x, z) directly from generated road meshes.
   * Ensures Mowgli only falls into visibly carved gaps/broken planks!
   */
  getGroundState(x, z) {
    for (const seg of this.segments) {
      if (z >= seg.zMin && z <= seg.zMax) {
        // Check carved gaps & water crossings inside this segment
        for (const gap of seg.gaps) {
          if (z >= gap.zMin && z <= gap.zMax) {
            const isWaterHazard = gap.kind === 'water';
            if (gap.lanes.length === 3) {
              return { isGap: true, isWaterHazard, groundY: RIVER_Y, inWater: isWaterHazard };
            }
            // Check which lane x falls inside (with slight forgiving edge margin)
            for (const lane of gap.lanes) {
              const cx = LANES[lane];
              if (Math.abs(x - cx) < LANE_WIDTH * 0.42) {
                return { isGap: true, isWaterHazard, groundY: RIVER_Y, inWater: isWaterHazard };
              }
            }
          }
        }
        return {
          isGap: false,
          isWaterHazard: false,
          groundY: GROUND_Y,
          inWater: Boolean(this.attractMode && seg.isFlooded),
        };
      }
    }
    return { isGap: false, isWaterHazard: false, groundY: GROUND_Y, inWater: false };
  }

  update(dt, playerZ, difficulty, sound, particles, attractMode = false) {
    this.attractMode = attractMode;
    // Scroll shimmering water texture continuously
    this.waterOffset += dt * 0.48;
    this.textures.water.offset.y = -this.waterOffset;
    this.textures.water.offset.x = Math.sin(this.waterOffset * 0.6) * 0.08;

    // Keep sky dome & sun shadow camera tracking Mowgli cleanly
    this.skyDome.position.set(0, 0, playerZ);
    this.sunLight.position.set(16, 32, playerZ + 18);
    this.sunLight.target.position.set(0, 0, playerZ - 12);
    this.sunLight.target.updateMatrixWorld();

    // Update all dynamic obstacles (charging boars, ambushing tigers, swaying snakes, scorpions)
    for (const seg of this.segments) {
      for (const obs of seg.obstacles) {
        this.obstacles.updateObstacle(obs, dt, playerZ, sound, particles);
      }
    }

    // Recycle passed segments far behind camera and spawn fresh seamless ones ahead
    const recycleBehindZ = playerZ + SEGMENT_LENGTH * SEGMENTS_BEHIND + 4;
    while (this.segments.length > 0 && this.segments[0].zMin > recycleBehindZ) {
      const old = this.segments.shift();
      old.obstacles.forEach((o) => {
        this.scene.remove(o.mesh);
        this.obstacles.release(o);
      });
      this.scene.remove(old.group);

      const newIndex = this.nextSegmentIndex++;
      const lastSeg = this.segments[this.segments.length - 1];
      const newZ = lastSeg.zCenter - SEGMENT_LENGTH;
      const fresh = this._createSegment(newIndex, newZ, !attractMode, difficulty);
      this.segments.push(fresh);
      this.scene.add(fresh.group);
    }
  }

  dispose() {
    this.segments.forEach((seg) => {
      seg.obstacles.forEach((o) => this.scene.remove(o.mesh));
      this.scene.remove(seg.group);
    });
    this.segments = [];
    this.obstacles.dispose();
    const seen = new Set();
    this.skyDome?.traverse((obj) => {
      if (obj.geometry && !seen.has(obj.geometry)) {
        seen.add(obj.geometry);
        obj.geometry.dispose();
      }
      if (obj.material && !seen.has(obj.material)) {
        seen.add(obj.material);
        obj.material.dispose();
      }
    });
    if (this.skyDome) this.scene.remove(this.skyDome);
    this._geoCache.forEach((g) => g.dispose());
    this._geoCache.clear();
    Object.values(this.shared).forEach((item) => {
      if (Array.isArray(item)) item.forEach((sub) => sub?.dispose?.());
      else item?.dispose?.();
    });
  }
}
