import { describe, expect, it } from 'vitest';
import type { ProcessGraph } from './types';
import { buildSemanticStructure } from './structure';

const graph: ProcessGraph = {
  version: 1,
  rootIds: ['Pool'],
  issues: [],
  edges: [],
  nodes: [
    { id: 'Pool', type: 'bpmn:Participant', kind: 'participant', name: 'Пул', processRef: 'P', laneIds: [], incoming: [], outgoing: [], documentation: '', eventDefinitions: [] },
    { id: 'P', type: 'bpmn:Process', kind: 'process', name: 'Процесс', laneIds: [], incoming: [], outgoing: [], documentation: '', eventDefinitions: [] },
    { id: 'L1', type: 'bpmn:Lane', kind: 'lane', name: 'Отдел', parentId: 'P', laneIds: [], incoming: [], outgoing: [], documentation: '', eventDefinitions: [] },
    { id: 'L2', type: 'bpmn:Lane', kind: 'lane', name: 'Группа', parentId: 'L1', laneIds: [], incoming: [], outgoing: [], documentation: '', eventDefinitions: [] },
    { id: 'Task', type: 'bpmn:Task', kind: 'activity', name: 'Проверить', parentId: 'P', laneIds: ['L1', 'L2'], incoming: [], outgoing: [], documentation: '', eventDefinitions: [] }
  ]
};

describe('buildSemanticStructure', () => {
  it('nests process, lanes and flow nodes, including nested lane membership', () => {
    const tree = buildSemanticStructure(graph);
    expect(tree).toHaveLength(1);
    expect(tree[0].id).toBe('Pool');
    expect(tree[0].children[0].id).toBe('P');
    expect(tree[0].children[0].children[0].id).toBe('L1');
    expect(tree[0].children[0].children[0].children[0].id).toBe('L2');
    expect(tree[0].children[0].children[0].children[0].children[0].id).toBe('Task');
  });
});
