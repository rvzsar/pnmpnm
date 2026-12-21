import { describe, expect, it } from 'vitest';
import { suggestNextSteps } from './nextSteps';
import type { SelectionSnapshot } from '../editor/controller.svelte';

function selection(patch: Partial<SelectionSnapshot>): SelectionSnapshot {
  return {
    id: 'T', type: 'bpmn:Task', typeLabel: 'Задача', description: '', name: '', documentation: '',
    isProcess: false, isExecutable: false, isUserTask: true, isSequenceFlow: false,
    assignee: '', candidateGroups: '', condition: '', isGateway: false, gatewayType: '',
    outgoingCount: 1, ...patch
  };
}

describe('suggestNextSteps', () => {
  it('suggests common continuations after a task', () => {
    expect(suggestNextSteps(selection({})).map((step) => step.action)).toEqual([
      'task', 'gateway', 'subprocess', 'end'
    ]);
  });

  it('stops at an end event and offers branch labels at a split', () => {
    expect(suggestNextSteps(selection({ type: 'bpmn:EndEvent' }))).toEqual([]);
    const split = suggestNextSteps(
      selection({ isGateway: true, type: 'bpmn:ExclusiveGateway', outgoingCount: 2 })
    );
    expect(split[0].action).toBe('branches');
    expect(split).toHaveLength(2);
  });
});
