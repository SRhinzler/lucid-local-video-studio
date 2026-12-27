import { adjust, grayscale, mix } from './color';
import { rngFor } from './random';
import type { BasePalette, Palette, StyleKey, ThemeKey, TimeKey } from './types';

const basePalette = (
  sky: [string, string, string],
  glow: string,
  sun: string,
  far: string,
  near: string,
  base: string,
  base2: string,
  accent: string,
  accent2: string,
): BasePalette => ({ sky, glow, sun, far, near, base, base2, accent, accent2 });

export const PALETTES: Record<ThemeKey, Record<TimeKey, BasePalette[]>> = {
  ocean: {
    day: [
      basePalette(
        ['#1f6fb5', '#62b4e2', '#c7ebf3'],
        '#ffe9b8',
        '#fff6d8',
        '#5e93aa',
        '#071b2d',
        '#0b4f73',
        '#42a6c4',
        '#ffe6a7',
        '#8fe8f2',
      ),
    ],
    dawn: [
      basePalette(
        ['#1e2456', '#8a4d86', '#ffb07d'],
        '#ffd1a3',
        '#fff0cf',
        '#7d638c',
        '#0e1027',
        '#1e2d55',
        '#e39a88',
        '#ffd5b5',
        '#b9c8ff',
      ),
    ],
    dusk: [
      basePalette(
        ['#0f1738', '#4b3263', '#e27a5f'],
        '#ff9e6e',
        '#ffd9a3',
        '#4a3a5e',
        '#070a17',
        '#15213d',
        '#e58a69',
        '#ffc27a',
        '#6fd7e8',
      ),
    ],
    night: [
      basePalette(
        ['#030612', '#0a1633', '#17305a'],
        '#5e8cff',
        '#e6efff',
        '#1d2b4d',
        '#03060e',
        '#071327',
        '#1b4c7a',
        '#9bd6ff',
        '#c4b5fd',
      ),
    ],
  },
  city: {
    day: [
      basePalette(
        ['#3a7fc4', '#88bfe6', '#f0e5cf'],
        '#ffe7b5',
        '#fff4dc',
        '#5d7197',
        '#080d1c',
        '#162038',
        '#8aa0b8',
        '#ffcf7a',
        '#7fd9e8',
      ),
    ],
    dawn: [
      basePalette(
        ['#26274f', '#ad6680', '#ffbb8c'],
        '#ffc395',
        '#fff1d6',
        '#6d5a8b',
        '#070713',
        '#14142e',
        '#d68a8c',
        '#ffcf9e',
        '#a7c4ff',
      ),
    ],
    dusk: [
      basePalette(
        ['#131a3f', '#5e3567', '#ff8f68'],
        '#ff9a70',
        '#ffd7a1',
        '#4e3a73',
        '#05050f',
        '#0d0d22',
        '#7f4c71',
        '#ffb552',
        '#54dcff',
      ),
    ],
    night: [
      basePalette(
        ['#04040d', '#100b2a', '#2c123f'],
        '#ff3d7f',
        '#ffe3ef',
        '#1d163e',
        '#03030a',
        '#070711',
        '#2a1b45',
        '#ff4d8d',
        '#3ee6ff',
      ),
    ],
  },
  peaks: {
    day: [
      basePalette(
        ['#2f7bc2', '#8dc8e8', '#e9f4f8'],
        '#fff1c9',
        '#fff9e8',
        '#86a4c4',
        '#121d33',
        '#243856',
        '#8eafc7',
        '#fff2cf',
        '#9ed8ff',
      ),
    ],
    dawn: [
      basePalette(
        ['#1c2456', '#b35f83', '#ffc18e'],
        '#ffc690',
        '#fff2d2',
        '#80678f',
        '#0b0d20',
        '#262246',
        '#c4879a',
        '#ffd6b1',
        '#c7c2ff',
      ),
    ],
    dusk: [
      basePalette(
        ['#171f4b', '#6b437c', '#ff8e70'],
        '#ffa47b',
        '#ffd5a6',
        '#6a4b7e',
        '#080916',
        '#1a1a3b',
        '#b9657d',
        '#ffc48d',
        '#8ed4ff',
      ),
    ],
    night: [
      basePalette(
        ['#02050f', '#091530', '#172950'],
        '#7f9fff',
        '#e8f0ff',
        '#2f4066',
        '#03060f',
        '#0a1430',
        '#354a7f',
        '#c2d5ff',
        '#9f8cff',
      ),
    ],
  },
  forest: {
    day: [
      basePalette(
        ['#2a829c', '#82c8c4', '#e3f2d9'],
        '#fff0c0',
        '#fff6da',
        '#4f857a',
        '#071c21',
        '#153b30',
        '#5b9b77',
        '#e9f59c',
        '#ffd38a',
      ),
    ],
    dawn: [
      basePalette(
        ['#1c2d4d', '#597b9c', '#e6b29b'],
        '#ffd0a8',
        '#ffeccf',
        '#496b7b',
        '#07141c',
        '#17323c',
        '#77978f',
        '#ffe0b0',
        '#f6a6b5',
      ),
    ],
    dusk: [
      basePalette(
        ['#1a1c46', '#7e4770', '#f09c6c'],
        '#ffae78',
        '#ffd6a2',
        '#4b3f62',
        '#060c16',
        '#171d33',
        '#8a5c73',
        '#ffd08a',
        '#e59bd0',
      ),
    ],
    night: [
      basePalette(
        ['#030811', '#081722', '#0f2a33'],
        '#4dd9c2',
        '#e5fff9',
        '#143342',
        '#02070d',
        '#081b22',
        '#1a4650',
        '#d7ff8f',
        '#77e6ff',
      ),
    ],
  },
  desert: {
    day: [
      basePalette(
        ['#3280c2', '#90c9e4', '#ffe8c3'],
        '#ffe2a8',
        '#fff4cf',
        '#d29b6c',
        '#432417',
        '#a4613c',
        '#e3a86c',
        '#fff0b8',
        '#ff8d5c',
      ),
    ],
    dawn: [
      basePalette(
        ['#2a2b60', '#bb6d7d', '#ffc894'],
        '#ffc48c',
        '#fff1d0',
        '#b0736d',
        '#2b1620',
        '#8a4d43',
        '#e2a07f',
        '#ffdcae',
        '#ff9e7a',
      ),
    ],
    dusk: [
      basePalette(
        ['#1e1a49', '#824068', '#ff9362'],
        '#ff9f68',
        '#ffd18f',
        '#9b5954',
        '#1d0d1a',
        '#67332f',
        '#d7855f',
        '#ffd28e',
        '#ff7a66',
      ),
    ],
    night: [
      basePalette(
        ['#030612', '#0c1835', '#262853'],
        '#8fa6ff',
        '#e8eeff',
        '#3b3b63',
        '#08071a',
        '#1c1b3a',
        '#4d4d7a',
        '#d7dcff',
        '#a5b4ff',
      ),
    ],
  },
  meadow: {
    day: [
      basePalette(
        ['#358edb', '#8ccbf0', '#e4f4e8'],
        '#fff0b8',
        '#fff8de',
        '#7bb59e',
        '#0c2a24',
        '#2f6b43',
        '#8bcf6e',
        '#ffd15c',
        '#ff8fac',
      ),
    ],
    dawn: [
      basePalette(
        ['#30336e', '#cb7d92', '#ffe0b2'],
        '#ffd1a0',
        '#fff2d4',
        '#8d7f9a',
        '#101426',
        '#3b4a5c',
        '#c99d91',
        '#ffe3a6',
        '#ffa8bf',
      ),
    ],
    dusk: [
      basePalette(
        ['#211f4f', '#9d5480', '#ffb27d'],
        '#ffb983',
        '#ffe0ab',
        '#7d5f7d',
        '#0c0b1c',
        '#2b3349',
        '#bd7f7a',
        '#ffd79a',
        '#ff9fb4',
      ),
    ],
    night: [
      basePalette(
        ['#030916', '#0d1e36', '#233b5c'],
        '#9cb7ff',
        '#eef3ff',
        '#334b63',
        '#030a12',
        '#0d2330',
        '#2e5361',
        '#d9e8ff',
        '#c7b3ff',
      ),
    ],
  },
  cosmos: {
    day: [
      basePalette(
        ['#04102a', '#0e2a55', '#2f4d85'],
        '#7fd6ff',
        '#f2fbff',
        '#2b4774',
        '#030814',
        '#0a1f45',
        '#4e82c4',
        '#ffb36b',
        '#7ce8ff',
      ),
    ],
    dawn: [
      basePalette(
        ['#050718', '#141744', '#3a2a6b'],
        '#8ea2ff',
        '#fff0fb',
        '#2d2b61',
        '#04040d',
        '#10143c',
        '#5e54b8',
        '#ff9ecf',
        '#7fe3ff',
      ),
    ],
    dusk: [
      basePalette(
        ['#070618', '#1e0f3d', '#4a1e56'],
        '#ff6ac1',
        '#ffe6f6',
        '#33205c',
        '#05030e',
        '#150f36',
        '#7a3a8a',
        '#ff9a5c',
        '#b388ff',
      ),
    ],
    night: [
      basePalette(
        ['#02030c', '#0b0a26', '#221340'],
        '#8b5cf6',
        '#f1e8ff',
        '#261a4a',
        '#03030a',
        '#0e0d2a',
        '#4c2c85',
        '#ff6ac1',
        '#5ee7ff',
      ),
    ],
  },
  abstract: {
    day: [
      basePalette(
        ['#062033', '#0d3a4f', '#1c5a6b'],
        '#ffce8a',
        '#fff8e7',
        '#234f61',
        '#031018',
        '#0c2c3b',
        '#4a8b93',
        '#ffb86b',
        '#f27ea1',
      ),
      basePalette(
        ['#101b3a', '#2a2f66', '#5a3a7a'],
        '#7ce8ff',
        '#f4fbff',
        '#403b7a',
        '#050713',
        '#141c45',
        '#5a55a8',
        '#ffd166',
        '#6fe6ff',
      ),
    ],
    dawn: [
      basePalette(
        ['#1a1133', '#4a2258', '#b0456a'],
        '#ffb07d',
        '#fff2dc',
        '#552d6b',
        '#080514',
        '#21123c',
        '#a04b78',
        '#ffb07d',
        '#9be7ff',
      ),
      basePalette(
        ['#0b1b33', '#173a57', '#7a4d6b'],
        '#ffc28a',
        '#fff5e4',
        '#2c4763',
        '#040b16',
        '#102c3e',
        '#b06b7e',
        '#ffc28a',
        '#f78fb3',
      ),
    ],
    dusk: [
      basePalette(
        ['#150a2b', '#3b1555', '#7a2858'],
        '#ff8a5c',
        '#fff0d9',
        '#43195a',
        '#07040f',
        '#1c0d32',
        '#803463',
        '#ff8a5c',
        '#ffe07a',
      ),
      basePalette(
        ['#1a0d2e', '#4b184e', '#962f5b'],
        '#ff6b8b',
        '#fff0e6',
        '#54205c',
        '#0a0410',
        '#240f38',
        '#a04068',
        '#ff6b8b',
        '#7cd8ff',
      ),
    ],
    night: [
      basePalette(
        ['#050514', '#0e0b2e', '#21124b'],
        '#a855f7',
        '#f5e9ff',
        '#1e1650',
        '#03030a',
        '#0c0a26',
        '#3b2490',
        '#ff5ea8',
        '#44e4ff',
      ),
      basePalette(
        ['#03101a', '#082334', '#123e4f'],
        '#2dd4bf',
        '#f0fdfa',
        '#123746',
        '#020a10',
        '#071b26',
        '#1c5666',
        '#ffb347',
        '#b388ff',
      ),
    ],
  },
};

export function expandPalette(b: BasePalette): Palette {
  return {
    skyTop: b.sky[0],
    skyMid: b.sky[1],
    skyBottom: b.sky[2],
    glow: b.glow,
    sun: b.sun,
    sunGlow: mix(b.glow, b.sun, 0.28),
    far: b.far,
    mid: mix(b.far, b.near, 0.56),
    near: b.near,
    base: b.base,
    base2: b.base2,
    accent: b.accent,
    accent2: b.accent2,
    cloud: mix(b.sky[1], b.far, 0.42),
    cloudHi: mix(b.glow, '#ffffff', 0.28),
    light: mix(b.sun, '#ffffff', 0.55),
    star: mix('#ffffff', b.accent2, 0.3),
  };
}

function mapPalette(p: Palette, fn: (color: string, role: keyof Palette) => string): Palette {
  const out = { ...p };
  (Object.keys(out) as (keyof Palette)[]).forEach((role) => {
    out[role] = fn(out[role], role);
  });
  return out;
}

function applyStyle(input: Palette, style: StyleKey): Palette {
  const p = { ...input };
  switch (style) {
    case 'cinematic': {
      p.skyTop = adjust(p.skyTop, { l: -0.025, s: 0.04 });
      p.near = adjust(p.near, { l: -0.015 });
      p.accent = adjust(p.accent, { s: 0.1, l: 0.015 });
      p.accent2 = adjust(p.accent2, { s: 0.08 });
      p.sunGlow = adjust(p.sunGlow, { s: 0.06 });
      p.far = adjust(p.far, { l: -0.015, s: 0.04 });
      return p;
    }
    case 'anime': {
      const bright: (keyof Palette)[] = [
        'skyTop',
        'skyMid',
        'skyBottom',
        'glow',
        'sun',
        'sunGlow',
        'far',
        'mid',
        'cloud',
        'cloudHi',
        'base',
        'base2',
      ];
      bright.forEach((role) => {
        p[role] = adjust(p[role], { l: 0.055, s: 0.08 });
      });
      p.accent = adjust(p.accent, { s: 0.1, l: 0.04 });
      p.accent2 = adjust(p.accent2, { s: 0.1, l: 0.035 });
      p.near = adjust(p.near, { l: 0.035, s: 0.08 });
      p.light = mix(p.sun, '#ffffff', 0.7);
      return p;
    }
    case 'watercolor': {
      return mapPalette(input, (c, role) => {
        const lift = role === 'near' || role === 'mid' ? 0.1 : role === 'accent' || role === 'accent2' ? 0.03 : 0.075;
        return adjust(c, { l: lift, s: -0.24 });
      });
    }
    case 'noir': {
      const out = mapPalette(input, (c) => grayscale(c, 0, 1.16));
      out.skyTop = grayscale(input.skyTop, -0.055, 1.2);
      out.skyMid = grayscale(input.skyMid, -0.025, 1.2);
      out.near = grayscale(input.near, -0.02, 1.2);
      out.sun = '#fffaf0';
      out.light = '#fffaf0';
      out.accent = '#f1ece2';
      out.accent2 = '#b9b3a8';
      out.glow = grayscale(input.glow, 0.05, 1.1);
      out.sunGlow = grayscale(input.sunGlow, 0.04, 1.1);
      out.cloudHi = '#d8d2c8';
      out.star = '#f2ede3';
      return out;
    }
    case 'retro': {
      p.skyTop = mix(input.skyTop, '#1d3b4d', 0.28);
      p.skyMid = mix(input.skyMid, '#5e3a63', 0.22);
      p.skyBottom = mix(input.skyBottom, '#ffb56b', 0.28);
      p.glow = mix(input.glow, '#ffbd73', 0.3);
      p.sunGlow = mix(input.sunGlow, '#ffb56b', 0.3);
      p.accent = mix(input.accent, '#ffd166', 0.45);
      p.accent2 = mix(input.accent2, '#ef6f6c', 0.35);
      p.far = mix(input.far, '#5c4a6e', 0.28);
      p.mid = mix(input.mid, '#3e2f52', 0.25);
      p.near = mix(input.near, '#120f1f', 0.45);
      p.base = mix(input.base, '#2a1a33', 0.3);
      p.base2 = mix(input.base2, '#d9895b', 0.3);
      p.light = mix(p.light, '#ffe7c2', 0.25);
      return p;
    }
    case 'neon': {
      p.skyTop = '#05020f';
      p.skyMid = mix(input.skyMid, '#2b0a55', 0.65);
      p.skyBottom = mix(mix(input.skyBottom, '#3a0a63', 0.55), '#ff2bd6', 0.22);
      p.glow = '#ff2bd6';
      p.sun = '#ffe1fb';
      p.sunGlow = '#ff2bd6';
      p.accent = '#ff2bd6';
      p.accent2 = '#22e6ff';
      p.far = mix(input.far, '#35105e', 0.58);
      p.mid = mix(input.mid, '#1d0a3d', 0.65);
      p.near = '#03020a';
      p.base = mix(input.base, '#100526', 0.62);
      p.base2 = mix(input.base2, '#7a2b9c', 0.52);
      p.cloud = '#2a1550';
      p.cloudHi = '#ff55d8';
      p.light = '#f3e9ff';
      p.star = mix('#ffffff', '#22e6ff', 0.45);
      return p;
    }
  }
}

export function getPalette(theme: ThemeKey, time: TimeKey, style: StyleKey, seed: number): Palette {
  const variants = PALETTES[theme][time];
  const rng = rngFor(seed, `palette-${theme}-${time}`);
  const chosen = variants[Math.floor(rng() * variants.length) % variants.length];
  return applyStyle(expandPalette(chosen), style);
}

/** Remap a surface palette into a deep-water palette. */
export function toUnderwaterPalette(p: Palette, time: TimeKey): Palette {
  const nightFactor = time === 'night' ? 0.2 : time === 'day' ? 0 : 0.1;
  return {
    skyTop: mix(mix(p.skyBottom, '#157a9c', 0.55), '#020914', nightFactor),
    skyMid: mix(p.base, '#0a5673', 0.5),
    skyBottom: mix(p.base, '#03101f', 0.74),
    glow: mix(p.sunGlow, '#7fe9ff', 0.55),
    sun: mix(p.sun, '#ffffff', 0.35),
    sunGlow: mix(p.sunGlow, '#5fe0ff', 0.5),
    far: mix(p.base, '#0b3a52', 0.45),
    mid: mix(p.base, '#062a3d', 0.62),
    near: mix(p.near, '#020a14', 0.5),
    base: mix(p.base, '#041727', 0.5),
    base2: mix(p.base2, '#28a7c4', 0.38),
    accent: mix(p.accent, '#8ff4ff', 0.45),
    accent2: p.accent,
    cloud: mix(p.base, '#123f57', 0.5),
    cloudHi: mix(p.sunGlow, '#7fe9ff', 0.55),
    light: mix(p.light, '#ffffff', 0.2),
    star: mix('#ffffff', p.accent2, 0.3),
  };
}
