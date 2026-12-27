import { drawAbstract, compileAbstract } from './draw/abstract';
import { drawCity, compileCity } from './draw/city';
import { drawCosmos, compileCosmos } from './draw/cosmos';
import { drawDesert, compileDesert } from './draw/desert';
import { drawForest, compileForest } from './draw/forest';
import { drawMeadow, compileMeadow } from './draw/meadow';
import { drawOcean, compileOcean } from './draw/ocean';
import { drawPeaks, compilePeaks } from './draw/peaks';
import { compileStory, drawStory } from './draw/story';
import { rngFor } from './random';
import type { CompiledScene, SceneSpec, ThemeKey, VideoPlan } from './types';

export interface CompiledPlan {
  plan: VideoPlan;
  scenes: CompiledScene[];
}

type CompileFn = (
  spec: SceneSpec,
  W: number,
  H: number,
  R: number,
  mods: Set<string>,
  rng: () => number,
) => any;

type DrawFn = (ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number) => void;

const COMPILERS: Record<ThemeKey, CompileFn> = {
  cosmos: compileCosmos,
  city: compileCity,
  peaks: compilePeaks,
  ocean: compileOcean,
  forest: compileForest,
  desert: compileDesert,
  meadow: compileMeadow,
  abstract: compileAbstract,
};

const DRAWERS: Record<ThemeKey, DrawFn> = {
  cosmos: drawCosmos,
  city: drawCity,
  peaks: drawPeaks,
  ocean: drawOcean,
  forest: drawForest,
  desert: drawDesert,
  meadow: drawMeadow,
  abstract: drawAbstract,
};

export function compilePlan(plan: VideoPlan): CompiledPlan {
  const { width: W, height: H } = plan;
  const R = Math.min(W, H);
  const scenes = plan.scenes.map((spec, index) => {
    const mods = new Set(spec.mods);
    const rng = rngFor(spec.seed, `scene-${index}-${spec.theme}`);
    const data = spec.story
      ? compileStory(spec, W, H, R, mods, rng)
      : COMPILERS[spec.theme](spec, W, H, R, mods, rng);
    return {
      spec,
      index,
      W,
      H,
      R,
      portrait: H > W,
      pal: spec.palette,
      mods,
      data,
    } satisfies CompiledScene;
  });
  return { plan, scenes };
}

export function sceneStart(plan: VideoPlan, index: number): number {
  const scene = plan.scenes[index];
  if (!scene) return 0;
  return scene.start ?? (plan.duration * index) / plan.scenes.length;
}

export function sceneEnd(plan: VideoPlan, index: number): number {
  const scene = plan.scenes[index];
  if (!scene) return plan.duration;
  return scene.end ?? (plan.duration * (index + 1)) / plan.scenes.length;
}

export function sceneDuration(plan: VideoPlan, index: number): number {
  return Math.max(0.2, sceneEnd(plan, index) - sceneStart(plan, index));
}

export function sceneFade(plan: VideoPlan, index = 0): number {
  let span = sceneDuration(plan, index);
  if (index + 1 < plan.scenes.length) span = Math.min(span, sceneDuration(plan, index + 1));
  if (index > 0) span = Math.min(span, sceneDuration(plan, index - 1));
  return Math.min(0.55, span * 0.24);
}

export function sceneWindow(plan: VideoPlan, index: number): { start: number; end: number } {
  const f = sceneFade(plan, index);
  const start = Math.max(0, sceneStart(plan, index) - f / 2);
  const end = index === plan.scenes.length - 1 ? plan.duration : Math.min(plan.duration, sceneEnd(plan, index) + f / 2);
  return { start, end };
}

function camera(ctx: CanvasRenderingContext2D, cs: CompiledScene, t: number, p: number): void {
  const shots = [
    { z0: 1.105, z1: 1.215, px0: -0.022, px1: 0.008, py0: 0.008, py1: -0.006, r0: -0.006, r1: 0.004 },
    { z0: 1.225, z1: 1.13, px0: 0.025, px1: -0.018, py0: -0.01, py1: 0.008, r0: 0.005, r1: -0.004 },
    { z0: 1.095, z1: 1.235, px0: 0.014, px1: -0.012, py0: 0.012, py1: -0.01, r0: 0.004, r1: 0.0 },
    { z0: 1.17, z1: 1.11, px0: -0.018, px1: 0.022, py0: -0.012, py1: 0.006, r0: -0.004, r1: 0.005 },
  ];
  const c = shots[cs.spec.shot % shots.length];
  const e = p * p * (3 - 2 * p);
  const phase = (cs.spec.seed % 1000) / 1000 * Math.PI * 2;
  const zoom = c.z0 + (c.z1 - c.z0) * e;
  const panX = c.px0 + (c.px1 - c.px0) * e + Math.sin(t * 0.32 + phase) * 0.004;
  const panY = c.py0 + (c.py1 - c.py0) * e + Math.cos(t * 0.28 + phase * 1.3) * 0.003;
  const rot = c.r0 + (c.r1 - c.r0) * e + Math.sin(t * 0.2 + phase) * 0.0018;

  ctx.translate(cs.W / 2 + panX * cs.W, cs.H / 2 + panY * cs.H);
  ctx.rotate(rot);
  ctx.scale(zoom, zoom);
  ctx.translate(-cs.W / 2, -cs.H / 2);
}

export function drawCompiledScene(
  ctx: CanvasRenderingContext2D,
  cs: CompiledScene,
  localT: number,
  p: number,
): void {
  ctx.save();
  if (cs.spec.story) {
    drawStory(ctx, cs, localT, p);
  } else {
    camera(ctx, cs, localT, p);
    DRAWERS[cs.spec.theme](ctx, cs, localT, p);
  }
  ctx.restore();
}
