import Upscaler from 'upscaler';
import x2Model from '@upscalerjs/esrgan-slim/2x';
import x4Model from '@upscalerjs/esrgan-slim/4x';

export type UpscaleMethod = 'esrgan' | 'lanczos-clahe';
export type ScaleFactor = 2 | 4;

export interface UpscaleResult {
  dataUrl: string;
  width: number;
  height: number;
  durationMs: number;
  sharpnessBefore: number;
  sharpnessAfter: number;
  methodUsed: string;
}

let cachedX2: InstanceType<typeof Upscaler> | null = null;
let cachedX4: InstanceType<typeof Upscaler> | null = null;

function getNeuralUpscaler(scale: ScaleFactor): InstanceType<typeof Upscaler> {
  if (scale === 2) {
    if (!cachedX2) cachedX2 = new Upscaler({ model: x2Model as never });
    return cachedX2;
  }
  if (!cachedX4) cachedX4 = new Upscaler({ model: x4Model as never });
  return cachedX4;
}

/**
 * Compute Laplacian variance on grayscale luminance as an objective sharpness score.
 */
export function computeLaplacianSharpness(imgData: ImageData): number {
  const { width, height, data } = imgData;
  if (width < 3 || height < 3) return 0;

  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = y * width + x;
      const lap =
        gray[c - width] +
        gray[c - 1] -
        4 * gray[c] +
        gray[c + 1] +
        gray[c + width];
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  return Number(Math.sqrt(Math.max(0, variance)).toFixed(2));
}

function sinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczosKernel(x: number, a = 3): number {
  if (Math.abs(x) >= a) return 0;
  return sinc(x) * sinc(x / a);
}

/**
 * Real Lanczos-3 resampling on RGBA ImageData.
 */
function lanczosResample(src: ImageData, dstW: number, dstH: number): ImageData {
  const srcW = src.width;
  const srcH = src.height;
  const a = 3;

  // Horizontal pass into float buffer
  const horiz = new Float32Array(dstW * srcH * 4);
  const scaleX = srcW / dstW;

  for (let dx = 0; dx < dstW; dx++) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - a + 1));
    const right = Math.min(srcW - 1, Math.floor(center + a));

    const weights: number[] = [];
    let wSum = 0;
    for (let sx = left; sx <= right; sx++) {
      const w = lanczosKernel(sx - center, a);
      weights.push(w);
      wSum += w;
    }

    for (let y = 0; y < srcH; y++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let i = 0; i < weights.length; i++) {
        const sx = left + i;
        const w = weights[i] / (wSum || 1);
        const sIdx = (y * srcW + sx) * 4;
        r += src.data[sIdx] * w;
        g += src.data[sIdx + 1] * w;
        b += src.data[sIdx + 2] * w;
        al += src.data[sIdx + 3] * w;
      }
      const hIdx = (y * dstW + dx) * 4;
      horiz[hIdx] = r;
      horiz[hIdx + 1] = g;
      horiz[hIdx + 2] = b;
      horiz[hIdx + 3] = al;
    }
  }

  // Vertical pass
  const out = new ImageData(dstW, dstH);
  const scaleY = srcH / dstH;

  for (let dy = 0; dy < dstH; dy++) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - a + 1));
    const bottom = Math.min(srcH - 1, Math.floor(center + a));

    const weights: number[] = [];
    let wSum = 0;
    for (let sy = top; sy <= bottom; sy++) {
      const w = lanczosKernel(sy - center, a);
      weights.push(w);
      wSum += w;
    }

    for (let x = 0; x < dstW; x++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let i = 0; i < weights.length; i++) {
        const sy = top + i;
        const w = weights[i] / (wSum || 1);
        const hIdx = (sy * dstW + x) * 4;
        r += horiz[hIdx] * w;
        g += horiz[hIdx + 1] * w;
        b += horiz[hIdx + 2] * w;
        al += horiz[hIdx + 3] * w;
      }
      const dIdx = (dy * dstW + x) * 4;
      out.data[dIdx] = Math.max(0, Math.min(255, Math.round(r)));
      out.data[dIdx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out.data[dIdx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out.data[dIdx + 3] = Math.max(0, Math.min(255, Math.round(al)));
    }
  }

  return out;
}

/**
 * Tile-based CLAHE (Contrast Limited Adaptive Histogram Equalization) on luminance.
 * Matches CrowdSense's low-light camera normalization step.
 */
export function applyClahe(img: ImageData, clipLimit = 2.2, tiles = 4): ImageData {
  const { width, height, data } = img;
  const out = new ImageData(new Uint8ClampedArray(data), width, height);

  const tileW = Math.max(8, Math.ceil(width / tiles));
  const tileH = Math.max(8, Math.ceil(height / tiles));
  const gridX = Math.ceil(width / tileW);
  const gridY = Math.ceil(height / tileH);

  // Build CDF lookup per tile
  const cdfs: Uint8Array[][] = [];
  for (let ty = 0; ty < gridY; ty++) {
    cdfs[ty] = [];
    for (let tx = 0; tx < gridX; tx++) {
      const hist = new Float32Array(256);
      const x0 = tx * tileW;
      const y0 = ty * tileH;
      const x1 = Math.min(width, x0 + tileW);
      const y1 = Math.min(height, y0 + tileH);
      let count = 0;

      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
          hist[Math.max(0, Math.min(255, lum))] += 1;
          count++;
        }
      }

      // Clip histogram & redistribute excess
      const limit = Math.max(1, (clipLimit * count) / 256);
      let excess = 0;
      for (let b = 0; b < 256; b++) {
        if (hist[b] > limit) {
          excess += hist[b] - limit;
          hist[b] = limit;
        }
      }
      const redist = excess / 256;
      for (let b = 0; b < 256; b++) {
        hist[b] += redist;
      }

      const cdf = new Uint8Array(256);
      let run = 0;
      for (let b = 0; b < 256; b++) {
        run += hist[b];
        cdf[b] = Math.min(255, Math.round((run / Math.max(1, count)) * 255));
      }
      cdfs[ty][tx] = cdf;
    }
  }

  // Bilinear interpolation of tile CDFs
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const lum = Math.max(
        0,
        Math.min(255, Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]))
      );

      const gx = (x + 0.5) / tileW - 0.5;
      const gy = (y + 0.5) / tileH - 0.5;
      const tx0 = Math.max(0, Math.min(gridX - 1, Math.floor(gx)));
      const ty0 = Math.max(0, Math.min(gridY - 1, Math.floor(gy)));
      const tx1 = Math.min(gridX - 1, tx0 + 1);
      const ty1 = Math.min(gridY - 1, ty0 + 1);
      const fx = Math.max(0, Math.min(1, gx - tx0));
      const fy = Math.max(0, Math.min(1, gy - ty0));

      const v00 = cdfs[ty0][tx0][lum];
      const v10 = cdfs[ty0][tx1][lum];
      const v01 = cdfs[ty1][tx0][lum];
      const v11 = cdfs[ty1][tx1][lum];

      const newLum =
        (1 - fy) * ((1 - fx) * v00 + fx * v10) + fy * ((1 - fx) * v01 + fx * v11);

      const ratio = lum > 0 ? newLum / lum : 1;
      // Blend 65% CLAHE + 35% original to preserve natural skin/scene tones
      const blend = 0.65 * ratio + 0.35;
      out.data[i] = Math.max(0, Math.min(255, Math.round(data[i] * blend)));
      out.data[i + 1] = Math.max(0, Math.min(255, Math.round(data[i + 1] * blend)));
      out.data[i + 2] = Math.max(0, Math.min(255, Math.round(data[i + 2] * blend)));
    }
  }

  return out;
}

/**
 * Unsharp mask sharpening filter.
 */
function applyUnsharpMask(img: ImageData, amount = 0.55): ImageData {
  const { width, height, data } = img;
  const out = new ImageData(new Uint8ClampedArray(data), width, height);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = (y * width + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const blur =
          (data[c - width * 4 + ch] +
            data[c - 4 + ch] +
            data[c + ch] * 4 +
            data[c + 4 + ch] +
            data[c + width * 4 + ch]) /
          8;
        const sharp = data[c + ch] + amount * (data[c + ch] - blur);
        out.data[c + ch] = Math.max(0, Math.min(255, Math.round(sharp)));
      }
    }
  }

  return out;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function imageToImageData(img: HTMLImageElement): ImageData {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

function imageDataToDataUrl(imgData: ImageData): string {
  const c = document.createElement('canvas');
  c.width = imgData.width;
  c.height = imgData.height;
  const ctx = c.getContext('2d')!;
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

export async function runUpscale(params: {
  imageSrc: string;
  method: UpscaleMethod;
  scale: ScaleFactor;
  enableClahe: boolean;
  onProgress?: (pct: number) => void;
}): Promise<UpscaleResult> {
  const { imageSrc, method, scale, enableClahe, onProgress } = params;
  const start = performance.now();

  const img = await loadImageElement(imageSrc);
  const srcData = imageToImageData(img);
  const sharpnessBefore = computeLaplacianSharpness(srcData);

  if (method === 'esrgan') {
    const upscaler = getNeuralUpscaler(scale);
    const upscaledDataUrl = await upscaler.upscale(img, {
      patchSize: 64,
      padding: 4,
      progress: (p: number) => {
        onProgress?.(Math.round(p * 100));
      },
    });

    const upImg = await loadImageElement(upscaledDataUrl);
    let outData = imageToImageData(upImg);
    if (enableClahe) {
      outData = applyClahe(outData, 2.0, 4);
    }
    const sharpnessAfter = computeLaplacianSharpness(outData);

    return {
      dataUrl: imageDataToDataUrl(outData),
      width: outData.width,
      height: outData.height,
      durationMs: Math.round(performance.now() - start),
      sharpnessBefore,
      sharpnessAfter,
      methodUsed: `ESRGAN-Slim ${scale}x${enableClahe ? ' + CLAHE' : ''}`,
    };
  }

  // Lanczos-3 + Unsharp + optional CLAHE
  onProgress?.(25);
  let outData = lanczosResample(srcData, srcData.width * scale, srcData.height * scale);
  onProgress?.(65);
  if (enableClahe) {
    outData = applyClahe(outData, 2.2, 4);
  }
  onProgress?.(85);
  outData = applyUnsharpMask(outData, 0.6);
  onProgress?.(100);

  const sharpnessAfter = computeLaplacianSharpness(outData);

  return {
    dataUrl: imageDataToDataUrl(outData),
    width: outData.width,
    height: outData.height,
    durationMs: Math.round(performance.now() - start),
    sharpnessBefore,
    sharpnessAfter,
    methodUsed: `Lanczos-3 ${scale}x + Unsharp${enableClahe ? ' + CLAHE' : ''}`,
  };
}

/**
 * Generates a realistic low-res (48x48) surveillance face/scene sample for instant testing.
 */
export function generateLowResSampleDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  // Dark security corridor background
  const bg = ctx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);

  // Shoulders
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(32, 62, 22, 16, 0, Math.PI, 0);
  ctx.fill();

  // Head / face
  ctx.fillStyle = '#d6a584';
  ctx.beginPath();
  ctx.ellipse(32, 29, 12, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#1e1b18';
  ctx.beginPath();
  ctx.ellipse(32, 18, 12, 7, 0, Math.PI, 0);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(26, 26, 3, 2);
  ctx.fillRect(35, 26, 3, 2);

  // Smile
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(32, 33, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Slight sensor noise
  const img = ctx.getImageData(0, 0, 64, 64);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}
