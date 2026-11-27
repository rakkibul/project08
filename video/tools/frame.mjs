// Renders the swarm video's backdrop (bg.png, 1080x1920) and page mask (mask.png, 1040x1100)
// from video/swarm-frame.html.  Usage: node frame.mjs <outDir>
import { chromium } from 'playwright-core';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:5173';
const OUT = process.argv[2] || 'work';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--headless=new'] });
const shot = async (q, w, h, file) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(`${BASE}/video/swarm-frame.html${q}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, file) });
  await page.close();
};
await shot('', 1080, 1920, 'bg.png');
await shot('?mode=mask', 1040, 1100, 'mask.png');
await browser.close();
console.log('frame images written');
