import { hashString, rngFor } from './random';
import type {
  AspectKey,
  Palette,
  SceneSpec,
  StoryAction,
  StoryCharacterId,
  StoryPlace,
  StorySpec,
  StyleKey,
  TimeKey,
  VideoPlan,
  VideoSettings,
} from './types';

/** One shot read from a written script. */
export interface StoryBeat {
  title: string;
  line: string;
  duration: number;
  /** True when the script gave this shot a length. */
  hasDuration: boolean;
  place: StoryPlace;
  characters: StoryCharacterId[];
  actions: StoryAction[];
  score?: string;
  time: TimeKey;
}

export interface StoryParse {
  beats: StoryBeat[];
  notes: string[];
  styleHint?: StyleKey;
  era?: string;
  time: TimeKey;
}

const DURATION_RE = /\b(\d+(?:\.\d+)?)\s*(?:sec(?:ond)?s?|s)\b/i;
const NUMBERED_RE = /^\s*(\d+)\s*[.)]\s*(.+)$/;

const META_RE =
  /^\s*(?:visual style|style|look|tone|note|setting|music|sound|audio|camera|lighting|aspect|colour|color)\s*[:\-]/i;

const STYLE_NOTE_RE =
  /^\s*(?:the\s+(?:boy|girl|man|woman|child|kid|characters?|actors?|father|mother|parents?)\s+(?:will|should|wears?|wore)|use\s+(?:a\s+)?(?:serious|subtle|natural|soft|warm|cool|simple|plain|realistic|photorealistic)|no\s+(?:religious|exaggerated|melodrama|dialogue|text|music|sound)|keep\s+(?:it|the|everything)|avoid\s+|do\s+not\s+use|don't\s+use|this\s+is\s+)/i;

const PERSON_RE =
  /\b(?:he|she|his|her|him|hers|they|their|boy|girl|son|daughter|father|mother|dad|mom|parents?|teacher|student|lads?|teen(?:ager)?|man|woman|kid|child)\b/gi;

const THEME_WORDS_RE =
  /\b(?:landscape|mountains?|ocean|sea|lighthouse|forest|desert|dunes?|meadow|nebula|galaxy|cosmos|skyline|cityscape|sunrise|sunset|aurora|waterfall|valley|beach)\b/i;

function cleanTitle(raw: string): string {
  return raw
    .replace(/^[\s\-–—:,.]+|[\s\-–—:,.]+$/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 44);
}

function titleCase(text: string): string {
  return text
    .split(/\s+/)
    .map((w) => (w.length > 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'then', 'his', 'her', 'he', 'she', 'it', 'its', 'to', 'of', 'in', 'on', 'at', 'as', 'with',
  'just', 'that', 'this', 'is', 'are', 'was', 'were', 'for', 'from', 'by', 'both', 'after', 'before', 'while', 'but',
]);

function autoTitle(line: string, actions: StoryAction[], score?: string): string {
  const lower = line.toLowerCase();
  if (score && (actions.includes('search') || actions.includes('discover'))) return 'The Result';
  if (actions.includes('hesitate') || actions.includes('show') || actions.includes('hide')) return 'Facing Parents';
  if (actions.includes('disappointed') || actions.includes('silent')) return 'Disappointment';
  if (actions.includes('smile')) return 'A Quiet Relief';
  if (actions.includes('cry')) return 'Tears';
  if (/\b(?:marksheet|mark sheet|report card)\b/.test(lower)) return 'The Marksheet';
  if (/\b(?:result|results|score|scored|marks)\b/.test(lower)) return 'The Result';
  const words = line
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()));
  if (words.length === 0) return 'Scene';
  return titleCase(words.slice(0, 3).join(' ')).slice(0, 32);
}

function detectCharacters(lower: string): StoryCharacterId[] {
  const chars: StoryCharacterId[] = [];
  const add = (id: StoryCharacterId) => {
    if (!chars.includes(id)) chars.push(id);
  };
  const hasGirl = /\b(?:girl|daughter|sister|she|her|hers)\b/.test(lower) && !/\b(?:mother|mom|mum|mummy|wife)\b/.test(lower);
  const hasBoy = /\b(?:boy|son|lad|teen(?:ager)?|he|his|him)\b/.test(lower) || /\bstudent\b/.test(lower);
  if (hasBoy && !hasGirl) add('boy');
  if (hasGirl) add('girl');
  if (/\b(?:parents?)\b/.test(lower)) {
    add('father');
    add('mother');
  }
  if (/\b(?:father|dad|papa|appa|dadaji)\b/.test(lower)) add('father');
  if (/\b(?:mother|mom|mum|mummy|amma|maa|wife)\b/.test(lower)) add('mother');
  if (/\b(?:teacher|sir|madam|miss|professor|principal|guruji)\b/.test(lower)) add('teacher');
  return chars;
}

function detectPlace(lower: string, chars: StoryCharacterId[]): StoryPlace {
  if (/\b(?:classroom|lecture hall|chalkboard|blackboard|bench|desk)\b/.test(lower)) return 'classroom';
  if (/\b(?:street|road|market|bazaar|bus stop|railway|train|outside|gali|lane|terrace|balcony)\b/.test(lower)) return 'street';
  // An explicit home cue wins, even when the line also mentions exam results.
  if (/\b(?:at home|home|house|kitchen|dining|drawing room|living room|room|hall|doorway|table|sofa)\b/.test(lower)) return 'home';
  if (
    /\b(?:school|exam(?:ination)?|notice board|principal|teacher|corridor|hallway|results? board|result board|report card day)\b/.test(
      lower,
    ) ||
    (/\b(?:searches|searching|scans|scanning)\b/.test(lower) && /\b(?:results?|list|marks)\b/.test(lower) && !/\bparents?\b/.test(lower))
  ) {
    return 'school';
  }
  if (chars.includes('father') || chars.includes('mother')) return 'home';
  return 'school';
}

const ACTION_RULES: { action: StoryAction; re: RegExp }[] = [
  { action: 'search', re: /\b(?:search(?:es|ed|ing)?|looks?\s+for|looking\s+for|scans?|scanning|scanned|checks?(?:\s+the)?\s+(?:results?|list|board|marks))\b/i },
  { action: 'discover', re: /\b(?:discover(?:s|ed|ing)?|finds?\s+out|found\s+out|realis(?:es|ed)|realiz(?:es|ed)|sees?\s+(?:that|his|her|the\s+(?:score|marks|result))|learns?|notices?)\b/i },
  { action: 'hesitate', re: /\b(?:hesitat(?:es|ed|ing|ion)|nervous(?:ly)?|afraid|scared|fear(?:ful)?|unsure|reluctant(?:ly)?|worried|anxious)\b/i },
  { action: 'hide', re: /\b(?:hid(?:es|e|ing|den)?|pockets?|stuffs?|behind\s+(?:his|her)\s+back|out\s+of\s+sight)\b/i },
  { action: 'courage', re: /\b(?:gathers?\s+courage|musters?\s+courage|takes?\s+(?:a\s+)?(?:deep\s+)?breath|steadies?|braces?)\b/i },
  { action: 'show', re: /\b(?:show(?:s|ed|ing)?|presents?|holds?\s+(?:it|the\s+\w+|up)|reveals?|confess(?:es)?)\b/i },
  { action: 'handover', re: /\b(?:hands?\s+(?:it|the|them|over)|passed|passes|gives?\s+(?:it|the|them)\s+to|takes?\s+(?:it|the)\s+from)\b/i },
  { action: 'disappointed', re: /\b(?:disappoint(?:ed|ment|ing)?|let\s+down|upset|dejected|disheartened|sad(?:dened)?|sighs?|frowns?|shakes?\s+(?:his|her)\s+head)\b/i },
  { action: 'silent', re: /\b(?:silen(?:t|tly|ce)|without\s+(?:a\s+)?word|no\s+one\s+speaks|quiet(?:ly)?|stillness|nobody\s+speaks)\b/i },
  { action: 'cry', re: /\b(?:cries|crying|tears?|sobs?|weeps?|weeping)\b/i },
  { action: 'smile', re: /\b(?:smiles?|smiling|happy|proud|relieved|hugs?|embraces?|comforts?)\b/i },
  { action: 'talk', re: /\b(?:says?|asks?|tells?|speaks?|whispers?|explains?|asks?\s+\w+)\b/i },
  { action: 'walk', re: /\b(?:walks?|enters?|leaves?|arrives?|steps?\s+(?:in|forward)|approaches?|turns?\s+(?:away|to))\b/i },
];

function detectActions(text: string): { action: StoryAction; index: number }[] {
  const found: { action: StoryAction; index: number }[] = [];
  for (const rule of ACTION_RULES) {
    const m = rule.re.exec(text);
    if (m) found.push({ action: rule.action, index: m.index });
  }
  found.sort((a, b) => a.index - b.index);
  return found;
}

function detectScore(text: string): string | undefined {
  const percent = /(\d{1,3}(?:\.\d+)?)\s*%/.exec(text);
  if (percent) return `${percent[1]}%`;
  const marks = /\b(?:scored|score|marks|got|secured|obtained)\s+(?:just|only|about|around)?\s*(\d{1,3})(?:\s*(?:out\s+of|\/)\s*(\d{1,3}))?/i.exec(text);
  if (marks) {
    if (marks[2] && Number(marks[2]) > 0) {
      const pct = Math.round((Number(marks[1]) / Number(marks[2])) * 100);
      return `${pct}%`;
    }
    return `${marks[1]}%`;
  }
  return undefined;
}

function detectStoryTime(lower: string): TimeKey {
  if (/\b(?:night|midnight|moonlit|after dark|late evening)\b/.test(lower)) return 'night';
  if (/\b(?:morning|sunrise|dawn|early)\b/.test(lower)) return 'dawn';
  if (/\b(?:evening|sunset|dusk|twilight|golden hour)\b/.test(lower)) return 'dusk';
  return 'day';
}

function styleHintFor(lower: string): StyleKey | undefined {
  if (/\b(?:anime|manga|animated\s+anime)\b/.test(lower)) return 'anime';
  if (/\b(?:noir|black\s+and\s+white|monochrome)\b/.test(lower)) return 'noir';
  if (/\b(?:watercolou?r|painterly)\b/.test(lower)) return 'watercolor';
  if (/\b(?:retro|80s|nineties|vintage)\b/.test(lower)) return 'retro';
  if (/\b(?:neon|cyberpunk|synthwave)\b/.test(lower)) return 'neon';
  if (/\b(?:photorealistic|photo\s*real|realistic|cinematic|live[- ]action|drama|film)\b/.test(lower)) return 'cinematic';
  return undefined;
}

/**
 * Reads a written script, such as:
 *   4. Facing parents 8 sec He hesitates, hides the marksheet, then shows his parents.
 * Returns null when the prompt does not look like a story.
 */
export function parseStoryScript(prompt: string): StoryParse | null {
  const raw = prompt.replace(/\r/g, '').trim();
  if (!raw) return null;
  const lines = raw
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const notes: string[] = [];
  const beatLines: { line: string; numbered: boolean; metaTitle?: string }[] = [];
  let durationCues = 0;

  for (const line of lines) {
    if (META_RE.test(line) || STYLE_NOTE_RE.test(line)) {
      notes.push(line);
      continue;
    }
    const numbered = NUMBERED_RE.exec(line);
    if (numbered) {
      beatLines.push({ line: numbered[2].trim(), numbered: true });
      continue;
    }
    // A non-numbered line with a shot length or a narrative sentence is a shot.
    const hasDuration = DURATION_RE.test(line);
    if (hasDuration) {
      beatLines.push({ line, numbered: false });
      continue;
    }
    if (line.length > 24 || /\b(?:scroll|marksheet|report card)\b/i.test(line)) {
      beatLines.push({ line, numbered: false });
    } else {
      notes.push(line);
    }
  }

  // Count the whole prompt for duration cues so that a single-line shot still counts.
  durationCues = (raw.match(/\b\d+(?:\.\d+)?\s*(?:sec(?:ond)?s?|s)\b/gi) ?? []).length;
  const personCues = (raw.match(PERSON_RE) ?? []).length;
  const hasNarrativeCues =
    /\b(?:marksheet|mark sheet|report card|results?|scored|exam|hesitates?|hides?|disappointed|disappointment|parents?|father|mother|teacher|boy|girl|silent(?:ly)?|gathers?\s+courage)\b/i.test(
      raw,
    );

  // Strong story cues can carry a single sentence, like "A boy reads his marksheet at home."
  const strongCues =
    /\b(?:marksheet|mark sheet|report card|exam(?:ination)?|results?|scored|hesitat(?:es|ed|ing)|hid(?:es|e|ing)?|disappoint(?:ed|ment)|gathers?\s+courage|parents?|classroom|marks)\b/i.test(
      raw,
    );
  const multiLineStory =
    beatLines.length >= 2 &&
    (durationCues > 0 ||
      beatLines.some((b) => b.numbered) ||
      (personCues >= 2 && (hasNarrativeCues || raw.length > 160)));
  const singleLineStory = beatLines.length === 1 && strongCues && personCues >= 1 && raw.length >= 16;
  const looksLikeStory = multiLineStory || singleLineStory;

  if (!looksLikeStory) return null;
  // Landscape scene prompts stay with the landscape engine.
  const storyish =
    strongCues || hasNarrativeCues || /\b(?:scene|shot|cut to|close[- ]up|he |she |they )\b/i.test(raw);
  if (!storyish && THEME_WORDS_RE.test(raw)) return null;

  const beats: StoryBeat[] = [];
  for (const entry of beatLines) {
    let line = entry.line;
    let title = '';
    let duration = 0;
    let hasDuration = false;

    const durMatch = DURATION_RE.exec(line);
    if (durMatch) {
      hasDuration = true;
      duration = Math.min(30, Math.max(1, Number(durMatch[1]) || 5));
      const before = line.slice(0, durMatch.index).trim();
      const after = line.slice(durMatch.index + durMatch[0].length).replace(/^[\s\-–—:,.]+/, '').trim();
      // "Facing parents 8 sec He hesitates..." -> title before the length.
      if (before && before.split(/\s+/).length <= 6 && !/[.!?]$/.test(before)) {
        title = cleanTitle(before);
        line = after || before;
      } else if (before && after) {
        // "He hesitates 8 sec, then shows..." -> length sits inside the sentence.
        line = `${before} ${after}`.trim();
      } else {
        line = after || before;
      }
    }

    if (!line) line = title || 'A quiet moment';

    const lower = line.toLowerCase();
    const chars = detectCharacters(lower);
    const actions = detectActions(line).map((a) => a.action);
    const place = detectPlace(lower, chars);
    const score = detectScore(line);
    if (chars.length === 0) chars.push('boy');

    const finalTitle = title || autoTitle(line, actions, score);
    beats.push({
      title: finalTitle,
      line,
      duration,
      hasDuration,
      place,
      characters: chars,
      actions,
      score,
      time: 'day',
    });
  }

  if (beats.length === 0) return null;

  const notesText = notes.join(' ').toLowerCase();
  const allText = `${raw.toLowerCase()}`;
  const time = detectStoryTime(notesText) ?? detectStoryTime(allText);
  const styleHint = styleHintFor(notesText) ?? styleHintFor(allText);
  const eraMatch = /\b(19\d\d|20\d\d)(?:\s*[-–]?\s*(?:era|era\b|setting|surroundings))?/.exec(notesText);
  const era = eraMatch ? eraMatch[1] : undefined;

  for (const beat of beats) {
    // A time cue inside a shot wins; otherwise use the story-level time.
    const lower = beat.line.toLowerCase();
    beat.time = detectStoryTime(lower) ?? time;
    // The first beat without parents/school in a family story plays at home.
    if (beat.place === 'school' && !/\b(?:school|classroom|exam|notice|teacher|principal|corridor)\b/.test(lower)) {
      if (beats.some((b) => b.characters.includes('father') || b.characters.includes('mother'))) beat.place = 'home';
    }
  }

  return { beats, notes, styleHint, era, time };
}

export function storyTone(parse: StoryParse): string {
  const actions = new Set(parse.beats.flatMap((b) => b.actions));
  if (actions.has('disappointed') || actions.has('cry')) return 'Quiet and emotional';
  if (actions.has('smile')) return 'Warm and hopeful';
  if (actions.has('hesitate') || actions.has('hide')) return 'Tense and tender';
  return 'Grounded and calm';
}

export function storyTags(parse: StoryParse, style: StyleKey): string[] {
  const tags: string[] = [];
  const text = parse.notes.join(' ').toLowerCase();
  if (style === 'cinematic' && /photoreal|realistic|cinematic|drama/.test(text)) tags.push('Cinematic drama');
  if (/indian|hindi|desi|india/.test(text)) tags.push('Indian setting');
  if (parse.era) tags.push(`${parse.era} era`);
  if (/natural light/.test(text)) tags.push('Natural light');
  if (/subtle background music|background music|music/.test(text)) tags.push('Soft music');
  if (tags.length === 0) {
    tags.push(parse.beats[0].place === 'home' ? 'Family story' : 'School story');
  }
  return tags.slice(0, 4);
}

export function storyPlaceLabel(place: StoryPlace): string {
  switch (place) {
    case 'home':
      return 'Home';
    case 'school':
      return 'School';
    case 'classroom':
      return 'Classroom';
    case 'street':
      return 'Street';
  }
}

const PLACE_PALETTE: Record<StoryPlace, [string, string, string, string]> = {
  // wall top, wall bottom, glow, accent
  home: ['#d9c3a3', '#a88763', '#ffe2b3', '#b4553f'],
  school: ['#cdd2c4', '#8e9b8e', '#fff1c9', '#3f6c8f'],
  classroom: ['#bfc4ab', '#7e8a6c', '#fff3cc', '#3c6b4f'],
  street: ['#e8b787', '#8f6a58', '#ffd9a8', '#b4553f'],
};

export function storyPalette(place: StoryPlace, time: TimeKey, seed: number): Palette {
  const [top, bottom, glow, accent] = PLACE_PALETTE[place];
  const rng = rngFor(seed, `story-palette-${place}`);
  const dusk = time === 'dusk' || time === 'night';
  const dim = (hex: string, amt: number): string => {
    const n = parseInt(hex.replace('#', ''), 16);
    const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)));
    const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)));
    const b = Math.max(0, Math.round((n & 255) * (1 - amt)));
    return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
  };
  const shift = (rng() - 0.5) * 0.06;
  const t = dusk ? dim(top, 0.32 + shift) : dim(top, Math.max(0, shift));
  const b = dusk ? dim(bottom, 0.32 + shift) : dim(bottom, Math.max(0, shift));
  return {
    skyTop: t,
    skyMid: dim(top, 0.12),
    skyBottom: dim(bottom, 0.18),
    glow,
    sun: '#fff1d2',
    sunGlow: glow,
    far: dim(bottom, 0.3),
    mid: bottom,
    near: dim(bottom, 0.5),
    base: dim(bottom, 0.62),
    base2: accent,
    accent,
    accent2: '#c98a5b',
    cloud: '#efe6d6',
    cloudHi: '#fff7ea',
    light: '#fff6e6',
    star: '#fff2d0',
  };
}

function pickPlanTitle(beats: StoryBeat[]): string {
  const first = beats[0];
  const titled = beats.filter((b) => !/^Scene\b/.test(b.title));
  if (titled.length > 0) return titled[0].title;
  return first ? first.title : 'A Short Story';
}

/** Builds a film plan from a script. Shot lengths follow the script exactly. */
export function createStoryPlan(settings: VideoSettings, parse: StoryParse): VideoPlan {
  const prompt = settings.prompt.trim();
  const size = ASPECT_SIZES[settings.aspect];
  const beats = parse.beats.slice(0, 12);

  // Fill in lengths for shots that did not give one.
  const given = beats.filter((b) => b.hasDuration);
  const missing = beats.filter((b) => !b.hasDuration);
  let fill = 5;
  if (given.length === 0) {
    fill = Math.min(12, Math.max(3, Math.round(settings.duration))) / Math.max(1, beats.length);
  }
  let total = 0;
  const timed = beats.map((beat) => {
    const seconds = beat.hasDuration ? beat.duration : fill;
    const start = total;
    total += seconds;
    return { beat, start, end: total };
  });
  // Keep the film within a sane length.
  const duration = Math.min(90, total);
  const style = parse.styleHint ?? settings.style;
  const sceneMods: string[] = [];

  const scenes: SceneSpec[] = [];
  const placeCount = new Map<StoryPlace, number>();
  for (let i = 0; i < timed.length; i++) {
    const { beat, start, end } = timed[i];
    const shot = placeCount.get(beat.place) ?? 0;
    placeCount.set(beat.place, shot + 1);
    const sceneSeed = (hashString(`${prompt}|${i}|${beat.title}|${settings.seed}`) ^ settings.seed) >>> 0;
    const story: StorySpec = {
      title: beat.title,
      line: beat.line,
      place: beat.place,
      characters: beat.characters,
      actions: beat.actions,
      score: beat.score,
      time: beat.time,
      era: parse.era,
    };
    scenes.push({
      id: i,
      style,
      // The landscape palette is only used for UI thumbnails and title colours.
      theme: beat.place === 'street' ? 'city' : 'meadow',
      time: beat.time,
      shot,
      title: beat.title,
      description: beat.line,
      palette: storyPalette(beat.place, beat.time, sceneSeed),
      seed: sceneSeed,
      mods: sceneMods,
      keyword: beat.place,
      story,
      start: Math.min(start, duration),
      end: Math.min(end, duration),
    });
  }

  const firstStory = scenes[0].story!;
  const firstPlace = firstStory.place;
  const places = Array.from(new Set(scenes.map((s) => s.story!.place)));
  const read = {
    themeLabel: places.length === 1 ? storyPlaceLabel(places[0]) : 'Story',
    timeLabel: firstStory.time === 'day' ? 'Afternoon' : firstStory.time === 'dusk' ? 'Evening' : firstStory.time === 'dawn' ? 'Morning' : 'Night',
    moodLabel: storyTone(parse),
    tags: storyTags(parse, style),
    fallback: false,
    note:
      beats.length === 1
        ? 'Lucid read this as a story shot and painted it with illustrated characters.'
        : `Lucid read your script as ${beats.length} shots and kept the length of each shot.`,
  };

  const posterScene = scenes[Math.min(scenes.length - 1, Math.max(0, Math.ceil(scenes.length / 2) - 1))];
  const posterTime = Math.max(0.1, Math.min(duration - 0.2, ((posterScene.start ?? 0) + (posterScene.end ?? duration)) / 2));
  void firstPlace;

  return {
    ...settings,
    style,
    prompt,
    duration,
    width: size.width,
    height: size.height,
    fps: 30,
    title: pickPlanTitle(beats),
    scenes,
    read,
    posterTime,
    scripted: true,
  };
}

const ASPECT_SIZES: Record<AspectKey, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 960, height: 960 },
};
