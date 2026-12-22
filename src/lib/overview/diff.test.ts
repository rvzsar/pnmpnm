import { describe, expect, it } from 'vitest';
import { diffOverviews } from './diff';
import type { OverviewData } from './types';

const data = (
  entries: OverviewData['entries'],
  shapes: OverviewData['shapes'] = [],
  edges: OverviewData['edges'] = []
): OverviewData => ({
  entries, shapes, edges, quality: [], bounds: null, size: entries.length + shapes.length
});

const entry = (
  id: string,
  patch: Partial<OverviewData['entries'][number]> = {}
): OverviewData['entries'][number] => ({
  id, name: 'Задача', type: 'bpmn:Task', documentation: '', ...patch
});

const shape = (
  id: string,
  x: number,
  y = 0,
  patch: Partial<OverviewData['shapes'][number]> = {}
): OverviewData['shapes'][number] => ({
  id: id + '_di', elementId: id, type: 'bpmn:Task', name: '', x, y, width: 100, height: 80, ...patch
});

const edge = (
  id: string,
  sourceId: string,
  targetId: string,
  x = 0
): OverviewData['edges'][number] => ({
  id: id + '_di', elementId: id, type: 'bpmn:SequenceFlow', sourceId, targetId,
  points: [{ x, y: 0 }, { x: x + 50, y: 0 }]
});

describe('diffOverviews', () => {
  it('is empty for a version compared with itself', () => {
    const diagram = data(
      [entry('A'), entry('B')],
      [shape('A', 10), shape('B', 20)],
      [edge('F', 'A', 'B')]
    );
    expect(diffOverviews(diagram, diagram).entries).toEqual([]);
  });

  it('reports exactly one semantic change for a rename without movement', () => {
    const before = data([entry('A', { name: 'Старое' })], [shape('A', 10)]);
    const after = data([entry('A', { name: 'Новое' })], [shape('A', 10)]);
    const diff = diffOverviews(before, after);
    expect(diff.changed).toBe(1);
    expect(diff.moved).toBe(0);
    expect(diff.entries[0].semantic).toBe(true);
  });

  it('treats a parent shift with children as one relative move', () => {
    const before = data(
      [entry('Sub', { type: 'bpmn:SubProcess' }), entry('Child')],
      [shape('Sub', 100, 100, { width: 300, height: 200 }), shape('Child', 140, 140, { parentId: 'Sub' })]
    );
    const after = data(
      [entry('Sub', { type: 'bpmn:SubProcess' }), entry('Child')],
      [shape('Sub', 140, 100, { width: 300, height: 200 }), shape('Child', 180, 140, { parentId: 'Sub' })]
    );
    const diff = diffOverviews(before, after);
    expect(diff.changed).toBe(0);
    expect(diff.moved).toBe(1);
    expect(diff.entries.find((item) => item.id === 'Sub')?.dx).toBe(40);
    expect(diff.entries.find((item) => item.id === 'Child')).toBeUndefined();
    expect(diff.moveGroups[0]).toMatchObject({ dx: 40, dy: 0, count: 1 });
  });

  it('aggregates a uniform multi-element shift', () => {
    const before = data([entry('A'), entry('B')], [shape('A', 10), shape('B', 30)]);
    const after = data([entry('A'), entry('B')], [shape('A', 50), shape('B', 70)]);
    const diff = diffOverviews(before, after);
    expect(diff.moveGroups[0]).toMatchObject({ dx: 40, dy: 0, count: 2 });
  });

  it('keeps semantic flags even when layout also changed', () => {
    const before = data([entry('A', { name: 'Старое' })], [shape('A', 10)]);
    const after = data([entry('A', { name: 'Новое' })], [shape('A', 50)]);
    const diff = diffOverviews(before, after);
    expect(diff.entries[0]).toMatchObject({ semantic: true, moved: true });
  });

  it('applies a 1 px tolerance and ignores waypoint-only cascades', () => {
    const before = data([entry('A'), entry('F', { type: 'bpmn:SequenceFlow' })], [shape('A', 10.2)], [edge('F', 'A', 'B', 0)]);
    const after = data([entry('A'), entry('F', { type: 'bpmn:SequenceFlow' })], [shape('A', 10.7)], [edge('F', 'A', 'B', 40)]);
    expect(diffOverviews(before, after).entries).toEqual([]);
  });

  it('treats parent change as semantic and resize as layout', () => {
    const before = data([entry('A', { parentId: 'P' })], [shape('A', 10, 0, { parentId: 'P' })]);
    const resized = data([entry('A', { parentId: 'P' })], [shape('A', 10, 0, { width: 140, parentId: 'P' })]);
    const reparented = data([entry('A', { parentId: 'Lane' })], [shape('A', 10, 0, { parentId: 'Lane' })]);
    expect(diffOverviews(before, resized).resized).toBe(1);
    expect(diffOverviews(before, reparented).changed).toBe(1);
  });
});
