/*
 * SPDX-License-Identifier: MIT
 * Copyright (c) 2026 ThermoFLO
 *
 * Permission is hereby granted, free of charge, to any person obtaining a
 * copy of this software and associated documentation files (the
 * "Software"), to deal in the Software without restriction, including
 * without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit
 * persons to whom the Software is furnished to do so, subject to the
 * following conditions: the above copyright notice and this permission
 * notice shall be included in all copies or substantial portions of the
 * Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 *
 * Third-party code in the shader below, each under the MIT License:
 * - 2D simplex noise: Copyright (c) 2011 Ashima Arts, Stefan Gustavson.
 * - Hash without Sine: Copyright (c) 2014 David Hoskins.
 * - OKLab conversion: Copyright (c) 2020 Björn Ottosson (also in oklab.ts).
 */

/*
 * The site background: soft coloured blobs on black, their edges made to
 * flow by warping the space they're drawn in, drawn once with WebGL2 and
 * again whenever the window changes size. Nothing animates.
 *
 * The picture is set in background.json (colours, positions, sizes); see
 * README.md in this folder. If WebGL2 is unavailable, no canvas is added
 * and the CSS gradient in body.css shows instead.
 *
 * How a pixel is coloured:
 * 1. Its position in the design frame is shifted by smooth noise (the warp).
 * 2. Each blob adds a gaussian "density" around its centre. The blob colours
 *    are mixed in proportion to their density, in OKLab so the mixes stay
 *    clean, and the result is laid over the base colour where the total
 *    density passes a threshold (softened by `softness`).
 * 3. A faint vignette darkens the corners, and a tiny per-pixel noise hides
 *    colour banding in the dark fades.
 */

import settings from './background.json';
import { hexToOklab } from './oklab';

export type BackgroundSettings = {
  /** Behind everything, e.g. '#000000'. */
  base: string;
  /** Positions are 0-1 across and down the design frame. */
  blobs: { x: number; y: number; color: string }[];
  /** A blob's radius, as a fraction of the frame's height. */
  blobSize: number;
  /** 0 gives hard blob edges; larger values fade them. */
  softness: number;
  /** How far the noise moves each pixel (0 = no warp). */
  warp: number;
  /** How fine the warp's ripples are. */
  warpScale: number;
  /** Picks the warp's pattern. */
  seed: number;
  /** How much the corners darken (0-1). */
  vignette: number;
  /** Width / height of the design frame; it's cropped to fill the screen. */
  frameAspect: number;
};

const MAX_BLOBS = 16;

// ---------- Shaders ----------

const VERTEX_SHADER = `#version 300 es
in vec2 aCorner;
out vec2 vScreen;
void main() {
  // 0-1 across and down the screen.
  vScreen = vec2(aCorner.x * 0.5 + 0.5, 0.5 - aCorner.y * 0.5);
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
#define MAX_BLOBS ${MAX_BLOBS}
in vec2 vScreen;
out vec4 outColor;

uniform vec2 uCropOffset;  // the part of the design frame on screen
uniform vec2 uCropSize;
uniform vec2 uFramePixels; // the whole frame's size in device pixels
uniform float uAspect;     // the frame's width / height
uniform vec3 uBase;        // OKLab
uniform int uBlobCount;
uniform vec2 uBlobCentre[MAX_BLOBS];
uniform vec3 uBlobColour[MAX_BLOBS]; // OKLab
uniform float uBlobSize;
uniform float uSoftness;
uniform float uWarp;
uniform float uWarpScale;
uniform float uSeed;
uniform float uVignette;

// 2D simplex noise. Copyright (c) 2011 Ashima Arts, Stefan Gustavson. MIT.
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                      -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Hash without Sine. Copyright (c) 2014 David Hoskins. MIT.
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// OKLab to linear sRGB. Copyright (c) 2020 Björn Ottosson. MIT.
vec3 oklabToLinear(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  vec3 lms = vec3(l * l * l, m * m * m, s * s * s);
  return vec3(
    dot(lms, vec3( 4.0767416621, -3.3077115913,  0.2309699292)),
    dot(lms, vec3(-1.2684380046,  2.6097574011, -0.3413193965)),
    dot(lms, vec3(-0.0041960863, -0.7034186147,  1.7076147010)));
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055,
             step(vec3(0.0031308), c));
}

// From here on: ThermoFLO, MIT (see the file header).

// Domain warping: move the point by noise, then by finer noise sampled at
// the already-moved point, so the blobs' edges curl rather than wobble.
vec2 warped(vec2 p) {
  vec2 q = vec2(p.x * uAspect, p.y) * uWarpScale + uSeed;
  vec2 coarse = vec2(snoise(q), snoise(q + vec2(4.1, 7.9)));
  vec2 fine = vec2(snoise(q * 2.3 + coarse + vec2(19.4, 2.6)),
                   snoise(q * 2.3 + coarse + vec2(8.8, 31.2)));
  vec2 shift = (coarse + 0.4 * fine) / 1.4;
  return p + vec2(shift.x / uAspect, shift.y) * uWarp;
}

void main() {
  vec2 frame = uCropOffset + vScreen * uCropSize;
  vec2 p = uWarp > 0.0 ? warped(frame) : frame;

  float density = 0.0;
  vec3 mixed = vec3(0.0);
  float spread = 1.0 / max(uBlobSize * uBlobSize, 1e-6);
  for (int i = 0; i < MAX_BLOBS; i++) {
    if (i >= uBlobCount) break;
    vec2 d = (p - uBlobCentre[i]) * vec2(uAspect, 1.0);
    float w = exp(-dot(d, d) * spread);
    density += w;
    mixed += w * uBlobColour[i];
  }
  vec3 blobs = mixed / max(density, 1e-6);
  float cover = smoothstep(0.5 - 0.5 * uSoftness, 0.5 + 0.5 * uSoftness, density);
  vec3 rgb = linearToSrgb(oklabToLinear(mix(uBase, blobs, cover)));

  // Darken towards the corners: 0 at the centre, 1 in a corner.
  vec2 fromCentre = (frame - 0.5) * vec2(uAspect, 1.0);
  float r = length(fromCentre) / length(vec2(uAspect, 1.0) * 0.5);
  rgb *= 1.0 - uVignette * smoothstep(0.3, 1.0, r);

  // About ±1/255 of noise per pixel, so dark fades don't band.
  vec2 pixel = floor(frame * uFramePixels);
  rgb += (hash12(pixel) - hash12(pixel + 71.3)) / 255.0;

  outColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}`;

// ---------- WebGL ----------

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Could not create a shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'Shader did not compile');
  }
  return shader;
};

/** Sets up WebGL on the canvas and returns a function that draws the
 *  background at the canvas's current size, or throws if it can't. */
const setUp = (canvas: HTMLCanvasElement, s: BackgroundSettings) => {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    // Keep the picture if the browser repaints without asking us to draw.
    preserveDrawingBuffer: true,
  });
  if (!gl) throw new Error('WebGL2 is not available');

  const program = gl.createProgram();
  if (!program) throw new Error('Could not create a program');
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'Program did not link');
  }
  gl.useProgram(program);

  // One triangle big enough to cover the screen.
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  const corner = gl.getAttribLocation(program, 'aCorner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const blobs = s.blobs.slice(0, MAX_BLOBS);
  gl.uniform1f(at('uAspect'), s.frameAspect);
  gl.uniform3fv(at('uBase'), hexToOklab(s.base));
  gl.uniform1i(at('uBlobCount'), blobs.length);
  gl.uniform2fv(
    at('uBlobCentre'),
    blobs.flatMap((b) => [b.x, b.y])
  );
  gl.uniform3fv(
    at('uBlobColour'),
    blobs.flatMap((b) => hexToOklab(b.color))
  );
  gl.uniform1f(at('uBlobSize'), s.blobSize);
  gl.uniform1f(at('uSoftness'), s.softness);
  gl.uniform1f(at('uWarp'), s.warp);
  gl.uniform1f(at('uWarpScale'), s.warpScale);
  gl.uniform1f(at('uSeed'), s.seed);
  gl.uniform1f(at('uVignette'), s.vignette);
  const cropOffset = at('uCropOffset');
  const cropSize = at('uCropSize');
  const framePixels = at('uFramePixels');
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

  return () => {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.min(Math.round(canvas.clientWidth * ratio), maxSize);
    const height = Math.min(Math.round(canvas.clientHeight * ratio), maxSize);
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);

    // Crop the design frame to the screen's shape, centred (like CSS
    // background-size: cover).
    const screenAspect = width / height;
    const crop =
      screenAspect > s.frameAspect
        ? [1, s.frameAspect / screenAspect]
        : [screenAspect / s.frameAspect, 1];
    gl.uniform2f(cropSize, crop[0], crop[1]);
    gl.uniform2f(cropOffset, (1 - crop[0]) / 2, (1 - crop[1]) / 2);
    gl.uniform2f(framePixels, width / crop[0], height / crop[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
};

const mount = () => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block';
  document.body.prepend(canvas);

  const build = () => {
    try {
      return setUp(canvas, settings as BackgroundSettings);
    } catch (error) {
      console.warn('Background drawn with CSS instead:', error);
      return null;
    }
  };

  let draw = build();
  if (!draw) {
    canvas.remove(); // body.css's gradient shows instead
    return;
  }

  // Draw again when the size changes, at most once a frame.
  let frame = 0;
  const redraw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => draw?.());
  };
  new ResizeObserver(redraw).observe(canvas);

  // If the GPU drops the context (a driver reset, say), set up again.
  canvas.addEventListener('webglcontextlost', (event) =>
    event.preventDefault()
  );
  canvas.addEventListener('webglcontextrestored', () => {
    draw = build();
    redraw();
  });
};

if (document.body) mount();
else document.addEventListener('DOMContentLoaded', mount, { once: true });
