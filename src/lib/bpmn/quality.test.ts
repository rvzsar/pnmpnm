import { describe, expect, it } from 'vitest';
import { checkQuality } from './quality';
import type { ProcessGraph } from '../processGraph/types';

interface MockNode {
  id: string;
  type: string;
  businessObject: { $type: string; id: string; name?: string };
  incoming: Array<{ target: MockNode }>;
  outgoing: Array<{ target: MockNode }>;
}

function node(id: string, type: string, name?: string): MockNode {
  return { id, type, businessObject: { $type: type, id, name }, incoming: [], outgoing: [] };
}

function connect(from: MockNode, to: MockNode): void {
  from.outgoing.push({ target: to });
  to.incoming.push({ target: to });
}

describe('checkQuality', () => {
  it('accepts a simple start → task → end process', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const end = node('End', 'bpmn:EndEvent');
    connect(start, task);
    connect(task, end);

    const checks = checkQuality([start, task, end] as never[]);

    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it('ignores sequence flows when checking connectivity', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const end = node('End', 'bpmn:EndEvent');
    connect(start, task);
    connect(task, end);

    const flow = {
      id: 'Flow_1',
      type: 'bpmn:SequenceFlow',
      businessObject: { $type: 'bpmn:SequenceFlow', id: 'Flow_1' },
      incoming: [],
      outgoing: []
    };

    const checks = checkQuality([start, task, end, flow] as never[]);

    expect(checks.find((check) => check.id === 'connected')?.ok).toBe(true);
  });

  it('ignores labels when checking connectivity', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const end = node('End', 'bpmn:EndEvent');
    connect(start, task);
    connect(task, end);

    const label = {
      id: 'Task_label',
      type: 'label',
      businessObject: { $type: 'bpmn:Task', id: 'Task' },
      incoming: [],
      outgoing: []
    };

    const checks = checkQuality([start, task, end, label] as never[]);

    expect(checks.find((check) => check.id === 'connected')?.ok).toBe(true);
  });

  it('reports disconnected elements and missing events', () => {
    const task = node('Task', 'bpmn:Task');
    const checks = checkQuality([task] as never[]);

    expect(checks.find((check) => check.id === 'start')?.ok).toBe(false);
    expect(checks.find((check) => check.id === 'end')?.ok).toBe(false);
    expect(checks.find((check) => check.id === 'connected')?.ok).toBe(false);
  });

  it('warns when an exclusive split is closed by a parallel join', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const split = node('Split', 'bpmn:ExclusiveGateway', 'Решение?');
    const left = node('Left', 'bpmn:Task');
    const right = node('Right', 'bpmn:Task');
    const join = node('Join', 'bpmn:ParallelGateway');
    const end = node('End', 'bpmn:EndEvent');

    connect(start, split);
    connect(split, left);
    connect(split, right);
    connect(left, join);
    connect(right, join);
    connect(join, end);

    const checks = checkQuality([start, split, left, right, join, end] as never[]);
    const gatewayCheck = checks.find((check) => check.id === 'gateways');

    expect(gatewayCheck?.ok).toBe(false);
    expect(gatewayCheck?.hint).toContain('Решение?');
  });

  it('treats a boundary event with an outgoing flow as connected', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const boundary = node('Boundary', 'bpmn:BoundaryEvent');
    const end = node('End', 'bpmn:EndEvent');
    connect(start, task);
    connect(task, end);
    connect(boundary, end);

    const checks = checkQuality([start, task, boundary, end] as never[]);

    expect(checks.find((check) => check.id === 'connected')?.ok).toBe(true);
  });

  it('points a failed connectivity check at the disconnected element', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const end = node('End', 'bpmn:EndEvent');
    const orphan = node('Orphan', 'bpmn:Task');
    connect(start, task);
    connect(task, end);

    const checks = checkQuality([start, task, end, orphan] as never[]);

    expect(checks.find((check) => check.id === 'connected')?.elementId).toBe('Orphan');
  });

  it('flags unreachable and dead-end elements conservatively', () => {
    const start = node('Start', 'bpmn:StartEvent');
    const task = node('Task', 'bpmn:Task');
    const end = node('End', 'bpmn:EndEvent');
    const orphan = node('Orphan', 'bpmn:Task');
    connect(start, task);
    connect(task, end);

    const checks = checkQuality([start, task, end, orphan] as never[]);
    const reachable = checks.find((check) => check.id === 'reachable');
    const continues = checks.find((check) => check.id === 'continues');

    expect(reachable?.ok).toBe(false);
    expect(reachable?.elementIds).toContain('Orphan');
    expect(continues?.elementIds).toContain('Orphan');
  });

});


describe('checkQuality with semantic process graph', () => {
  it('uses scoped sequence reachability and reports the missing-start fallback', () => {
    const graph: ProcessGraph = {
      version: 1,
      rootIds: ['P'],
      issues: [],
      edges: [],
      nodes: [
        { id: 'P', type: 'bpmn:Process', kind: 'process', name: '', documentation: '', laneIds: [], incoming: [], outgoing: [], eventDefinitions: [] },
        { id: 'Task', type: 'bpmn:Task', kind: 'activity', parentId: 'P', name: '', documentation: '', laneIds: [], incoming: [], outgoing: [], eventDefinitions: [] }
      ]
    };
    const checks = checkQuality([node('Task', 'bpmn:Task')] as never[], graph);
    expect(checks.find((check) => check.id === 'reachable')).toMatchObject({
      ok: true,
      elementIds: [],
      hint: expect.stringContaining('нет стартового события')
    });
    expect(checks.find((check) => check.id === 'continues')).toMatchObject({
      ok: false,
      elementIds: ['Task']
    });
  });
});
