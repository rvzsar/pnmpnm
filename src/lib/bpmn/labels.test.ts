import { describe, expect, it } from 'vitest';
import { elementLabel, isProcess, isSequenceFlow, isUserTask } from './labels';

describe('elementLabel', () => {
  it('maps known BPMN types to Russian labels', () => {
    expect(elementLabel('bpmn:UserTask')).toBe('Пользовательская задача');
    expect(elementLabel('bpmn:ExclusiveGateway')).toBe('Эксклюзивный шлюз');
  });

  it('falls back to a readable type name', () => {
    expect(elementLabel('bpmn:SomethingNew')).toBe('Something New');
    expect(elementLabel(undefined)).toBe('Элемент');
  });
});

describe('type guards', () => {
  it('detects process, user task and sequence flow', () => {
    expect(isProcess('bpmn:Process')).toBe(true);
    expect(isProcess('bpmn:Task')).toBe(false);
    expect(isUserTask('bpmn:UserTask')).toBe(true);
    expect(isSequenceFlow('bpmn:SequenceFlow')).toBe(true);
  });
});