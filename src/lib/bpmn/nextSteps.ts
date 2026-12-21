import type { SelectionSnapshot } from '../editor/controller.svelte';

export interface NextStep {
  id: string;
  label: string;
  action: 'task' | 'gateway' | 'end' | 'subprocess' | 'open' | 'branches';
}

/** Safe BPMN continuations for the selected element. Pure and local-only. */
export function suggestNextSteps(selection: SelectionSnapshot | null): NextStep[] {
  if (!selection || selection.isSequenceFlow) return [];
  if (selection.isProcess) {
    return [
      { id: 'start', label: 'Старт', action: 'task' },
      { id: 'task', label: 'Задача', action: 'task' }
    ];
  }
  if (selection.type === 'bpmn:EndEvent') return [];

  if (selection.type === 'bpmn:SubProcess') {
    // Creating a child requires a DI plane; entering the subprocess is always safe.
    return [{ id: 'open', label: 'Открыть', action: 'open' }];
  }

  if (selection.isGateway) {
    return selection.outgoingCount === 2
      ? [{ id: 'branches', label: 'Да / Нет', action: 'branches' }]
      : [{ id: 'task', label: 'Шаг', action: 'task' }];
  }

  return [
    { id: 'gateway', label: 'Развилка', action: 'gateway' },
    { id: 'subprocess', label: 'Подпроцесс', action: 'subprocess' },
    { id: 'end', label: 'Финиш', action: 'end' }
  ];
}
