import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const simulationFixture = fileURLToPath(new URL('../fixtures/simulation.bpmn', import.meta.url));

test('boots the editor and shows the canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.djs-container')).toBeVisible();
  await expect(page.locator('.djs-palette')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Свойства' })).toBeVisible();
});

test('runs a token simulation end to end', async ({ page }) => {
  await page.goto('/');

  await page.evaluate(() => {
    (window as Window & { showOpenFilePicker?: unknown }).showOpenFilePicker = undefined;
  });

  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Открыть', exact: true }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(simulationFixture);

  await page.locator('[data-element-id="StartEvent_1"]').click();
  await page.getByRole('button', { name: 'Симуляция' }).click();

  await expect(page.locator('.bts-palette')).not.toHaveClass(/hidden/);
  await page.locator('.bts-context-pad[title="Запустить событие"]:not(.hidden)').first().click();

  await expect.poll(() => page.locator('.bts-token').count(), { timeout: 5000 }).toBeGreaterThan(0);
  await expect(page.locator('.simulation-note')).toContainText('Режим симуляции');

  await page.locator('.bts-palette .bts-entry[title="Сбросить симуляцию"]').click();
  await expect(page.locator('.bts-token')).toHaveCount(0);

  await page.getByRole('button', { name: 'Остановить' }).click();
  await expect(page.locator('.bts-palette')).toHaveClass(/hidden/);
});