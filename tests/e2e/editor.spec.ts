import { expect, test } from '@playwright/test';

test('boots the editor and shows the canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.djs-container')).toBeVisible();
  await expect(page.locator('.djs-palette')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Свойства' })).toBeVisible();
});

test('runs a token simulation end to end', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: /Простой процесс/ }).click();
  await expect(page.locator('[data-element-id="StartEvent_1"]')).toBeVisible();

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
test('onboards from a template with a simple palette and a quality checklist', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'С чего начать?' })).toBeVisible();
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  await expect(page.locator('[data-element-id="Task_1"]')).toBeVisible();
  await expect(page.locator('.djs-palette .entry[data-action="create.task"]')).toBeVisible();
  await expect(page.locator('.djs-palette .entry[data-action="create.data-object"]')).toBeHidden();

  await page.locator('.palette-mode-toggle').click();
  await expect(page.locator('.djs-palette .entry[data-action="create.data-object"]')).toBeVisible();

  await expect(page.getByText('Качество схемы')).toBeVisible();
  await expect(page.locator('.checks li.ok')).toHaveCount(4);
});

test('auto-names newly created elements', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать с нуля' }).click();

  await page.locator('.djs-palette .entry[data-action="create.task"]').click();
  const box = await page.locator('.djs-container').boundingBox();
  await page.mouse.click(box!.x + 220, box!.y + 160);

  await expect(page.locator('.panel input[type="text"]').first()).toHaveValue('Задача 1');
});
test('shows the beginner tour once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать с нуля' }).click();

  const tour = page.getByRole('dialog', { name: 'Подсказки для новичка' });
  await expect(tour).toBeVisible();
  await page.getByRole('button', { name: 'Далее' }).click();
  await page.getByRole('button', { name: 'Далее' }).click();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(tour).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Подсказки для новичка' })).toHaveCount(0);
});

test('appends the next step with Tab', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать с нуля' }).click();
  await page.getByRole('button', { name: 'Закрыть подсказки' }).click();

  await page.locator('.djs-palette .entry[data-action="create.task"]').click();
  const box = await page.locator('.djs-container').boundingBox();
  await page.mouse.click(box!.x + 220, box!.y + 160);

  const name = page.locator('.panel input[type="text"]').first();
  await expect(name).toHaveValue('Задача 1');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(name).toHaveValue('Задача 2');
});

test('changes the gateway type and offers branch labels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Gateway_1"]').click();

  const select = page.locator('.panel select');
  await expect(select).toHaveValue('exclusive');
  await select.selectOption('parallel');
  await expect(page.locator('.panel .badge')).toHaveText('Параллельный шлюз');

  await page.getByRole('button', { name: 'Подписать ветки «Да»/«Нет»' }).click();
  await expect(page.locator('.djs-label').filter({ hasText: 'Да' }).first()).toBeVisible();
  await expect(page.locator('.djs-label').filter({ hasText: 'Нет' }).first()).toBeVisible();
});

test('opens the properties sheet on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 720 });
  await page.goto('/');

  const panel = page.locator('.panel');
  await expect(panel).toBeVisible();
  await page.getByRole('button', { name: 'Развернуть свойства' }).click();
  await expect(panel).toHaveClass(/open/);
});