import { test, expect } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

let backend: ChildProcess;
test.beforeAll(async () => {
  backend = spawn(process.execPath, ['scripts/e2e-server.js'], { cwd: path.resolve(process.cwd(), '../backend'), stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Isolated test API did not start')), 45000);
    backend.stdout?.on('data', data => { if (data.toString().includes('E2E_API_READY')) { clearTimeout(timeout); resolve(); } });
    backend.once('exit', code => { clearTimeout(timeout); reject(new Error(`Test API exited: ${code}`)); });
  });
});
test.afterAll(async () => {
  if (!backend?.connected) return;
  await new Promise<void>(resolve => { const timeout = setTimeout(() => { backend.kill(); resolve(); }, 5000); backend.once('exit', () => { clearTimeout(timeout); resolve(); }); backend.send('shutdown'); });
});

test('super admin manages locations and customers can locate nearby or switch manually', async ({ page, browser }) => {
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.getByRole('link', { name: 'States & Cities', exact: true }).click();
  await page.getByRole('button', { name: 'Import India locations', exact: true }).click();
  await expect(page.getByText('28 states · 8 union territories', { exact: true })).toBeVisible();
  await page.getByLabel('City state', { exact: true }).selectOption({ label: 'West Bengal' });
  await expect(page.getByRole('cell', { name: 'Kolkata', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add city', exact: true }).click();
  await page.getByLabel('City name', { exact: true }).fill('Testtown');
  await page.getByLabel('Latitude', { exact: true }).fill('23.1');
  await page.getByLabel('Longitude', { exact: true }).fill('88.1');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Testtown', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Testtown', exact: true }).click();
  await page.getByLabel('City name', { exact: true }).fill('Testtown Updated');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Testtown Updated', exact: true })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete Testtown Updated', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Testtown Updated', exact: true })).toHaveCount(0);

  const context = await browser.newContext({ geolocation: { latitude: 22.5726, longitude: 88.3639 }, permissions: ['geolocation'] });
  const customer = await context.newPage();
  await customer.goto('http://127.0.0.1:3011');
  await customer.getByRole('button', { name: 'Close welcome', exact: true }).click();
  await customer.getByRole('button', { name: 'Browse near you', exact: true }).click();
  await expect(customer.getByRole('status').filter({ hasText: 'Browsing Kolkata, West Bengal' })).toBeVisible();
  await expect(customer.getByRole('combobox', { name: 'Your city', exact: true })).toHaveText('Kolkata');
  await customer.getByRole('combobox', { name: 'Your state or union territory', exact: true }).click();
  await customer.getByRole('option', { name: 'Maharashtra', exact: true }).click();
  await expect(customer.getByRole('combobox', { name: 'Your city', exact: true })).toHaveText('All cities');
  await customer.getByRole('combobox', { name: 'Your city', exact: true }).click();
  await customer.getByRole('option', { name: 'Mumbai', exact: true }).click();
  await customer.reload();
  await expect(customer.getByRole('combobox', { name: 'Your city', exact: true })).toHaveText('Mumbai');
  await context.setGeolocation({ latitude: 0, longitude: 0 });
  await customer.getByRole('button', { name: 'Browse near you', exact: true }).click();
  await expect(customer.getByRole('status').filter({ hasText: 'No available city was found' })).toBeVisible();
  await expect(customer.getByRole('combobox', { name: 'Your city', exact: true })).toHaveText('Mumbai');
  await context.close();
});

test('original dashboards and customer pages share persistent catalogue, wishlist, cart and visits', async ({ page, browser }) => {
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByText('Listings', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Jeweller Accounts', exact: true }).click();
  await page.getByRole('button', { name: 'Add jeweller', exact: true }).click();
  expect(requests.filter(path => /\/(auth\/me|manage\/(products|visits|media))$/.test(path))).toEqual([]);
  await page.getByLabel('Account name', { exact: true }).fill('Original Jeweller');
  await page.getByRole('dialog').getByLabel('Email address', { exact: true }).fill('original-jeweller@example.test');
  await page.getByLabel('Contact number', { exact: true }).fill('9999999999');
  await page.getByLabel('Demo password', { exact: true }).fill('BrowserTest123!');
  await page.getByLabel('Shop name', { exact: true }).fill('Original Gold House');
  await page.getByLabel('City', { exact: true }).fill('Kolkata');
  await page.getByLabel('Address', { exact: true }).fill('Test Market Road');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('cell', { name: /^Original Gold House/ })).toBeVisible();
  await page.getByRole('link', { name: 'Categories', exact: true }).click();
  await page.getByRole('button', { name: 'Add category', exact: true }).click();
  await page.getByLabel('Category name', { exact: true }).fill('Rings');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await page.getByRole('link', { name: 'Jewellery Products', exact: true }).click();
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await page.getByLabel('Jewellery name', { exact: true }).fill('Original live ring');
  await page.getByRole('combobox', { name: /^Category/ }).selectOption('Rings');
  await page.getByLabel('Gold net weight (g)', { exact: true }).fill('1');
  await page.getByLabel(/Actual price/).fill('1000');
  await page.getByRole('combobox', { name: /^Status/ }).selectOption('published');
  await page.getByRole('button', { name: 'Save product to add photos', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Edit jewellery listing', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close editor', exact: true }).click();
  const records = (await (await page.request.get('/api/v1/manage/shops')).json()).data;
  const owner = records.find((s: {shopName: string}) => s.shopName === 'Original Gold House').jewellerId;
  const mediaRequests: URL[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname === '/api/v1/manage/media') mediaRequests.push(url);
  });
  await page.getByRole('link', { name: 'Product Images', exact: true }).click();
  await expect(page.getByText('No images saved for this listing.', { exact: true })).toBeVisible();
  expect(mediaRequests.length).toBeGreaterThan(0);
  expect(mediaRequests.every(url => url.searchParams.has('productId'))).toBeTruthy();
  await page.getByRole('link', { name: 'Gold Rates', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fetch schedule', exact: true })).toBeVisible();
  const hours = await page.request.put('/api/v1/manage/visiting-hours', { headers: { Origin: 'http://127.0.0.1:3010' }, data: { jewellerId: owner, week: ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map(day => ({ day, closed: false, intervals: [{ open: '10:00', close: '12:00' }] })), slotDuration: 30, capacity: 1, leadTime: 0, horizon: 30, cancellationLeadTime: 60 } });
  expect(hours.ok()).toBeTruthy();

  const customerContext = await browser.newContext();
  const customer = await customerContext.newPage();
  customer.setDefaultTimeout(15000);
  await customer.goto('http://127.0.0.1:3011/login');
  await customer.getByRole('button', { name: 'Close welcome', exact: true }).click({ timeout: 2000 }).catch(() => {});
  await customer.getByLabel('Email address', { exact: true }).fill('customer@example.test');
  await customer.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await customer.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(customer.getByRole('status')).toContainText('Signed in');
  const welcome = customer.getByRole('button', { name: 'Close welcome', exact: true });
  await customer.addLocatorHandler(welcome, () => welcome.click());
  await customer.goto('http://127.0.0.1:3011/jewellery/rings');
  await customer.getByRole('link', { name: 'Original live ring', exact: true }).first().click();
  await expect(customer.getByRole('heading', { name: 'Original live ring', exact: true })).toBeVisible();
  await customer.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect(customer.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await customer.getByRole('button', { name: 'Add to enquiry cart', exact: true }).click();
  await expect(customer.getByRole('status').filter({ hasText: 'Design saved' })).toBeVisible();
  await customer.getByRole('button', { name: /Plan a store visit/ }).click();
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  await customer.getByLabel('Preferred date', { exact: true }).fill(date);
  await customer.getByLabel('Phone number', { exact: true }).fill('9999999999');
  await customer.getByRole('combobox', { name: 'Available time', exact: true }).click();
  await customer.getByRole('option', { name: '11:00', exact: true }).click();
  await customer.getByRole('button', { name: 'Request store visit', exact: true }).click();
  await expect(customer.getByRole('heading', { name: 'Your visit request is saved.', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Store Visits', exact: true }).click();
  await expect(page.getByRole('cell', { name: 'Test Customer', exact: true })).toBeVisible();
  await customerContext.close();
});

test('original management pages create a second store and assign product and hours to that branch', async ({ page }) => {
  page.setDefaultTimeout(10000);
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  const headers = { Origin: 'http://127.0.0.1:3010' };
  const ownerResponse = await page.request.post('/api/v1/manage/jewellers', { headers, data: { name: 'Branch Jeweller', email: 'branch-owner@example.test', password: 'BrowserTest123!' } });
  expect(ownerResponse.status()).toBe(201);
  const owner = (await ownerResponse.json()).data;
  const firstResponse = await page.request.post('/api/v1/manage/shops', { headers, data: { jewellerId: owner.id, shopName: 'West Branch', ownerName: 'Branch Jeweller', slug: 'west-branch', city: 'Kolkata', state: 'West Bengal', email: owner.email } });
  expect(firstResponse.status()).toBe(201);
  const west = (await firstResponse.json()).data;
  const categories = (await (await page.request.get('/api/v1/manage/categories')).json()).data;
  if (!categories.some((c: { name: string }) => c.name === 'Rings')) expect((await page.request.post('/api/v1/manage/categories', { headers, data: { name: 'Rings' } })).status()).toBe(201);
  await page.goto('/admin/dashboard/shop-profiles');
  await expect(page.getByRole('heading', { name: 'West Branch', exact: true })).toBeVisible({ timeout: 10000 });
  const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'West Branch', exact: true }) });
  await panel.getByRole('button', { name: 'Add store', exact: true }).click();
  await page.getByLabel('Shop name', { exact: true }).fill('East Branch');
  await page.getByLabel('Shop address', { exact: true }).fill('Demo Market Block B');
  await page.getByLabel('City', { exact: true }).fill('Mumbai');
  await page.getByLabel('State', { exact: true }).fill('Maharashtra');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'West Branch', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'East Branch', exact: true })).toBeVisible();
  const shops = (await (await page.request.get('/api/v1/manage/shops')).json()).data;
  const east = shops.find((s: { shopName: string }) => s.shopName === 'East Branch');
  await page.getByRole('link', { name: 'Jewellery Products', exact: true }).click();
  await page.getByRole('button', { name: 'Add product', exact: true }).click();
  await page.getByRole('combobox', { name: /^Jeweller/ }).selectOption(owner.id);
  await page.getByRole('dialog').getByLabel('Store', { exact: false }).selectOption(east.id);
  await page.getByLabel('Jewellery name', { exact: true }).fill('East Branch Ring');
  await page.getByLabel('Gold net weight (g)', { exact: true }).fill('1');
  await page.getByRole('combobox', { name: /^Category/ }).selectOption('Rings');
  await page.getByLabel(/Actual price/).fill('1200');
  await page.getByRole('button', { name: 'Save product to add photos', exact: true }).click();
  await expect(page.getByText('Product saved. Add photos below', { exact: false })).toBeVisible();
  const products = (await (await page.request.get('/api/v1/manage/products')).json()).data;
  expect(products.find((p: { name: string }) => p.name === 'East Branch Ring').shopId).toBe(east.id);
  await page.getByRole('button', { name: 'Close editor', exact: true }).click();
  await page.getByRole('link', { name: 'Visiting Hours', exact: true }).click();
  await page.getByLabel('Schedule jeweller', { exact: true }).selectOption(owner.id);
  await page.getByLabel('Schedule store', { exact: true }).selectOption(west.id);
  await page.getByRole('button', { name: 'Configure booking policy', exact: true }).click();
  for (const [label, value] of [['Slot duration (minutes)', '30'], ['Visits per slot', '2'], ['Minimum lead time (minutes)', '0'], ['Booking horizon (days)', '30'], ['Cancellation lead time (minutes)', '0']]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const hours = await (await page.request.get(`/api/v1/manage/visiting-hours?shopId=${west.id}`)).json();
  expect(hours.data.shopId).toBe(west.id);
  expect(hours.data.capacity).toBe(2);
});

test('homepage collection follows state and city with local categories and no global fallback', async ({ page, browser }) => {
  const headers = { Origin: 'http://127.0.0.1:3010' };
  expect((await page.request.post('/api/v1/auth/login', { headers, data: { email: 'admin@example.test', password: 'BrowserTest123!' } })).ok()).toBeTruthy();
  expect((await page.request.post('/api/v1/manage/locations/import-india', { headers })).ok()).toBeTruthy();
  const owner = (await (await page.request.post('/api/v1/manage/jewellers', { headers, data: { name: 'Home Collection Owner', email: 'home-collections@example.test', password: 'BrowserTest123!' } })).json()).data;
  const categories = (await (await page.request.get('/api/v1/manage/categories')).json()).data;
  for (const name of ['Rings', 'Necklaces', 'Bracelets']) if (!categories.some((c: {name: string}) => c.name === name)) expect((await page.request.post('/api/v1/manage/categories', { headers, data: { name } })).ok()).toBeTruthy();
  for (const [city, state, category] of [['Visakhapatnam', 'Andhra Pradesh', 'Rings'], ['Vijayawada', 'Andhra Pradesh', 'Necklaces'], ['Pune', 'Maharashtra', 'Bracelets']]) {
    const shopResponse = await page.request.post('/api/v1/manage/shops', { headers, data: { jewellerId: owner.id, shopName: `${city} Home Shop`, slug: `home-${city.toLowerCase()}`, city, state } });
    expect(shopResponse.ok()).toBeTruthy();
    const shop = (await shopResponse.json()).data;
    expect((await page.request.post('/api/v1/manage/products', { headers, data: { jewellerId: owner.id, shopId: shop.id, name: `${city} Home Design`, category, actualPrice: 1000, status: 'published' } })).ok()).toBeTruthy();
  }
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto('http://127.0.0.1:3011');
  await customer.getByRole('button', { name: 'Close welcome', exact: true }).click();
  const collection = customer.locator('#collections');
  await expect(collection).toContainText('Visakhapatnam Home Design');
  await expect(collection).toContainText('Vijayawada Home Design');
  await expect(collection).toContainText('Pune Home Design');
  async function choose(control: string, option: string) {
    await customer.getByRole('combobox', { name: control, exact: true }).click();
    await customer.getByRole('option', { name: option, exact: true }).click();
  }
  await choose('Your state or union territory', 'Andhra Pradesh');
  await expect(collection.locator('article.product-card')).toHaveCount(2);
  await choose('Your city', 'Visakhapatnam');
  await expect(collection.locator('article.product-card')).toHaveCount(1);
  await expect(collection).toContainText('Visakhapatnam Home Design');
  await expect(collection).not.toContainText('Pune Home Design');
  await expect(collection.locator('.home-category-links').getByRole('link', { name: 'Rings', exact: true })).toBeVisible();
  await expect(collection.locator('.home-category-links').getByRole('link', { name: 'Necklaces', exact: true })).toHaveCount(0);
  await choose('Your city', 'Vijayawada');
  await expect(collection.locator('article.product-card')).toHaveCount(1);
  await expect(collection).toContainText('Vijayawada Home Design');
  await expect(collection).not.toContainText('Visakhapatnam Home Design');
  await expect(collection.locator('.home-category-links').getByRole('link', { name: 'Necklaces', exact: true })).toBeVisible();
  await choose('Your state or union territory', 'Maharashtra');
  await expect(collection).toContainText('Pune Home Design');
  await expect(collection).not.toContainText('Visakhapatnam Home Design');
  await expect(collection.locator('.home-category-links').getByRole('link', { name: 'Bracelets', exact: true })).toBeVisible();
  await choose('Your city', 'Pune');
  await customer.reload();
  await expect(collection).toContainText('Pune Home Design');
  await expect(collection.locator('article.product-card')).toHaveCount(1);
  await choose('Your state or union territory', 'Assam');
  await expect(collection.locator('article.product-card')).toHaveCount(0);
  await expect(collection).toContainText('No jewellery is listed for this location yet.');
  await choose('Your state or union territory', 'All India');
  await expect(collection).toContainText('Visakhapatnam Home Design');
  await expect(collection).toContainText('Vijayawada Home Design');
  await expect(collection).toContainText('Pune Home Design');
  await context.close();
});

test('catalogue skeletons reserve cards while data is delayed and disappear when ready', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await context.route(url => url.pathname === '/api/v1/catalogue', async route => { await gate; await route.continue(); });
  const customer = await context.newPage();
  try {
    await customer.goto('http://127.0.0.1:3011');
    await customer.getByRole('button', { name: 'Close welcome', exact: true }).click();
    await expect(customer.getByRole('progressbar', { name: 'Loading jewellery and jewellers' })).toBeVisible();
    const collection = customer.locator('#collections');
    await expect(collection.getByRole('status', { name: 'Loading jewellery', exact: true })).toBeVisible();
    await expect(collection.locator('.catalogue-skeleton-card')).toHaveCount(6);
    await expect(customer.locator('#jewellers .catalogue-skeleton-card')).toHaveCount(3);
    await expect(collection).not.toContainText('No jewellery is listed');
    await expect(customer.locator('#jewellers')).not.toContainText('Explore all 0 stores');
    expect(await collection.locator('.catalogue-skeleton-block').first().evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none');
    await customer.setViewportSize({ width: 375, height: 812 });
    expect(await customer.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
    release();
    await expect(customer.getByRole('progressbar')).toHaveCount(0, { timeout: 15000 });
    await expect(collection.locator('.catalogue-skeleton-card')).toHaveCount(0);
    await expect(customer.locator('#jewellers .catalogue-skeleton-card')).toHaveCount(0);
    await expect(collection.getByRole('link', { name: 'All jewellery', exact: true })).toBeVisible();
  } finally { release(); await context.close(); }
});

test('failed catalogue loading clears skeletons and reports the error', async ({ browser }) => {
  const context = await browser.newContext();
  await context.route(url => url.pathname === '/api/v1/catalogue', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Temporary catalogue outage' } }) }));
  const customer = await context.newPage();
  try {
    await customer.goto('http://127.0.0.1:3011');
    await customer.getByRole('button', { name: 'Close welcome', exact: true }).click();
    await expect(customer.getByRole('alert').filter({ hasText: 'Temporary catalogue outage' })).toBeVisible();
    await expect(customer.getByRole('progressbar')).toHaveCount(0);
    await expect(customer.locator('.catalogue-skeleton-card')).toHaveCount(0);
  } finally { await context.close(); }
});

test('admin scrolls listings, searches across pages and leaves pending requests behind', async ({ page }) => {
  const pages: number[] = [];
  const records = Array.from({ length: 61 }, (_, index) => ({
    id: String(index + 1).padStart(24, '0'), name: 'Test ring ' + (index + 1),
    category: 'Rings', jewellerId: 'owner', status: 'draft', purity: '22K', weight: 1,
    actualPrice: 100, offerAmount: 0, description: '', createdAt: '2026-01-01',
  }));
  await page.route(url => url.pathname === '/api/v1/manage/products', async route => {
    const params = new URL(route.request().url()).searchParams;
    const number = Number(params.get('page')), limit = Number(params.get('limit'));
    const query = params.get('q') ?? '';
    if (!query) pages.push(number);
    if (query === 'pending') await new Promise(resolve => setTimeout(resolve, 800));
    const filtered = records.filter(row => row.name.includes(query));
    await route.fulfill({ json: {
      data: filtered.slice((number - 1) * limit, number * limit),
      pagination: { page: number, limit, total: filtered.length },
    } });
  });
  await page.goto('/');
  await page.getByLabel('Email address', { exact: true }).fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Jewellery Products', exact: true }).click();
  await expect(page.getByText('Test ring 30', { exact: true })).toBeVisible();
  expect(pages).toEqual([1]);
  await page.getByRole('button', { name: 'Load more' }).scrollIntoViewIfNeeded();
  await expect(page.getByText('Test ring 60', { exact: true })).toBeVisible();
  expect(pages).toEqual([1, 2]);
  const search = page.getByPlaceholder(/Search product name/);
  await search.fill('ring 61');
  await expect(page.getByText('Test ring 61', { exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  const pending = page.waitForRequest(request => request.url().includes('q=pending'));
  await search.fill('pending');
  await pending;
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/manage/')) requests.push(path);
  });
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.getByText('Admin preferences', { exact: true })).toBeVisible();
  expect(requests).toEqual(['/api/v1/manage/settings']);
});
