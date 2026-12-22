import { expect, test, type Page } from '@playwright/test';

async function ensureInspectorCollapsed(page: Page): Promise<void> {
  const collapse = page.getByRole('button', { name: 'Свернуть свойства' });
  if (await collapse.count()) await collapse.click();
}

test('boots the editor and shows the canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.djs-container')).toBeVisible();
  await expect(page.locator('.djs-palette')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Развернуть свойства' })).toBeVisible();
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

  await ensureInspectorCollapsed(page);
  await page.getByRole('button', { name: 'Развернуть свойства' }).click();
  if (await page.locator('.panel input[type="text"]').count()) {
    await page.locator('.djs-container').click({ position: { x: 1000, y: 650 }, force: true });
  }
  await expect(page.getByText('Качество схемы')).toBeVisible();
  await expect(page.locator('.checks li.ok')).toHaveCount(6);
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
test('searches the diagram with Ctrl+F and navigates to the element', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  await page.keyboard.press('Control+f');
  const input = page.getByRole('textbox', { name: 'Поиск по диаграмме' });
  await expect(input).toBeVisible();

  await input.fill('Согласовать');
  await expect(page.locator('.search-panel .results button')).toHaveCount(1);

  await input.press('Enter');
  await expect(page.locator('.panel input[type="text"]').first()).toHaveValue('Согласовать');

  await page.keyboard.press('Escape');
  await expect(input).toHaveCount(0);
});

test('navigates through the minimap', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  const minimap = page.locator('.minimap-canvas');
  await expect(minimap).toBeVisible();

  const viewport = page.locator('.djs-container .viewport');
  const before = await viewport.getAttribute('transform');
  const box = await minimap.boundingBox();
  await page.mouse.click(box!.x + box!.width * 0.85, box!.y + box!.height * 0.2);

  await expect.poll(() => viewport.getAttribute('transform')).not.toBe(before);
});

test('toggles and persists the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');

  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');

  await page.getByRole('button', { name: 'Тёмная тема' }).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');

  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');

  await page.getByRole('button', { name: 'Светлая тема' }).click();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('keeps the diagram readable in the dark theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.getByRole('button', { name: 'Тёмная тема' }).click();

  const colors = await page.evaluate(() => {
    const connection = document.querySelector('[data-element-id="Flow_1"] .djs-visual > path');
    const task = document.querySelector('[data-element-id="Task_1"] .djs-visual > rect');
    const marker = document.querySelector('marker path');
    const label = document.querySelector('.djs-label');
    const read = (element: Element | null, property: 'stroke' | 'fill') =>
      element ? getComputedStyle(element)[property] : null;

    return {
      body: getComputedStyle(document.body).backgroundColor,
      connection: read(connection, 'stroke'),
      marker: read(marker, 'fill'),
      taskFill: read(task, 'fill'),
      taskStroke: read(task, 'stroke'),
      label: read(label, 'fill')
    };
  });

  // Dracula: background, cyan flows/arrowheads, purple task outline, light labels.
  expect(colors.body).toBe('rgb(40, 42, 54)');
  expect(colors.connection).toBe('rgb(139, 233, 253)');
  expect(colors.marker).toBe('rgb(139, 233, 253)');
  expect(colors.taskFill).toBe('rgb(68, 71, 90)');
  expect(colors.taskStroke).toBe('rgb(189, 147, 249)');
  expect(colors.label).toBe('rgb(248, 248, 242)');
});

test('commits the focused property field before Ctrl+S', async ({ page }) => {
  await page.addInitScript(() => {
    const saved: string[] = [];
    (window as unknown as { __saved: string[] }).__saved = saved;
    (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = async () => ({
      name: 'review.bpmn',
      createWritable: async () => ({
        write: async (text: string) => saved.push(text),
        close: async () => undefined
      })
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Task_1"]').click();

  const name = page.locator('.panel input[type="text"]').first();
  await name.fill('Новое имя');
  await page.keyboard.press('Control+s');

  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __saved: string[] }).__saved.at(-1) ?? ''))
    .toContain('Новое имя');
});

test('keeps Tab focus navigation in the toolbar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Task_1"]').click();

  const count = await page.locator('.djs-element').count();
  await page.getByRole('button', { name: 'Сохранить', exact: true }).focus();
  await page.keyboard.press('Tab');

  await expect(page.getByRole('button', { name: 'Экспорт' })).toBeFocused();
  await expect(page.locator('.djs-element')).toHaveCount(count);
});

test('lets the token simulation control diagram colors in the dark theme', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование/ }).click();
  await page.getByRole('button', { name: 'Тёмная тема' }).click();

  await page.locator('[data-element-id="StartEvent_1"]').click();
  await page.getByRole('button', { name: 'Симуляция' }).click();
  await page.locator('.bts-context-pad[title="Запустить событие"]:not(.hidden)').first().click();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const rect = document.querySelector('[data-element-id="Task_1"] .djs-visual > rect');
        return rect ? getComputedStyle(rect).stroke : '';
      })
    )
    .toBe('rgb(248, 248, 242)');
});

test('starts the editor when IndexedDB is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      }
    });
  });

  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'С чего начать?' })).toBeVisible();
  await expect(page.locator('.statusbar')).toContainText('Автосохранение недоступно');
});

test('updates search results incrementally when an element is renamed', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.keyboard.press('Control+f');

  const search = page.locator('.search-panel input');
  await search.fill('Согласовать');
  await expect(page.locator('.search-panel .results button').first()).toContainText('Согласовать');
  await search.press('Enter');

  const name = page.locator('.panel input[type="text"]').first();
  await name.fill('Проверить заявку');
  await name.press('Tab');

  await search.fill('Проверить');
  await expect(page.locator('.search-panel .results button').first()).toContainText('Проверить');

});

test('traps focus in the welcome dialog and closes dialogs with Escape', async ({ page }) => {
  await page.goto('/');
  const welcome = page.locator('.welcome-card');
  await expect(welcome).toBeVisible();

  for (let step = 0; step < 8; step += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.welcome-card')))).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('.welcome')).toHaveCount(0);
  const tour = page.getByRole('dialog', { name: 'Подсказки для новичка' });
  await expect(tour).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tour).toHaveCount(0);
});

test('filters the palette and reveals advanced properties on demand', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  const search = page.getByRole('searchbox', { name: 'Поиск элементов палитры' });
  const taskEntry = page.locator('.djs-palette .entry[data-action="create.task"]');
  const startEntry = page.locator('.djs-palette .entry[data-action="create.start-event"]');
  await search.fill('task');
  await expect(taskEntry).toBeVisible();
  await expect(startEntry).toBeHidden();
  await search.fill('');
  await expect(startEntry).toBeVisible();

  await page.locator('[data-element-id="Task_1"]').click();

  const advanced = page.getByText('Дополнительно');
  const assignee = page.locator('.panel input[placeholder="camunda:assignee"]');
  await expect(advanced).toBeVisible();
  await expect(assignee).toBeHidden();
  await advanced.click();
  await expect(assignee).toBeVisible();
});

test('runs commands from the Ctrl+K palette', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Начать с нуля' }).click();

  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', { name: 'Команды редактора' });
  await expect(dialog).toBeVisible();

  const search = page.getByRole('textbox', { name: 'Поиск команд' });
  await search.fill('Сменить тему');
  await search.press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('expands the inspector only when an element is selected', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await ensureInspectorCollapsed(page);
  await expect(page.getByRole('button', { name: 'Развернуть свойства' })).toBeVisible();
  await expect(page.locator('.panel input[type="text"]')).toHaveCount(0);

  const rail = page.getByRole('button', { name: 'Развернуть свойства' });
  const task = page.locator('[data-element-id="Task_1"]');
  await expect(task).toBeVisible();
  await task.click();
  await expect(page.locator('.panel input[type="text"]').first()).toBeVisible();

  await page.getByRole('button', { name: 'Свернуть свойства' }).click();
  await expect(rail).toBeVisible();
  await page.locator('[data-element-id="Task_2"]').click({ force: true });
  await expect(page.locator('.panel input[type="text"]').first()).toBeVisible();

  await page.locator('.djs-container').click({ position: { x: 700, y: 500 }, force: true });
  await expect(rail).toBeVisible();
});

test('adds the next step with the visible quick-add control', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  const before = await page.locator('.djs-element').count();

  await page.locator('[data-element-id="Task_1"]').click();
  const plus = page.locator('.next-steps .quick-add');
  await expect(plus).toBeVisible();
  await plus.click({ force: true });

  // A shape and its incoming flow are added.
  await expect(page.locator('.djs-element')).toHaveCount(before + 2);
});

test('runs canvas actions from the slash menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Task_1"]').click();
  const before = await page.locator('.djs-element').count();

  await page.keyboard.press('/');
  const menu = page.getByRole('dialog', { name: 'Действия на холсте' });
  await expect(menu).toBeVisible();
  await page.getByRole('textbox', { name: 'Поиск действий на холсте' }).fill('Шлюз');
  await page
    .getByRole('option', { name: /Исключающий шлюз/ })
    .filter({ hasText: 'Создать' })
    .click();

  await expect(menu).toHaveCount(0);
  await expect(page.locator('.panel .badge')).toContainText(/шлюз/i);
});

test('shows template previews and a one-time contextual coach mark', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.template-preview svg')).toHaveCount(2);

  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Gateway_1"]').click();
  const coach = page.getByRole('status').filter({ hasText: 'Развилка' });
  await expect(coach).toBeVisible();
  await coach.getByRole('button', { name: 'Скрыть подсказку' }).click();
  await expect(coach).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Gateway_1"]').click();
  await expect(page.getByRole('status').filter({ hasText: 'Развилка' })).toHaveCount(0);
});

test('uses the shared type scale', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.welcome h2')).toBeVisible();
  const styles = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    const heading = document.querySelector('.welcome h2');
    const headingStyle = heading ? getComputedStyle(heading) : null;
    return {
      size: body.fontSize,
      lineHeight: body.lineHeight,
      family: body.fontFamily,
      headingSize: headingStyle?.fontSize,
      headingWeight: headingStyle?.fontWeight
    };
  });

  expect(styles.size).toBe('13.5px');
  expect(styles.lineHeight).toBe('20px');
  expect(styles.family).toContain('system-ui');
  expect(styles.headingSize).toBe('22px');
  expect(Number(styles.headingWeight)).toBeGreaterThanOrEqual(700);
});

test('suggests BPMN next steps near the selected element', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Task_1"]').click();

  const chip = page.getByRole('button', { name: 'Добавить: Развилка' });
  await expect(chip).toBeVisible();

  const chipsBox = await page.locator('.next-steps').boundingBox();
  const padBox = await page.locator('.djs-context-pad').boundingBox();
  expect(chipsBox && padBox && chipsBox.y + chipsBox.height <= padBox.y).toBe(true);

  await chip.click();
  await expect(page.locator('.panel .badge')).toContainText(/шлюз/i);
});

test('inserts a step into a selected flow and undoes it in one step', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  const before = await page.locator('.djs-element').count();

  await page.locator('[data-element-id="Flow_1"] .djs-hit').click({ force: true });
  await page.getByRole('button', { name: 'Добавить: Вставить шаг' }).click({ force: true });
  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect(page.locator('.djs-element')).toHaveCount(before);
});

test('creates and replaces nodes from Ctrl+K with Russian synonyms', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();
  await page.locator('[data-element-id="Task_1"]').click();

  await page.keyboard.press('Control+k');
  const search = page.getByRole('textbox', { name: 'Поиск команд' });
  await search.fill('юзер таск');
  await page.getByRole('option', { name: /Пользовательская задача/ }).first().click();
  await expect(page.locator('.panel .badge')).toContainText('Пользовательская задача');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await search.fill('шлюз исключающий');
  await page
    .getByRole('option', { name: /Исключающий шлюз/ })
    .filter({ hasText: 'Заменить на' })
    .click();
  await expect(page.locator('.panel .badge')).toContainText(/шлюз/i);
});

test('aligns multiple selected elements', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  await page.locator('[data-element-id="Task_1"]').click();
  await page.locator('[data-element-id="Task_2"]').click({ modifiers: ['Shift'] });
  await page.getByRole('button', { name: 'Выровнять' }).click();
  await page.getByRole('menuitem', { name: 'По верхнему краю' }).click();

  const first = await page.locator('[data-element-id="Task_1"]').boundingBox();
  const second = await page.locator('[data-element-id="Task_2"]').boundingBox();
  expect(Math.abs(first!.y - second!.y)).toBeLessThan(2);
});

test('exports a process description as Markdown', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Поиск команд' }).fill('описание процесса');
  const download = page.waitForEvent('download');
  await page.getByRole('option', { name: /Описание процесса/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.md$/);
});

test('navigates the process structure tree', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Согласование заявки/ }).click();

  await page.getByRole('button', { name: 'Структура' }).click();
  const tree = page.getByRole('navigation', { name: 'Структура процесса' });
  await expect(tree).toBeVisible();
  await tree.getByRole('button', { name: /Согласовать/ }).click();
  await expect(page.locator('.panel input[type="text"]').first()).toHaveValue('Согласовать');
});

test('shows a visual diff of two BPMN files', async ({ page }) => {
  const xml = (extra: string) =>
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D">' +
    '<bpmn:process id="P"><bpmn:startEvent id="S"/>' + extra +
    '<bpmn:endEvent id="E"/></bpmn:process></bpmn:definitions>';

  await page.goto('/');
  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Поиск команд' }).fill('diff');
  await page.getByRole('option', { name: /Визуальный diff/ }).click();

  const dialog = page.getByRole('dialog', { name: 'Визуальный diff диаграмм' });
  await expect(dialog).toBeVisible();
  const inputs = dialog.locator('input[type="file"]');
  await inputs.nth(0).evaluate((input, text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'before.bpmn', { type: 'application/xml' }));
    (input as HTMLInputElement).files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, xml(''));
  await inputs.nth(1).evaluate((input, text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'after.bpmn', { type: 'application/xml' }));
    (input as HTMLInputElement).files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, xml('<bpmn:task id="T" name="Шаг"/>'));
  await dialog.getByRole('button', { name: 'Сравнить' }).click();

  await expect(dialog).toContainText('Добавлено: 1');
  await expect(dialog).toContainText('Шаг');
});
