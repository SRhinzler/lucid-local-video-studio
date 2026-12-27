import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'icons');
const resources = path.join(root, 'build-resources');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(resources, { recursive: true });

const defs = `
  <defs>
    <linearGradient id="g" x1="0.08" y1="0.05" x2="0.95" y2="0.95">
      <stop offset="0" stop-color="#ffc26b"/>
      <stop offset="0.45" stop-color="#ff5d73"/>
      <stop offset="1" stop-color="#9b6cff"/>
    </linearGradient>
    <linearGradient id="p" x1="224" y1="190" x2="352" y2="346" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffd08a"/>
      <stop offset="0.5" stop-color="#ff6b78"/>
      <stop offset="1" stop-color="#b08aff"/>
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.3"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>`;

const anySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${defs}
  <rect x="20" y="20" width="472" height="472" rx="112" fill="url(#g)"/>
  <rect x="20" y="20" width="472" height="472" rx="112" fill="url(#shine)"/>
  <rect x="23.5" y="23.5" width="465" height="465" rx="108.5" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="7"/>
  <circle cx="256" cy="268" r="136" fill="#09080e" fill-opacity="0.9"/>
  <circle cx="256" cy="268" r="136" fill="none" stroke="#ffffff" stroke-opacity="0.13" stroke-width="5"/>
  <path d="M224 190 L352 268 L224 346 Z" fill="url(#p)"/>
  <circle cx="398" cy="112" r="22" fill="#fff8ef"/>
  <circle cx="428" cy="154" r="7" fill="#ffffff" fill-opacity="0.78"/>
</svg>`;

const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  ${defs}
  <rect x="0" y="0" width="512" height="512" fill="url(#g)"/>
  <rect x="0" y="0" width="512" height="240" fill="url(#shine)" opacity="0.7"/>
  <circle cx="256" cy="262" r="128" fill="#09080e" fill-opacity="0.9"/>
  <circle cx="256" cy="262" r="128" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="5"/>
  <g transform="translate(256 262) scale(0.92) translate(-256 -268)">
    <path d="M224 190 L352 268 L224 346 Z" fill="url(#p)"/>
  </g>
  <circle cx="366" cy="150" r="17" fill="#fff8ef"/>
  <circle cx="388" cy="182" r="6" fill="#ffffff" fill-opacity="0.8"/>
</svg>`;

async function render(svg, size, name) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(out, name));
}

await render(anySvg, 512, 'icon-512.png');
await render(anySvg, 192, 'icon-192.png');
await render(anySvg, 180, 'apple-touch-icon.png');
await render(maskSvg, 512, 'icon-maskable-512.png');

// Desktop installer icons (Windows .ico with several sizes, plus a PNG).
const icoBuffers = [];
for (const size of [16, 24, 32, 48, 64, 128, 256]) {
  icoBuffers.push(await sharp(Buffer.from(anySvg)).resize(size, size).png().toBuffer());
}
const ico = await pngToIco(icoBuffers);
fs.writeFileSync(path.join(resources, 'icon.ico'), ico);
fs.copyFileSync(path.join(out, 'icon-512.png'), path.join(resources, 'icon.png'));
console.log('icons written to', out, 'and', resources);
