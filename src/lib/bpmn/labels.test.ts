import { describe, expect, it } from 'vitest';
import { elementDescription, elementLabel, gatewayKind, isProcess, isSequenceFlow, isUserTask } from './labels';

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

describe('elementDescription', () => {
  it('describes known types in plain language', () => {
    expect(elementDescription('bpmn:UserTask')).toContain('человек');
    expect(elementDescription('bpmn:SequenceFlow')).toContain('порядка');
  });

  it('returns an empty string for unknown types', () => {
    expect(elementDescription('bpmn:Unknown')).toBe('');
    expect(elementDescription(undefined)).toBe('');
  });
});

describe('gatewayKind', () => {
  it('maps the three main gateway types', () => {
    expect(gatewayKind('bpmn:ExclusiveGateway')).toBe('exclusive');
    expect(gatewayKind('bpmn:ParallelGateway')).toBe('parallel');
    expect(gatewayKind('bpmn:InclusiveGateway')).toBe('inclusive');
    expect(gatewayKind('bpmn:EventBasedGateway')).toBe('');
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