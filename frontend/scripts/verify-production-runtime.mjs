import { chromium, expect } from '@playwright/test';

const baseURL = process.argv[2] || 'http://localhost:5000';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const errors = [];
const failedAssets = [];
const loadedChunks = new Set();
await context.addInitScript(() => {
  localStorage.setItem('miraverse-os-progress', JSON.stringify({ version: 1, state: {
    isLoggedIn: false,
    gameplay: { player: { name: 'Runtime Test Citizen', isAdmin: true, clearanceLevel: 5, dgaVerified: true },
      identity: { maid: 'MAID-OR-50123456', citizenId: 'MAID-OR-50123456' } },
  } }));
});
const page = await context.newPage();
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {
  if (response.url().includes('/assets/')) {
    loadedChunks.add(response.url());
    if (!response.ok()) failedAssets.push(response.url());
  }
});
await page.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
await page.route(/^https:\/\//, route => route.abort());
try {
  await page.goto(baseURL);
  await page.getByRole('button', { name: 'Resume as Runtime Test Citizen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Orbit', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Open Orbit', exact: true }).click();
  await page.getByRole('button', { name: 'Select DGAOS', exact: true }).dblclick();
  const agency = page.locator('.os-window[data-app=dgaos]');
  await agency.getByRole('button', { name: 'UNLOCK DGA COMMAND SHELL', exact: true }).click();
  await agency.getByRole('button', { name: 'TRACE FORENSIC LAB', exact: true }).click();
  await expect(agency.getByTitle('Return to Laboratory Home', { exact: true })).toBeVisible();
  expect([...loadedChunks].some(url => /\/TraceApp-/.test(url))).toBe(true);
  expect(errors).toEqual([]);
  expect(failedAssets).toEqual([]);
  console.log(JSON.stringify({ productionBoot: true, agency: true, lazyTrace: true, errors, failedAssets }));
} finally {
  await context.close();
  await browser.close();
}
