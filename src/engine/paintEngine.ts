import type { PaintFinish, WallPattern } from '../types';

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

// Fast lookup table for sRGB -> Linear (256 entries)
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

const LAB_EPSILON = 216 / 24389;
const LAB_KAPPA = 24389 / 27;

function labF(t: number): number {
  return t > LAB_EPSILON ? Math.cbrt(t) : (LAB_KAPPA * t + 16) / 116;
}

function labFInv(t: number): number {
  const t3 = t * t * t;
  return t3 > LAB_EPSILON ? t3 : (116 * t - 16) / LAB_KAPPA;
}

export function rgbToLab(r: number, g: number, b: number): LabColor {
  const rl = SRGB_TO_LIN[r | 0];
  const gl = SRGB_TO_LIN[g | 0];
  const bl = SRGB_TO_LIN[b | 0];

  // D65 sRGB -> XYZ
  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;

  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;

  const x = 0.95047 * labFInv(fx);
  const y = labFInv(fy);
  const z = 1.08883 * labFInv(fz);

  const rl = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
  const gl = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
  const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;

  const toSrgb = (v: number): number => {
    const clamped = v < 0 ? 0 : v > 1 ? 1 : v;
    const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(s * 255)));
  };

  return [toSrgb(rl), toSrgb(gl), toSrgb(bl)];
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return [200, 200, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Compute subtle deterministic pattern modulation deltaL in [-8, +8]
function getPatternDeltaL(
  x: number,
  y: number,
  patternKey: WallPattern['patternKey'],
  scale: number,
): number {
  if (patternKey === 'solid') return 0;
  const s = Math.max(0.4, scale);

  if (patternKey === 'stripes') {
    const period = 36 * s;
    const phase = (x % period) / period;
    return phase < 0.5 ? 3.8 : -3.2;
  }

  if (patternKey === 'herringbone') {
    const step = 28 * s;
    const col = Math.floor(x / step);
    const localX = x % step;
    const diag = col % 2 === 0 ? localX + y : step - localX + y;
    const line = Math.abs((diag % (step * 1.2)) - step * 0.6);
    return line < 2.1 ? -5.5 : 1.2;
  }

  if (patternKey === 'limewash') {
    const nx = x / (44 * s);
    const ny = y / (44 * s);
    const wave =
      Math.sin(nx * 1.7 + Math.cos(ny * 1.3)) * 0.5 +
      Math.cos(ny * 2.1 - Math.sin(nx * 1.9)) * 0.5;
    return wave * 5.2;
  }

  if (patternKey === 'terrazzo') {
    const cell = Math.max(10, Math.round(24 * s));
    const gx = Math.floor(x / cell);
    const gy = Math.floor(y / cell);
    const hash = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const cx = gx * cell + (0.25 + (frac * 0.5)) * cell;
    const cy = gy * cell + (0.25 + (((frac * 7) % 1) * 0.5)) * cell;
    const dist = Math.hypot(x - cx, y - cy);
    if (dist < 3.2 * s) {
      return frac > 0.5 ? -8.5 : 6.5;
    }
    return 0;
  }

  if (patternKey === 'linen') {
    const freq = Math.max(3, Math.round(5 * s));
    const hLine = y % freq === 0 ? -2.4 : 0.4;
    const vLine = x % (freq + 1) === 0 ? -2.0 : 0.4;
    return hLine + vLine;
  }

  return 0;
}

export interface ZoneRenderInput {
  mask: Uint8Array;
  colorHex: string;
  finish: PaintFinish;
  opacity: number;
  patternKey: WallPattern['patternKey'];
  patternScale: number;
}

function getFinishParams(finish: PaintFinish): { detailScale: number; specularLift: number } {
  switch (finish) {
    case 'matte':
      return { detailScale: 0.88, specularLift: 0.0 };
    case 'eggshell':
      return { detailScale: 0.94, specularLift: 0.08 };
    case 'satin':
      return { detailScale: 1.0, specularLift: 0.18 };
    case 'semi-gloss':
      return { detailScale: 1.08, specularLift: 0.34 };
    case 'high-gloss':
      return { detailScale: 1.15, specularLift: 0.52 };
  }
}

// Fast 1-pass box blur feathering on mask [0..255]
export function featherMask(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  if (radius <= 0) return mask;
  const r = Math.min(8, Math.round(radius));
  const temp = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  const windowSize = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    let sum = 0;
    for (let dx = -r; dx <= r; dx++) {
      const sx = Math.max(0, Math.min(width - 1, dx));
      sum += mask[rowOffset + sx];
    }
    for (let x = 0; x < width; x++) {
      temp[rowOffset + x] = Math.round(sum / windowSize);
      const outX = Math.max(0, x - r);
      const inX = Math.min(width - 1, x + r + 1);
      sum += mask[rowOffset + inX] - mask[rowOffset + outX];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let dy = -r; dy <= r; dy++) {
      const sy = Math.max(0, Math.min(height - 1, dy));
      sum += temp[sy * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = Math.round(sum / windowSize);
      const outY = Math.max(0, y - r);
      const inY = Math.min(height - 1, y + r + 1);
      sum += temp[inY * width + x] - temp[outY * width + x];
    }
  }

  return out;
}

/**
 * Renders realistic wall paint across one or multiple independent zones in CIE L*a*b* space.
 * Preserves architectural shadows, window light gradients, and plaster texture even when painting
 * light cream/white shades over deep charcoal/navy walls.
 */
export function renderLabComposite(
  baseImageData: ImageData,
  zones: ZoneRenderInput[],
  featherRadius = 2,
): ImageData {
  const { width, height, data: src } = baseImageData;
  const output = new Uint8ClampedArray(src);

  for (const zone of zones) {
    if (zone.opacity <= 0.01) continue;

    let hasAnyPixel = false;
    let lSum = 0;
    let lCount = 0;

    // Sample wall luminance statistics inside mask (stride 2 for speed on large frames)
    for (let i = 0; i < zone.mask.length; i += 2) {
      if (zone.mask[i] > 128) {
        hasAnyPixel = true;
        const p = i * 4;
        const lab = rgbToLab(src[p], src[p + 1], src[p + 2]);
        lSum += lab.L;
        lCount += 1;
      }
    }

    if (!hasAnyPixel || lCount === 0) continue;

    const meanL = lSum / lCount;
    const softMask = featherRadius > 0 ? featherMask(zone.mask, width, height, featherRadius) : zone.mask;
    const [tr, tg, tb] = hexToRgbTuple(zone.colorHex);
    const targetLab = rgbToLab(tr, tg, tb);
    const { detailScale, specularLift } = getFinishParams(zone.finish);
    const zoneAlpha = Math.max(0, Math.min(1, zone.opacity));

    // Adaptive shadow/highlight scaling: when painting a light shade over a dark wall,
    // scale down huge negative raw contrast slightly while keeping crisp architectural gradients
    const darknessDiff = Math.max(0, targetLab.L - meanL);
    const adaptiveGain = detailScale * (1 - Math.min(0.32, darknessDiff / 190));

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        const m = softMask[idx];
        if (m === 0) continue;

        const p = idx * 4;
        const origR = output[p];
        const origG = output[p + 1];
        const origB = output[p + 2];

        const origLab = rgbToLab(origR, origG, origB);
        const deltaL = origLab.L - meanL;

        // Pattern variation in LAB lightness space
        const patDelta = getPatternDeltaL(x, y, zone.patternKey, zone.patternScale);

        // Specular sheen boost for Satin / Semi-Gloss / High-Gloss on naturally lit highlights
        const highlightBoost = deltaL > 6 ? (deltaL - 6) * specularLift : 0;

        // Reconstruct realistic target luminance
        let newL = targetLab.L + deltaL * adaptiveGain + patDelta + highlightBoost;
        // Soft highlight/shadow shoulder compression to prevent harsh clipping
        if (newL > 96) newL = 96 + (newL - 96) * 0.35;
        if (newL < 4) newL = 4 - (4 - newL) * 0.35;
        newL = Math.max(2, Math.min(99, newL));

        // Preserve slight natural ambient bounce (8% original chroma) for photorealistic integration
        const newA = targetLab.a * 0.92 + origLab.a * 0.08;
        const newB = targetLab.b * 0.92 + origLab.b * 0.08;

        const [nr, ng, nb] = labToRgb(newL, newA, newB);
        const blend = (m / 255) * zoneAlpha;

        output[p] = Math.round(origR + (nr - origR) * blend);
        output[p + 1] = Math.round(origG + (ng - origG) * blend);
        output[p + 2] = Math.round(origB + (nb - origB) * blend);
      }
    }
  }

  return new ImageData(output, width, height);
}

/**
 * Edge-Aware Magic Wand selection using CIE LAB perceptual color distance + Sobel edge barrier.
 * Instant, deterministic, zero external ML download.
 */
export function magicWandSelect(
  baseImageData: ImageData,
  seedX: number,
  seedY: number,
  tolerance = 18,
  existingMask?: Uint8Array,
  mode: 'add' | 'subtract' = 'add',
): Uint8Array {
  const { width, height, data } = baseImageData;
  const result = existingMask ? new Uint8Array(existingMask) : new Uint8Array(width * height);

  const sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const seedIdx = sy * width + sx;
  const sp = seedIdx * 4;
  const seedLab = rgbToLab(data[sp], data[sp + 1], data[sp + 2]);

  // Precompute fast luminance array for Sobel architectural edge stopping
  const lum = new Float32Array(width * height);
  for (let i = 0; i < lum.length; i++) {
    const p = i * 4;
    lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  queue[tail++] = seedIdx;
  visited[seedIdx] = 1;

  const maxDeltaE = Math.max(6, Math.min(48, tolerance));
  const edgeStopThreshold = 34 + maxDeltaE * 1.1;

  while (head < tail) {
    const idx = queue[head++];
    result[idx] = mode === 'add' ? 255 : 0;

    const x = idx % width;
    const y = (idx - x) / width;

    // 4-connected neighbors
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < width - 1 ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y < height - 1 ? idx + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const nIdx = neighbors[k];
      if (nIdx < 0 || visited[nIdx]) continue;

      const nx = nIdx % width;
      const ny = (nIdx - nx) / width;

      // Local gradient barrier check to avoid bleeding across trim / door frames
      if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1) {
        const gx = Math.abs(lum[nIdx + 1] - lum[nIdx - 1]);
        const gy = Math.abs(lum[nIdx + width] - lum[nIdx - width]);
        if (gx + gy > edgeStopThreshold) {
          visited[nIdx] = 1;
          continue;
        }
      }

      const np = nIdx * 4;
      const nLab = rgbToLab(data[np], data[np + 1], data[np + 2]);
      const dL = (nLab.L - seedLab.L) * 0.72; // Slightly tolerant of natural wall lighting falloff
      const da = nLab.a - seedLab.a;
      const db = nLab.b - seedLab.b;
      const deltaE = Math.sqrt(dL * dL + da * da + db * db);

      if (deltaE <= maxDeltaE) {
        visited[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  return result;
}
