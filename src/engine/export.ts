import { moodForPlan, startSoundtrack, type SoundtrackHandle } from './audio';
import type { CompiledPlan } from './compile';
import { renderFrame } from './render';

export interface VideoFormat {
  mime: string;
  extension: 'mp4' | 'webm';
  label: 'MP4' | 'WebM';
}

export interface ExportResult {
  blob: Blob;
  extension: 'mp4' | 'webm';
  mime: string;
  bytes: number;
  seconds: number;
}

const MP4_VIDEO_ONLY = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];
const MP4_AUDIO = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1,opus',
  'video/mp4',
];
const WEBM_AUDIO = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];
const WEBM_VIDEO_ONLY = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

function supported(mime: string): boolean {
  try {
    return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime);
  } catch {
    return false;
  }
}

export function videoFormatSupported(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
    supported('video/webm')
  );
}

/** Formats to try, most compatible and highest quality first. */
export function videoFormatCandidates(includeAudio: boolean): VideoFormat[] {
  const list: VideoFormat[] = [];
  const add = (mime: string, extension: 'mp4' | 'webm') => {
    if (list.some((f) => f.mime === mime)) return;
    list.push({ mime, extension, label: extension === 'mp4' ? 'MP4' : 'WebM' });
  };
  if (includeAudio) {
    MP4_AUDIO.forEach((m) => add(m, 'mp4'));
    WEBM_AUDIO.forEach((m) => add(m, 'webm'));
  } else {
    MP4_VIDEO_ONLY.forEach((m) => add(m, 'mp4'));
    WEBM_VIDEO_ONLY.forEach((m) => add(m, 'webm'));
  }
  // Final safety nets.
  add('video/webm', 'webm');
  add('video/mp4', 'mp4');
  return list;
}

/** The format the export button will try first in this browser. */
export function bestVideoFormat(includeAudio: boolean): VideoFormat | null {
  if (!videoFormatSupported()) return null;
  const candidates = videoFormatCandidates(includeAudio);
  return candidates.find((f) => supported(f.mime)) ?? null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function recordOnce(
  compiled: CompiledPlan,
  includeAudio: boolean,
  format: VideoFormat,
  onProgress: (p: number) => void,
): Promise<ExportResult> {
  const plan = compiled.plan;
  const W = plan.width;
  const H = plan.height;
  const D = plan.duration;
  const fps = plan.fps;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas is not available.');
  renderFrame(ctx, compiled, 0);

  const stream = canvas.captureStream(fps);
  let ac: AudioContext | null = null;
  let soundtrack: SoundtrackHandle | null = null;
  let recorder: MediaRecorder | null = null;

  try {
    let audioDest: MediaStreamAudioDestinationNode | null = null;
    if (includeAudio && typeof AudioContext !== 'undefined') {
      ac = new AudioContext();
      if (ac.state === 'suspended') await ac.resume();
      audioDest = ac.createMediaStreamDestination();
      audioDest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }

    recorder = new MediaRecorder(stream, {
      mimeType: format.mime,
      videoBitsPerSecond: W * H >= 700000 ? 6_000_000 : 4_500_000,
      audioBitsPerSecond: 128_000,
    });
    const chunks: BlobPart[] = [];
    let recorderError: Error | null = null;
    const done = new Promise<void>((resolve, reject) => {
      recorder!.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder!.onerror = () => {
        recorderError = new Error('The browser could not encode this video.');
        reject(recorderError);
      };
      recorder!.onstop = () => resolve();
    });

    recorder.start(250);
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      recorder!.addEventListener('start', finish, { once: true });
      window.setTimeout(finish, 220);
    });

    let startWall = performance.now();
    if (includeAudio && ac && audioDest) {
      const mood = moodForPlan(plan);
      soundtrack = startSoundtrack(ac, audioDest, {
        duration: D,
        offset: 0,
        seed: plan.seed,
        mood: mood.name,
        fadeOut: Math.min(1.0, D * 0.3),
      });
      // startSoundtrack begins 70 ms in the future; line the video up with it.
      startWall = performance.now() + 70;
    }

    onProgress(0);
    await new Promise<void>((resolve) => {
      const tick = () => {
        const now = performance.now();
        if (now < startWall) {
          renderFrame(ctx, compiled, 0);
          requestAnimationFrame(tick);
          return;
        }
        const elapsed = (now - startWall) / 1000;
        if (elapsed >= D) {
          renderFrame(ctx, compiled, Math.max(0, D - 0.02));
          onProgress(1);
          resolve();
          return;
        }
        renderFrame(ctx, compiled, Math.min(elapsed, D - 0.01));
        onProgress(Math.min(1, elapsed / D));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    // Let the last frame reach the encoder before closing the stream.
    await sleep(90);
    if (recorder.state !== 'inactive') recorder.stop();
    await done;
    if (recorderError) throw recorderError;

    const type = recorder.mimeType || format.mime;
    const baseType = type.split(';')[0] || (format.extension === 'mp4' ? 'video/mp4' : 'video/webm');
    const blob = new Blob(chunks, { type: baseType });
    if (blob.size < 1024) throw new Error('The recording was empty.');
    const ext: 'mp4' | 'webm' = type.includes('mp4') || baseType === 'video/mp4' ? 'mp4' : 'webm';
    return { blob, extension: ext, mime: type, bytes: blob.size, seconds: D };
  } finally {
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* noop */
      }
    }
    stream.getTracks().forEach((track) => track.stop());
    if (soundtrack) soundtrack.stop(0.08);
    if (ac) {
      const context = ac;
      window.setTimeout(() => {
        context.close().catch(() => undefined);
      }, 1500);
    }
  }
}

export async function exportVideo(opts: {
  compiled: CompiledPlan;
  includeAudio: boolean;
  onProgress: (p: number) => void;
}): Promise<ExportResult> {
  const { compiled, includeAudio, onProgress } = opts;
  if (!videoFormatSupported()) {
    throw new Error('This browser cannot record video. Use Chrome, Edge or a current Android browser.');
  }
  const candidates = videoFormatCandidates(includeAudio).filter((f) => supported(f.mime));
  if (candidates.length === 0) throw new Error('No video encoder is available in this browser.');
  const errors: string[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const format = candidates[i];
    onProgress(0);
    try {
      return await recordOnce(compiled, includeAudio, format, onProgress);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push(`${format.label}: ${message}`);
      // A failure before any data arrived is usually a codec problem; try the next.
      if (i < candidates.length - 1) await sleep(120);
    }
  }
  throw new Error(`Video export failed in this browser. ${errors[0] ?? ''}`.trim());
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'lucid-film'
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
