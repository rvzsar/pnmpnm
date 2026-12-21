import { expect, test, type Page } from '@playwright/test';

// Heavy diagrams must not compete for CPU with each other on CI runners.
test.describe.configure({ mode: 'serial' });
test.setTimeout(60000);

function buildLargeDiagram(taskCount: number): string {
  const elements: string[] = [];
  const shapes: string[] = [];
  const flows: string[] = [];
  const edges: string[] = [];
  const total = taskCount;

  const id = (index: number) => (index === 0 ? 'Start' : index === total + 1 ? 'End' : `Task_${index}`);
  const type = (index: number) =>
    index === 0 ? 'startEvent' : index === total + 1 ? 'endEvent' : 'task';
  const bounds = (index: number) => {
    if (index === 0) return { x: 100, y: 100, width: 36, height: 36 };
    if (index === total + 1) return { x: 200 + total * 140, y: 100, width: 36, height: 36 };
    return { x: 200 + (index - 1) * 140, y: 78, width: 100, height: 80 };
  };
  const flowId = (index: number) => `Flow_${index}`;

  for (let index = 0; index <= total + 1; index += 1) {
    const incoming = index > 0 ? `<bpmn:incoming>${flowId(index - 1)}</bpmn:incoming>` : '';
    const outgoing = index <= total ? `<bpmn:outgoing>${flowId(index)}</bpmn:outgoing>` : '';
    const name = type(index) === 'task' ? ` name="Задача ${index}"` : '';
    elements.push(
      `<bpmn:${type(index)} id="${id(index)}"${name}>${incoming}${outgoing}</bpmn:${type(index)}>`
    );
    const box = bounds(index);
    shapes.push(
      `<bpmndi:BPMNShape id="${id(index)}_di" bpmnElement="${id(index)}"><dc:Bounds x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"/></bpmndi:BPMNShape>`
    );
  }

  for (let index = 0; index <= total; index += 1) {
    const source = bounds(index);
    const target = bounds(index + 1);
    flows.push(
      `<bpmn:sequenceFlow id="${flowId(index)}" sourceRef="${id(index)}" targetRef="${id(index + 1)}"/>`
    );
    edges.push(
      `<bpmndi:BPMNEdge id="${flowId(index)}_di" bpmnElement="${flowId(index)}"><di:waypoint x="${source.x + source.width}" y="${source.y + source.height / 2}"/><di:waypoint x="${target.x}" y="${target.y + target.height / 2}"/></bpmndi:BPMNEdge>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_Large" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_Large" isExecutable="false">
    ${elements.join('\n    ')}
    ${flows.join('\n    ')}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_Large">
    <bpmndi:BPMNPlane id="Plane_Large" bpmnElement="Process_Large">
      ${shapes.join('\n      ')}
      ${edges.join('\n      ')}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;
}

async function writeAutosave(page: Page, xml: string, name: string): Promise<void> {
  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();
  await page.evaluate(
    async ({ text, fileName }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('bpm-editor', 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('documents')) {
            request.result.createObjectStore('documents');
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const transaction = db.transaction('documents', 'readwrite');
      transaction.objectStore('documents').put(
        { xml: text, name: fileName, updatedAt: Date.now() },
        'current'
      );
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      db.close();
    },
    { text: xml, fileName: name }
  );
}

async function loadViaAutosave(page: Page, xml: string, name: string): Promise<void> {
  await writeAutosave(page, xml, name);
  await page.reload();
}

test('imports and searches a large diagram within the performance budget', async ({ page }, testInfo) => {
  const xml = buildLargeDiagram(400);
  const importStarted = Date.now();
  await loadViaAutosave(page, xml, 'large.bpmn');
  await expect(page.locator('[data-element-id="End"]')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.statusbar')).toContainText('803 элемента');
  const importMs = Date.now() - importStarted;

  await page.keyboard.press('Control+f');
  const searchStarted = Date.now();
  const input = page.locator('.search-panel input');
  await expect(input).toBeVisible({ timeout: 5000 });
  await input.fill('Task_399');
  await expect(page.locator('.search-panel .results button').first()).toBeVisible({ timeout: 5000 });
  const searchMs = Date.now() - searchStarted;

  testInfo.annotations.push({ type: 'import-ms', description: String(importMs) });
  testInfo.annotations.push({ type: 'search-ms', description: String(searchMs) });
  console.log(`[perf] 803 elements: import ${importMs} ms, search ${searchMs} ms`);
  expect(importMs).toBeLessThan(20000);
  expect(searchMs).toBeLessThan(5000);
});

test('imports a large diagram through the parse worker', async ({ page }, testInfo) => {
  let workerRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes('parseWorker')) workerRequests += 1;
  });
  const xml = buildLargeDiagram(1000);
  const importStarted = Date.now();
  await loadViaAutosave(page, xml, 'huge.bpmn');
  await expect(page.locator('[data-element-id="End"]')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.statusbar')).toContainText('2003 элемента');
  const importMs = Date.now() - importStarted;

  testInfo.annotations.push({ type: 'worker-import-ms', description: String(importMs) });
  console.log(`[perf] 2003 elements: import ${importMs} ms`);
  expect(importMs).toBeLessThan(15000);
  expect(workerRequests).toBeGreaterThan(0);

  // The overview hides labels until they become readable again.
  await expect(page.locator('.canvas-host')).toHaveClass(/labels-hidden/);
  await expect(page.locator('.djs-label').first()).toBeHidden();

  const zoomIn = page.getByRole('button', { name: 'Увеличить масштаб' });
  for (let step = 0; step < 26; step += 1) await zoomIn.click();
  await expect(page.locator('.canvas-host')).not.toHaveClass(/labels-hidden/);
  await expect(page.locator('.djs-label').first()).toBeVisible();
});

test('opens a very large diagram read-only and allows an explicit override', async ({ page }) => {
  const xml = buildLargeDiagram(5001);
  await page.addInitScript(() => {
    const saved: string[] = [];
    (window as unknown as { __saved: string[] }).__saved = saved;
    Object.defineProperty(window, 'showSaveFilePicker', { configurable: true, value: async () => ({
      name: 'readonly.bpmn',
      createWritable: async () => ({
        write: async (text: string) => saved.push(text),
        close: async () => undefined
      })
    }) });
  });
  await loadViaAutosave(page, xml, 'huge-readonly.bpmn');
  await expect(page.locator('.read-only-note')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.statusbar')).toContainText('10005 элементов');
  await expect(page.locator('.djs-palette')).toBeHidden();
  await expect(page.locator('.overview-canvas')).toBeVisible();
  await expect(page.locator('.canvas-host')).toBeHidden();

  const zoomLabel = page.locator('.statusbar span', { hasText: /%/ }).first();
  const before = await zoomLabel.innerText();
  const zoomIn = page.getByRole('button', { name: 'Увеличить масштаб' });
  for (let step = 0; step < 5; step += 1) await zoomIn.click();
  await expect(zoomLabel).not.toHaveText(before);

  // Export works from the overview without importing the diagram into SVG DOM.
  const pngDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Экспорт' }).click();
  await page.getByRole('menuitem', { name: /PNG/ }).click();
  expect((await pngDownload).suggestedFilename()).toMatch(/\.png$/);

  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Экспорт' }).click();
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  expect((await svgDownload).suggestedFilename()).toMatch(/\.svg$/);

  // A property edit must not reach the model while read-only.
  await page.keyboard.press('Control+f');
  const search = page.locator('.search-panel input');
  await search.fill('Task_1');
  await search.press('Enter');
  await page.keyboard.press('Escape');
  const name = page.locator('.panel input[type="text"]').first();
  await expect(name).toHaveValue('Задача 1');
  expect(await page.locator('.panel-body').getAttribute('inert')).not.toBeNull();
  await expect(page.locator('.statusbar')).toContainText('Быстрый просмотр');

  // The saved XML must still contain the original name.
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __saved: string[] }).__saved.length))
    .toBeGreaterThan(0);
  const savedXml = await page.evaluate(
    () => (window as unknown as { __saved: string[] }).__saved[0]
  );
  expect(savedXml).not.toContain('Изменено');
  expect(savedXml).toContain('Задача 1');

  await page.getByRole('button', { name: 'Разрешить редактирование' }).click();
  await expect(page.locator('.read-only-note')).toHaveCount(0);
  await expect(page.locator('.djs-palette')).toBeVisible();
});

test('offers an explicit choice for a recovered autosave', async ({ page }) => {
  await loadViaAutosave(page, buildLargeDiagram(10), 'recover.bpmn');
  await expect(page.locator('.recovery')).toBeVisible();
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(page.locator('.recovery')).toHaveCount(0);
  await expect(page.locator('.welcome')).toBeVisible();
});

test('shows progress while importing a large diagram', async ({ page }) => {
  await writeAutosave(page, buildLargeDiagram(1000), 'progress.bpmn');
  await page.reload();
  const progress = page.locator('.import-progress');
  await expect(progress).toBeVisible({ timeout: 5000 });
  await expect(progress).toContainText('Разбор XML');
  await expect(progress).toHaveCount(0, { timeout: 30000 });
});

test('opens a diagram dropped onto the canvas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();
  await page.evaluate((text) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'dropped.bpmn', { type: 'application/xml' }));
    document
      .querySelector('.canvas-wrap')!
      .dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
  }, buildLargeDiagram(2));
  await expect(page.locator('.statusbar')).toContainText('dropped.bpmn');
});

test('reopens a recent diagram from the welcome screen', async ({ page }) => {
  await writeAutosave(page, buildLargeDiagram(10), 'recent.bpmn');
  await page.reload();
  await page.getByRole('button', { name: 'Создать', exact: true }).click();
  const recent = page.locator('.recent-item', { hasText: 'recent.bpmn' });
  await expect(recent).toBeVisible();
  await recent.click();
  await expect(page.locator('.statusbar')).toContainText('recent.bpmn');
});

test('restores a diagram from the version history', async ({ page }) => {
  await writeAutosave(page, buildLargeDiagram(10), 'latest.bpmn');
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('bpm-editor', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const store = db.transaction('documents', 'readwrite').objectStore('documents');
    store.put(
      { xml: '<definitions/>', name: 'older.bpmn', updatedAt: Date.now() - 60000 },
      'snapshot:1'
    );
    await new Promise<void>((resolve) => {
      store.transaction.oncomplete = () => resolve();
    });
    db.close();
  });
  await page.reload();

  await page.getByRole('button', { name: 'История' }).click();
  const dialog = page.getByRole('dialog', { name: 'История версий' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('older.bpmn');
  await expect(dialog).toContainText(/Первая сохранённая версия|Добавлено элементов|Переименовано/);
  await dialog.locator('li button', { hasText: 'older.bpmn' }).click();
  await expect(page.locator('.statusbar')).toContainText('older.bpmn');
});

test('renames and deletes a local diagram', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await writeAutosave(page, buildLargeDiagram(10), 'old.bpmn');
  await page.reload();

  await page.getByRole('button', { name: 'old.bpmn' }).click();
  const input = page.getByRole('textbox', { name: 'Имя диаграммы' });
  await input.fill('new.bpmn');
  await input.press('Enter');
  await expect(page.locator('.statusbar')).toContainText('new.bpmn');

  await page.keyboard.press('Control+k');
  await page.getByRole('textbox', { name: 'Поиск команд' }).fill('Удалить диаграмму');
  await page.getByRole('option', { name: /Удалить диаграмму/ }).click();
  await expect(page.locator('.statusbar')).toContainText('process.bpmn');
});

test('marks disconnected elements on the canvas', async ({ page }) => {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="D">',
    '<bpmn:process id="P"><bpmn:startEvent id="S"/><bpmn:task id="T"/><bpmn:endEvent id="E"/></bpmn:process>',
    '<bpmndi:BPMNDiagram id="B"><bpmndi:BPMNPlane id="Sub_plane" bpmnElement="Sub">' +
    '<bpmndi:BPMNShape id="Inner_di" bpmnElement="Inner"><dc:Bounds x="220" y="100" width="100" height="80"/></bpmndi:BPMNShape>' +
    '</bpmndi:BPMNPlane>' +
    '<bpmndi:BPMNPlane id="BP" bpmnElement="P">',
    '<bpmndi:BPMNShape id="S_di" bpmnElement="S"><dc:Bounds x="80" y="100" width="36" height="36"/></bpmndi:BPMNShape>',
    '<bpmndi:BPMNShape id="Sub_di" bpmnElement="Sub"><dc:Bounds x="180" y="78" width="120" height="80"/></bpmndi:BPMNShape>',
    '<bpmndi:BPMNShape id="E_di" bpmnElement="E"><dc:Bounds x="360" y="100" width="36" height="36"/></bpmndi:BPMNShape>',
    '</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>'
  ].join('\n');
  await writeAutosave(page, xml, 'quality.bpmn');
  await page.reload();

  const badge = page.locator('.quality-badge');
  expect(await badge.count()).toBeGreaterThanOrEqual(2);
  await badge.first().click();
  await expect(page.locator('.panel .badge')).toContainText(/Начальное событие|Задача|Конечное событие/);
});

test('offers to enter a subprocess instead of faking child creation', async ({ page }) => {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="D">',
    '<bpmn:process id="P"><bpmn:startEvent id="S"/><bpmn:subProcess id="Sub" name="Подпроцесс"/><bpmn:endEvent id="E"/></bpmn:process>',
    '<bpmndi:BPMNDiagram id="B"><bpmndi:BPMNPlane id="BP" bpmnElement="P">',
    '<bpmndi:BPMNShape id="S_di" bpmnElement="S"><dc:Bounds x="80" y="100" width="36" height="36"/></bpmndi:BPMNShape>',
    '<bpmndi:BPMNShape id="Sub_di" bpmnElement="Sub"><dc:Bounds x="180" y="78" width="120" height="80"/></bpmndi:BPMNShape>',
    '<bpmndi:BPMNShape id="E_di" bpmnElement="E"><dc:Bounds x="360" y="100" width="36" height="36"/></bpmndi:BPMNShape>',
    '</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>'
  ].join('\n');
  await writeAutosave(page, xml, 'subprocess-chips.bpmn');
  await page.reload();

  await page.locator('[data-element-id="Sub"]').click();
  const open = page.getByRole('button', { name: 'Добавить: Открыть' });
  await expect(open).toBeVisible();
  await open.click({ force: true });
  await expect(page.locator('.canvas-error')).toHaveCount(0);
});
