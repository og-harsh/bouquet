import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ============================================================================
// 1. DEVICE ADAPTATION & DETERMINISTIC PRNG
// ============================================================================
const IS_MOBILE =
  window.matchMedia('(max-width: 768px)').matches ||
  window.matchMedia('(pointer: coarse)').matches;

const QUALITY = IS_MOBILE ? 0.68 : 1.0;

function createRNG(seed = 20261219) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = createRNG(884217);
const rand = (a, b) => a + (b - a) * rng();
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
const gauss = () => {
  const u = Math.max(1e-6, rng());
  const v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// ============================================================================
// 2. PALETTE & BOUQUET PROPORTIONS
// ============================================================================
const LILY_RINGS = [
  { count: 1, polarDeg: 4.0, azOffsetDeg: 0.0 },
  { count: 5, polarDeg: 34.0, azOffsetDeg: 10.0 },
  { count: 9, polarDeg: 68.0, azOffsetDeg: 6.0 },
];

const LILY_LENGTH = 1.48;
const PETAL_WIDTH = 0.49;
const SEPAL_WIDTH = 0.37;
const DEW_PER_PETAL = 10;
const LEAF_COUNT = 48;
const DOME_CENTER = new THREE.Vector3(0, 1.02, 0);
const DOME_RADIUS = 0.96;

const C_LILY_WHITE   = new THREE.Color(255 / 255, 252 / 255, 254 / 255);
const C_LILY_PINK    = new THREE.Color(255 / 255,  84 / 255, 172 / 255);
const C_LILY_DEEP    = new THREE.Color(232 / 255,  10 / 255, 108 / 255);
const C_LILY_SPOT    = new THREE.Color(142 / 255,   6 / 255,  52 / 255);
const C_LILY_THROAT  = new THREE.Color(218 / 255, 242 / 255, 122 / 255);
const C_MORPHO_LIGHT = new THREE.Color(160 / 255, 244 / 255, 255 / 255);

// Multilingual Suhani token index groups
const TOK_ALL_SUHANI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const TOK_CORE_LANGS = [1, 2, 3, 4, 5, 6, 7, 8];
const TOK_HEART_LANGS = [9, 10, 11, 12, 13, 14, 1, 2, 3];

// ============================================================================
// 3. MULTILINGUAL "SUHANI" 4x4 TEXTURE ATLAS (EN, HI, PA, UR, JA, KO)
// ============================================================================
const ATLAS_TOKENS = [
  { text: '.',         font: 'JetBrains Mono',       baseSize: 160 }, // 0: velvety micro-dot
  { text: 'Suhani',    font: 'JetBrains Mono',       baseSize: 122 }, // 1: English
  { text: 'सुहानी',     font: 'Noto Sans Devanagari', baseSize: 132 }, // 2: Hindi
  { text: 'ਸੁਹਾਨੀ',     font: 'Noto Sans Gurmukhi',   baseSize: 132 }, // 3: Punjabi
  { text: 'سہانی',     font: 'Noto Sans Arabic',     baseSize: 136 }, // 4: Urdu
  { text: 'スハニ',     font: 'Noto Sans JP',         baseSize: 130 }, // 5: Japanese
  { text: '수하니',     font: 'Noto Sans KR',         baseSize: 130 }, // 6: Korean
  { text: 'SUHANI',    font: 'JetBrains Mono',       baseSize: 112 }, // 7: English Caps
  { text: 'suhani',    font: 'JetBrains Mono',       baseSize: 120 }, // 8: English Lower
  { text: 'Suhani ♡',  font: 'JetBrains Mono',       baseSize: 102 }, // 9: English Heart
  { text: 'सुहानी ♡',   font: 'Noto Sans Devanagari', baseSize: 114 }, // 10: Hindi Heart
  { text: 'ਸੁਹਾਨੀ ♡',   font: 'Noto Sans Gurmukhi',   baseSize: 114 }, // 11: Punjabi Heart
  { text: 'سہانی ♡',   font: 'Noto Sans Arabic',     baseSize: 118 }, // 12: Urdu Heart
  { text: 'スハニ ♡',   font: 'Noto Sans JP',         baseSize: 112 }, // 13: Japanese Heart
  { text: '수하니 ♡',   font: 'Noto Sans KR',         baseSize: 112 }, // 14: Korean Heart
  { text: '__STAR__',  font: 'JetBrains Mono',       baseSize: 120 }, // 15: soft stardust sparkle
];

const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = 2048;
atlasCanvas.height = 2048;

function drawTokenAtlas(canvas) {
  const size = canvas.width;
  const cols = 4;
  const cell = size / cols;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ATLAS_TOKENS.forEach((item, idx) => {
    const cx = (idx % cols) * cell + cell * 0.5;
    const cy = Math.floor(idx / cols) * cell + cell * 0.5;

    if (item.text === '__STAR__') {
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cell * 0.44);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.24, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0.34)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.44, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (item.text === '.') {
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cell * 0.34);
      grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
      grad.addColorStop(0.65, 'rgba(255,255,255,0.95)');
      grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Auto-fit text width inside cell so zero bleeding occurs between scripts
    let fontSize = item.baseSize;
    const fontStack = `"${item.font}", "Noto Sans Devanagari", "Noto Sans Gurmukhi", "Noto Sans Arabic", "Noto Sans JP", "Noto Sans KR", "JetBrains Mono", sans-serif`;
    ctx.font = `700 ${fontSize}px ${fontStack}`;
    const measured = ctx.measureText(item.text).width;
    const maxW = cell * 0.84;
    if (measured > maxW) {
      fontSize = Math.floor(fontSize * (maxW / measured));
      ctx.font = `700 ${fontSize}px ${fontStack}`;
    }

    ctx.shadowColor = 'rgba(255, 255, 255, 0.48)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(item.text, cx, cy);
    ctx.shadowBlur = 0;
    ctx.fillText(item.text, cx, cy);
  });
}

function buildTokenAtlas() {
  drawTokenAtlas(atlasCanvas);
  const tex = new THREE.CanvasTexture(atlasCanvas);
  tex.flipY = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  // Redraw crisp GPU atlas automatically the instant Google Fonts finish loading
  if (document.fonts && document.fonts.load) {
    const loads = [
      document.fonts.load('700 96px "JetBrains Mono"', 'Suhani'),
      document.fonts.load('700 96px "Noto Sans Devanagari"', 'सुहानी'),
      document.fonts.load('700 96px "Noto Sans Gurmukhi"', 'ਸੁਹਾਨੀ'),
      document.fonts.load('700 96px "Noto Sans Arabic"', 'سہانی'),
      document.fonts.load('700 96px "Noto Sans JP"', 'スハニ'),
      document.fonts.load('700 96px "Noto Sans KR"', '수하니'),
    ];
    Promise.allSettled(loads).then(() => {
      drawTokenAtlas(atlasCanvas);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

function buildGlowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(220, 252, 255, 1.0)');
  g.addColorStop(0.25, 'rgba(110, 224, 255, 0.65)');
  g.addColorStop(0.6, 'rgba(30, 130, 255, 0.18)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 4. POINT BUFFER ACCUMULATOR (Bouquet Geometry)
// ============================================================================
const MAX_POINTS = Math.floor(125000 * QUALITY);
const posArr   = new Float32Array(MAX_POINTS * 3);
const startArr = new Float32Array(MAX_POINTS * 3);
const normArr  = new Float32Array(MAX_POINTS * 3);
const colArr   = new Float32Array(MAX_POINTS * 3);
const sizeArr  = new Float32Array(MAX_POINTS);
const tokArr   = new Float32Array(MAX_POINTS);
const delayArr = new Float32Array(MAX_POINTS);
const bloomArr = new Float32Array(MAX_POINTS * 3);
const metaArr  = new Float32Array(MAX_POINTS * 2);

let ptCount = 0;

const dewPositions = [];
const dewColors = [];
const dewSizes = [];
const dewPhases = [];

function addPoint(
  x, y, z,
  nx, ny, nz,
  r, g, b,
  size, tokenIdx, ao = 1.0, category = 0,
  bx = 0, by = 0, bz = 0
) {
  if (ptCount >= MAX_POINTS) return;
  const i3 = ptCount * 3;
  const i2 = ptCount * 2;

  posArr[i3]     = x;
  posArr[i3 + 1] = y;
  posArr[i3 + 2] = z;

  const nLen = Math.hypot(nx, ny, nz) || 1.0;
  normArr[i3]     = nx / nLen;
  normArr[i3 + 1] = ny / nLen;
  normArr[i3 + 2] = nz / nLen;

  colArr[i3]     = clamp(r, 0, 1.3);
  colArr[i3 + 1] = clamp(g, 0, 1.3);
  colArr[i3 + 2] = clamp(b, 0, 1.3);

  sizeArr[ptCount] = size * (IS_MOBILE ? 1.16 : 1.0);
  tokArr[ptCount]  = tokenIdx;

  const hNorm = clamp((y + 2.55) / 5.15, 0, 1);
  const angle = Math.atan2(z, x);
  const spiral = ((angle + Math.PI) / (Math.PI * 2)) * 0.16;
  delayArr[ptCount] = clamp(hNorm * 0.72 + spiral + rand(-0.07, 0.07), 0, 0.98);

  const swirlR = 2.4 + rand(0.15, 3.6);
  const swirlA = angle - 2.3 + rand(-0.75, 0.75);
  startArr[i3]     = Math.cos(swirlA) * swirlR - 0.55;
  startArr[i3 + 1] = y + rand(-1.3, 1.6);
  startArr[i3 + 2] = Math.sin(swirlA) * swirlR;

  bloomArr[i3]     = bx;
  bloomArr[i3 + 1] = by;
  bloomArr[i3 + 2] = bz;

  metaArr[i2]     = ao;
  metaArr[i2 + 1] = category;

  ptCount++;
}

function addDew(x, y, z, r = 1.0, g = 0.98, b = 1.0, size = 12.0) {
  dewPositions.push(x, y, z);
  dewColors.push(r, g, b);
  dewSizes.push(size);
  dewPhases.push(rand(0, Math.PI * 2));
}

function makeBasis(axis) {
  const n = axis.clone().normalize();
  const ref = Math.abs(n.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t = new THREE.Vector3().crossVectors(ref, n).normalize();
  const b = new THREE.Vector3().crossVectors(n, t).normalize();
  return { t, b, n };
}

function sphericalDir(polarRad, azimuthRad) {
  return new THREE.Vector3(
    Math.sin(polarRad) * Math.cos(azimuthRad),
    Math.cos(polarRad),
    Math.sin(polarRad) * Math.sin(azimuthRad)
  ).normalize();
}

// ============================================================================
// 5. BUILD 15 STARGAZER LILIES + EXACT BUTTERFLY PERCH TARGET ON HERO FLOWER
// ============================================================================
const lilyDirs = [];
const tmpCol = new THREE.Color();

// Exact perch coordinates on the front-facing petal of the top hero lily
const perchLocalPos = new THREE.Vector3(0, 2.25, 0.45);
const perchLocalLook = new THREE.Vector3(0.25, 2.32, 0.95);

function buildStargazerLily(basePos, axis, scale = 1.0, rollOffset = 0, isHeroTop = false) {
  const { t, b, n } = makeBasis(axis);

  const uSteps = Math.round(35 * Math.sqrt(QUALITY));
  const vSteps = Math.round(18 * Math.sqrt(QUALITY));

  for (let pIdx = 0; pIdx < 6; pIdx++) {
    const isInner = pIdx % 2 === 0;
    const pAngle = (pIdx / 6) * Math.PI * 2 + rollOffset + (isHeroTop ? 0 : rand(-0.035, 0.035));
    const dirR = t.clone().multiplyScalar(Math.cos(pAngle))
      .addScaledVector(b, Math.sin(pAngle)).normalize();
    const dirS = new THREE.Vector3().crossVectors(n, dirR).normalize();

    const length = LILY_LENGTH * scale * (isInner ? 1.0 : 0.95) * rand(0.96, 1.04);
    const maxW   = (isInner ? PETAL_WIDTH : SEPAL_WIDTH) * scale * rand(0.96, 1.04);
    const tiltUp = isInner ? 0.52 : 0.39;

    // Record exact resting spot on the front petal of the top hero lily
    if (isHeroTop && pIdx === 0) {
      const uP = 0.48;
      const radialP = length * (0.06 + 0.96 * Math.pow(uP, 0.86));
      const archP = length * (tiltUp * Math.sin(uP * Math.PI * 0.88) + 0.05);
      const liftP = archP + 0.16; // Rest cleanly on top of the petal surface

      perchLocalPos.set(
        basePos.x + dirR.x * radialP + n.x * liftP,
        basePos.y + dirR.y * radialP + n.y * liftP,
        basePos.z + dirR.z * radialP + n.z * liftP
      );
      // Butterfly faces slightly outward and gently tilted along the hero petal
      perchLocalLook.copy(perchLocalPos)
        .addScaledVector(dirR, 0.55)
        .addScaledVector(dirS, 0.22)
        .addScaledVector(n, 0.16);
    }

    const spotCount = isInner ? 20 : 14;
    const spots = [];
    for (let s = 0; s < spotCount; s++) {
      spots.push({
        u: rand(0.14, 0.62),
        v: rand(-0.56, 0.56),
        rad: rand(0.034, 0.068)
      });
    }

    for (let iu = 0; iu <= uSteps; iu++) {
      for (let iv = 0; iv <= vSteps; iv++) {
        const u = clamp((iu + rand(-0.32, 0.32)) / uSteps, 0.015, 0.995);
        const v = clamp(((iv + rand(-0.32, 0.32)) / vSteps) * 2 - 1, -1, 1);

        const wEnv = Math.pow(Math.sin(u * Math.PI), 0.68) * (1.0 - 0.14 * u);
        const side = v * maxW * wEnv;

        const radial = length * (
          0.06 + 0.96 * Math.pow(u, 0.86) - 0.18 * Math.pow(Math.max(0, u - 0.56), 2.05)
        );
        const arch = length * (
          tiltUp * Math.sin(u * Math.PI * 0.88)
          - 0.45 * Math.pow(Math.max(0, u - 0.44), 2.0)
          + (isInner ? 0.05 : -0.015)
        );

        const midribGroove = -0.055 * (1.0 - Math.abs(v)) * Math.sin(u * Math.PI);
        const edgeRuffle = Math.sin(u * 14.0 + pIdx * 1.9) * 0.034 * (v * v) * u;
        const lift = arch + midribGroove + edgeRuffle;

        const px = basePos.x + dirR.x * radial + dirS.x * side + n.x * lift;
        const py = basePos.y + dirR.y * radial + dirS.y * side + n.y * lift;
        const pz = basePos.z + dirR.z * radial + dirS.z * side + n.z * lift;

        const curlSlope = 0.54 - 1.14 * u;
        const sideSlope = -v * 0.36;
        const nx = n.x + dirR.x * (-curlSlope * 0.52) + dirS.x * sideSlope;
        const ny = n.y + dirR.y * (-curlSlope * 0.52) + dirS.y * sideSlope;
        const nz = n.z + dirR.z * (-curlSlope * 0.52) + dirS.z * sideSlope;

        const absV = Math.abs(v);
        const pinkBand = (1.0 - smoothstep(0.30, 0.72, absV)) * (1.0 - smoothstep(0.74, 0.93, u));
        const deepFlame = (1.0 - smoothstep(0.05, 0.36, absV)) * (1.0 - smoothstep(0.42, 0.78, u));
        const limeStar = (1.0 - smoothstep(0.0, 0.15, u)) * (1.0 - smoothstep(0.0, 0.44, absV));

        tmpCol.copy(C_LILY_WHITE);
        tmpCol.lerp(C_LILY_PINK, clamp(pinkBand * 0.98, 0, 1));
        tmpCol.lerp(C_LILY_DEEP, clamp(deepFlame * 0.68, 0, 1));
        tmpCol.lerp(C_LILY_THROAT, clamp(limeStar * 0.9, 0, 1));

        const whiteTrim = smoothstep(0.72, 0.94, absV) + smoothstep(0.84, 0.97, u);
        tmpCol.lerp(C_LILY_WHITE, clamp(whiteTrim, 0, 1));

        let spotMask = 0;
        for (let s = 0; s < spots.length; s++) {
          const sp = spots[s];
          const d = Math.hypot((u - sp.u) * 1.45, (v - sp.v) * 0.92);
          if (d < sp.rad) spotMask = Math.max(spotMask, 1.0 - d / sp.rad);
        }
        if (spotMask > 0.06) {
          tmpCol.lerp(C_LILY_SPOT, clamp(spotMask * 0.92, 0, 0.95));
        }

        const jitter = rand(0.96, 1.04);
        const ao = lerp(0.62, 1.08, smoothstep(0.05, 0.55, u)) * (isInner ? 1.03 : 0.96);

        // Woven from multilingual "Suhani" + subtle micro-dots for lush velvet body
        const isDot = rng() < 0.28;
        const tokIdx = isDot ? 0 : pick(TOK_ALL_SUHANI);
        const ptSize = isDot ? rand(10.5, 14.5) : rand(20.0, 28.0);

        const bloomAmt = u * 0.44;
        const bx = (n.x * 0.52 - dirR.x * 0.64) * bloomAmt;
        const by = (n.y * 0.52 - dirR.y * 0.64) * bloomAmt;
        const bz = (n.z * 0.52 - dirR.z * 0.64) * bloomAmt;

        addPoint(
          px, py, pz,
          nx, ny, nz,
          tmpCol.r * jitter, tmpCol.g * jitter, tmpCol.b * jitter,
          ptSize, tokIdx, ao, 0,
          bx, by, bz
        );
      }
    }

    for (let d = 0; d < DEW_PER_PETAL; d++) {
      const u = rand(0.20, 0.85);
      const v = rand(-0.66, 0.66);
      const wEnv = Math.pow(Math.sin(u * Math.PI), 0.68) * (1.0 - 0.14 * u);
      const side = v * maxW * wEnv;
      const radial = length * (0.06 + 0.96 * Math.pow(u, 0.86) - 0.18 * Math.pow(Math.max(0, u - 0.56), 2.05));
      const lift = length * (tiltUp * Math.sin(u * Math.PI * 0.88) - 0.45 * Math.pow(Math.max(0, u - 0.44), 2.0)) + 0.032;

      addDew(
        basePos.x + dirR.x * radial + dirS.x * side + n.x * lift,
        basePos.y + dirR.y * radial + dirS.y * side + n.y * lift,
        basePos.z + dirR.z * radial + dirS.z * side + n.z * lift,
        1.0, 0.99, 1.0, rand(8.5, 14.5)
      );
    }
  }

  // 6 Curved Stamens + Cinnamon-Rust Anthers
  for (let st = 0; st < 6; st++) {
    const sAng = (st / 6) * Math.PI * 2 + rollOffset + 0.28;
    const dirR = t.clone().multiplyScalar(Math.cos(sAng))
      .addScaledVector(b, Math.sin(sAng)).normalize();
    const fLen = 0.86 * scale;

    for (let k = 0; k < 15; k++) {
      const f = k / 14;
      const rad = fLen * (0.07 + 0.37 * Math.pow(f, 1.32));
      const h   = fLen * (0.94 * f - 0.12 * f * f);
      addPoint(
        basePos.x + dirR.x * rad + n.x * h,
        basePos.y + dirR.y * rad + n.y * h,
        basePos.z + dirR.z * rad + n.z * h,
        n.x, n.y, n.z,
        lerp(0.84, 1.0, f), lerp(0.96, 0.82, f), lerp(0.72, 0.88, f),
        8.5, 0, 1.08, 5
      );
    }

    const tipX = basePos.x + dirR.x * (fLen * 0.44) + n.x * (fLen * 0.82);
    const tipY = basePos.y + dirR.y * (fLen * 0.44) + n.y * (fLen * 0.82);
    const tipZ = basePos.z + dirR.z * (fLen * 0.44) + n.z * (fLen * 0.82);
    const anthAxis = new THREE.Vector3().crossVectors(n, dirR).normalize();

    for (let a = 0; a < 18; a++) {
      const off = rand(-0.095, 0.095) * scale;
      addPoint(
        tipX + anthAxis.x * off + rand(-0.024, 0.024),
        tipY + anthAxis.y * off + rand(-0.024, 0.024),
        tipZ + anthAxis.z * off + rand(-0.024, 0.024),
        n.x, n.y, n.z,
        rand(0.84, 0.98), rand(0.32, 0.48), rand(0.08, 0.18),
        rand(10.5, 14.5), 0, 1.12, 5
      );
    }
  }

  // Central Pistil & Stigma
  for (let k = 0; k < 16; k++) {
    const f = k / 15;
    const h = 0.94 * scale * f;
    const isTip = f > 0.86;
    addPoint(
      basePos.x + n.x * h + t.x * 0.04 * f * f,
      basePos.y + n.y * h + t.y * 0.04 * f * f,
      basePos.z + n.z * h + t.z * 0.04 * f * f,
      n.x, n.y, n.z,
      isTip ? 0.96 : 0.78, isTip ? 0.94 : 0.96, isTip ? 0.82 : 0.68,
      isTip ? 14.5 : 8.5, 0, 1.1, 5
    );
  }
}

LILY_RINGS.forEach((ring, rIdx) => {
  const polarRad = THREE.MathUtils.degToRad(ring.polarDeg);
  const azOffRad = THREE.MathUtils.degToRad(ring.azOffsetDeg);

  for (let i = 0; i < ring.count; i++) {
    const isHeroTop = rIdx === 0 && i === 0;
    const az = azOffRad + (i / ring.count) * Math.PI * 2 + (isHeroTop ? 0 : rand(-0.05, 0.05));
    const pVar = polarRad + (isHeroTop ? 0 : rand(-0.035, 0.035));
    const dir = sphericalDir(pVar, az);
    lilyDirs.push(dir.clone());

    const base = DOME_CENTER.clone().add(
      new THREE.Vector3(
        dir.x * DOME_RADIUS * 1.06,
        dir.y * DOME_RADIUS * 0.82,
        dir.z * DOME_RADIUS * 1.06
      )
    );
    const lilyScale = isHeroTop ? 1.06 : rIdx === 1 ? rand(0.96, 1.04) : rand(0.90, 0.98);
    buildStargazerLily(base, dir, lilyScale, isHeroTop ? 0 : rand(0, Math.PI * 2), isHeroTop);
  }
});

// ============================================================================
// 6. BUILD TUCKED BLUSH & ROSE-PINK ROSES (Suhani Tokens)
// ============================================================================
function buildRose(basePos, axis, radius = 0.44) {
  const { t, b, n } = makeBasis(axis);
  const goldenAngle = 2.3999632;
  const totalPts = Math.round(450 * QUALITY);

  for (let i = 0; i < totalPts; i++) {
    const frac = i / totalPts;
    const theta = i * goldenAngle;
    const r = radius * Math.pow(frac, 0.56);
    const petalWave = Math.sin(theta * 5.0) * 0.055 * frac;
    const cupH = radius * (0.50 * (1.0 - frac * 0.54) + Math.pow(frac, 1.6) * 0.22) + petalWave;

    const dirR = t.clone().multiplyScalar(Math.cos(theta)).addScaledVector(b, Math.sin(theta));
    const px = basePos.x + dirR.x * r + n.x * cupH;
    const py = basePos.y + dirR.y * r + n.y * cupH;
    const pz = basePos.z + dirR.z * r + n.z * cupH;

    const cr = lerp(0.88, 1.00, frac);
    const cg = lerp(0.16, 0.74, Math.pow(frac, 1.25));
    const cb = lerp(0.44, 0.85, Math.pow(frac, 1.15));

    const isDot = rng() < 0.24;
    const tokIdx = isDot ? 0 : pick(TOK_ALL_SUHANI);
    const sz = isDot ? rand(10.5, 14) : rand(18.5, 25);
    const ao = lerp(0.50, 1.04, frac);

    addPoint(
      px, py, pz,
      n.x * 0.75 + dirR.x * (0.45 * frac),
      n.y * 0.75 + dirR.y * (0.45 * frac),
      n.z * 0.75 + dirR.z * (0.45 * frac),
      cr, cg, cb, sz, tokIdx, ao, 1
    );
  }
}

const roseSpecs = [
  ...Array.from({ length: 5 }, (_, i) => ({ polar: 22, az: i * 72 + 42 })),
  ...Array.from({ length: 11 }, (_, i) => ({ polar: 52, az: i * (360 / 11) + 18 })),
];
roseSpecs.forEach(({ polar, az }) => {
  const dir = sphericalDir(
    THREE.MathUtils.degToRad(polar + rand(-3, 3)),
    THREE.MathUtils.degToRad(az + rand(-4, 4))
  );
  const base = DOME_CENTER.clone().add(
    new THREE.Vector3(
      dir.x * DOME_RADIUS * 1.14,
      dir.y * DOME_RADIUS * 0.86,
      dir.z * DOME_RADIUS * 1.14
    )
  );
  buildRose(base, dir, rand(0.40, 0.48));
});

// ============================================================================
// 7. BUILD 48 EMERALD LEAVES (Suhani Tokens)
// ============================================================================
function buildLeaf(basePos, axis, length = 1.12, width = 0.32) {
  const { t, b, n } = makeBasis(axis);
  const uSteps = Math.round(18 * Math.sqrt(QUALITY));
  const vSteps = Math.round(10 * Math.sqrt(QUALITY));

  for (let iu = 0; iu <= uSteps; iu++) {
    for (let iv = 0; iv <= vSteps; iv++) {
      const u = clamp((iu + rand(-0.32, 0.32)) / uSteps, 0.02, 0.99);
      const v = clamp(((iv + rand(-0.32, 0.32)) / vSteps) * 2 - 1, -1, 1);

      const wEnv = Math.sin(Math.pow(u, 0.78) * Math.PI);
      const side = v * width * wEnv;
      const fwd  = length * u;
      const droop = -0.32 * length * u * u + 0.05 * Math.abs(v);

      const vein = 1.0 - smoothstep(0.0, 0.16, Math.abs(v));
      const cr = lerp(0.06, 0.20, u) + vein * 0.12;
      const cg = lerp(0.24, 0.56, u) + vein * 0.14;
      const cb = lerp(0.11, 0.24, u) + vein * 0.05;

      const isDot = rng() < 0.22;
      const tokIdx = isDot ? 0 : pick(TOK_CORE_LANGS);
      const sz = isDot ? rand(10, 13.5) : rand(18, 24);

      addPoint(
        basePos.x + n.x * fwd + t.x * side + b.x * droop,
        basePos.y + n.y * fwd + t.y * side + b.y * droop,
        basePos.z + n.z * fwd + t.z * side + b.z * droop,
        b.x + n.x * 0.35 + t.x * (-v * 0.25),
        b.y + n.y * 0.35 + t.y * (-v * 0.25),
        b.z + n.z * 0.35 + t.z * (-v * 0.25),
        cr, cg, cb, sz, tokIdx, lerp(0.46, 0.98, u), 2
      );
    }
  }
}

for (let i = 0; i < LEAF_COUNT; i++) {
  const isOuter = i < 32;
  const polarDeg = isOuter ? rand(75, 96) : rand(40, 66);
  const azDeg = (i / (isOuter ? 32 : 16)) * 360 + rand(-7, 7);
  const dir = sphericalDir(THREE.MathUtils.degToRad(polarDeg), THREE.MathUtils.degToRad(azDeg));
  const baseR = isOuter ? 1.08 : 0.96;
  const base = DOME_CENTER.clone().add(
    new THREE.Vector3(dir.x * baseR, dir.y * 0.74 - 0.12, dir.z * baseR)
  );
  buildLeaf(base, dir, isOuter ? rand(0.95, 1.28) : rand(0.75, 1.02), rand(0.24, 0.32));
}

// ============================================================================
// 8. BUILD GYPSOPHILA (Baby's Breath Sparkle Clusters)
// ============================================================================
for (let k = 0; k < 52; k++) {
  const polar = THREE.MathUtils.degToRad(rand(16.0, 82.0));
  const az = (Math.PI * 2 * k) / 52 + rand(-0.07, 0.07);
  const axis = sphericalDir(polar, az);

  let maxDot = -1;
  for (let j = 0; j < lilyDirs.length; j++) {
    maxDot = Math.max(maxDot, lilyDirs[j].dot(axis));
  }
  if (maxDot > Math.cos(0.18)) continue;

  const dist = rand(1.62, 1.92);
  const base = DOME_CENTER.clone().add(
    new THREE.Vector3(axis.x * dist * 1.02, axis.y * dist * 0.84, axis.z * dist * 1.02)
  );

  for (let b = 0; b < 12; b++) {
    const cx = base.x + gauss() * 0.16;
    const cy = base.y + gauss() * 0.14;
    const cz = base.z + gauss() * 0.16;
    addPoint(cx, cy, cz, axis.x, axis.y, axis.z, 1.0, 0.99, 1.0, rand(11, 16), 15, 1.12, 5);
    if (b % 3 === 0) addDew(cx, cy, cz, 1.0, 0.98, 1.0, rand(10, 16));
  }
}

// ============================================================================
// 9. BUILD DUSTY-ROSE WRAPPING PAPER + SKIRT (100% Multilingual "Suhani")
// ============================================================================
function buildWrappingPaper() {
  const waistY = -1.66;
  const waistR = 0.34;
  const sheetCount = 10;

  const hSteps = Math.round(44 * Math.sqrt(QUALITY));
  const aSteps = Math.round(30 * Math.sqrt(QUALITY));

  for (let s = 0; s < sheetCount; s++) {
    const centerAz = (s / sheetCount) * Math.PI * 2 + 0.24;
    const isBack = Math.sin(centerAz) < -0.05;
    const topY = isBack ? rand(0.88, 1.24) : rand(0.36, 0.68);
    const topR = isBack ? rand(1.90, 2.16) : rand(1.74, 1.98);
    const sheetSpan = (Math.PI * 2 / sheetCount) * 1.42;
    const layerOffset = (s % 3) * 0.05;

    for (let ih = 0; ih <= hSteps; ih++) {
      for (let ia = 0; ia <= aSteps; ia++) {
        const u = clamp((ih + rand(-0.32, 0.32)) / hSteps, 0, 1);
        const v = clamp(((ia + rand(-0.32, 0.32)) / aSteps) * 2 - 1, -1, 1);

        const diagTilt = v * 0.22 * u;
        const arch = Math.cos(v * Math.PI * 0.42);
        const y = lerp(waistY, topY - (1.0 - arch) * 0.36 + diagTilt, u);

        const pleat = Math.sin(v * Math.PI * 2.5) * 0.072 * u + Math.abs(v) * 0.06 * u;
        const radius = lerp(waistR, topR, Math.pow(u, 0.90)) + pleat + layerOffset * u;
        const az = centerAz + v * (sheetSpan * 0.5) + u * 0.14;

        const px = Math.cos(az) * radius;
        const pz = Math.sin(az) * radius;

        const pleatDeriv = Math.cos(v * Math.PI * 2.5) * 0.42;
        const nx = Math.cos(az) - Math.sin(az) * pleatDeriv;
        const nz = Math.sin(az) + Math.cos(az) * pleatDeriv;

        const ridge = 0.5 + 0.5 * Math.sin(v * Math.PI * 2.5);
        const rimLight = smoothstep(0.82, 1.0, u);
        const cr = lerp(0.76, 0.96, ridge * 0.58 + rimLight * 0.42);
        const cg = lerp(0.46, 0.72, ridge * 0.58 + rimLight * 0.42);
        const cb = lerp(0.55, 0.78, ridge * 0.58 + rimLight * 0.42);

        const ao = lerp(0.54, 1.02, u * 0.72 + ridge * 0.28);

        // Richly woven with Suhani in Hindi, English, Punjabi, Urdu, Japanese & Korean
        const isDot = rng() < 0.14;
        const tokIdx = isDot ? 0 : pick(TOK_ALL_SUHANI);
        const sz = isDot ? rand(10.5, 13.5) : rand(20, 27);

        addPoint(px, y, pz, nx, 0.22, nz, cr, cg, cb, sz, tokIdx, ao, 3);
      }
    }
  }

  // Flared Lower Paper Skirt
  const skirtH = Math.round(22 * Math.sqrt(QUALITY));
  const skirtA = Math.round(86 * Math.sqrt(QUALITY));
  for (let ih = 0; ih <= skirtH; ih++) {
    for (let ia = 0; ia < skirtA; ia++) {
      const u = clamp((ih + rand(-0.32, 0.32)) / skirtH, 0, 1);
      const az = ((ia + rand(-0.32, 0.32)) / skirtA) * Math.PI * 2;
      const y = lerp(waistY, -2.44, u);
      const pleat = Math.sin(az * 8.0) * 0.068 * u;
      const r = lerp(waistR, 0.68, Math.pow(u, 0.92)) + pleat;
      const ridge = 0.5 + 0.5 * Math.sin(az * 8.0);

      const cr = lerp(0.72, 0.92, ridge);
      const cg = lerp(0.42, 0.64, ridge);
      const cb = lerp(0.50, 0.72, ridge);

      const isDot = rng() < 0.14;
      const tokIdx = isDot ? 0 : pick(TOK_ALL_SUHANI);
      const sz = isDot ? rand(10, 13) : rand(19, 25);
      addPoint(
        Math.cos(az) * r, y, Math.sin(az) * r,
        Math.cos(az), -0.3, Math.sin(az),
        cr, cg, cb, sz, tokIdx, lerp(0.58, 0.94, ridge * 0.5 + u * 0.5), 3
      );
    }
  }
}
buildWrappingPaper();

// ============================================================================
// 10. BUILD SATIN RIBBON BOW (Suhani ♡ Tokens)
// ============================================================================
function buildRibbonBow() {
  const waistY = -1.66;
  const waistR = 0.40;
  const q = QUALITY;

  const ribbonCol = (spec) => [
    lerp(0.92, 1.04, spec),
    lerp(0.44, 0.78, spec),
    lerp(0.60, 0.86, spec),
  ];

  // Waist band
  for (let i = 0; i < Math.round(620 * q); i++) {
    const az = rand(0, Math.PI * 2);
    const hOff = rand(-0.08, 0.08);
    const r = waistR + Math.cos(hOff * 16.0) * 0.024;
    const [cr, cg, cb] = ribbonCol(0.35 + 0.35 * Math.cos(hOff * 18.0));
    const isDot = rng() < 0.18;
    const tokIdx = isDot ? 0 : pick(TOK_HEART_LANGS);
    addPoint(Math.cos(az) * r, waistY + hOff, Math.sin(az) * r, Math.cos(az), 0, Math.sin(az), cr, cg, cb, isDot ? 11 : 19, tokIdx, 0.96, 4);
  }

  // Center knot
  for (let i = 0; i < Math.round(220 * q); i++) {
    const a = rand(0, Math.PI * 2);
    const b = rand(-1, 1);
    const [cr, cg, cb] = ribbonCol(0.6);
    addPoint(Math.cos(a) * 0.10, waistY + b * 0.095, waistR + 0.05 + Math.sin(a) * 0.07, Math.cos(a), b, 1, cr, cg, cb, 16, pick(TOK_HEART_LANGS), 1.0, 4);
  }

  // Symmetrical Bow Loops
  [-1, 1].forEach((side) => {
    for (let i = 0; i < Math.round(780 * q); i++) {
      const t = rand(0, Math.PI * 2);
      const w = rand(-1, 1);
      const loopX = side * (0.09 + 0.54 * Math.pow(Math.sin(t * 0.5), 1.15));
      const loopY = waistY + 0.25 * Math.sin(t) * Math.sin(t * 0.5) - 0.05 * Math.pow(Math.sin(t * 0.5), 2);
      const loopZ = waistR + 0.07 + 0.20 * Math.sin(t * 0.5) * Math.cos(t * 0.5) + 0.07 * Math.sin(t);
      const spec = Math.pow(Math.max(0, Math.sin(t * 0.5)), 2.0) * (1.0 - Math.abs(w) * 0.45);
      const [cr, cg, cb] = ribbonCol(spec);
      const isDot = rng() < 0.18;
      const tokIdx = isDot ? 0 : pick(TOK_HEART_LANGS);
      addPoint(loopX, loopY + w * 0.088, loopZ + Math.cos(w * 1.4) * 0.025, side * 0.3, w * 0.3, 1, cr, cg, cb, isDot ? 11 : 19, tokIdx, 0.98, 4);
    }
  });

  // Flowing Tails
  [-1, 1].forEach((side) => {
    for (let i = 0; i < Math.round(620 * q); i++) {
      const u = rand(0, 1);
      const w = rand(-1, 1);
      const tailX = side * (0.07 + 0.38 * Math.pow(u, 1.12)) + Math.sin(u * 5.0) * 0.06 * side;
      const tailY = waistY - 0.04 - 0.88 * u;
      const tailZ = waistR + 0.11 + 0.20 * Math.sin(u * Math.PI * 0.85) + 0.05 * Math.cos(u * 6.0);
      const [cr, cg, cb] = ribbonCol(0.45 + 0.4 * Math.sin(u * 6.0));
      const isDot = rng() < 0.18;
      const tokIdx = isDot ? 0 : pick(TOK_HEART_LANGS);
      addPoint(tailX + w * 0.075, tailY, tailZ + w * 0.02 * side, side * 0.2, 0.1, 1, cr, cg, cb, isDot ? 11 : 19, tokIdx, 0.96, 4);
    }
  });
}
buildRibbonBow();

// ============================================================================
// 11. BUILD IRIDESCENT BLUE MORPHO BUTTERFLY (Woven with Suhani Tokens)
// ============================================================================
function buildButterflyGeometry() {
  const span = 0.78;
  const bPos = [];
  const bCol = [];
  const bSize = [];
  const bTok = [];
  const bSide = [];

  const wingPts = Math.round(2100 * QUALITY);

  function sampleWing(side) {
    let placed = 0;
    let guard = 0;
    while (placed < wingPts && guard < 24000) {
      guard++;
      const wx = rand(0.02, 1.0);
      const wz = rand(-0.76, 0.90);

      const foreMask =
        Math.pow((wx - 0.48) / 0.54, 2) +
        Math.pow((wz - (0.24 + wx * 0.26)) / (0.36 + 0.10 * (1 - wx)), 2);
      const hindMask =
        Math.pow((wx - 0.33) / 0.39, 2) +
        Math.pow((wz + 0.26) / 0.44, 2);

      const d = Math.min(foreMask, hindMask);
      if (d > 1.0) continue;

      const scallop = Math.sin(wz * 22.0) * 0.036;
      if (d > 0.96 + scallop) continue;

      const isBorder = d > 0.70;
      const isWhiteDot = isBorder && d > 0.79 && d < 0.91 && Math.abs(Math.sin(wz * 19.0)) > 0.85;
      const radialGrad = clamp(Math.hypot(wx * 0.95, wz * 0.82), 0, 1);
      const vein = Math.pow(Math.abs(Math.sin(Math.atan2(wz, wx) * 14.0)), 8.0);

      let r, g, b;
      if (isWhiteDot) {
        r = 0.96; g = 0.99; b = 1.0;
      } else if (isBorder) {
        r = 0.02; g = 0.05; b = 0.16;
      } else {
        const core = 1.0 - smoothstep(0.08, 0.72, radialGrad);
        r = lerp(0.06, C_MORPHO_LIGHT.r, core) + vein * 0.12;
        g = lerp(0.48, C_MORPHO_LIGHT.g, core) + vein * 0.14;
        b = lerp(0.99, C_MORPHO_LIGHT.b, core) + vein * 0.08;
      }

      const rTok = rng();
      const tokIdx = isBorder
        ? (rTok < 0.62 ? 0 : pick(TOK_CORE_LANGS))
        : (rTok < 0.26 ? 15 : pick(TOK_ALL_SUHANI));
      const sz = (tokIdx === 15 ? rand(15, 22) : tokIdx === 0 ? rand(11, 15) : rand(19, 27)) * (IS_MOBILE ? 1.15 : 1.0);

      bPos.push(side * wx * span, Math.sin(wx * Math.PI) * 0.035, wz * span);
      bCol.push(r, g, b);
      bSize.push(sz);
      bTok.push(tokIdx);
      bSide.push(side);
      placed++;
    }
  }

  sampleWing(-1);
  sampleWing(1);

  for (let i = 0; i < 160; i++) {
    const u = rand(-0.46, 0.42);
    const rBody = 0.044 * Math.sin(clamp((u + 0.46) / 0.88, 0, 1) * Math.PI);
    const a = rand(0, Math.PI * 2);
    bPos.push(Math.cos(a) * rBody, Math.sin(a) * rBody, u * span);
    bCol.push(0.05, 0.14, 0.30);
    bSize.push(11.5);
    bTok.push(0);
    bSide.push(0);
  }

  [-1, 1].forEach((side) => {
    for (let i = 0; i < 24; i++) {
      const f = i / 23;
      bPos.push(side * (0.02 + 0.14 * Math.pow(f, 1.3)), 0.03 * f, (0.36 + 0.25 * f) * span);
      bCol.push(0.45, 0.90, 1.0);
      bSize.push(7.5);
      bTok.push(0);
      bSide.push(0);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',  new THREE.Float32BufferAttribute(bPos, 3));
  geo.setAttribute('aColor',    new THREE.Float32BufferAttribute(bCol, 3));
  geo.setAttribute('aSize',     new THREE.Float32BufferAttribute(bSize, 1));
  geo.setAttribute('aTokenIdx', new THREE.Float32BufferAttribute(bTok, 1));
  geo.setAttribute('aSide',     new THREE.Float32BufferAttribute(bSide, 1));
  return geo;
}

// ============================================================================
// 12. THREE.JS SCENE, RENDERER & MOBILE-RESPONSIVE CAMERA
// ============================================================================
const container = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  40,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false
});
const maxDpr = IS_MOBILE ? 1.75 : 2.0;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = IS_MOBILE ? 0.72 : 0.85;
controls.zoomSpeed = IS_MOBILE ? 0.85 : 1.0;
controls.enablePan = false;
controls.minDistance = 1.65;
controls.maxDistance = 14.5;

function getResponsiveCameraDistances() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  if (aspect < 0.62) return { wideZ: 10.6, wideY: 0.95, macroZ: 3.55, targetY: 0.05 };
  if (aspect < 0.85) return { wideZ: 9.4,  wideY: 0.98, macroZ: 3.20, targetY: 0.10 };
  if (aspect < 1.25) return { wideZ: 8.2,  wideY: 1.02, macroZ: 2.90, targetY: 0.16 };
  return { wideZ: 7.45, wideY: 1.05, macroZ: 2.75, targetY: 0.18 };
}

let camLayout = getResponsiveCameraDistances();
camera.position.set(0, camLayout.wideY, camLayout.wideZ);
controls.target.set(0, camLayout.targetY, 0);

const tokenAtlas = buildTokenAtlas();
const glowTex = buildGlowTexture();

// ============================================================================
// 13. BOUQUET GROUP, PERCH ANCHORS & INNER CORE
// ============================================================================
const bouquetGroup = new THREE.Group();
bouquetGroup.rotation.z = -0.055;
scene.add(bouquetGroup);

// Anchors move automatically with the rotating bouquet so perched butterfly stays locked onto the petal!
const perchAnchor = new THREE.Object3D();
perchAnchor.position.copy(perchLocalPos);
bouquetGroup.add(perchAnchor);

const perchLookAnchor = new THREE.Object3D();
perchLookAnchor.position.copy(perchLocalLook);
bouquetGroup.add(perchLookAnchor);

const coreMat = new THREE.MeshBasicMaterial({
  color: 0x260512,
  transparent: true,
  opacity: 0.0,
  depthWrite: true
});
const coreDome = new THREE.Mesh(new THREE.SphereGeometry(1.18, 24, 18), coreMat);
coreDome.position.set(0, 0.94, 0);
coreDome.scale.set(1.06, 0.78, 1.06);
bouquetGroup.add(coreDome);

const coreCone = new THREE.Mesh(new THREE.ConeGeometry(1.22, 2.25, 24, 1, true), coreMat);
coreCone.position.set(0, -0.58, 0);
coreCone.rotation.x = Math.PI;
bouquetGroup.add(coreCone);

// ============================================================================
// 14. ULTRA-SMOOTH BOUQUET SHADER (Stardust -> Multilingual Suhani Tokens)
// ============================================================================
const bouquetGeo = new THREE.BufferGeometry();
bouquetGeo.setAttribute('position',  new THREE.BufferAttribute(posArr.subarray(0, ptCount * 3), 3));
bouquetGeo.setAttribute('aStartPos', new THREE.BufferAttribute(startArr.subarray(0, ptCount * 3), 3));
bouquetGeo.setAttribute('aNormal',   new THREE.BufferAttribute(normArr.subarray(0, ptCount * 3), 3));
bouquetGeo.setAttribute('aColor',    new THREE.BufferAttribute(colArr.subarray(0, ptCount * 3), 3));
bouquetGeo.setAttribute('aSize',     new THREE.BufferAttribute(sizeArr.subarray(0, ptCount), 1));
bouquetGeo.setAttribute('aTokenIdx', new THREE.BufferAttribute(tokArr.subarray(0, ptCount), 1));
bouquetGeo.setAttribute('aDelay',    new THREE.BufferAttribute(delayArr.subarray(0, ptCount), 1));
bouquetGeo.setAttribute('aBloom',    new THREE.BufferAttribute(bloomArr.subarray(0, ptCount * 3), 3));
bouquetGeo.setAttribute('aMeta',     new THREE.BufferAttribute(metaArr.subarray(0, ptCount * 2), 2));

const bouquetUniforms = {
  uTime:       { value: 0 },
  uIntro:      { value: 0 },
  uPixelRatio: { value: renderer.getPixelRatio() },
  uAtlas:      { value: tokenAtlas },
  uLightDir:   { value: new THREE.Vector3(0.42, 0.85, 0.68).normalize() }
};

const bouquetMat = new THREE.ShaderMaterial({
  uniforms: bouquetUniforms,
  transparent: true,
  depthWrite: true,
  depthTest: true,
  vertexShader: /* glsl */`
    attribute vec3 aStartPos;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aTokenIdx;
    attribute float aDelay;
    attribute vec3 aBloom;
    attribute vec2 aMeta;

    uniform float uTime;
    uniform float uIntro;
    uniform float uPixelRatio;
    uniform vec3 uLightDir;

    varying vec3 vColor;
    varying float vTokenIdx;
    varying float vMorph;
    varying float vTwinkle;
    varying float vDist;

    void main() {
      float startT = aDelay * 0.54;
      float p = smoothstep(startT, startT + 0.46, uIntro);
      float inv = 1.0 - p;
      float ease = 1.0 - inv * inv * inv * inv;

      vec3 target = position;
      float bloomOpen = smoothstep(0.50, 1.0, p);
      target += aBloom * (1.0 - bloomOpen);

      vec3 pos = mix(aStartPos, target, ease);
      float swirlAng = (1.0 - ease) * 1.95;
      float cs = cos(swirlAng), sn = sin(swirlAng);
      pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

      float sway = sin(uTime * 1.15 + position.x * 1.35 + position.y * 0.85) * 0.012 * ease;
      pos.x += sway;
      pos.z += cos(uTime * 0.95 + position.z * 1.35) * 0.010 * ease;

      vec3 N = normalize(normalMatrix * aNormal);
      vec3 L = normalize((viewMatrix * vec4(uLightDir, 0.0)).xyz);
      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      vec3 V = normalize(-mvPosition.xyz);

      float diff = max(dot(N, L), 0.0);
      float wrapDiff = max(dot(N, L) * 0.58 + 0.42, 0.0);
      float rim = pow(1.0 - abs(dot(N, V)), 2.2);
      float backLight = pow(max(dot(-L, V), 0.0), 2.0) * 0.24;

      float ao = aMeta.x;
      float translucency = (aMeta.y < 1.5) ? (rim * 0.34 + backLight) : (rim * 0.14);
      float shade = (0.50 + 0.54 * wrapDiff + 0.16 * diff + translucency) * ao;

      float dustBoost = (1.0 - smoothstep(0.55, 0.94, p)) * 0.52;
      vColor = aColor * (shade + dustBoost);

      vMorph = p;
      vTokenIdx = aTokenIdx;
      vTwinkle = 0.76 + 0.24 * sin(uTime * 6.5 + aDelay * 42.0);
      vDist = -mvPosition.z;

      float dustScale = mix(0.60, 1.0, smoothstep(0.38, 0.90, p));
      float zoomCrisp = mix(1.04, 1.26, smoothstep(6.2, 2.3, vDist));
      float sz = aSize * dustScale * zoomCrisp * uPixelRatio * (6.2 / max(vDist, 0.85));

      float appear = smoothstep(0.0, 0.08, p);
      gl_PointSize = clamp(sz * appear, 0.0, 80.0);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas;

    varying vec3 vColor;
    varying float vTokenIdx;
    varying float vMorph;
    varying float vTwinkle;
    varying float vDist;

    void main() {
      if (vMorph < 0.02) discard;

      vec2 dustUV = (vec2(3.0, 3.0) + gl_PointCoord) / 4.0;
      float idx = floor(vTokenIdx + 0.5);
      vec2 tokUV = (vec2(mod(idx, 4.0), floor(idx / 4.0)) + gl_PointCoord) / 4.0;

      vec4 dustTex = texture2D(uAtlas, dustUV);
      vec4 tokTex  = texture2D(uAtlas, tokUV);

      float tokenBlend = smoothstep(0.52, 0.94, vMorph);
      float wideVelvet = smoothstep(3.6, 7.6, vDist) * 0.24 * tokenBlend;
      float alpha = mix(dustTex.a, max(tokTex.a, dustTex.a * wideVelvet), tokenBlend);

      float cutoff = mix(0.12, 0.24, tokenBlend);
      if (alpha < cutoff) discard;

      vec3 rgb = mix(dustTex.rgb * 1.15 * vTwinkle, tokTex.rgb, tokenBlend);
      vec3 finalCol = vColor * max(rgb, vec3(0.88));

      gl_FragColor = vec4(finalCol, clamp(alpha * 1.16, 0.0, 1.0));
    }
  `
});

bouquetGroup.add(new THREE.Points(bouquetGeo, bouquetMat));

// ============================================================================
// 15. CRYSTALLINE DEW DROPS + AMBIENT STARDUST
// ============================================================================
const ambientStars = IS_MOBILE ? 140 : 240;
for (let i = 0; i < ambientStars; i++) {
  const r = rand(2.6, 6.8);
  const th = rand(0, Math.PI * 2);
  const ph = rand(0.15, Math.PI - 0.15);
  dewPositions.push(
    r * Math.sin(ph) * Math.cos(th),
    r * Math.cos(ph) + 0.2,
    r * Math.sin(ph) * Math.sin(th)
  );
  const isCyan = rng() < 0.30;
  dewColors.push(isCyan ? 0.62 : 1.0, isCyan ? 0.94 : 0.85, isCyan ? 1.0 : 0.94);
  dewSizes.push(rand(4.0, 9.5));
  dewPhases.push(rand(0, Math.PI * 2));
}

const dewGeo = new THREE.BufferGeometry();
dewGeo.setAttribute('position', new THREE.Float32BufferAttribute(dewPositions, 3));
dewGeo.setAttribute('aColor',   new THREE.Float32BufferAttribute(dewColors, 3));
dewGeo.setAttribute('aSize',    new THREE.Float32BufferAttribute(dewSizes, 1));
dewGeo.setAttribute('aPhase',   new THREE.Float32BufferAttribute(dewPhases, 1));

const dewMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime:       { value: 0 },
    uIntro:      { value: 0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uAtlas:      { value: tokenAtlas }
  },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    uniform float uTime;
    uniform float uIntro;
    uniform float uPixelRatio;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float twinkle = 0.45 + 0.55 * sin(uTime * 3.1 + aPhase);
      vColor = aColor;
      vAlpha = twinkle * smoothstep(0.35, 1.0, uIntro) * 0.82;
      gl_PointSize = clamp(aSize * twinkle * uPixelRatio * (5.5 / max(-mv.z, 1.0)), 1.0, 24.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 uv = (vec2(3.0, 3.0) + gl_PointCoord) / 4.0;
      float a = texture2D(uAtlas, uv).a * vAlpha;
      if (a < 0.02) discard;
      gl_FragColor = vec4(vColor, a);
    }
  `
});
bouquetGroup.add(new THREE.Points(dewGeo, dewMat));

// ============================================================================
// 16. BLUE MORPHO BUTTERFLY + SILKY STARDUST TRAIL
// ============================================================================
const butterflyGeo = buildButterflyGeometry();
const butterflyUniforms = {
  uWingAngle:  { value: 0 },
  uPixelRatio: { value: renderer.getPixelRatio() },
  uAtlas:      { value: tokenAtlas }
};

const butterflyMat = new THREE.ShaderMaterial({
  uniforms: butterflyUniforms,
  transparent: true,
  depthWrite: true,
  vertexShader: /* glsl */`
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aTokenIdx;
    attribute float aSide;

    uniform float uWingAngle;
    uniform float uPixelRatio;

    varying vec3 vColor;
    varying float vTokenIdx;

    void main() {
      vec3 p = position;
      if (abs(aSide) > 0.5) {
        float ang = uWingAngle * aSide;
        float c = cos(ang), s = sin(ang);
        float nx = p.x * c - p.y * s;
        float ny = p.x * s + p.y * c;
        p.x = nx;
        p.y = ny;
      }

      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vColor = aColor * 1.26;
      vTokenIdx = aTokenIdx;
      gl_PointSize = clamp(aSize * uPixelRatio * (5.6 / max(-mv.z, 0.85)), 1.5, 52.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas;
    varying vec3 vColor;
    varying float vTokenIdx;
    void main() {
      float idx = floor(vTokenIdx + 0.5);
      vec2 uv = (vec2(mod(idx, 4.0), floor(idx / 4.0)) + gl_PointCoord) / 4.0;
      vec4 tex = texture2D(uAtlas, uv);
      if (tex.a < 0.22) discard;
      gl_FragColor = vec4(vColor * tex.rgb, tex.a);
    }
  `
});

const butterflyGroup = new THREE.Group();
butterflyGroup.add(new THREE.Points(butterflyGeo, butterflyMat));

const haloSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.40,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
);
haloSprite.scale.set(2.1, 2.1, 1);
butterflyGroup.add(haloSprite);
scene.add(butterflyGroup);

const TRAIL_MAX = IS_MOBILE ? 900 : 1500;
const trailPos  = new Float32Array(TRAIL_MAX * 3);
const trailVel  = new Float32Array(TRAIL_MAX * 3);
const trailLife = new Float32Array(TRAIL_MAX);
const trailCol  = new Float32Array(TRAIL_MAX * 3);
const trailSize = new Float32Array(TRAIL_MAX);
let trailCursor = 0;

const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setAttribute('aLife',    new THREE.BufferAttribute(trailLife, 1));
trailGeo.setAttribute('aColor',   new THREE.BufferAttribute(trailCol, 3));
trailGeo.setAttribute('aSize',    new THREE.BufferAttribute(trailSize, 1));

const trailMat = new THREE.ShaderMaterial({
  uniforms: {
    uPixelRatio: { value: renderer.getPixelRatio() },
    uAtlas:      { value: tokenAtlas }
  },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
    attribute float aLife;
    attribute vec3 aColor;
    attribute float aSize;
    uniform float uPixelRatio;
    varying float vLife;
    varying vec3 vColor;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vLife = aLife;
      vColor = aColor;
      gl_PointSize = clamp(aSize * aLife * uPixelRatio * (5.5 / max(-mv.z, 0.85)), 0.0, 24.0);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D uAtlas;
    varying float vLife;
    varying vec3 vColor;
    void main() {
      if (vLife <= 0.01) discard;
      vec2 uv = (vec2(3.0, 3.0) + gl_PointCoord) / 4.0;
      float a = texture2D(uAtlas, uv).a * vLife;
      if (a < 0.02) discard;
      gl_FragColor = vec4(vColor, a);
    }
  `
});
scene.add(new THREE.Points(trailGeo, trailMat));

function emitTrail(origin, count, isIntroBurst) {
  for (let i = 0; i < count; i++) {
    const idx = trailCursor;
    const i3 = idx * 3;
    trailCursor = (trailCursor + 1) % TRAIL_MAX;

    trailPos[i3]     = origin.x + (Math.random() - 0.5) * 0.40;
    trailPos[i3 + 1] = origin.y + (Math.random() - 0.5) * 0.30;
    trailPos[i3 + 2] = origin.z + (Math.random() - 0.5) * 0.40;

    trailVel[i3]     = (Math.random() - 0.5) * (isIntroBurst ? 0.58 : 0.18);
    trailVel[i3 + 1] = -0.15 - Math.random() * 0.32;
    trailVel[i3 + 2] = (Math.random() - 0.5) * (isIntroBurst ? 0.58 : 0.18);

    trailLife[idx] = 1.0;

    const pinkSpark = isIntroBurst && Math.random() < 0.62;
    trailCol[i3]     = pinkSpark ? 1.00 : 0.54;
    trailCol[i3 + 1] = pinkSpark ? 0.68 : 0.93;
    trailCol[i3 + 2] = pinkSpark ? 0.88 : 1.00;
    trailSize[idx]   = isIntroBurst ? (7 + Math.random() * 11) : (4.5 + Math.random() * 7.0);
  }
}

// ============================================================================
// 17. BUTTERFLY FLIGHT -> ORBIT ROUNDS -> GRACEFUL PERCH ON HERO LILY
// ============================================================================
const T_INTRO_END   = 4.2;   // Bouquet finishes blooming
const T_LAND_START  = 9.2;   // After circling rounds, butterfly begins swooping down
const T_LAND_END    = 12.2;  // Touches down & perches softly on the top Stargazer lily

function getFlightPos(t, out) {
  if (t < T_INTRO_END) {
    const p = t / T_INTRO_END;
    const ease = smoothstep(0.0, 1.0, p);
    const ang = -2.35 + p * Math.PI * 2.55;
    const rad = lerp(2.75, 2.05, ease);
    const y   = lerp(-1.15, 2.15, ease) + Math.sin(p * Math.PI * 3.0) * 0.32;
    return out.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
  }
  // Scenic rounds circling around the upper bouquet before landing
  const u = t - T_INTRO_END;
  const ang = 0.2 + u * 1.15;
  const rad = 2.05 - smoothstep(0.0, 5.2, u) * 0.45 + Math.sin(u * 1.4) * 0.22;
  const y   = 2.15 + Math.sin(u * 1.7) * 0.38;
  return out.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
}

let autoCinema = true;
let manualZoomPreset = false;
let elapsed = 0;

const btnReplay = document.getElementById('btn-replay');
const btnZoom   = document.getElementById('btn-zoom');
const btnCinema = document.getElementById('btn-cinema');

function setCinemaMode(val) {
  autoCinema = val;
  btnCinema.classList.toggle('active', autoCinema);
}

controls.addEventListener('start', () => {
  setCinemaMode(false);
  manualZoomPreset = false;
  btnZoom.classList.remove('active');
});

btnReplay.addEventListener('click', () => {
  elapsed = 0;
  trailLife.fill(0);
  manualZoomPreset = false;
  btnZoom.classList.remove('active');
  setCinemaMode(true);
});

btnCinema.addEventListener('click', () => {
  manualZoomPreset = false;
  btnZoom.classList.remove('active');
  setCinemaMode(!autoCinema);
});

btnZoom.addEventListener('click', () => {
  manualZoomPreset = !manualZoomPreset;
  btnZoom.classList.toggle('active', manualZoomPreset);
  if (manualZoomPreset) setCinemaMode(false);
});

// ============================================================================
// 18. SILKY 60 FPS RENDER LOOP
// ============================================================================
const clock = new THREE.Clock();
const flightPos = new THREE.Vector3();
const flightNext = new THREE.Vector3();
const perchWorld = new THREE.Vector3();
const perchLookWorld = new THREE.Vector3();
const finalButterflyPos = new THREE.Vector3();

const flightDummy = new THREE.Object3D();
const perchDummy = new THREE.Object3D();
const flightQuat = new THREE.Quaternion();
const perchQuat = new THREE.Quaternion();

const wideVec = new THREE.Vector3();
const macroVec = new THREE.Vector3();
const targetWide = new THREE.Vector3();
const targetMacro = new THREE.Vector3();
const desiredCam = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.045);
  elapsed += dt;

  const introProgress = clamp(elapsed / T_INTRO_END, 0, 1);

  bouquetUniforms.uTime.value  = elapsed;
  bouquetUniforms.uIntro.value = introProgress;
  dewMat.uniforms.uTime.value  = elapsed;
  dewMat.uniforms.uIntro.value = introProgress;

  coreMat.opacity = smoothstep(0.62, 0.98, introProgress) * 0.92;

  // Gentle romantic bouquet motion (slows into a calm sway once butterfly perches)
  const rotSlow = 1.0 - smoothstep(T_LAND_START, T_LAND_END + 1.0, elapsed) * 0.55;
  bouquetGroup.rotation.y = Math.sin(elapsed * 0.22) * (0.42 * rotSlow + 0.14);
  bouquetGroup.updateMatrixWorld(true);

  // Get exact live world coordinates of the hero lily petal perch
  perchAnchor.getWorldPosition(perchWorld);
  perchLookAnchor.getWorldPosition(perchLookWorld);

  // Landing blend: 0 = flying/orbiting, 0..1 = swooping down, 1 = seated on flower!
  const landBlend = smoothstep(T_LAND_START, T_LAND_END, elapsed);
  const easeLand = landBlend * landBlend * (3.0 - 2.0 * landBlend);

  // 1. Flight position & orientation
  getFlightPos(elapsed, flightPos);
  getFlightPos(elapsed + 0.06, flightNext);

  const flapSpeed = elapsed < T_INTRO_END ? 26.0 : 21.0;
  const flightFlap = Math.sin(elapsed * flapSpeed) * 0.86 + 0.14;
  flightPos.y += Math.cos(elapsed * flapSpeed) * 0.032 * (1.0 - easeLand);

  flightDummy.position.copy(flightPos);
  flightDummy.lookAt(flightNext);
  flightDummy.rotateZ(Math.sin(elapsed * 1.9) * 0.16);
  flightQuat.copy(flightDummy.quaternion);

  // 2. Perched orientation (resting naturally along the top lily petal)
  perchDummy.position.copy(perchWorld);
  perchDummy.lookAt(perchLookWorld);
  perchDummy.rotateX(-0.18); // Slight graceful pitch showing glowing wings
  perchQuat.copy(perchDummy.quaternion);

  // 3. Blend seamlessly from orbiting flight -> graceful arc -> settled on petal
  finalButterflyPos.lerpVectors(flightPos, perchWorld, easeLand);
  finalButterflyPos.y += Math.sin(easeLand * Math.PI) * 0.58; // Soft descending swoop arc

  butterflyGroup.position.copy(finalButterflyPos);
  butterflyGroup.quaternion.slerpQuaternions(flightQuat, perchQuat, easeLand);

  // Subtle scale-down as it lands so proportions sit delicately on the lily petal
  const bScale = lerp(1.0, 0.78, easeLand);
  butterflyGroup.scale.setScalar(bScale);

  // 4. Realistic wing animation: rapid flying flap -> serene slow perched wing breathing
  const perchTime = Math.max(0, elapsed - T_LAND_END);
  const perchBreath = 0.56 + 0.44 * Math.sin(perchTime * 1.35 - 0.6);
  const gentleFlutter = Math.sin(perchTime * 11.0) * 0.035 * Math.pow(Math.max(0, Math.sin(perchTime * 0.45)), 6.0);
  butterflyUniforms.uWingAngle.value = lerp(flightFlap, perchBreath + gentleFlutter, easeLand);

  // Soften glow slightly when resting calmly on petal
  haloSprite.material.opacity = lerp(0.42, 0.24, easeLand);

  // 5. Emit stardust trail while flying, then taper off peacefully once perched
  if (landBlend < 0.96) {
    const emitCount = elapsed < 3.6
      ? (IS_MOBILE ? 9 : 14)
      : Math.max(1, Math.round((IS_MOBILE ? 2 : 4) * (1.0 - landBlend)));
    emitTrail(finalButterflyPos, emitCount, elapsed < 3.6);
  } else if (Math.random() < 0.12) {
    emitTrail(finalButterflyPos, 1, false);
  }

  for (let i = 0; i < TRAIL_MAX; i++) {
    if (trailLife[i] <= 0) continue;
    const i3 = i * 3;
    trailPos[i3]     += trailVel[i3] * dt;
    trailPos[i3 + 1] += trailVel[i3 + 1] * dt;
    trailPos[i3 + 2] += trailVel[i3 + 2] * dt;
    trailLife[i] = Math.max(0, trailLife[i] - dt * (elapsed < 4.0 ? 0.56 : 0.92));
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.aLife.needsUpdate    = true;
  trailGeo.attributes.aColor.needsUpdate   = true;
  trailGeo.attributes.aSize.needsUpdate    = true;

  // 6. Smooth Cinema Camera (Wide Intro -> Watch Rounds & Landing -> Macro Close-up on Butterfly + Suhani Tokens)
  const damp = 1.0 - Math.exp(-3.2 * dt);
  if (autoCinema) {
    let zoomAmt = 0;
    if (elapsed > 11.4) {
      const cycle = (elapsed - 11.4) % 14.0;
      const zIn  = smoothstep(0.0, 2.8, cycle);
      const zOut = 1.0 - smoothstep(7.8, 10.6, cycle);
      zoomAmt = zIn * zOut;
    }

    wideVec.set(
      Math.sin(elapsed * 0.22) * 0.65,
      camLayout.wideY + Math.sin(elapsed * 0.30) * 0.12,
      camLayout.wideZ
    );
    // Macro zoom frames the perched butterfly on the top lily + multilingual Suhani petals
    macroVec.set(perchWorld.x + 0.35, perchWorld.y + 0.35, camLayout.macroZ);

    targetWide.set(0, camLayout.targetY, 0);
    targetMacro.set(perchWorld.x, perchWorld.y - 0.18, perchWorld.z);

    desiredCam.lerpVectors(wideVec, macroVec, zoomAmt);
    desiredTarget.lerpVectors(targetWide, targetMacro, zoomAmt);

    camera.position.lerp(desiredCam, damp);
    controls.target.lerp(desiredTarget, damp);
  } else if (manualZoomPreset) {
    macroVec.set(perchWorld.x + 0.32, perchWorld.y + 0.32, camLayout.macroZ - 0.15);
    targetMacro.set(perchWorld.x, perchWorld.y - 0.18, perchWorld.z);
    camera.position.lerp(macroVec, damp);
    controls.target.lerp(targetMacro, damp);
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

// ============================================================================
// 19. RESPONSIVE RESIZE & ORIENTATION CHANGE HANDLER
// ============================================================================
function handleResize() {
  const w = window.innerWidth;
  const h = Math.max(window.innerHeight, 1);

  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);

  bouquetUniforms.uPixelRatio.value = dpr;
  dewMat.uniforms.uPixelRatio.value = dpr;
  butterflyUniforms.uPixelRatio.value = dpr;
  trailMat.uniforms.uPixelRatio.value = dpr;

  camLayout = getResponsiveCameraDistances();
}

window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));