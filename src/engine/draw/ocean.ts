import { mix, rgba } from '../color';
import { easeInOut } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import {
  TAU,
  clamp01,
  drawBirds,
  drawClouds,
  drawGlow,
  drawPetals,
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
import { pick, randRange } from '../random';

export function compileOcean(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const uw = mods.has('underwater');
  const hy = H * (portrait ? 0.53 : 0.56);
  const sunX = W * (0.64 + randRange(rng, -0.1, 0.07));
  const sunY = hy - R * randRange(rng, 0.085, 0.13);
  const sunR = R * randRange(rng, 0.066, 0.082);
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const cloudy = storm || mods.has('rain') || mods.has('fog');
  const area = Math.min(1.45, Math.max(0.75, (W * H) / (1280 * 720)));

  const clouds: any[] = [];
  const cloudCount = storm ? 7 : cloudy ? 6 : 5;
  for (let i = 0; i < cloudCount; i++) {
    const c = makeCloud(
      rng,
      rng() * W * 1.15,
      hy - H * randRange(rng, 0.07, 0.36),
      R * randRange(rng, storm ? 0.07 : 0.045, storm ? 0.12 : 0.085),
      storm ? 7 : 6,
    );
    c.alpha = storm ? randRange(rng, 0.75, 1) : c.alpha * 0.85;
    clouds.push(c);
  }
  const stormClouds: any[] = [];
  if (storm) {
    for (let i = 0; i < 4; i++) {
      const c = makeCloud(rng, rng() * W * 1.2, hy - H * randRange(rng, 0.2, 0.5), R * randRange(rng, 0.11, 0.17), 7);
      c.alpha = randRange(rng, 0.8, 1);
      c.speed = randRange(rng, 0.004, 0.011);
      stormClouds.push(c);
    }
  }

  const wavelets: any[] = [];
  const waveletCount = Math.round(52 * area);
  for (let i = 0; i < waveletCount; i++) {
    wavelets.push({
      d: Math.pow(rng(), 0.8),
      x: randRange(rng, -0.1, 1.12) * W,
      len: R * randRange(rng, 0.025, 0.095),
      curve: R * randRange(rng, -0.012, 0.012),
      phase: rng() * TAU,
      speed: randRange(rng, 0.5, 1.3),
      drift: R * randRange(rng, -0.014, 0.014),
      alpha: randRange(rng, 0.1, 0.3),
      width: randRange(rng, 0.9, 1.8),
    });
  }
  const whitecaps: any[] = [];
  for (let i = 0; i < (storm ? 22 : 10); i++) {
    whitecaps.push({
      x: rng() * W * 1.1,
      d: randRange(rng, 0.08, 0.8),
      size: R * randRange(rng, 0.012, 0.03),
      phase: rng() * TAU,
      drift: R * randRange(rng, -0.006, 0.018),
      alpha: randRange(rng, 0.18, 0.42),
    });
  }

  let lighthouse: any = null;
  if (mods.has('lighthouse') && !uw) {
    const side = rng() > 0.45 ? -1 : 1;
    const baseX = side < 0 ? W * randRange(rng, 0.22, 0.28) : W * randRange(rng, 0.72, 0.78);
    const towerH = R * randRange(rng, 0.21, 0.25);
    const baseW = R * randRange(rng, 0.042, 0.05);
    const interior = -side;
    lighthouse = {
      side,
      interior,
      baseX,
      baseY: hy - R * 0.075,
      towerH,
      baseW,
      topW: baseW * 0.62,
      phase: rng() * TAU,
      edgeX: side < 0 ? -W * 0.15 : W * 1.15,
      innerX: baseX + interior * R * randRange(rng, 0.24, 0.32),
    };
  }

  let boat: any = null;
  if (mods.has('boat') && !uw) {
    boat = {
      x: W * (mods.has('lighthouse') ? 0.58 : randRange(rng, 0.25, 0.75)),
      phase: rng() * TAU,
      yFrac: randRange(rng, 0.14, 0.22),
    };
  }
  let whaleTail: any = null;
  if (mods.has('whale') && !uw) {
    whaleTail = {
      x: W * (mods.has('lighthouse') ? 0.55 : randRange(rng, 0.28, 0.72)),
      phase: rng() * TAU,
      yFrac: randRange(rng, 0.3, 0.4),
    };
  }

  const showStars = isMoon || mods.has('stars');
  const stars = makeStars(rng, W, H, Math.round(190 * area), 0.55, [pal.star, pal.light, pal.accent2]);
  const rain = makeRain(rng, W, H, storm ? 230 : cloudy ? 130 : 0);
  const snow = makeSnow(rng, W, H, 120);
  const flashes: any[] = [];
  if (storm) {
    flashes.push({ at: randRange(rng, 0.28, 0.42), amp: 0.34 });
    flashes.push({ at: randRange(rng, 0.66, 0.84), amp: 0.42 });
  }
  const birds = makeBirds(rng, W, H, 4, H * 0.2, H * 0.4, R * 0.012, 1);

  // ---- Underwater data ----
  const rays: any[] = [];
  for (let i = 0; i < 8; i++) {
    rays.push({
      x: (0.08 + 0.14 * i + randRange(rng, -0.03, 0.03)) * W,
      width: R * randRange(rng, 0.035, 0.085),
      lean: W * randRange(rng, 0.12, 0.3),
      phase: rng() * TAU,
      speed: randRange(rng, 0.25, 0.55),
      alpha: randRange(rng, 0.08, 0.17),
    });
  }
  const fish: any[] = [];
  const fishCount = Math.round(30 * area);
  for (let i = 0; i < fishCount; i++) {
    fish.push({
      dx: randRange(rng, -0.42, 0.42),
      dy: randRange(rng, -0.13, 0.13),
      size: R * randRange(rng, 0.009, 0.024),
      phase: rng() * TAU,
      color: pick(rng, [pal.near, mix(pal.near, pal.accent2, 0.25), mix(pal.base2, pal.near, 0.45)]),
      alpha: randRange(rng, 0.45, 0.8),
      row: rng() > 0.5 ? 1 : -1,
    });
  }
  const bubbles: any[] = [];
  for (let i = 0; i < 52; i++) {
    bubbles.push({
      x: rng() * W * 1.05,
      y: rng() * H,
      r: R * randRange(rng, 0.003, 0.012),
      speed: H * randRange(rng, 0.05, 0.13),
      phase: randRange(rng, 0.6, 1.8),
      offset: rng() * TAU,
      amp: R * randRange(rng, 0.01, 0.04),
      alpha: randRange(rng, 0.25, 0.65),
    });
  }
  const plankton: any[] = [];
  for (let i = 0; i < 42; i++) {
    plankton.push({
      x: rng() * W,
      y: rng() * H * 0.92,
      size: R * randRange(rng, 0.0015, 0.0045),
      phase: rng() * TAU,
      speed: randRange(rng, 0.3, 0.9),
      color: pick(rng, [pal.light, pal.glow, pal.accent2]),
    });
  }
  const seabedLayers: any[] = [
    { base: 0.8, amp: R * 0.028, freq: 0.0042, phase: rng() * TAU, color: mix(pal.base, '#020b16', 0.35) },
    { base: 0.87, amp: R * 0.035, freq: 0.0052, phase: rng() * TAU, color: mix(pal.near, pal.base, 0.35) },
    { base: 0.94, amp: R * 0.03, freq: 0.0065, phase: rng() * TAU, color: mix(pal.near, '#01060d', 0.35) },
  ];
  const plants: any[] = [];
  for (let i = 0; i < 20; i++) {
    plants.push({
      x: rng() * W * 1.04,
      baseFrac: randRange(rng, 0.86, 0.98),
      height: R * randRange(rng, 0.14, 0.36),
      width: R * randRange(rng, 0.006, 0.013),
      phase: rng() * TAU,
      sway: R * randRange(rng, 0.025, 0.07),
      lean: R * randRange(rng, -0.05, 0.05),
      color: pick(rng, [mix(pal.near, pal.accent2, 0.22), mix(pal.near, pal.accent, 0.22), mix(pal.base, pal.near, 0.35)]),
    });
  }
  const corals: any[] = [];
  const coralColors = [mix(pal.accent2, pal.near, 0.42), mix(pal.accent, pal.near, 0.48), mix(pal.base2, pal.near, 0.35)];
  for (let c = 0; c < 5; c++) {
    const cx = W * randRange(rng, 0.06, 0.94);
    const cy = H * randRange(rng, 0.9, 0.97);
    const size = R * randRange(rng, 0.045, 0.085);
    const branches: any[] = [];
    const grow = (x: number, y: number, angle: number, len: number, depth: number, width: number) => {
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      branches.push({ x1: x, y1: y, x2: nx, y2: ny, w: width });
      if (depth <= 0) return;
      grow(nx, ny, angle - randRange(rng, 0.35, 0.75), len * randRange(rng, 0.62, 0.8), depth - 1, width * 0.72);
      grow(nx, ny, angle + randRange(rng, 0.3, 0.7), len * randRange(rng, 0.6, 0.82), depth - 1, width * 0.72);
    };
    grow(cx, cy, -Math.PI / 2 + randRange(rng, -0.25, 0.25), size * 0.42, 3, size * 0.11);
    corals.push({ cx, cy, branches, color: coralColors[c % coralColors.length] });
  }
  const bigWhale = uw && mods.has('whale');

  return {
    H,
    uw,
    hy,
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: rng() > 0.35,
    storm,
    cloudy,
    clouds,
    stormClouds,
    stars,
    showStars,
    wavelets,
    whitecaps,
    lighthouse,
    boat,
    whaleTail,
    rain,
    snow,
    flashes,
    birds,
    rays,
    fish,
    bubbles,
    plankton,
    seabedLayers,
    plants,
    corals,
    bigWhale,
  };
}

function drawCelestial(ctx: CanvasRenderingContext2D, data: any, pal: any, R: number): void {
  const { sunX, sunY, sunR, isMoon, moonCrescent } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * (data.storm ? 6.5 : 8.5), pal.sunGlow, isMoon ? 0.34 : data.storm ? 0.35 : 0.52);
  ctx.restore();

  if (isMoon) {
    const g = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.25, sunR * 0.05, sunX, sunY, sunR);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.65, mix(pal.light, pal.sunGlow, 0.35));
    g.addColorStop(1, mix(pal.sun, pal.skyMid, 0.45));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 0.82, 0, TAU);
    ctx.fill();
    if (moonCrescent) {
      ctx.fillStyle = rgba(mix(pal.skyTop, pal.skyMid, 0.55), 0.95);
      ctx.beginPath();
      ctx.arc(sunX + sunR * 0.34, sunY - sunR * 0.12, sunR * 0.75, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    g.addColorStop(0, mix(pal.sun, '#ffffff', 0.5));
    g.addColorStop(0.62, pal.sun);
    g.addColorStop(1, pal.sunGlow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawLighthouseBeams(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const lh = data.lighthouse;
  const topY = lh.baseY - lh.towerH;
  const lx = lh.baseX;
  const ly = topY - R * 0.036;
  const angle = -0.22 + Math.sin(t * 0.55 + lh.phase) * 0.62;
  const len = R * 0.95;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const dir of [angle, angle + Math.PI]) {
    for (const [half, alpha] of [
      [0.09, 0.42],
      [0.036, 0.32],
    ] as [number, number][]) {
      const ex = lx + Math.cos(dir) * len;
      const ey = ly + Math.sin(dir) * len;
      const g = ctx.createLinearGradient(lx, ly, ex, ey);
      g.addColorStop(0, rgba(pal.sun, alpha));
      g.addColorStop(0.35, rgba(pal.sunGlow, alpha * 0.42));
      g.addColorStop(1, rgba(pal.sunGlow, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(dir - half) * len, ly + Math.sin(dir - half) * len);
      ctx.lineTo(lx + Math.cos(dir + half) * len, ly + Math.sin(dir + half) * len);
      ctx.closePath();
      ctx.fill();
    }
  }
  drawGlow(ctx, lx, ly, R * 0.16, pal.sun, 0.7);
  ctx.restore();
}

function drawHeadlandAndTower(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const lh = data.lighthouse;
  const { baseX, baseY, towerH, baseW, topW, interior, edgeX } = lh;

  // Headland silhouette.
  ctx.save();
  const rock = mix(pal.near, pal.far, 0.28);
  const hg = ctx.createLinearGradient(0, baseY, 0, data.hy + R * 0.05);
  hg.addColorStop(0, mix(rock, pal.glow, 0.08));
  hg.addColorStop(1, mix(pal.near, '#000000', 0.25));
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(edgeX, data.hy + R * 0.012);
  ctx.bezierCurveTo(
    edgeX + interior * R * 0.12,
    data.hy - R * 0.02,
    baseX - interior * R * 0.12,
    data.hy - R * 0.055,
    baseX - interior * baseW * 0.7,
    baseY,
  );
  ctx.lineTo(baseX + interior * baseW * 0.7, baseY);
  ctx.quadraticCurveTo(baseX + interior * R * 0.055, baseY - R * 0.012, baseX + interior * R * 0.13, data.hy + R * 0.01);
  ctx.quadraticCurveTo(baseX + interior * R * 0.2, data.hy - R * 0.005, lh.innerX, data.hy + R * 0.025);
  ctx.lineTo(lh.innerX, data.hy + R * 0.08);
  ctx.lineTo(edgeX, data.hy + R * 0.08);
  ctx.closePath();
  ctx.fill();

  // A few lit rock facets.
  ctx.fillStyle = rgba(pal.glow, 0.08);
  ctx.beginPath();
  ctx.ellipse(baseX + interior * R * 0.07, baseY + R * 0.045, R * 0.07, R * 0.016, -0.08 * interior, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Tower body.
  const topY = baseY - towerH;
  const pale = mix(pal.light, '#f0e7d6', 0.45);
  const shadeColor = mix(pale, pal.cloud, 0.38);
  const dark = mix(pal.near, pal.far, 0.25);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(baseX - baseW / 2, baseY);
  ctx.lineTo(baseX - topW / 2, topY);
  ctx.lineTo(baseX + topW / 2, topY);
  ctx.lineTo(baseX + baseW / 2, baseY);
  ctx.closePath();
  const tg = ctx.createLinearGradient(baseX - baseW / 2, 0, baseX + baseW / 2, 0);
  tg.addColorStop(0, mix(pale, pal.near, 0.18));
  tg.addColorStop(0.45, pale);
  tg.addColorStop(1, shadeColor);
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = rgba(dark, 0.86);
  ctx.fillRect(baseX - baseW, baseY - towerH * 0.3, baseW * 2, towerH * 0.13);
  ctx.fillRect(baseX - baseW, baseY - towerH * 0.66, baseW * 2, towerH * 0.14);
  ctx.restore();

  // Gallery and lamp room.
  ctx.fillStyle = dark;
  const galleryW = topW * 1.75;
  ctx.fillRect(baseX - galleryW / 2, topY - R * 0.011, galleryW, R * 0.011);
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(baseX + (i * galleryW) / 5 - 0.7, topY - R * 0.026, 1.4, R * 0.016);
  }
  ctx.fillRect(baseX - galleryW / 2, topY - R * 0.027, galleryW, 1.4);

  const lampH = R * 0.034;
  ctx.fillRect(baseX - topW * 0.34, topY - lampH, topW * 0.68, lampH);
  ctx.fillStyle = rgba(pal.sun, 0.95);
  ctx.fillRect(baseX - topW * 0.2, topY - lampH * 0.82, topW * 0.4, lampH * 0.58);

  const roofH = R * 0.038;
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(baseX - topW * 0.5, topY - lampH);
  ctx.lineTo(baseX, topY - lampH - roofH);
  ctx.lineTo(baseX + topW * 0.5, topY - lampH);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(baseX - 1.2, topY - lampH - roofH - R * 0.02, 2.4, R * 0.02);

  // Soft lamp glow.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, baseX, topY - lampH * 0.55, R * 0.1 * (0.9 + 0.1 * Math.sin(t * 2.2 + lh.phase)), pal.sun, 0.72);
  ctx.restore();
}

function drawBoat(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const b = data.boat;
  const s = R * 0.0026;
  const by = data.hy + (data.H - data.hy) * b.yFrac + Math.sin(t * 1.15 + b.phase) * R * 0.006;
  ctx.save();
  ctx.translate(b.x + Math.sin(t * 0.22 + b.phase) * R * 0.025, by);
  ctx.rotate(Math.sin(t * 1.05 + b.phase) * 0.04);
  ctx.scale(s, s);
  const dark = mix(pal.near, '#000000', 0.12);
  const sail = mix(pal.near, pal.cloud, 0.36);
  const sailHi = mix(pal.near, pal.glow, 0.2);
  // hull
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-23, 0);
  ctx.quadraticCurveTo(0, 5, 23, 0);
  ctx.lineTo(16, 11);
  ctx.lineTo(-16, 11);
  ctx.closePath();
  ctx.fill();
  // mast
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(3, -2);
  ctx.lineTo(3, -52);
  ctx.stroke();
  // main sail
  ctx.fillStyle = sailHi;
  ctx.beginPath();
  ctx.moveTo(6, -49);
  ctx.quadraticCurveTo(20, -26, 26, -5);
  ctx.lineTo(6, -5);
  ctx.closePath();
  ctx.fill();
  // jib
  ctx.fillStyle = sail;
  ctx.beginPath();
  ctx.moveTo(0, -43);
  ctx.lineTo(-19, -5);
  ctx.lineTo(0, -5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Reflection hints.
  ctx.save();
  ctx.strokeStyle = rgba(pal.cloudHi, 0.22);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    const yy = by + R * (0.018 + i * 0.012);
    ctx.beginPath();
    ctx.ellipse(b.x + Math.sin(t * 0.8 + i) * R * 0.01, yy, R * (0.055 - i * 0.01), R * 0.006, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWhaleTail(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any): void {
  const w = data.whaleTail;
  const u = R * 0.064;
  const x = w.x + Math.sin(t * 0.25 + w.phase) * R * 0.02;
  const y = data.hy + (data.H - data.hy) * w.yFrac;
  const bob = Math.sin(t * 0.95 + w.phase) * u * 0.16;
  const dark = mix(pal.near, '#000000', 0.18);
  ctx.save();
  ctx.translate(x, y);
  // Stalk and fluke.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-u * 0.2, u * 0.5);
  ctx.quadraticCurveTo(-u * 0.16, u * 0.05, -u * 0.12, -u * 0.72 + bob);
  ctx.bezierCurveTo(-u * 0.9, -u * 0.9 + bob, -u * 1.42, -u * 1.7 + bob, -u * 1.34, -u * 2.0 + bob);
  ctx.bezierCurveTo(-u * 0.92, -u * 1.75 + bob, -u * 0.34, -u * 1.0 + bob, 0, -u * 0.86 + bob);
  ctx.bezierCurveTo(u * 0.34, -u * 1.0 + bob, u * 0.92, -u * 1.75 + bob, u * 1.34, -u * 2.0 + bob);
  ctx.bezierCurveTo(u * 1.42, -u * 1.7 + bob, u * 0.9, -u * 0.9 + bob, u * 0.12, -u * 0.72 + bob);
  ctx.quadraticCurveTo(u * 0.16, u * 0.05, u * 0.2, u * 0.5);
  ctx.closePath();
  ctx.fill();
  // Rim highlight.
  ctx.strokeStyle = rgba(pal.glow, 0.25);
  ctx.lineWidth = Math.max(1.2, u * 0.035);
  ctx.beginPath();
  ctx.moveTo(-u * 1.3, -u * 1.95 + bob);
  ctx.quadraticCurveTo(-u * 0.85, -u * 1.55 + bob, -u * 0.12, -u * 0.75 + bob);
  ctx.stroke();
  // Splash rings.
  ctx.strokeStyle = rgba(pal.cloudHi, 0.35);
  ctx.lineWidth = Math.max(1.2, u * 0.035);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(Math.sin(t * 1.2 + i) * u * 0.2, u * 0.46 + i * u * 0.13, u * (1.25 + i * 0.5), u * (0.14 + i * 0.05), 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSurface(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;
  const { hy, sunX, sunR, isMoon, storm } = data;
  const seaH = H - hy;
  const atmoBottom = mix(pal.skyBottom, pal.glow, storm ? 0.1 : 0.28);

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.55, pal.skyMid],
    [1, atmoBottom],
  ]);

  // Glow from the sun/moon.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, data.sunY, R * 0.7, pal.sunGlow, storm ? 0.26 : 0.4);
  ctx.restore();

  if (data.showStars) drawStars(ctx, data.stars, t, storm ? 0.45 : 0.85);
  drawCelestial(ctx, data, pal, R);

  // Soft clouds, then storm clouds.
  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.35), pal.cloudHi, {
    alpha: data.storm ? 0.95 : 0.8,
    hiAlpha: data.storm ? 0.07 : 0.25,
    baseline: 'screen',
  });
  if (storm) {
    drawClouds(ctx, data.stormClouds, t, W, mix(pal.cloud, pal.near, 0.42), pal.cloudHi, {
      alpha: 1,
      hiAlpha: 0.06,
      baseline: 'source-over',
    });
  }

  // Birds before the headland so they sit in the distance.
  drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.25), 0.65);

  if (data.lighthouse) drawLighthouseBeams(ctx, data, t, R, pal);
  if (data.lighthouse) drawHeadlandAndTower(ctx, data, t, R, pal);

  // Sea base.
  const seaGrad = ctx.createLinearGradient(0, hy, 0, H * 1.08);
  seaGrad.addColorStop(0, mix(pal.base, pal.base2, storm ? 0.18 : 0.36));
  seaGrad.addColorStop(0.3, pal.base);
  seaGrad.addColorStop(1, mix(pal.base, pal.near, 0.62));
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-W * 0.15, hy, W * 1.3, H * 1.3 - hy + H * 0.05);

  // Horizon light line.
  ctx.save();
  const hg = ctx.createLinearGradient(W * 0.08, 0, W * 0.92, 0);
  hg.addColorStop(0, rgba(pal.glow, 0));
  hg.addColorStop(0.5, rgba(pal.glow, storm ? 0.28 : 0.55));
  hg.addColorStop(1, rgba(pal.glow, 0));
  ctx.fillStyle = hg;
  ctx.fillRect(W * 0.08, hy - R * 0.004, W * 0.84, Math.max(1.6, R * 0.004));
  ctx.restore();

  // Wavelet texture.
  ctx.save();
  ctx.lineCap = 'round';
  for (const w of data.wavelets) {
    const depth = Math.pow(w.d, 1.35);
    const yy = hy + seaH * depth + Math.sin(t * w.speed + w.phase) * R * 0.003;
    let xx = w.x + t * w.drift;
    const span = W * 1.3;
    xx = ((((xx + W * 0.15) % span) + span) % span) - W * 0.15;
    const len = w.len * (0.55 + depth * 0.9);
    const alpha = w.alpha * (0.55 + 0.45 * Math.sin(t * w.speed * 1.4 + w.phase));
    ctx.strokeStyle = rgba(mix(pal.base2, pal.light, 0.35), Math.max(0, alpha));
    ctx.lineWidth = w.width;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.quadraticCurveTo(xx + len * 0.5, yy - w.curve, xx + len, yy);
    ctx.stroke();
  }
  ctx.restore();

  // Sun or moon path across the water.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const pathColor = isMoon ? mix(pal.light, pal.accent2, 0.25) : mix(pal.sun, '#ffffff', 0.25);
  const rows = 28;
  for (let i = 0; i < rows; i++) {
    const f = (i + 0.6) / rows;
    const yy = hy + seaH * Math.pow(f, 1.55) + R * 0.002;
    const half = sunR * (0.65 + f * 4.3);
    const flicker = 0.55 + 0.45 * Math.sin(t * 1.8 + i * 1.9 + data.lighthouse?.phase);
    const alpha = (0.62 - f * 0.34) * flicker * (storm ? 0.65 : 1);
    const h = Math.max(1.4, R * (0.0035 + 0.0075 * f));
    const w = half * (0.7 + 0.3 * Math.sin(t * 1.15 + i * 2.2));
    const xx = sunX + Math.sin(t * 0.8 + i * 0.85) * R * (0.004 + 0.03 * f);
    ctx.fillStyle = rgba(pathColor, Math.max(0, alpha));
    ctx.fillRect(xx - w / 2, yy, w, h);
    if (i % 2 === 0) {
      ctx.fillStyle = rgba(pathColor, Math.max(0, alpha * 0.5));
      ctx.fillRect(xx - w * 0.95, yy + h * 0.7, w * 0.24, h * 0.7);
      ctx.fillRect(xx + w * 0.72, yy + h * 0.4, w * 0.3, h * 0.7);
    }
  }
  ctx.restore();

  // Whitecaps.
  ctx.save();
  ctx.lineCap = 'round';
  for (const c of data.whitecaps) {
    let xx = c.x + t * c.drift;
    const span = W * 1.2;
    xx = ((((xx + W * 0.1) % span) + span) % span) - W * 0.1;
    const yy = hy + seaH * (0.06 + c.d * 0.88) + Math.sin(t * 1.3 + c.phase) * R * 0.006;
    const a = c.alpha * (0.6 + 0.4 * Math.sin(t * 1.7 + c.phase));
    ctx.strokeStyle = rgba(pal.cloudHi, Math.max(0, a));
    ctx.lineWidth = Math.max(1, c.size * 0.16);
    ctx.beginPath();
    ctx.arc(xx, yy, c.size, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(xx + c.size * 0.7, yy + c.size * 0.1, c.size * 0.6, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.restore();

  if (mods.has('fog')) softBand(ctx, -W * 0.15, hy - H * 0.08, W * 1.3, H * 0.24, pal.glow, 0.28);
  if (data.boat) drawBoat(ctx, data, t, R, pal);
  if (data.whaleTail) drawWhaleTail(ctx, data, t, R, pal);

  // Rolling foreground wave bands.
  for (let k = 0; k < 3; k++) {
    const baseY = H * (0.8 + k * 0.075);
    const amp = R * (0.02 + k * 0.009) * (storm ? 1.35 : 1);
    const phase = t * (0.55 + k * 0.22) + k * 1.7 + (data.lighthouse?.phase ?? 0);
    const col = mix(mix(pal.base, pal.near, 0.35), pal.near, (k / 2) * 0.72);
    const pts: { x: number; y: number }[] = [];
    const N = 26;
    for (let i = 0; i <= N; i++) {
      const x = -W * 0.15 + (W * 1.3 * i) / N;
      const y =
        baseY +
        Math.sin(x * 0.0045 * (1 + k * 0.22) + phase) * amp +
        Math.sin(x * 0.0093 * (1 + k * 0.15) - phase * 0.7 + k) * amp * 0.35;
      pts.push({ x, y });
    }
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-W * 0.15, H * 1.25);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.lineTo(W * 1.15, H * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(mix(pal.base2, pal.light, 0.45), 0.4 - k * 0.07);
    ctx.lineWidth = Math.max(1.5, R * (0.0045 + k * 0.0015));
    ctx.beginPath();
    pts.forEach((q, i) => {
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Weather.
  if (mods.has('rain') || storm) {
    drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), storm ? 0.95 : 0.75);
  }
  if (mods.has('snow')) drawSnow(ctx, data.snow, t, W, H, pal.light, 0.9);
  if (mods.has('petals')) {
    drawPetals(ctx, makePetalsFor(cs), t, W, H, 0.5);
  }

  // Lightning.
  if (storm) {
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

const petalCache = new WeakMap<CompiledScene, any[]>();
function makePetalsFor(cs: CompiledScene): any[] {
  let petals = petalCache.get(cs);
  if (!petals) {
    petals = makePetals(
      // deterministic cache, seed lives in spec
      makeRng(cs.spec.seed ^ 0x9e3779b9),
      cs.W,
      cs.H,
      34,
      [cs.pal.accent2, cs.pal.accent, cs.pal.light],
    );
    petalCache.set(cs, petals);
  }
  return petals;
}
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
  t: number,
  phase: number,
): void {
  const wag = Math.sin(t * 7 + phase) * size * 0.35;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, size, size * 0.4, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-size * 0.75, 0);
  ctx.lineTo(-size * 1.65, -size * 0.45 + wag);
  ctx.lineTo(-size * 1.65, size * 0.45 + wag);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWhale(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, height: number, pal: any, t: number): void {
  const bodyDark = mix(pal.near, '#010812', 0.25);
  const bodyMid = mix(pal.base, pal.near, 0.55);
  const bodyLight = mix(pal.base2, pal.glow, 0.22);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 0.5) * 0.025);
  ctx.scale(len, height * 1.45);

  // Soft halo so the whale separates from the water.
  ctx.save();
  ctx.scale(1 / (height * 1.45), 1 / len);
  drawGlow(ctx, 0, 0, len * 0.75, pal.glow, 0.1);
  ctx.restore();

  const wig = Math.sin(t * 1.1) * 0.035;
  // Fluke.
  ctx.fillStyle = bodyDark;
  ctx.beginPath();
  ctx.moveTo(-0.44, 0.03);
  ctx.bezierCurveTo(-0.56, -0.08, -0.66, -0.22 + wig, -0.74, -0.3 + wig);
  ctx.bezierCurveTo(-0.68, -0.12 + wig, -0.64, -0.03, -0.6, 0.02);
  ctx.bezierCurveTo(-0.64, 0.08, -0.68, 0.18 + wig, -0.74, 0.3 + wig);
  ctx.bezierCurveTo(-0.64, 0.22 + wig, -0.54, 0.1, -0.44, 0.06);
  ctx.closePath();
  ctx.fill();

  // Pectoral fin.
  ctx.fillStyle = rgba(bodyDark, 0.96);
  ctx.beginPath();
  ctx.moveTo(0.16, 0.2);
  ctx.bezierCurveTo(0.05, 0.35, -0.12, 0.52, -0.18, 0.52);
  ctx.bezierCurveTo(-0.12, 0.4, -0.04, 0.26, 0.0, 0.22);
  ctx.closePath();
  ctx.fill();

  // Body.
  ctx.beginPath();
  ctx.moveTo(-0.46, 0.02);
  ctx.bezierCurveTo(-0.36, -0.28, 0.02, -0.47, 0.3, -0.3);
  ctx.bezierCurveTo(0.48, -0.2, 0.55, 0.02, 0.46, 0.2);
  ctx.bezierCurveTo(0.28, 0.44, -0.14, 0.4, -0.46, 0.02);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -0.5, 0, 0.5);
  g.addColorStop(0, bodyMid);
  g.addColorStop(0.48, bodyDark);
  g.addColorStop(1, mix(bodyDark, bodyLight, 0.28));
  ctx.fillStyle = g;
  ctx.fill();

  // Lit back and pale belly.
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = rgba(pal.glow, 0.36);
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(-0.44, 0.0);
  ctx.bezierCurveTo(-0.32, -0.29, 0.04, -0.44, 0.31, -0.28);
  ctx.stroke();

  ctx.fillStyle = rgba(bodyLight, 0.34);
  ctx.beginPath();
  ctx.moveTo(0.48, 0.16);
  ctx.bezierCurveTo(0.28, 0.4, -0.14, 0.37, -0.42, 0.04);
  ctx.bezierCurveTo(-0.1, 0.2, 0.22, 0.22, 0.48, 0.16);
  ctx.closePath();
  ctx.fill();

  // Throat grooves.
  ctx.strokeStyle = rgba(pal.light, 0.15);
  ctx.lineWidth = 0.013;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(0.36 - i * 0.02, 0.13 + i * 0.045);
    ctx.quadraticCurveTo(0.05, 0.28 + i * 0.03, -0.2, 0.17 + i * 0.04);
    ctx.stroke();
  }
  ctx.restore();

  // Eye and mouth line.
  ctx.fillStyle = rgba(pal.light, 0.65);
  ctx.beginPath();
  ctx.arc(0.34, 0.055, 0.013, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(bodyDark, 0.8);
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(0.5, 0.13);
  ctx.quadraticCurveTo(0.4, 0.17, 0.32, 0.15);
  ctx.stroke();

  ctx.restore();
}

function drawUnderwater(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.38, pal.skyMid],
    [1, pal.skyBottom],
  ]);

  // Light pool near the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, W * 0.48, -H * 0.05, R * 0.95, pal.glow, 0.42);
  ctx.restore();

  // Surface shimmer.
  ctx.save();
  ctx.strokeStyle = rgba(pal.light, 0.18);
  ctx.lineWidth = Math.max(1.4, R * 0.0035);
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const x = -W * 0.1 + (W * 1.2 * i) / 24;
      const y = R * (0.035 + k * 0.026) + Math.sin(x * 0.012 + t * 0.6 + k * 1.7) * R * 0.008;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // God rays.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const ray of data.rays) {
    const sway = Math.sin(t * ray.speed + ray.phase) * W * 0.03;
    const topX = ray.x + sway;
    const bottomX = topX + ray.lean;
    const topW = ray.width * 0.35;
    const botW = ray.width * 2.3;
    const a = ray.alpha * (0.65 + 0.35 * Math.sin(t * ray.speed * 1.4 + ray.phase));
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.82);
    g.addColorStop(0, rgba(mix(pal.glow, pal.light, 0.4), a));
    g.addColorStop(0.55, rgba(pal.glow, a * 0.35));
    g.addColorStop(1, rgba(pal.glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(topX - topW, -H * 0.05);
    ctx.lineTo(topX + topW, -H * 0.05);
    ctx.lineTo(bottomX + botW, H * 0.86);
    ctx.lineTo(bottomX - botW, H * 0.86);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Plankton.
  ctx.save();
  for (const pl of data.plankton) {
    const a = 0.25 + 0.35 * Math.sin(t * pl.speed + pl.phase);
    ctx.fillStyle = rgba(pl.color, Math.max(0, a));
    ctx.beginPath();
    ctx.arc(pl.x + Math.sin(t * 0.25 + pl.phase) * R * 0.02, pl.y + Math.cos(t * 0.2 + pl.phase) * R * 0.015, pl.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Far fish school.
  const school = easeInOut(clamp01(p * 1.25 - 0.1));
  const centerX = W * (-0.12 + 1.12 * school);
  const centerY = H * (data.bigWhale ? 0.62 : 0.47) + Math.sin(t * 0.5) * R * 0.025;
  for (const f of data.fish) {
    const fx = centerX + f.dx * R * 1.25 + Math.sin(t * 0.8 + f.phase) * R * 0.02;
    const fy = centerY + f.dy * R * 0.55 + Math.cos(t * 0.7 + f.phase) * R * 0.012;
    drawFish(ctx, fx, fy, f.size, f.color, f.alpha * 0.75, t, f.phase);
  }

  // Hero whale.
  if (data.bigWhale) {
    const e = easeInOut(clamp01(p));
    const wx = W * (0.12 + 0.54 * e) + Math.sin(t * 0.45) * R * 0.015;
    const wy = H * 0.45 + Math.sin(t * 0.55 + 0.6) * R * 0.022;
    drawWhale(ctx, wx, wy, R * 0.62, R * 0.165, pal, t);
  }

  // Bubbles (behind the sea floor).
  ctx.save();
  for (const b of data.bubbles) {
    const y = H * 1.04 - ((((b.y + t * b.speed) % (H * 1.1)) + H * 1.1) % (H * 1.1));
    let x = b.x + Math.sin(t * b.phase + b.offset) * b.amp;
    x = ((((x - W * 0.02) % (W * 1.04)) + W * 1.04) % (W * 1.04)) + W * 0.02;
    const alpha = b.alpha * (0.65 + 0.35 * Math.sin(t * 1.3 + b.offset));
    ctx.strokeStyle = rgba(pal.light, alpha * 0.65);
    ctx.fillStyle = rgba(pal.light, alpha * 0.08);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, b.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', alpha * 0.8);
    ctx.beginPath();
    ctx.arc(x, y, b.r * 0.72, Math.PI * 1.08, Math.PI * 1.42);
    ctx.stroke();
  }
  ctx.restore();

  // Sea floor layers.
  for (const layer of data.seabedLayers) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-W * 0.15, H * 1.25);
    for (let i = 0; i <= 28; i++) {
      const x = -W * 0.15 + (W * 1.3 * i) / 28;
      const y = H * layer.base + Math.sin(x * layer.freq + layer.phase) * layer.amp + Math.sin(x * layer.freq * 2.1 - t * 0.12) * layer.amp * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W * 1.15, H * 1.25);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
    ctx.restore();
  }

  // Kelp.
  ctx.save();
  ctx.lineCap = 'round';
  for (const plant of data.plants) {
    const baseY = H * plant.baseFrac;
    const topX = plant.x + plant.lean;
    const sway = Math.sin(t * 0.65 + plant.phase) * plant.sway;
    const topY = baseY - plant.height;
    ctx.strokeStyle = rgba(plant.color, 0.9);
    ctx.lineWidth = plant.width;
    ctx.beginPath();
    ctx.moveTo(plant.x, baseY + 2);
    ctx.bezierCurveTo(plant.x - sway * 0.3, baseY - plant.height * 0.35, topX + sway * 0.7, baseY - plant.height * 0.68, topX + sway, topY);
    ctx.stroke();
    ctx.lineWidth = plant.width * 0.6;
    ctx.beginPath();
    ctx.moveTo(plant.x + plant.width * 0.8, baseY + 2);
    ctx.bezierCurveTo(plant.x + plant.width * 0.8 + sway * 0.2, baseY - plant.height * 0.3, topX + sway * 0.3, baseY - plant.height * 0.6, topX + sway * 0.65, topY + plant.height * 0.15);
    ctx.stroke();
  }
  ctx.restore();

  // Coral branches.
  ctx.save();
  ctx.lineCap = 'round';
  for (const coral of data.corals) {
    ctx.strokeStyle = rgba(coral.color, 0.9);
    for (const b of coral.branches) {
      ctx.lineWidth = Math.max(1.5, b.w);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Big foreground kelp leaves for depth.
  ctx.save();
  for (let side = 0; side < 2; side++) {
    const bx = side === 0 ? W * 0.045 : W * 0.955;
    const dir = side === 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const h = R * (0.2 + i * 0.055);
      const sway = Math.sin(t * 0.6 + i * 1.2 + side) * R * 0.035;
      ctx.strokeStyle = rgba(mix(pal.near, '#000000', 0.2), 0.92);
      ctx.lineWidth = R * (0.016 - i * 0.003);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + dir * i * R * 0.035, H * 1.02);
      ctx.bezierCurveTo(bx + dir * i * R * 0.03 - sway, H * 0.88, bx + dir * (R * 0.03 + i * R * 0.03) + sway, H * 0.8 - h * 0.4, bx + dir * (R * 0.05 + i * R * 0.035) + sway * 1.5, H * 0.86 - h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawOcean(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  if (cs.data.uw) drawUnderwater(ctx, cs, t, p);
  else drawSurface(ctx, cs, t, p);
}
