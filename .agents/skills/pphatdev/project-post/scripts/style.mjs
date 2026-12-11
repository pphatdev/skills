// usage: node style.mjs <url>
// Prints the page's fonts and colours, to match them in the cover card.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({ colorScheme: 'dark' });
await page.goto(process.argv[2], { waitUntil: 'networkidle' });
console.log(await page.evaluate(() => {
    const cs = (s) => { const e = document.querySelector(s); if (!e) return `${s}: none`; const c = getComputedStyle(e); return `${s}: font=${c.fontFamily} | color=${c.color} | bg=${c.backgroundColor}`; };
    const accents = [...document.querySelectorAll('h1 *, h2 *')].slice(0, 6).map((e) => { const c = getComputedStyle(e); return `${c.fontFamily.split(',')[0]} ${c.color} ${c.fontStyle}`; });
    return [cs('body'), cs('h1'), cs('h2'), cs('code, kbd, .font-mono'), `heading accents: ${accents.join(' ; ')}`,
        `loaded fonts: ${[...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight} ${f.style}`).join(', ')}`].join('\n');
}));
await browser.close();
