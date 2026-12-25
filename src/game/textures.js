import * as THREE from 'three';

// Seeded tiny PRNG so procedural textures are crisp & deterministic
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function configureTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

/**
 * Creates all shared procedural textures once for high performance on PC & Android.
 */
export function createGameTextures() {
  return {
    trailPath: buildTrailPathTexture(),
    ruinsPath: buildRuinsPathTexture(),
    bridgePlanks: buildBridgePlanksTexture(),
    jungleGrass: buildJungleGrassTexture(),
    bark: buildBarkTexture(),
    tigerFur: buildTigerFurTexture(),
    water: buildWaterTexture(),
    stone: buildStoneTexture(),
    woodCrate: buildWoodCrateTexture(),
    particleSoft: buildSoftParticleTexture(),
    shadowBlob: buildShadowBlobTexture(),
    skyGradient: buildSkyGradientTexture(),
  };
}

/**
 * Disposes all generated CanvasTexture GPU resources cleanly.
 */
export function disposeGameTextures(textures) {
  if (!textures) return;
  Object.values(textures).forEach((tex) => tex?.dispose?.());
}

// Muddy jungle trail with 3 VERY clear worn running lanes + mossy edges
function buildTrailPathTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(101);

  // Base warm packed earth
  ctx.fillStyle = '#8b5e36';
  ctx.fillRect(0, 0, 512, 512);

  // Grassy/mossy side shoulders
  const leftGrad = ctx.createLinearGradient(0, 0, 72, 0);
  leftGrad.addColorStop(0, '#36742f');
  leftGrad.addColorStop(0.55, '#4d7d34');
  leftGrad.addColorStop(1, 'rgba(139,94,54,0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 72, 512);

  const rightGrad = ctx.createLinearGradient(440, 0, 512, 0);
  rightGrad.addColorStop(0, 'rgba(139,94,54,0)');
  rightGrad.addColorStop(0.45, '#4d7d34');
  rightGrad.addColorStop(1, '#36742f');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(440, 0, 72, 512);

  // Three brighter worn dirt running tracks aligned with LANES (-w, 0, +w)
  // Track width is 9.25m, lane spacing 2.65m => lane centers at x = 0.5 +/- (2.65/9.25) = 0.2135, 0.5, 0.7865
  const laneCenters = [512 * 0.2135, 512 * 0.5, 512 * 0.7865];
  laneCenters.forEach((cx) => {
    const g = ctx.createLinearGradient(cx - 58, 0, cx + 58, 0);
    g.addColorStop(0, 'rgba(182, 132, 79, 0)');
    g.addColorStop(0.25, 'rgba(196, 148, 92, 0.55)');
    g.addColorStop(0.5, 'rgba(214, 168, 108, 0.78)');
    g.addColorStop(0.75, 'rgba(196, 148, 92, 0.55)');
    g.addColorStop(1, 'rgba(182, 132, 79, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 60, 0, 120, 512);
  });

  // Subtle recessed lane divider strips (between lane 0/1 and 1/2)
  const dividers = [512 * 0.3567, 512 * 0.6433];
  dividers.forEach((dx) => {
    ctx.fillStyle = 'rgba(58, 39, 20, 0.52)';
    ctx.fillRect(dx - 7, 0, 14, 512);
    // Dashed sunlit moss/pebble tufts for speed sense
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(90, 138, 56, 0.78)' : 'rgba(130, 108, 72, 0.6)';
      ctx.beginPath();
      ctx.ellipse(dx + (rand() - 0.5) * 6, y + 8, 5 + rand() * 4, 8 + rand() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Earth grain, pebbles & footprints
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 3.5;
    ctx.fillStyle =
      rand() > 0.5
        ? `rgba(62, 38, 19, ${0.14 + rand() * 0.16})`
        : `rgba(225, 185, 128, ${0.1 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered fallen jungle leaves on the margins
  for (let i = 0; i < 42; i++) {
    const side = rand() > 0.5 ? rand() * 75 : 437 + rand() * 75;
    const y = rand() * 512;
    ctx.save();
    ctx.translate(side, y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = rand() > 0.35 ? '#3d8f34' : '#b88f2d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return configureTexture(canvas, 1, 2.2);
}

// Ancient mossy temple stone path with 3 clear carved flagstones lanes
function buildRuinsPathTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(202);

  ctx.fillStyle = '#47573d'; // mossy mortar base
  ctx.fillRect(0, 0, 512, 512);

  // Carved stone slabs arranged cleanly per lane
  const cols = [
    [16, 178],
    [186, 326],
    [334, 496],
  ];
  const rows = 8;
  const rowH = 512 / rows;

  cols.forEach(([x0, x1], laneIdx) => {
    const w = x1 - x0;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH + 4;
      const h = rowH - 8;
      const shade = 142 + Math.floor((rand() - 0.5) * 26) + (laneIdx === 1 ? 10 : 0);
      ctx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 22})`;
      ctx.beginPath();
      ctx.roundRect(x0 + 3, y, w - 6, h, 6);
      ctx.fill();

      // Subtle bevel highlight
      ctx.strokeStyle = 'rgba(245, 232, 195, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 5, y + 2, w - 10, h - 4);

      // Center carved temple rune line on middle lane
      if (laneIdx === 1 && r % 2 === 0) {
        ctx.strokeStyle = 'rgba(92, 82, 58, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x0 + 28, y + 14, w - 56, h - 28);
      }

      // Cracks & specks
      if (rand() > 0.55) {
        ctx.strokeStyle = 'rgba(42, 48, 34, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const cx = x0 + 20 + rand() * (w - 40);
        const cy = y + 8 + rand() * (h - 16);
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (rand() - 0.5) * 38, cy + (rand() - 0.5) * 24);
        ctx.stroke();
      }
    }
  });

  // Glowing golden-moss lane separators
  const dividers = [182, 330];
  dividers.forEach((dx) => {
    ctx.fillStyle = '#314728';
    ctx.fillRect(dx - 5, 0, 10, 512);
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = '#c49f4d';
      ctx.fillRect(dx - 3, y + 12, 6, 36);
    }
  });

  // Moss patches creeping from edges
  for (let i = 0; i < 120; i++) {
    const x = rand() > 0.5 ? rand() * 52 : 460 + rand() * 52;
    const y = rand() * 512;
    ctx.fillStyle = `rgba(68, 128, 48, ${0.35 + rand() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, 4 + rand() * 11, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTexture(canvas, 1, 2.2);
}

// Wooden bridge planks with visible lane runner beams
function buildBridgePlanksTexture() {
  const { canvas, ctx } = makeCanvas(512, 512);
  const rand = mulberry32(303);

  ctx.fillStyle = '#24140a'; // dark gap between planks
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 16;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH + 3;
    const h = plankH - 6;
    const r = 132 + Math.floor((rand() - 0.5) * 32);
    const g = Math.floor(r * 0.64);
    const b = Math.floor(r * 0.36);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(4, y, 504, h);

    // Wood grain lines
    ctx.strokeStyle = `rgba(54, 30, 12, ${0.22 + rand() * 0.18})`;
    ctx.lineWidth = 1.5;
    for (let l = 0; l < 4; l++) {
      const ly = y + 4 + rand() * (h - 8);
      ctx.beginPath();
      ctx.moveTo(4, ly);
      ctx.lineTo(508, ly + (rand() - 0.5) * 3);
      ctx.stroke();
    }

    // Iron nails at lane joints
    [40, 178, 190, 324, 336, 472].forEach((nx) => {
      ctx.fillStyle = '#2a2623';
      ctx.beginPath();
      ctx.arc(nx, y + h * 0.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Two dark longitudinal divider beams marking the 3 lanes
  [182, 330].forEach((dx) => {
    ctx.fillStyle = 'rgba(56, 32, 14, 0.85)';
    ctx.fillRect(dx - 8, 0, 16, 512);
    ctx.fillStyle = 'rgba(186, 134, 78, 0.42)';
    ctx.fillRect(dx - 2, 0, 4, 512);
  });

  return configureTexture(canvas, 1, 2.4);
}

// Lush jungle floor grass texture
function buildJungleGrassTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rand = mulberry32(404);

  ctx.fillStyle = '#2e732e';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1100; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle =
      rand() > 0.45
        ? `rgba(78, 158, 56, ${0.35 + rand() * 0.35})`
        : `rgba(28, 74, 28, ${0.35 + rand() * 0.35})`;
    ctx.fillRect(x, y, 2 + rand() * 4, 5 + rand() * 10);
  }
  // Tiny sunlit flowers
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = rand() > 0.4 ? '#f6d84b' : '#ff7b54';
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTexture(canvas, 4, 4);
}

// Tropical tree bark
function buildBarkTexture() {
  const { canvas, ctx } = makeCanvas(128, 256);
  const rand = mulberry32(505);

  ctx.fillStyle = '#5c3c24';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 80; i++) {
    const x = rand() * 128;
    const w = 2 + rand() * 5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(38, 22, 12, 0.5)' : 'rgba(122, 84, 50, 0.4)';
    ctx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = 'rgba(72, 118, 52, 0.35)';
    ctx.beginPath();
    ctx.ellipse(rand() * 128, rand() * 256, 6 + rand() * 8, 14 + rand() * 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return configureTexture(canvas, 1, 2);
}

// Vivid Bengal Tiger striped fur!
function buildTigerFurTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rand = mulberry32(606);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#f28c1b');
  grad.addColorStop(0.55, '#e87612');
  grad.addColorStop(0.85, '#f7e5c6');
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Bold organic stripes
  ctx.fillStyle = '#1d140e';
  for (let i = 0; i < 14; i++) {
    const x = i * 19 + rand() * 6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 18, 95, x + (rand() - 0.5) * 10, 185 + rand() * 35);
    ctx.lineTo(x + 8 + rand() * 4, 185 + rand() * 25);
    ctx.quadraticCurveTo(x + 12 + (rand() - 0.5) * 14, 90, x + 9, 0);
    ctx.closePath();
    ctx.fill();
  }
  return configureTexture(canvas, 1, 1);
}

// Sparkling jungle water / flooded ripple texture
function buildWaterTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rand = mulberry32(707);

  ctx.fillStyle = '#1f9cb0';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.strokeStyle =
      rand() > 0.45 ? 'rgba(180, 245, 255, 0.36)' : 'rgba(12, 82, 98, 0.32)';
    ctx.lineWidth = 2 + rand() * 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + rand() * 24, 5 + rand() * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  return configureTexture(canvas, 2, 4);
}

// Mossy temple stone for arches & boulders
function buildStoneTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  const rand = mulberry32(808);

  ctx.fillStyle = '#8b8570';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(54, 52, 40, 0.5)';
    ctx.fillRect(0, y, 256, 3);
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < 256; x += 64) {
      ctx.fillRect(x, y, 3, 32);
    }
  }
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle =
      rand() > 0.32
        ? `rgba(110, 104, 86, ${0.25 + rand() * 0.25})`
        : `rgba(74, 124, 54, ${0.28 + rand() * 0.32})`;
    ctx.fillRect(rand() * 256, rand() * 256, 4 + rand() * 8, 4 + rand() * 8);
  }
  return configureTexture(canvas, 1, 1);
}

// Carved/strapped timber block texture
function buildWoodCrateTexture() {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#7c4c27';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 42) {
    ctx.strokeStyle = '#3d210f';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, y + 2, 252, 38);
  }
  // Diagonal bracing beam
  ctx.strokeStyle = '#a0693b';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(238, 238);
  ctx.moveTo(238, 18);
  ctx.lineTo(18, 238);
  ctx.stroke();

  // Outer carved frame
  ctx.strokeStyle = '#b47c45';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.strokeStyle = '#3b2110';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, 216, 216);

  return configureTexture(canvas, 1, 1);
}

// Soft radial sprite for dust / splashes / fireflies
function buildSoftParticleTexture() {
  const { canvas, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft ground contact shadow under Mowgli & animals
function buildShadowBlobTexture() {
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  g.addColorStop(0, 'rgba(12, 24, 14, 0.62)');
  g.addColorStop(0.6, 'rgba(12, 24, 14, 0.28)');
  g.addColorStop(1, 'rgba(12, 24, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

// Warm golden tropical sky dome gradient
function buildSkyGradientTexture() {
  const { canvas, ctx } = makeCanvas(64, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1e6e8c');
  g.addColorStop(0.32, '#4ba8ad');
  g.addColorStop(0.54, '#9ee0cf');
  g.addColorStop(0.66, '#f9e3a2');
  g.addColorStop(0.75, '#ffd087');
  g.addColorStop(0.86, '#6ca994');
  g.addColorStop(1.0, '#2e6b58');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
