// Turns the source photos in ./photos into small WebP files in ./site/photos.
// Encoding runs in Playwright's Chromium (canvas), so there is no image library to install.
// A missing source is skipped: the slide then shows the person's initials.
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const src = (name) => fileURLToPath(new URL(`../photos/${name}`, import.meta.url));
const out = (name) => fileURLToPath(new URL(`../site/photos/${name}`, import.meta.url));

// crop: square around the face in source pixels. Sergey's crop also leaves out the LinkedIn frame.
const jobs = [
  { from: 'vladimir.jpg', to: 'vladimir.webp', crop: { x: 480, y: 150, size: 800 }, width: 320, quality: 0.9 },
  { from: 'dima.jpg', to: 'dima.webp', crop: { x: 480, y: 330, size: 760 }, width: 320, quality: 0.9 },
  { from: 'danya.jpg', to: 'danya.webp', crop: { x: 490, y: 0, size: 800 }, width: 320, quality: 0.9 },
  { from: 'artyom.jpg', to: 'artyom.webp', crop: { x: 390, y: 230, size: 800 }, width: 320, quality: 0.9 },
  { from: 'sergey.jpg', to: 'sergey.webp', crop: { x: 285, y: 75, size: 360 }, width: 320, quality: 0.9 },
  { from: 'talks.jpg', to: 'talks.webp', crop: null, width: 960, quality: 0.86 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await mkdir(out(''), { recursive: true });

for (const job of jobs) {
  if (!existsSync(src(job.from))) {
    console.log(`skip  ${job.from} (not in ./photos)`);
    continue;
  }
  const data = (await readFile(src(job.from))).toString('base64');
  const webp = await page.evaluate(
    async ({ data, crop, width, quality }) => {
      const blob = await (await fetch(`data:image/jpeg;base64,${data}`)).blob();
      const image = await createImageBitmap(blob);
      const from = crop ? { x: crop.x, y: crop.y, w: crop.size, h: crop.size } : { x: 0, y: 0, w: image.width, h: image.height };
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round((width * from.h) / from.w);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, from.x, from.y, from.w, from.h, 0, 0, canvas.width, canvas.height);
      return { url: canvas.toDataURL('image/webp', quality), w: canvas.width, h: canvas.height };
    },
    { data, crop: job.crop, width: job.width, quality: job.quality },
  );
  await writeFile(out(job.to), Buffer.from(webp.url.split(',')[1], 'base64'));
  const { size } = await stat(out(job.to));
  console.log(`wrote ${job.to} ${webp.w}x${webp.h} ${(size / 1024).toFixed(1)} KB`);
}

await browser.close();
