import type { BpmnElement } from './types';
import type { ProcessGraph } from '../processGraph/types';
import { analyzeReachability } from '../processGraph/reachability';
import { buildIndex } from '../processGraph';

export interface QualityCheck {
  id: string;
  label: string;
  ok: boolean;
  hint?: string;
  elementId?: string;
  elementIds?: string[];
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

const ROOT_TYPES = new Set([
  'bpmn:StartEvent',
  'bpmn:BoundaryEvent',
  'bpmn:IntermediateCatchEvent',
  'bpmn:AdHocSubProcess',
  'bpmn:SubProcess',
  'bpmn:Transaction'
]);

const TERMINAL_TYPES = new Set([
  'bpmn:EndEvent',
  'bpmn:BoundaryEvent',
  'bpmn:IntermediateThrowEvent',
  'bpmn:AdHocSubProcess'
]);

function displayName(element: FlowElement): string {
  return element.businessObject?.name || element.type.replace(/^bpmn:/, '');
}

export function checkQuality(elements: FlowElement[], graph?: ProcessGraph): QualityCheck[] {
  const nodes: FlowElement[] = [];
  let hasStart = false;
  let hasEnd = false;
  let connected = true;
  const disconnectedIds: string[] = [];

  // Single pass: collect flow nodes and evaluate connectivity at the same time.
  for (const element of elements) {
    if (!isFlowNode(element)) continue;
    nodes.push(element);

    if (element.type === 'bpmn:StartEvent') hasStart = true;
    else if (element.type === 'bpmn:EndEvent') hasEnd = true;

    const incoming = element.incoming?.length ?? 0;
    const outgoing = element.outgoing?.length ?? 0;
    let ok: boolean;
    if (element.type === 'bpmn:StartEvent') ok = outgoing > 0;
    else if (element.type === 'bpmn:EndEvent') ok = incoming > 0;
    // Boundary events are attached to an activity and have no incoming flow.
    else if (element.type === 'bpmn:BoundaryEvent') ok = outgoing > 0;
    else ok = incoming > 0 && outgoing > 0;
    if (!ok) {
      connected = false;
      disconnectedIds.push(element.id);
    }
  }

  // Conservative: only elements with no incoming flow and no valid entry semantics.
  // Boundary, link catch, event subprocess and message start cases are excluded
  // to avoid false positives on valid BPMN patterns.
  const reachability = graph ? analyzeReachability(buildIndex(graph)) : undefined;
  const unreachable = reachability
    ? reachability.unreachable
    : nodes.filter((node) => !(node.incoming?.length ?? 0) && !ROOT_TYPES.has(node.type)).map((node) => node.id);
  const deadEnds = new Set(nodes
    .filter((node) => !(node.outgoing?.length ?? 0) && !TERMINAL_TYPES.has(node.type) &&
      !(node.type === 'bpmn:SubProcess' && node.businessObject?.triggeredByEvent))
    .map((node) => node.id));
  for (const id of reachability?.noPathToEnd ?? []) deadEnds.add(id);

  const gatewayHint = findGatewayMismatch(nodes);

  return [
    { id: 'start', label: 'Есть стартовое событие', ok: hasStart },
    { id: 'end', label: 'Есть конечное событие', ok: hasEnd },
    {
      id: 'connected',
      label: 'Все элементы соединены',
      ok: connected,
      elementId: disconnectedIds[0],
      elementIds: disconnectedIds
    },
    {
      id: 'gateways',
      label: 'Шлюзы согласованы',
      ok: !gatewayHint,
      hint: gatewayHint?.hint,
      elementId: gatewayHint?.elementId
    },
    {
      id: 'reachable',
      label: 'Все элементы достижимы',
      ok: unreachable.length === 0,
      hint: reachability?.diagnostics.length ? reachability.diagnostics.join(' · ') : undefined,
      elementIds: unreachable
    },
    {
      id: 'continues',
      label: 'Нет тупиковых элементов',
      ok: deadEnds.size === 0,
      elementIds: [...deadEnds]
    }
  ];
}

interface GatewayMismatch {
  hint: string;
  elementId: string;
}

function findGatewayMismatch(nodes: FlowElement[]): GatewayMismatch | undefined {
  for (const split of nodes) {
    if (!split.type.endsWith('Gateway')) continue;
    if ((split.outgoing?.length ?? 0) < 2) continue;

    const queue = (split.outgoing ?? []).map((flow) => flow.target).filter(Boolean) as FlowElement[];
    const seen = new Set<string>();

    // Index instead of Array#shift keeps the walk linear for large branches.
    for (let head = 0; head < queue.length; head += 1) {
      const node = queue[head];
      if (seen.has(node.id)) continue;
      seen.add(node.id);

      if (node.type.endsWith('Gateway') && (node.incoming?.length ?? 0) > 1) {
        if (node.type !== split.type) {
          return {
            hint: `«${displayName(split)}» открывает, а «${displayName(node)}» закрывает`,
            elementId: split.id
          };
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