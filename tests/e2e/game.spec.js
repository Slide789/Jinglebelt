import { test, expect, openGame, boost, register } from './fixtures.js';

test('guest: tutorial, helping by hand, gifts reach the sleigh, progress survives a reload', async ({ page }) => {
  await openGame(page, { skipTutorial: false });
  await expect(page.locator('.tut-bubble')).toContainText('Welcome to Jinglebelt');
  const bench = page.locator('[data-ws="teddy"] [data-action="help"]');
  for (let i = 0; i < 3; i++) await bench.click();
  await expect(page.locator('.tut-bubble')).toContainText('Press +');
  await page.locator('[data-ws="teddy"] [data-action="plus"]').click();
  await expect(page.locator('.tut-bubble')).toContainText('wrapping');
  await page.locator('[data-action="plus"][data-target="pack"]').click();
  // the first sleigh takes off after at most ~20 s
  await expect(page.locator('.tut-bubble')).toContainText('jam', { timeout: 40000 });
  const stars = Number(await page.evaluate(() => __jb.state.stars));
  expect(stars).toBeGreaterThan(0);
  await page.evaluate(() => __jb.persist());
  await page.reload();
  await expect.poll(() => page.evaluate(() => __jb.state.stars)).toBeGreaterThanOrEqual(stars);
});

test('guest: a jam is shown when wrapping cannot keep up', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const a = __jb.state.elves.assign;
    __jb.state.elves.total = 12; a.teddy = 12; a.pack = 0; a.ship = 0;
  });
  await expect(page.locator('.station-make.jammed')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-f="jam-pack-badge"]')).toBeVisible();
});

test('language: German can be switched on and is remembered', async ({ page }) => {
  await openGame(page);
  await page.getByRole('link', { name: 'More' }).click();
  await page.getByRole('button', { name: /Settings/ }).click();
  await page.getByLabel('Language').selectOption('de');
  await expect(page.getByRole('link', { name: 'Fabrik' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Fabrik' })).toBeVisible();
});

test('register: guest progress is taken over and a recovery code is shown', async ({ page }) => {
  await openGame(page);
  await boost(page, { stars: 4321, gb: 999 });
  const code = await register(page, 'Jingle_Tester');
  expect(code).toMatch(/^[A-Z]+-\d{4}-[A-Z]+-\d{2}$/);
  await expect(page.getByText('Signed in as')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Math.floor(__jb.state.stars))).toBeGreaterThanOrEqual(4321);
  // the cloud has the save, too
  const cloud = await page.evaluate(() => __mock.db().board);
  expect(Object.values(cloud).some((r) => r.username === 'Jingle_Tester' && r.stars >= 4321)).toBe(true);
});

test('reset the password with user name and recovery code', async ({ page }) => {
  await openGame(page);
  const code = await register(page, 'Forgetful_Elf', 'oldpassword1');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('tab', { name: 'Reset password' }).click();
  await page.getByLabel('User name').fill('Forgetful_Elf');
  await page.locator('#a-code').fill(code);
  await page.getByLabel('New password').fill('newpassword2');
  await page.locator('[data-form="recover"] button').click();
  const next = (await page.locator('.big-code').textContent()).trim();
  expect(next).not.toBe(code);
  await page.getByRole('button', { name: "I've saved it" }).click();
  await expect(page.getByText('Signed in as')).toBeVisible();
  // the old password no longer works, the new one does
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('tab', { name: 'Sign in' }).click();
  await page.getByLabel('User name').fill('Forgetful_Elf');
  await page.getByLabel('Password', { exact: true }).fill('oldpassword1');
  await page.locator('[data-form="login"] button').click();
  await expect(page.getByRole('alert')).toContainText('wrong');
  await page.getByLabel('Password', { exact: true }).fill('newpassword2');
  await page.locator('[data-form="login"] button').click();
  await expect(page.getByText('Signed in as')).toBeVisible();
});

test('groups: create, a friend joins with the code, group leaderboard', async ({ page }) => {
  await openGame(page);
  await boost(page, { stars: 2000 });
  await register(page, 'Group_Boss');
  await page.getByRole('link', { name: 'Friends' }).click();
  await page.getByRole('tab', { name: 'Group' }).click();
  await page.getByLabel('Group name').fill('Elf Squad');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.locator('.group-head h3')).toHaveText('Elf Squad');
  const code = (await page.locator('.group-head .code').textContent()).trim();
  await page.evaluate(async (c) => { __mock.addUser('Max', 9000); await __mock.joinAs('Max', c); }, code);
  await page.getByRole('tab', { name: 'Rankings' }).click();
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  const rows = page.locator('ol.board li');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Max');
  await expect(rows.nth(1)).toContainText('Group_Boss');
  // the inbox got a "joined" message
  await page.getByRole('tab', { name: /Inbox/ }).click();
  await expect(page.locator('.inbox')).toContainText('Max joined Elf Squad');
});

test('leaderboard: total ranking shows everybody in order and highlights me', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => { __mock.addUser('Lisa', 50000); __mock.addUser('Tom', 10); });
  await boost(page, { stars: 3000 });
  await register(page, 'Ranked_Elf');
  await page.getByRole('link', { name: 'Friends' }).click();
  const rows = page.locator('ol.board li');
  await expect(rows.first()).toContainText('Lisa');
  await expect(page.locator('ol.board li.me')).toContainText('Ranked_Elf');
  const names = await rows.locator('.name').allTextContents();
  expect(names.indexOf('Ranked_Elf')).toBeLessThan(names.indexOf('Tom'));
});

test('snowball: throw one at a friend, get hit back and shovel the snow away', async ({ page }) => {
  await openGame(page);
  await register(page, 'Snow_Queen');
  await page.getByRole('link', { name: 'Friends' }).click();
  await page.getByRole('tab', { name: 'Group' }).click();
  await page.getByLabel('Group name').fill('Snowball club');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const code = (await page.locator('.group-head .code').textContent()).trim();
  await page.evaluate(async (c) => { __mock.addUser('Tom', 100); await __mock.joinAs('Tom', c); }, code);
  await page.getByRole('tab', { name: 'Rankings' }).click();
  await page.getByRole('tab', { name: 'Group' }).click();
  const throwBtn = page.getByRole('button', { name: 'Throw a snowball at Tom' });
  await throwBtn.click();
  await expect(page.locator('.toast').filter({ hasText: 'You hit Tom' })).toBeVisible();
  await expect(throwBtn).toBeDisabled();
  // Tom throws back
  await page.evaluate(() => __mock.throwAs('Tom', 'Snow_Queen'));
  await expect(page.locator('.toast').filter({ hasText: 'Tom hit you with a snowball' })).toBeVisible();
  await page.getByRole('link', { name: 'Factory' }).click();
  const shovel = page.locator('[data-action="shovel"]');
  await expect(shovel).toBeVisible();
  await expect(page.locator('.banner-snow')).toContainText('Tom');
  for (let i = 0; i < 20; i++) await shovel.click();
  await expect(shovel).toBeHidden();
  const cleared = await page.evaluate(() => __mock.db().actions.find((a) => a.kind === 'snowball' && a.cleared));
  expect(cleared).toBeTruthy();
});
