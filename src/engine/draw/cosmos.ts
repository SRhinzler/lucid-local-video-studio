import { mix, rgba } from '../color';
import { pick, randRange } from '../random';
import type { CompiledScene, SceneSpec } from '../types';
import { TAU, drawGlow, drawStars, fillSky, makeStars } from './helpers';

export function compileCosmos(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const area = Math.min(1.45, Math.max(0.75, (W * H) / (1280 * 720)));
  const stars = makeStars(rng, W, H, Math.round(330 * area), 0.93, [
    pal.star,
    pal.accent2,
    pal.light,
    '#ffffff',
    pal.accent,
  ]);

  const nebulaColors = [pal.accent, pal.accent2, pal.glow, mix(pal.accent, pal.light, 0.35), mix(pal.accent2, pal.glow, 0.3)];
  const nebulas: any[] = [];
  const nebulaCount = 7;
  for (let i = 0; i < nebulaCount; i++) {
    nebulas.push({
      x: (0.5 + randRange(rng, -0.62, 0.62)) * W,
      y: (0.43 + randRange(rng, -0.3, 0.3)) * H,
      r: R * randRange(rng, 0.3, 0.62),
      ratio: randRange(rng, 0.45, 0.85),
      tilt: randRange(rng, -0.7, 0.7),
      color: pick(rng, nebulaColors),
      alpha: randRange(rng, 0.1, 0.24),
      phase: rng() * TAU,
      drift: randRange(rng, 0.05, 0.16),
    });
  }

  const portrait = H > W;
  const planet = {
    x: W * (portrait ? 0.62 : 0.69) + randRange(rng, -0.06, 0.06) * W,
    y: H * (portrait ? 0.27 : 0.33) + randRange(rng, -0.04, 0.04) * H,
    r: R * randRange(rng, 0.095, 0.14),
    ringed: mods.has('planet') || rng() > 0.3,
    tilt: randRange(rng, -0.55, -0.22),
    ringRx: 0,
    ringRy: 0,
    ringW: 0,
    light: mix(pal.light, pal.accent, 0.25),
    mid: mix(pal.base2, pal.accent2, 0.32),
    dark: mix(pal.near, pal.far, 0.45),
    rim: mix(pal.accent2, pal.light, 0.4),
    bands: [] as { y: number; w: number; h: number; color: string; alpha: number }[],
  };
  planet.ringRx = planet.r * randRange(rng, 1.78, 2.12);
  planet.ringRy = planet.r * randRange(rng, 0.48, 0.6);
  planet.ringW = planet.r * randRange(rng, 0.075, 0.105);
  for (let i = 0; i < 5; i++) {
    planet.bands.push({
      y: randRange(rng, -0.65, 0.78) * planet.r,
      w: randRange(rng, 0.72, 1.02) * planet.r,
      h: randRange(rng, 0.05, 0.16) * planet.r,
      color: rng() > 0.5 ? pal.light : mix(pal.near, pal.far, 0.45),
      alpha: randRange(rng, 0.06, 0.16),
    });
  }

  const moons: any[] = [];
  for (let i = 0; i < 2; i++) {
    moons.push({
      orbit: planet.r * randRange(rng, 2.1, 3.0),
      phase: rng() * TAU,
      speed: randRange(rng, 0.12, 0.24) * (rng() > 0.5 ? 1 : -1),
      size: planet.r * randRange(rng, 0.1, 0.2),
      color: mix(pal.light, pal.accent2, 0.25),
      yRatio: randRange(rng, 0.35, 0.55),
    });
  }

  const auroraCurtains: any[] = [];
  const hasAurora = mods.has('aurora');
  if (hasAurora) {
    const colors = [mix(pal.accent2, '#4dffb8', 0.45), mix(pal.accent, '#8f7bff', 0.45), pal.accent2, mix(pal.glow, '#4dffb8', 0.4)];
    for (let i = 0; i < 4; i++) {
      auroraCurtains.push({
        yBase: H * (0.2 + i * 0.085 + randRange(rng, -0.02, 0.02)),
        amp: R * randRange(rng, 0.03, 0.055),
        thickness: R * randRange(rng, 0.1, 0.17),
        freq: randRange(rng, 0.0045, 0.0075),
        freq2: randRange(rng, 0.009, 0.016),
        speed: randRange(rng, 0.2, 0.4),
        phase: rng() * TAU,
        color: colors[i % colors.length],
        alpha: randRange(rng, 0.2, 0.34),
      });
    }
  }

  const shooting: any[] = [];
  if (mods.has('shooting')) {
    for (let i = 0; i < 4; i++) {
      shooting.push({
        at: 0.12 + i * 0.2 + randRange(rng, -0.03, 0.04),
        dur: randRange(rng, 0.07, 0.12),
        x: W * randRange(rng, 0.08, 0.62),
        y: H * randRange(rng, 0.06, 0.32),
        dx: W * randRange(rng, 0.24, 0.42),
        dy: H * randRange(rng, 0.08, 0.16),
      });
    }
  }
  // One quiet ambient meteor keeps the sky alive on longer shots.
  shooting.push({
    at: 0.58 + randRange(rng, -0.1, 0.1),
    dur: 0.085,
    x: W * randRange(rng, 0.1, 0.55),
    y: H * randRange(rng, 0.08, 0.26),
    dx: W * randRange(rng, 0.2, 0.34),
    dy: H * randRange(rng, 0.07, 0.12),
  });

  const dust: any[] = [];
  for (let i = 0; i < 42; i++) {
    dust.push({
      x: rng() * W,
      y: rng() * H * 0.9,
      size: randRange(rng, 0.5, 1.4),
      phase: rng() * TAU,
      speed: randRange(rng, 0.2, 0.6),
      color: pick(rng, [pal.light, pal.accent2, pal.accent]),
    });
  }

  return { stars, nebulas, planet, moons, auroraCurtains, shooting, dust, hy: H * (portrait ? 0.89 : 0.87) };
}

function drawShootingStar(
  ctx: CanvasRenderingContext2D,
  e: any,
  p: number,
  R: number,
  light: string,
): void {
  const q = (p - e.at) / e.dur;
  if (q <= 0 || q >= 1) return;
  const x = e.x + e.dx * q;
  const y = e.y + e.dy * q;
  const len = Math.hypot(e.dx, e.dy);
  const ux = e.dx / len;
  const uy = e.dy / len;
  const tail = R * 0.24 * Math.sin(Math.min(1, q * 1.15) * Math.PI * 0.5) * (1 - q * 0.35);
  const tx = x - ux * tail;
  const ty = y - uy * tail;
  const g = ctx.createLinearGradient(tx, ty, x, y);
  g.addColorStop(0, rgba(light, 0));
  g.addColorStop(0.65, rgba(light, 0.35));
  g.addColorStop(1, rgba('#ffffff', 1));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = rgba('#ffffff', 0.9);
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawCosmos(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data } = cs;
  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.45, pal.skyMid],
    [0.92, pal.skyBottom],
    [1, pal.skyBottom],
  ]);

  // Deep-space glow.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, W * 0.5, H * 0.46, Math.max(W, H) * 0.72, pal.base2, 0.22);

  // Nebula clouds.
  for (const n of data.nebulas) {
    const x = n.x + Math.sin(t * n.drift + n.phase) * W * 0.016;
    const y = n.y + Math.cos(t * n.drift * 0.8 + n.phase) * H * 0.012;
    const r = n.r * (1 + 0.05 * Math.sin(t * 0.25 + n.phase));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(n.tilt + Math.sin(t * 0.08 + n.phase) * 0.05);
    ctx.scale(1, n.ratio);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, rgba(n.color, n.alpha));
    g.addColorStop(0.4, rgba(n.color, n.alpha * 0.55));
    g.addColorStop(0.78, rgba(n.color, n.alpha * 0.14));
    g.addColorStop(1, rgba(n.color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Background stars.
  drawStars(ctx, data.stars, t, 1);

  // Aurora curtains.
  if (data.auroraCurtains.length > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const c of data.auroraCurtains) {
      const N = 44;
      const top: { x: number; y: number }[] = [];
      const bot: { x: number; y: number }[] = [];
      for (let i = 0; i <= N; i++) {
        const x = -W * 0.15 + (W * 1.3 * i) / N;
        const y =
          c.yBase +
          Math.sin(x * c.freq + t * c.speed + c.phase) * c.amp +
          Math.sin(x * c.freq2 - t * c.speed * 0.6 + c.phase * 1.7) * c.amp * 0.35;
        const thick = c.thickness * (0.62 + 0.38 * Math.sin(x * c.freq2 + t * 0.35 + c.phase));
        top.push({ x, y });
        bot.push({ x, y: y + thick });
      }
      const g = ctx.createLinearGradient(0, c.yBase - c.amp, 0, c.yBase + c.thickness + c.amp);
      g.addColorStop(0, rgba(c.color, 0.02));
      g.addColorStop(0.35, rgba(c.color, c.alpha * 0.45));
      g.addColorStop(0.78, rgba(c.color, c.alpha));
      g.addColorStop(1, rgba(c.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      for (let i = 1; i <= N; i++) ctx.lineTo(top[i].x, top[i].y);
      for (let i = N; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgba(pal.light, 0.2);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const q = bot[i];
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Dust motes.
  ctx.save();
  for (const d of data.dust) {
    const a = 0.25 + 0.35 * Math.sin(t * d.speed + d.phase);
    ctx.fillStyle = rgba(d.color, Math.max(0, a));
    ctx.beginPath();
    ctx.arc(d.x + Math.sin(t * 0.1 + d.phase) * W * 0.01, d.y + Math.cos(t * 0.08 + d.phase) * H * 0.01, d.size, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // Planet and its ring.
  const planet = data.planet;
  const px = planet.x + Math.sin(t * 0.09 + 0.6) * R * 0.012;
  const py = planet.y + Math.cos(t * 0.08) * R * 0.01;
  const pr = planet.r;

  const drawRingArc = (start: number, end: number, widthScale: number, alpha: number) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(planet.tilt);
    ctx.strokeStyle = rgba(mix(pal.light, pal.accent2, 0.35), alpha);
    ctx.lineWidth = planet.ringW * widthScale;
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.ringRx, planet.ringRy, 0, start, end);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.accent, alpha * 0.5);
    ctx.lineWidth = Math.max(1, planet.ringW * 0.22 * widthScale);
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.ringRx * 1.1, planet.ringRy * 1.12, 0, start, end);
    ctx.stroke();
    ctx.restore();
  };

  // Soft halo behind the planet.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, px, py, pr * 2.2, planet.rim, 0.22);
  ctx.restore();

  if (planet.ringed) drawRingArc(Math.PI, TAU, 1, 0.42);

  // Planet body.
  ctx.save();
  const bodyGrad = ctx.createRadialGradient(px - pr * 0.38, py - pr * 0.4, pr * 0.05, px, py, pr * 1.05);
  bodyGrad.addColorStop(0, planet.light);
  bodyGrad.addColorStop(0.3, planet.mid);
  bodyGrad.addColorStop(0.72, mix(planet.mid, planet.dark, 0.65));
  bodyGrad.addColorStop(1, planet.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fill();

  // Cloud bands clipped to the sphere.
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.clip();
  ctx.translate(px, py);
  ctx.rotate(-0.26);
  for (const b of planet.bands) {
    ctx.strokeStyle = rgba(b.color, b.alpha);
    ctx.lineWidth = b.h;
    ctx.beginPath();
    ctx.ellipse(0, b.y + Math.sin(t * 0.2 + b.y) * pr * 0.01, b.w, pr * 0.2, 0, 0.08, Math.PI - 0.08);
    ctx.stroke();
  }
  // Night side.
  const shade = ctx.createLinearGradient(-pr * 0.2, -pr * 0.3, pr * 1.05, pr * 0.9);
  shade.addColorStop(0, rgba(planet.dark, 0));
  shade.addColorStop(0.58, rgba(planet.dark, 0.18));
  shade.addColorStop(1, rgba(planet.dark, 0.82));
  ctx.fillStyle = shade;
  ctx.fillRect(-pr * 1.2, -pr * 1.2, pr * 2.4, pr * 2.4);
  ctx.restore();

  // Rim light.
  ctx.save();
  ctx.strokeStyle = rgba(planet.rim, 0.45);
  ctx.lineWidth = Math.max(1.4, pr * 0.022);
  ctx.beginPath();
  ctx.arc(px, py, pr * 0.995, Math.PI * 0.95, Math.PI * 1.72);
  ctx.stroke();
  ctx.restore();

  if (planet.ringed) drawRingArc(0, Math.PI, 1, 0.62);

  // Moons.
  for (const m of data.moons) {
    const a = m.phase + t * m.speed;
    const mx = px + Math.cos(a) * m.orbit;
    const my = py + Math.sin(a) * m.orbit * m.yRatio - pr * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, mx, my, m.size * 4.5, m.color, 0.25);
    ctx.restore();
    const mg = ctx.createRadialGradient(mx - m.size * 0.3, my - m.size * 0.3, 0, mx, my, m.size);
    mg.addColorStop(0, pal.light);
    mg.addColorStop(1, mix(m.color, pal.near, 0.55));
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, m.size, 0, TAU);
    ctx.fill();
  }

  // Shooting stars.
  for (const e of data.shooting) drawShootingStar(ctx, e, p, R, pal.light);

  // Planet horizon with a thin atmosphere rim.
  const hy = data.hy;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-W * 0.15, hy + R * 0.05);
  ctx.quadraticCurveTo(W * 0.5, hy - R * 0.085, W * 1.15, hy + R * 0.06);
  ctx.lineTo(W * 1.15, H * 1.2);
  ctx.lineTo(-W * 0.15, H * 1.2);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, hy - R * 0.04, 0, H * 1.05);
  hg.addColorStop(0, mix(pal.near, pal.far, 0.35));
  hg.addColorStop(0.25, pal.near);
  hg.addColorStop(1, mix(pal.near, '#000000', 0.45));
  ctx.fillStyle = hg;
  ctx.fill();

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(pal.accent2, 0.6);
  ctx.lineWidth = 2.4;
  ctx.shadowColor = pal.accent2;
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.moveTo(-W * 0.15, hy + R * 0.05);
  ctx.quadraticCurveTo(W * 0.5, hy - R * 0.085, W * 1.15, hy + R * 0.06);
  ctx.stroke();
  ctx.restore();
}
