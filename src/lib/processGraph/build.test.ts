import { describe, expect, it } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';
import { serializeModdleGraph } from '../bpmn/moddleGraph';
import { buildProcessGraph, xmlRefs } from './build';
import { buildIndex } from './index';

async function graphFromXml(xml: string) {
  const moddle = new BpmnModdle();
  const { rootElement } = await moddle.fromXML(xml);
  return buildProcessGraph(serializeModdleGraph(rootElement), 1, xml);
}

const NS = 'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"';

describe('buildProcessGraph', () => {
  it('derives incoming/outgoing from sourceRef/targetRef when XML tags are missing', async () => {
    const xml = `<?xml version="1.0"?><bpmn:definitions ${NS} id="D"><bpmn:process id="P">
      <bpmn:startEvent id="S"/><bpmn:task id="T"/><bpmn:sequenceFlow id="F" sourceRef="S" targetRef="T"/>
    </bpmn:process></bpmn:definitions>`;
    const graph = await graphFromXml(xml);
    const index = buildIndex(graph);

    expect(index.nodeById.get('S')?.outgoing).toEqual(['F']);
    expect(index.nodeById.get('T')?.incoming).toEqual(['F']);
    expect(graph.edges[0].kind).toBe('sequence');
    expect(graph.issues).toEqual([]);
  });

  it('preserves data input associations and all source references', async () => {
    const xml = `<?xml version="1.0"?><bpmn:definitions ${NS} id="D"><bpmn:process id="P">
      <bpmn:dataObjectReference id="D1"/><bpmn:dataObjectReference id="D2"/>
      <bpmn:task id="T"><bpmn:ioSpecification><bpmn:dataInput id="I"/></bpmn:ioSpecification>
        <bpmn:dataInputAssociation id="DA"><bpmn:sourceRef>D1</bpmn:sourceRef><bpmn:sourceRef>D2</bpmn:sourceRef><bpmn:targetRef>I</bpmn:targetRef></bpmn:dataInputAssociation>
      </bpmn:task>
    </bpmn:process></bpmn:definitions>`;
    const graph = await graphFromXml(xml);
    expect(graph.edges).toContainEqual(expect.objectContaining({
      id: 'DA', kind: 'dataAssociation', sourceId: 'D1', sourceIds: ['D1', 'D2'], targetId: 'I'
    }));
    expect(graph.issues).toEqual([]);
  });

  it('recovers data association child refs from raw XML when moddle refs are missing', () => {
    expect(xmlRefs('<bpmn:dataInputAssociation id="DA"><bpmn:sourceRef>A</bpmn:sourceRef><bpmn:sourceRef>B</bpmn:sourceRef><bpmn:targetRef>C</bpmn:targetRef></bpmn:dataInputAssociation>').get('DA'))
      .toEqual({ sourceRef: 'A', sourceRefs: ['A', 'B'], targetRef: 'C' });
  });

  it('stores conditional event condition and parallelMultiple on the event node', async () => {
    const xml = `<?xml version="1.0"?><bpmn:definitions ${NS} id="D"><bpmn:process id="P">
      <bpmn:intermediateCatchEvent id="Catch" parallelMultiple="true"><bpmn:conditionalEventDefinition><bpmn:condition xsi:type="bpmn:tFormalExpression" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">x &gt; 1</bpmn:condition></bpmn:conditionalEventDefinition></bpmn:intermediateCatchEvent>
    </bpmn:process></bpmn:definitions>`;
    const graph = await graphFromXml(xml);
    expect(graph.nodes.find((node) => node.id === 'Catch')).toMatchObject({
      parallelMultiple: true,
      eventDefinitions: [{ type: 'bpmn:ConditionalEventDefinition', condition: 'x > 1' }]
    });
  });

  it('reports dangling references without throwing', async () => {
    const xml = `<?xml version="1.0"?><bpmn:definitions ${NS} id="D"><bpmn:process id="P">
      <bpmn:sequenceFlow id="F" sourceRef="Ghost" targetRef="Other"/>
    </bpmn:process></bpmn:definitions>`;
    const graph = await graphFromXml(xml);
    expect(graph.issues.map((issue) => issue.code)).toEqual(['DANGLING_SOURCE', 'DANGLING_TARGET']);
  });

  it('captures boundary, event definitions, lanes and default flow', async () => {
    const xml = `<?xml version="1.0"?><bpmn:definitions ${NS} id="D"><bpmn:process id="P">
      <bpmn:laneSet id="LS"><bpmn:lane id="Outer" name="Бухгалтерия"><bpmn:laneSet id="LS2"><bpmn:lane id="Inner" name="Ревизия"><bpmn:flowNodeRef>T</bpmn:flowNodeRef></bpmn:lane></bpmn:laneSet></bpmn:lane></bpmn:laneSet>
      <bpmn:exclusiveGateway id="G" default="F2"/>
      <bpmn:task id="T"/>
      <bpmn:boundaryEvent id="B" attachedToRef="T" cancelActivity="false"><bpmn:errorEventDefinition id="ED" errorRef="Err"/></bpmn:boundaryEvent>
      <bpmn:sequenceFlow id="F1" sourceRef="G" targetRef="T"/>
      <bpmn:sequenceFlow id="F2" sourceRef="G" targetRef="T"/>
    </bpmn:process>
    <bpmn:error id="Err" name="Ошибка"/>
    </bpmn:definitions>`;
    const graph = await graphFromXml(xml);
    const index = buildIndex(graph);

    expect(index.nodeById.get('T')?.laneIds).toEqual(['Outer', 'Inner']);
    expect(index.nodeById.get('T')?.role).toBe('Бухгалтерия / Ревизия');
    expect(index.nodeById.get('B')?.attachedToRefId).toBe('T');
    expect(index.nodeById.get('B')?.cancelActivity).toBe(false);
    expect(index.nodeById.get('B')?.eventDefinitions[0].refId).toBe('Err');
    expect(index.nodeById.has('ED')).toBe(false);
    expect(index.nodeById.get('G')?.defaultFlowId).toBe('F2');
    expect(index.edgeById.get('F2')?.isDefault).toBe(true);
  });
});
