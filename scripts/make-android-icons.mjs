// One-off helper: writes Lucid launcher icons and splash images into the generated Android project.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconPath = path.join(root, 'public', 'icons', 'icon-512.png');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
if (!fs.existsSync(iconPath) || !fs.existsSync(res)) {
  console.error('Run `npm run build` and `npx cap add android` first.');
  process.exit(1);
}

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const icon = sharp(iconPath);

// Legacy square and round launcher icons.
for (const [name, mult] of Object.entries(densities)) {
  const size = Math.round(48 * mult);
  const dir = path.join(res, `mipmap-${name}`);
  await icon.clone().resize(size, size).png().toFile(path.join(dir, 'ic_launcher.png'));

  const roundMask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
  );
  await icon
    .clone()
    .resize(size, size)
    .composite([{ input: roundMask, blend: 'dest-in' }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_round.png'));

  // Adaptive foreground: 108dp canvas with the artwork inside the safe zone.
  const fg = Math.round(108 * mult);
  const inner = Math.round(fg * 0.62);
  const offset = Math.round((fg - inner) / 2);
  await sharp({ create: { width: fg, height: fg, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await icon.clone().resize(inner, inner).png().toBuffer(), left: offset, top: offset }])
    .png()
    .toFile(path.join(dir, 'ic_launcher_foreground.png'));
}

// Splash images: dark background with the icon centred.
for (const entry of fs.readdirSync(res)) {
  if (!/^drawable-(port|land)-/.test(entry)) continue;
  const dir = path.join(res, entry, 'splash.png');
  if (!fs.existsSync(dir)) continue;
  const meta = await sharp(dir).metadata();
  const w = meta.width ?? 480;
  const h = meta.height ?? 800;
  const inner = Math.round(Math.min(w, h) * 0.32);
  await sharp({ create: { width: w, height: h, channels: 4, background: { r: 7, g: 7, b: 10, alpha: 1 } } })
    .composite([
      {
        input: await icon.clone().resize(inner, inner).png().toBuffer(),
        left: Math.round((w - inner) / 2),
        top: Math.round((h - inner) / 2),
      },
    ])
    .png()
    .toFile(dir);
}

// Adaptive icon background colour.
const bgFile = path.join(res, 'values', 'ic_launcher_background.xml');
let bg = fs.readFileSync(bgFile, 'utf8');
bg = bg.replace(/#[0-9A-Fa-f]{6}/, '#0B0A10');
fs.writeFileSync(bgFile, bg);

console.log('Android launcher icons and splash images written');
