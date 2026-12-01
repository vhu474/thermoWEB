// SPDX-License-Identifier: MIT
// Copyright (c) 2026 ThermoFLO. The conversion matrices are
// from Björn Ottosson's OKLab, Copyright (c) 2020 Björn Ottosson, MIT.
//
// Hex colours to OKLab, the colour space the background mixes its colours
// in (blobBackground.ts): mixes in OKLab stay clean, without the muddy
// greys that mixing in sRGB gives.

const srgbToLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/** '#6e090a' (or '6e090a') → OKLab [L, a, b]. */
export const hexToOklab = (hex: string): [number, number, number] => {
  const match = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!match) throw new Error(`Not a hex colour: ${hex}`);
  const n = parseInt(match[1], 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
    srgbToLinear(v / 255)
  );
  // Linear sRGB → LMS (cube-rooted) → OKLab.
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
