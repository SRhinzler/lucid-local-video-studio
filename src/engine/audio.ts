import { rngFor } from './random';
import type { AudioMood, VideoPlan } from './types';

export interface SoundtrackOptions {
  /** Total length of the film in seconds. */
  duration: number;
  /** Start the soundtrack this many seconds into the film (used by the preview). */
  offset?: number;
  seed: number;
  mood: AudioMood['name'];
  /** Master level, default 1. */
  gain?: number;
  /** Fade-in time for the music. */
  fadeIn?: number;
  /** Fade-out time at the end of the film. */
  fadeOut?: number;
}

export interface SoundtrackHandle {
  stop(fade?: number): void;
  /** The comp-time this playback started from. */
  offset: number;
}

interface MoodProfile {
  chord: number[];
  sub: number;
  scale: number[];
  padCutoff: number;
  padLevel: number;
  interval: number;
  bellLevel: number;
  noiseType: 'waves' | 'rain' | 'wind' | 'air';
  noiseLevel: number;
  noiseCutoff: number;
}

const PROFILES: Record<AudioMood['name'], MoodProfile> = {
  calm: {
    chord: [146.83, 220.0, 293.66, 369.99],
    sub: 73.42,
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99],
    padCutoff: 610,
    padLevel: 0.4,
    interval: 0.82,
    bellLevel: 0.15,
    noiseType: 'waves',
    noiseLevel: 0.085,
    noiseCutoff: 420,
  },
  luminous: {
    chord: [174.61, 261.63, 329.63, 392.0, 440.0],
    sub: 87.31,
    scale: [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99],
    padCutoff: 860,
    padLevel: 0.38,
    interval: 0.58,
    bellLevel: 0.155,
    noiseType: 'air',
    noiseLevel: 0.036,
    noiseCutoff: 1400,
  },
  tense: {
    chord: [146.83, 220.0, 293.66, 329.63, 349.23],
    sub: 73.42,
    scale: [293.66, 329.63, 349.23, 392.0, 440.0, 523.25, 587.33],
    padCutoff: 500,
    padLevel: 0.4,
    interval: 0.46,
    bellLevel: 0.11,
    noiseType: 'rain',
    noiseLevel: 0.085,
    noiseCutoff: 1600,
  },
  mystic: {
    chord: [138.59, 207.65, 246.94, 311.13, 369.99],
    sub: 69.3,
    scale: [277.18, 329.63, 369.99, 415.3, 493.88, 554.37, 659.25],
    padCutoff: 760,
    padLevel: 0.38,
    interval: 0.68,
    bellLevel: 0.14,
    noiseType: 'wind',
    noiseLevel: 0.06,
    noiseCutoff: 680,
  },
};

export function moodForPlan(plan: VideoPlan): AudioMood {
  const theme = plan.scenes[0]?.theme ?? 'abstract';
  const mods = new Set<string>();
  plan.scenes.forEach((s) => s.mods.forEach((m) => mods.add(m)));
  if (mods.has('storm') || mods.has('rain')) return { name: 'tense', energy: 0.85 };
  if (plan.style === 'noir') return { name: 'tense', energy: 0.5 };
  if (mods.has('neon') || theme === 'city') return { name: 'luminous', energy: 0.8 };
  if (theme === 'cosmos' || theme === 'abstract' || mods.has('aurora') || mods.has('fireflies')) {
    return { name: 'mystic', energy: 0.45 };
  }
  if (plan.style === 'anime' || theme === 'meadow' || theme === 'forest' || theme === 'desert') {
    return { name: 'luminous', energy: 0.55 };
  }
  if (mods.has('lighthouse') || theme === 'peaks') return { name: 'calm', energy: 0.35 };
  return { name: 'calm', energy: 0.4 };
}

function makeNoiseBuffer(ac: AudioContext, seconds: number, seed: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  const rng = rngFor(seed, 'noise');
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = rng() * 2 - 1;
    last = last * 0.35 + white * 0.65;
    data[i] = last;
  }
  return buffer;
}

function makeImpulse(ac: AudioContext, seconds: number, decay: number, seed: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(2, length, ac.sampleRate);
  const rng = rngFor(seed, 'impulse');
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = rng() * 2 - 1;
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * Math.pow(1 - t, decay) * (1 - Math.exp(-i / (ac.sampleRate * 0.004)));
    }
  }
  return buffer;
}

/**
 * Builds and schedules a short, mood-based cinematic bed with Web Audio.
 * No samples, files or network requests: every sound is synthesised locally.
 */
export function startSoundtrack(
  ac: AudioContext,
  destination: AudioNode,
  opts: SoundtrackOptions,
): SoundtrackHandle {
  const profile = PROFILES[opts.mood];
  const offset = Math.max(0, Math.min(opts.duration - 0.25, opts.offset ?? 0));
  const remaining = Math.max(0.25, opts.duration - offset);
  const level = opts.gain ?? 1;
  const fadeIn = opts.fadeIn ?? (offset > 0.05 ? 0.14 : 0.95);
  const fadeOut = Math.min(opts.fadeOut ?? 1.05, remaining * 0.55);
  const t0 = ac.currentTime + 0.07;
  const endAt = t0 + remaining;
  const rng = rngFor(opts.seed, `soundtrack-${opts.mood}-${Math.round(offset * 10)}`);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const track = <T extends AudioNode>(n: T): T => {
    nodes.push(n);
    return n;
  };
  const trackSource = <T extends AudioScheduledSourceNode>(n: T): T => {
    sources.push(n);
    return n;
  };

  // Master chain.
  const master = track(ac.createGain());
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(Math.max(0.001, level), t0 + fadeIn);
  master.gain.setValueAtTime(Math.max(0.001, level), Math.max(t0 + fadeIn, endAt - fadeOut));
  master.gain.exponentialRampToValueAtTime(0.0001, endAt);
  const comp = track(ac.createDynamicsCompressor());
  comp.threshold.value = -16;
  comp.knee.value = 18;
  comp.ratio.value = 3;
  comp.attack.value = 0.006;
  comp.release.value = 0.24;
  master.connect(comp);
  comp.connect(destination);

  // Dry / reverb buses.
  const dry = track(ac.createGain());
  dry.gain.value = 0.86;
  dry.connect(master);
  const convolver = track(ac.createConvolver());
  convolver.buffer = makeImpulse(ac, 2.4, 2.6, opts.seed ^ 0x51f15e);
  const wet = track(ac.createGain());
  wet.gain.value = 0.3;
  convolver.connect(wet);
  wet.connect(master);
  const revSend = track(ac.createGain());
  revSend.gain.value = 0.75;
  revSend.connect(convolver);
  const busOut = (node: AudioNode) => {
    node.connect(dry);
    node.connect(revSend);
  };

  // ----- Pad chord -----
  const padFilter = track(ac.createBiquadFilter());
  padFilter.type = 'lowpass';
  padFilter.frequency.value = profile.padCutoff;
  padFilter.Q.value = 0.6;
  const padGain = track(ac.createGain());
  const attack = offset > 0.05 ? Math.min(0.55, remaining * 0.35) : Math.min(1.8, remaining * 0.4);
  padGain.gain.setValueAtTime(0.0001, t0);
  padGain.gain.linearRampToValueAtTime(profile.padLevel, t0 + attack);
  padFilter.connect(padGain);
  busOut(padGain);

  const padAttackTime = offset > 0.05 ? 0.25 : 1.3;
  for (const freq of profile.chord) {
    const noteGain = track(ac.createGain());
    noteGain.gain.setValueAtTime(0.0001, t0);
    noteGain.gain.linearRampToValueAtTime(0.05, t0 + padAttackTime);
    noteGain.connect(padFilter);
    const specs: [OscillatorType, number, number][] = [
      ['sawtooth', -7, 0.42],
      ['sawtooth', 7, 0.42],
      ['triangle', 0, 0.7],
    ];
    for (const [type, detune, gainValue] of specs) {
      const osc = trackSource(ac.createOscillator());
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = track(ac.createGain());
      g.gain.value = gainValue;
      osc.connect(g);
      g.connect(noteGain);
      osc.start(t0);
      osc.stop(endAt + 0.3);
    }
  }

  // Sub bass.
  const subOsc = trackSource(ac.createOscillator());
  subOsc.type = 'sine';
  subOsc.frequency.value = profile.sub;
  const subGain = track(ac.createGain());
  subGain.gain.setValueAtTime(0.0001, t0);
  subGain.gain.linearRampToValueAtTime(0.085, t0 + Math.min(1.2, remaining * 0.3));
  subOsc.connect(subGain);
  subGain.connect(dry);
  subOsc.start(t0);
  subOsc.stop(endAt + 0.3);

  // Slow pad filter movement.
  const filterLfo = trackSource(ac.createOscillator());
  filterLfo.type = 'sine';
  filterLfo.frequency.value = opts.mood === 'tense' ? 0.09 : 0.065;
  const filterDepth = track(ac.createGain());
  filterDepth.gain.value = profile.padCutoff * 0.34;
  filterLfo.connect(filterDepth);
  filterDepth.connect(padFilter.frequency);
  filterLfo.start(t0);
  filterLfo.stop(endAt + 0.3);

  // A quiet fifth above the chord for shimmer.
  const topFreq = profile.chord[profile.chord.length - 1] * 1.5;
  const shimmer = trackSource(ac.createOscillator());
  shimmer.type = 'sine';
  shimmer.frequency.value = topFreq;
  const shimmerGain = track(ac.createGain());
  shimmerGain.gain.setValueAtTime(0.0001, t0);
  shimmerGain.gain.linearRampToValueAtTime(0.018, t0 + Math.min(2.2, remaining * 0.5));
  const shimmerLfo = trackSource(ac.createOscillator());
  shimmerLfo.type = 'sine';
  shimmerLfo.frequency.value = 0.17;
  const shimmerDepth = track(ac.createGain());
  shimmerDepth.gain.value = 0.008;
  shimmerLfo.connect(shimmerDepth);
  shimmerDepth.connect(shimmerGain.gain);
  shimmer.connect(shimmerGain);
  busOut(shimmerGain);
  shimmer.start(t0);
  shimmer.stop(endAt + 0.3);
  shimmerLfo.start(t0);
  shimmerLfo.stop(endAt + 0.3);

  // ----- Ambience layer -----
  const noise = trackSource(ac.createBufferSource());
  noise.buffer = makeNoiseBuffer(ac, 2.2, opts.seed ^ 0xa11ce);
  noise.loop = true;
  const noiseFilter = track(ac.createBiquadFilter());
  const noiseGain = track(ac.createGain());
  noiseGain.gain.setValueAtTime(0.0001, t0);
  noiseGain.gain.linearRampToValueAtTime(profile.noiseLevel, t0 + Math.min(2.2, remaining * 0.4));
  let noiseLfoDepth = 0;
  let noiseLfoRate = 0.11;
  if (profile.noiseType === 'waves') {
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = profile.noiseCutoff;
    noiseFilter.Q.value = 0.4;
    noiseLfoDepth = profile.noiseCutoff * 0.45;
    noiseLfoRate = 0.115;
  } else if (profile.noiseType === 'rain') {
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = profile.noiseCutoff;
    noiseFilter.Q.value = 0.45;
    noiseLfoDepth = 160;
    noiseLfoRate = 0.3;
  } else if (profile.noiseType === 'wind') {
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = profile.noiseCutoff;
    noiseFilter.Q.value = 1.1;
    noiseLfoDepth = 260;
    noiseLfoRate = 0.075;
  } else {
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = profile.noiseCutoff;
    noiseFilter.Q.value = 0.4;
    noiseLfoDepth = 120;
    noiseLfoRate = 0.13;
  }
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  busOut(noiseGain);
  noise.start(t0);
  noise.stop(endAt + 0.3);

  const noiseLfo = trackSource(ac.createOscillator());
  noiseLfo.type = 'sine';
  noiseLfo.frequency.value = noiseLfoRate;
  const noiseLfoGain = track(ac.createGain());
  noiseLfoGain.gain.value = noiseLfoDepth;
  noiseLfo.connect(noiseLfoGain);
  noiseLfoGain.connect(noiseFilter.frequency);
  noiseLfo.start(t0);
  noiseLfo.stop(endAt + 0.3);

  // Slow swell on the noise gain for waves and wind.
  if (profile.noiseType === 'waves' || profile.noiseType === 'wind') {
    const swellLfo = trackSource(ac.createOscillator());
    swellLfo.type = 'sine';
    swellLfo.frequency.value = profile.noiseType === 'waves' ? 0.13 : 0.09;
    const swellDepth = track(ac.createGain());
    swellDepth.gain.value = profile.noiseLevel * 0.42;
    swellLfo.connect(swellDepth);
    swellDepth.connect(noiseGain.gain);
    swellLfo.start(t0);
    swellLfo.stop(endAt + 0.3);
  }

  // ----- Bell melody -----
  const scale = profile.scale;
  let lastIndex = -1;
  let local = offset + 0.22 + rng() * 0.25;
  let stepIndex = 0;
  while (local < opts.duration - 0.72) {
    const when = t0 + (local - offset);
    let idx = Math.floor(rng() * scale.length);
    if (idx === lastIndex) idx = (idx + 1 + Math.floor(rng() * 2)) % scale.length;
    lastIndex = idx;
    let freq = scale[idx];
    if (stepIndex > 0 && stepIndex % 4 === 3) freq *= 2;
    if (stepIndex > 0 && stepIndex % 7 === 5) freq *= 0.5;
    const velocity = profile.bellLevel * (0.62 + 0.38 * rng());
    const dur = 2.3 + rng() * 0.5;
    const noteGain = track(ac.createGain());
    noteGain.gain.setValueAtTime(0.0001, when);
    noteGain.gain.linearRampToValueAtTime(velocity, when + 0.014);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    let out: AudioNode = noteGain;
    if (typeof ac.createStereoPanner === 'function') {
      const panner = track(ac.createStereoPanner());
      panner.pan.value = (rng() * 2 - 1) * 0.55;
      noteGain.connect(panner);
      out = panner;
    }
    busOut(out);

    const harm: [number, number][] = [
      [1, 1],
      [2.004, 0.2],
      [3.01, 0.055],
    ];
    for (const [ratio, levelH] of harm) {
      const osc = trackSource(ac.createOscillator());
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      const g = track(ac.createGain());
      g.gain.value = levelH;
      osc.connect(g);
      g.connect(noteGain);
      osc.start(when);
      osc.stop(when + dur + 0.08);
      // Make sure notes never outlive the film by much.
      osc.stop(Math.min(when + dur + 0.08, endAt + 0.25));
    }
    stepIndex++;
    local += profile.interval * (0.82 + 0.36 * rng());
  }

  let ended = false;
  const cleanup = () => {
    if (ended) return;
    ended = true;
    try {
      master.disconnect();
      comp.disconnect();
      sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
        try {
          s.disconnect();
        } catch {
          /* noop */
        }
      });
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          /* noop */
        }
      });
    } catch {
      /* noop */
    }
  };

  const stop = (fade = 0.22) => {
    if (ended) return;
    const now = ac.currentTime;
    const g = master.gain;
    try {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
      else {
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, g.value), now);
      }
      g.linearRampToValueAtTime(0.0001, now + Math.max(0.03, fade));
    } catch {
      /* noop */
    }
    sources.forEach((s) => {
      try {
        s.stop(now + Math.max(0.05, fade) + 0.05);
      } catch {
        /* already stopped */
      }
    });
    window.setTimeout(cleanup, (fade + 0.25) * 1000);
  };

  // Automatic cleanup at the end of a full playback.
  window.setTimeout(cleanup, Math.max(200, (endAt - ac.currentTime + 0.8) * 1000));

  return { stop, offset };
}
