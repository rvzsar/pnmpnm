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

async function stubOpen(page: Page, xml: string, name: string): Promise<void> {
  await page.addInitScript(
    ({ text, fileName }) => {
      const state = window as unknown as { __picks: number };
      state.__picks = 0;
      Object.defineProperty(window, 'showOpenFilePicker', {
        configurable: true,
        value: async () => {
        state.__picks += 1;
        return [
        {
          name: fileName,
          getFile: async () => new File([text], fileName, { type: 'application/xml' }),
          createWritable: async () => ({
            write: async (value: string) => {
              (window as unknown as { __saved?: string[] }).__saved?.push(value);
            },
            close: async () => undefined
          })
        }
        ];
        }
      });
    },
    { text: xml, fileName: name }
  );
}

test('imports and searches a large diagram within the performance budget', async ({ page }, testInfo) => {
  const xml = buildLargeDiagram(400);
  await stubOpen(page, xml, 'large.bpmn');
  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();

  const importStarted = Date.now();
  await page.getByRole('button', { name: 'Открыть', exact: true }).click();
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
  await stubOpen(page, xml, 'huge.bpmn');
  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();

  page.on('pageerror', (error) => console.log('DIAG pageerror', error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log('DIAG console', msg.text());
  });
  const importStarted = Date.now();
  await page.getByRole('button', { name: 'Открыть', exact: true }).click();
  await page.waitForTimeout(2000);
  console.log('DIAG state', JSON.stringify({
    status: await page.locator('.statusbar').innerText(),
    errors: await page.locator('.canvas-error').allInnerTexts(),
    overview: await page.locator('.overview-canvas').count(),
    canvas: await page.locator('.djs-container').count(),
    note: await page.locator('.canvas-note').count(),
    picks: await page.evaluate(() => (window as unknown as { __picks: number }).__picks)
  }));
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
  await stubOpen(page, xml, 'huge-readonly.bpmn');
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
  await page.goto('/');
  await expect(page.locator('.djs-palette')).toBeVisible();

  await page.getByRole('button', { name: 'Открыть', exact: true }).click();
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
  await name.fill('Изменено');
  await name.press('Tab');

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
