import { describe, expect, it } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';
import { serializeModdleGraph } from '../bpmn/moddleGraph';
import { buildOverview } from './build';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="D">
  <bpmn:process id="P">
    <bpmn:startEvent id="S"><bpmn:outgoing>F1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:task id="T" name="Задача"><bpmn:incoming>F1</bpmn:incoming><bpmn:documentation>Описание</bpmn:documentation></bpmn:task>
    <bpmn:sequenceFlow id="F1" sourceRef="S" targetRef="T"/>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="B"><bpmndi:BPMNPlane id="BP" bpmnElement="P">
    <bpmndi:BPMNShape id="S_di" bpmnElement="S"><dc:Bounds x="100" y="100" width="36" height="36"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="T_di" bpmnElement="T"><dc:Bounds x="200" y="80" width="100" height="80"/></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="F1_di" bpmnElement="F1"><di:waypoint x="136" y="118"/><di:waypoint x="200" y="120"/></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

describe('buildOverview', () => {
  it('derives geometry, search entries and connectivity from a parsed graph', async () => {
    const moddle = new BpmnModdle();
    const { rootElement } = await moddle.fromXML(XML);
    const overview = buildOverview(serializeModdleGraph(rootElement));

    expect(overview.shapes).toHaveLength(2);
    expect(overview.edges).toHaveLength(1);
    expect(overview.edges[0].points).toHaveLength(2);
    expect(overview.bounds).toEqual({ x: 100, y: 80, width: 200, height: 80 });

    const task = overview.entries.find((entry) => entry.id === 'T');
    expect(task?.name).toBe('Задача');
    expect(task?.documentation).toBe('Описание');
    expect(overview.quality.find((node) => node.id === 'T')?.incoming).toHaveLength(1);
  });
});
