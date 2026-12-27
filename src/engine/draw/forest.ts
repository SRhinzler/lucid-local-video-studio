import { mix, rgba } from '../color';
import { pick, randRange } from '../random';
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

export function compileForest(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const area = Math.min(1.45, Math.max(0.75, (W * H) / (1280 * 720)));
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const snowing = mods.has('snow');
  const autumn = mods.has('autumn');
  const hBoost = portrait ? 1.23 : 1;
  const widthFactor = Math.max(0.8, (W / R + 0.2) / 1.2);

  const baseColors = [
    mix(pal.far, pal.skyBottom, 0.3),
    mix(pal.far, pal.mid, 0.38),
    mix(pal.mid, pal.near, 0.36),
    mix(pal.near, '#000000', 0.18),
  ];
  const rowColors = baseColors.map((c, k) => {
    let out = c;
    if (autumn && k <= 2) out = mix(out, k === 0 ? pal.accent2 : pal.glow, k === 0 ? 0.26 : k === 1 ? 0.16 : 0.1);
    if (snowing && k <= 2) out = mix(out, pal.light, 0.16 - k * 0.035);
    return out;
  });

  const rowSpecs = [
    { base: 0.69, count: 44, minH: 0.14, maxH: 0.22, minW: 0.1, maxW: 0.15, tiers: 3 },
    { base: 0.765, count: 28, minH: 0.23, maxH: 0.33, minW: 0.15, maxW: 0.22, tiers: 4 },
    { base: 0.86, count: 16, minH: 0.34, maxH: 0.47, minW: 0.22, maxW: 0.32, tiers: 4 },
    { base: 1.02, count: 5, minH: 0.52, maxH: 0.68, minW: 0.34, maxW: 0.48, tiers: 5 },
  ];
  const rows: any[] = rowSpecs.map((rs, k) => {
    const trees: any[] = [];
    const count = Math.max(3, Math.round(rs.count * widthFactor));
    for (let i = 0; i < count; i++) {
      trees.push({
        x: -W * 0.1 + ((i + randRange(rng, 0.1, 0.9)) / count) * W * 1.2,
        baseY: H * rs.base + randRange(rng, -0.008, 0.018) * H,
        h: R * randRange(rng, rs.minH, rs.maxH) * hBoost,
        w: R * randRange(rng, rs.minW, rs.maxW) * (portrait ? 1.05 : 1),
        tiers: rs.tiers,
      });
    }
    // Push a couple of hero trees forward in the near rows.
    if (k === 3) {
      trees.push({ x: W * randRange(rng, 0.02, 0.14), baseY: H * 1.05, h: R * 0.72 * hBoost, w: R * 0.52, tiers: 5 });
      trees.push({ x: W * randRange(rng, 0.86, 0.98), baseY: H * 1.05, h: R * 0.68 * hBoost, w: R * 0.48, tiers: 5 });
    }
    return { trees, color: rowColors[k], base: H * rs.base };
  });

  const sunX = W * randRange(rng, 0.28, 0.7);
  const sunY = H * randRange(rng, 0.24, 0.32);
  const sunR = R * randRange(rng, 0.06, 0.075);

  const clouds: any[] = [];
  for (let i = 0; i < 4; i++) {
    const c = makeCloud(rng, rng() * W * 1.1, H * randRange(rng, 0.08, 0.25), R * randRange(rng, 0.045, 0.075), 5);
    c.alpha = randRange(rng, 0.35, 0.6);
    clouds.push(c);
  }
  const stars = makeStars(rng, W, H, Math.round(220 * area), 0.55, [pal.star, pal.light, pal.accent2]);

  const rays: any[] = [];
  for (let i = 0; i < 6; i++) {
    rays.push({
      x: sunX + (i - 2.5) * R * 0.11 + randRange(rng, -20, 20),
      w: R * randRange(rng, 0.018, 0.05),
      slant: W * randRange(rng, 0.05, 0.19),
      phase: rng() * TAU,
      speed: randRange(rng, 0.18, 0.4),
      alpha: randRange(rng, 0.07, 0.15),
    });
  }

  const fireflies: any[] = [];
  const showFireflies = mods.has('fireflies') || spec.time === 'night';
  for (let i = 0; i < 30; i++) {
    fireflies.push({
      x: rng() * W,
      y: H * randRange(rng, 0.46, 0.92),
      r: R * randRange(rng, 0.0045, 0.009),
      phase: rng() * TAU,
      speed: randRange(rng, 0.35, 0.8),
      drift: R * randRange(rng, 0.025, 0.07),
      color: pick(rng, [pal.accent, pal.accent2, '#fff2a8', '#d7ff8f']),
    });
  }

  const blades: any[] = [];
  for (let i = 0; i < 34; i++) {
    blades.push({
      x: rng() * W * 1.04,
      baseY: H * randRange(rng, 0.93, 1.01),
      h: R * randRange(rng, 0.02, 0.06),
      phase: rng() * TAU,
      sway: R * randRange(rng, 0.008, 0.02),
      color: mix(pal.near, '#000000', 0.25),
    });
  }

  const rain = makeRain(rng, W, H, storm ? 220 : 130);
  const snow = makeSnow(rng, W, H, 170);
  const petalColors = autumn ? [pal.accent, '#ff9a3d', pal.accent2, pal.glow] : [pal.accent2, pal.accent, pal.light, '#ffd8e6'];
  const petals = makePetals(rng, W, H, 38, petalColors);
  const birds = makeBirds(rng, W, H, 3, H * 0.2, H * 0.34, R * 0.01, 1);

  return {
    rows,
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: rng() > 0.4,
    clouds,
    stars,
    rays,
    fireflies,
    showFireflies,
    blades,
    rain,
    snow,
    petals,
    birds,
    storm,
    fog: mods.has('fog'),
    showStars: isMoon || mods.has('stars'),
    lightColor: mix(pal.sun, pal.glow, 0.4),
  };
}

function drawSun(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const { sunX, sunY, sunR, isMoon } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * 9, pal.sunGlow, data.storm ? 0.25 : 0.46);
  ctx.restore();
  if (isMoon) {
    const g = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.25, sunR * 0.05, sunX, sunY, sunR * 0.82);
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
      ctx.arc(sunX + sunR * 0.35, sunY - sunR * 0.12, sunR * 0.74, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    g.addColorStop(0, mix(pal.sun, '#ffffff', 0.55));
    g.addColorStop(0.62, pal.sun);
    g.addColorStop(1, pal.sunGlow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawRays(ctx: CanvasRenderingContext2D, data: any, t: number, W: number, H: number, strength: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const ray of data.rays) {
    const flicker = 0.7 + 0.3 * Math.sin(t * ray.speed + ray.phase);
    const alpha = ray.alpha * strength * flicker;
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.93);
    g.addColorStop(0, rgba(data.lightColor, alpha));
    g.addColorStop(0.55, rgba(data.lightColor, alpha * 0.42));
    g.addColorStop(1, rgba(data.lightColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ray.x - ray.w, -H * 0.05);
    ctx.lineTo(ray.x + ray.w, -H * 0.05);
    ctx.lineTo(ray.x + ray.slant + ray.w * 2.5, H * 0.95);
    ctx.lineTo(ray.x + ray.slant - ray.w * 2.5, H * 0.95);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawForest(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.45, pal.skyMid],
    [0.86, mix(pal.skyBottom, pal.glow, 0.24)],
    [1, pal.skyBottom],
  ]);

  if (data.showStars) drawStars(ctx, data.stars, t, data.storm ? 0.35 : 0.8);
  drawSun(ctx, data, t, R, pal);
  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.15), pal.cloudHi, {
    alpha: data.storm ? 0.85 : 0.65,
    hiAlpha: data.storm ? 0.08 : 0.25,
    baseline: 'screen',
  });

  // Distant warm lifting light at the horizon.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, W * (0.38 + 0.25 * Math.sin(cs.spec.seed % 100)), H * 0.63, R * 0.5, data.lightColor, 0.2);
  ctx.restore();

  if (!data.storm) drawRays(ctx, data, t, W, H, 1);
  drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.25), 0.65);

  // Rows 0-2: far to mid forest.
  for (let k = 0; k < 3; k++) {
    const row = data.rows[k];
    for (const tree of row.trees) {
      const sway = Math.sin(t * 0.45 + tree.x * 0.01 + k) * tree.w * 0.012;
      drawPine(ctx, tree.x + sway, tree.baseY, tree.h, tree.w, row.color, tree.tiers);
    }
    // Mist between layers.
    const topY = row.base - R * (0.2 - k * 0.035);
    softBand(ctx, -W * 0.15, topY, W * 1.3, H * 0.32, mix(pal.glow, pal.skyBottom, 0.35), (data.fog ? 0.23 : 0.11) + k * 0.025);
    // A second, drifting fog layer.
    const drift = Math.sin(t * 0.16 + k * 1.2) * W * 0.03;
    softBand(ctx, -W * 0.15 + drift, row.base - R * 0.2, W * 1.3, R * 0.24, pal.light, data.fog ? 0.1 : 0.045);
  }

  // Forest floor.
  const floorPts: { x: number; y: number }[] = [];
  const N = 26;
  for (let i = 0; i <= N; i++) {
    const x = -W * 0.15 + (W * 1.3 * i) / N;
    const y = H * 0.905 + Math.sin(x * 0.006 + 1.3) * R * 0.022 + Math.sin(x * 0.013 + 0.4) * R * 0.01;
    floorPts.push({ x, y });
  }
  const ground = ctx.createLinearGradient(0, H * 0.86, 0, H * 1.05);
  ground.addColorStop(0, mix(pal.near, pal.mid, 0.22));
  ground.addColorStop(1, mix(pal.near, '#000000', 0.25));
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(-W * 0.15, H * 1.25);
  for (const q of floorPts) ctx.lineTo(q.x, q.y);
  ctx.lineTo(W * 1.15, H * 1.25);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(pal.glow, 0.12);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  floorPts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
  ctx.stroke();

  // Near row.
  const nearRow = data.rows[3];
  for (const tree of nearRow.trees) {
    drawPine(ctx, tree.x, tree.baseY, tree.h, tree.w, nearRow.color, tree.tiers);
  }

  // Swaying grass blades along the floor.
  ctx.save();
  ctx.lineCap = 'round';
  for (const b of data.blades) {
    const sway = Math.sin(t * 1.25 + b.phase) * b.sway;
    ctx.strokeStyle = rgba(b.color, 0.9);
    ctx.lineWidth = Math.max(1.4, R * 0.0035);
    ctx.beginPath();
    ctx.moveTo(b.x, b.baseY);
    ctx.quadraticCurveTo(b.x + sway * 0.4, b.baseY - b.h * 0.55, b.x + sway, b.baseY - b.h);
    ctx.stroke();
  }
  ctx.restore();

  // Atmospheric rays spilling over the trunks.
  if (!data.storm) drawRays(ctx, data, t, W, H, 0.38);

  // Fireflies.
  if (data.showFireflies) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of data.fireflies) {
      const fx = f.x + Math.sin(t * f.speed + f.phase) * f.drift;
      const fy = f.y + Math.cos(t * f.speed * 0.7 + f.phase * 1.3) * f.drift * 0.38;
      const pulse = Math.sin(t * f.speed * 2.2 + f.phase);
      const a = Math.max(0, 0.25 + 0.75 * pulse);
      if (a < 0.05) continue;
      ctx.globalAlpha = a;
      drawGlow(ctx, fx, fy, f.r * 6.5, f.color, 0.75);
      ctx.fillStyle = mix(f.color, '#ffffff', 0.35);
      ctx.beginPath();
      ctx.arc(fx, fy, f.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  if (mods.has('fog')) {
    softBand(ctx, -W * 0.15, H * 0.5, W * 1.3, H * 0.28, pal.light, 0.18);
    softBand(ctx, -W * 0.15, H * 0.68, W * 1.3, H * 0.22, mix(pal.glow, pal.cloud, 0.3), 0.2);
  }

  if (mods.has('rain')) drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), data.storm ? 0.95 : 0.75);
  if (mods.has('snow')) drawSnow(ctx, data.snow, t, W, H, mix(pal.light, '#ffffff', 0.4), 0.95);
  if (mods.has('petals')) drawPetals(ctx, data.petals, t, W, H, 0.85);
}
