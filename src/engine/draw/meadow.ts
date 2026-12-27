import { mix, rgba } from '../color';
import { pick, randRange } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import {
  TAU,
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

function hillY(data: any, k: number, x: number): number {
  const h = data.hills[k];
  return (
    h.baseY +
    Math.sin(x * h.freq + h.phase) * h.amp +
    Math.sin(x * h.freq * 1.9 + h.phase * 0.7) * h.amp * 0.35
  );
}

export function compileMeadow(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const area = Math.min(1.45, Math.max(0.78, (W * H) / (1280 * 720)));
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const snowing = mods.has('snow');

  const sunX = W * randRange(rng, 0.26, 0.74);
  const sunY = H * randRange(rng, 0.22, 0.3);
  const sunR = R * randRange(rng, 0.062, 0.082);

  const hillColors = [
    mix(pal.far, pal.skyBottom, 0.34),
    mix(pal.far, pal.mid, 0.45),
    pal.mid,
    mix(pal.mid, pal.near, 0.6),
  ].map((c) => (snowing ? mix(c, pal.light, 0.14) : c));
  const hills: any[] = [];
  for (let k = 0; k < 4; k++) {
    hills.push({
      baseY: H * (0.56 + k * 0.1),
      amp: R * (0.032 + k * 0.009),
      freq: 0.0032 * (1 + k * 0.22) * (portrait ? 1.25 : 1),
      phase: rng() * TAU,
      color: hillColors[k],
    });
  }

  const clouds: any[] = [];
  for (let i = 0; i < (storm ? 7 : 6); i++) {
    const c = makeCloud(rng, rng() * W * 1.15, H * randRange(rng, 0.08, 0.36), R * randRange(rng, 0.055, 0.1), 6);
    c.alpha = storm ? randRange(rng, 0.7, 0.95) : randRange(rng, 0.62, 0.9);
    c.speed = randRange(rng, 0.003, 0.0075);
    clouds.push(c);
  }
  const stormClouds: any[] = [];
  if (storm) {
    for (let i = 0; i < 4; i++) {
      const c = makeCloud(rng, rng() * W * 1.2, H * randRange(rng, 0.12, 0.34), R * randRange(rng, 0.1, 0.16), 7);
      c.alpha = randRange(rng, 0.8, 1);
      c.speed = randRange(rng, 0.004, 0.01);
      stormClouds.push(c);
    }
  }

  const tree = {
    x: W * (portrait ? 0.68 : randRange(rng, 0.63, 0.76)),
    k: 2,
    phase: rng() * TAU,
    size: R * randRange(rng, 0.082, 0.105),
    color: mix(pal.near, pal.mid, 0.24),
    blobs: [
      { dx: -0.62, dy: -0.95, r: 0.68 },
      { dx: 0.16, dy: -1.28, r: 0.82 },
      { dx: 0.78, dy: -0.9, r: 0.62 },
      { dx: -0.12, dy: -0.66, r: 0.72 },
      { dx: 0.48, dy: -0.58, r: 0.52 },
    ],
  };

  const stars = makeStars(rng, W, H, Math.round(250 * area), 0.55, [pal.star, pal.light, pal.accent2]);

  const blades: any[] = [];
  const bladeCount = Math.round(150 * area);
  for (let i = 0; i < bladeCount; i++) {
    const yf = 0.7 + Math.pow(rng(), 0.75) * 0.3;
    blades.push({
      x: randRange(rng, -0.03, 1.03) * W,
      y: H * yf,
      h: R * randRange(rng, 0.018, 0.05) * (0.55 + (yf - 0.7) * 2.2),
      w: randRange(rng, 1.2, 2.4),
      phase: rng() * TAU,
      sway: R * randRange(rng, 0.006, 0.018),
      color: mix(pal.mid, pal.near, 0.55),
      alpha: randRange(rng, 0.4, 0.75),
    });
  }

  const flowerPalette = ['#fff6e4', pal.accent, pal.accent2, mix(pal.accent, pal.accent2, 0.5), '#ffe58a', mix(pal.light, pal.accent, 0.35)];
  const flowers: any[] = [];
  const flowerCount = Math.round(82 * area);
  for (let i = 0; i < flowerCount; i++) {
    const yf = 0.74 + Math.pow(rng(), 0.7) * 0.26;
    const depth = (yf - 0.74) / 0.26;
    flowers.push({
      x: randRange(rng, -0.02, 1.02) * W,
      y: H * yf,
      size: R * randRange(rng, 0.0045, 0.008) * (0.65 + depth * 1.55),
      stem: R * randRange(rng, 0.035, 0.075) * (0.55 + depth * 0.95),
      phase: rng() * TAU,
      sway: R * randRange(rng, 0.006, 0.02),
      color: pick(rng, flowerPalette),
      petals: rng() > 0.55 ? 6 : 5,
      center: pick(rng, ['#ffd166', '#f4a261', '#e9c46a']),
      kind: rng() > 0.7 ? 'dot' : 'petal',
      stemColor: mix(pal.near, pal.mid, 0.35),
    });
  }
  flowers.sort((a, b) => a.y - b.y);

  const butterflies: any[] = [];
  const showButterflies = mods.has('butterflies') || spec.time === 'day';
  if (showButterflies) {
    for (let i = 0; i < 4; i++) {
      butterflies.push({
        x: W * randRange(rng, 0.16, 0.84),
        y: H * randRange(rng, 0.6, 0.86),
        size: R * randRange(rng, 0.012, 0.02),
        phase: rng() * TAU,
        speed: randRange(rng, 0.35, 0.75),
        drift: R * randRange(rng, 0.05, 0.12),
        color: pick(rng, [pal.accent, pal.accent2, '#fff6e4', '#ffd166']),
      });
    }
  }
  const fireflies: any[] = [];
  const showFireflies = mods.has('fireflies') || spec.time === 'night';
  for (let i = 0; i < 26; i++) {
    fireflies.push({
      x: rng() * W,
      y: H * randRange(rng, 0.55, 0.94),
      r: R * randRange(rng, 0.004, 0.008),
      phase: rng() * TAU,
      speed: randRange(rng, 0.35, 0.85),
      drift: R * randRange(rng, 0.025, 0.065),
      color: pick(rng, [pal.accent, '#fff2a8', '#d7ff8f', pal.accent2]),
    });
  }
  const rain = makeRain(rng, W, H, storm ? 220 : 130);
  const snow = makeSnow(rng, W, H, 170);
  const petalColors = [pal.accent2, pal.accent, '#fff2f6', pal.light];
  const petals = makePetals(rng, W, H, 60, petalColors);
  const birds = makeBirds(rng, W, H, 4, H * 0.16, H * 0.34, R * 0.011, 1);

  return {
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: rng() > 0.4,
    hills,
    clouds,
    stormClouds,
    tree,
    stars,
    blades,
    flowers,
    butterflies,
    fireflies,
    showFireflies,
    rain,
    snow,
    petals,
    birds,
    showBirds: mods.has('birds') || spec.time === 'day' || spec.time === 'dawn',
    showStars: isMoon || mods.has('stars'),
    storm,
    fog: mods.has('fog'),
    showButterflies,
  };
}

function drawSun(ctx: CanvasRenderingContext2D, data: any, R: number, pal: any): void {
  const { sunX, sunY, sunR, isMoon } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * 9, pal.sunGlow, data.storm ? 0.22 : 0.46);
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

function drawTree(ctx: CanvasRenderingContext2D, data: any, t: number, R: number, pal: any, hill2Y: number): void {
  const tr = data.tree;
  const x = tr.x;
  const baseY = hill2Y + R * 0.006;
  const s = tr.size;
  const sway = Math.sin(t * 0.55 + tr.phase) * s * 0.035;
  ctx.save();
  // Trunk.
  ctx.fillStyle = mix(tr.color, '#000000', 0.25);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.2, baseY);
  ctx.quadraticCurveTo(x - s * 0.12, baseY - s * 1.0, x - s * 0.05 + sway * 0.4, baseY - s * 1.7);
  ctx.lineTo(x + s * 0.08 + sway * 0.4, baseY - s * 1.7);
  ctx.quadraticCurveTo(x + s * 0.12, baseY - s * 0.95, x + s * 0.26, baseY);
  ctx.closePath();
  ctx.fill();
  // Canopy.
  const cy = baseY - s * 2.05;
  for (const b of tr.blobs) {
    ctx.fillStyle = tr.color;
    ctx.beginPath();
    ctx.arc(x + b.dx * s + sway, cy + b.dy * s, b.r * s, 0, TAU);
    ctx.fill();
  }
  // Warm rim light on sun-facing side.
  ctx.fillStyle = rgba(pal.glow, 0.13);
  for (const b of tr.blobs.slice(0, 3)) {
    ctx.beginPath();
    ctx.arc(x + b.dx * s + sway - b.r * s * 0.22, cy + b.dy * s - b.r * s * 0.26, b.r * s * 0.58, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMeadow(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.48, pal.skyMid],
    [0.86, mix(pal.skyBottom, pal.glow, 0.2)],
    [1, pal.skyBottom],
  ]);

  if (data.showStars) drawStars(ctx, data.stars, t, data.storm ? 0.3 : 0.8);
  drawSun(ctx, data, R, pal);
  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.2), pal.cloudHi, {
    alpha: data.storm ? 0.85 : 0.78,
    hiAlpha: data.storm ? 0.08 : 0.3,
    baseline: 'screen',
  });
  if (data.storm) {
    drawClouds(ctx, data.stormClouds, t, W, mix(pal.cloud, pal.near, 0.35), pal.cloudHi, {
      alpha: 1,
      hiAlpha: 0.06,
      baseline: 'source-over',
    });
  }

  if (data.showBirds) drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.25), 0.62);

  // Rolling hills.
  data.hills.forEach((hill: any, k: number) => {
    const pts: { x: number; y: number }[] = [];
    const N = 32;
    for (let i = 0; i <= N; i++) {
      const x = -W * 0.15 + (W * 1.3 * i) / N;
      pts.push({ x, y: hillY(data, k, x) });
    }
    const g = ctx.createLinearGradient(0, hill.baseY - hill.amp, 0, hill.baseY + R * 0.2);
    g.addColorStop(0, mix(hill.color, pal.glow, 0.16));
    g.addColorStop(0.3, hill.color);
    g.addColorStop(1, mix(hill.color, pal.near, 0.5));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-W * 0.15, H * 1.25);
    for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.lineTo(W * 1.15, H * 1.25);
    ctx.closePath();
    ctx.fill();

    // Soft sunlit crest.
    ctx.strokeStyle = rgba(mix(pal.glow, pal.light, 0.4), 0.26 + 0.05 * Math.sin(t * 0.5 + k));
    ctx.lineWidth = Math.max(1.4, R * 0.0032);
    ctx.beginPath();
    pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.stroke();

    if (k === 2) {
      drawTree(ctx, data, t, R, pal, hillY(data, 2, data.tree.x));
    }
  });

  // Grass blades.
  ctx.save();
  ctx.lineCap = 'round';
  for (const b of data.blades) {
    const sway = Math.sin(t * 1.1 + b.phase + b.x * 0.004) * b.sway;
    ctx.strokeStyle = rgba(b.color, b.alpha);
    ctx.lineWidth = b.w;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.quadraticCurveTo(b.x + sway * 0.35, b.y - b.h * 0.6, b.x + sway, b.y - b.h);
    ctx.stroke();
  }
  ctx.restore();

  // Flowers, back to front.
  for (const f of data.flowers) {
    const sway = Math.sin(t * 1.05 + f.phase + f.x * 0.006) * f.sway;
    const headX = f.x + sway;
    const headY = f.y - f.stem;
    ctx.save();
    ctx.strokeStyle = rgba(f.stemColor, 0.9);
    ctx.lineWidth = Math.max(1, f.size * 0.26);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y + 1);
    ctx.quadraticCurveTo(f.x + sway * 0.35, f.y - f.stem * 0.55, headX, headY);
    ctx.stroke();
    // Small leaf.
    if (f.size > R * 0.009) {
      ctx.fillStyle = rgba(f.stemColor, 0.75);
      const ly = f.y - f.stem * 0.42;
      const lx = f.x + sway * 0.18;
      ctx.beginPath();
      ctx.ellipse(lx + f.size * 1.0, ly, f.size * 1.2, f.size * 0.42, -0.55, 0, TAU);
      ctx.fill();
    }
    ctx.translate(headX, headY);
    ctx.rotate(Math.sin(t * 0.9 + f.phase) * 0.1);
    if (f.kind === 'dot') {
      ctx.fillStyle = rgba(f.color, 0.95);
      ctx.beginPath();
      ctx.arc(0, 0, f.size * 1.15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(f.center, 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, f.size * 0.45, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(f.color, 0.95);
      for (let i = 0; i < f.petals; i++) {
        const a = (i / f.petals) * TAU;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * f.size * 1.08, Math.sin(a) * f.size * 1.08, f.size * 0.82, f.size * 0.48, a, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = rgba(f.center, 0.95);
      ctx.beginPath();
      ctx.arc(0, 0, f.size * 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Butterflies.
  if (data.showButterflies) {
    ctx.save();
    for (const b of data.butterflies) {
      const bx = b.x + Math.sin(t * b.speed + b.phase) * b.drift + Math.sin(t * 0.4 + b.phase) * b.drift * 0.4;
      const by = b.y + Math.sin(t * b.speed * 1.7 + b.phase) * b.drift * 0.45;
      const flap = 0.28 + 0.72 * Math.abs(Math.sin(t * 7.5 + b.phase));
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.sin(t * 0.8 + b.phase) * 0.3);
      ctx.fillStyle = rgba(b.color, 0.9);
      ctx.beginPath();
      ctx.ellipse(-b.size * 0.55 * flap, -b.size * 0.25, b.size * 0.72 * flap, b.size * 0.52, -0.5, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(b.size * 0.55 * flap, -b.size * 0.25, b.size * 0.72 * flap, b.size * 0.52, 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(mix(b.color, '#000000', 0.45), 0.9);
      ctx.beginPath();
      ctx.ellipse(-b.size * 0.4 * flap, b.size * 0.25, b.size * 0.42 * flap, b.size * 0.32, 0.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(b.size * 0.4 * flap, b.size * 0.25, b.size * 0.42 * flap, b.size * 0.32, -0.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Fireflies.
  if (data.showFireflies) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const f of data.fireflies) {
      const fx = f.x + Math.sin(t * f.speed + f.phase) * f.drift;
      const fy = f.y + Math.cos(t * f.speed * 0.7 + f.phase * 1.2) * f.drift * 0.4;
      const a = Math.max(0, 0.25 + 0.75 * Math.sin(t * f.speed * 2.3 + f.phase));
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

  if (data.fog) {
    softBand(ctx, -W * 0.15, H * 0.5, W * 1.3, H * 0.28, pal.light, 0.22);
    softBand(ctx, -W * 0.15, H * 0.64, W * 1.3, H * 0.2, mix(pal.glow, pal.cloud, 0.3), 0.18);
  }

  if (mods.has('petals')) drawPetals(ctx, data.petals, t, W, H, 0.85);
  if (mods.has('rain')) drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), data.storm ? 0.95 : 0.75);
  if (mods.has('snow')) drawSnow(ctx, data.snow, t, W, H, mix(pal.light, '#ffffff', 0.4), 0.95);
}
