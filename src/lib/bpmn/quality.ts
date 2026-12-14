import type { BpmnElement } from './types';

export interface QualityCheck {
  id: string;
  label: string;
  ok: boolean;
  hint?: string;
}

interface FlowElement extends BpmnElement {
  incoming?: Array<{ target?: FlowElement }>;
  outgoing?: Array<{ source?: FlowElement; target?: FlowElement }>;
}

const IGNORED_TYPES = new Set([
  'bpmn:Process',
  'bpmn:SequenceFlow',
  'bpmn:MessageFlow',
  'bpmn:Association',
  'bpmn:Collaboration',
  'bpmn:Participant',
  'bpmn:Lane',
  'bpmn:TextAnnotation',
  'bpmn:Group',
  'bpmn:DataObjectReference',
  'bpmn:DataStoreReference'
]);

function isFlowNode(element: FlowElement): boolean {
  return (
    Boolean(element.type) &&
    element.type !== 'label' &&
    !element.type.endsWith('Label') &&
    !IGNORED_TYPES.has(element.type)
  );
}

function displayName(element: FlowElement): string {
  return element.businessObject?.name || element.type.replace(/^bpmn:/, '');
}

export function checkQuality(elements: FlowElement[]): QualityCheck[] {
  const nodes = elements.filter(isFlowNode);

  const hasStart = nodes.some((element) => element.type === 'bpmn:StartEvent');
  const hasEnd = nodes.some((element) => element.type === 'bpmn:EndEvent');

  const connected = nodes.every((element) => {
    const incoming = element.incoming?.length ?? 0;
    const outgoing = element.outgoing?.length ?? 0;
    if (element.type === 'bpmn:StartEvent') return outgoing > 0;
    if (element.type === 'bpmn:EndEvent') return incoming > 0;
    // Boundary events are attached to an activity and have no incoming flow.
    if (element.type === 'bpmn:BoundaryEvent') return outgoing > 0;
    return incoming > 0 && outgoing > 0;
  });

  const gatewayHint = findGatewayMismatch(nodes);

  return [
    { id: 'start', label: 'Есть стартовое событие', ok: hasStart },
    { id: 'end', label: 'Есть конечное событие', ok: hasEnd },
    { id: 'connected', label: 'Все элементы соединены', ok: connected },
    { id: 'gateways', label: 'Шлюзы согласованы', ok: !gatewayHint, hint: gatewayHint }
  ];
}

function findGatewayMismatch(nodes: FlowElement[]): string | undefined {
  const gateways = nodes.filter((element) => element.type.endsWith('Gateway'));

  for (const split of gateways) {
    if ((split.outgoing?.length ?? 0) < 2) continue;

    const queue = (split.outgoing ?? []).map((flow) => flow.target).filter(Boolean) as FlowElement[];
    const seen = new Set<string>();

    while (queue.length) {
      const node = queue.shift()!;
      if (seen.has(node.id)) continue;
      seen.add(node.id);

      if (node.type.endsWith('Gateway') && (node.incoming?.length ?? 0) > 1) {
        if (node.type !== split.type) {
          return `«${displayName(split)}» открывает, а «${displayName(node)}» закрывает`;
        }
        break;
      }

      for (const flow of node.outgoing ?? []) {
        if (flow.target) queue.push(flow.target);
      }
    }
  }

  return undefined;
}