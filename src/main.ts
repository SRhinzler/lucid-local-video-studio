import './styles.css';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { moodForPlan, startSoundtrack, type SoundtrackHandle } from './engine/audio';
import { compilePlan, sceneEnd, sceneStart, sceneWindow, type CompiledPlan } from './engine/compile';
import {
  bestVideoFormat,
  downloadBlob,
  exportVideo,
  formatBytes,
  slugify,
  videoFormatSupported,
} from './engine/export';
import { DEFAULT_SETTINGS, SUGGESTIONS, SURPRISE_IDEAS, createPlan } from './engine/prompt';
import { clamp } from './engine/random';
import { renderFrame } from './engine/render';
import {
  STYLES,
  STYLE_LABELS,
  type AspectKey,
  type SceneSpec,
  type StyleKey,
  type VideoPlan,
  type VideoSettings,
} from './engine/types';

const STORAGE_KEY = 'lucid.settings.v1';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const icon = (name: string, cls = 'icon'): string => `<svg class="${cls}" aria-hidden="true"><use href="#${name}"></use></svg>`;
const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds + 0.0001));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function fmtSceneTime(seconds: number): string {
  const whole = Math.floor(seconds + 0.0001);
  const tenth = Math.round((seconds - whole) * 10);
  const base = `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  return tenth === 0 ? base : `${base}.${tenth}`;
}

function setRangeFill(el: HTMLInputElement): void {
  const min = Number(el.min) || 0;
  const max = Number(el.max) || 100;
  const value = Number(el.value) || 0;
  el.style.setProperty('--fill', `${(clamp((value - min) / Math.max(0.0001, max - min), 0, 1) * 100).toFixed(2)}%`);
}

function randomSeed(): number {
  const cur = settings.seed;
  for (let i = 0; i < 12; i++) {
    let next = Math.floor(Math.random() * 9000) + 1000;
    try {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      next = 1000 + (arr[0] % 9000);
    } catch {
      /* Math.random fallback is fine */
    }
    if (next !== cur) return next;
  }
  return (cur + 137) % 10000 || 4127;
}

/* ---------- DOM ---------- */

const promptInput = $<HTMLTextAreaElement>('promptInput');
const charCount = $('charCount');
const surpriseBtn = $<HTMLButtonElement>('surpriseBtn');
const suggestionsEl = $('suggestions');
const styleGrid = $('styleGrid');
const aspectGroup = $('aspectGroup');
const durationInput = $<HTMLInputElement>('durationInput');
const durationValue = $('durationValue');
const soundToggle = $<HTMLButtonElement>('soundToggle');
const seedBtn = $<HTMLButtonElement>('seedBtn');
const seedValue = $('seedValue');
const generateBtn = $<HTMLButtonElement>('generateBtn');
const generateLabel = $('generateLabel');

const stageCard = $('stageCard');
const stageMeta = $('stageMeta');
const stageBadge = $('stageBadge');
const canvasShell = $('canvasShell');
const previewCanvas = $<HTMLCanvasElement>('previewCanvas');
const posterPlay = $('posterPlay');
const bigPlayBtn = $<HTMLButtonElement>('bigPlayBtn');
const exportOverlay = $('exportOverlay');
const exportOverlaySub = $('exportOverlaySub');
const exportProgressBar = $('exportProgressBar');

const playBtn = $<HTMLButtonElement>('playBtn');
const playIconUse = $('playIconUse');
const timeline = $<HTMLInputElement>('timeline');
const timeCurrent = $('timeCurrent');
const timeTotal = $('timeTotal');
const sceneMarkers = $('sceneMarkers');
const loopBtn = $<HTMLButtonElement>('loopBtn');
const muteBtn = $<HTMLButtonElement>('muteBtn');
const muteIconUse = $('muteIconUse');
const nowLabel = $('nowLabel');
const nowTitle = $('nowTitle');
const nowDesc = $('nowDesc');
const nowScene = $('nowScene');

const exportBtn = $<HTMLButtonElement>('exportBtn');
const exportLabel = $('exportLabel');
const exportSub = $('exportSub');
const exportStatus = $('exportStatus');

const shotCount = $('shotCount');
const readSeed = $('readSeed');
const readTheme = $('readTheme');
const readTime = $('readTime');
const readMood = $('readMood');
const readTags = $('readTags');
const readNote = $('readNote');
const sceneList = $<HTMLOListElement>('sceneList');

const installBtn = $<HTMLButtonElement>('installBtn');
const aboutBtn = $<HTMLButtonElement>('aboutBtn');
const offlineChip = $('offlineChip');
const offlineLabel = $('offlineLabel');
const installModal = $('installModal');
const aboutModal = $('aboutModal');
const installClose = $<HTMLButtonElement>('installClose');
const installNowBtn = $<HTMLButtonElement>('installNowBtn');
const installDoneBtn = $<HTMLButtonElement>('installDoneBtn');
const aboutClose = $<HTMLButtonElement>('aboutClose');
const aboutDoneBtn = $<HTMLButtonElement>('aboutDoneBtn');
const aboutLink = $<HTMLButtonElement>('aboutLink');

const previewCtx = previewCanvas.getContext('2d', { alpha: false });
if (!previewCtx) throw new Error('This browser does not support a 2D canvas.');

/* ---------- State ---------- */

let settings: VideoSettings = loadSettings();
let plan!: VideoPlan;
let compiled!: CompiledPlan;
let currentTime = 0;
let playing = false;
let loopPreview = true;
let hasPlayed = false;
let exporting = false;
let generating = false;
let wasPlayingBeforeScrub = false;
let rafId = 0;
let playStartWall = 0;
let playStartTime = 0;
let lastActiveScene = -1;
let markerRefs: { el: HTMLElement; fill: HTMLElement }[] = [];
let previewAc: AudioContext | null = null;
let previewAudio: SoundtrackHandle | null = null;
let genSpinner: HTMLElement | null = null;
let genIcon: Element | null = null;
let swReady = false;
let installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
let deferredPrompt: (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }) | null = null;
let lastFocus: HTMLElement | null = null;
let lastSurpriseIndex = -1;

/* ---------- Settings ---------- */

function loadSettings(): VideoSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const data = JSON.parse(raw) as Partial<VideoSettings>;
    const prompt = typeof data.prompt === 'string' && data.prompt.trim() ? data.prompt.trim().slice(0, 4000) : DEFAULT_SETTINGS.prompt;
    const style = STYLES.includes(data.style as StyleKey) ? (data.style as StyleKey) : DEFAULT_SETTINGS.style;
    const aspect: AspectKey = data.aspect === '9:16' || data.aspect === '1:1' || data.aspect === '16:9' ? data.aspect : DEFAULT_SETTINGS.aspect;
    const duration = clamp(Math.round(Number(data.duration) || DEFAULT_SETTINGS.duration), 3, 12);
    const rawSeed = Number(data.seed);
    const seed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.abs(Math.round(rawSeed)) % 100000 || 4127 : DEFAULT_SETTINGS.seed;
    const soundOn = typeof data.soundOn === 'boolean' ? data.soundOn : DEFAULT_SETTINGS.soundOn;
    return { prompt, style, aspect, duration, seed, soundOn };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* private mode or storage disabled: the app still works */
  }
}

/* ---------- Audio + playback ---------- */

function ensureAudio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!previewAc) {
    try {
      previewAc = new AudioContext();
    } catch {
      return null;
    }
  }
  if (previewAc.state === 'suspended') {
    previewAc.resume().catch(() => undefined);
  }
  return previewAc;
}

function stopPreviewAudio(fade = 0.14): void {
  if (previewAudio) {
    try {
      previewAudio.stop(fade);
    } catch {
      /* noop */
    }
    previewAudio = null;
  }
}

function startPreviewAudio(offset: number): void {
  stopPreviewAudio();
  if (!settings.soundOn) return;
  const ac = ensureAudio();
  if (!ac) return;
  if (ac.state === 'suspended') ac.resume().catch(() => undefined);
  const mood = moodForPlan(plan);
  previewAudio = startSoundtrack(ac, ac.destination, {
    duration: plan.duration,
    offset,
    seed: plan.seed,
    mood: mood.name,
    gain: 0.95,
    fadeIn: offset > 0.05 ? 0.14 : 0.5,
    fadeOut: Math.min(0.85, Math.max(0.25, (plan.duration - offset) * 0.38)),
  });
}

function startPlayback(from: number): void {
  if (exporting || generating) return;
  const D = plan.duration;
  let fromT = clamp(from, 0, D);
  if (fromT >= D - 0.02) fromT = 0;
  playing = true;
  hasPlayed = true;
  playStartTime = fromT;
  currentTime = fromT;
  startPreviewAudio(fromT);
  const lead = previewAudio ? 70 : 0;
  playStartWall = performance.now() + lead;
  cancelAnimationFrame(rafId);
  renderAt(fromT);
  updatePlayUI();
  updatePosterOverlay();
  setStageState('playing', 'Playing');
  updateTransportUI(true);

  const tick = () => {
    if (!playing) return;
    const now = performance.now();
    if (now < playStartWall) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    const elapsed = (now - playStartWall) / 1000;
    const t = playStartTime + elapsed;
    if (t >= D) {
      if (loopPreview) {
        const over = Math.min(t - D, 1);
        playStartTime = 0;
        startPreviewAudio(0);
        const leadNow = previewAudio ? 70 : 0;
        playStartWall = now + leadNow - over * 1000;
        currentTime = 0;
        renderAt(0);
        updateTransportUI(true);
        rafId = requestAnimationFrame(tick);
        return;
      }
      currentTime = D;
      renderAt(D);
      stopPlayback(false);
      return;
    }
    currentTime = t;
    renderAt(t);
    updateTransportUI(false);
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

function stopPlayback(renderFinal = false): void {
  const wasActive = playing || !!previewAudio;
  playing = false;
  cancelAnimationFrame(rafId);
  stopPreviewAudio();
  if (!wasActive) return;
  if (renderFinal) renderAt(currentTime);
  updatePlayUI();
  updatePosterOverlay();
  setStageState('idle', hasPlayed ? 'Paused' : 'Ready');
  updateTransportUI(true);
}

function pausePlayback(): void {
  stopPlayback(false);
}

function togglePlay(): void {
  if (exporting || generating) return;
  if (playing) {
    stopPlayback(false);
    return;
  }
  ensureAudio();
  startPlayback(currentTime >= plan.duration - 0.02 ? 0 : currentTime);
}

/* ---------- Stage rendering ---------- */

function renderAt(t: number): void {
  renderFrame(previewCtx!, compiled, clamp(t, 0, plan.duration));
}

function setStageState(state: 'idle' | 'playing' | 'busy' | 'error', text: string): void {
  stageCard.classList.remove('is-playing', 'is-busy', 'is-error');
  if (state === 'playing') stageCard.classList.add('is-playing');
  else if (state === 'busy') stageCard.classList.add('is-busy');
  else if (state === 'error') stageCard.classList.add('is-error');
  stageBadge.textContent = text;
}

function activeSceneIndexAt(t: number): number {
  const n = plan.scenes.length;
  const time = clamp(t, 0, plan.duration - 0.0001);
  for (let i = n - 1; i >= 0; i--) {
    if (time >= sceneStart(plan, i)) return i;
  }
  return 0;
}

function updatePlayUI(): void {
  playIconUse.setAttribute('href', playing ? '#i-pause' : '#i-play');
  playBtn.setAttribute('aria-label', playing ? 'Pause preview' : 'Play preview');
  nowLabel.textContent = playing ? 'NOW PLAYING' : exporting ? 'RENDERING' : hasPlayed ? 'PAUSED' : 'PREVIEW';
}

function updatePosterOverlay(): void {
  posterPlay.hidden = playing || exporting || hasPlayed;
}

function updateActiveSceneUI(index: number): void {
  const scene = plan.scenes[index];
  if (!scene) return;
  nowTitle.textContent = scene.title;
  nowDesc.textContent = scene.description;
  nowScene.textContent = `${String(index + 1).padStart(2, '0')} / ${String(plan.scenes.length).padStart(2, '0')}`;
}

function updateSceneCardsActive(index: number): void {
  sceneList.querySelectorAll<HTMLElement>('.scene-card').forEach((card, i) => {
    const active = i === index;
    card.classList.toggle('is-active', active);
    const btn = card.querySelector<HTMLButtonElement>('.scene-btn');
    if (btn) {
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    }
  });
}

function updateTransportUI(force: boolean): void {
  const D = plan.duration;
  const t = clamp(currentTime, 0, D);
  if (timeline.max !== String(D)) timeline.max = String(D);
  timeline.value = String(t);
  setRangeFill(timeline);
  timeCurrent.textContent = fmtTime(Math.min(t, D));
  timeTotal.textContent = fmtTime(D);

  const n = plan.scenes.length;
  const idx = activeSceneIndexAt(Math.min(t, D - 0.0001));
  markerRefs.forEach((marker, i) => {
    const w = sceneWindow(plan, Math.min(i, n - 1));
    const frac = clamp((t - w.start) / Math.max(0.001, w.end - w.start), 0, 1);
    marker.fill.style.width = `${(frac * 100).toFixed(1)}%`;
    marker.el.classList.toggle('is-active', i === idx);
  });

  if (idx !== lastActiveScene || force) {
    lastActiveScene = idx;
    updateActiveSceneUI(idx);
    updateSceneCardsActive(idx);
  }
}

/* ---------- Plan / storyboard ---------- */

function setPlan(next: VideoPlan): void {
  plan = next;
  compiled = compilePlan(plan);
  previewCanvas.width = plan.width;
  previewCanvas.height = plan.height;
  canvasShell.dataset.aspect = plan.aspect === '9:16' ? 'portrait' : plan.aspect === '1:1' ? 'square' : 'landscape';
  stageMeta.textContent = `${plan.width} × ${plan.height} · 30 fps`;
  timeTotal.textContent = fmtTime(plan.duration);
  timeline.max = String(plan.duration);
  lastActiveScene = -1;
  syncControls();
  renderStoryboard();
  renderMarkers();
  updateExportMeta();
  updateActiveSceneUI(activeSceneIndexAt(clamp(currentTime, 0, plan.duration - 0.001)));
}

function applyPlanChange(mode: 'initial' | 'generate' | 'restyle' | 'retime'): void {
  if (mode === 'initial') {
    setPlan(createPlan(settings));
    currentTime = plan.posterTime;
    hasPlayed = false;
    renderAt(currentTime);
    updateTransportUI(true);
    updatePosterOverlay();
    updatePlayUI();
    setStageState('idle', 'Ready');
    return;
  }

  const wasPlaying = playing;
  if (mode !== 'generate') pausePlayback();
  hideStatus();
  setPlan(createPlan(settings));

  if (mode === 'generate') {
    currentTime = 0;
    hasPlayed = false;
    renderAt(0);
    updateTransportUI(true);
    updatePosterOverlay();
    updatePlayUI();
    startPlayback(0);
    return;
  }

  if (mode === 'restyle') {
    currentTime = clamp(currentTime, 0, plan.duration - 0.001);
    renderAt(currentTime);
    hasPlayed = wasPlaying ? true : hasPlayed;
    updateTransportUI(true);
    updatePosterOverlay();
    updatePlayUI();
    if (wasPlaying) startPlayback(currentTime);
    return;
  }

  // Retime / reformat: show the new poster frame.
  currentTime = plan.posterTime;
  hasPlayed = false;
  renderAt(currentTime);
  updateTransportUI(true);
  updatePosterOverlay();
  updatePlayUI();
  setStageState('idle', 'Ready');
}

function renderStoryboard(): void {
  const read = plan.read;
  readTheme.textContent = read.themeLabel;
  readTime.textContent = read.timeLabel;
  readMood.textContent = read.moodLabel;
  readSeed.textContent = String(plan.seed);
  readNote.hidden = !read.note;
  readNote.textContent = read.note;
  readTags.innerHTML = read.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
  readTags.hidden = read.tags.length === 0;
  shotCount.textContent = `${plan.scenes.length} ${plan.scenes.length === 1 ? 'shot' : 'shots'}`;

  sceneList.innerHTML = plan.scenes
    .map((scene: SceneSpec, i: number) => {
      const p = scene.palette;
      const start = fmtSceneTime(sceneStart(plan, i));
      const end = fmtSceneTime(sceneEnd(plan, i));
      const bg = `linear-gradient(160deg, ${p.skyTop} 0%, ${p.skyMid} 46%, ${p.skyBottom} 100%)`;
      return `
        <li class="scene-card" data-index="${i}" style="--delay:${i * 70}ms">
          <button type="button" class="scene-btn" aria-label="Preview shot ${i + 1}: ${escapeHtml(scene.title)}">
            <span class="scene-thumb" style="background:${bg}; --thumb-ground2:${p.far};">
              <span class="scene-thumb-sun" style="background:${p.sun}; box-shadow:0 0 12px ${p.sun};"></span>
              <span class="scene-thumb-ground" style="background:${p.near};"></span>
              <span class="scene-thumb-shade"></span>
              <span class="scene-thumb-frame"></span>
            </span>
            <span class="scene-info">
              <span class="scene-top">
                <span class="scene-num">SHOT ${String(i + 1).padStart(2, '0')}</span>
                <span class="scene-time">${start} – ${end}</span>
              </span>
              <span class="scene-title">${escapeHtml(scene.title)}</span>
              <span class="scene-desc">${escapeHtml(scene.description)}</span>
            </span>
          </button>
        </li>`;
    })
    .join('');
  updateSceneCardsActive(activeSceneIndexAt(clamp(currentTime, 0, plan.duration - 0.001)));
}

function renderMarkers(): void {
  sceneMarkers.innerHTML = plan.scenes
    .map((_, i) => {
      const span = Math.max(0.2, sceneEnd(plan, i) - sceneStart(plan, i));
      return `<span class="marker" data-i="${i}" style="flex:${span.toFixed(3)} 1 0"><span class="marker-fill"></span></span>`;
    })
    .join('');
  markerRefs = Array.from(sceneMarkers.querySelectorAll<HTMLElement>('.marker')).map((el) => ({
    el,
    fill: el.querySelector<HTMLElement>('.marker-fill') as HTMLElement,
  }));
}

/* ---------- Static controls ---------- */

const ASPECTS: { key: AspectKey; label: string; icon: string }[] = [
  { key: '16:9', label: 'Landscape', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1.6" y="4.6" width="16.8" height="10.8" rx="2"/></svg>' },
  { key: '9:16', label: 'Portrait', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5.8" y="1.6" width="8.4" height="16.8" rx="2"/></svg>' },
  { key: '1:1', label: 'Square', icon: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3.4" y="3.4" width="13.2" height="13.2" rx="2"/></svg>' },
];

function buildStaticControls(): void {
  styleGrid.innerHTML = STYLES.map(
    (style) => `
      <button class="style-tile sw-${style}" type="button" role="radio" aria-checked="false" data-style="${style}" aria-label="${STYLE_LABELS[style]} style">
        <span class="style-swatch" aria-hidden="true"></span>
        <span class="style-check" aria-hidden="true">${icon('i-check')}</span>
        <span class="style-name">${STYLE_LABELS[style]}</span>
      </button>`,
  ).join('');

  aspectGroup.innerHTML = ASPECTS.map(
    (a) => `
      <button class="seg-btn" type="button" role="radio" aria-checked="false" data-aspect="${a.key}" aria-label="${a.label} ${a.key}">
        ${a.icon}
        <span>${a.label}</span>
      </button>`,
  ).join('');

  suggestionsEl.innerHTML = '';
  SUGGESTIONS.forEach((s) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggestion';
    btn.textContent = s.label;
    btn.addEventListener('click', () => {
      if (generating || exporting) return;
      settings.prompt = s.prompt;
      promptInput.value = s.prompt;
      saveSettings();
      updateCharCount();
      void handleGenerate();
    });
    suggestionsEl.appendChild(btn);
  });

  genIcon = generateBtn.querySelector('.gen-content > .icon');
}

function syncControls(): void {
  promptInput.value = settings.prompt;
  updateCharCount();
  styleGrid.querySelectorAll<HTMLButtonElement>('.style-tile').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.style === settings.style));
    btn.tabIndex = btn.dataset.style === settings.style ? 0 : -1;
  });
  aspectGroup.querySelectorAll<HTMLButtonElement>('.seg-btn').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.aspect === settings.aspect));
    btn.tabIndex = btn.dataset.aspect === settings.aspect ? 0 : -1;
  });
  const scripted = plan?.scripted === true;
  durationInput.disabled = scripted;
  durationInput.title = scripted ? 'Shot lengths come from your script.' : '';
  if (scripted) {
    durationInput.max = String(Math.max(12, Math.ceil(plan.duration)));
    durationInput.value = String(Math.min(Number(durationInput.max), Math.round(plan.duration)));
    durationValue.textContent = `${Math.round(plan.duration)} sec · from script`;
  } else {
    durationInput.max = '12';
    durationInput.value = String(settings.duration);
    durationValue.textContent = `${settings.duration} sec`;
  }
  durationValue.classList.toggle('is-scripted', scripted);
  updateRangeLabels(scripted);
  setRangeFill(durationInput);
  soundToggle.setAttribute('aria-checked', String(settings.soundOn));
  muteBtn.classList.toggle('is-active', !settings.soundOn);
  muteBtn.setAttribute('aria-pressed', String(!settings.soundOn));
  muteBtn.setAttribute('aria-label', settings.soundOn ? 'Mute soundtrack' : 'Unmute soundtrack');
  muteBtn.title = settings.soundOn ? 'Mute soundtrack' : 'Unmute soundtrack';
  muteIconUse.setAttribute('href', settings.soundOn ? '#i-volume' : '#i-volume-off');
  seedValue.textContent = String(settings.seed);
}

const PROMPT_LIMIT = 4000;

function updateCharCount(): void {
  const len = promptInput.value.length;
  charCount.textContent = String(len);
  charCount.parentElement?.classList.toggle('is-near', len > PROMPT_LIMIT - 200);
}

function updateRangeLabels(scripted: boolean): void {
  const labels = document.getElementById('rangeLabels');
  if (!labels) return;
  labels.classList.toggle('is-scripted', scripted);
  labels.innerHTML = scripted
    ? `<span>Shot lengths come from your script · ${plan.scenes.length} shots</span>`
    : `<span>3s</span><span>6s</span><span>9s</span><span>12s</span>`;
}

/* ---------- Status / export UI ---------- */

function showStatus(kind: 'success' | 'error' | 'info', text: string): void {
  exportStatus.hidden = false;
  exportStatus.className = `export-status ${kind}`;
  exportStatus.textContent = text;
}

function hideStatus(): void {
  exportStatus.hidden = true;
  exportStatus.textContent = '';
  exportStatus.className = 'export-status';
}

function updateExportMeta(): void {
  const format = bestVideoFormat(settings.soundOn);
  const label = format?.label ?? 'Video';
  exportSub.textContent = `${label} · ${plan.width} × ${plan.height} · 30 fps${settings.soundOn ? ' · with soundtrack' : ' · silent'}`;
  updateExportButton();
}

function updateExportButton(): void {
  if (exporting) return;
  if (generating) {
    exportBtn.disabled = true;
    exportLabel.textContent = 'Preparing film';
    return;
  }
  if (!videoFormatSupported()) {
    exportBtn.disabled = true;
    exportLabel.textContent = 'Export unavailable';
    exportBtn.title = 'Video export needs Chrome, Edge or a current Android browser.';
    return;
  }
  const format = bestVideoFormat(settings.soundOn);
  exportBtn.disabled = false;
  exportLabel.textContent = `Export ${format?.label ?? 'video'}`;
  exportBtn.title = 'Render and download this film';
}

function setExportProgress(p: number): void {
  const pct = Math.round(clamp(p, 0, 1) * 100);
  exportOverlaySub.textContent = p >= 1 ? 'Finishing the file…' : `Keep this tab open · ${pct}%`;
  exportProgressBar.style.width = `${pct}%`;
  exportLabel.textContent = `Exporting ${pct}%`;
  setStageState('busy', `Rendering ${pct}%`);
}

/* ---------- Actions ---------- */

function setGenerateBusy(busy: boolean, label: string): void {
  generateBtn.disabled = busy;
  generateLabel.textContent = label;
  if (busy) {
    if (genIcon instanceof HTMLElement) genIcon.style.display = 'none';
    if (!genSpinner && genIcon) {
      genSpinner = document.createElement('span');
      genSpinner.className = 'gen-spinner';
      genSpinner.setAttribute('aria-hidden', 'true');
      genIcon.insertAdjacentElement('afterend', genSpinner);
    }
    if (genSpinner) genSpinner.hidden = false;
  } else {
    if (genSpinner) genSpinner.hidden = true;
    if (genIcon instanceof HTMLElement) genIcon.style.display = '';
  }
}

async function handleGenerate(): Promise<void> {
  if (generating || exporting) return;
  const text = promptInput.value.trim();
  if (!text) {
    promptInput.setCustomValidity('Give Lucid a few words to paint.');
    promptInput.reportValidity();
    promptInput.focus();
    return;
  }
  promptInput.setCustomValidity('');
  settings.prompt = text;
  saveSettings();
  // Unlock the audio context while we still have the click gesture.
  ensureAudio();
  generating = true;
  hideStatus();
  setGenerateBusy(true, 'Composing scenes…');
  setStageState('busy', 'Composing');
  exportBtn.disabled = true;
  exportLabel.textContent = 'Preparing film';
  pausePlayback();
  // Let the busy state paint before the plan and heavy compilation run.
  await new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 240)));
  try {
    // Clear the busy flag before playback starts: startPlayback ignores calls while generating.
    generating = false;
    applyPlanChange('generate');
  } catch (error) {
    console.error(error);
    setStageState('error', 'Error');
    showStatus('error', 'Lucid could not compose this film. Try a shorter prompt or reload the app.');
  } finally {
    generating = false;
    setGenerateBusy(false, 'Generate video');
    updateExportButton();
  }
}

function handleSurprise(): void {
  if (generating || exporting) return;
  let idx = lastSurpriseIndex;
  for (let i = 0; i < 8 && idx === lastSurpriseIndex; i++) idx = Math.floor(Math.random() * SURPRISE_IDEAS.length);
  lastSurpriseIndex = idx;
  const idea = SURPRISE_IDEAS[idx];
  settings.prompt = idea.prompt;
  settings.style = idea.style;
  settings.seed = randomSeed();
  promptInput.value = idea.prompt;
  saveSettings();
  syncControls();
  void handleGenerate();
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function handleExport(): void {
  if (exporting || generating) return;
  if (!videoFormatSupported()) {
    showStatus('error', 'This browser cannot record video. Use Chrome, Edge or a current Android browser.');
    return;
  }
  exporting = true;
  pausePlayback();
  hideStatus();
  ensureAudio();
  exportOverlay.hidden = false;
  exportBtn.disabled = true;
  exportProgressBar.style.width = '0%';
  exportOverlaySub.textContent = 'Keep this tab open · 0%';
  exportLabel.textContent = 'Exporting 0%';
  setStageState('busy', 'Rendering 0%');
  updatePosterOverlay();

  void (async () => {
    let savedName = '';
    let savedBytes = 0;
    let nativeUri = '';
    const native = Capacitor.isNativePlatform();
    let failure: string | null = null;
    try {
      const result = await exportVideo({
        compiled,
        includeAudio: settings.soundOn,
        onProgress: (p) => setExportProgress(p),
      });
      savedName = `lucid-${slugify(plan.title)}-${plan.seed}.${result.extension}`;
      savedBytes = result.bytes;
      if (native) {
        // The Android WebView cannot save blob links. Write into Documents and offer Share.
        const data = await blobToBase64(result.blob);
        await Filesystem.writeFile({ path: savedName, data, directory: Directory.Documents, recursive: true });
        nativeUri = (await Filesystem.getUri({ path: savedName, directory: Directory.Documents })).uri;
      } else {
        downloadBlob(result.blob, savedName);
      }
    } catch (error) {
      console.error(error);
      failure = error instanceof Error ? error.message : String(error);
    } finally {
      exporting = false;
      exportOverlay.hidden = true;
      exportProgressBar.style.width = '0%';
      updateExportMeta();
      updatePosterOverlay();
      updatePlayUI();
      if (failure) {
        setStageState('error', 'Export failed');
        showStatus(
          'error',
          `${failure} If it keeps happening, turn the soundtrack off or try Chrome or Edge.`,
        );
      } else {
        setStageState('idle', 'Saved');
        if (native) {
          showStatus(
            'success',
            `Saved to Documents/${savedName} · ${formatBytes(savedBytes)}. Use Share to send it to Gallery or another app.`,
          );
          try {
            await Share.share({ title: savedName, dialogTitle: 'Share your film', url: nativeUri });
          } catch {
            /* the user closed the share sheet, the file is already saved */
          }
        } else {
          showStatus(
            'success',
            `Saved ${savedName} · ${formatBytes(savedBytes)}${settings.soundOn ? ' · with soundtrack' : ' · no audio'}. Check your Downloads folder.`,
          );
        }
      }
    }
  })();
}

function jumpToScene(index: number): void {
  if (exporting || generating) return;
  pausePlayback();
  const mid = (sceneStart(plan, index) + sceneEnd(plan, index)) / 2;
  currentTime = clamp(mid, 0, Math.max(0, plan.duration - 0.02));
  hasPlayed = true;
  renderAt(currentTime);
  updateTransportUI(true);
  updatePosterOverlay();
  updatePlayUI();
  setStageState('idle', 'Paused');
  if (window.matchMedia('(max-width: 1180px)').matches) {
    stageCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* ---------- Modals / install ---------- */

function anyModalOpen(): boolean {
  return !installModal.hidden || !aboutModal.hidden;
}

function updateInstallUI(): void {
  installBtn.hidden = installed;
  installNowBtn.hidden = !deferredPrompt || installed;
}

function openModal(modal: HTMLElement, trigger?: HTMLElement | null): void {
  lastFocus = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  installModal.hidden = true;
  aboutModal.hidden = true;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  updateInstallUI();
  window.setTimeout(() => {
    const target = modal.querySelector<HTMLElement>('button:not([hidden])');
    target?.focus();
  }, 40);
}

function closeModal(modal: HTMLElement): void {
  modal.hidden = true;
  if (!anyModalOpen()) document.body.classList.remove('modal-open');
  const focusTarget = lastFocus;
  lastFocus = null;
  if (focusTarget && document.contains(focusTarget) && !focusTarget.hidden) focusTarget.focus();
}

async function triggerNativeInstall(): Promise<void> {
  if (!deferredPrompt) return;
  const ev = deferredPrompt;
  deferredPrompt = null;
  updateInstallUI();
  try {
    await ev.prompt();
    const choice = await ev.userChoice;
    if (choice.outcome === 'accepted') {
      installed = true;
      updateInstallUI();
      closeModal(installModal);
    } else {
      updateInstallUI();
    }
  } catch {
    updateInstallUI();
  }
}

function openInstall(): void {
  if (installed) return;
  if (deferredPrompt) {
    void triggerNativeInstall();
  } else {
    openModal(installModal, installBtn);
  }
}

function openAbout(): void {
  openModal(aboutModal, aboutBtn);
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
  updateInstallUI();
});

window.addEventListener('appinstalled', () => {
  installed = true;
  deferredPrompt = null;
  updateInstallUI();
  if (!aboutModal.hidden) closeModal(aboutModal);
  else if (!installModal.hidden) closeModal(installModal);
});

/* ---------- Offline chip / service worker ---------- */

function updateOfflineChip(): void {
  const offline = navigator.onLine === false;
  offlineChip.classList.toggle('is-offline', offline);
  if (offline) offlineLabel.textContent = 'Offline · local engine';
  else offlineLabel.textContent = swReady ? 'Offline ready' : '100% on-device';
}

function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  // The desktop app and APK load from local files; there is no server to serve a worker.
  if (window.location.protocol === 'file:' || window.location.protocol === 'capacitor:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        swReady = true;
        updateOfflineChip();
      })
      .catch((error) => {
        console.warn('Lucid service worker was not registered:', error);
      });
  });
}

/* ---------- Event wiring ---------- */

function bindEvents(): void {
  promptInput.addEventListener('input', () => {
    promptInput.setCustomValidity('');
    settings.prompt = promptInput.value;
    saveSettings();
    updateCharCount();
  });
  promptInput.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      void handleGenerate();
    }
  });

  surpriseBtn.addEventListener('click', handleSurprise);
  generateBtn.addEventListener('click', () => void handleGenerate());
  seedBtn.addEventListener('click', () => {
    if (generating || exporting) return;
    settings.seed = randomSeed();
    saveSettings();
    syncControls();
    applyPlanChange('retime');
  });

  styleGrid.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('.style-tile');
    if (!btn || generating || exporting) return;
    const style = btn.dataset.style as StyleKey;
    if (style === settings.style) return;
    settings.style = style;
    saveSettings();
    syncControls();
    applyPlanChange('restyle');
  });
  styleGrid.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const tiles = Array.from(styleGrid.querySelectorAll<HTMLButtonElement>('.style-tile'));
    const cur = tiles.findIndex((t) => t.dataset.style === settings.style);
    if (cur < 0) return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = tiles[(cur + delta + tiles.length) % tiles.length];
    next.focus();
    next.click();
  });

  aspectGroup.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('.seg-btn');
    if (!btn || generating || exporting) return;
    const aspect = btn.dataset.aspect as AspectKey;
    if (aspect === settings.aspect) return;
    settings.aspect = aspect;
    saveSettings();
    syncControls();
    applyPlanChange('retime');
  });

  durationInput.addEventListener('input', () => {
    durationValue.textContent = `${durationInput.value} sec`;
    setRangeFill(durationInput);
  });
  durationInput.addEventListener('change', () => {
    if (generating || exporting || plan.scripted) return;
    settings.duration = clamp(Math.round(Number(durationInput.value) || 6), 3, 12);
    saveSettings();
    syncControls();
    applyPlanChange('retime');
  });

  soundToggle.addEventListener('click', () => {
    settings.soundOn = !settings.soundOn;
    saveSettings();
    syncControls();
    updateExportMeta();
    if (playing) {
      if (settings.soundOn) startPreviewAudio(currentTime);
      else stopPreviewAudio();
    }
  });
  muteBtn.addEventListener('click', () => {
    settings.soundOn = !settings.soundOn;
    saveSettings();
    syncControls();
    updateExportMeta();
    if (playing) {
      if (settings.soundOn) startPreviewAudio(currentTime);
      else stopPreviewAudio();
    }
  });

  playBtn.addEventListener('click', togglePlay);
  bigPlayBtn.addEventListener('click', togglePlay);

  timeline.addEventListener('pointerdown', () => {
    wasPlayingBeforeScrub = playing;
    if (playing) pausePlayback();
  });
  timeline.addEventListener('input', () => {
    if (exporting) return;
    if (playing) pausePlayback();
    currentTime = clamp(Number(timeline.value) || 0, 0, plan.duration);
    hasPlayed = true;
    updatePosterOverlay();
    updatePlayUI();
    renderAt(currentTime);
    updateTransportUI(true);
    if (!wasPlayingBeforeScrub) setStageState('idle', 'Paused');
  });
  timeline.addEventListener('change', () => {
    if (wasPlayingBeforeScrub && !exporting && !generating) {
      wasPlayingBeforeScrub = false;
      startPlayback(currentTime);
    }
    wasPlayingBeforeScrub = false;
  });

  loopBtn.addEventListener('click', () => {
    loopPreview = !loopPreview;
    loopBtn.setAttribute('aria-pressed', String(loopPreview));
    loopBtn.classList.toggle('is-active', loopPreview);
  });

  sceneList.addEventListener('click', (event) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('.scene-card');
    if (!card) return;
    jumpToScene(Number(card.dataset.index) || 0);
  });

  exportBtn.addEventListener('click', handleExport);

  installBtn.addEventListener('click', openInstall);
  aboutBtn.addEventListener('click', () => openModal(aboutModal, aboutBtn));
  aboutLink.addEventListener('click', () => openModal(aboutModal, aboutLink));
  installNowBtn.addEventListener('click', () => void triggerNativeInstall());
  installDoneBtn.addEventListener('click', () => closeModal(installModal));
  installClose.addEventListener('click', () => closeModal(installModal));
  aboutDoneBtn.addEventListener('click', () => closeModal(aboutModal));
  aboutClose.addEventListener('click', () => closeModal(aboutModal));

  [installModal, aboutModal].forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) closeModal(modal);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!aboutModal.hidden) closeModal(aboutModal);
      else if (!installModal.hidden) closeModal(installModal);
      return;
    }
    if (event.code === 'Space' && !anyModalOpen()) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || !!target?.isContentEditable;
      if (!editing) {
        event.preventDefault();
        togglePlay();
      }
    }
  });

  window.addEventListener('online', updateOfflineChip);
  window.addEventListener('offline', updateOfflineChip);
  window.addEventListener('beforeunload', (event) => {
    if (exporting) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && previewAc && previewAc.state === 'suspended' && playing) {
      previewAc.resume().catch(() => undefined);
    }
  });
}

/* ---------- Boot ---------- */

function boot(): void {
  buildStaticControls();
  bindEvents();
  updateInstallUI();
  updateOfflineChip();
  registerServiceWorker();

  // Build the initial film (saved settings or the demo).
  setPlan(createPlan(settings));
  currentTime = plan.posterTime;
  hasPlayed = false;
  renderAt(currentTime);
  updateTransportUI(true);
  updatePosterOverlay();
  updatePlayUI();
  setStageState('idle', 'Ready');
  updateExportButton();
}

boot();
