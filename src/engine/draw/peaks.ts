import { mix, rgba } from '../color';
import { clamp, fbm1, pick, randRange } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import {
  TAU,
  drawBirds,
  drawClouds,
  drawGlow,
  drawPetals,
  drawPine,
  drawRain,
  drawSnow,
  drawStars,
  fillSky,
  makeBirds,
  makeCloud,
  makePetals,
  makeRain,
  makeSnow,
  makeStars,
  softBand,
} from './helpers';

interface Ridge {
  pts: { x: number; y: number }[];
  baseLine: number;
  height: number;
  color: string;
  snowLine: number;
  snow: boolean;
}

function buildRidge(
  W: number,
  H: number,
  baseLine: number,
  height: number,
  seed: number,
  freq: number,
  color: string,
): Ridge {
  const N = 96;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const x = -W * 0.15 + W * 1.3 * f;
    const n = fbm1(f * freq + (seed % 97) * 0.31, seed, 5, 2.07, 0.52);
    const shape = clamp((n - 0.24) / 0.68, 0, 1);
    const y = baseLine - height * (0.16 + 0.84 * Math.pow(shape, 1.12));
    pts.push({ x, y });
  }
  return { pts, baseLine, height, color, snowLine: 0, snow: false };
}

function ridgePath(ctx: CanvasRenderingContext2D, ridge: Ridge, H: number): void {
  ctx.beginPath();
  ctx.moveTo(ridge.pts[0].x, ridge.pts[0].y);
  for (let i = 1; i < ridge.pts.length; i++) ctx.lineTo(ridge.pts[i].x, ridge.pts[i].y);
  ctx.lineTo(ridge.pts[ridge.pts.length - 1].x, H * 1.25);
  ctx.lineTo(ridge.pts[0].x, H * 1.25);
  ctx.closePath();
}

export function compilePeaks(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const area = Math.min(1.45, Math.max(0.75, (W * H) / (1280 * 720)));
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const heightBoost = portrait ? 1.06 : 1;

  const colors = [
    mix(pal.far, pal.glow, 0.26),
    pal.far,
    mix(pal.far, pal.mid, 0.62),
    pal.mid,
    mix(pal.mid, pal.near, 0.62),
  ];
  const ridges: Ridge[] = [];
  for (let k = 0; k < 5; k++) {
    const baseLine = H * (0.765 + k * 0.047);
    const height = R * (0.3 - k * 0.038) * heightBoost;
    const ridge = buildRidge(W, H, baseLine, height, Math.floor(rng() * 1e6), randRange(rng, 2.1, 3.4) * (1 + k * 0.08), colors[k]);
    ridge.snow = k <= 2 || (mods.has('snow') && k === 3);
    ridge.snowLine = baseLine - height * (mods.has('snow') ? 0.3 - k * 0.02 : 0.46 - k * 0.03);
    ridges.push(ridge);
  }

  const seed = Math.floor(rng() * 1e6);
  const sunX = W * (mods.has('volcano') ? 0.34 : randRange(rng, 0.56, 0.72));
  const sunY = H * randRange(rng, 0.3, 0.38);
  const sunR = R * randRange(rng, 0.068, 0.09);

  const clouds: any[] = [];
  const cloudCount = storm ? 6 : 5;
  for (let i = 0; i < cloudCount; i++) {
    const c = makeCloud(rng, rng() * W * 1.15, H * randRange(rng, 0.08, 0.28), R * randRange(rng, 0.05, 0.09), 6);
    c.alpha = storm ? randRange(rng, 0.7, 0.95) : randRange(rng, 0.4, 0.72);
    clouds.push(c);
  }
  const stars = makeStars(rng, W, H, Math.round(280 * area), 0.68, [pal.star, pal.light, pal.accent2]);
  const birds = makeBirds(rng, W, H, 5, H * 0.22, H * 0.4, R * 0.011, 1);
  const rain = makeRain(rng, W, H, 150);
  const snow = makeSnow(rng, W, H, 150);
  const petals = makePetals(rng, W, H, 30, [pal.accent2, pal.accent, pal.light]);

  const foregroundPines: any[] = [];
  for (let i = 0; i < 6; i++) {
    const left = i < 3;
    foregroundPines.push({
      x: left ? W * randRange(rng, 0.03, 0.17) : W * randRange(rng, 0.83, 0.97),
      baseY: H * randRange(rng, 0.94, 1.03),
      h: R * randRange(rng, 0.07, 0.12),
      w: R * randRange(rng, 0.035, 0.055),
      color: mix(pal.near, '#000000', 0.2),
    });
  }

  // Highest point of the second ridge is a natural volcano cone.
  let volcanoPeak: { x: number; y: number } | null = null;
  if (mods.has('volcano')) {
    let best = ridges[1].pts[0];
    for (const q of ridges[1].pts) if (q.y < best.y) best = q;
    volcanoPeak = { x: best.x, y: best.y };
  }

  const aurora: any[] = [];
  if (mods.has('aurora')) {
    for (let i = 0; i < 3; i++) {
      aurora.push({
        yBase: H * (0.14 + i * 0.085),
        amp: R * randRange(rng, 0.025, 0.045),
        thickness: R * randRange(rng, 0.08, 0.13),
        phase: rng() * TAU,
        speed: randRange(rng, 0.22, 0.4),
        color: pick(rng, [mix(pal.accent2, '#55ffb6', 0.5), pal.accent2, pal.accent]),
        alpha: randRange(rng, 0.15, 0.28),
      });
    }
  }

  return {
    ridges,
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: seed % 2 === 0,
    clouds,
    stars,
    birds,
    rain,
    snow,
    petals,
    foregroundPines,
    volcanoPeak,
    aurora,
    storm,
    showStars: isMoon || mods.has('stars'),
    hy: H * 0.78,
  };
}

function drawCelestial(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const { sunX, sunY, sunR, isMoon } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * 9, pal.sunGlow, data.storm ? 0.28 : 0.48);
  ctx.restore();

  if (isMoon) {
    const g = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.25, sunR * 0.05, sunX, sunY, sunR * 0.85);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.65, mix(pal.light, pal.sunGlow, 0.3));
    g.addColorStop(1, mix(pal.sun, pal.skyMid, 0.4));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.8, 0, TAU);
    ctx.fill();
    if (data.moonCrescent) {
      ctx.fillStyle = rgba(mix(pal.skyTop, pal.skyMid, 0.55), 0.95);
      ctx.beginPath();
      ctx.arc(sunX + sunR * 0.36, sunY - sunR * 0.12, sunR * 0.74, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    g.addColorStop(0, mix(pal.sun, '#ffffff', 0.55));
    g.addColorStop(0.6, pal.sun);
    g.addColorStop(1, pal.sunGlow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawAurora(ctx: CanvasRenderingContext2D, data: any, t: number, W: number, pal: any): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const c of data.aurora) {
    const N = 40;
    const top: { x: number; y: number }[] = [];
    const bot: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const x = -W * 0.1 + (W * 1.2 * i) / N;
      const y = c.yBase + Math.sin(x * 0.006 + t * c.speed + c.phase) * c.amp;
      const thick = c.thickness * (0.6 + 0.4 * Math.sin(x * 0.011 + c.phase + t * 0.3));
      top.push({ x, y });
      bot.push({ x, y: y + thick });
    }
    const g = ctx.createLinearGradient(0, c.yBase - c.amp, 0, c.yBase + c.amp + c.thickness);
    g.addColorStop(0, rgba(c.color, 0.02));
    g.addColorStop(0.45, rgba(c.color, c.alpha * 0.5));
    g.addColorStop(0.85, rgba(c.color, c.alpha));
    g.addColorStop(1, rgba(c.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    for (let i = 1; i <= N; i++) ctx.lineTo(top[i].x, top[i].y);
    for (let i = N; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSmoke(ctx: CanvasRenderingContext2D, data: any, t: number, H: number, R: number, pal: any): void {
  const v = data.volcanoPeak;
  if (!v) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, v.x, v.y + R * 0.02, R * 0.28, '#ff7a3c', 0.4 + 0.08 * Math.sin(t * 3));
  ctx.restore();
  ctx.save();
  for (let i = 0; i < 8; i++) {
    const q = ((i / 8 + t * 0.035) % 1 + 1) % 1;
    const sx = v.x + Math.sin(i * 2.1 + t * 0.3) * R * (0.02 + q * 0.07) + q * R * 0.12;
    const sy = v.y - R * 0.02 - q * R * 0.32;
    const r = R * (0.025 + q * 0.055);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, rgba(mix(pal.cloud, pal.near, 0.35), 0.34 * (1 - q)));
    g.addColorStop(1, rgba(pal.cloud, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawLava(ctx: CanvasRenderingContext2D, data: any, t: number, W: number, H: number, R: number, pal: any): void {
  const v = data.volcanoPeak;
  if (!v) return;
  const ridge = data.ridges[1] as Ridge;
  ctx.save();
  ridgePath(ctx, ridge, H);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const pulse = 0.75 + 0.25 * Math.sin(t * 2.8);
  for (let j = -1; j <= 1; j++) {
    const g = ctx.createLinearGradient(v.x, v.y, v.x + j * R * 0.11, v.y + R * 0.15);
    g.addColorStop(0, rgba('#ffe0a0', 0.95 * pulse));
    g.addColorStop(0.35, rgba('#ff8a3d', 0.8 * pulse));
    g.addColorStop(1, rgba('#ff3d2e', 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = R * (0.012 - Math.abs(j) * 0.003);
    ctx.beginPath();
    ctx.moveTo(v.x, v.y + 2);
    ctx.bezierCurveTo(v.x + j * R * 0.025, v.y + R * 0.05, v.x + j * R * 0.045, v.y + R * 0.06, v.x + j * R * 0.1, v.y + R * 0.13);
    ctx.stroke();
  }
  // Crater glow.
  drawGlow(ctx, v.x, v.y + R * 0.01, R * 0.07, '#ffcf80', 0.85 * pulse);
  ctx.restore();
}

export function drawPeaks(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.46, pal.skyMid],
    [0.86, mix(pal.skyBottom, pal.glow, 0.2)],
    [1, mix(pal.skyBottom, pal.glow, 0.28)],
  ]);

  if (data.showStars) drawStars(ctx, data.stars, t, data.storm ? 0.4 : 0.85);
  if (data.aurora.length > 0) drawAurora(ctx, data, t, W, pal);

  drawCelestial(ctx, data, t, R, pal);

  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.2), pal.cloudHi, {
    alpha: data.storm ? 0.9 : 0.75,
    hiAlpha: data.storm ? 0.08 : 0.28,
    baseline: 'screen',
  });

  drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.3), 0.7);

  if (data.volcanoPeak) drawSmoke(ctx, data, t, H, R, pal);

  // Mountain layers, far to near.
  data.ridges.forEach((ridge: Ridge, k: number) => {
    if (data.volcanoPeak && k === 2) drawLava(ctx, data, t, W, H, R, pal);

    ctx.save();
    ridgePath(ctx, ridge, H);
    const g = ctx.createLinearGradient(0, ridge.baseLine - ridge.height, 0, ridge.baseLine + R * 0.1);
    g.addColorStop(0, mix(ridge.color, pal.cloudHi, 0.07));
    g.addColorStop(0.55, ridge.color);
    g.addColorStop(1, mix(ridge.color, pal.near, 0.45));
    ctx.fillStyle = g;
    ctx.fill();

    if (ridge.snow) {
      ctx.clip();
      const sg = ctx.createLinearGradient(0, ridge.baseLine - ridge.height, 0, ridge.snowLine);
      sg.addColorStop(0, rgba(mix(pal.light, '#ffffff', 0.55), 0.95));
      sg.addColorStop(0.65, rgba(mix(pal.light, pal.glow, 0.25), 0.72));
      sg.addColorStop(1, rgba(pal.light, 0));
      ctx.fillStyle = sg;
      ctx.fillRect(ridge.pts[0].x, ridge.baseLine - ridge.height - R * 0.05, W * 1.3, ridge.snowLine - (ridge.baseLine - ridge.height) + R * 0.05);
    }
    ctx.restore();

    // Crest accent.
    ctx.save();
    ctx.strokeStyle = rgba(mix(pal.glow, pal.light, 0.35), 0.14 + 0.05 * Math.sin(t * 0.6 + k));
    ctx.lineWidth = Math.max(1.2, R * 0.0028);
    ctx.beginPath();
    ridge.pts.forEach((q: { x: number; y: number }, i: number) => {
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.stroke();
    ctx.restore();

    // Valley haze between layers.
    const topY = ridge.baseLine - ridge.height * 0.52;
    softBand(ctx, -W * 0.15, topY, W * 1.3, ridge.height * 0.95, mix(pal.glow, pal.far, 0.25), 0.16 + k * 0.015);
  });

  // Foreground pines for scale.
  for (const pine of data.foregroundPines) {
    drawPine(ctx, pine.x, pine.baseY, pine.h, pine.w, pine.color, 4);
  }

  if (mods.has('fog')) {
    softBand(ctx, -W * 0.15, H * 0.55, W * 1.3, H * 0.28, pal.glow, 0.3);
    softBand(ctx, -W * 0.15, H * 0.72, W * 1.3, H * 0.2, pal.glow, 0.2);
  }

  if (mods.has('rain')) drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), 0.8);
  if (mods.has('snow')) drawSnow(ctx, data.snow, t, W, H, mix(pal.light, '#ffffff', 0.4), 0.95);
  if (mods.has('petals')) drawPetals(ctx, data.petals, t, W, H, 0.65);

  // Snow always gets a few drifting flakes, even without the keyword, when the peaks are snow-capped.
  if (!mods.has('snow') && mods.has('storm')) {
    drawSnow(ctx, data.snow, t, W, H, mix(pal.light, '#ffffff', 0.3), 0.6);
  }
}
