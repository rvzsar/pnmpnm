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
  it('suggests safe continuations after a task without duplicating the plus button', () => {
    expect(suggestNextSteps(selection({})).map((step) => step.action)).toEqual([
      'gateway', 'subprocess', 'end'
    ]);
  });

  it('offers to enter a subprocess instead of faking child creation', () => {
    expect(suggestNextSteps(selection({ type: 'bpmn:SubProcess' }))).toEqual([
      { id: 'open', label: 'Открыть', action: 'open' }
    ]);
  });

  it('offers insertion when a sequence flow is selected', () => {
    expect(suggestNextSteps(selection({ isSequenceFlow: true, type: 'bpmn:SequenceFlow' }))).toEqual([
      { id: 'insert', label: 'Вставить шаг', action: 'insert' },
      { id: 'straighten', label: 'Выпрямить', action: 'straighten' }
    ]);
  });

  it('stops at an end event and offers branch labels only for a split', () => {
    expect(suggestNextSteps(selection({ type: 'bpmn:EndEvent' }))).toEqual([]);
    expect(suggestNextSteps(selection({ isGateway: true, outgoingCount: 2 }))).toEqual([
      { id: 'branches', label: 'Да / Нет', action: 'branches' }
    ]);
  });
});
