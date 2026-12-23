import type { ProcessEdge, ProcessGraphIndex, ProcessNode } from './types';

export type SeseReasonCode =
  | 'EMPTY_REGION'
  | 'UNKNOWN_NODE'
  | 'NON_FLOW_NODE'
  | 'MULTIPLE_SCOPES'
  | 'START_OR_END'
  | 'DISCONNECTED'
  | 'MULTIPLE_ENTRIES'
  | 'MULTIPLE_EXITS'
  | 'BOUNDARY_HOST_MISSING'
  | 'CROSS_SCOPE_LINK'
  | 'CROSS_BOUNDARY_REFERENCE'
  | 'EVENT_SUBPROCESS_REFERENCE'
  | 'DEFAULT_EXIT_FLOW';

export interface SeseReason {
  code: SeseReasonCode;
  nodeId?: string;
  edgeIds?: string[];
  relatedId?: string;
  message: string;
}

export interface SeseReport {
  ok: boolean;
  reasons: SeseReason[];
  entryEdgeId?: string;
  exitEdgeId?: string;
  warnings: SeseReason[];
}

const NON_FLOW_TYPES = new Set([
  'bpmn:Process',
  'bpmn:Participant',
  'bpmn:Lane',
  'bpmn:DataObject',
  'bpmn:DataObjectReference',
  'bpmn:DataStoreReference',
  'bpmn:TextAnnotation',
  'bpmn:Group'
]);

function isSubprocess(node: ProcessNode): boolean {
  // bpmn:EventSubProcess is not a BPMN type. Event subprocesses are regular
  // subprocesses with triggeredByEvent=true.
  return node.type === 'bpmn:SubProcess' || node.type === 'bpmn:AdHocSubProcess' || node.type === 'bpmn:Transaction';
}

function isEventSubprocess(node: ProcessNode): boolean {
  return isSubprocess(node) && node.triggeredByEvent === true;
}

function isFlowNode(node: ProcessNode): boolean {
  if (NON_FLOW_TYPES.has(node.type) || node.type.endsWith('EventDefinition')) return false;
  return node.kind === 'activity' || node.kind === 'event' || node.kind === 'gateway' || node.type === 'bpmn:Transaction';
}

function isGateway(node: ProcessNode): boolean {
  return node.kind === 'gateway' || node.type.endsWith('Gateway');
}

function isDescendantOf(index: ProcessGraphIndex, id: string, ancestorId: string): boolean {
  let current = index.nodeById.get(id);
  const seen = new Set<string>();
  while (current?.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    if (current.parentId === ancestorId) return true;
    current = index.nodeById.get(current.parentId);
  }
  return false;
}

function isInsideEventSubprocess(index: ProcessGraphIndex, id: string): boolean {
  let current = index.nodeById.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    if (isEventSubprocess(current)) return true;
    current = current.parentId ? index.nodeById.get(current.parentId) : undefined;
  }
  return false;
}

function reasonKey(reason: SeseReason): string {
  return JSON.stringify([reason.code, reason.nodeId, reason.relatedId, reason.edgeIds ?? []]);
}

function selectedEndpoint(
  selectedIds: Set<string>,
  sourceId: string,
  targetId: string
): { nodeId: string; relatedId: string } | undefined {
  const sourceSelected = selectedIds.has(sourceId);
  const targetSelected = selectedIds.has(targetId);
  if (sourceSelected === targetSelected) return undefined;
  return sourceSelected ? { nodeId: sourceId, relatedId: targetId } : { nodeId: targetId, relatedId: sourceId };
}

function scopeRoots(index: ProcessGraphIndex, explicitIds: Set<string>): string[] {
  return [...explicitIds].filter((id) =>
    ![...explicitIds].some((other) => other !== id && isDescendantOf(index, id, other))
  );
}

function effectiveSelection(index: ProcessGraphIndex, explicitIds: Set<string>): Set<string> {
  const selected = new Set(explicitIds);
  const queue = [...explicitIds].filter((id) => isSubprocess(index.nodeById.get(id)!));
  for (let head = 0; head < queue.length; head += 1) {
    const id = queue[head];
    for (const childId of index.children.get(id) ?? []) {
      if (selected.has(childId)) continue;
      selected.add(childId);
      if (isSubprocess(index.nodeById.get(childId)!)) queue.push(childId);
    }
  }
  return selected;
}

function addContainmentEdges(index: ProcessGraphIndex, selected: Set<string>, flowIds: Set<string>, adjacency: Map<string, Set<string>>): void {
  const connect = (left: string, right: string) => {
    const leftSet = adjacency.get(left) ?? new Set<string>();
    leftSet.add(right);
    adjacency.set(left, leftSet);
    const rightSet = adjacency.get(right) ?? new Set<string>();
    rightSet.add(left);
    adjacency.set(right, rightSet);
  };
  for (const id of flowIds) {
    let parentId = index.nodeById.get(id)?.parentId;
    while (parentId && !flowIds.has(parentId)) {
      parentId = index.nodeById.get(parentId)?.parentId;
    }
    if (parentId && selected.has(parentId)) connect(id, parentId);
  }
}

function connected(index: ProcessGraphIndex, selected: Set<string>, flowIds: Set<string>): Set<string> {
  const adjacency = new Map<string, Set<string>>();
  const connect = (left: string, right: string) => {
    const leftSet = adjacency.get(left) ?? new Set<string>();
    leftSet.add(right);
    adjacency.set(left, leftSet);
    const rightSet = adjacency.get(right) ?? new Set<string>();
    rightSet.add(left);
    adjacency.set(right, rightSet);
  };

  for (const edge of index.graph.edges) {
    if (edge.kind !== 'sequence' || !edge.sourceId || !edge.targetId) continue;
    if (flowIds.has(edge.sourceId) && flowIds.has(edge.targetId)) connect(edge.sourceId, edge.targetId);
  }
  addContainmentEdges(index, selected, flowIds, adjacency);
  for (const node of index.graph.nodes) {
    if (!node.attachedToRefId || !flowIds.has(node.id) || !flowIds.has(node.attachedToRefId)) continue;
    connect(node.id, node.attachedToRefId);
  }

  const first = flowIds.values().next().value as string | undefined;
  if (!first) return new Set();
  const seen = new Set<string>([first]);
  const queue = [first];
  for (let head = 0; head < queue.length; head += 1) {
    for (const next of adjacency.get(queue[head]) ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

function crossingReferenceReason(
  index: ProcessGraphIndex,
  selected: Set<string>,
  edge: ProcessEdge,
  endpoint: { nodeId: string; relatedId: string }
): SeseReason {
  const eventSubprocessReference = isInsideEventSubprocess(index, endpoint.nodeId) || isInsideEventSubprocess(index, endpoint.relatedId);
  return {
    code: eventSubprocessReference ? 'EVENT_SUBPROCESS_REFERENCE' : 'CROSS_BOUNDARY_REFERENCE',
    nodeId: endpoint.nodeId,
    relatedId: endpoint.relatedId,
    edgeIds: [edge.id],
    message: eventSubprocessReference
      ? 'Event subprocess reference must stay inside the selected region.'
      : 'Message, data, association and compensation references must not cross the selected region boundary.'
  };
}

/** Check whether a selected set can be replaced by one embedded subprocess. */
export function analyzeSese(index: ProcessGraphIndex, selectedIds: Iterable<string>): SeseReport {
  const explicitIds = new Set(selectedIds);
  const reasons: SeseReason[] = [];
  const warnings: SeseReason[] = [];
  const add = (reason: SeseReason) => {
    if (!reasons.some((item) => reasonKey(item) === reasonKey(reason))) reasons.push(reason);
  };
  const warn = (reason: SeseReason) => {
    if (!warnings.some((item) => reasonKey(item) === reasonKey(reason))) warnings.push(reason);
  };

  if (!explicitIds.size) {
    return { ok: false, reasons: [{ code: 'EMPTY_REGION', message: 'Select at least one element.' }], warnings };
  }

  for (const id of explicitIds) {
    if (!index.nodeById.has(id)) add({ code: 'UNKNOWN_NODE', nodeId: id, message: `Element ${id} is not in the graph.` });
  }
  if (reasons.length) return { ok: false, reasons, warnings };

  // Reject containers, pools, lanes, data objects and annotations before any
  // topology checks. Implicit descendants of a selected subprocess are exempt.
  for (const id of explicitIds) {
    const node = index.nodeById.get(id)!;
    if (!isFlowNode(node)) {
      add({ code: 'NON_FLOW_NODE', nodeId: id, message: `Element ${id} is not a selectable flow node.` });
    } else if (node.type === 'bpmn:StartEvent' || node.type === 'bpmn:EndEvent') {
      add({ code: 'START_OR_END', nodeId: id, message: 'Start and end events cannot be selected for a region.' });
    }
  }
  if (reasons.length) return { ok: false, reasons, warnings };

  const roots = scopeRoots(index, explicitIds);
  const scopes = new Set(roots.map((id) => index.scopeOf(id)).filter((scope): scope is string => Boolean(scope)));
  if (scopes.size !== 1) {
    add({ code: 'MULTIPLE_SCOPES', message: 'All selected elements must share one semantic process scope.' });
  }

  const selected = effectiveSelection(index, explicitIds);
  const flowIds = new Set([...selected].filter((id) => isFlowNode(index.nodeById.get(id)!)));
  const internal = index.graph.edges.filter((edge) =>
    edge.kind === 'sequence' && edge.sourceId && edge.targetId && selected.has(edge.sourceId) && selected.has(edge.targetId)
  );
  const crossingIn: ProcessEdge[] = [];
  const crossingOut: ProcessEdge[] = [];

  for (const edge of index.graph.edges) {
    if (!edge.targetId) continue;
    const sources = edge.sourceIds?.length ? edge.sourceIds : edge.sourceId ? [edge.sourceId] : [];
    if (!sources.length) continue;
    if (edge.kind === 'sequence') {
      const endpoint = selectedEndpoint(selected, sources[0], edge.targetId);
      if (!endpoint) continue;
      if (selected.has(edge.targetId)) crossingIn.push(edge);
      else crossingOut.push(edge);
    } else {
      const endpoints = [...sources, edge.targetId];
      const inside = endpoints.filter((id) => selected.has(id));
      const outside = endpoints.filter((id) => !selected.has(id));
      if (inside.length && outside.length) {
        add(crossingReferenceReason(index, selected, edge, { nodeId: inside[0], relatedId: outside[0] }));
      }
    }
  }

  const visited = connected(index, selected, flowIds);
  if (visited.size !== flowIds.size) {
    const disconnected = [...flowIds].find((id) => !visited.has(id));
    add({ code: 'DISCONNECTED', nodeId: disconnected, message: 'Selected flow nodes must form one weakly connected region.' });
  }

  if (crossingIn.length !== 1) {
    add({
      code: 'MULTIPLE_ENTRIES',
      edgeIds: crossingIn.map((edge) => edge.id),
      message: `The region must have exactly one incoming sequence edge (found ${crossingIn.length}).`
    });
  }
  if (crossingOut.length !== 1) {
    add({
      code: 'MULTIPLE_EXITS',
      edgeIds: crossingOut.map((edge) => edge.id),
      message: `The region must have exactly one outgoing sequence edge (found ${crossingOut.length}).`
    });
  }

  // Boundary events are part of the region iff their host is part of it. The
  // host-boundary relation is also added to weak connectivity above.
  for (const node of index.graph.nodes) {
    if (!node.attachedToRefId) continue;
    const boundarySelected = selected.has(node.id);
    const hostSelected = selected.has(node.attachedToRefId);
    if (boundarySelected !== hostSelected) {
      add({
        code: 'BOUNDARY_HOST_MISSING',
        nodeId: node.id,
        relatedId: node.attachedToRefId,
        message: 'A boundary event and its host must be selected together.'
      });
    }
  }

  // Pair every same-name link event in the same semantic scope. Looking at all
  // partners matters when a scope contains multiple throws or catches.
  const links = index.graph.nodes.flatMap((node) => node.eventDefinitions
    .filter((definition) => definition.type === 'bpmn:LinkEventDefinition' && Boolean(definition.name))
    .map((definition) => ({ node, name: definition.name! })));
  for (const link of links) {
    if (!selected.has(link.node.id)) continue;
    const scope = index.scopeOf(link.node.id);
    if (!scope) continue;
    for (const partner of links) {
      if (partner.node.id === link.node.id || partner.name !== link.name || index.scopeOf(partner.node.id) !== scope) continue;
      if (selected.has(partner.node.id)) continue;
      add({
        code: 'CROSS_SCOPE_LINK',
        nodeId: link.node.id,
        relatedId: partner.node.id,
        message: `Link events named ${link.name} must stay together within their scope.`
      });
    }
  }

  // Compensation activityRef is a semantic reference rather than an edge in
  // the cached graph, so validate it explicitly in both directions.
  for (const node of index.graph.nodes) {
    for (const definition of node.eventDefinitions) {
      if (definition.type !== 'bpmn:CompensateEventDefinition' || !definition.activityRef) continue;
      const endpoint = selectedEndpoint(selected, node.id, definition.activityRef);
      if (!endpoint) continue;
      const eventSubprocessReference = isInsideEventSubprocess(index, endpoint.nodeId) || isInsideEventSubprocess(index, endpoint.relatedId);
      add({
        code: eventSubprocessReference ? 'EVENT_SUBPROCESS_REFERENCE' : 'CROSS_BOUNDARY_REFERENCE',
        nodeId: endpoint.nodeId,
        relatedId: endpoint.relatedId,
        message: eventSubprocessReference
          ? 'Event subprocess compensation activityRef must stay inside the selected region.'
          : 'Compensation activityRef must not cross the selected region boundary.'
      });
    }
  }

  for (const edge of crossingOut) {
    const source = edge.sourceId ? index.nodeById.get(edge.sourceId) : undefined;
    if (source?.defaultFlowId === edge.id && isGateway(source)) {
      warn({
        code: 'DEFAULT_EXIT_FLOW',
        nodeId: source.id,
        edgeIds: [edge.id],
        message: `The outgoing edge ${edge.id} is the gateway default flow and must be cleared after extraction.`
      });
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    entryEdgeId: crossingIn.length === 1 ? crossingIn[0].id : undefined,
    exitEdgeId: crossingOut.length === 1 ? crossingOut[0].id : undefined,
    warnings
  };
}
