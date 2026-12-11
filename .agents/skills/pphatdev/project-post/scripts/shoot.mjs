// usage: node shoot.mjs <shots.json>
// shots.json: {
//   "base": "https://example.com",
//   "storageState": "state.json",          // optional, from seed step
//   "shots": [
//     { "name": "home", "path": "/" },
//     { "name": "playground", "path": "/", "scrollTo": "#playground" },  // CSS selector
//     { "name": "today", "path": "/", "heading": "Today" },              // h1-h3 text
//     { "name": "footer", "path": "/", "scrollTo": "bottom" },
//     { "name": "folders", "path": "/links", "click": "button:has-text(\"Expand all\")" },
//     { "name": "home-light", "path": "/", "theme": "light" }
//   ]
// }
// Writes out/<name>.png at 1920x1080, dark mode unless "theme": "light".
// A site that themes by a toggle instead of prefers-color-scheme needs a
// "click" on its toggle instead.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const cfg = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 }, colorScheme: 'dark',
    ...(cfg.storageState ? { storageState: cfg.storageState } : {}),
});
const page = await ctx.newPage();
for (const s of cfg.shots) {
    await page.emulateMedia({ colorScheme: s.theme === 'light' ? 'light' : 'dark' });
    await page.goto(cfg.base + s.path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    if (s.click) { await page.click(s.click); await page.waitForTimeout(1200); }
    if (s.scrollTo === 'bottom') await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    else if (s.scrollTo) await page.evaluate((sel) => { const e = document.querySelector(sel); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 80); }, s.scrollTo);
    else if (s.heading) await page.evaluate((t) => { const h = [...document.querySelectorAll('h1,h2,h3')].find((e) => e.textContent.trim().startsWith(t)); if (h) window.scrollTo(0, h.getBoundingClientRect().top + scrollY - 60); }, s.heading);
    if (s.scrollTo || s.heading) await page.waitForTimeout(3500);
    await page.screenshot({ path: `out/${s.name}.png` });
    console.log('ok', s.name);
}
await browser.close();
