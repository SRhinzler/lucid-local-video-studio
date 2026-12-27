import { mix, rgba } from '../color';
import { pick, randRange, smoothstep } from '../random';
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

interface Group {
  color: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

interface Sign {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  phase: number;
  speed: number;
  vertical: boolean;
}

interface Building {
  x: number;
  w: number;
  top: number;
  baseY: number;
  color: string;
  roof: number;
  roofH: number;
  roofColor: string;
  groups: Group[];
  twinkles: { x: number; y: number; w: number; h: number; color: string; phase: number; speed: number }[];
  glass: { x: number; y: number; w: number; h: number }[];
  glassColor: string;
  beacon: { x: number; y: number; phase: number } | null;
  sign: Sign | null;
}

function makeBuilding(
  rng: () => number,
  x: number,
  baseY: number,
  w: number,
  h: number,
  color: string,
  pal: any,
  R: number,
  litProb: number,
  detail: number,
  litColors: string[],
  signsEnabled: boolean,
): Building {
  const top = baseY - h;
  const roofRoll = rng();
  const roof = roofRoll > 0.86 ? 2 : roofRoll > 0.73 ? 3 : roofRoll > 0.55 ? 1 : 0;
  const roofH = roof === 2 ? R * randRange(rng, 0.04, 0.07) : roof === 3 ? R * randRange(rng, 0.045, 0.075) : roof === 1 ? R * randRange(rng, 0.016, 0.03) : 0;
  const roofColor = mix(color, pal.cloudHi, 0.08);
  const glassColor = mix(pal.skyBottom, pal.cloudHi, 0.35);
  const groups = new Map<string, Group>();
  const twinkles: Building['twinkles'] = [];
  const glass: Building['glass'] = [];

  if (detail > 0) {
    const marginX = Math.max(3, w * 0.13);
    const pitchX = Math.max(6, R * 0.0185);
    const pitchY = Math.max(8, R * 0.027);
    const usableW = w - marginX * 2;
    const cols = Math.max(1, Math.floor(usableW / pitchX));
    const startX = x + (w - cols * pitchX) / 2 + (pitchX - pitchX * 0.44) / 2;
    const rowsN = Math.max(2, Math.floor((h - pitchY * 0.8) / pitchY));
    const startY = top + pitchY * 0.55;
    const winW = pitchX * 0.44;
    const winH = pitchY * 0.44;
    for (let r = 0; r < rowsN; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = startX + c * pitchX;
        const wy = startY + r * pitchY;
        if (wy + winH > baseY - R * 0.01) continue;
        if (rng() < litProb) {
          const color = pick(rng, litColors);
          let g = groups.get(color);
          if (!g) {
            g = { color, rects: [] };
            groups.set(color, g);
          }
          g.rects.push({ x: wx, y: wy, w: winW, h: winH });
          if (rng() < 0.13) {
            twinkles.push({ x: wx, y: wy, w: winW, h: winH, color, phase: rng() * TAU, speed: randRange(rng, 0.7, 2.2) });
          }
        } else if (detail >= 2 && rng() < 0.55) {
          glass.push({ x: wx, y: wy, w: winW, h: winH });
        }
      }
    }
  } else {
    // Far skyline: sparse pin-prick lights.
    const count = Math.round((w * h) / (R * R) * 26);
    for (let i = 0; i < count; i++) {
      if (rng() > litProb) continue;
      const color = pick(rng, litColors);
      let g = groups.get(color);
      if (!g) {
        g = { color, rects: [] };
        groups.set(color, g);
      }
      g.rects.push({
        x: x + w * randRange(rng, 0.1, 0.86),
        y: top + (baseY - top) * randRange(rng, 0.08, 0.9),
        w: Math.max(1.4, R * 0.0028),
        h: Math.max(1.8, R * 0.0036),
      });
    }
  }

  let sign: Sign | null = null;
  if (signsEnabled && detail >= 2 && rng() < 0.6) {
    const vertical = rng() > 0.38;
    const color = pick(rng, [pal.accent, pal.accent2, pal.accent, pal.accent2, pal.sun]);
    if (vertical) {
      const sw = Math.max(4, w * randRange(rng, 0.11, 0.17));
      const sh = h * randRange(rng, 0.22, 0.34);
      sign = {
        x: x + w * randRange(rng, 0.16, 0.24),
        y: top + h * randRange(rng, 0.1, 0.22),
        w: sw,
        h: sh,
        color,
        phase: rng() * TAU,
        speed: randRange(rng, 1.3, 2.8),
        vertical: true,
      };
    } else {
      const sw = w * randRange(rng, 0.58, 0.8);
      const sh = Math.max(4, h * randRange(rng, 0.035, 0.06));
      sign = {
        x: x + (w - sw) / 2,
        y: top + h * randRange(rng, 0.16, 0.44),
        w: sw,
        h: sh,
        color,
        phase: rng() * TAU,
        speed: randRange(rng, 1.3, 2.8),
        vertical: false,
      };
    }
  }

  let beacon: Building['beacon'] = null;
  if (roof === 2 || roof === 3) {
    beacon = { x: x + w / 2, y: top - roofH - R * 0.006, phase: rng() * TAU };
  }

  return {
    x,
    w,
    top,
    baseY,
    color,
    roof,
    roofH,
    roofColor,
    groups: Array.from(groups.values()),
    twinkles,
    glass,
    glassColor,
    beacon,
    sign,
  };
}

export function compileCity(spec: SceneSpec, W: number, H: number, R: number, mods: Set<string>, rng: () => number): any {
  const pal = spec.palette;
  const portrait = H > W;
  const area = Math.min(1.45, Math.max(0.78, (W * H) / (1280 * 720)));
  const isMoon = spec.time === 'night' || mods.has('moon');
  const storm = mods.has('storm');
  const rainy = mods.has('rain') || storm;
  const foggy = mods.has('fog');
  const time = spec.time;
  const neon = mods.has('neon') || spec.style === 'neon';
  const groundY = H * (portrait ? 0.86 : 0.875);
  const tall = portrait ? 1.22 : 1;

  const baseLit = time === 'night' ? 0.5 : time === 'dusk' ? 0.4 : time === 'dawn' ? 0.22 : 0.055;
  const litBase = Math.min(0.72, baseLit * (storm || rainy ? 1.08 : 1) * (neon ? 1.15 : 1) + (foggy ? 0.05 : 0));
  const litColors = [pal.accent, pal.accent2, pal.sun, pal.light, pal.accent];

  const rows: any[] = [];
  const definitions = [
    {
      baseY: groundY - R * 0.025,
      hMin: 0.085,
      hMax: 0.19,
      wMin: 0.05,
      wMax: 0.085,
      color: mix(pal.far, pal.cloud, 0.35),
      lit: litBase * 0.7,
      detail: 0,
      gapMin: 0.003,
      gapMax: 0.022,
    },
    {
      baseY: groundY,
      hMin: 0.14,
      hMax: 0.31,
      wMin: 0.065,
      wMax: 0.11,
      color: mix(pal.far, pal.mid, 0.55),
      lit: litBase * 0.88,
      detail: 1,
      gapMin: -0.004,
      gapMax: 0.022,
    },
    {
      baseY: groundY + R * 0.012,
      hMin: 0.2,
      hMax: 0.45,
      wMin: 0.085,
      wMax: 0.145,
      color: pal.mid,
      lit: litBase,
      detail: 2,
      gapMin: -0.01,
      gapMax: 0.018,
    },
  ];

  definitions.forEach((d, rowIndex) => {
    const buildings: Building[] = [];
    let x = -W * 0.08;
    let guard = 0;
    while (x < W * 1.1 && guard++ < 120) {
      const w = R * randRange(rng, d.wMin, d.wMax) * (portrait ? 1.06 : 1);
      let h = R * randRange(rng, d.hMin, d.hMax) * tall;
      if (rng() > 0.84) h *= randRange(rng, 1.1, 1.28);
      const baseY = d.baseY + R * randRange(rng, -0.008, 0.006);
      buildings.push(
        makeBuilding(
          rng,
          x,
          baseY,
          w,
          h,
          mix(d.color, '#000000', rng() * 0.05),
          pal,
          R,
          d.lit,
          d.detail,
          litColors,
          neon && rowIndex === 2,
        ),
      );
      x += w + R * randRange(rng, d.gapMin, d.gapMax);
    }
    rows.push({ buildings, detail: d.detail });
  });

  // Foreground framing towers on both sides.
  const foreground: Building[] = [];
  const sideSpecs = [
    { x: -W * 0.03, w: R * randRange(rng, 0.16, 0.2), h: R * randRange(rng, 0.56, 0.72) },
    { x: W * 0.86, w: R * randRange(rng, 0.16, 0.21), h: R * randRange(rng, 0.52, 0.7) },
  ];
  const fgBase = groundY + R * 0.085;
  for (const s of sideSpecs) {
    const b = makeBuilding(rng, s.x, fgBase, s.w, s.h * tall, pal.near, pal, R, litBase * 0.95, 2, litColors, neon);
    foreground.push(b);
    if (neon && rng() < 0.55) foreground.push(makeBuilding(rng, s.x < W / 2 ? W * 0.11 : W * 0.72, fgBase, R * 0.12, R * 0.4 * tall, pal.near, pal, R, litBase, 2, litColors, true));
  }

  // Sun or moon, low behind the skyline.
  const sunX = W * randRange(rng, 0.22, 0.78);
  const sunY = groundY - R * randRange(rng, 0.22, 0.32);
  const sunR = R * randRange(rng, 0.055, 0.072);

  const clouds: any[] = [];
  for (let i = 0; i < (storm ? 7 : 5); i++) {
    const c = makeCloud(rng, rng() * W * 1.15, H * randRange(rng, 0.06, 0.32), R * randRange(rng, 0.055, 0.095), 6);
    c.alpha = storm ? randRange(rng, 0.7, 0.95) : randRange(rng, 0.35, 0.65);
    clouds.push(c);
  }
  const stars = makeStars(rng, W, H, Math.round(220 * area), 0.55, [pal.star, pal.light, pal.accent2, mix(pal.light, pal.accent, 0.4)]);
  const rain = makeRain(rng, W, H, storm ? 240 : 160);
  const snow = makeSnow(rng, W, H, 160);
  const birds = makeBirds(rng, W, H, 4, H * 0.2, H * 0.38, R * 0.011, 1);

  // Bright reflections in the street.
  const reflections: any[] = [];
  rows.forEach((row: any, ri: number) => {
    row.buildings.forEach((b: Building, bi: number) => {
      if (b.sign) {
        reflections.push({
          x: b.sign.x + b.sign.w / 2,
          w: b.sign.w * 2.1,
          color: b.sign.color,
          alpha: 0.34,
          phase: rng() * TAU,
          speed: randRange(rng, 1.2, 2.4),
        });
      } else if (ri >= 1 && bi % 3 === 0) {
        reflections.push({
          x: b.x + b.w * randRange(rng, 0.32, 0.68),
          w: b.w * 0.8,
          color: pick(rng, litColors),
          alpha: 0.16 + ri * 0.03,
          phase: rng() * TAU,
          speed: randRange(rng, 0.8, 1.8),
        });
      }
    });
  });
  foreground.forEach((b) => {
    if (b.sign) {
      reflections.push({
        x: b.sign.x + b.sign.w / 2,
        w: b.sign.w * 1.7,
        color: b.sign.color,
        alpha: 0.22,
        phase: rng() * TAU,
        speed: randRange(rng, 1.2, 2.4),
      });
    }
  });

  const bokeh: any[] = [];
  for (let i = 0; i < 26; i++) {
    bokeh.push({
      x: rng() * W,
      y: groundY + (H - groundY) * randRange(rng, 0.08, 0.95),
      r: R * randRange(rng, 0.008, 0.035),
      color: pick(rng, litColors),
      alpha: randRange(rng, 0.06, 0.2),
      phase: rng() * TAU,
      speed: randRange(rng, 0.4, 1.1),
      drift: R * randRange(rng, 0.006, 0.025),
    });
  }

  const glints: any[] = [];
  const glintCount = Math.round((rainy || time === 'night' || time === 'day' ? 20 : 10) * area);
  for (let i = 0; i < glintCount; i++) {
    glints.push({
      x: rng() * W,
      depth: Math.pow(rng(), 0.8),
      len: R * randRange(rng, 0.035, 0.13),
      phase: rng() * TAU,
      alpha: randRange(rng, 0.06, 0.2),
      color: pick(rng, litColors),
      width: randRange(rng, 1.2, 2.6),
    });
  }

  const flashes: any[] = [];
  if (storm) {
    flashes.push({ at: randRange(rng, 0.3, 0.44), amp: 0.28 });
    flashes.push({ at: randRange(rng, 0.66, 0.84), amp: 0.36 });
  }

  return {
    groundY,
    rows,
    foreground,
    sunX,
    sunY,
    sunR,
    isMoon,
    moonCrescent: rng() > 0.35,
    clouds,
    stars,
    rain,
    snow,
    birds,
    showBirds: mods.has('birds') || time === 'day' || time === 'dawn',
    showStars: isMoon || mods.has('stars'),
    reflections,
    bokeh,
    glints,
    flashes,
    storm,
    rainy,
    foggy,
    neon,
    litBase,
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, t: number, R: number, pal: any, litBase: number): void {
  // Body.
  const g = ctx.createLinearGradient(0, b.top, 0, b.baseY);
  g.addColorStop(0, mix(b.color, pal.cloudHi, 0.075));
  g.addColorStop(0.45, b.color);
  g.addColorStop(1, mix(b.color, pal.near, 0.28));
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.top, b.w, b.baseY - b.top);
  // Side shade.
  ctx.fillStyle = rgba(pal.near, 0.22);
  ctx.fillRect(b.x + b.w * 0.86, b.top, b.w * 0.14, b.baseY - b.top);
  ctx.fillStyle = rgba(pal.cloudHi, 0.08);
  ctx.fillRect(b.x, b.top, Math.max(1, b.w * 0.035), b.baseY - b.top);

  // Roof types.
  if (b.roof === 1) {
    ctx.fillStyle = b.roofColor;
    ctx.fillRect(b.x + b.w * 0.26, b.top - b.roofH * 0.6, b.w * 0.48, b.roofH * 0.6 + 1);
    ctx.fillRect(b.x + b.w * 0.4, b.top - b.roofH, b.w * 0.2, b.roofH + 1);
  } else if (b.roof === 2) {
    ctx.fillStyle = b.roofColor;
    ctx.beginPath();
    ctx.moveTo(b.x + b.w * 0.34, b.top + 1);
    ctx.lineTo(b.x + b.w * 0.5, b.top - b.roofH);
    ctx.lineTo(b.x + b.w * 0.66, b.top + 1);
    ctx.closePath();
    ctx.fill();
  } else if (b.roof === 3) {
    ctx.fillStyle = b.roofColor;
    const cx = b.x + b.w * 0.5;
    ctx.fillRect(cx - Math.max(1, R * 0.0018), b.top - b.roofH, Math.max(2, R * 0.0036), b.roofH + 1);
    ctx.fillRect(cx - R * 0.012, b.top - b.roofH * 0.62, R * 0.024, Math.max(1, R * 0.0024));
    ctx.fillRect(cx - R * 0.008, b.top - b.roofH * 0.4, R * 0.016, Math.max(1, R * 0.002));
  }

  // Unlit glass first.
  if (b.glass.length > 0) {
    ctx.fillStyle = rgba(b.glassColor, 0.22);
    for (const q of b.glass) ctx.fillRect(q.x, q.y, q.w, q.h);
  }

  // Lit windows, grouped by color to keep fillStyle changes low.
  for (const grp of b.groups) {
    ctx.fillStyle = grp.color;
    ctx.globalAlpha = 0.7 + litBase * 0.25;
    for (const q of grp.rects) ctx.fillRect(q.x, q.y, q.w, q.h);
  }
  ctx.globalAlpha = 1;
  for (const tw of b.twinkles) {
    const a = 0.25 + 0.7 * Math.abs(Math.sin(t * tw.speed + tw.phase));
    ctx.fillStyle = rgba(tw.color, a);
    ctx.fillRect(tw.x, tw.y, tw.w, tw.h);
  }

  if (b.beacon) {
    const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + b.beacon.phase), 2);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, b.beacon.x, b.beacon.y, R * 0.025, '#ff4d4d', 0.65 * pulse);
    ctx.restore();
    ctx.fillStyle = rgba('#ff7a7a', 0.5 + 0.5 * pulse);
    ctx.beginPath();
    ctx.arc(b.beacon.x, b.beacon.y, Math.max(1.2, R * 0.0032), 0, TAU);
    ctx.fill();
  }
}

function drawSigns(ctx: CanvasRenderingContext2D, buildings: Building[], t: number, R: number): void {
  ctx.save();
  for (const b of buildings) {
    const s = b.sign;
    if (!s) continue;
    const pulse = 0.72 + 0.28 * Math.sin(t * s.speed + s.phase);
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawGlow(ctx, cx, cy, Math.max(s.w, s.h) * (s.vertical ? 1.35 : 2.2), s.color, 0.17 * pulse);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = s.color;
    ctx.shadowBlur = R * 0.038;
    ctx.fillStyle = rgba(s.color, 0.9 * pulse);
    roundRect(ctx, s.x, s.y, s.w, s.h, Math.min(s.w, s.h) * 0.28);
    ctx.fill();
    ctx.restore();

    // Bright inner marks.
    ctx.fillStyle = rgba(mix(s.color, '#ffffff', 0.72), 0.8 * pulse);
    if (s.vertical) {
      const n = Math.max(2, Math.floor(s.h / (s.w * 1.5)));
      for (let i = 0; i < n; i++) {
        const pad = s.w * 0.28;
        const step = (s.h - pad * 2) / n;
        ctx.fillRect(s.x + pad, s.y + pad + i * step + step * 0.18, s.w - pad * 2, step * 0.46);
      }
    } else {
      ctx.fillRect(s.x + s.h * 0.35, s.y + s.h * 0.3, s.w - s.h * 0.7, Math.max(1.2, s.h * 0.36));
    }
  }
  ctx.restore();
}

function drawSun(ctx: CanvasRenderingContext2D, data: any, R: number, pal: any): void {
  const { sunX, sunY, sunR, isMoon } = data;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, sunX, sunY, sunR * 9, pal.sunGlow, data.storm ? 0.22 : 0.42);
  ctx.restore();
  if (isMoon) {
    const g = ctx.createRadialGradient(sunX - sunR * 0.25, sunY - sunR * 0.25, sunR * 0.05, sunX, sunY, sunR * 0.82);
    g.addColorStop(0, pal.light);
    g.addColorStop(0.65, mix(pal.light, pal.sunGlow, 0.3));
    g.addColorStop(1, mix(pal.sun, pal.skyMid, 0.42));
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
    g.addColorStop(0, mix(pal.sun, '#ffffff', 0.5));
    g.addColorStop(0.6, pal.sun);
    g.addColorStop(1, pal.sunGlow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

export function drawCity(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R, pal, data, mods } = cs;

  fillSky(ctx, cs, [
    [0, pal.skyTop],
    [0.45, pal.skyMid],
    [0.82, mix(pal.skyBottom, pal.glow, 0.24)],
    [1, mix(pal.skyBottom, pal.glow, 0.34)],
  ]);

  // City glow along the horizon.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawGlow(ctx, W * 0.5, data.groundY, W * 0.75, pal.glow, data.isMoon ? 0.3 : 0.22);
  ctx.restore();

  if (data.showStars) drawStars(ctx, data.stars, t, data.storm ? 0.32 : 0.8);
  drawSun(ctx, data, R, pal);
  drawClouds(ctx, data.clouds, t, W, mix(pal.cloud, pal.skyMid, 0.25), pal.cloudHi, {
    alpha: data.storm ? 0.92 : 0.72,
    hiAlpha: data.storm ? 0.08 : 0.22,
    baseline: 'screen',
  });
  if (data.showBirds) drawBirds(ctx, data.birds, t, W, H, mix(pal.near, pal.cloud, 0.3), 0.6);

  // Three skyline layers.
  data.rows.forEach((row: any, ri: number) => {
    for (const b of row.buildings) drawBuilding(ctx, b, t, R, pal, data.litBase);
    if (data.neon && ri >= 1) drawSigns(ctx, row.buildings, t, R);
    // Haze at the feet of each layer.
    const topY = data.groundY - R * (0.2 - ri * 0.025);
    softBand(ctx, -W * 0.15, topY, W * 1.3, R * 0.34, mix(pal.glow, pal.far, 0.35), 0.07 + ri * 0.03);
  });

  // Street.
  const streetG = ctx.createLinearGradient(0, data.groundY, 0, H * 1.06);
  streetG.addColorStop(0, mix(pal.base, pal.near, 0.28));
  streetG.addColorStop(0.25, pal.base);
  streetG.addColorStop(1, mix(pal.near, '#000000', 0.34));
  ctx.fillStyle = streetG;
  ctx.fillRect(-W * 0.15, data.groundY, W * 1.3, H * 1.4 - data.groundY + 4);

  // Horizon curb line.
  ctx.fillStyle = rgba(mix(pal.glow, pal.light, 0.3), 0.35);
  ctx.fillRect(-W * 0.15, data.groundY - 1.2, W * 1.3, 2);

  // Wet street glints.
  ctx.save();
  ctx.lineCap = 'round';
  for (const gl of data.glints) {
    const yy = data.groundY + (H - data.groundY) * (0.06 + gl.depth * 0.86);
    const xx = gl.x + Math.sin(t * 0.7 + gl.phase) * R * 0.018;
    const a = gl.alpha * (0.65 + 0.35 * Math.sin(t * 1.4 + gl.phase));
    ctx.strokeStyle = rgba(gl.color, Math.max(0, a));
    ctx.lineWidth = gl.width * (0.6 + gl.depth * 0.8);
    ctx.beginPath();
    ctx.moveTo(xx - gl.len / 2, yy);
    ctx.lineTo(xx + gl.len / 2, yy);
    ctx.stroke();
  }
  ctx.restore();

  // Light columns reflected on the street.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const rf of data.reflections) {
    const sway = Math.sin(t * rf.speed * 0.8 + rf.phase) * R * 0.01;
    const g = ctx.createLinearGradient(0, data.groundY, 0, data.groundY + R * 0.32);
    g.addColorStop(0, rgba(rf.color, rf.alpha));
    g.addColorStop(0.45, rgba(rf.color, rf.alpha * 0.45));
    g.addColorStop(1, rgba(rf.color, 0));
    ctx.fillStyle = g;
    const w = rf.w * (0.8 + 0.2 * Math.sin(t * 1.2 + rf.phase));
    ctx.beginPath();
    ctx.moveTo(rf.x - w / 2 + sway * 0.2, data.groundY);
    ctx.lineTo(rf.x + w / 2 + sway * 0.2, data.groundY);
    ctx.lineTo(rf.x + w * 0.72 + sway, data.groundY + R * 0.32);
    ctx.lineTo(rf.x - w * 0.72 + sway, data.groundY + R * 0.32);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Foreground towers framing the shot.
  for (const b of data.foreground) drawBuilding(ctx, b, t, R, pal, data.litBase);
  if (data.neon) drawSigns(ctx, data.foreground, t, R);

  // Bokeh street lights.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const bk of data.bokeh) {
    const bx = bk.x + Math.sin(t * bk.speed + bk.phase) * bk.drift;
    const by = bk.y + Math.cos(t * bk.speed * 0.7 + bk.phase) * bk.drift * 0.3;
    const pulse = 0.65 + 0.35 * Math.sin(t * bk.speed * 1.6 + bk.phase);
    drawGlow(ctx, bx, by, bk.r * 2.2, bk.color, bk.alpha * pulse);
  }
  ctx.restore();

  if (data.foggy) {
    softBand(ctx, -W * 0.15, data.groundY - R * 0.24, W * 1.3, R * 0.4, mix(pal.glow, pal.cloud, 0.35), 0.32);
    softBand(ctx, -W * 0.15, data.groundY - R * 0.06, W * 1.3, R * 0.2, pal.cloudHi, 0.16);
  }

  if (mods.has('rain') || data.storm) drawRain(ctx, data.rain, t, W, H, mix(pal.light, '#ffffff', 0.15), data.storm ? 0.95 : 0.8);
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
