import type { SelectionSnapshot } from '../editor/controller.svelte';

export interface NextStep {
  id: string;
  label: string;
  action: 'task' | 'gateway' | 'end' | 'subprocess' | 'branches';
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

  const steps: NextStep[] = [
    { id: 'task', label: 'Шаг', action: 'task' },
    { id: 'gateway', label: 'Развилка', action: 'gateway' }
  ];

  if (selection.isGateway && selection.outgoingCount === 2) {
    steps.unshift({ id: 'branches', label: 'Да / Нет', action: 'branches' });
  }
  if (selection.isGateway) return steps.slice(0, 2);
  steps.push({ id: 'subprocess', label: 'Подпроцесс', action: 'subprocess' });
  steps.push({ id: 'end', label: 'Финиш', action: 'end' });
  return steps.slice(0, 4);
}
