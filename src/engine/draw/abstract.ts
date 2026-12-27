import { mix, rgba } from '../color';
import { pick, randRange } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import { TAU, drawGlow, fillSky } from './helpers';

export function compileAbstract(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const area = Math.min(1.45, Math.max(0.78, (W * H) / (1280 * 720)));
  const extraColors = [
    pal.accent,
    pal.accent2,
    pal.glow,
    pal.sun,
    mix(pal.accent, pal.accent2, 0.5),
    mix(pal.accent2, pal.glow, 0.4),
    mix(pal.accent, pal.sun, 0.5),
  ];

  const orbs: any[] = [];
  for (let i = 0; i < 5; i++) {
    orbs.push({
      x: randRange(rng, 0.08, 0.92) * W,
      y: randRange(rng, 0.15, 0.85) * H,
      r: R * randRange(rng, 0.32, 0.62),
      ratio: randRange(rng, 0.65, 1),
      color: pick(rng, [pal.accent, pal.accent2, pal.glow, pal.base2, pal.sun]),
      alpha: randRange(rng, 0.13, 0.26),
      phase: rng() * TAU,
      speed: randRange(rng, 0.12, 0.3),
      driftX: R * randRange(rng, 0.03, 0.09),
      driftY: R * randRange(rng, 0.02, 0.06),
    });
  }

  const ribbons: any[] = [];
  const ribbonCount = 6;
  for (let i = 0; i < ribbonCount; i++) {
    const back = i < 2;
    const cStart = Math.floor(rng() * extraColors.length);
    const colors = [0, 1, 2, 3].map((j) => extraColors[(cStart + j * 2 + i) % extraColors.length]);
    const f1 = TAU / (W * randRange(rng, 0.62, 1.05));
    ribbons.push({
      back,
      index: i,
      yBase: H * (0.24 + ((i + 0.5) / ribbonCount) * 0.5 + randRange(rng, -0.04, 0.04)),
      width: R * (back ? randRange(rng, 0.11, 0.17) : randRange(rng, 0.028, 0.06)),
      amp1: R * (back ? randRange(rng, 0.06, 0.11) : randRange(rng, 0.04, 0.085)),
      amp2: R * randRange(rng, 0.016, 0.042),
      amp3: R * randRange(rng, 0.02, 0.05),
      f1,
      f2: f1 * randRange(rng, 2.0, 2.8),
      f3: f1 * randRange(rng, 0.3, 0.48),
      speed: randRange(rng, 0.35, 0.75) * (i % 2 === 0 ? 1 : -1),
      phase: rng() * TAU,
      phase2: rng() * TAU,
      alpha: back ? randRange(rng, 0.32, 0.46) : randRange(rng, 0.62, 0.85),
      colors,
    });
  }
  ribbons.sort((a, b) => Number(b.back) - Number(a.back));

  const particles: any[] = [];
  const pCount = Math.round(270 * area);
  for (let i = 0; i < pCount; i++) {
    particles.push({
      x: randRange(rng, -0.05, 1.1) * W,
      y: randRange(rng, 0.06, 0.94) * H,
      speed: R * randRange(rng, 0.035, 0.105),
      size: R * randRange(rng, 0.0014, 0.0048) * (rng() > 0.94 ? 2.2 : 1),
      color: pick(rng, [pal.light, pal.accent, pal.accent2, pal.sun]),
      phase: rng() * TAU,
      drift: R * randRange(rng, 0.025, 0.065),
      twinkle: randRange(rng, 0.8, 2.4),
      alpha: randRange(rng, 0.35, 0.9),
    });
  }

  const rings: any[] = [];
  for (let i = 0; i < 5; i++) {
    rings.push({
      rx: R * (0.26 + i * 0.085),
      ry: R * (0.13 + i * 0.05),
      tilt: randRange(rng, -0.5, 0.5),
      start: rng() * TAU,
      speed: randRange(rng, 0.08, 0.2) * (i % 2 === 0 ? 1 : -1),
      arc: randRange(rng, 0.7, 1.7),
      color: pick(rng, [pal.accent2, pal.accent, pal.light, pal.glow]),
      alpha: randRange(rng, 0.12, 0.24),
      width: randRange(rng, 1.2, 2.4),
    });
  }

  const core = {
    phase: rng() * TAU,
    x: W * 0.5,
    y: H * 0.46,
    color: mix(pal.accent, pal.sun, 0.35),
  };

  return {
    orbs,
    ribbons,
    particles,
    rings,
    core,
    aurora: mods.has('aurora'),
    auroraColor: mix(pal.accent2, '#55ffb6', 0.5),
  };
}

export function drawAbstract(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.46, pal.skyMid],
    [1, pal.skyBottom],
  ]);

  // Background color orbs.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const o of data.orbs) {
    const x = o.x + Math.sin(t * o.speed + o.phase) * o.driftX + Math.sin(p * Math.PI * 2) * o.driftX * 0.25;
    const y = o.y + Math.cos(t * o.speed * 0.8 + o.phase) * o.driftY;
    const r = o.r * (1 + 0.06 * Math.sin(t * 0.35 + o.phase));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, o.ratio);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(o.color, o.alpha));
    g.addColorStop(0.45, rgba(o.color, o.alpha * 0.5));
    g.addColorStop(1, rgba(o.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Thin orbital arcs around the core.
  const coreX = data.core.x + Math.sin(t * 0.42 + data.core.phase) * W * 0.03;
  const coreY = data.core.y + Math.cos(t * 0.36 + data.core.phase) * H * 0.025;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(coreX, coreY);
  for (const ring of data.rings) {
    ctx.save();
    ctx.rotate(ring.tilt + Math.sin(t * 0.12 + ring.start) * 0.08);
    ctx.strokeStyle = rgba(ring.color, ring.alpha);
    ctx.lineWidth = ring.width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, ring.rx, ring.ry, 0, ring.start + t * ring.speed, ring.start + t * ring.speed + ring.arc);
    ctx.stroke();
    ctx.restore();
  }
  // Core halo and bright centre.
  drawGlow(ctx, 0, 0, R * 0.42, data.core.color, 0.36);
  drawGlow(ctx, 0, 0, R * 0.11, mix(pal.light, '#ffffff', 0.4), 0.82);
  ctx.fillStyle = rgba('#ffffff', 0.92);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, R * 0.012), 0, TAU);
  ctx.fill();
  ctx.restore();

  // Silk ribbons.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const rib of data.ribbons) {
    const N = 72;
    const upper: { x: number; y: number }[] = [];
    const lower: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const x = -W * 0.12 + (W * 1.24 * i) / N;
      const y =
        rib.yBase +
        Math.sin(x * rib.f1 + rib.phase + t * rib.speed) * rib.amp1 +
        Math.sin(x * rib.f2 - rib.phase2 + t * rib.speed * 0.62) * rib.amp2 +
        Math.sin(x * rib.f3 + rib.phase2 + t * rib.speed * 0.3) * rib.amp3;
      const thick = rib.width * (0.62 + 0.38 * Math.sin(x * rib.f1 * 0.85 + rib.phase * 1.4 + t * rib.speed * 0.45));
      upper.push({ x, y: y - thick / 2 });
      lower.push({ x, y: y + thick / 2 });
    }
    const g = ctx.createLinearGradient(-W * 0.1, 0, W * 1.1, 0);
    g.addColorStop(0, rgba(rib.colors[0], 0));
    g.addColorStop(0.1, rgba(rib.colors[0], rib.alpha * 0.85));
    g.addColorStop(0.34, rgba(rib.colors[1], rib.alpha * 0.8));
    g.addColorStop(0.58, rgba(rib.colors[2], rib.alpha * 0.78));
    g.addColorStop(0.82, rgba(rib.colors[3], rib.alpha * 0.72));
    g.addColorStop(0.95, rgba(rib.colors[3], 0));
    g.addColorStop(1, rgba(rib.colors[3], 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i <= N; i++) ctx.lineTo(upper[i].x, upper[i].y);
    for (let i = N; i >= 0; i--) ctx.lineTo(lower[i].x, lower[i].y);
    ctx.closePath();
    ctx.fill();

    // Bright edge.
    ctx.strokeStyle = rgba(mix(pal.light, rib.colors[1], 0.45), rib.alpha * 0.34);
    ctx.lineWidth = rib.back ? 1.2 : 1.8;
    ctx.beginPath();
    upper.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.stroke();
    // Soft inner shimmer.
    ctx.strokeStyle = rgba(mix('#ffffff', rib.colors[2], 0.4), rib.alpha * 0.2);
    ctx.lineWidth = rib.back ? 2 : 3.2;
    ctx.beginPath();
    for (let i = 0; i <= N; i += 2) {
      const q = upper[i];
      const l = lower[i];
      const mx = (q.x + l.x) / 2;
      const my = (q.y + l.y) / 2;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Optional aurora curtain above the ribbons.
  if (data.aurora) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < 3; c++) {
      const N = 40;
      const top: { x: number; y: number }[] = [];
      const bot: { x: number; y: number }[] = [];
      const yBase = H * (0.16 + c * 0.08);
      for (let i = 0; i <= N; i++) {
        const x = -W * 0.1 + (W * 1.2 * i) / N;
        const y = yBase + Math.sin(x * 0.006 + t * 0.3 + c * 1.4) * R * 0.035;
        const thick = R * 0.1 * (0.6 + 0.4 * Math.sin(x * 0.011 + c + t * 0.25));
        top.push({ x, y });
        bot.push({ x, y: y + thick });
      }
      const g = ctx.createLinearGradient(0, yBase - R * 0.04, 0, yBase + R * 0.14);
      g.addColorStop(0, rgba(data.auroraColor, 0.02));
      g.addColorStop(0.55, rgba(data.auroraColor, 0.2));
      g.addColorStop(0.9, rgba(data.auroraColor, 0.3));
      g.addColorStop(1, rgba(data.auroraColor, 0));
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

  // Drifting particles with short trails.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const span = W * 1.2;
  for (const q of data.particles) {
    let x = q.x + t * q.speed;
    x = ((((x + W * 0.2) % span) + span) % span) - W * 0.1;
    const y = q.y + Math.sin(x * 0.0042 + q.phase + t * 0.22) * q.drift + Math.cos(t * 0.3 + q.phase) * q.drift * 0.35;
    const a = q.alpha * (0.5 + 0.5 * Math.sin(t * q.twinkle + q.phase));
    if (a < 0.04) continue;
    ctx.strokeStyle = rgba(q.color, a * 0.42);
    ctx.lineWidth = q.size;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - q.size * 3.2, y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.fillStyle = rgba(q.color, a);
    ctx.beginPath();
    ctx.arc(x, y, q.size, 0, TAU);
    ctx.fill();
    if (q.size > R * 0.008) {
      drawGlow(ctx, x, y, q.size * 5, q.color, a * 0.26);
      ctx.fillStyle = rgba('#ffffff', a * 0.85);
      ctx.beginPath();
      ctx.arc(x, y, q.size * 0.42, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}
