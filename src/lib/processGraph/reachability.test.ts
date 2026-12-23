import { describe, expect, it } from 'vitest';
import type { ProcessGraph } from './types';
import { buildIndex } from './index';
import { analyzeReachability } from './reachability';

const graph = (nodes: ProcessGraph['nodes'], edges: ProcessGraph['edges'] = []): ProcessGraph => ({
  version: 1, rootIds: ['P'], nodes, edges, issues: []
});

const node = (id: string, type: string, patch: Partial<ProcessGraph['nodes'][number]> = {}): ProcessGraph['nodes'][number] => ({
  id, type, kind: 'activity', name: '', documentation: '', laneIds: [],
  incoming: [], outgoing: [], eventDefinitions: [], ...patch
});
const edge = (id: string, sourceId: string, targetId: string): ProcessGraph['edges'][number] => ({
  id, type: 'bpmn:SequenceFlow', kind: 'sequence', sourceId, targetId, name: ''
});

describe('analyzeReachability', () => {
  it('does not treat data nodes or catching error events as paths to an end', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F'] }),
      node('Catch', 'bpmn:BoundaryEvent', { parentId: 'P', kind: 'event', attachedToRefId: 'S', eventDefinitions: [{ type: 'bpmn:ErrorEventDefinition' }] }),
      node('D', 'bpmn:DataObjectReference', { parentId: 'P', kind: 'data' })
    ], [edge('F', 'S', 'Catch')]);
    const report = analyzeReachability(buildIndex(g));
    expect(report.noPathToEnd).toEqual(expect.arrayContaining(['S', 'Catch']));
    expect(report.noPathToEnd).not.toContain('D');
  });

  it('handles a process with no start event via implicit roots', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('A', 'bpmn:Task', { parentId: 'P' })
    ]);
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).toEqual([]);
    expect(report.noPathToEnd).toContain('A');
    expect(report.diagnostics.join(' ')).toContain('нет стартового события');
  });

  it('does not pair link events with the same name in different scopes', () => {
    const g = graph(
      [
        node('P', 'bpmn:Process', { kind: 'process' }),
        node('RootStart', 'bpmn:StartEvent', { parentId: 'P', kind: 'event' }),
        node('Sub1', 'bpmn:SubProcess', { parentId: 'P' }),
        node('Sub2', 'bpmn:SubProcess', { parentId: 'P' }),
        node('S1', 'bpmn:StartEvent', { parentId: 'Sub1', kind: 'event' }),
        node('S2', 'bpmn:StartEvent', { parentId: 'Sub2', kind: 'event' }),
        node('Task2', 'bpmn:Task', { parentId: 'Sub2' }),
        node('Throw', 'bpmn:IntermediateThrowEvent', {
          parentId: 'Sub1', kind: 'event',
          eventDefinitions: [{ type: 'bpmn:LinkEventDefinition', name: 'L' }]
        }),
        node('Catch', 'bpmn:IntermediateCatchEvent', {
          parentId: 'Sub2', kind: 'event',
          eventDefinitions: [{ type: 'bpmn:LinkEventDefinition', name: 'L' }]
        })
      ],
      [edge('F1', 'S1', 'Throw'), edge('F2', 'S2', 'Task2')]
    );
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).toContain('Catch');
  });

  it('treats message flow as a transition for forward reachability and path-to-end analysis', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F1'] }),
      node('Send', 'bpmn:Task', { parentId: 'P', outgoing: ['F1'] }),
      node('Q', 'bpmn:Process', { kind: 'process' }),
      node('Catch', 'bpmn:IntermediateCatchEvent', { parentId: 'Q', kind: 'event', incoming: [], outgoing: ['F2'] }),
      node('End', 'bpmn:EndEvent', { parentId: 'Q', kind: 'event', incoming: ['F2'] })
    ], [
      edge('F1', 'S', 'Send'),
      { id: 'M', type: 'bpmn:MessageFlow', kind: 'message', sourceId: 'Send', targetId: 'Catch', name: '' },
      edge('F2', 'Catch', 'End')
    ]);
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).toEqual([]);
    expect(report.noPathToEnd).not.toContain('Send');
  });

  it('lets a message flow trigger an intermediate catch even when it has a sequence input', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F1'] }),
      node('Send', 'bpmn:Task', { parentId: 'P' }),
      node('Q', 'bpmn:Process', { kind: 'process' }),
      node('QStart', 'bpmn:StartEvent', { parentId: 'Q', kind: 'event', outgoing: ['F2'] }),
      node('Catch', 'bpmn:IntermediateCatchEvent', { parentId: 'Q', kind: 'event', outgoing: ['F3'] }),
      node('End', 'bpmn:EndEvent', { parentId: 'Q', kind: 'event' })
    ], [
      edge('F1', 'S', 'Send'), edge('F2', 'QStart', 'Catch'), edge('F3', 'Catch', 'End'),
      { id: 'M', type: 'bpmn:MessageFlow', kind: 'message', sourceId: 'Send', targetId: 'Catch', name: '' }
    ]);
    expect(analyzeReachability(buildIndex(g)).unreachable).toEqual([]);
  });

  it('uses AdHocSubProcess and Transaction as independent scopes', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('AdHoc', 'bpmn:AdHocSubProcess', { kind: 'activity', parentId: 'P' }),
      node('A', 'bpmn:Task', { parentId: 'AdHoc' }),
      node('Txn', 'bpmn:Transaction', { kind: 'activity', parentId: 'P' }),
      node('B', 'bpmn:Task', { parentId: 'Txn' })
    ]);
    const index = buildIndex(g);
    expect(index.scopeOf('A')).toBe('AdHoc');
    expect(index.scopeOf('B')).toBe('Txn');
  });

  it('marks an island cycle unreachable', () => {
    const g = graph(
      [
        node('P', 'bpmn:Process', { kind: 'process' }),
        node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F1'] }),
        node('E', 'bpmn:EndEvent', { parentId: 'P', kind: 'event', incoming: ['F1'] }),
        node('A', 'bpmn:Task', { parentId: 'P', incoming: ['F3'], outgoing: ['F2'] }),
        node('B', 'bpmn:Task', { parentId: 'P', incoming: ['F2'], outgoing: ['F3'] })
      ],
      [edge('F1', 'S', 'E'), edge('F2', 'A', 'B'), edge('F3', 'B', 'A')]
    );
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).toEqual(expect.arrayContaining(['A', 'B']));
    expect(report.unreachable).not.toContain('S');
  });


  it('does not mark a triggered event subprocess unreachable when its own start roots the scope', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F'] }),
      node('Sub', 'bpmn:SubProcess', { parentId: 'P', triggeredByEvent: true, outgoing: [] }),
      node('EventStart', 'bpmn:StartEvent', { parentId: 'Sub', kind: 'event', outgoing: ['EventFlow'] }),
      node('Task', 'bpmn:Task', { parentId: 'Sub' })
    ], [edge('F', 'S', 'Sub'), edge('EventFlow', 'EventStart', 'Task')]);
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).not.toContain('Sub');
    expect(report.unreachable).toEqual([]);
  });

  it('does not flag an event subprocess container as a dead end when its own scope reaches an end', () => {
    const g = graph([
      node('P', 'bpmn:Process', { kind: 'process' }),
      node('MainStart', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['MainFlow'] }),
      node('MainEnd', 'bpmn:EndEvent', { parentId: 'P', kind: 'event' }),
      node('EventSub', 'bpmn:SubProcess', { parentId: 'P', triggeredByEvent: true }),
      node('EventStart', 'bpmn:StartEvent', { parentId: 'EventSub', kind: 'event', outgoing: ['Inner1'] }),
      node('Task', 'bpmn:Task', { parentId: 'EventSub', outgoing: ['Inner2'] }),
      node('EventEnd', 'bpmn:EndEvent', { parentId: 'EventSub', kind: 'event' })
    ], [edge('MainFlow', 'MainStart', 'MainEnd'), edge('Inner1', 'EventStart', 'Task'), edge('Inner2', 'Task', 'EventEnd')]);
    const report = analyzeReachability(buildIndex(g));
    expect(report.unreachable).toEqual([]);
    expect(report.noPathToEnd).toEqual([]);
  });

  it('reaches boundary events from their host task', () => {
    const g = graph(
      [
        node('P', 'bpmn:Process', { kind: 'process' }),
        node('S', 'bpmn:StartEvent', { parentId: 'P', kind: 'event', outgoing: ['F'] }),
      node('T', 'bpmn:Task', { parentId: 'P' }),
        node('B', 'bpmn:BoundaryEvent', { parentId: 'P', kind: 'event', attachedToRefId: 'T' })
      ],
      [edge('F', 'S', 'T')]
    );
    expect(analyzeReachability(buildIndex(g)).unreachable).toEqual([]);
  });
});
