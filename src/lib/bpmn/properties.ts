import type { BpmnBusinessObject } from './types';

export function readDocumentation(bo: BpmnBusinessObject | undefined): string {
  if (!Array.isArray(bo?.documentation)) return '';
  return bo.documentation
    .map((entry) => entry.text ?? '')
    .filter(Boolean)
    .join('\n');
}

export function readCondition(bo: BpmnBusinessObject | undefined): string {
  return bo?.conditionExpression?.body ?? '';
}

export function readAssignee(bo: BpmnBusinessObject | undefined): string {
  return bo?.assignee ?? '';
}

export function readCandidateGroups(bo: BpmnBusinessObject | undefined): string {
  return bo?.candidateGroups ?? '';
}