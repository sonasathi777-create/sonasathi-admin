// Read-only visual inspection of the applied public demo, using a fresh browser.
import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';

const verification = JSON.parse(await readFile('../docs/demo-network-verification.json', 'utf8'));
if (verification.status !== 'passed' || !verification.sampleStorePath?.startsWith('/shop/demo-')) throw new Error('Successful import verification required');
const slug = verification.sampleStorePath.split('/').at(-1);
const response = await fetch(`http://localhost:4000/api/v1/shops/${slug}`);
if (!response.ok) throw new Error('Public demo store unavailable');
const store = (await response.json()).data;
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ headless: true, ...(existsSync(chrome) ? { executablePath: chrome } : {}) });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  let renderErrors = 0;
  page.on('pageerror', () => { renderErrors++; });
  await page.goto(`http://localhost:5173${verification.sampleStorePath}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Close welcome', exact: true }).click({ timeout: 3000 }).catch(() => {});
  await page.getByRole('heading', { name: store.shopName, exact: true }).waitFor({ timeout: 90000 });
  await page.getByAltText('Illustrated demo owner avatar', { exact: true }).waitFor();
  await page.waitForFunction(() => {
    const image = document.querySelector('img[alt="Illustrated demo owner avatar"]');
    return image?.complete && image.naturalWidth > 0;
  }, { timeout: 20000 });
  const cards = page.locator('.detail-product-grid article.product-card');
  const productCount = await cards.count();
  await page.waitForFunction(() => {
    const image = document.querySelector('.detail-product-grid article.product-card img');
    return image?.complete && image.naturalWidth > 0;
  }, { timeout: 20000 });
  await page.screenshot({ path: '../docs/demo-network-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: '../docs/demo-network-mobile.png', fullPage: true });
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  const result = { inspectedAt: new Date().toISOString(), storePath: verification.sampleStorePath, productsOnStorePage: productCount, ownerAvatarLoaded: true, catalogueImageLoaded: true, renderErrors, mobileOverflow, status: productCount === 10 && renderErrors === 0 && !mobileOverflow ? 'passed' : 'failed' };
  await writeFile('../docs/demo-network-browser-inspection.json', JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== 'passed') process.exitCode = 1;
} finally { await browser.close(); }
