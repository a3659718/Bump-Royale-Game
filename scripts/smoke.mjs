// Manual smoke run: plays a real match in headless Chromium and saves screenshots.
// Usage: node scripts/smoke.mjs [baseUrl] [outDir]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'smoke-shots';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`);
});

await page.goto(`${base}/?debug=1`);
await page.getByTestId('quick-play').click();
await page.waitForFunction(() => window.__BUMP_ROYALE__?.state() === 'PLAYING', null, { timeout: 15000 });
await page.screenshot({ path: `${out}/1-start.png` });

const snap = () => page.evaluate(() => window.__BUMP_ROYALE__.snapshot());
const before = (await snap()).players.find((p) => p.isHuman);
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await page.keyboard.up('KeyD');
const after = (await snap()).players.find((p) => p.isHuman);
console.log(
  'human moved',
  Math.round(before.x),
  Math.round(before.y),
  '->',
  Math.round(after.x),
  Math.round(after.y),
  'dashCd',
  after.dashCooldown.toFixed(2),
);
await page.screenshot({ path: `${out}/2-moved.png` });

for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(4000);
  const s = await snap();
  console.log(
    `t+${(i + 1) * 4}s phase=${s.match.phase} alive=${s.match.aliveCount} timeLeft=${s.match.timeLeft.toFixed(1)} R=${s.match.safeRadius.toFixed(0)} items=${s.items.length}`,
  );
  await page.screenshot({ path: `${out}/3-play-${i}.png` });
  if (s.match.phase === 'ended') break;
}
console.log('state', await page.evaluate(() => window.__BUMP_ROYALE__?.state()));
console.log('errors', JSON.stringify(errors, null, 1));
await browser.close();
