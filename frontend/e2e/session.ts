import { expect, type Page } from '@playwright/test';

// Administrator fixtures belong only to isolated browser tests, never production login.
export async function signInTestAdministrator(page: Page) {
  await page.evaluate(async () => {
    const { useOSStore } = await import('/src/store/useOSStore.ts' as string);
    useOSStore.getState().loginUser({ name: 'ADMINISTRATOR', isAdmin: true });
  });
  await resumeTestSession(page);
}

export async function resumeTestSession(page: Page) {
  const resume = page.getByRole('button', { name: /^Resume as / });
  if (await resume.count()) await resume.click();
  else {
    await page.getByRole('button', { name: 'Sign In with MAID', exact: true }).click();
    await page.getByPlaceholder('e.g. MAID-OR-50123456').fill('ADMINISTRATOR');
    await page.locator('form').getByRole('button', { name: 'Sign In with MAID', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'Open Orbit', exact: true })).toBeVisible();
}
