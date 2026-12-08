import { BpmnModdle } from 'bpmn-moddle';
import camundaModdle from 'camunda-bpmn-moddle/resources/camunda.json';
import { describe, expect, it } from 'vitest';

describe('camunda moddle extension', () => {
  it('serializes assignee and candidateGroups as camunda attributes', async () => {
    const moddle = new BpmnModdle({ camunda: camundaModdle });
    const task = moddle.create('bpmn:UserTask', {
      id: 'Task_1',
      assignee: 'john',
      candidateGroups: 'sales'
    });
    const process = moddle.create('bpmn:Process', { id: 'Process_1', flowElements: [task] });
    const definitions = moddle.create('bpmn:Definitions', {
      id: 'Definitions_1',
      targetNamespace: 'http://bpmn.io/schema/bpmn',
      rootElements: [process]
    });

    const { xml } = await moddle.toXML(definitions, { format: true });

    expect(xml).toContain('camunda:assignee="john"');
    expect(xml).toContain('camunda:candidateGroups="sales"');
  });
});