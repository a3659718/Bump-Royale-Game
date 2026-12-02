// Renders public/favicon.svg into PNG app icons and captures an Open Graph image
// from the running app. Usage: node scripts/generate-icons.mjs [baseUrl]
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await page.screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: true });
  await page.close();
}
const og = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await og.goto(base);
await og.getByTestId('main-menu').waitFor();
await og.screenshot({ path: 'public/og-image.png' });
await browser.close();
console.log('icons + og image written');
