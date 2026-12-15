import { test, expect } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
let backend: ChildProcess;
test.beforeAll(async () => {
  backend = spawn(process.execPath, ['scripts/e2e-server.js'], { cwd: path.resolve(process.cwd(), '../backend'), stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Test API did not start')), 45000);
    backend.stdout?.on('data', data => { if (data.toString().includes('E2E_API_READY')) { clearTimeout(timeout); resolve(); } });
    backend.once('exit', code => { clearTimeout(timeout); reject(new Error(`Test API exited: ${code}`)); });
    backend.once('error', reject);
  });
});
test.afterAll(async () => {
  if (!backend?.connected) { backend?.kill(); return; }
  await new Promise<void>(resolve => {
    const timeout = setTimeout(() => { backend.kill(); resolve(); }, 5000);
    backend.once('exit', () => { clearTimeout(timeout); resolve(); });
    backend.send('shutdown');
  });
});
test('API proxy forwards login cookies and management writes to Express', async ({ page }) => {
  await page.goto('/manage');
  await page.getByLabel('Email', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create a jeweller account' })).toBeVisible();
  expect((await page.request.post('/api/v1/manage/categories', { headers: { Origin: 'http://127.0.0.1:3010' }, data: { name: 'Rings', active: true } })).ok()).toBeTruthy();
  await page.getByLabel('Jeweller name', { exact: true }).fill('Test Jeweller');
  await page.getByLabel('Jeweller email', { exact: true }).fill('jeweller@example.test');
  await page.getByLabel('Initial password').fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Jeweller account created');
  await page.getByLabel('Shop owner', { exact: true }).selectOption({ label: 'Test Jeweller' });
  for (const [key, value] of Object.entries({ shopName: 'Test Gold', slug: 'test-gold', city: 'Kolkata', address: 'Market Road', phone: '9999999999' })) await page.getByLabel(key, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Save shop', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Shop profile saved');
  await page.getByLabel('Product name', { exact: true }).fill('Live Gold Ring');
  await page.getByLabel('Category', { exact: true }).fill('Rings');
  await page.getByLabel('Price in INR', { exact: true }).fill('25000');
  await page.getByLabel('Product owner', { exact: true }).selectOption({ label: 'Test Jeweller' });
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Live Gold Ring', exact: true })).toBeVisible();
  await page.getByLabel('Visibility for Live Gold Ring').selectOption('published');
  await expect(page.getByRole('status')).toHaveText('Visibility updated');
  const catalogue = await page.request.get('/api/v1/products');
  expect(catalogue.ok()).toBeTruthy();
  expect((await catalogue.json()).data[0].name).toBe('Live Gold Ring');
  await page.reload();
  await expect(page.getByRole('cell', { name: 'Live Gold Ring', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect((await page.request.get('/api/v1/manage/products')).status()).toBe(401);
});
