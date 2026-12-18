import { describe, expect, it } from 'vitest';
import { BpmnModdle } from 'bpmn-moddle';
import camundaModdle from 'camunda-bpmn-moddle/resources/camunda.json';
import { hydrateModdleGraph } from './hydrateDefinitions';
import { serializeModdleGraph } from './moddleGraph';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" id="D" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="P" isExecutable="true">
    <bpmn:startEvent id="S"><bpmn:outgoing>F1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="T" name="Согласовать" camunda:assignee="bob" camunda:candidateGroups="a,b"><bpmn:incoming>F1</bpmn:incoming><bpmn:outgoing>F2</bpmn:outgoing><bpmn:documentation>Проверить заявку</bpmn:documentation></bpmn:userTask>
    <bpmn:sequenceFlow id="F1" sourceRef="S" targetRef="T"/>
    <bpmn:sequenceFlow id="F2" sourceRef="T" targetRef="E"><bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">ok</bpmn:conditionExpression></bpmn:sequenceFlow>
    <bpmn:endEvent id="E"><bpmn:incoming>F2</bpmn:incoming></bpmn:endEvent>
  </bpmn:process>
  <bpmndi:BPMNDiagram id="B"><bpmndi:BPMNPlane id="BP" bpmnElement="P">
    <bpmndi:BPMNShape id="S_di" bpmnElement="S"><dc:Bounds x="100" y="100" width="36" height="36"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="T_di" bpmnElement="T"><dc:Bounds x="200" y="80" width="100" height="80"/></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="E_di" bpmnElement="E"><dc:Bounds x="400" y="100" width="36" height="36"/></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="F1_di" bpmnElement="F1"><di:waypoint x="136" y="118"/><di:waypoint x="200" y="120"/></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

describe('moddle graph transfer', () => {
  it('preserves references, Camunda attributes and DI across a serialize/hydrate round trip', async () => {
    const moddle = new BpmnModdle({ camunda: camundaModdle });
    const { rootElement } = await moddle.fromXML(XML);

    const graph = serializeModdleGraph(rootElement);
    const rebuilt = hydrateModdleGraph(graph, moddle) as any;

    expect(rebuilt.$type).toBe('bpmn:Definitions');
    expect(rebuilt.rootElements[0].id).toBe('P');

    const task = rebuilt.rootElements[0].flowElements.find((element: any) => element.id === 'T');
    expect(task.name).toBe('Согласовать');
    expect(task.get('camunda:assignee')).toBe('bob');
    expect(task.get('camunda:candidateGroups')).toBe('a,b');
    expect(task.documentation[0].text).toBe('Проверить заявку');
    expect(task.$parent.id).toBe('P');

    const flow = rebuilt.rootElements[0].flowElements.find((element: any) => element.id === 'F2');
    expect(flow.sourceRef.id).toBe('T');
    expect(flow.targetRef.id).toBe('E');
    expect(flow.conditionExpression.$type).toBe('bpmn:FormalExpression');
    expect(flow.conditionExpression.body).toBe('ok');
    expect(flow.conditionExpression.$parent).toBe(flow);

    const plane = rebuilt.diagrams[0].plane;
    expect(plane.bpmnElement.id).toBe('P');
    expect(plane.planeElement).toHaveLength(4);
    expect(plane.planeElement[0].bounds.width).toBe(36);
  });

  it('serializes generated ids for nodes without an id', async () => {
    const moddle = new BpmnModdle({ camunda: camundaModdle });
    const { rootElement } = await moddle.fromXML(XML);

    const graph = serializeModdleGraph(rootElement);
    const generated = graph.nodes.filter((node) => node.id.startsWith('$generated_'));

    expect(generated.length).toBeGreaterThan(0);
    expect(new Set(graph.nodes.map((node) => node.id)).size).toBe(graph.nodes.length);
  });
});
