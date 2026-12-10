import { test as base, expect } from '@playwright/test';

/** Every page gets the in-browser mock backend instead of Supabase. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      globalThis.__JB_BACKEND_MODULE__ = '/tests/e2e/mock-backend.js';
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors, 'no uncaught errors in the page').toEqual([]);
  },
});
export { expect };

export async function openGame(page, { skipTutorial = true } = {}) {
  await page.goto('/index.html');
  await expect(page.locator('.hud')).toBeVisible();
  if (skipTutorial) await page.getByRole('button', { name: /skip tutorial/i }).click();
}

/** Give the current save some stars and gingerbread (like having played a while). */
export async function boost(page, { stars = 5000, gb = 20000 } = {}) {
  await page.evaluate(([s, g]) => { __jb.state.stars = s; __jb.state.gb = g; __jb.persist(); }, [stars, gb]);
}

export async function register(page, username, password = 'snowflake42') {
  await page.getByRole('link', { name: 'More' }).click();
  await page.getByRole('button', { name: /Account/ }).click();
  await page.getByLabel('User name').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.locator('[data-form="register"] button[data-action="register"]').click();
  const code = await page.locator('.big-code').textContent();
  await page.getByRole('button', { name: "I've saved it" }).click();
  return code.trim();
}
