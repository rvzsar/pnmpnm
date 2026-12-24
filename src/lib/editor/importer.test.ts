import { describe, expect, it } from 'vitest';
import { openXml } from './importer';

const hooks = (overrides: Partial<Parameters<typeof openXml>[1]> = {}) => ({
  parse: async () => ({ nodes: [], root: 'Definitions' }),
  importGraph: async () => undefined,
  importXML: async () => undefined,
  enterOverview: () => undefined,
  setProgress: () => undefined,
  nextFrame: async () => undefined,
  ...overrides
});

describe('openXml', () => {
  it('keeps progress visible briefly on the fast parsed import path', async () => {
    const progress: Array<{ stage: string; percent: number } | null> = [];
    const startedAt = Date.now();

    await openXml('x'.repeat(100_001), hooks({
      setProgress: (value) => progress.push(value)
    }));

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(550);
    expect(progress[0]).toEqual({ stage: 'Разбор XML', percent: 10 });
    expect(progress).toContainEqual({ stage: 'Построение вида', percent: 55 });
    expect(progress.at(-1)).toBeNull();
  });
});
