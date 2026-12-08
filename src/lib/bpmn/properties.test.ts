import { describe, expect, it } from 'vitest';
import { readAssignee, readCandidateGroups, readCondition, readDocumentation } from './properties';
import type { BpmnBusinessObject } from './types';

const base: BpmnBusinessObject = { $type: 'bpmn:Task', id: 'Task_1' };

describe('property readers', () => {
  it('reads documentation', () => {
    expect(readDocumentation(base)).toBe('');
    expect(readDocumentation({ ...base, documentation: [{ text: 'first' }, { text: 'second' }] })).toBe(
      'first\nsecond'
    );
  });

  it('reads condition expressions', () => {
    expect(readCondition(base)).toBe('');
    expect(readCondition({ ...base, conditionExpression: { body: '${amount > 1000}' } })).toBe(
      '${amount > 1000}'
    );
  });

  it('reads camunda assignment properties', () => {
    expect(readAssignee(base)).toBe('');
    expect(readAssignee({ ...base, assignee: 'john' })).toBe('john');
    expect(readCandidateGroups({ ...base, candidateGroups: 'sales' })).toBe('sales');
  });
});