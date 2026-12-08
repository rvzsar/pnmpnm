import { expect, test } from '@playwright/test';

test('boots the editor and shows the canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.djs-container')).toBeVisible();
  await expect(page.locator('.djs-palette')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Properties' })).toBeVisible();
});