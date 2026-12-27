import { mix, rgba } from '../color';
import { clamp, easeInOut, lerp, smoothstep } from '../random';
import type {
  CompiledScene,
  SceneSpec,
  StoryCharacterId,
  StoryPlace,
  StorySpec,
  TimeKey,
} from '../types';

const TAU = Math.PI * 2;

type ExprName = 'neutral' | 'worried' | 'shocked' | 'disappointed' | 'sad' | 'hopeful' | 'stern' | 'calm';

interface ExprDef {
  /** Positive raises the inner end of each eyebrow. */
  browInner: number;
  browRaise: number;
  /** -1 frown .. +1 smile. */
  mouth: number;
  eye: number;
  /** Head sinks down, 0..1. */
  down: number;
}

const EXPR: Record<ExprName, ExprDef> = {
  neutral: { browInner: 0, browRaise: 0, mouth: 0.12, eye: 1, down: 0 },
  calm: { browInner: 0.05, browRaise: 0, mouth: 0.18, eye: 1, down: 0 },
  worried: { browInner: 0.85, browRaise: 0.1, mouth: -0.42, eye: 1.02, down: 0.12 },
  shocked: { browInner: 0.95, browRaise: 0.4, mouth: -0.18, eye: 1.22, down: 0 },
  disappointed: { browInner: 0.9, browRaise: 0.05, mouth: -0.72, eye: 0.82, down: 0.55 },
  sad: { browInner: 1, browRaise: 0, mouth: -0.62, eye: 0.8, down: 0.65 },
  hopeful: { browInner: 0.2, browRaise: 0.05, mouth: 0.4, eye: 1.04, down: 0 },
  stern: { browInner: -0.75, browRaise: -0.05, mouth: -0.3, eye: 0.94, down: 0.1 },
};

interface Look {
  x: number;
  y: number;
  tilt: number;
}

interface Gesture {
  slot: number;
  x: number;
  y: number;
  side: -1 | 1;
}

interface PaperState {
  visible: boolean;
  x: number;
  y: number;
  rot: number;
  scale: number;
  alpha: number;
  /** 0..1: a finger / highlight moving down the marksheet. */
  scan: number;
  /** 0..1: the score row is found. */
  found: number;
}

export interface StorySlot {
  index: number;
  id: StoryCharacterId;
  x: number;
  s: number;
  baseY: number;
  hr: number;
  hcY: number;
  shoulderY: number;
  phase: number;
}

export interface StoryData {
  story: StorySpec;
  slots: StorySlot[];
  window: { x: number; y: number; w: number; h: number };
  board: { x: number; y: number; w: number; h: number };
  era: string;
  warmth: number;
}

const FALLBACK: Record<StoryPlace, { wallTop: string; wallBottom: string; light: string }> = {
  home: { wallTop: '#dcc6a6', wallBottom: '#a6855f', light: '#fff0cc' },
  school: { wallTop: '#d5d4c2', wallBottom: '#9da394', light: '#fff4d2' },
  classroom: { wallTop: '#c9cbb2', wallBottom: '#8e967f', light: '#fff5d4' },
  street: { wallTop: '#e7b98b', wallBottom: '#a9705a', light: '#ffe2b8' },
};

const SKIN: Record<StoryCharacterId, { base: string; shade: string; hair: string }> = {
  boy: { base: '#bd8259', shade: '#96613d', hair: '#1d1613' },
  girl: { base: '#c68d63', shade: '#9c6742', hair: '#211813' },
  student: { base: '#bb8058', shade: '#93603c', hair: '#1e1714' },
  father: { base: '#ae7149', shade: '#885330', hair: '#221a17' },
  mother: { base: '#c38a60', shade: '#9a663f', hair: '#201713' },
  teacher: { base: '#b77c53', shade: '#8f5d39', hair: '#2a211d' },
};

const OUTFIT: Record<StoryCharacterId, { cloth: string; shade: string; trim: string }> = {
  boy: { cloth: '#a7c4de', shade: '#7c9cba', trim: '#e2edf7' },
  girl: { cloth: '#c9d7e4', shade: '#9fb2c4', trim: '#eef4fa' },
  student: { cloth: '#a7c4de', shade: '#7c9cba', trim: '#e2edf7' },
  father: { cloth: '#7c8770', shade: '#5d6752', trim: '#929c86' },
  mother: { cloth: '#2f7c82', shade: '#215a60', trim: '#d8a951' },
  teacher: { cloth: '#7e6a92', shade: '#5f4e70', trim: '#d8c48f' },
};

const CHAR_ORDER: StoryCharacterId[] = ['boy', 'girl', 'student', 'teacher', 'father', 'mother'];
const FAMILY_POSITIONS: Record<number, number[]> = {
  1: [0.54],
  2: [0.35, 0.67],
  3: [0.225, 0.505, 0.775],
  4: [0.15, 0.38, 0.62, 0.85],
};

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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

export function compileStory(spec: SceneSpec, W: number, H: number, R: number, _mods: Set<string>, rng: () => number): StoryData {
  const story = spec.story!;
  const portrait = H > W;
  const ordered = [...new Set(story.characters)].sort((a, b) => CHAR_ORDER.indexOf(a) - CHAR_ORDER.indexOf(b));
  if (ordered.length === 0) ordered.push('boy');
  const n = Math.min(4, ordered.length);
  const fracs = FAMILY_POSITIONS[n] ?? FAMILY_POSITIONS[4];
  let xs = fracs.slice(0, n);
  // A single child in a school shot stands to the right so the result board stays clear.
  if (n === 1 && (story.place === 'school' || story.place === 'classroom')) xs = [0.66];
  if (n === 1 && story.place === 'home') xs = [0.52];

  const baseS = [0.98, 1.02, 0.92, 0.83][n - 1] ?? 0.83;
  const s = baseS * (portrait ? 0.98 : 1);
  const baseY = H - R * 0.012;
  const hr = R * 0.073 * s;
  const hcY = baseY - R * 0.8 * s;
  const shoulderY = hcY + hr * 1.74;

  const slots: StorySlot[] = ordered.slice(0, n).map((id, index) => ({
    index,
    id,
    x: xs[index] * W,
    s,
    baseY,
    hr,
    hcY,
    shoulderY,
    phase: rng() * TAU,
  }));

  const winW = portrait ? W * 0.36 : W * 0.24;
  const winH = portrait ? H * 0.19 : H * 0.42;
  const windowRect = {
    x: portrait ? W * 0.56 : W * 0.69,
    y: portrait ? H * 0.055 : H * 0.085,
    w: winW,
    h: winH,
  };
  const boardW = portrait ? W * 0.52 : W * 0.33;
  const boardH = portrait ? H * 0.2 : H * 0.47;
  const board = {
    x: portrait ? W * 0.07 : W * 0.045,
    y: portrait ? H * 0.055 : H * 0.14,
    w: boardW,
    h: boardH,
  };

  return {
    story,
    slots,
    window: windowRect,
    board,
    era: '',
    warmth: 0.5 + (rng() - 0.5) * 0.3,
  };
}

/* ----------------------------- Backdrops ----------------------------- */

function drawWindow(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, lit = true): void {
  const d = cs.data as StoryData;
  const { x, y, w, h } = d.window;
  const R = cs.R;
  // Frame.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = R * 0.04;
  ctx.shadowOffsetY = R * 0.012;
  ctx.fillStyle = '#573b28';
  rr(ctx, x - R * 0.014, y - R * 0.014, w + R * 0.028, h + R * 0.028, R * 0.012);
  ctx.fill();
  ctx.restore();

  // Daylight glass.
  const glass = ctx.createLinearGradient(x, y, x, y + h);
  glass.addColorStop(0, lit ? '#fff8e4' : '#3a4560');
  glass.addColorStop(0.55, lit ? '#ffe4b2' : '#27304a');
  glass.addColorStop(1, lit ? '#f4c27c' : '#1b2236');
  ctx.fillStyle = glass;
  ctx.fillRect(x, y, w, h);

  // A soft hint of trees outside.
  if (lit) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = 'rgba(88,124,80,0.38)';
    for (let i = 0; i < 5; i++) {
      const bx = x + w * (0.1 + i * 0.2) + Math.sin(t * 0.25 + i) * w * 0.01;
      const by = y + h * 0.98;
      ctx.beginPath();
      ctx.ellipse(bx, by - h * 0.16, w * 0.14, h * 0.24, 0, 0, TAU);
      ctx.fill();
    }
    // Light bloom.
    const bloom = ctx.createRadialGradient(x + w * 0.7, y + h * 0.2, 0, x + w * 0.7, y + h * 0.2, w * 0.9);
    bloom.addColorStop(0, 'rgba(255,252,235,0.85)');
    bloom.addColorStop(1, 'rgba(255,252,235,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  // Bars.
  ctx.strokeStyle = '#4a3121';
  ctx.lineWidth = Math.max(2, R * 0.006);
  const cols = w > h ? 3 : 2;
  for (let i = 1; i < cols; i++) {
    const gx = x + (w * i) / cols;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.5);
  ctx.lineTo(x + w, y + h * 0.5);
  ctx.stroke();

  // Curtain.
  const cw = w * 0.24;
  const cur = ctx.createLinearGradient(x - cw, y, x, y + h);
  cur.addColorStop(0, '#8f4a3a');
  cur.addColorStop(0.5, '#b4634c');
  cur.addColorStop(1, '#7a3b2f');
  ctx.fillStyle = lit ? cur : '#4a2f33';
  ctx.beginPath();
  ctx.moveTo(x - R * 0.02, y - R * 0.03);
  ctx.lineTo(x + cw * 0.55, y - R * 0.03);
  ctx.quadraticCurveTo(x + cw * 0.2, y + h * 0.4, x + cw * 0.42, y + h * 0.55);
  ctx.quadraticCurveTo(x + cw * 0.1, y + h * 0.78, x + cw * 0.28, y + h + R * 0.03);
  ctx.lineTo(x - R * 0.02, y + h + R * 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = Math.max(1.5, R * 0.004);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x - R * 0.01 + cw * (0.1 + i * 0.12), y);
    ctx.quadraticCurveTo(x + cw * (0.08 + i * 0.1), y + h * 0.5, x + cw * (0.06 + i * 0.1), y + h);
    ctx.stroke();
  }
}

function drawCeilingFan(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, cx: number, cy: number, size: number, speed = 1): void {
  const R = cs.R;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#3d332b';
  ctx.lineWidth = Math.max(2, R * 0.007);
  ctx.beginPath();
  ctx.moveTo(0, -cy);
  ctx.lineTo(0, 0);
  ctx.stroke();
  ctx.fillStyle = '#3d332b';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.1, size * 0.16, size * 0.13, 0, 0, TAU);
  ctx.fill();
  const ang = t * 2.4 * speed;
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(ang + (i * TAU) / 3);
    ctx.fillStyle = 'rgba(50,42,36,0.78)';
    ctx.beginPath();
    ctx.moveTo(size * 0.1, -size * 0.07);
    ctx.lineTo(size * 1.05, -size * 0.15);
    ctx.quadraticCurveTo(size * 1.14, 0, size * 1.05, size * 0.15);
    ctx.lineTo(size * 0.1, size * 0.07);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawHome(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R } = cs;
  const d = cs.data as StoryData;
  const story = d.story;
  const time: TimeKey = story.time;
  const evening = time === 'dusk' || time === 'night';
  const top = evening ? '#c39a76' : '#dfcaac';
  const bottom = evening ? '#8b684b' : '#aa8a65';

  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, top);
  wall.addColorStop(0.6, mix(top, bottom, 0.55));
  wall.addColorStop(1, bottom);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);

  // Soft light pool.
  const glow = ctx.createRadialGradient(W * 0.62, H * 0.28, 0, W * 0.62, H * 0.28, R * 0.95);
  glow.addColorStop(0, rgba(evening ? '#ffd9a0' : '#fff3d6', 0.5));
  glow.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Skirting board.
  ctx.fillStyle = evening ? '#6d4a33' : '#7d5a3e';
  ctx.fillRect(0, H * 0.9, W, H * 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, H * 0.9, W, Math.max(2, R * 0.005));

  drawWindow(ctx, cs, t, true);
  // Warm light shaft from the window.
  ctx.save();
  const wx = d.window.x;
  const wy = d.window.y + d.window.h * 0.3;
  const shaft = ctx.createLinearGradient(wx, wy, wx - W * 0.36, H);
  shaft.addColorStop(0, 'rgba(255,236,190,0.28)');
  shaft.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = shaft;
  ctx.beginPath();
  ctx.moveTo(wx, wy);
  ctx.lineTo(wx + d.window.w * 0.5, wy);
  ctx.lineTo(W * 0.52, H);
  ctx.lineTo(W * 0.1, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Wall clock.
  const ct = d.window.y + R * 0.14;
  const clkX = W * 0.11;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = R * 0.03;
  ctx.fillStyle = '#f4eee0';
  ctx.beginPath();
  ctx.arc(clkX, ct, R * 0.062, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#4a3628';
  ctx.lineWidth = R * 0.012;
  ctx.beginPath();
  ctx.arc(clkX, ct, R * 0.062, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#2e221a';
  ctx.lineWidth = R * 0.006;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(clkX, ct);
  ctx.lineTo(clkX + Math.cos(t * 0.05) * R * 0.03, ct + Math.sin(t * 0.05) * R * 0.03);
  ctx.moveTo(clkX, ct);
  ctx.lineTo(clkX + Math.cos(1.4) * R * 0.045, ct + Math.sin(1.4) * R * 0.045);
  ctx.stroke();

  // Wall calendar. Shows the story year when the writer gave one.
  const calW = R * 0.145;
  const calH = R * 0.185;
  const calX = W * 0.045;
  const calY = H * 0.34;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = R * 0.025;
  ctx.shadowOffsetY = R * 0.006;
  ctx.fillStyle = '#f7f2e6';
  ctx.fillRect(calX, calY, calW, calH);
  ctx.restore();
  ctx.fillStyle = '#a53b32';
  ctx.fillRect(calX, calY, calW, calH * 0.22);
  ctx.fillStyle = '#fff5e8';
  ctx.font = `700 ${Math.round(R * 0.024)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAY', calX + calW / 2, calY + calH * 0.11);
  ctx.fillStyle = '#3b2c22';
  ctx.font = `600 ${Math.round(R * 0.036)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(story.era ?? '2014', calX + calW / 2, calY + calH * 0.42);
  ctx.fillStyle = 'rgba(70,55,42,0.4)';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      ctx.beginPath();
      ctx.arc(calX + calW * (0.16 + c * 0.17), calY + calH * (0.6 + r * 0.11), R * 0.0045, 0, TAU);
      ctx.fill();
    }
  }

  // A small framed family photo.
  const fw = R * 0.13;
  const fh = R * 0.15;
  const fx = W * 0.045;
  const fy = H * 0.36 + calH + R * 0.05;
  if (fy + fh < H * 0.86) {
    ctx.fillStyle = '#4c3524';
    ctx.fillRect(fx, fy, fw, fh);
    const photo = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    photo.addColorStop(0, '#d9c6a8');
    photo.addColorStop(1, '#a88e70');
    ctx.fillStyle = photo;
    ctx.fillRect(fx + fw * 0.08, fy + fh * 0.08, fw * 0.84, fh * 0.84);
    // Three tiny figures in the photo.
    ctx.fillStyle = 'rgba(92,66,48,0.72)';
    [[0.33, 0.45, 0.1], [0.5, 0.4, 0.115], [0.68, 0.47, 0.09]].forEach(([px, py, pr]) => {
      ctx.beginPath();
      ctx.arc(fx + fw * px, fy + fh * py, fw * pr * 0.6, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(fx + fw * px, fy + fh * (py + 0.24), fw * pr, fh * pr * 1.05, 0, Math.PI, TAU);
      ctx.fill();
    });
  }

  drawCeilingFan(ctx, cs, t, W * 0.46, H * 0.015, R * 0.16, 1);
}

function drawResultBoard(ctx: CanvasRenderingContext2D, cs: CompiledScene, scan: number, found: number, t: number): void {
  const { R } = cs;
  const d = cs.data as StoryData;
  const { x, y, w, h } = d.board;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = R * 0.05;
  ctx.shadowOffsetY = R * 0.012;
  ctx.fillStyle = '#5d3f29';
  rr(ctx, x - R * 0.018, y - R * 0.018, w + R * 0.036, h + R * 0.036, R * 0.012);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#b48857';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(90,60,35,0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const px = x + ((i * 73) % w);
    const py = y + ((i * 131) % h);
    ctx.beginPath();
    ctx.arc(px, py, R * 0.004, 0, TAU);
    ctx.stroke();
  }

  // Pinned result sheet.
  const pw = w * 0.82;
  const ph = h * 0.8;
  const px = x + (w - pw) / 2;
  const py = y + (h - ph) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = R * 0.025;
  ctx.shadowOffsetY = R * 0.008;
  ctx.fillStyle = '#f8f3e5';
  ctx.fillRect(px, py, pw, ph);
  ctx.restore();
  // Pins.
  ctx.fillStyle = '#b23b32';
  [[0.12, 0.04], [0.88, 0.04]].forEach(([fx, fy]) => {
    ctx.beginPath();
    ctx.arc(px + pw * fx, py + ph * fy, R * 0.009, 0, TAU);
    ctx.fill();
  });

  const cx = px + pw / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#26364a';
  ctx.font = `700 ${Math.round(R * 0.03)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('BOARD RESULT', cx, py + ph * 0.12);
  ctx.fillStyle = 'rgba(60,50,40,0.65)';
  ctx.font = `600 ${Math.round(R * 0.017)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('SECONDARY EXAMINATION · MAY 2014', cx, py + ph * 0.2);
  ctx.strokeStyle = 'rgba(60,50,40,0.4)';
  ctx.lineWidth = Math.max(1, R * 0.0025);
  ctx.beginPath();
  ctx.moveTo(px + pw * 0.1, py + ph * 0.25);
  ctx.lineTo(px + pw * 0.9, py + ph * 0.25);
  ctx.stroke();

  const rows = ['11', '12', '13', '14', '15', '16'];
  const marks = ['68%', '57%', '61%', '42%', '73%', '49%'];
  const rowTop = py + ph * 0.31;
  const rowH = (ph * 0.6) / rows.length;
  const scanIdx = scan > 0 ? Math.min(rows.length - 1, Math.floor(scan * rows.length)) : -1;
  const target = 3;
  for (let i = 0; i < rows.length; i++) {
    const ry = rowTop + i * rowH + rowH / 2;
    const isTarget = i === target;
    if (isTarget && found > 0.05) {
      ctx.fillStyle = rgba('#c0392b', 0.16 * found);
      ctx.fillRect(px + pw * 0.06, ry - rowH * 0.42, pw * 0.88, rowH * 0.84);
    } else if (i === scanIdx && scan > 0 && found < 0.5) {
      ctx.fillStyle = 'rgba(214,168,80,0.3)';
      ctx.fillRect(px + pw * 0.06, ry - rowH * 0.4, pw * 0.88, rowH * 0.8);
    }
    ctx.fillStyle = isTarget && found > 0.3 ? '#a52e25' : '#3d3229';
    ctx.font = `${isTarget && found > 0.3 ? 700 : 500} ${Math.round(R * 0.024)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`Roll ${rows[i]}`, px + pw * 0.12, ry);
    ctx.textAlign = 'right';
    ctx.fillText(marks[i], px + pw * 0.88, ry);
    ctx.strokeStyle = 'rgba(60,50,40,0.18)';
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.08, ry + rowH * 0.48);
    ctx.lineTo(px + pw * 0.92, ry + rowH * 0.48);
    ctx.stroke();
  }

  if (found > 0.1) {
    const ry = rowTop + target * rowH + rowH / 2;
    ctx.strokeStyle = rgba('#b8322a', 0.85 * found);
    ctx.lineWidth = Math.max(2, R * 0.006);
    ctx.beginPath();
    ctx.ellipse(cx, ry, pw * 0.36, rowH * 0.46, (1 - found) * 0.5, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  void t;
}

function drawSchool(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R } = cs;
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#d9d6c4');
  wall.addColorStop(0.62, '#b6b6a4');
  wall.addColorStop(1, '#8e8b7d');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);

  // Painted blue band (very common in Indian school corridors).
  ctx.fillStyle = '#4f7896';
  ctx.fillRect(0, H * 0.64, W, H * 0.075);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, H * 0.64, W, Math.max(2, R * 0.004));

  // Tiled floor.
  const floor = ctx.createLinearGradient(0, H * 0.86, 0, H);
  floor.addColorStop(0, '#8c8275');
  floor.addColorStop(1, '#5f574d');
  ctx.fillStyle = floor;
  ctx.fillRect(0, H * 0.86, W, H * 0.14);

  drawWindow(ctx, cs, t, true);
  drawResultBoard(ctx, cs, 0, 0, t);

  // Corridor arches / doors on the far right.
  ctx.fillStyle = 'rgba(96,76,56,0.38)';
  ctx.fillRect(W * 0.9, H * 0.34, W * 0.08, H * 0.52);

  drawCeilingFan(ctx, cs, t, W * 0.5, H * 0.01, R * 0.17, 1.25);
  void p;
}

function drawClassroom(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R } = cs;
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#cfd0b8');
  wall.addColorStop(1, '#8d947d');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);

  // Chalkboard.
  const bw = W * 0.52;
  const bh = H * 0.4;
  const bx = W * 0.06;
  const by = H * 0.14;
  ctx.fillStyle = '#5a4028';
  rr(ctx, bx - R * 0.015, by - R * 0.015, bw + R * 0.03, bh + R * 0.03, R * 0.01);
  ctx.fill();
  const board = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
  board.addColorStop(0, '#2f4b3c');
  board.addColorStop(1, '#253c30');
  ctx.fillStyle = board;
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = 'rgba(245,242,225,0.82)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(R * 0.062)}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`;
  ctx.fillText('RESULT', bx + bw / 2, by + bh * 0.34);
  ctx.font = `500 ${Math.round(R * 0.03)}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`;
  ctx.fillText('Class XII · May 2014', bx + bw / 2, by + bh * 0.6);

  drawResultBoard(ctx, cs, 0, 0, t);
  drawCeilingFan(ctx, cs, t, W * 0.56, H * 0.01, R * 0.17, 1.1);

  // Desks in the foreground.
  ctx.fillStyle = '#6b4a30';
  ctx.fillRect(0, H * 0.9, W, H * 0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(0, H * 0.9, W, Math.max(2, R * 0.005));
  void p;
}

function drawStreet(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const { W, H, R } = cs;
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#e8b98c');
  sky.addColorStop(1, '#f3d3a7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgba('#fff1cf', 0.85);
  ctx.beginPath();
  ctx.arc(W * 0.76, H * 0.24, R * 0.09, 0, TAU);
  ctx.fill();

  // Distant buildings.
  ctx.fillStyle = '#a9775c';
  for (let i = 0; i < 7; i++) {
    const bw = W * 0.12;
    const bh = H * (0.2 + ((i * 37) % 5) * 0.045);
    const bx = i * W * 0.145 - W * 0.02;
    ctx.fillRect(bx, H * 0.66 - bh, bw, bh);
    ctx.fillStyle = 'rgba(60,42,32,0.35)';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) ctx.fillRect(bx + bw * (0.18 + c * 0.44), H * 0.66 - bh + bh * (0.14 + r * 0.26), bw * 0.18, bh * 0.12);
    ctx.fillStyle = '#a9775c';
  }
  // Road.
  const road = ctx.createLinearGradient(0, H * 0.66, 0, H);
  road.addColorStop(0, '#8b7668');
  road.addColorStop(1, '#5d4e45');
  ctx.fillStyle = road;
  ctx.fillRect(0, H * 0.66, W, H * 0.34);
  ctx.strokeStyle = 'rgba(255,240,210,0.4)';
  ctx.lineWidth = R * 0.012;
  ctx.setLineDash([R * 0.08, R * 0.07]);
  ctx.beginPath();
  ctx.moveTo(0, H * 0.86);
  ctx.lineTo(W, H * 0.86);
  ctx.stroke();
  ctx.setLineDash([]);

  // Tree on one side.
  ctx.fillStyle = '#5b4027';
  ctx.fillRect(W * 0.06, H * 0.42, W * 0.02, H * 0.44);
  ctx.fillStyle = '#5f7c4c';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(W * 0.07 + Math.sin(t * 0.4 + i) * R * 0.006, H * 0.38 - i * R * 0.035, R * (0.1 - i * 0.008), R * 0.085, i, 0, TAU);
    ctx.fill();
  }
  void p;
}

/* ------------------------------- People ------------------------------- */

interface PaperGeom {
  w: number;
  h: number;
}

function paperSize(R: number): PaperGeom {
  return { w: R * 0.235, h: R * 0.3 };
}

function envelope(paper: PaperState, R: number): { l: number; r: number; t: number; b: number } {
  const { w, h } = paperSize(R);
  const cx = Math.cos(paper.rot);
  const sx = Math.sin(paper.rot);
  const hw = (w * paper.scale) / 2;
  const hh = (h * paper.scale) / 2;
  // Corners of the paper in screen space.
  const corner = (dx: number, dy: number) => ({
    x: paper.x + dx * cx - dy * sx,
    y: paper.y + dx * sx + dy * cx,
  });
  const a = corner(-hw, hh);
  const b = corner(hw, hh);
  const c = corner(-hw, -hh);
  const dd = corner(hw, -hh);
  return {
    l: (a.x + c.x) / 2,
    r: (b.x + dd.x) / 2,
    t: (c.x + dd.x + a.x + b.x) / 4,
    b: (a.y + b.y) / 2,
  };
}

function drawMarksheet(ctx: CanvasRenderingContext2D, paper: PaperState, R: number, score: string | undefined): void {
  if (!paper.visible || paper.alpha <= 0.01) return;
  const { w, h } = paperSize(R);
  ctx.save();
  ctx.globalAlpha = paper.alpha;
  ctx.translate(paper.x, paper.y);
  ctx.rotate(paper.rot);
  ctx.scale(paper.scale, paper.scale);

  // Paper shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = R * 0.04;
  ctx.shadowOffsetY = R * 0.014;
  ctx.fillStyle = '#f7f1e2';
  rr(ctx, -w / 2, -h / 2, w, h, R * 0.008);
  ctx.fill();
  ctx.restore();

  const left = -w / 2;
  const top = -h / 2;
  // Header band.
  ctx.fillStyle = '#2e4358';
  ctx.fillRect(left, top, w, h * 0.16);
  ctx.fillStyle = '#fdf8ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(w * 0.085)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('STATEMENT OF MARKS', 0, top + h * 0.08);

  ctx.fillStyle = 'rgba(70,55,40,0.72)';
  ctx.font = `600 ${Math.round(w * 0.058)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('SECONDARY BOARD · MAY 2014', 0, top + h * 0.23);
  ctx.fillStyle = 'rgba(70,55,40,0.35)';
  ctx.fillRect(left + w * 0.1, top + h * 0.28, w * 0.8, Math.max(1, R * 0.0025));

  const rows = [
    ['ENGLISH', '48'],
    ['MATHEMATICS', '36'],
    ['SCIENCE', '44'],
    ['SOCIAL STUDIES', '41'],
    ['LANGUAGE', '43'],
  ];
  const rowStart = top + h * 0.34;
  const rowStep = h * 0.075;
  const scanRow = paper.scan > 0 ? Math.min(rows.length - 1, Math.floor(paper.scan * rows.length)) : -1;
  for (let i = 0; i < rows.length; i++) {
    const ry = rowStart + i * rowStep;
    if (scanRow === i && paper.found < 0.5) {
      ctx.fillStyle = 'rgba(222,174,80,0.34)';
      ctx.fillRect(left + w * 0.07, ry - rowStep * 0.42, w * 0.86, rowStep * 0.82);
    }
    ctx.fillStyle = '#42362c';
    ctx.textAlign = 'left';
    ctx.font = `500 ${Math.round(w * 0.062)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(rows[i][0], left + w * 0.11, ry);
    ctx.textAlign = 'right';
    ctx.font = `600 ${Math.round(w * 0.062)}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(rows[i][1], left + w * 0.89, ry);
    ctx.strokeStyle = 'rgba(70,55,40,0.16)';
    ctx.lineWidth = Math.max(1, R * 0.0018);
    ctx.beginPath();
    ctx.moveTo(left + w * 0.09, ry + rowStep * 0.46);
    ctx.lineTo(left + w * 0.91, ry + rowStep * 0.46);
    ctx.stroke();
  }

  // Big score.
  const pct = score ?? '—';
  const sy = top + h * 0.8;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b02f27';
  ctx.font = `800 ${Math.round(w * 0.2)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(pct, 0, sy);
  ctx.strokeStyle = rgba('#b02f27', 0.8);
  ctx.lineWidth = Math.max(2, w * 0.016);
  ctx.beginPath();
  ctx.ellipse(0, sy, w * 0.23, h * 0.09, -0.08, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(70,55,40,0.7)';
  ctx.font = `600 ${Math.round(w * 0.05)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText('AGGREGATE', 0, top + h * 0.65);

  ctx.restore();
}

interface PersonArgs {
  slot: StorySlot;
  R: number;
  expr: ExprName;
  look: Look;
  blink: number;
  bob: number;
  gestureHands: { x: number; y: number; side: -1 | 1 }[];
}

function drawArm(ctx: CanvasRenderingContext2D, slot: StorySlot, outfit: { cloth: string; shade: string; trim: string }, hand: { x: number; y: number; side: -1 | 1 }): void {
  const { hr } = slot;
  const sx = slot.x + hand.side * hr * 1.72;
  const sy = slot.shoulderY + hr * 0.62;
  const elbowX = sx + (hand.x - sx) * 0.5 + hand.side * hr * 0.22;
  const elbowY = sy + (hand.y - sy) * 0.42 + hr * 0.72;
  const skin = SKIN[slot.id];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = outfit.shade;
  ctx.lineWidth = hr * 0.66;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(elbowX, elbowY, hand.x, hand.y);
  ctx.stroke();
  ctx.strokeStyle = outfit.cloth;
  ctx.lineWidth = hr * 0.58;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(elbowX, elbowY, hand.x, hand.y);
  ctx.stroke();
  // Forearm skin near the hand.
  const t = 0.84;
  const mx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * elbowX + t * t * hand.x;
  const my = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * elbowY + t * t * hand.y;
  ctx.strokeStyle = skin.base;
  ctx.lineWidth = hr * 0.42;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(hand.x, hand.y);
  ctx.stroke();
  // Palm and fingers.
  ctx.fillStyle = skin.base;
  ctx.beginPath();
  ctx.ellipse(hand.x, hand.y, hr * 0.3, hr * 0.27, -0.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = skin.shade;
  ctx.lineWidth = Math.max(1, hr * 0.035);
  ctx.beginPath();
  ctx.moveTo(hand.x - hr * 0.12, hand.y - hr * 0.12);
  ctx.lineTo(hand.x + hr * 0.12, hand.y + hr * 0.1);
  ctx.stroke();
  ctx.restore();
}

function drawPerson(ctx: CanvasRenderingContext2D, a: PersonArgs): void {
  const { slot, R, expr, look } = a;
  const { id, hr, x, baseY, hcY, shoulderY } = slot;
  const e = EXPR[expr];
  const skin = SKIN[id];
  const outfit = OUTFIT[id];
  const topY = shoulderY - baseY;
  const sw = hr * 2.08;
  const bob = a.bob;

  ctx.save();
  ctx.translate(x, baseY);

  // Soft shadow behind the body.
  ctx.save();
  ctx.fillStyle = 'rgba(40,25,15,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, topY + hr * 2.5, sw * 0.95, hr * 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Torso.
  ctx.beginPath();
  ctx.moveTo(-sw, 0);
  ctx.lineTo(-sw, topY + hr * 0.62);
  ctx.quadraticCurveTo(-sw, topY, -sw + hr * 0.7, topY);
  ctx.lineTo(sw - hr * 0.7, topY);
  ctx.quadraticCurveTo(sw, topY, sw, topY + hr * 0.62);
  ctx.lineTo(sw, 0);
  ctx.closePath();
  const cloth = ctx.createLinearGradient(-sw, topY, sw, 0);
  cloth.addColorStop(0, outfit.shade);
  cloth.addColorStop(0.42, outfit.cloth);
  cloth.addColorStop(1, outfit.shade);
  ctx.fillStyle = cloth;
  ctx.fill();

  // Clothing details.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-sw, 0);
  ctx.lineTo(-sw, topY + hr * 0.62);
  ctx.quadraticCurveTo(-sw, topY, -sw + hr * 0.7, topY);
  ctx.lineTo(sw - hr * 0.7, topY);
  ctx.quadraticCurveTo(sw, topY, sw, topY + hr * 0.62);
  ctx.lineTo(sw, 0);
  ctx.closePath();
  ctx.clip();

  if (id === 'mother' || id === 'teacher') {
    // Saree pallu draped over one shoulder.
    ctx.fillStyle = outfit.cloth;
    ctx.beginPath();
    ctx.moveTo(-sw * 1.05, topY + hr * 2.4);
    ctx.quadraticCurveTo(-sw * 0.7, topY + hr * 1.2, -sw * 0.28, topY + hr * 0.15);
    ctx.lineTo(-hr * 0.1, topY + hr * 1.7);
    ctx.quadraticCurveTo(-sw * 0.55, topY + hr * 3.2, -sw * 0.8, 10);
    ctx.closePath();
    ctx.fill();
    // Gold border.
    ctx.strokeStyle = outfit.trim;
    ctx.lineWidth = hr * 0.16;
    ctx.beginPath();
    ctx.moveTo(-sw * 1.05, topY + hr * 2.4);
    ctx.quadraticCurveTo(-sw * 0.7, topY + hr * 1.2, -sw * 0.28, topY + hr * 0.15);
    ctx.stroke();
    // Fine fold lines.
    ctx.strokeStyle = 'rgba(0,0,0,0.13)';
    ctx.lineWidth = Math.max(1, hr * 0.035);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-sw * (0.9 - i * 0.14), topY + hr * (2 + i * 0.9));
      ctx.quadraticCurveTo(-sw * 0.6, 0, -sw * (0.7 - i * 0.12), 0);
      ctx.stroke();
    }
  } else if (id === 'father') {
    // Kurta placket and buttons.
    ctx.strokeStyle = outfit.trim;
    ctx.lineWidth = hr * 0.11;
    ctx.beginPath();
    ctx.moveTo(hr * 0.28, topY + hr * 0.9);
    ctx.lineTo(hr * 0.16, 0);
    ctx.stroke();
    ctx.fillStyle = outfit.trim;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(hr * (0.27 - i * 0.035), topY + hr * (1.5 + i * 1.3), hr * 0.075, 0, TAU);
      ctx.fill();
    }
    // Shoulder shading fold.
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = hr * 0.06;
    ctx.beginPath();
    ctx.moveTo(sw * 0.55, topY + hr * 0.7);
    ctx.quadraticCurveTo(sw * 0.35, topY + hr * 2.2, sw * 0.48, 0);
    ctx.stroke();
  } else {
    // School shirt: collar and placket.
    ctx.fillStyle = outfit.trim;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.62, topY + hr * 0.08);
    ctx.lineTo(-hr * 0.2, topY + hr * 0.72);
    ctx.lineTo(-hr * 0.58, topY + hr * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hr * 0.62, topY + hr * 0.08);
    ctx.lineTo(hr * 0.2, topY + hr * 0.72);
    ctx.lineTo(hr * 0.58, topY + hr * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba('#2c4a66', 0.4);
    ctx.lineWidth = Math.max(1, hr * 0.035);
    ctx.beginPath();
    ctx.moveTo(hr * 0.03, topY + hr * 0.75);
    ctx.lineTo(hr * 0.03, 0);
    ctx.stroke();
    if (id === 'girl') {
      // Dupatta / scarf.
      ctx.fillStyle = 'rgba(235,240,246,0.75)';
      ctx.beginPath();
      ctx.moveTo(-hr * 0.5, topY + hr * 0.1);
      ctx.quadraticCurveTo(-hr * 0.9, topY + hr * 1.6, -hr * 0.3, topY + hr * 2.8);
      ctx.lineTo(hr * 0.22, topY + hr * 2.7);
      ctx.quadraticCurveTo(-hr * 0.1, topY + hr * 1.4, hr * 0.5, topY + hr * 0.1);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Neck.
  const neckTop = hcY + hr * 0.62 - baseY;
  const neckGrad = ctx.createLinearGradient(0, neckTop, 0, topY + hr * 0.4);
  neckGrad.addColorStop(0, skin.shade);
  neckGrad.addColorStop(1, skin.base);
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(-hr * 0.34, neckTop);
  ctx.lineTo(hr * 0.34, neckTop);
  ctx.quadraticCurveTo(hr * 0.4, topY + hr * 0.4, hr * 0.5, topY + hr * 0.55);
  ctx.lineTo(-hr * 0.5, topY + hr * 0.55);
  ctx.quadraticCurveTo(-hr * 0.4, topY + hr * 0.4, -hr * 0.34, neckTop);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Head group.
  const hcX = x + look.x * hr * 0.12 + Math.sin(look.tilt) * hr * 0.2;
  const hcYNow = hcY + bob + e.down * hr * 0.16;
  ctx.save();
  ctx.translate(x + Math.sin(look.tilt) * hr * 0.15, hcY + bob + e.down * hr * 0.12);
  ctx.rotate(look.tilt);

  // Mother / teacher hair bun behind the head.
  if (id === 'mother' || id === 'teacher' || id === 'girl') {
    ctx.fillStyle = skin.hair;
    ctx.beginPath();
    ctx.ellipse(-hr * 0.86, -hr * 0.14, hr * 0.42, hr * 0.46, -0.35, 0, TAU);
    ctx.fill();
    if (id === 'girl') {
      // Plait down the shoulder.
      ctx.beginPath();
      ctx.moveTo(hr * 0.75, hr * 0.45);
      ctx.quadraticCurveTo(hr * 1.25, hr * 1.2, hr * 0.9, hr * 2.2);
      ctx.quadraticCurveTo(hr * 1.35, hr * 1.3, hr * 1.05, hr * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Ears.
  ctx.fillStyle = skin.shade;
  ctx.beginPath();
  ctx.ellipse(-hr * 0.96, hr * 0.06, hr * 0.17, hr * 0.27, 0, 0, TAU);
  ctx.ellipse(hr * 0.96, hr * 0.06, hr * 0.17, hr * 0.27, 0, 0, TAU);
  ctx.fill();

  // Face.
  const faceW = hr * 0.98;
  const faceH = hr * 1.16;
  const face = ctx.createLinearGradient(-faceW, -faceH, faceW, faceH);
  face.addColorStop(0, mix(skin.base, '#ffe7cc', 0.24));
  face.addColorStop(0.55, skin.base);
  face.addColorStop(1, skin.shade);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(0, -faceH);
  ctx.bezierCurveTo(faceW * 1.02, -faceH, faceW * 1.04, -faceH * 0.1, faceW * 0.9, faceH * 0.34);
  ctx.bezierCurveTo(faceW * 0.78, faceH * 0.88, faceW * 0.36, faceH * 1.04, 0, faceH * 1.05);
  ctx.bezierCurveTo(-faceW * 0.36, faceH * 1.04, -faceW * 0.78, faceH * 0.88, -faceW * 0.9, faceH * 0.34);
  ctx.bezierCurveTo(-faceW * 1.04, -faceH * 0.1, -faceW * 1.02, -faceH, 0, -faceH);
  ctx.closePath();
  ctx.fill();

  // Cheek warmth.
  ctx.fillStyle = 'rgba(190,96,72,0.12)';
  ctx.beginPath();
  ctx.ellipse(-faceW * 0.55, faceH * 0.28, faceW * 0.24, faceH * 0.14, 0, 0, TAU);
  ctx.ellipse(faceW * 0.55, faceH * 0.28, faceW * 0.24, faceH * 0.14, 0, 0, TAU);
  ctx.fill();

  // Hair on top.
  ctx.fillStyle = skin.hair;
  ctx.beginPath();
  if (id === 'boy' || id === 'student') {
    ctx.moveTo(-faceW * 1.02, -faceH * 0.24);
    ctx.quadraticCurveTo(-faceW * 1.14, -faceH * 1.16, -faceW * 0.1, -faceH * 1.1);
    ctx.quadraticCurveTo(faceW * 1.08, -faceH * 1.18, faceW * 1.03, -faceH * 0.28);
    ctx.quadraticCurveTo(faceW * 0.86, -faceH * 0.66, faceW * 0.4, -faceH * 0.68);
    ctx.quadraticCurveTo(-faceW * 0.05, -faceH * 0.58, -faceW * 0.36, -faceH * 0.72);
    ctx.quadraticCurveTo(-faceW * 0.8, -faceH * 0.64, -faceW * 1.02, -faceH * 0.24);
  } else if (id === 'girl') {
    ctx.moveTo(-faceW * 1.03, -faceH * 0.2);
    ctx.quadraticCurveTo(-faceW * 1.12, -faceH * 1.16, 0, -faceH * 1.12);
    ctx.quadraticCurveTo(faceW * 1.12, -faceH * 1.16, faceW * 1.03, -faceH * 0.2);
    ctx.quadraticCurveTo(faceW * 0.82, -faceH * 0.66, 0, -faceH * 0.7);
    ctx.quadraticCurveTo(-faceW * 0.82, -faceH * 0.66, -faceW * 1.03, -faceH * 0.2);
  } else {
    // Grown-ups: hair combed back, a touch of grey at the temples.
    ctx.moveTo(-faceW * 1.03, -faceH * 0.26);
    ctx.quadraticCurveTo(-faceW * 1.08, -faceH * 1.14, 0, -faceH * 1.08);
    ctx.quadraticCurveTo(faceW * 1.08, -faceH * 1.14, faceW * 1.03, -faceH * 0.26);
    ctx.quadraticCurveTo(faceW * 0.82, -faceH * 0.6, faceW * 0.44, -faceH * 0.62);
    ctx.quadraticCurveTo(0, -faceH * 0.64, -faceW * 0.44, -faceH * 0.62);
    ctx.quadraticCurveTo(-faceW * 0.82, -faceH * 0.6, -faceW * 1.03, -faceH * 0.26);
  }
  ctx.closePath();
  ctx.fill();
  if (id === 'father' || id === 'mother' || id === 'teacher') {
    ctx.fillStyle = 'rgba(155,148,138,0.55)';
    ctx.beginPath();
    ctx.ellipse(-faceW * 0.86, -faceH * 0.42, faceW * 0.16, faceH * 0.2, 0.3, 0, TAU);
    ctx.ellipse(faceW * 0.86, -faceH * 0.42, faceW * 0.16, faceH * 0.2, -0.3, 0, TAU);
    ctx.fill();
  }

  // Features.
  const eyeY = -faceH * 0.02 + e.down * hr * 0.06;
  const eyeDX = faceW * 0.42;
  const eyeW = hr * 0.31;
  const eyeH = hr * 0.155 * e.eye;
  const browY = eyeY - hr * 0.36 - e.browRaise * hr * 0.1;
  const gx = look.x * hr * 0.09;
  const gy = look.y * hr * 0.05 + e.down * hr * 0.06;

  // Eyebrows.
  ctx.strokeStyle = skin.hair;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, hr * 0.075);
  for (const side of [-1, 1] as const) {
    const ex = side * eyeDX;
    const innerX = ex - side * eyeW * 0.62;
    const outerX = ex + side * eyeW * 0.62;
    const innerY = browY - e.browInner * hr * 0.15;
    const outerY = browY + e.browInner * hr * 0.03;
    ctx.beginPath();
    ctx.moveTo(innerX, innerY);
    ctx.quadraticCurveTo(ex, browY - hr * 0.07, outerX, outerY);
    ctx.stroke();
  }

  // Eyes.
  for (const side of [-1, 1] as const) {
    const ex = side * eyeDX + gx;
    const ey = eyeY + gy;
    if (a.blink > 0.35) {
      ctx.strokeStyle = '#3a251a';
      ctx.lineWidth = Math.max(1.5, hr * 0.055);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.8, ey);
      ctx.quadraticCurveTo(ex, ey + hr * 0.06, ex + eyeW * 0.8, ey);
      ctx.stroke();
    } else {
      // Sclera.
      ctx.fillStyle = '#f4ede2';
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, ey + hr * 0.015);
      ctx.quadraticCurveTo(ex, ey - eyeH * 1.25, ex + eyeW, ey + hr * 0.015);
      ctx.quadraticCurveTo(ex, ey + eyeH * 1.1, ex - eyeW, ey + hr * 0.015);
      ctx.closePath();
      ctx.fill();
      // Iris and pupil.
      ctx.fillStyle = '#4a2c1b';
      ctx.beginPath();
      ctx.arc(ex + gx * 0.35, ey + gy * 0.4, hr * 0.088, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#120c09';
      ctx.beginPath();
      ctx.arc(ex + gx * 0.35, ey + gy * 0.4, hr * 0.042, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(ex + gx * 0.35 - hr * 0.025, ey + gy * 0.4 - hr * 0.03, hr * 0.018, 0, TAU);
      ctx.fill();
      // Upper lid.
      ctx.strokeStyle = '#2e1c13';
      ctx.lineWidth = Math.max(1.2, hr * 0.045);
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, ey + hr * 0.015);
      ctx.quadraticCurveTo(ex, ey - eyeH * 1.3, ex + eyeW, ey + hr * 0.015);
      ctx.stroke();
    }
  }

  // Nose.
  ctx.strokeStyle = rgba(skin.shade, 0.65);
  ctx.lineWidth = Math.max(1.2, hr * 0.045);
  ctx.beginPath();
  ctx.moveTo(faceW * 0.02 + gx * 0.5, eyeY + hr * 0.12);
  ctx.quadraticCurveTo(faceW * 0.14 + gx * 0.6, eyeY + hr * 0.42, faceW * 0.04 + gx * 0.5, eyeY + hr * 0.5);
  ctx.quadraticCurveTo(-faceW * 0.02 + gx * 0.5, eyeY + hr * 0.56, -faceW * 0.08 + gx * 0.5, eyeY + hr * 0.48);
  ctx.stroke();

  // Moustache for the father.
  if (id === 'father') {
    const my = eyeY + hr * 0.66 + gy * 0.4;
    ctx.fillStyle = skin.hair;
    ctx.beginPath();
    ctx.moveTo(-hr * 0.36, my);
    ctx.quadraticCurveTo(-hr * 0.16, my - hr * 0.1, 0, my - hr * 0.04);
    ctx.quadraticCurveTo(hr * 0.16, my - hr * 0.1, hr * 0.36, my);
    ctx.quadraticCurveTo(hr * 0.14, my + hr * 0.11, 0, my + hr * 0.06);
    ctx.quadraticCurveTo(-hr * 0.14, my + hr * 0.11, -hr * 0.36, my);
    ctx.closePath();
    ctx.fill();
  }

  // Mouth.
  const mouthY = faceH * 0.58 + e.down * hr * 0.04;
  const mw = hr * 0.34;
  ctx.strokeStyle = mix(skin.shade, '#5c2c22', 0.55);
  ctx.lineWidth = Math.max(1.6, hr * 0.062);
  ctx.beginPath();
  ctx.moveTo(gx * 0.6 - mw, mouthY + e.mouth * hr * 0.03);
  ctx.quadraticCurveTo(gx * 0.6, mouthY + e.mouth * hr * 0.3, gx * 0.6 + mw, mouthY + e.mouth * hr * 0.03);
  ctx.stroke();
  if (e.mouth > 0.25) {
    ctx.strokeStyle = rgba('#7a3a2e', 0.55);
    ctx.lineWidth = Math.max(1.2, hr * 0.045);
    ctx.beginPath();
    ctx.moveTo(gx * 0.6 - mw * 0.8, mouthY + e.mouth * hr * 0.06);
    ctx.quadraticCurveTo(gx * 0.6, mouthY + e.mouth * hr * 0.2, gx * 0.6 + mw * 0.8, mouthY + e.mouth * hr * 0.06);
    ctx.stroke();
  }

  // A small maroon bindi on the mother and teacher.
  if (id === 'mother' || id === 'teacher') {
    ctx.fillStyle = '#8e2f2a';
    ctx.beginPath();
    ctx.arc(gx * 0.4, -faceH * 0.42, hr * 0.045, 0, TAU);
    ctx.fill();
  }

  // Glasses for the teacher.
  if (id === 'teacher') {
    ctx.strokeStyle = '#3a2f28';
    ctx.lineWidth = Math.max(1.4, hr * 0.045);
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.ellipse(side * eyeDX + gx, eyeY + gy, eyeW * 1.18, eyeH * 1.32 + hr * 0.05, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-eyeDX + gx + eyeW * 1.18, eyeY + gy);
    ctx.lineTo(eyeDX + gx - eyeW * 1.18, eyeY + gy);
    ctx.stroke();
  }

  // Small earrings for the mother.
  if (id === 'mother') {
    ctx.fillStyle = '#d9aa55';
    ctx.beginPath();
    ctx.arc(-hr * 0.98, hr * 0.34, hr * 0.085, 0, TAU);
    ctx.arc(hr * 0.98, hr * 0.34, hr * 0.085, 0, TAU);
    ctx.fill();
  }

  ctx.restore();

  // Arms and hands sit above the paper.
  for (const hand of a.gestureHands) drawArm(ctx, slot, outfit, hand);
  void R;
  void hcX;
  void hcYNow;
}

/* ----------------------------- Choreography ----------------------------- */

interface ShotState {
  exprs: ExprName[];
  looks: Look[];
  gestures: Gesture[];
  paper: PaperState;
  scan: number;
  found: number;
  push: number;
  focusX: number;
  boardActive: boolean;
}

function modulePaper(R: number, score?: string): PaperState {
  return { visible: false, x: 0, y: 0, rot: 0, scale: 1, alpha: 0, scan: 0, found: 0, score } as PaperState & { score?: string };
}

function paperLerp(a: PaperState, b: Partial<PaperState>, t: number): void {
  a.x = lerp(a.x, b.x ?? a.x, t);
  a.y = lerp(a.y, b.y ?? a.y, t);
  a.rot = lerp(a.rot, b.rot ?? a.rot, t);
  a.scale = lerp(a.scale, b.scale ?? a.scale, t);
  a.alpha = lerp(a.alpha, b.alpha ?? a.alpha, t);
}

function choreograph(cs: CompiledScene, localT: number, p: number): ShotState {
  const d = cs.data as StoryData;
  const story = d.story;
  const slots = d.slots;
  const R = cs.R;
  const has = (a: string) => story.actions.includes(a as never);
  const byId = (id: StoryCharacterId) => slots.find((s) => s.id === id);
  const kid = byId('boy') ?? byId('girl') ?? byId('student') ?? slots[0];
  const father = byId('father');
  const mother = byId('mother');

  const exprs: ExprName[] = slots.map(() => 'neutral');
  const looks: Look[] = slots.map(() => ({ x: 0, y: 0, tilt: 0 }));
  const gestures: Gesture[] = [];
  const paper = modulePaper(R, story.score);
  let scan = 0;
  let found = 0;
  let push = 0;
  let focusX = kid?.x ?? cs.W / 2;
  let boardActive = false;

  const chestY = (sl: StorySlot) => sl.shoulderY + sl.hr * 2.5;
  const { w: paperW, h: paperH } = paperSize(R);
  const holdAt = (sl: StorySlot): Partial<PaperState> => ({
    x: sl.x,
    y: chestY(sl),
    rot: 0,
    scale: 1,
    alpha: 1,
  });
  const holdHands = (sl: StorySlot, state: PaperState, kind: 'both' | 'right' | 'left' = 'both') => {
    const { w, h } = paperSize(R);
    const hw = (w * state.scale) / 2;
    const hh = (h * state.scale) / 2;
    const cos = Math.cos(state.rot);
    const sin = Math.sin(state.rot);
    const pt = (dx: number, dy: number) => ({ x: state.x + dx * cos - dy * sin, y: state.y + dx * sin + dy * cos });
    if (kind === 'both' || kind === 'left') {
      const q = pt(-hw * 0.82, hh * 0.55);
      gestures.push({ slot: sl.index, x: q.x, y: q.y, side: -1 });
    }
    if (kind === 'both' || kind === 'right') {
      const q = pt(hw * 0.82, hh * 0.55);
      gestures.push({ slot: sl.index, x: q.x, y: q.y, side: 1 });
    }
  };

  const looksLikeResult = has('search') || has('discover');
  const looksLikeFacing = has('hesitate') || has('hide') || has('show');
  const looksLikeFallout = has('disappointed') || has('handover') || has('silent') || (has('cry') && !!father && !!mother);

  if (looksLikeFallout && father && mother) {
    /* --- Shot type: father is disappointed, hands the paper to mother, silence. --- */
    const fall = smoothstep(0.08, 0.3, p) * (1 - smoothstep(0.85, 1, p));
    for (const sl of slots) {
      if (sl.id === 'father') exprs[sl.index] = 'disappointed';
      else if (sl.id === 'mother') exprs[sl.index] = 'sad';
      else exprs[sl.index] = 'sad';
    }
    looks[father.index] = { x: 0.15, y: -0.1, tilt: 0.02 + Math.sin(localT * 2.0) * 0.022 * (1 - p) };
    looks[mother.index] = { x: -0.55 * (1 - smoothstep(0.3, 0.6, p)), y: 0.35, tilt: -0.02 };
    const boy = byId('boy');
    if (boy) looks[boy.index] = { x: 0.35, y: 0.5, tilt: 0.07 };

    // Paper travels from father's hand to mother's hands.
    const handK = has('handover') ? smoothstep(0.3, 0.68, p) : 0;
    const fHold = { x: father.x + father.hr * 0.55, y: chestY(father) + father.hr * 0.1, rot: 0.05, scale: 1.02, alpha: 1 };
    const mHold = { x: mother.x, y: chestY(mother) - mother.hr * 0.06, rot: -0.03, scale: 1.05, alpha: 1 };
    Object.assign(paper, { visible: true, ...fHold });
    paperLerp(paper, mHold, handK);
    paper.y -= Math.sin(Math.PI * handK) * father.hr * 0.65;
    paper.rot += Math.sin(localT * 1.3) * 0.008 * fall;
    paper.found = 1;

    // Father's hand opens toward mother as he passes the paper.
    if (handK < 0.96) holdHands(father, paper, 'right');
    // Mother touches her chest in worry, then takes the paper with both hands.
    if (handK < 0.72) {
      gestures.push({
        slot: mother.index,
        x: mother.x + mother.hr * 0.1,
        y: mother.shoulderY + mother.hr * 1.55,
        side: 1,
      });
    }
    if (handK > 0.6) holdHands(mother, paper, 'both');
    // Silence settles: heads sink a little.
    const sink = has('silent') ? smoothstep(0.6, 1, p) : 0;
    if (handK > 0.95 && sink > 0) {
      looks[mother.index].y += sink * 0.35;
      looks[mother.index].tilt -= sink * 0.045;
      looks[father.index].tilt += sink * 0.05;
      looks[father.index].y += sink * 0.3;
      if (boy) looks[boy.index].tilt += sink * 0.05;
    }
    focusX = lerp(father.x, mother.x, handK);
    push = 0.15 + smoothstep(0.2, 1, p) * 0.35;
  } else if (looksLikeFacing && kid) {
    /* --- Shot type: the child hesitates, hides the paper, then shows the parents. --- */
    const parents = slots.filter((s) => s.id === 'father' || s.id === 'mother');
    const fatherS = byId('father');
    const motherS = byId('mother');
    const tHes = story.actions.includes('hesitate') ? 0.36 : 0.12;
    const tHide = story.actions.includes('hide') ? (has('show') ? 0.58 : 0.9) : tHes + 0.08;
    const doesShow = has('show');

    for (const sl of parents) {
      if (sl.id === 'father') exprs[sl.index] = 'stern';
      else exprs[sl.index] = 'worried';
      looks[sl.index] = { x: kid.x < sl.x ? -0.45 : 0.45, y: 0.1, tilt: 0 };
    }
    exprs[kid.index] = 'worried';
    looks[kid.index] = { x: parents.length > 0 && kid.x < parents[0].x ? 0.65 : 0, y: 0.15, tilt: 0.01 };
    focusX = fatherS ? (kid.x + (motherS?.x ?? fatherS.x)) / 2 : kid.x;

    const hold = { ...holdAt(kid), rot: 0.02 + Math.sin(localT * 21) * 0.012 * (1 - smoothstep(tHes, tHide, p)), scale: 1.02 };
    const hide = {
      x: kid.x + kid.hr * 2.05,
      y: kid.shoulderY + kid.hr * 4.4,
      rot: -0.62,
      scale: 0.92,
      alpha: 0,
    };
    const showX = fatherS ? lerp(kid.x, fatherS.x, 0.56) : kid.x + kid.hr * 3.5;
    const showY = (fatherS ? chestY(fatherS) : chestY(kid)) - kid.hr * 0.35;
    const shown = { x: showX, y: showY, rot: -0.05, scale: 1.24, alpha: 1 };

    if (p < tHes) {
      Object.assign(paper, { visible: true, ...hold });
      paper.alpha = 1;
      holdHands(kid, paper, 'both');
      // Parents watch the child; mother's hands are clasped.
      if (motherS) {
        gestures.push({ slot: motherS.index, x: motherS.x - motherS.hr * 0.15, y: motherS.shoulderY + motherS.hr * 1.7, side: -1 });
        gestures.push({ slot: motherS.index, x: motherS.x + motherS.hr * 0.15, y: motherS.shoulderY + motherS.hr * 1.7, side: 1 });
      }
    } else if (p < tHide) {
      const k = easeInOut(smoothstep(tHes, tHide, p));
      Object.assign(paper, { visible: true, ...hold });
      paperLerp(paper, hide, k);
      paper.alpha = 1 - smoothstep(0.62, 1, smoothstep(tHes, tHide, p));
      if (paper.alpha > 0.03) holdHands(kid, paper, 'both');
      exprs[kid.index] = 'worried';
      looks[kid.index] = { x: 0.15, y: 0.55, tilt: 0.04 * k };
    } else if (doesShow) {
      const rawK = smoothstep(tHide, Math.min(0.92, tHide + 0.32), p);
      Object.assign(paper, { visible: true, ...hide });
      paperLerp(paper, shown, rawK);
      paper.alpha = smoothstep(0, 0.35, rawK);
      paper.rot += Math.sin(localT * 9) * 0.008 * (1 - rawK);
      if (paper.alpha > 0.03) holdHands(kid, paper, 'right');
      exprs[kid.index] = 'hopeful';
      looks[kid.index] = { x: 0.9, y: 0.05, tilt: 0.045 };
      for (const sl of parents) {
        looks[sl.index] = { x: sl.x > paper.x ? -0.75 : 0.75, y: 0.3, tilt: sl.x > paper.x ? 0.03 : 0.02 };
        if (sl.id === 'father') exprs[sl.index] = rawK > 0.8 ? 'calm' : 'stern';
        else exprs[sl.index] = rawK > 0.7 ? 'worried' : 'worried';
      }
      if (fatherS) focusX = lerp(kid.x, fatherS.x, 0.4);
      push = smoothstep(tHide, 1, p) * 0.55;
    } else {
      paper.visible = false;
      exprs[kid.index] = 'sad';
      looks[kid.index] = { x: 0.1, y: 0.6, tilt: 0.08 };
      push = smoothstep(0.6, 1, p) * 0.25;
    }
  } else if (looksLikeResult && kid) {
    /* --- Shot type: the child searches the result and finds the score. --- */
    const useBoard = story.place === 'school' || story.place === 'classroom';
    const doesDiscover = has('discover');
    scan = doesDiscover ? clamp(p / 0.62, 0, 1) : clamp(p / 0.9, 0, 1);
    found = doesDiscover ? smoothstep(0.56, 0.74, p) : 0;
    const kids = slots.filter((s) => ['boy', 'girl', 'student'].includes(s.id));
    for (const sl of kids) {
      exprs[sl.index] = found > 0.35 ? 'shocked' : 'neutral';
      looks[sl.index] = useBoard
        ? { x: -0.95, y: 0.2, tilt: -0.03 + Math.sin(localT * 1.4) * 0.015 }
        : { x: 0.0, y: 0.7, tilt: 0.02 + Math.sin(localT * 1.2) * 0.012 };
    }
    for (const sl of slots) {
      if (!kids.includes(sl)) {
        exprs[sl.index] = 'worried';
        looks[sl.index] = { x: -0.4, y: 0.2, tilt: 0 };
      }
    }
    if (useBoard) {
      boardActive = true;
      push = smoothstep(0.5, 0.95, p) * 0.55;
      focusX = lerp(cs.W * 0.25, kid.x, 0.35);
      if (found > 0.35) {
        // The child lifts a hand toward the board.
        gestures.push({
          slot: kid.index,
          x: kid.x - kid.hr * 3.0,
          y: kid.shoulderY + kid.hr * 0.8,
          side: -1,
        });
      }
    } else {
      Object.assign(paper, {
        visible: true,
        ...holdAt(kid),
        rot: 0.015,
        scale: 1.04,
        alpha: 1,
      });
      paper.scan = scan;
      paper.found = found;
      paper.y += Math.sin(localT * 1.6) * kid.hr * 0.05;
      holdHands(kid, paper, 'both');
      focusX = kid.x;
      push = smoothstep(0.3, 0.95, p) * 0.6;
    }
    if (found > 0.35) {
      looks[kid.index].y = 0.35;
    }
  } else if (kid) {
    /* --- Generic story shot: the child holds the marksheet; family reacts. --- */
    const happy = has('smile');
    const sad = has('cry') || has('silent') || has('disappointed');
    exprs[kid.index] = happy ? 'hopeful' : sad ? 'sad' : 'calm';
    looks[kid.index] = { x: 0.35, y: 0.35, tilt: 0.01 + Math.sin(localT * 1.1) * 0.012 };
    for (const sl of slots) {
      if (sl === kid) continue;
      exprs[sl.index] = happy ? 'hopeful' : sad ? 'sad' : 'calm';
      looks[sl.index] = { x: kid.x < sl.x ? -0.6 : 0.6, y: 0.25, tilt: 0 };
    }
    if (story.score || story.actions.includes('show') || /\b(?:marksheet|mark sheet|report card|papers?)\b/i.test(story.line)) {
      Object.assign(paper, { visible: true, ...holdAt(kid), rot: 0.02, scale: 1.03, alpha: 1 });
      paper.found = 1;
      holdHands(kid, paper, 'both');
    }
    if (slots.length > 1) {
      focusX = (kid.x + slots[slots.length - 1].x) / 2;
    } else {
      focusX = kid.x;
    }
    push = smoothstep(0.1, 0.9, p) * 0.35;
  }

  return { exprs, looks, gestures, paper, scan, found, push, focusX, boardActive };
}

/* -------------------------------- Draw -------------------------------- */

export function drawStory(ctx: CanvasRenderingContext2D, cs: CompiledScene, localT: number, p: number): void {
  const { W, H, R } = cs;
  const d = cs.data as StoryData;
  const story = d.story;
  const state = choreograph(cs, localT, p);
  const seedPhase = (cs.spec.seed % 1000) / 1000 * TAU;

  // Camera: slow push-in with a tiny hand-held drift.
  const zoom = 1.03 + state.push * 0.1 + p * 0.015;
  const fx = clamp(state.focusX, W * 0.25, W * 0.75);
  const fy = H * 0.42;
  const driftX = Math.sin(localT * 0.33 + seedPhase) * W * 0.0035;
  const driftY = Math.cos(localT * 0.27 + seedPhase * 1.2) * H * 0.0035;
  ctx.save();
  ctx.translate(fx + driftX, fy + driftY);
  ctx.scale(zoom, zoom);
  ctx.translate(-fx, -fy);

  switch (story.place) {
    case 'home':
      drawHome(ctx, cs, localT, p);
      break;
    case 'school':
      drawSchool(ctx, cs, localT, p);
      break;
    case 'classroom':
      drawClassroom(ctx, cs, localT, p);
      break;
    case 'street':
      drawStreet(ctx, cs, localT, p);
      break;
  }
  if (state.boardActive) {
    drawResultBoard(ctx, cs, state.scan, state.found, localT);
  }

  // Characters, then the paper, then hands.
  d.slots.forEach((slot, i) => {
    const cyc = (localT + slot.phase * 0.7) % 4.4;
    const blink = cyc < 0.16 ? Math.sin((cyc / 0.16) * Math.PI) : 0;
    const bob = Math.sin(localT * 1.5 + slot.phase) * R * 0.0035;
    drawPerson(ctx, {
      slot,
      R,
      expr: state.exprs[i],
      look: state.looks[i],
      blink,
      bob,
      gestureHands: [],
    });
  });

  // Paper first, then arms on top. (Arms are drawn by a second pass over people.)
  const paper = state.paper as PaperState & { score?: string };
  drawMarksheet(ctx, paper, R, story.score);

  // Redraw only gesture arms without the whole person: find the people again is costly,
  // so we draw arms separately using the slot data.
  for (const g of state.gestures) {
    const slot = d.slots[g.slot];
    if (!slot) continue;
    drawArm(ctx, slot, OUTFIT[slot.id], { x: g.x, y: g.y, side: g.side });
  }

  // Soft warm grade over the frame.
  ctx.fillStyle = rgba(story.time === 'night' ? '#0b1226' : '#ffd9a0', story.time === 'night' ? 0.16 : 0.06);
  ctx.fillRect(-W * 0.2, -H * 0.2, W * 1.4, H * 1.4);
  ctx.restore();
  void localT;
}

/** Wrap text for captions and return the lines. */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const trial = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && cur) {
      lines.push(cur);
      cur = word;
      if (lines.length === maxLines) break;
    } else {
      cur = trial;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines) {
    // Add an ellipsis when the text had to be cut.
    const used = lines.join(' ').split(' ').length;
    if (used < words.length) {
      let last = lines[maxLines - 1];
      while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 4) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last.trim()}…`;
    }
  }
  return lines;
}

export function storyBackdropColor(place: StoryPlace, time: TimeKey): [string, string] {
  const p = FALLBACK[place];
  const dark = time === 'night' ? 0.4 : time === 'dusk' ? 0.2 : 0;
  if (dark === 0) return [p.wallTop, p.wallBottom];
  const dim = (hex: string) => mix(hex, '#1a1420', dark);
  return [dim(p.wallTop), dim(p.wallBottom)];
}
