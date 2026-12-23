import { describe, expect, it } from 'vitest';
import { buildIndex } from './index';
import type { ProcessGraph } from './types';

const node = (id: string, parentId?: string) => ({
  id, type: id === 'P' ? 'bpmn:Process' : 'bpmn:Task', kind: id === 'P' ? 'process' as const : 'activity' as const,
  name: '', documentation: '', laneIds: [], incoming: [], outgoing: [], eventDefinitions: [], parentId
});

describe('buildIndex', () => {
  it('caches within one semantic version and rebuilds after the version increments', () => {
    const graph: ProcessGraph = { version: 1, rootIds: ['P'], nodes: [node('P'), node('A', 'P')], edges: [], issues: [] };
    const first = buildIndex(graph);
    expect(buildIndex(graph)).toBe(first);
    graph.nodes.push(node('B', 'P'));
    graph.version += 1;
    const next = buildIndex(graph);
    expect(next).not.toBe(first);
    expect(next.nodeById.has('B')).toBe(true);
  });
});
