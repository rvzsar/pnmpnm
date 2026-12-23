import { describe, expect, it } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';
import { serializeModdleGraph } from '../bpmn/moddleGraph';
import { buildProcessGraph } from './build';
import { buildIndex } from './index';
import { analyzeSese } from './sese';
import type { ProcessEdge, ProcessNode } from './types';

const node = (id: string, patch: Partial<ProcessNode> = {}): ProcessNode => ({
  id, type: 'bpmn:Task', kind: 'activity', parentId: 'P', name: '', documentation: '',
  laneIds: [], incoming: [], outgoing: [], eventDefinitions: [], ...patch
});
const process = (id: string) => node(id, { type: 'bpmn:Process', kind: 'process', parentId: undefined });
const edge = (id: string, sourceId: string, targetId: string, kind: ProcessEdge['kind'] = 'sequence'): ProcessEdge => ({
  id, sourceId, targetId, kind, name: '', type: {
    sequence: 'bpmn:SequenceFlow', message: 'bpmn:MessageFlow',
    association: 'bpmn:Association', dataAssociation: 'bpmn:DataAssociation'
  }[kind]
});
const boundary = (id: string, host: string, parentId = 'P') => node(id, {
  type: 'bpmn:BoundaryEvent', kind: 'event', attachedToRefId: host, parentId
});
const subprocess = (id: string, parentId = 'P', triggeredByEvent = false) => node(id, {
  type: 'bpmn:SubProcess', parentId, triggeredByEvent
});

function index(nodes: ProcessNode[], edges: ProcessEdge[] = []) {
  const flows = edges.filter(({ kind }) => kind === 'sequence');
  return buildIndex({
    version: 1, rootIds: ['P'], issues: [], edges,
    nodes: [process('P'), ...nodes.map((member) => ({
      ...member,
      incoming: flows.filter(({ targetId }) => targetId === member.id).map(({ id }) => id),
      outgoing: flows.filter(({ sourceId }) => sourceId === member.id).map(({ id }) => id)
    }))]
  });
}

const line = () => index([node('A'), node('B'), node('C')], [edge('AB', 'A', 'B'), edge('BC', 'B', 'C')]);

async function xmlIndex(content: string) {
  const xml = `<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D" targetNamespace="urn:sese-test">${content}</bpmn:definitions>`;
  const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
  expect(warnings).toEqual([]);
  return buildIndex(buildProcessGraph(serializeModdleGraph(rootElement), 1, xml));
}

const reason = (code: string, fields = {}) => expect.objectContaining({ code, message: expect.any(String), ...fields });

describe('analyzeSese', () => {
  it('accepts a single task with exactly one entry and exit, even with repeated ids', () => {
    expect(analyzeSese(line(), ['B', 'B'])).toEqual({ ok: true, reasons: [], warnings: [], entryEdgeId: 'AB', exitEdgeId: 'BC' });
  });

  it('rejects empty and unknown selections', () => {
    expect(analyzeSese(line(), []).reasons).toEqual([reason('EMPTY_REGION')]);
    expect(analyzeSese(line(), ['B', 'Missing']).reasons).toEqual([reason('UNKNOWN_NODE', { nodeId: 'Missing' })]);
  });

  it.each([
    ['bpmn:Participant', 'participant'], ['bpmn:Lane', 'lane'], ['bpmn:Process', 'process'],
    ['bpmn:DataObjectReference', 'data'], ['bpmn:TextAnnotation', 'annotation'],
    ['bpmn:TimerEventDefinition', 'event']
  ] as const)('rejects selection of non-flow node %s', (type, kind) => {
    const graph = index([node('In'), node('Selected', { type, kind }), node('Out')], [edge('IN', 'In', 'Selected'), edge('OUT', 'Selected', 'Out')]);
    expect(analyzeSese(graph, ['Selected']).reasons).toContainEqual(reason('NON_FLOW_NODE', { nodeId: 'Selected' }));
  });

  it.each(['bpmn:StartEvent', 'bpmn:EndEvent'])('rejects an explicitly selected %s', (type) => {
    const graph = index([node('Special', { type, kind: 'event' })]);
    expect(analyzeSese(graph, ['Special']).reasons).toContainEqual(reason('START_OR_END', { nodeId: 'Special' }));
  });

  it('rejects sparse A, C in A → B → C even though the cut has one entry and one exit', () => {
    const report = analyzeSese(line(), ['A', 'C']);
    expect(report).toMatchObject({ ok: false, entryEdgeId: 'BC', exitEdgeId: 'AB' });
    expect(report.reasons).toEqual([reason('DISCONNECTED', { nodeId: 'C' })]);
  });

  it.each([
    ['A', 'MULTIPLE_ENTRIES'], ['C', 'MULTIPLE_EXITS']
  ])('rejects boundary counts of zero for selection %s', (id, code) => {
    expect(analyzeSese(line(), [id]).reasons).toEqual([reason(code, { edgeIds: [] })]);
  });

  it('counts parallel incoming and outgoing edges individually', () => {
    const graph = index([node('A'), node('B'), node('C')], [
      edge('In1', 'A', 'B'), edge('In2', 'A', 'B'), edge('Out1', 'B', 'C'), edge('Out2', 'B', 'C')
    ]);
    expect(analyzeSese(graph, ['B'])).toMatchObject({
      ok: false, entryEdgeId: undefined, exitEdgeId: undefined,
      reasons: [reason('MULTIPLE_ENTRIES', { edgeIds: ['In1', 'In2'] }), reason('MULTIPLE_EXITS', { edgeIds: ['Out1', 'Out2'] })]
    });
  });

  it('rejects nodes selected from separate process pools', async () => {
    const graph = await xmlIndex(`
      <bpmn:collaboration id="Collab"><bpmn:participant id="Pool1" processRef="P"/><bpmn:participant id="Pool2" processRef="Q"/></bpmn:collaboration>
      <bpmn:process id="P"><bpmn:task id="A"/></bpmn:process><bpmn:process id="Q"><bpmn:task id="B"/></bpmn:process>`);
    expect(analyzeSese(graph, ['A', 'B']).reasons).toContainEqual(reason('MULTIPLE_SCOPES'));
  });

  it('rejects explicitly selected nodes with different semantic parents inside one pool', () => {
    const graph = index([node('Outside'), subprocess('Sub'), node('Child', { parentId: 'Sub' })]);
    expect(analyzeSese(graph, ['Outside', 'Child']).reasons).toContainEqual(reason('MULTIPLE_SCOPES'));
  });

  it('reports a selected boundary whose attached host is missing', () => {
    const graph = index([boundary('Boundary', 'Ghost')]);
    expect(analyzeSese(graph, ['Boundary']).reasons).toContainEqual(
      reason('BOUNDARY_HOST_MISSING', { nodeId: 'Boundary', relatedId: 'Ghost' })
    );
  });

  it('checks both sides of boundary closure and connects the included boundary to its host', () => {
    const graph = index([node('In'), node('Host'), boundary('Boundary', 'Host'), node('Out')], [
      edge('IN', 'In', 'Host'), edge('OUT', 'Host', 'Out')
    ]);
    const missing = reason('BOUNDARY_HOST_MISSING', { nodeId: 'Boundary', relatedId: 'Host' });
    expect(analyzeSese(graph, ['Host']).reasons).toEqual([missing]);
    expect(analyzeSese(graph, ['Boundary']).reasons).toContainEqual(missing);
    expect(analyzeSese(graph, ['Host', 'Boundary'])).toMatchObject({ ok: true, reasons: [] });
  });

  it('counts an included boundary event flow to the outside as a second exit', () => {
    const graph = index([node('In'), node('Host'), boundary('Boundary', 'Host'), node('Out')], [
      edge('IN', 'In', 'Host'), edge('OUT', 'Host', 'Out'), edge('HandlerFlow', 'Boundary', 'Out')
    ]);
    expect(analyzeSese(graph, ['Host', 'Boundary']).reasons).toEqual([
      reason('MULTIPLE_EXITS', { edgeIds: ['OUT', 'HandlerFlow'] })
    ]);
  });

  it('allows different lanes of one process and warns only about the selected gateway default exit', async () => {
    const graph = await xmlIndex(`<bpmn:process id="P">
      <bpmn:laneSet><bpmn:lane id="L1"><bpmn:flowNodeRef>A</bpmn:flowNodeRef></bpmn:lane>
        <bpmn:lane id="L2"><bpmn:flowNodeRef>G</bpmn:flowNodeRef></bpmn:lane></bpmn:laneSet>
      <bpmn:startEvent id="In"/><bpmn:task id="A"/><bpmn:exclusiveGateway id="G" default="OUT"/><bpmn:endEvent id="Out"/>
      <bpmn:sequenceFlow id="IN" sourceRef="In" targetRef="A"/>
      <bpmn:sequenceFlow id="Body" sourceRef="A" targetRef="G"/>
      <bpmn:sequenceFlow id="OUT" sourceRef="G" targetRef="Out"/>
    </bpmn:process>`);
    expect(graph.lanePathOf('A')).toEqual(['L1']);
    expect(graph.lanePathOf('G')).toEqual(['L2']);
    expect(analyzeSese(graph, ['A', 'G'])).toEqual({
      ok: true, reasons: [], entryEdgeId: 'IN', exitEdgeId: 'OUT',
      warnings: [reason('DEFAULT_EXIT_FLOW', { nodeId: 'G', edgeIds: ['OUT'] })]
    });
    expect(analyzeSese(graph, ['A']).warnings).toEqual([]);
  });

  it('treats a nested subprocess and its contents, including start/end and boundary events, as already enclosed', async () => {
    const graph = await xmlIndex(`<bpmn:process id="P">
      <bpmn:task id="In"/><bpmn:task id="Out"/>
      <bpmn:subProcess id="Sub"><bpmn:subProcess id="Inner">
        <bpmn:startEvent id="Start"/><bpmn:task id="Host"/><bpmn:endEvent id="End"/>
        <bpmn:boundaryEvent id="Boundary" attachedToRef="Host"><bpmn:timerEventDefinition/></bpmn:boundaryEvent>
        <bpmn:sequenceFlow id="ToHost" sourceRef="Start" targetRef="Host"/>
        <bpmn:sequenceFlow id="ToEnd" sourceRef="Host" targetRef="End"/>
        <bpmn:textAnnotation id="Note"><bpmn:text>Internal</bpmn:text></bpmn:textAnnotation>
        <bpmn:association id="InternalRef" sourceRef="Host" targetRef="Note"/>
      </bpmn:subProcess></bpmn:subProcess>
      <bpmn:sequenceFlow id="IN" sourceRef="In" targetRef="Sub"/>
      <bpmn:sequenceFlow id="OUT" sourceRef="Sub" targetRef="Out"/>
    </bpmn:process>`);
    expect(analyzeSese(graph, ['Sub'])).toMatchObject({ ok: true, reasons: [], entryEdgeId: 'IN', exitEdgeId: 'OUT' });
    expect(analyzeSese(graph, ['Host']).reasons).toContainEqual(reason('BOUNDARY_HOST_MISSING', { nodeId: 'Boundary', relatedId: 'Host' }));
  });

  it('checks every matching link throw, ignoring same-named links in a different scope', async () => {
    const graph = await xmlIndex(`<bpmn:process id="P">
      <bpmn:task id="In"/><bpmn:task id="Out"/>
      <bpmn:intermediateThrowEvent id="Throw1"><bpmn:linkEventDefinition name="L"/></bpmn:intermediateThrowEvent>
      <bpmn:intermediateThrowEvent id="Throw2"><bpmn:linkEventDefinition name="L"/></bpmn:intermediateThrowEvent>
      <bpmn:intermediateCatchEvent id="Catch"><bpmn:linkEventDefinition name="L"/></bpmn:intermediateCatchEvent>
      <bpmn:subProcess id="Different"><bpmn:intermediateThrowEvent id="OtherThrow"><bpmn:linkEventDefinition name="L"/></bpmn:intermediateThrowEvent></bpmn:subProcess>
      <bpmn:sequenceFlow id="IN" sourceRef="In" targetRef="Throw1"/>
      <bpmn:sequenceFlow id="Between1" sourceRef="Throw1" targetRef="Throw2"/>
      <bpmn:sequenceFlow id="Between2" sourceRef="Throw2" targetRef="Catch"/>
      <bpmn:sequenceFlow id="OUT" sourceRef="Catch" targetRef="Out"/>
    </bpmn:process>`);
    const partial = analyzeSese(graph, ['Throw1', 'Catch']);
    expect(partial.reasons).toEqual(expect.arrayContaining([
      reason('CROSS_SCOPE_LINK', { nodeId: 'Catch', relatedId: 'Throw2' }),
      reason('CROSS_SCOPE_LINK', { nodeId: 'Throw1', relatedId: 'Throw2' })
    ]));
    expect(analyzeSese(graph, ['Throw1', 'Throw2', 'Catch'])).toMatchObject({ ok: true, reasons: [] });
    expect(analyzeSese(graph, ['Throw1']).reasons).toContainEqual(reason('CROSS_SCOPE_LINK', { nodeId: 'Throw1', relatedId: 'Catch' }));
  });

  it.each(['message', 'association', 'dataAssociation'] as const)('rejects a crossing %s whose endpoint is a nested descendant', (kind) => {
    const graph = index([
      node('In'), subprocess('Sub'), subprocess('Inner', 'Sub'), node('Child', { parentId: 'Inner' }), node('Out')
    ], [edge('IN', 'In', 'Sub'), edge('OUT', 'Sub', 'Out'), edge('Cross', 'Out', 'Child', kind)]);
    expect(analyzeSese(graph, ['Sub']).reasons).toEqual([
      reason('CROSS_BOUNDARY_REFERENCE', { nodeId: 'Child', relatedId: 'Out', edgeIds: ['Cross'] })
    ]);
  });

  it('rejects compensation associations and activityRef crossing from a nested event subprocess', async () => {
    const graph = await xmlIndex(`<bpmn:process id="P">
      <bpmn:task id="In"/><bpmn:task id="Out" isForCompensation="true"/>
      <bpmn:subProcess id="Sub">
        <bpmn:subProcess id="EventSub" triggeredByEvent="true">
          <bpmn:startEvent id="Start"><bpmn:compensateEventDefinition/></bpmn:startEvent>
          <bpmn:task id="Host"/>
          <bpmn:boundaryEvent id="Boundary" attachedToRef="Host"><bpmn:compensateEventDefinition/></bpmn:boundaryEvent>
          <bpmn:intermediateThrowEvent id="Compensate"><bpmn:compensateEventDefinition activityRef="Out"/></bpmn:intermediateThrowEvent>
          <bpmn:association id="HandlerRef" sourceRef="Boundary" targetRef="Out"/>
        </bpmn:subProcess>
      </bpmn:subProcess>
      <bpmn:sequenceFlow id="IN" sourceRef="In" targetRef="Sub"/>
      <bpmn:sequenceFlow id="OUT" sourceRef="Sub" targetRef="Out"/>
    </bpmn:process>`);
    expect(graph.nodeById.get('EventSub')).toMatchObject({ type: 'bpmn:SubProcess', triggeredByEvent: true });
    const report = analyzeSese(graph, ['Sub']);
    expect(report.ok).toBe(false);
    expect(report.reasons).toHaveLength(2);
    expect(report.reasons).toEqual(expect.arrayContaining([
      reason('EVENT_SUBPROCESS_REFERENCE', { nodeId: 'Boundary', relatedId: 'Out', edgeIds: ['HandlerRef'] }),
      reason('EVENT_SUBPROCESS_REFERENCE', { nodeId: 'Compensate', relatedId: 'Out' })
    ]));
  });

  it('rejects a compensation activityRef from outside into a selected region', () => {
    const graph = index([node('In'), node('Target'), node('Out', {
      type: 'bpmn:IntermediateThrowEvent', kind: 'event',
      eventDefinitions: [{ type: 'bpmn:CompensateEventDefinition', activityRef: 'Target' }]
    })], [edge('IN', 'In', 'Target'), edge('OUT', 'Target', 'Out')]);
    expect(analyzeSese(graph, ['Target']).reasons).toEqual([
      reason('CROSS_BOUNDARY_REFERENCE', { nodeId: 'Target', relatedId: 'Out' })
    ]);
  });
});
