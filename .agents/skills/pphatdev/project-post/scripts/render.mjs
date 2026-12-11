// usage: node render.mjs <cover-card.html>
// Renders the card at 2560x1440 after web fonts load. Writes cover.png in the
// workdir (for social posts) and webp/cover.webp at quality 85 (the
// thumbnail to upload). Image paths in the HTML are relative to the workdir.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({ viewport: { width: 2560, height: 1440 } });
await page.goto('file://' + resolve(process.argv[2]), { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'cover.png' });
await browser.close();
mkdirSync('webp', { recursive: true });
const info = await sharp('cover.png').webp({ quality: 85 }).toFile('webp/cover.webp');
console.log('cover.png', `webp/cover.webp ${Math.round(info.size / 1024)}KB`);
