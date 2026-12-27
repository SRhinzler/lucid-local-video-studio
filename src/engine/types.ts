export type ThemeKey =
  | 'cosmos'
  | 'city'
  | 'peaks'
  | 'ocean'
  | 'forest'
  | 'desert'
  | 'meadow'
  | 'abstract';

export type StyleKey = 'cinematic' | 'neon' | 'anime' | 'watercolor' | 'noir' | 'retro';
export type TimeKey = 'dawn' | 'day' | 'dusk' | 'night';
export type AspectKey = '16:9' | '9:16' | '1:1';

export const THEMES: ThemeKey[] = [
  'cosmos',
  'city',
  'peaks',
  'ocean',
  'forest',
  'desert',
  'meadow',
  'abstract',
];

export const STYLES: StyleKey[] = ['cinematic', 'neon', 'anime', 'watercolor', 'noir', 'retro'];

export const THEME_LABELS: Record<ThemeKey, string> = {
  cosmos: 'Cosmos',
  city: 'City',
  peaks: 'Mountains',
  ocean: 'Ocean',
  forest: 'Forest',
  desert: 'Desert',
  meadow: 'Meadow',
  abstract: 'Abstract',
};

export const STYLE_LABELS: Record<StyleKey, string> = {
  cinematic: 'Cinematic',
  neon: 'Neon',
  anime: 'Anime',
  watercolor: 'Watercolor',
  noir: 'Noir',
  retro: 'Retro',
};

export const TIME_LABELS: Record<TimeKey, string> = {
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night',
};

export interface Palette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  glow: string;
  sun: string;
  sunGlow: string;
  far: string;
  mid: string;
  near: string;
  base: string;
  base2: string;
  accent: string;
  accent2: string;
  cloud: string;
  cloudHi: string;
  light: string;
  star: string;
}

/** The short form used by the hand-written palette table. */
export interface BasePalette {
  sky: [string, string, string];
  glow: string;
  sun: string;
  far: string;
  near: string;
  base: string;
  base2: string;
  accent: string;
  accent2: string;
}

export interface VideoSettings {
  prompt: string;
  style: StyleKey;
  aspect: AspectKey;
  duration: number;
  seed: number;
  soundOn: boolean;
}

export type StoryCharacterId = 'boy' | 'girl' | 'father' | 'mother' | 'teacher' | 'student';

export type StoryAction =
  | 'search'
  | 'discover'
  | 'hesitate'
  | 'hide'
  | 'courage'
  | 'show'
  | 'handover'
  | 'disappointed'
  | 'silent'
  | 'cry'
  | 'smile'
  | 'talk'
  | 'walk';

export type StoryPlace = 'home' | 'school' | 'classroom' | 'street';

export interface StorySpec {
  /** Short shot title. */
  title: string;
  /** The script line for this shot, shown as a caption. */
  line: string;
  place: StoryPlace;
  characters: StoryCharacterId[];
  actions: StoryAction[];
  score?: string;
  time: TimeKey;
  era?: string;
}

export interface SceneSpec {
  id: number;
  style: StyleKey;
  theme: ThemeKey;
  time: TimeKey;
  shot: number;
  title: string;
  description: string;
  palette: Palette;
  seed: number;
  mods: string[];
  keyword: string;
  /** Present when the shot comes from a written story script. */
  story?: StorySpec;
  /** Start and end time of this shot in the film, in seconds. */
  start?: number;
  end?: number;
}

export interface PromptRead {
  themeLabel: string;
  timeLabel: string;
  moodLabel: string;
  tags: string[];
  fallback: boolean;
  note: string;
}

export interface VideoPlan extends VideoSettings {
  width: number;
  height: number;
  fps: number;
  title: string;
  scenes: SceneSpec[];
  read: PromptRead;
  posterTime: number;
  /** True when shot lengths come from a written story script. */
  scripted?: boolean;
}

export interface CompiledScene {
  spec: SceneSpec;
  index: number;
  W: number;
  H: number;
  R: number;
  /** True when height is larger than width. */
  portrait: boolean;
  pal: Palette;
  mods: Set<string>;
  data: any;
}

export interface AudioMood {
  name: 'calm' | 'tense' | 'luminous' | 'mystic';
  energy: number;
}
