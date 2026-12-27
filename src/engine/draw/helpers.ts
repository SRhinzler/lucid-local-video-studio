import { rgba } from '../color';
import { pick, randInt, randRange } from '../random';
import type { CompiledScene } from '../types';

export const TAU = Math.PI * 2;

export interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  color: string;
  bright: boolean;
}

export function makeStars(
  rng: () => number,
  W: number,
  H: number,
  count: number,
  maxYFrac: number,
  colors: string[],
): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const bright = rng() > 0.9;
    stars.push({
      x: rng() * W,
      y: Math.pow(rng(), 0.85) * H * maxYFrac,
      r: bright ? randRange(rng, 1.4, 2.2) : Math.pow(rng(), 2.4) * 1.25 + 0.35,
      phase: rng() * TAU,
      speed: randRange(rng, 0.5, 2.1),
      color: pick(rng, colors),
      bright,
    });
  }
  return stars;
}

export function drawStars(ctx: CanvasRenderingContext2D, stars: Star[], t: number, strength = 1): void {
  ctx.save();
  for (const s of stars) {
    const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
    const alpha = Math.min(1, (0.25 + 0.7 * twinkle) * strength);
    ctx.fillStyle = rgba(s.color, alpha);
    if (s.r < 0.85) {
      ctx.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    } else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
      if (s.bright) {
        ctx.strokeStyle = rgba(s.color, alpha * 0.45);
        ctx.lineWidth = 0.75;
        const l = s.r * 3.4;
        ctx.beginPath();
        ctx.moveTo(s.x - l, s.y);
        ctx.lineTo(s.x + l, s.y);
        ctx.moveTo(s.x, s.y - l);
        ctx.lineTo(s.x, s.y + l);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export interface CloudPuff {
  dx: number;
  dy: number;
  rx: number;
  ry: number;
}

export interface Cloud {
  x: number;
  y: number;
  speed: number;
  alpha: number;
  puffs: CloudPuff[];
}

export function makeCloud(rng: () => number, x: number, y: number, radius: number, puffs = 6): Cloud {
  const list: CloudPuff[] = [];
  for (let i = 0; i < puffs; i++) {
    const t = i / Math.max(1, puffs - 1);
    const dx = (t - 0.5) * radius * 3.1 + randRange(rng, -0.15, 0.15) * radius;
    const dy = randRange(rng, -0.28, 0.22) * radius + Math.abs(t - 0.5) * radius * 0.25;
    const rx = radius * (0.62 + 0.52 * Math.sin(Math.PI * (0.2 + 0.6 * rng())));
    const ry = rx * randRange(rng, 0.45, 0.7);
    list.push({ dx, dy, rx, ry });
  }
  return {
    x,
    y,
    speed: randRange(rng, 0.002, 0.006),
    alpha: randRange(rng, 0.55, 0.9),
    puffs: list,
  };
}

export function drawClouds(
  ctx: CanvasRenderingContext2D,
  clouds: Cloud[],
  t: number,
  W: number,
  color: string,
  hiColor: string,
  opts: { alpha?: number; hiAlpha?: number; baseline?: 'screen' | 'source-over' } = {},
): void {
  const baseA = opts.alpha ?? 0.6;
  const hiA = opts.hiAlpha ?? 0.16;
  ctx.save();
  if (opts.baseline) ctx.globalCompositeOperation = opts.baseline;
  for (const c of clouds) {
    let cx = c.x + t * c.speed * W;
    const span = W * 1.4;
    cx = ((((cx + W * 0.2) % span) + span) % span) - W * 0.2;
    for (const p of c.puffs) {
      const px = cx + p.dx;
      const py = c.y + p.dy;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.rx);
      g.addColorStop(0, rgba(color, c.alpha * baseA));
      g.addColorStop(0.52, rgba(color, c.alpha * baseA * 0.62));
      g.addColorStop(1, rgba(color, 0));
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(1, p.ry / p.rx);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.rx, 0, TAU);
      ctx.fill();
      ctx.restore();

      if (hiA > 0) {
        const hr = p.rx * 0.7;
        const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, hr);
        hg.addColorStop(0, rgba(hiColor, c.alpha * hiA));
        hg.addColorStop(1, rgba(hiColor, 0));
        ctx.save();
        ctx.translate(px + p.rx * 0.12, py + p.ry * 0.34);
        ctx.scale(1, 0.42);
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, hr, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

export interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

export function makeRain(rng: () => number, W: number, H: number, count: number): Drop[] {
  const drops: Drop[] = [];
  for (let i = 0; i < count; i++) {
    drops.push({
      x: rng() * W * 1.2 + W * 0.08,
      y: rng() * H * 1.2,
      len: H * randRange(rng, 0.03, 0.075),
      speed: H * randRange(rng, 1.35, 2.3),
      alpha: randRange(rng, 0.22, 0.62),
      width: randRange(rng, 0.7, 1.5),
    });
  }
  return drops;
}

export function drawRain(
  ctx: CanvasRenderingContext2D,
  drops: Drop[],
  t: number,
  W: number,
  H: number,
  color: string,
  strength = 1,
): void {
  const spanX = W * 1.2;
  const spanY = H * 1.2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (const d of drops) {
    const y = ((d.y + t * d.speed) % spanY) - H * 0.1;
    const x = ((d.x + t * d.speed * 0.2) % spanX) - W * 0.1;
    ctx.globalAlpha = Math.min(1, d.alpha * strength);
    ctx.lineWidth = d.width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - d.len * 0.2, y + d.len);
    ctx.stroke();
  }
  ctx.restore();
}

export interface Flake {
  x: number;
  y: number;
  size: number;
  speed: number;
  amp: number;
  phase: number;
  offset: number;
  alpha: number;
}

export function makeSnow(rng: () => number, W: number, H: number, count: number): Flake[] {
  const flakes: Flake[] = [];
  for (let i = 0; i < count; i++) {
    flakes.push({
      x: rng() * W * 1.2 + W * 0.08,
      y: rng() * H * 1.2,
      size: randRange(rng, 1.1, 4.2),
      speed: H * randRange(rng, 0.06, 0.19),
      amp: randRange(rng, 8, 34),
      phase: randRange(rng, 0.5, 1.8),
      offset: rng() * TAU,
      alpha: randRange(rng, 0.35, 0.9),
    });
  }
  return flakes;
}

export function drawSnow(
  ctx: CanvasRenderingContext2D,
  flakes: Flake[],
  t: number,
  W: number,
  H: number,
  color: string,
  strength = 1,
): void {
  const spanX = W * 1.2;
  const spanY = H * 1.2;
  ctx.save();
  ctx.fillStyle = color;
  for (const f of flakes) {
    const y = spanY - ((f.y + t * f.speed) % spanY) - H * 0.1;
    let x = f.x + Math.sin(t * f.phase + f.offset) * f.amp + t * f.speed * 0.3;
    x = ((((x - W * 0.1) % spanX) + spanX) % spanX) - W * 0.01;
    ctx.globalAlpha = Math.min(1, f.alpha * strength);
    ctx.beginPath();
    ctx.arc(x, y, f.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export interface Petal {
  x: number;
  y: number;
  size: number;
  speed: number;
  amp: number;
  phase: number;
  offset: number;
  spin: number;
  angle: number;
  color: string;
  alpha: number;
}

export function makePetals(
  rng: () => number,
  W: number,
  H: number,
  count: number,
  colors: string[],
): Petal[] {
  const petals: Petal[] = [];
  for (let i = 0; i < count; i++) {
    petals.push({
      x: rng() * W * 1.15,
      y: rng() * H * 1.15,
      size: randRange(rng, 2.5, 6.2),
      speed: H * randRange(rng, 0.035, 0.085),
      amp: randRange(rng, 14, 52),
      phase: randRange(rng, 0.5, 1.5),
      offset: rng() * TAU,
      spin: randRange(rng, 0.6, 2.2),
      angle: rng() * TAU,
      color: pick(rng, colors),
      alpha: randRange(rng, 0.45, 0.9),
    });
  }
  return petals;
}

export function drawPetals(
  ctx: CanvasRenderingContext2D,
  petals: Petal[],
  t: number,
  W: number,
  H: number,
  strength = 1,
): void {
  const spanX = W * 1.15;
  const spanY = H * 1.15;
  ctx.save();
  for (const p of petals) {
    const y = spanY - ((p.y + t * p.speed) % spanY) - H * 0.05;
    let x = p.x + Math.sin(t * p.phase + p.offset) * p.amp + t * p.speed * 1.4;
    x = ((((x + W * 0.05) % spanX) + spanX) % spanX) - W * 0.05;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.angle + t * p.spin);
    ctx.scale(1, 0.45 + 0.35 * Math.sin(t * p.spin + p.offset));
    ctx.fillStyle = rgba(p.color, p.alpha * strength);
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.65, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export interface Bird {
  x: number;
  y: number;
  scale: number;
  speed: number;
  phase: number;
  dir: number;
}

export function makeBirds(
  rng: () => number,
  W: number,
  H: number,
  count: number,
  yMin: number,
  yMax: number,
  scale: number,
  dir = 1,
): Bird[] {
  const birds: Bird[] = [];
  for (let i = 0; i < count; i++) {
    birds.push({
      x: (0.15 + 0.7 * rng()) * W,
      y: randRange(rng, yMin, yMax),
      scale: scale * randRange(rng, 0.65, 1.15),
      speed: dir * W * randRange(rng, 0.018, 0.035),
      phase: rng() * TAU,
      dir,
    });
  }
  return birds;
}

export function drawBirds(
  ctx: CanvasRenderingContext2D,
  birds: Bird[],
  t: number,
  W: number,
  H: number,
  color: string,
  strength = 0.8,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const b of birds) {
    let x = b.x + t * b.speed;
    const span = W * 1.4;
    x = ((((x + W * 0.2) % span) + span) % span) - W * 0.2;
    const y = b.y + Math.sin(t * 0.7 + b.phase) * H * 0.012;
    const flap = Math.sin(t * 6.5 + b.phase);
    const s = b.scale;
    ctx.globalAlpha = strength;
    ctx.lineWidth = Math.max(1, s * 0.13);
    ctx.beginPath();
    ctx.moveTo(x - s, y + flap * s * 0.38);
    ctx.quadraticCurveTo(x - s * 0.45, y - s * 0.42 - flap * s * 0.15, x, y);
    ctx.quadraticCurveTo(x + s * 0.45, y - s * 0.42 - flap * s * 0.15, x + s, y + flap * s * 0.38);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  inner = 0,
): void {
  const g = ctx.createRadialGradient(x, y, inner, x, y, radius);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.38, rgba(color, alpha * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}

export function fillSky(ctx: CanvasRenderingContext2D, cs: CompiledScene, stops?: [number, string][]): void {
  const { W, H, pal } = cs;
  const g = ctx.createLinearGradient(0, -H * 0.1, 0, H * 1.04);
  const list: [number, string][] = stops ?? [
    [0, pal.skyTop],
    [0.48, pal.skyMid],
    [1, pal.skyBottom],
  ];
  for (const [p, c] of list) g.addColorStop(p, c);
  ctx.fillStyle = g;
  ctx.fillRect(-W * 0.15, -H * 0.15, W * 1.3, H * 1.3);
}

export function drawPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  width: number,
  color: string,
  tiers = 4,
): void {
  ctx.fillStyle = color;
  // Trunk
  ctx.fillRect(x - width * 0.06, baseY - height * 0.22, width * 0.12, height * 0.24);
  // Zig-zag tiers
  ctx.beginPath();
  ctx.moveTo(x, baseY - height);
  for (let i = 0; i < tiers; i++) {
    const topY = baseY - height + (height * 0.78 * i) / tiers;
    const botY = baseY - height + (height * 0.78 * (i + 1)) / tiers + height * 0.055;
    const half = (width * 0.5 * (i + 1)) / tiers;
    ctx.lineTo(x + half, botY);
    ctx.lineTo(x + half * 0.58, botY - height * 0.035);
  }
  for (let i = tiers - 1; i >= 0; i--) {
    const topY = baseY - height + (height * 0.78 * i) / tiers;
    const botY = baseY - height + (height * 0.78 * (i + 1)) / tiers + height * 0.055;
    const half = (width * 0.5 * (i + 1)) / tiers;
    ctx.lineTo(x - half * 0.58, botY - height * 0.035);
    ctx.lineTo(x - half, botY);
  }
  ctx.closePath();
  ctx.fill();
}

export function trianglePath(ctx: CanvasRenderingContext2D, x: number, y: number, half: number, height: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - height);
  ctx.lineTo(x + half, y);
  ctx.lineTo(x - half, y);
  ctx.closePath();
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function modWrap(v: number, span: number): number {
  return ((v % span) + span) % span;
}

export function softBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  alpha: number,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.5, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

export function makeNoisePuffs(rng: () => number, n: number): CloudPuff[] {
  const puffs: CloudPuff[] = [];
  for (let i = 0; i < n; i++) puffs.push({ dx: 0, dy: 0, rx: 0, ry: 0 });
  return puffs;
}

export { randInt };
