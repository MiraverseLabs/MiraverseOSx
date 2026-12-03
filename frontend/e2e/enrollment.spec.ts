import { test, expect } from '@playwright/test';

test('five-step enrollment issues an independent citizen and resumes after reload', async ({ page }) => {
  page.on('pageerror', error => console.error(error.stack));
  // Test-only allocation; no real citizen or live world is changed.
  await page.route('**/api/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/canonical/maids/allocate', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"maid":"MAID-OR-50123456"}' }));
  await page.route(/^https:\/\//, route => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Enroll into Citizen Registry', exact: true }).click();
  await page.getByPlaceholder('e.g. Lyra Solis').fill('Enrollment Test Citizen');
  for (let step = 1; step <= 3; step++) {
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  await page.getByRole('button', { name: /Vector House/ }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Issue Official AURA Citizen Card & Start Fresh Save', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Meridion, Enrollment Test Citizen' })).toBeVisible();
  await page.getByRole('button', { name: 'Enter Meridion Desktop as Enrollment Test Citizen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Orbit', exact: true })).toBeVisible();
  const identity = await page.evaluate(async () => {
    const { useOSStore } = await import('/src/store/useOSStore.ts' as string);
    const { player, identity } = useOSStore.getState().gameplay;
    return { name: player.name, isAdmin: player.isAdmin, maid: identity.maid || identity.citizenId };
  });
  expect(identity).toEqual({ name: 'Enrollment Test Citizen', isAdmin: false, maid: 'MAID-OR-50123456' });
  await page.reload();
  await page.getByRole('button', { name: 'Resume as Enrollment Test Citizen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open Orbit', exact: true })).toBeVisible();
});
