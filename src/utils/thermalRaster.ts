/**
 * Pure TypeScript Thermal Raster Engine (GS v 0 + Floyd-Steinberg Dithering)
 * Ported from d:\gocoffe/src/utils/thermalLogoProcessor.js & thermalCanvasRenderer.js
 * Zero DOM / Native dependency — accepts any RGBA buffer (from Skia, ViewShot, or decoded PNG).
 */

export const CANVAS_WIDTH_58MM = 384; // 48mm printable at 203 DPI
export const CANVAS_WIDTH_80MM = 576; // 72mm printable at 203 DPI
const DITHER_THRESHOLD = 135;

export interface RgbaImageBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Samples 8 border/corner pixels to detect dark backgrounds that need inversion.
 */
export function isDarkBackground(img: RgbaImageBuffer): boolean {
  const { width, height, data } = img;
  if (width === 0 || height === 0) return false;
  const points = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];
  let sum = 0;
  for (const [x, y] of points) {
    const idx = (y * width + x) * 4;
    const r = data[idx] ?? 255;
    const g = data[idx + 1] ?? 255;
    const b = data[idx + 2] ?? 255;
    sum += 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return sum / points.length < 110;
}

/**
 * Converts RGBA image buffer to 1-bit monochrome (0 or 255 in R/G/B)
 * using perceptual luminance + brand-green boost + Floyd-Steinberg dithering.
 */
export function applyThermalDithering(
  img: RgbaImageBuffer,
  invertDarkBg: boolean = false
): RgbaImageBuffer {
  const { width, height, data } = img;
  const gray = new Float32Array(width * height);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 64) {
      gray[p] = 255;
      continue;
    }
    if (g > r * 1.2 && g > b * 1.2) {
      gray[p] = 0;
      continue;
    }

    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (invertDarkBg) lum = 255 - lum;
    lum = Math.min(255, Math.max(0, (lum - 128) * 1.25 + 128));
    gray[p] = lum;
  }

  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const oldVal = gray[p];
      const newVal = oldVal < DITHER_THRESHOLD ? 0 : 255;
      const err = oldVal - newVal;

      const idx = p * 4;
      out[idx] = newVal;
      out[idx + 1] = newVal;
      out[idx + 2] = newVal;
      out[idx + 3] = 255;

      if (x + 1 < width) gray[p + 1] += (err * 7) / 16;
      if (y + 1 < height) {
        if (x > 0) gray[p + width - 1] += (err * 3) / 16;
        gray[p + width] += (err * 5) / 16;
        if (x + 1 < width) gray[p + width + 1] += (err * 1) / 16;
      }
    }
  }

  return { width, height, data: out };
}

/**
 * Encodes a dithered RGBA buffer into ESC/POS GS v 0 raster bytes (MSB-first).
 * Header: 1D 76 30 00 xL xH yL yH
 */
export function imageToEscPosRasterBytes(img: RgbaImageBuffer): Uint8Array {
  const { width, height, data } = img;
  const widthBytes = Math.ceil(width / 8);
  const xL = widthBytes & 0xff;
  const xH = (widthBytes >> 8) & 0xff;
  const yL = height & 0xff;
  const yH = (height >> 8) & 0xff;

  const header = [0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH];
  const output = new Uint8Array(header.length + widthBytes * height);
  output.set(header, 0);

  let offset = header.length;
  for (let y = 0; y < height; y++) {
    for (let bx = 0; bx < widthBytes; bx++) {
      let byteVal = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = bx * 8 + bit;
        if (x < width) {
          const idx = (y * width + x) * 4;
          const isBlack = data[idx] < 128;
          if (isBlack) {
            byteVal |= 1 << (7 - bit);
          }
        }
      }
      output[offset++] = byteVal;
    }
  }

  return output;
}

/**
 * Wraps GS v 0 raster bytes with ESC @ init + FEED_3 + partial cut.
 */
export function wrapRasterForThermalPrint(rasterBytes: Uint8Array): Uint8Array {
  const prefix = new Uint8Array([0x1b, 0x40]);
  const suffix = new Uint8Array([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x41, 0x10]);
  const full = new Uint8Array(prefix.length + rasterBytes.length + suffix.length);
  full.set(prefix, 0);
  full.set(rasterBytes, prefix.length);
  full.set(suffix, prefix.length + rasterBytes.length);
  return full;
}
