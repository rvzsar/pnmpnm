import { describe, expect, it } from 'vitest';
import { diffOverviews } from './diff';
import type { OverviewData } from './types';

const data = (entries: OverviewData['entries'], shapes: OverviewData['shapes'] = []): OverviewData => ({
  entries, shapes, edges: [], quality: [], bounds: null, size: entries.length + shapes.length
});

const entry = (id: string, name: string) => ({ id, name, type: 'bpmn:Task', documentation: '' });
const shape = (id: string, x: number) => ({
  id: id + '_di', elementId: id, type: 'bpmn:Task', name: '', x, y: 0, width: 100, height: 80
});

describe('diffOverviews', () => {
  it('reports added, removed and changed elements', () => {
    const before = data([entry('A', 'Один'), entry('B', 'Два')], [shape('A', 10), shape('B', 20)]);
    const after = data([entry('A', 'Один'), entry('C', 'Три')], [shape('A', 50), shape('C', 20)]);

    const diff = diffOverviews(before, after);
    expect(diff.added).toBe(1);
    expect(diff.removed).toBe(1);
    expect(diff.changed).toBe(1);
    expect(diff.entries.find((item) => item.id === 'A')?.kind).toBe('changed');
  });
});
