import { clamp, easeInOut, mulberry32, smoothstep } from './random';
import { drawCompiledScene, sceneDuration, sceneEnd, sceneStart, sceneWindow, type CompiledPlan } from './compile';
import { wrapLines } from './draw/story';
import { rgba } from './color';
import { TAU, drawGlow } from './draw/helpers';
import type { VideoPlan } from './types';

let grainCanvas: HTMLCanvasElement | null = null;
let bufferCanvas: HTMLCanvasElement | null = null;
let bufferCtx: CanvasRenderingContext2D | null = null;

function getGrainCanvas(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(256, 256);
  const rng = mulberry32(0x51f15e);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(128 + (rng() - 0.5) * 190);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

function getBuffer(W: number, H: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  if (!bufferCanvas || bufferCanvas.width !== W || bufferCanvas.height !== H) {
    bufferCanvas = document.createElement('canvas');
    bufferCanvas.width = W;
    bufferCanvas.height = H;
    bufferCtx = bufferCanvas.getContext('2d')!;
  }
  return { canvas: bufferCanvas, ctx: bufferCtx! };
}

function activeScenes(plan: VideoPlan, t: number): { index: number; alpha: number }[] {
  const n = plan.scenes.length;
  for (let i = 1; i < n; i++) {
    const b = sceneStart(plan, i);
    const f = Math.min(0.55, Math.min(sceneDuration(plan, i - 1), sceneDuration(plan, i)) * 0.24);
    if (t >= b - f / 2 && t <= b + f / 2) {
      const alpha = easeInOut(clamp((t - (b - f / 2)) / f, 0, 1));
      return [
        { index: i - 1, alpha: 1 },
        { index: i, alpha },
      ];
    }
  }
  let idx = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (t >= sceneStart(plan, i)) {
      idx = i;
      break;
    }
  }
  return [{ index: idx, alpha: 1 }];
}

function drawSceneTo(
  ctx: CanvasRenderingContext2D,
  compiled: CompiledPlan,
  index: number,
  t: number,
): void {
  const cs = compiled.scenes[index];
  const win = sceneWindow(compiled.plan, index);
  const span = Math.max(0.001, win.end - win.start);
  const localT = clamp(t - win.start, 0, span);
  const p = clamp(localT / span, 0, 1);
  drawCompiledScene(ctx, cs, localT, p);
}

function drawStyleWashes(ctx: CanvasRenderingContext2D, plan: VideoPlan, pal: any, t: number): void {
  const { width: W, height: H } = plan;
  const R = Math.min(W, H);
  const style = plan.style;

  if (style === 'watercolor') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    const blobs = [
      { x: W * 0.12, y: H * 0.16, r: R * 0.62, c: pal.accent, a: 0.24 },
      { x: W * 0.88, y: H * 0.2, r: R * 0.54, c: pal.accent2, a: 0.2 },
      { x: W * 0.24, y: H * 0.9, r: R * 0.66, c: pal.glow, a: 0.2 },
      { x: W * 0.82, y: H * 0.84, r: R * 0.56, c: pal.skyBottom, a: 0.22 },
    ];
    blobs.forEach((b, i) => {
      const x = b.x + Math.sin(t * 0.15 + i * 1.7) * R * 0.025;
      const y = b.y + Math.cos(t * 0.12 + i) * R * 0.02;
      drawGlow(ctx, x, y, b.r, b.c, b.a);
    });
    ctx.restore();
  } else if (style === 'neon') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, W * 0.06, H * 0.08, R * 0.7, pal.accent2, 0.11);
    drawGlow(ctx, W * 0.95, H * 0.92, R * 0.8, pal.accent, 0.13);
    ctx.restore();
  } else if (style === 'retro') {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = rgba('#ffb168', 0.16);
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else if (style === 'anime') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, W * 0.3, H * 0.18, R * 0.65, pal.sun, 0.08);
    ctx.restore();
  }
}

function drawTitle(ctx: CanvasRenderingContext2D, compiled: CompiledPlan, t: number): void {
  const plan = compiled.plan;
  const pal = plan.scenes[0].palette;
  const { width: W, height: H } = plan;
  const R = Math.min(W, H);
  const portrait = H > W;
  const duration = plan.duration;
  if (duration < 2.6 || plan.read.fallback) {
    // Abstract fallback shots still get a title; keep it short.
  }
  const text = plan.title.toUpperCase();

  // Scripted films get a compact title at the top so it never covers a face.
  if (plan.scripted) {
    const end = Math.min(2.2, Math.max(1.2, duration * 0.22));
    const a = smoothstep(0.15, 0.6, t) * (1 - smoothstep(end - 0.45, end, t));
    if (a <= 0.002) return;
    const size = R * (portrait ? 0.036 : 0.044);
    const ty = H * (portrait ? 0.058 : 0.15);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = a;
    const family = '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif';
    const font = `600 ${size}px ${family}`;
    ctx.font = font;
    const canvasAny = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    canvasAny.letterSpacing = `${(size * 0.16).toFixed(2)}px`;
    const tw = ctx.measureText(text).width + size * 1.8;
    ctx.fillStyle = 'rgba(9,9,12,0.42)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - tw / 2, ty - size * 1.05, tw, size * 2.1, size * 0.6);
    ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = R * 0.02;
    ctx.fillStyle = '#fff8ec';
    ctx.fillText(text, W / 2, ty + size * 0.04);
    ctx.restore();
    canvasAny.letterSpacing = '0px';
    return;
  }

  const titleEnd = Math.min(2.6, Math.max(1.5, duration * 0.36));
  const a = smoothstep(0.32, 0.92, t) * (1 - smoothstep(titleEnd - 0.55, titleEnd, t));
  if (a <= 0.002) return;
  const maxW = W * (portrait ? 0.82 : 0.76);
  const baseSize = R * (portrait ? 0.066 : 0.076);
  let fontSize = baseSize;
  const family = '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif';
  const canvasAny = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 14; i++) {
    ctx.font = `600 ${fontSize}px ${family}`;
    canvasAny.letterSpacing = `${(fontSize * 0.11).toFixed(2)}px`;
    if (ctx.measureText(text).width <= maxW) break;
    fontSize *= 0.92;
  }
  const cy = H * 0.5 - (portrait ? H * 0.01 : 0);

  ctx.globalAlpha = a;
  // Soft dark veil so the title stays readable over bright skies.
  const veil = ctx.createRadialGradient(W / 2, cy, 0, W / 2, cy, Math.max(W * 0.42, R * 0.55));
  veil.addColorStop(0, rgba('#050508', 0.34));
  veil.addColorStop(0.6, rgba('#050508', 0.14));
  veil.addColorStop(1, rgba('#050508', 0));
  ctx.fillStyle = veil;
  ctx.fillRect(0, cy - R * 0.32, W, R * 0.64);

  // Eyebrow.
  const eyebrowSize = Math.max(10, R * 0.0155);
  ctx.font = `600 ${eyebrowSize}px "Segoe UI", system-ui, -apple-system, Roboto, sans-serif`;
  canvasAny.letterSpacing = `${(eyebrowSize * 0.32).toFixed(2)}px`;
  ctx.fillStyle = rgba(mixHex(pal.light, pal.accent, 0.25), 0.82);
  ctx.fillText('A  L U C I D  F I L M', W / 2, cy - fontSize * 0.82);

  // Tiny rule.
  ctx.strokeStyle = rgba(pal.accent, 0.75);
  ctx.lineWidth = Math.max(1.2, R * 0.0022);
  ctx.beginPath();
  ctx.moveTo(W / 2 - R * 0.035, cy - fontSize * 0.58);
  ctx.lineTo(W / 2 + R * 0.035, cy - fontSize * 0.58);
  ctx.stroke();

  // Main title.
  ctx.font = `600 ${fontSize}px ${family}`;
  canvasAny.letterSpacing = `${(fontSize * 0.11).toFixed(2)}px`;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = R * 0.025;
  ctx.shadowOffsetY = R * 0.004;
  ctx.fillStyle = '#fff9f1';
  ctx.fillText(text, W / 2, cy + fontSize * 0.06);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Small diamond underline.
  const dy = cy + fontSize * 0.86;
  ctx.fillStyle = rgba(pal.light, 0.75);
  ctx.save();
  ctx.translate(W / 2, dy);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-R * 0.007, -R * 0.007, R * 0.014, R * 0.014);
  ctx.restore();

  ctx.restore();
  canvasAny.letterSpacing = '0px';
}

function mixHex(a: string, b: string, t: number): string {
  const pa = a.replace('#', '');
  const pb = b.replace('#', '');
  const na = parseInt(pa, 16);
  const nb = parseInt(pb, 16);
  const r = Math.round(((na >> 16) & 255) * (1 - t) + ((nb >> 16) & 255) * t);
  const g = Math.round(((na >> 8) & 255) * (1 - t) + ((nb >> 8) & 255) * t);
  const bl = Math.round((na & 255) * (1 - t) + (nb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawTexture(ctx: CanvasRenderingContext2D, plan: VideoPlan, t: number): void {
  const { width: W, height: H } = plan;
  const style = plan.style;
  // Film grain / paper texture.
  const noise = getGrainCanvas();
  const pattern = ctx.createPattern(noise, 'repeat');
  if (pattern) {
    const strength =
      style === 'noir' ? 0.24 : style === 'cinematic' ? 0.14 : style === 'watercolor' ? 0.2 : style === 'retro' ? 0.17 : style === 'neon' ? 0.08 : 0.055;
    const frame = Math.floor(t * 24);
    const rng = mulberry32(frame * 7919 + 17);
    const ox = Math.floor(rng() * 256);
    const oy = Math.floor(rng() * 256);
    ctx.save();
    ctx.globalCompositeOperation = style === 'watercolor' ? 'soft-light' : 'overlay';
    ctx.globalAlpha = strength;
    ctx.translate(-ox, -oy);
    ctx.fillStyle = pattern;
    ctx.fillRect(ox, oy, W, H);
    ctx.restore();
  }

  if (style === 'retro') {
    ctx.save();
    ctx.fillStyle = rgba('#05060a', 0.11);
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, W * 0.5, H * 1.05, W * 0.6, '#ff7a45', 0.09);
    ctx.restore();
  }

  if (style === 'noir') {
    // A single passing film scratch.
    const cycle = (t * 0.37 + 0.23) % 1;
    const x = cycle * W;
    const a = Math.max(0, Math.sin(cycle * Math.PI * 4)) * 0.06;
    if (a > 0.005) {
      ctx.save();
      ctx.fillStyle = rgba('#ffffff', a);
      ctx.fillRect(x, 0, 1.3, H);
      ctx.restore();
    }
  }
}

function drawVignette(ctx: CanvasRenderingContext2D, plan: VideoPlan): void {
  const { width: W, height: H } = plan;
  const style = plan.style;
  const strength =
    style === 'noir' ? 0.76 : style === 'cinematic' ? 0.58 : style === 'neon' ? 0.52 : style === 'retro' ? 0.48 : style === 'watercolor' ? 0.25 : 0.24;
  const color = style === 'watercolor' ? '#3a2a20' : '#000000';
  const g = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.3, W / 2, H * 0.48, Math.hypot(W, H) * 0.62);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.62, rgba(color, strength * 0.32));
  g.addColorStop(1, rgba(color, strength));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawStoryCaptions(ctx: CanvasRenderingContext2D, compiled: CompiledPlan, t: number): void {
  const plan = compiled.plan;
  if (!plan.scripted) return;
  const { width: W, height: H } = plan;
  const R = Math.min(W, H);
  const n = plan.scenes.length;
  let idx = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (t >= sceneStart(plan, i)) {
      idx = i;
      break;
    }
  }
  const scene = plan.scenes[idx];
  if (!scene.story) return;
  const start = sceneStart(plan, idx);
  const end = sceneEnd(plan, idx);
  const fade = 0.3;
  const alpha =
    smoothstep(start, start + fade, t) * (1 - smoothstep(Math.max(start + fade, end - fade), Math.max(start + fade + 0.01, end - 0.02), t));
  if (alpha <= 0.01) return;

  const portrait = H > W;
  const fontSize = Math.max(15, R * (portrait ? 0.038 : 0.031));
  const labelSize = Math.max(10, R * 0.0165);
  const maxW = W * (portrait ? 0.84 : 0.76);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, -apple-system, Roboto, sans-serif`;
  const lines = wrapLines(ctx, scene.description, maxW, 4);
  const lineH = fontSize * 1.34;
  const labelH = labelSize * 2.5;
  const padX = fontSize * 1.05;
  const padY = fontSize * 0.8;
  const textBlockH = lines.length * lineH;
  const boxH = textBlockH + labelH + padY * 2;
  const bar = plan.style === 'cinematic' || plan.style === 'noir' ? Math.round(R * 0.052) : 0;
  const bottom = H - bar - Math.max(R * 0.035, paddingBottom(H, R));
  const boxW = Math.min(W * 0.92, maxW + padX * 2);
  const boxX = (W - boxW) / 2;
  const boxY = bottom - boxH;

  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(9,9,12,0.58)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, R * 0.022);
  ctx.fill();

  const seconds = Math.round(end - start);
  const label = `SHOT ${String(idx + 1).padStart(2, '0')}  ·  ${seconds} SEC`;
  ctx.font = `700 ${labelSize}px "Segoe UI", system-ui, sans-serif`;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${(labelSize * 0.22).toFixed(2)}px`;
  ctx.fillStyle = 'rgba(255,194,107,0.95)';
  ctx.fillText(label, W / 2, boxY + padY + labelSize * 0.6);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';

  ctx.font = `600 ${fontSize}px "Segoe UI", system-ui, -apple-system, Roboto, sans-serif`;
  ctx.fillStyle = '#fff8ec';
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, boxY + padY + labelH + i * lineH + lineH / 2 - fontSize * 0.08, maxW);
  });
  ctx.restore();
}

function paddingBottom(H: number, R: number): number {
  return H > R ? R * 0.06 : 0;
}

function drawEndFades(ctx: CanvasRenderingContext2D, plan: VideoPlan, t: number): void {
  const { width: W, height: H } = plan;
  const fadeIn = 1 - smoothstep(0, 0.36, t);
  const fadeOut = smoothstep(plan.duration - 0.55, plan.duration - 0.02, t);
  const alpha = Math.max(fadeIn, fadeOut);
  if (alpha > 0.002) {
    ctx.fillStyle = rgba('#050506', alpha);
    ctx.fillRect(0, 0, W, H);
  }
  if (plan.style === 'cinematic' || plan.style === 'noir') {
    const bar = Math.round(Math.min(W, H) * 0.052);
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, W, bar);
    ctx.fillRect(0, H - bar, W, bar);
  }
}

export function renderFrame(ctx: CanvasRenderingContext2D, compiled: CompiledPlan, globalT: number): void {
  const plan = compiled.plan;
  const { width: W, height: H } = plan;
  const t = clamp(globalT, 0, plan.duration);
  drawToContext(ctx, compiled, t);
}

export function drawToContext(ctx: CanvasRenderingContext2D, compiled: CompiledPlan, t: number): void {
  const plan = compiled.plan;
  const { width: W, height: H } = plan;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  const active = activeScenes(plan, t);
  drawSceneTo(ctx, compiled, active[0].index, t);
  if (active.length > 1) {
    const buf = getBuffer(W, H);
    buf.ctx.save();
    buf.ctx.setTransform(1, 0, 0, 1, 0, 0);
    buf.ctx.globalAlpha = 1;
    buf.ctx.globalCompositeOperation = 'source-over';
    buf.ctx.clearRect(0, 0, W, H);
    buf.ctx.restore();
    drawSceneTo(buf.ctx, compiled, active[1].index, t);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = active[1].alpha;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(buf.canvas, 0, 0);
    ctx.restore();
  }

  const activeIdx = active[active.length - 1].index;
  const pal = plan.scenes[activeIdx].palette;
  drawStyleWashes(ctx, plan, pal, t);
  drawTitle(ctx, compiled, t);
  drawTexture(ctx, plan, t);
  drawVignette(ctx, plan);
  drawStoryCaptions(ctx, compiled, t);
  drawEndFades(ctx, plan, t);
  ctx.restore();
}

/** Renders a still with no title or fade, for small UI previews. */
export function isLightPalette(pal: { skyTop: string }): boolean {
  const hex = pal.skyTop.replace('#', '');
  const n = parseInt(hex, 16);
  const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return l > 0.55;
}
