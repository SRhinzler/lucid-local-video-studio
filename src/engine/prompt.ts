import { hashString } from './random';
import { getPalette, toUnderwaterPalette } from './palettes';
import { createStoryPlan, parseStoryScript } from './story';
import {
  THEME_LABELS,
  TIME_LABELS,
  type AspectKey,
  type PromptRead,
  type SceneSpec,
  type ThemeKey,
  type TimeKey,
  type VideoPlan,
  type VideoSettings,
} from './types';

export const DEFAULT_SETTINGS: VideoSettings = {
  prompt: 'A lonely lighthouse on a stormy sea at dusk, cinematic',
  style: 'cinematic',
  aspect: '16:9',
  duration: 6,
  seed: 4127,
  soundOn: true,
};

export const ASPECT_SIZES: Record<AspectKey, { width: number; height: number }> = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 960, height: 960 },
};

export const SUGGESTIONS: { label: string; prompt: string }[] = [
  { label: 'Neon city in rain', prompt: 'A neon city in the rain at night' },
  { label: 'Whale beneath the sea', prompt: 'A whale beneath the sea with rays of light from above' },
  { label: 'Quiet mountain dawn', prompt: 'A quiet mountain range at sunrise with drifting mist' },
  { label: 'Aurora over a forest', prompt: 'Aurora over a snowy pine forest at night with fireflies' },
  { label: 'Desert caravan sky', prompt: 'Golden dunes and pyramids under a starry desert night' },
  { label: 'Dream in silk', prompt: 'Abstract silk ribbons of light flowing through a dream' },
  {
    label: 'Marksheet story',
    prompt:
      'He searches the results and discovers he scored just 42%.\n4. Facing parents 8 sec He hesitates, hides the marksheet, then gathers courage to show his parents.\n5. Disappointment 10 sec His father looks disappointed, hands the marksheet to his mother, and both silently express their disappointment.\nVisual style: Photorealistic, cinematic Indian drama, 2014-era surroundings, natural lighting, authentic emotions, subtle background music.\nThe boy will wear ordinary everyday clothing. No religious stereotypes or exaggerated characterisation.\nuse a serious, emotionally grounded storytelling approach rather than melodrama.',
  },
];

export const SURPRISE_IDEAS: { prompt: string; style: VideoSettings['style'] }[] = [
  { prompt: 'A neon city in the rain at night, cyberpunk', style: 'neon' },
  { prompt: 'A whale beneath the sea with rays of light from above', style: 'cinematic' },
  { prompt: 'A quiet mountain range at sunrise with drifting mist and birds', style: 'anime' },
  { prompt: 'Aurora over a snowy pine forest at night with fireflies', style: 'cinematic' },
  { prompt: 'Golden dunes and pyramids under a starry desert night', style: 'retro' },
  { prompt: 'Abstract silk ribbons of light flowing through a dream', style: 'neon' },
  { prompt: 'A lighthouse on a calm sea at dawn, soft watercolor', style: 'watercolor' },
  { prompt: 'Rain on a lonely city street at midnight, film noir', style: 'noir' },
  { prompt: 'A field of wildflowers and butterflies on a slow summer day', style: 'anime' },
  { prompt: 'A ringed planet drifting through a violet nebula', style: 'cinematic' },
  { prompt: 'A little red boat on a mirror-calm lake at sunset', style: 'watercolor' },
  { prompt: 'Fireflies and mist in an enchanted forest at night', style: 'anime' },
];

interface ThemeRule {
  theme: ThemeKey;
  re: RegExp;
}

const THEME_RULES: ThemeRule[] = [
  {
    theme: 'cosmos',
    re: /\b(?:space|cosmos|cosmic|galaxies|galaxy|nebulas?|planets?|saturn|jupiter|mars|astronaut|universe|interstellar|orbit|orbiting|comets?|asteroids?|eclipse|rockets?|spaceships?|milky way|sci-fi|aliens?|exoplanets?|constellations?)\b/i,
  },
  {
    theme: 'city',
    re: /\b(?:city|cities|skyline|skylines|urban|streets?|downtown|metropolis|megacity|cyberpunk|skyscrapers?|tokyo|new york|rooftops?|alleys?|subway|taxi|traffic|avenue|boulevard|neon lights?|neon|synthwave)\b/i,
  },
  {
    theme: 'peaks',
    re: /\b(?:mountains?|peaks?|alps|summits?|ridges?|cliffs?|canyons?|valleys?|highlands?|volcanoes?|volcano|everest|himalayas?)\b/i,
  },
  {
    theme: 'ocean',
    re: /\b(?:oceans?|seas?|waves?|beach(?:es)?|coast|coastline|shore|shoreline|islands?|lighthouses?|underwater|reef|coral|whales?|dolphins?|harbor|harbour|tide|bay|lakes?|lagoon|sailboats?|boats?|ships?|yacht|pier|oceanfront)\b/i,
  },
  {
    theme: 'forest',
    re: /\b(?:forests?|woods|woodland|trees?|jungle|pines?|redwoods?|rainforest|cabin|grove|bamboo|autumn|fall foliage|enchanted forest)\b/i,
  },
  {
    theme: 'desert',
    re: /\b(?:deserts?|dunes?|sand|sands|sahara|oasis|pyramids?|wasteland|badlands|arizona|dubai)\b/i,
  },
  {
    theme: 'meadow',
    re: /\b(?:meadows?|fields?|flowers?|flowerfield|gardens?|tulips?|lavender|grass|grasses|hills?|countryside|farm|blossoms?|cherry blossoms?|sakura|petals?|wildflowers?|prairie|butterflies|butterfly)\b/i,
  },
  {
    theme: 'abstract',
    re: /\b(?:abstract|dream|dreams|dreamscape|surreal|colou?rs?|shapes?|silk|ink|liquid|flow|flowing|smoke|paint|energy|magic|magical|portal|fractal|kaleidoscope|geometry|geometric|light show)\b/i,
  },
];

const DEFAULT_TIME: Record<ThemeKey, TimeKey> = {
  cosmos: 'night',
  city: 'night',
  peaks: 'dawn',
  ocean: 'dusk',
  forest: 'day',
  desert: 'dusk',
  meadow: 'day',
  abstract: 'night',
};

const TIME_RULES: { time: TimeKey; re: RegExp }[] = [
  { time: 'dawn', re: /\b(?:dawn|sunrise|sun-up|daybreak|first light|morning)\b/i },
  { time: 'dusk', re: /\b(?:dusk|sunset|twilight|evening|golden hour|sundown)\b/i },
  {
    time: 'night',
    re: /\b(?:night|midnight|nocturnal|moonlit|moonlight|moon|after dark|starlit|2am|3am|4am)\b/i,
  },
  { time: 'day', re: /\b(?:day|daytime|noon|midday|afternoon|sunny|daylight)\b/i },
];

const IMPLIED_NIGHT = /\b(?:starry|starlit|stars|moon|moonlit|moonlight|fireflies|firefly|aurora|northern lights)\b/i;

interface ModRule {
  key: string;
  re: RegExp;
}

const MOD_RULES: ModRule[] = [
  { key: 'storm', re: /\b(?:storm|storms|stormy|tempest|thunder|thunderstorm|lightning|squall)\b/i },
  { key: 'rain', re: /\b(?:rain|rainy|raining|downpour|drizzle|monsoon|showers)\b/i },
  { key: 'snow', re: /\b(?:snow|snowy|snowing|winter|blizzard|frost|frosty|icy|frozen)\b/i },
  { key: 'fog', re: /\b(?:fog|foggy|mist|misty|haze|hazy)\b/i },
  { key: 'fireflies', re: /\b(?:fireflies|firefly|glowworms)\b/i },
  { key: 'aurora', re: /\b(?:aurora|northern lights|polar lights)\b/i },
  { key: 'petals', re: /\b(?:petals?|cherry blossoms?|sakura|blossoms?|falling leaves|leaves falling)\b/i },
  {
    key: 'underwater',
    re: /\b(?:underwater|undersea|beneath the (?:sea|ocean|surface|waves)|below the surface|deep sea|seabed|submarine)\b/i,
  },
  { key: 'autumn', re: /\b(?:autumn|fall foliage|golden leaves|orange leaves)\b/i },
  { key: 'pyramids', re: /\b(?:pyramids?|egypt|sphinx)\b/i },
  { key: 'oasis', re: /\b(?:oasis|palms?|palm trees?)\b/i },
  { key: 'volcano', re: /\b(?:volcano|volcanoes|eruption|erupting|lava|volcanic)\b/i },
  { key: 'lighthouse', re: /\b(?:lighthouses?|beacon)\b/i },
  { key: 'whale', re: /\b(?:whales?|humpback)\b/i },
  { key: 'boat', re: /\b(?:sailboats?|boats?|ships?|yacht|vessel|galleon)\b/i },
  { key: 'moon', re: /\b(?:moon|moonlit|moonlight|crescent)\b/i },
  { key: 'planet', re: /\b(?:planets?|saturn|jupiter|mars|exoplanet|ringed planet|orbit|rings)\b/i },
  { key: 'shooting', re: /\b(?:shooting stars?|meteors?|meteor shower|comets?|wish)\b/i },
  { key: 'stars', re: /\b(?:stars|starry|starlit|star-filled|constellations?)\b/i },
  { key: 'birds', re: /\b(?:birds?|seagulls?|eagles?|flock|geese|swallows)\b/i },
  { key: 'butterflies', re: /\b(?:butterflies|butterfly)\b/i },
  { key: 'neon', re: /\b(?:neon|cyberpunk|synthwave)\b/i },
];

export const MOD_LABELS: Record<string, string> = {
  storm: 'Storm',
  rain: 'Rain',
  snow: 'Snow',
  fog: 'Fog',
  fireflies: 'Fireflies',
  aurora: 'Aurora',
  petals: 'Petals',
  underwater: 'Underwater',
  autumn: 'Autumn',
  pyramids: 'Pyramids',
  oasis: 'Oasis',
  volcano: 'Volcano',
  lighthouse: 'Lighthouse',
  whale: 'Whale',
  boat: 'Sailboat',
  moon: 'Moon',
  planet: 'Planet',
  shooting: 'Shooting stars',
  stars: 'Stars',
  birds: 'Birds',
  butterflies: 'Butterflies',
  neon: 'Neon',
};

const MOD_DISPLAY_ORDER = [
  'storm',
  'lighthouse',
  'whale',
  'underwater',
  'snow',
  'rain',
  'fog',
  'aurora',
  'fireflies',
  'neon',
  'petals',
  'autumn',
  'volcano',
  'pyramids',
  'oasis',
  'boat',
  'moon',
  'planet',
  'shooting',
  'stars',
  'birds',
  'butterflies',
];

interface Beat {
  theme: ThemeKey;
  time: TimeKey;
  keyword: string;
}

interface ParsedPrompt {
  beats: Beat[];
  fallback: boolean;
  mods: Set<string>;
  title: string;
}

function splitClauses(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[.;!?\n]+|,|\s+(?:then|into|to)\s+|\s+and\s+/g)
    .map((s) => s.trim())
    .filter(Boolean);
}

function detectTime(clause: string): TimeKey | undefined {
  let bestTime: TimeKey | undefined;
  let bestIndex = Infinity;
  for (const rule of TIME_RULES) {
    const m = rule.re.exec(clause);
    if (!m) continue;
    if (m.index < bestIndex) {
      bestIndex = m.index;
      bestTime = rule.time;
    }
  }
  return bestTime;
}

function findThemes(clause: string): { theme: ThemeKey; keyword: string; index: number }[] {
  const found: { theme: ThemeKey; keyword: string; index: number }[] = [];
  for (const rule of THEME_RULES) {
    const m = rule.re.exec(clause);
    if (m) found.push({ theme: rule.theme, keyword: m[0].toLowerCase(), index: m.index });
  }
  found.sort((a, b) => a.index - b.index);
  return found;
}

function extractMods(lower: string): Set<string> {
  const mods = new Set<string>();
  MOD_RULES.forEach((rule) => {
    if (rule.re.test(lower)) mods.add(rule.key);
  });
  if (mods.has('storm')) mods.add('rain');
  if (mods.has('autumn')) mods.add('petals');
  return mods;
}

function makeTitle(prompt: string): string {
  const styleWords = new Set([
    'cinematic',
    'anime',
    'animated',
    'watercolor',
    'watercolour',
    'noir',
    'retro',
    'film',
    'filmic',
    'shot',
    'video',
    'scene',
    'style',
    'render',
    'a',
    'an',
    'the',
  ]);
  const stopBefore = new Set([
    'in',
    'on',
    'at',
    'of',
    'under',
    'beneath',
    'below',
    'over',
    'through',
    'with',
    'into',
    'to',
    'then',
    'and',
    'while',
    'where',
    'as',
    'by',
    'for',
    'near',
    'across',
    'from',
    'above',
    'against',
    'inside',
    'within',
  ]);
  const words = prompt
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const chosen: string[] = [];
  for (const word of words) {
    const lower = word.toLowerCase().replace(/^['-]+|['-]+$/g, '');
    if (!lower) continue;
    if (stopBefore.has(lower)) {
      // A preposition only ends the title after we have collected words.
      if (chosen.length > 0) break;
      continue;
    }
    if (styleWords.has(lower)) continue;
    chosen.push(word);
    if (chosen.length >= 3) break;
  }
  if (chosen.length === 0) return 'Untitled Dream';
  const titled = chosen
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
    .slice(0, 30)
    .trim();
  return titled || 'Untitled Dream';
}

function parsePrompt(prompt: string): ParsedPrompt {
  const text = prompt.trim();
  const lower = text.toLowerCase() || 'abstract dream';
  const mods = extractMods(lower);
  const clauses = splitClauses(text);
  const beats: Beat[] = [];
  const seenThemes = new Set<ThemeKey>();
  let lastTime: TimeKey | undefined;
  let sawTheme = false;

  for (const clause of clauses) {
    const themes = findThemes(clause);
    const explicit = detectTime(clause);
    const impliedNight = !explicit && IMPLIED_NIGHT.test(clause);

    if (themes.length === 0) {
      if (!sawTheme && explicit) lastTime = explicit;
      continue;
    }

    // In a clause with a single explicit time, use it. Otherwise, each theme
    // falls back to the last time cue or its own default.
    const givenTime = explicit ?? (impliedNight ? 'night' : undefined) ?? lastTime;
    if (explicit) lastTime = explicit;
    else if (impliedNight && !lastTime) lastTime = 'night';

    for (const t of themes) {
      sawTheme = true;
      const known = beats.find((b) => b.theme === t.theme);
      if (known) {
        // A later clause can add a clearer time cue for the same place.
        if (explicit || impliedNight) known.time = explicit ?? 'night';
        continue;
      }
      seenThemes.add(t.theme);
      beats.push({ theme: t.theme, time: givenTime ?? DEFAULT_TIME[t.theme], keyword: t.keyword });
    }
  }

  let fallback = false;
  if (beats.length === 0) {
    const all = findThemes(lower);
    if (all.length === 0) {
      fallback = true;
      const explicit = detectTime(lower);
      const implied = IMPLIED_NIGHT.test(lower);
      beats.push({
        theme: 'abstract',
        time: explicit ?? (implied ? 'night' : lastTime ?? 'night'),
        keyword: 'dreamscape',
      });
    } else {
      const explicit = detectTime(lower);
      const implied = IMPLIED_NIGHT.test(lower);
      beats.push({
        theme: all[0].theme,
        time: explicit ?? (implied ? 'night' : lastTime ?? DEFAULT_TIME[all[0].theme]),
        keyword: all[0].keyword,
      });
    }
  }

  return { beats: beats.slice(0, 4), fallback, mods, title: makeTitle(text) };
}

function modExtras(theme: ThemeKey, mods: Set<string>, underwater: boolean): string[] {
  const extras: string[] = [];
  const has = (k: string) => mods.has(k);
  switch (theme) {
    case 'ocean':
      if (underwater) {
        if (has('whale')) extras.push('A whale glides slowly through the frame, lit from above.');
        extras.push('Light filters down through deep blue water as bubbles and plankton drift upward.');
        return extras;
      }
      if (has('storm')) extras.push('Storm clouds gather, rain streaks the sky and whitecaps break across the swell.');
      if (has('rain') && !has('storm')) extras.push('Rain stipples the water and softens the horizon.');
      if (has('lighthouse')) extras.push('A lighthouse beam sweeps across the clouds and the sea.');
      if (has('whale')) extras.push("A whale's tail breaks the surface in the foreground.");
      if (has('boat')) extras.push('A lone sailboat rocks on the glowing horizon.');
      if (has('snow')) extras.push('Snow drifts over the dark water.');
      if (has('fog')) extras.push('Fog blurs the line between sea and sky.');
      if (has('stars') || has('moon')) extras.push('Moonlight scatters a silver path across the waves.');
      if (extras.length === 0) extras.push('A glowing horizon and slow waves carry the frame.');
      return extras;
    case 'city':
      if (has('neon')) extras.push('Neon signs pulse over the skyline and spill color into the street.');
      if (has('rain')) extras.push('Rain slicks the roofs and doubles every light on the street.');
      else if (has('storm')) extras.push('Storm clouds roll over the towers.');
      if (has('fog')) extras.push('Fog softens the towers into layers of light.');
      if (has('snow')) extras.push('Snow falls through the glow of the city.');
      if (has('moon') || has('stars')) extras.push('A moon hangs above the towers and stars peek through the haze.');
      if (extras.length === 0) extras.push('Lit windows wake across the towers while the camera drifts.');
      return extras;
    case 'peaks':
      if (has('volcano')) extras.push('An eruption glows orange along the highest ridge and smoke lifts into the sky.');
      if (has('snow') || has('storm')) extras.push('Snow dusts the ridgelines as the camera pushes closer.');
      else extras.push('The camera pushes toward sharp, snow-bright ridgelines.');
      if (has('aurora')) extras.push('An aurora ripples above the summits.');
      if (has('fog') || has('rain')) extras.push('Mist threads between the peaks.');
      if (has('stars') || has('moon')) extras.push('Stars and a cold moon hang above the summits.');
      if (has('birds')) extras.push('Birds wheel across the open sky.');
      return extras;
    case 'forest':
      if (has('fireflies')) extras.push('Fireflies blink through the trees like slow embers.');
      if (has('fog')) extras.push('Fog settles between the trunks in soft bands.');
      if (has('autumn')) extras.push('Warm leaves drift down through amber light.');
      if (has('snow')) extras.push('Snow falls through the pines and rests on every branch.');
      if (has('aurora')) extras.push('An aurora flickers above the canopy.');
      if (has('rain')) extras.push('Rain patters through the canopy.');
      if (has('petals') && !has('autumn')) extras.push('Pale petals drift between the trees.');
      if (extras.length === 0) extras.push('Light shafts fall through layered pines while mist drifts past.');
      return extras;
    case 'desert':
      if (has('pyramids')) extras.push('Pyramids rise from the far dunes and catch the low sun.');
      if (has('oasis')) extras.push('Palms lean over a still pool hidden between the dunes.');
      if (has('stars') || has('moon')) extras.push('Stars and a bright moon cool the sand.');
      if (has('snow')) extras.push('Snow dusts the dune crests under a pale sky.');
      if (has('fog')) extras.push('Haze softens the far dunes into gold.');
      if (has('rain')) extras.push('Rain darkens the sand into deep ripples.');
      if (extras.length === 0) extras.push('Long shadows slide across the dunes as the horizon glows.');
      return extras;
    case 'meadow':
      if (has('petals')) extras.push('Petals lift on the wind and drift across the flowers.');
      if (has('butterflies')) extras.push('Butterflies flicker between the wildflowers.');
      if (has('fireflies')) extras.push('Fireflies glow above the grass.');
      if (has('snow')) extras.push('Snow settles over the meadow in slow flakes.');
      if (has('fog')) extras.push('Low mist spills across the hills.');
      if (has('rain')) extras.push('Rain bends the grass and beads on every petal.');
      if (has('aurora')) extras.push('An aurora shimmers over the far hills.');
      if (has('stars') || has('moon')) extras.push('A moon and stars brighten the hills.');
      if (has('birds')) extras.push('Birds cross the open sky.');
      if (extras.length === 0) extras.push('Wildflowers sway in the foreground and clouds drift over green hills.');
      return extras;
    case 'cosmos':
      if (has('planet')) extras.push('A ringed planet turns slowly while moons trace their orbits.');
      if (has('aurora')) extras.push('A ribbon of aurora light folds across the stars.');
      if (has('shooting')) extras.push('Shooting stars cut bright trails through the dark.');
      if (has('moon')) extras.push('A pale moon hangs beside the glowing horizon.');
      if (extras.length === 0) extras.push('Nebula clouds breathe around a quiet planet while stars twinkle.');
      return extras;
    case 'abstract':
      if (has('aurora')) extras.push('A curtain of aurora light folds through the color.');
      extras.push('Ribbons of color fold through the dark while bright particles drift around a glowing core.');
      return extras;
  }
}

const TITLES: Record<ThemeKey, string[]> = {
  cosmos: ['Orbit', 'Deep Field', 'Eventide'],
  city: ['Arrival', 'After Hours', 'Northern Lights'],
  peaks: ['First Light', 'High Country', 'The Summit'],
  ocean: ['First Light', 'Open Water', 'The Long Tide'],
  forest: ['Into the Pines', 'The Clearing', 'Still Light'],
  desert: ['The Long Dune', 'Heat and Silence', 'Nightfall'],
  meadow: ['Open Sky', 'Wild Bloom', 'Slow Wind'],
  abstract: ['First Motion', 'Flow State', 'Afterimage'],
};

export function sceneCopy(
  theme: ThemeKey,
  mods: Set<string>,
  time: TimeKey,
  shot: number,
  underwater: boolean,
): { title: string; description: string } {
  let titles: string[];
  if (theme === 'ocean' && underwater) titles = ['Descent', 'Blue Cathedral', 'Surface Light'];
  else if (theme === 'ocean' && mods.has('lighthouse')) titles = ['The Beacon', 'Storm Front', 'Where Light Falls'];
  else if (theme === 'ocean' && mods.has('boat')) titles = ['Setting Sail', 'Open Water', 'The Horizon'];
  else if (theme === 'city' && mods.has('neon') && shot === 2) titles = ['Arrival', 'After Hours', 'Electric District'];
  else titles = TITLES[theme];

  const descriptionBase: Record<ThemeKey, string[]> = {
    cosmos: [
      'A slow drift past a glowing planet and breathing clouds of nebula.',
      'Deep space opens up as stars twinkle and colored dust stretches across the frame.',
      'The camera pulls back to reveal a quiet horizon under a field of stars.',
    ],
    city: [
      'A wide view of the skyline as the camera begins to push in.',
      'The camera drifts sideways across the towers while windows wake one by one.',
      'The skyline glows as the camera rises and the city fills the frame.',
    ],
    peaks: [
      'Wide ridgelines stack into layers of blue haze as the sun clears the peaks.',
      'The camera drifts across the valley while light spills over the summits.',
      'The view pulls back to take in the full range and its mirrored colors.',
    ],
    ocean: [
      'A wide horizon opens as soft light gathers over the water.',
      'The camera drifts forward while slow waves carry reflections toward the shore.',
      'The view pulls back to a glowing horizon and the rhythm of the tide.',
    ],
    forest: [
      'Tall pines layer into blue mist as light filters through the canopy.',
      'The camera moves gently through the trees while fog shifts between the trunks.',
      'A slower look back at the forest as light and shadow trade places.',
    ],
    desert: [
      'The camera glides over rippled dunes toward a glowing horizon.',
      'Long shadows define the dunes as the light turns warm and low.',
      'The view opens wide across the desert as the sky deepens in color.',
    ],
    meadow: [
      'A wide view of rolling hills as the camera floats slowly forward.',
      'Wildflowers sway in the foreground while clouds drift over the hills.',
      'The camera drifts back as grass and petals move in the wind.',
    ],
    abstract: [
      'Ribbons of light begin to move, folding color into color.',
      'Flow lines and drifting particles circle a bright glowing core.',
      'The colors pull apart into slow trails and settle into a final glow.',
    ],
  };

  if (theme === 'ocean' && underwater) {
    descriptionBase.ocean = [
      'The camera sinks into blue water as light rays reach down from the surface.',
      'Deep water opens around the frame while fish, bubbles and drifting particles move together.',
      'The view lifts slightly as the last rays of surface light fade into deep blue.',
    ];
  }

  const base = descriptionBase[theme][shot % 3];
  const extras = modExtras(theme, mods, underwater);
  const activeExtras = extras.slice(0, 1);
  const description = [base, ...activeExtras].join(' ');
  return { title: titles[shot % 3], description };
}

function moodFor(beats: Beat[], mods: Set<string>): string {
  if (mods.has('storm') || mods.has('rain')) return 'Brooding and cinematic';
  if (mods.has('aurora') || beats.some((b) => b.theme === 'cosmos')) return 'Mysterious and wondrous';
  if (mods.has('neon') || beats.some((b) => b.theme === 'city')) return 'Electric and restless';
  if (mods.has('fireflies') || mods.has('fog')) return 'Quiet and dreamlike';
  if (beats.some((b) => b.theme === 'meadow') || beats.some((b) => b.theme === 'ocean')) return 'Calm and open';
  if (beats.some((b) => b.theme === 'peaks')) return 'Hopeful and still';
  return 'Atmospheric and slow';
}

export function createPlan(settings: VideoSettings): VideoPlan {
  const prompt = settings.prompt.trim() || 'abstract dream';
  // A written script (shots with lengths, family or classroom cues) gets its own plan.
  const script = parseStoryScript(prompt);
  if (script) return createStoryPlan(settings, script);
  const parsed = parsePrompt(prompt);
  const duration = Math.min(12, Math.max(3, Math.round(settings.duration)));
  const size = ASPECT_SIZES[settings.aspect];
  const baseCount = duration <= 4 ? 2 : duration <= 8 ? 3 : 4;
  const maxCount = duration <= 4 ? 2 : 4;
  const count = Math.min(maxCount, Math.max(baseCount, parsed.beats.length));
  const step = duration / count;
  const fade = Math.min(0.55, step * 0.24);

  const beats = parsed.beats.slice(0, count);
  // When there are fewer beats than scenes, hold the last beat for the finale.
  const indexFor = (i: number) =>
    count === 1 ? 0 : Math.round((i * (beats.length - 1)) / (count - 1));

  const sceneMods = Array.from(parsed.mods);
  const scenes: SceneSpec[] = [];
  const themeShots = new Map<ThemeKey, number>();

  for (let i = 0; i < count; i++) {
    const beat = beats[indexFor(i)];
    const shot = themeShots.get(beat.theme) ?? 0;
    themeShots.set(beat.theme, shot + 1);
    const underwater = beat.theme === 'ocean' && parsed.mods.has('underwater');
    const copy = sceneCopy(beat.theme, parsed.mods, beat.time, shot, underwater);
    const sceneSeed = (hashString(`${prompt}|${i}|${beat.theme}|${settings.seed}`) ^ settings.seed) >>> 0;
    let palette = getPalette(beat.theme, beat.time, settings.style, sceneSeed);
    if (underwater) palette = toUnderwaterPalette(palette, beat.time);
    scenes.push({
      id: i,
      style: settings.style,
      theme: beat.theme,
      time: beat.time,
      shot,
      title: copy.title,
      description: copy.description,
      palette,
      seed: sceneSeed,
      mods: sceneMods,
      keyword: beat.keyword,
      start: i * step,
      end: (i + 1) * step,
    });
  }

  const uniqueThemes = Array.from(new Set(beats.map((b) => b.theme)));
  const themeLabel = uniqueThemes.map((t) => THEME_LABELS[t]).join(' → ');
  const times = Array.from(new Set(beats.map((b) => b.time)));
  const timeLabel = times.length === 1 ? TIME_LABELS[times[0]] : 'Varies';
  const tags: string[] = [];
  for (const key of MOD_DISPLAY_ORDER) {
    if (parsed.mods.has(key) && !(key === 'rain' && parsed.mods.has('storm'))) {
      tags.push(MOD_LABELS[key] ?? key);
    }
    if (tags.length >= 4) break;
  }
  const read: PromptRead = {
    themeLabel: themeLabel || 'Abstract',
    timeLabel,
    moodLabel: moodFor(beats, parsed.mods),
    tags,
    fallback: parsed.fallback,
    note: parsed.fallback
      ? 'No landscape cue was found, so Lucid painted an abstract dreamscape from your prompt.'
      : '',
  };

  const posterIndex = Math.floor(count / 2);
  const posterStart = Math.max(0, posterIndex * step - fade / 2);
  const posterEnd =
    posterIndex === count - 1 ? duration : Math.min(duration, (posterIndex + 1) * step + fade / 2);
  const posterTime = Math.max(0.1, Math.min(duration - 0.2, (posterStart + posterEnd) / 2));

  return {
    ...settings,
    prompt,
    duration,
    width: size.width,
    height: size.height,
    fps: 30,
    title: parsed.title,
    scenes,
    read,
    posterTime,
  };
}
