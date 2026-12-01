/*
 * Draws the site background with WebGL2, reproducing a gradient made in the
 * jukeboxprint.com gradient maker (all four modes, plus its wavy distortion,
 * grain, colour adjustments, vignette and dithering).
 *
 * The gradient itself lives in background.json: the generator's own shader
 * values, captured from its page. To swap in a different gradient, follow
 * README.md in this folder; this file does not need to change.
 *
 * The CSS gradient in body.css stays as the fallback: if WebGL2 is missing,
 * no canvas is added and that shows instead.
 */
import settings from './background.json';

type Settings = {
  uAspect: number; // width / height of the frame the gradient was designed in
  uMode: number; // 0 mesh, 1 linear, 2 radial, 3 blob
  uCount: number;
  uPts: number[]; // x,y pairs, 0-1 across the design frame
  uCols: number[]; // r,g,b triples in the colour space given by uSpace
  uStops: number[];
  uDir: number[];
  uLineLen: number;
  uCenter: number[];
  uRadius: number;
  uPower: number;
  uEase: number;
  uBlobSize: number;
  uBlobEdge: number;
  uWarp: number;
  uWarpScale: number;
  uSeed: number;
  uGrainSeed: number;
  uGrain: number;
  uSat: number;
  uBright: number;
  uContrast: number;
  uVignette: number;
  uDither: number;
  uSpace: number; // 0 OKLab, 1 linear RGB, 2 sRGB
};

const MAX_POINTS = 32;

const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
#define MAXP ${MAX_POINTS}
in vec2 vUv;
out vec4 outColor;
uniform vec2 uFullRes;
uniform vec2 uRegOff;
uniform vec2 uRegSize;
uniform float uAspect;
uniform int uMode;
uniform int uCount;
uniform vec2 uPts[MAXP];
uniform vec3 uCols[MAXP];
uniform float uStops[MAXP];
uniform vec2 uDir;
uniform float uLineLen;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uPower;
uniform float uEase;
uniform float uBlobSize;
uniform float uBlobEdge;
uniform float uWarp;
uniform float uWarpScale;
uniform float uSeed;
uniform float uGrainSeed;
uniform float uGrain;
uniform float uGrainPx;
uniform float uSat;
uniform float uBright;
uniform float uContrast;
uniform float uVignette;
uniform float uDither;
uniform int uSpace;

// 2D simplex noise (Ashima Arts / Stefan Gustavson, MIT).
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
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

// Hash without sine (Dave Hoskins, MIT), used for grain and dithering.
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 lin2srgb(vec3 c) {
  c = max(c, vec3(0.0));
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

// OKLab to linear sRGB (Bjorn Ottosson).
vec3 oklab2lin(vec3 c) {
  float l_ = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m_ = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s_ = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  vec3 lms = vec3(l_ * l_ * l_, m_ * m_ * m_, s_ * s_ * s_);
  return vec3(
    dot(lms, vec3( 4.0767416621, -3.3077115913,  0.2309699292)),
    dot(lms, vec3(-1.2684380046,  2.6097574011, -0.3413193965)),
    dot(lms, vec3(-0.0041960863, -0.7034186147,  1.7076147010))
  );
}

vec3 work2srgb(vec3 c) {
  if (uSpace == 0) return lin2srgb(oklab2lin(c));
  if (uSpace == 1) return lin2srgb(c);
  return c;
}

// Mesh: every point pulls nearby pixels towards its colour (gaussian weights).
vec3 meshBlend(vec2 p) {
  vec3 acc = vec3(0.0);
  float ws = 0.0;
  float k = 1.0 / (2.0 * uPower * uPower);
  for (int i = 0; i < MAXP; i++) {
    if (i >= uCount) break;
    vec2 d = (p - uPts[i]) * vec2(uAspect, 1.0);
    float dd = dot(d, d);
    float w = exp(-dd * k) + 2e-5 / (dd + 1e-4);
    acc += uCols[i] * w;
    ws += w;
  }
  return acc / max(ws, 1e-8);
}

// Linear and radial: colour stops along t, eased by the Blend setting.
vec3 ramp(float t) {
  vec3 col = uCols[0];
  for (int i = 0; i < MAXP - 1; i++) {
    if (i + 1 >= uCount) break;
    float h = clamp((t - uStops[i]) / max(uStops[i + 1] - uStops[i], 1e-5), 0.0, 1.0);
    col = mix(col, uCols[i + 1], mix(h, h * h * (3.0 - 2.0 * h), uEase));
  }
  return col;
}

// Blob: gaussian blobs over the first colour; uBlobEdge softens the outline.
vec3 blobBlend(vec2 p) {
  if (uCount < 2) return uCols[0];
  vec3 acc = vec3(0.0);
  float f = 0.0;
  float k = 1.0 / max(uBlobSize * uBlobSize, 1e-5);
  for (int i = 1; i < MAXP; i++) {
    if (i >= uCount) break;
    vec2 d = (p - uPts[i]) * vec2(uAspect, 1.0);
    float e = exp(-dot(d, d) * k);
    acc += uCols[i] * e;
    f += e;
  }
  vec3 bc = acc / max(f, 1e-8);
  float m = smoothstep(0.5 - uBlobEdge * 0.5, 0.5 + uBlobEdge * 0.5, f);
  return mix(uCols[0], bc, m);
}

void main() {
  vec2 uv = uRegOff + vUv * uRegSize;
  vec2 p = uv;

  // The wavy distortion: offset each pixel's lookup position by two layers of
  // simplex noise (the second warped by the first) before colouring it.
  if (uWarp > 0.0001) {
    vec2 q = vec2(p.x * uAspect, p.y) * uWarpScale + vec2(uSeed, uSeed * 1.618);
    vec2 w1 = vec2(snoise(q), snoise(q + vec2(37.13, 91.71)));
    float m1 = snoise(q * 2.07 + w1 * 1.4 + 13.77);
    float m2 = snoise(q * 2.07 + w1.yx * 1.4 + 71.33);
    vec2 dsp = w1 * 0.72 + vec2(m1, m2) * 0.28;
    p += vec2(dsp.x / max(uAspect, 0.0001), dsp.y) * uWarp;
  }

  vec3 col;
  if (uMode == 0) col = meshBlend(p);
  else if (uMode == 1) col = ramp(dot((p - vec2(0.5)) * vec2(uAspect, 1.0), uDir) / max(uLineLen, 1e-5) + 0.5);
  else if (uMode == 2) col = ramp(length((p - uCenter) * vec2(uAspect, 1.0)) / max(uRadius, 1e-5));
  else col = blobBlend(p);

  vec3 rgb = work2srgb(col);
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(vec3(lum), rgb, uSat);
  rgb += uBright;
  rgb = (rgb - 0.5) * (1.0 + uContrast) + 0.5;

  if (uVignette > 0.0001) {
    float nd = length((uv - 0.5) * vec2(uAspect, 1.0)) / (0.5 * sqrt(uAspect * uAspect + 1.0));
    rgb *= mix(1.0, 1.0 - uVignette, smoothstep(0.28, 1.02, nd));
  }

  if (uGrain > 0.0001) {
    vec2 gp = mod(floor(uv * uFullRes / max(uGrainPx, 0.0001)), 1024.0);
    float g = hash21(gp + uGrainSeed * 7.7) - 0.5;
    float l2 = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
    rgb += g * uGrain * (0.35 + 0.65 * (1.0 - abs(l2 * 2.0 - 1.0)));
  }

  // Tiny per-pixel noise so dark fades don't show colour banding.
  if (uDither > 0.0001) {
    vec2 dp = mod(uv * uFullRes, 1024.0);
    rgb += (hash21(dp + 0.37) - hash21(dp + vec2(53.7, 91.3))) * uDither / 255.0;
  }

  outColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
}`;

function compile(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('createShader failed');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'shader compile failed');
  }
  return shader;
}

function setup(canvas: HTMLCanvasElement, s: Settings): (() => void) | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true, // keeps the frame if the browser repaints without asking us
  });
  if (!gl) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'shader link failed');
  }
  gl.useProgram(program);

  // One triangle that covers the whole screen.
  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  );
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const count = Math.min(s.uCount, MAX_POINTS);
  gl.uniform1i(u('uMode'), s.uMode);
  gl.uniform1i(u('uCount'), count);
  gl.uniform1i(u('uSpace'), s.uSpace);
  gl.uniform2fv(u('uPts'), s.uPts.slice(0, count * 2));
  gl.uniform3fv(u('uCols'), s.uCols.slice(0, count * 3));
  gl.uniform1fv(u('uStops'), s.uStops.slice(0, count));
  gl.uniform2f(u('uDir'), s.uDir[0], s.uDir[1]);
  gl.uniform2f(u('uCenter'), s.uCenter[0], s.uCenter[1]);
  for (const name of [
    'uAspect',
    'uLineLen',
    'uRadius',
    'uPower',
    'uEase',
    'uBlobSize',
    'uBlobEdge',
    'uWarp',
    'uWarpScale',
    'uSeed',
    'uGrainSeed',
    'uGrain',
    'uSat',
    'uBright',
    'uContrast',
    'uVignette',
    'uDither',
  ] as const) {
    gl.uniform1f(u(name), s[name]);
  }

  const uFullRes = u('uFullRes');
  const uRegOff = u('uRegOff');
  const uRegSize = u('uRegSize');
  const uGrainPx = u('uGrainPx');
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

  return () => {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.min(Math.round(canvas.clientWidth * dpr), maxSize);
    const h = Math.min(Math.round(canvas.clientHeight * dpr), maxSize);
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);

    // Crop the design frame to the screen's shape, centred, like "cover".
    const screenAspect = w / h;
    const size =
      screenAspect > s.uAspect
        ? [1, s.uAspect / screenAspect]
        : [screenAspect / s.uAspect, 1];
    const fullW = w / size[0];
    const fullH = h / size[1];
    gl.uniform2f(uRegSize, size[0], size[1]);
    gl.uniform2f(uRegOff, (1 - size[0]) / 2, (1 - size[1]) / 2);
    gl.uniform2f(uFullRes, fullW, fullH);
    gl.uniform1f(uGrainPx, fullH / 1000); // grain size scales with the frame, as in the generator

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

function mount() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block';
  document.body.prepend(canvas);

  const build = () => {
    try {
      return setup(canvas, settings as Settings);
    } catch (err) {
      console.warn('Mesh background disabled:', err);
      return null;
    }
  };

  let draw = build();
  if (!draw) {
    canvas.remove(); // fall back to the CSS gradient in body.css
    return;
  }

  // Redraw only when the size changes (at most once per frame).
  let frame = 0;
  const redraw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => draw?.());
  };
  new ResizeObserver(redraw).observe(canvas);

  // If the GPU drops the context (driver reset, tab in background), rebuild it.
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    draw = build();
    redraw();
  });
}

if (document.body) mount();
else document.addEventListener('DOMContentLoaded', mount, { once: true });
