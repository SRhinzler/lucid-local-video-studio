import { mix, rgba } from '../color';
import { pick, randRange } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import {
  TAU,
  drawBirds,
  drawClouds,
  drawGlow,
  drawRain,
  drawSnow,
  drawStars,
  fillSky,
  makeBirds,
  makeCloud,
  makeRain,
  makeSnow,
  makeStars,
  softBand,
} from './helpers';

function duneY(data: any, k: number, x: number, t: number, R: number): number {
  const l = data.dunes[k];
  const xx = x + Math.sin(t * 0.1 + k * 1.3 + l.phase) * R * 0.02;
  return (
    l.baseY +
    Math.sin(xx * l.freq + l.phase + t * 0.08) * l.amp +
    Math.sin(xx * l.freq * 2.15 - l.phase * 0.6 + t * 0.05) * l.amp * 0.35
  );
}

export function compileDesert(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const area = Math.min(1.45, Math.max(0.78, (W * H) / (1280 * 720)));
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const snowing = mods.has('snow');
  const hy = H * (portrait ? 0.54 : 0.55);

  const sunX = W * (mods.has('pyramids') ? randRange(rng, 0.3, 0.4) : randRange(rng, 0.58, 0.72));
  const sunY = H * randRange(rng, 0.3, 0.38);
  const sunR = R * randRange(rng, 0.085, 0.118);

  const duneColors = [
    mix(pal.far, pal.glow, 0.38),
    mix(pal.far, pal.mid, 0.52),
    pal.mid,
    mix(pal.mid, pal.near, 0.52),
    pal.near,
  ].map((c) => (snowing ? mix(c, pal.light, 0.12) : c));
  const dunes: any[] = [];
  for (let k = 0; k < 5; k++) {
    dunes.push({
      baseY: hy + (H - hy) * (0.03 + k * 0.165),
      amp: R * (0.036 + k * 0.009),
      freq: 0.0042 * (1 + k * 0.15) * (portrait ? 1.22 : 1),
      phase: rng() * TAU,
      color: duneColors[k],
    });
  }

  const ripples: any[] = [];
  for (let i = 0; i < 34; i++) {
    const k = i < 14 ? 2 : i < 24 ? 3 : 4;
    ripples.push({
      k,
      x: randRange(rng, -0.05, 1.05) * W,
      len: R * randRange(rng, 0.045, 0.13) * (k === 4 ? 1.2 : 1),
      curve: R * randRange(rng, -0.012, 0.018),
      depth: randRange(rng, 0.22, 0.8),
      phase: rng() * TAU,
      alpha: randRange(rng, 0.1, 0.26) * (k === 2 ? 0.7 : 1),
      drift: R * randRange(rng, -0.004, 0.008),
    });
  }

  const clouds: any[] = [];
  for (let i = 0; i < (storm ? 6 : 4); i++) {
    const c = makeCloud(rng, rng() * W * 1.15, H * randRange(rng, 0.08, 0.28), R * randRange(rng, 0.055, 0.095), 6);
    c.alpha = storm ? randRange(rng, 0.65, 0.9) : randRange(rng, 0.24, 0.46);
    clouds.push(c);
  }
  const stars = makeStars(rng, W, H, Math.round(300 * area), 0.62, [pal.star, pal.light, pal.accent2]);

  const pyramids: any[] = [];
  if (mods.has('pyramids')) {
    pyramids.push(
      { x: W * 0.54, w: R * 0.3, h: R * 0.22, k: 1 },
      { x: W * 0.72, w: R * 0.2, h: R * 0.15, k: 1 },
      { x: W * 0.38, w: R * 0.16, h: R * 0.12, k: 1 },
    );
  }

  let oasis: any = null;
  if (mods.has('oasis')) {
    const ox = W * (portrait ? 0.34 : 0.25);
    oasis = {
      x: ox,
      pool: R * 0.16,
      palms: [
        { x: ox - R * 0.12, h: R * 0.25, phase: rng() * TAU, lean: R * 0.04 },
        { x: ox + R * 0.02, h: R * 0.31, phase: rng() * TAU, lean: -R * 0.035 },
        { x: ox + R * 0.13, h: R * 0.2, phase: rng() * TAU, lean: R * 0.05 },
      ],
    };
  }

  const rain = makeRain(rng, W, H, storm ? 190 : 110);
  const snow = makeSnow(rng, W, H, 150);
  const birds = makeBirds(rng, W, H, 4, H * 0.22, H * 0.4, R * 0.013, -1);
  const flashes: any[] = [];
  if (storm) {
    flashes.push({ at: randRange(rng, 0.3, 0.45), amp: 0.3 });
    flashes.push({ at: randRange(rng, 0.68, 0.86), amp: 0.38 });
  }

  return {
    hy,
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: rng() > 0.4,
    dunes,
    ripples,
    clouds,
    stars,
    pyramids,
    oasis,
    rain,
    snow,
    birds,
    flashes,
    storm,
    fog: mods.has('fog'),
    showStars: isMoon || mods.has('stars'),
    showBirds: mods.has('birds') || spec.time === 'day' || spec.time === 'dawn',
  };
}

function drawSun(ctx: CanvasRenderingContext2D, data: any, R: number, pal: any): void {
  const { sunX, sunY, sunR, isMoon } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * 8.5, pal.sunGlow, data.storm ? 0.24 : 0.46);
  ctx.restore();
  if (isMoon) {
    const g = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.25, sunR * 0.05, sunX, sunY, sunR * 0.82);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.65, mix(pal.light, pal.sunGlow, 0.3));
    g.addColorStop(1, mix(pal.sun, pal.skyMid, 0.42));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.78, 0, TAU);
    ctx.fill();
    if (data.moonCrescent) {
      ctx.fillStyle = rgba(mix(pal.skyTop, pal.skyMid, 0.55), 0.95);
      ctx.beginPath();
      ctx.arc(sunX + sunR * 0.36, sunY - sunR * 0.12, sunR * 0.72, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    g.addColorStop(0, mix(pal.sun, '#ffffff', 0.55));
    g.addColorStop(0.58, pal.sun);
    g.addColorStop(1, pal.sunGlow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawPyramid(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  w: number,
  h: number,
  pal: any,
  t: number,
  index: number,
): void {
  const lit = mix(pal.far, pal.glow, 0.5);
  const shade = mix(pal.far, pal.near, 0.55);
  const g = ctx.createLinearGradient(0, baseY - h, 0, baseY);
  g.addColorStop(0, mix(lit, pal.light, 0.2));
  g.addColorStop(1, shade);
  // Lit face.
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x - w * 0.5, baseY);
  ctx.lineTo(x + w * 0.06, baseY);
  ctx.closePath();
  ctx.fill();
  // Shaded face.
  ctx.fillStyle = rgba(mix(shade, pal.near, 0.35), 0.96);
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x + w * 0.06, baseY);
  ctx.lineTo(x + w * 0.5, baseY);
  ctx.closePath();
  ctx.fill();
  // Subtle sun-side edge highlight.
  ctx.strokeStyle = rgba(pal.glow, 0.3 + 0.08 * Math.sin(t * 0.7 + index));
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x - w * 0.5, baseY);
  ctx.stroke();
}

function drawPalm(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  h: number,
  lean: number,
  phase: number,
  t: number,
  color: string,
  R: number,
): void {
  const topX = x + lean + Math.sin(t * 0.45 + phase) * R * 0.012;
  const topY = baseY - h;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  // Trunk.
  ctx.lineWidth = R * 0.009;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.bezierCurveTo(x + lean * 0.1, baseY - h * 0.4, x + lean * 0.95, baseY - h * 0.7, topX, topY);
  ctx.stroke();
  // Fronds.
  ctx.lineWidth = R * 0.0052;
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI + (i / (fronds - 1)) * Math.PI + Math.sin(t * 0.7 + phase + i) * 0.035;
    const len = R * (0.075 + 0.02 * Math.abs(Math.sin(i * 1.7)));
    const droop = R * 0.055 + Math.abs(Math.cos(a)) * R * 0.02;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(a) * len * 0.65, topY + Math.sin(a) * len * 0.55 - R * 0.02, topX + Math.cos(a) * len, topY + Math.sin(a) * len * 0.3 + droop * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDesert(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.45, pal.skyMid],
    [0.84, mix(pal.skyBottom, pal.glow, 0.32)],
    [1, mix(pal.skyBottom, pal.glow, 0.4)],
  ]);

  if (data.showStars) drawStars(ctx, data.stars, t, data.storm ? 0.35 : 0.85);
  drawSun(ctx, data, R, pal);
  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.2), pal.cloudHi, {
    alpha: data.storm ? 0.9 : 0.62,
    hiAlpha: data.storm ? 0.08 : 0.25,
    baseline: 'screen',
  });

  if (data.showBirds) drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.3), 0.6);

  // Dune layers.
  data.dunes.forEach((layer: any, k: number) => {
    const pts: { x: number; y: number }[] = [];
    const N = 32;
    for (let i = 0; i <= N; i++) {
      const x = -W * 0.15 + (W * 1.3 * i) / N;
      pts.push({ x, y: duneY(data, k, x, t, R) });
    }
    const g = ctx.createLinearGradient(0, layer.baseY - layer.amp, 0, layer.baseY + R * 0.16);
    g.addColorStop(0, mix(layer.color, pal.glow, k < 2 ? 0.24 : 0.12));
    g.addColorStop(0.35, layer.color);
    g.addColorStop(1, mix(layer.color, pal.near, 0.42));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-W * 0.15, H * 1.25);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.lineTo(W * 1.15, H * 1.25);
    ctx.closePath();
    ctx.fill();

    // Lit crest line.
    ctx.strokeStyle = rgba(mix(pal.glow, pal.light, 0.35), 0.22 + 0.05 * Math.sin(t * 0.5 + k));
    ctx.lineWidth = Math.max(1.3, R * 0.0032);
    ctx.beginPath();
    pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.stroke();

    if (k === 1 && data.pyramids.length > 0) {
      data.pyramids
        .slice()
        .sort((a: any, b: any) => a.x - b.x)
        .forEach((py: any, i: number) => {
          const baseY = duneY(data, 1, py.x, t, R) - R * 0.004;
          drawPyramid(ctx, py.x, baseY, py.w, py.h, pal, t, i);
        });
    }

    if (k === 2 && data.oasis) {
      const ox = data.oasis.x;
      const oy = duneY(data, 2, ox, t, R) + R * 0.018;
      // Still pool with a reflection of the sky glow.
      ctx.save();
      const pg = ctx.createLinearGradient(0, oy - R * 0.02, 0, oy + R * 0.045);
      pg.addColorStop(0, mix(pal.base2, pal.glow, 0.5));
      pg.addColorStop(0.5, mix(pal.base, pal.accent2, 0.3));
      pg.addColorStop(1, mix(pal.base, pal.near, 0.5));
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(ox, oy, data.oasis.pool, R * 0.027, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(pal.glow, 0.35);
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(ox + Math.sin(t * 0.6 + i) * R * 0.01, oy - R * 0.012 + i * R * 0.011, data.oasis.pool * (0.5 - i * 0.1), R * 0.006, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      const palmColor = mix(pal.near, '#000000', 0.2);
      for (const palm of data.oasis.palms) {
        drawPalm(ctx, palm.x, oy - R * 0.004, palm.h, palm.lean, palm.phase, t, palmColor, R);
      }
    }

    // Warm haze collecting at each valley floor.
    if (k < 4) {
      softBand(ctx, -W * 0.15, layer.baseY - R * 0.025, W * 1.3, R * 0.09, mix(pal.glow, pal.skyBottom, 0.3), 0.08);
    }
  });

  // Wind ripples on the sand.
  ctx.save();
  ctx.lineCap = 'round';
  for (const rip of data.ripples) {
    const layer = data.dunes[rip.k];
    const xx = rip.x + Math.sin(t * 0.25 + rip.phase) * rip.drift;
    const yy = duneY(data, rip.k, xx, t, R) + layer.amp * (0.25 + rip.depth * 0.65);
    const alpha = rip.alpha * (0.7 + 0.3 * Math.sin(t * 0.9 + rip.phase));
    ctx.strokeStyle = rgba(mix(pal.light, pal.glow, 0.4), Math.max(0, alpha));
    ctx.lineWidth = Math.max(1, R * (rip.k === 4 ? 0.0032 : 0.0022));
    ctx.beginPath();
    ctx.moveTo(xx - rip.len / 2, yy);
    ctx.quadraticCurveTo(xx, yy - rip.curve, xx + rip.len / 2, yy + rip.curve * 0.25);
    ctx.stroke();
  }
  ctx.restore();

  if (data.fog) {
    softBand(ctx, -W * 0.15, data.hy - R * 0.06, W * 1.3, H * 0.24, pal.glow, 0.32);
    softBand(ctx, -W * 0.15, H * 0.62, W * 1.3, H * 0.2, mix(pal.glow, pal.far, 0.3), 0.2);
  }

  if (mods.has('rain')) drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), data.storm ? 0.95 : 0.75);
  if (mods.has('snow')) drawSnow(ctx, data.snow, t, W, H, mix(pal.light, '#ffffff', 0.4), 0.95);

  if (data.storm) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of data.flashes) {
      const q = Math.abs(p - f.at) / 0.045;
      if (q < 1) {
        ctx.fillStyle = rgba(pal.sun, f.amp * (1 - q));
        ctx.fillRect(-W * 0.15, -H * 0.15, W * 1.3, H * 1.3);
      }
    }
    ctx.restore();
  }
}
