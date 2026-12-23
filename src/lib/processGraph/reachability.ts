import type { ProcessGraphIndex, ProcessNode } from './types';

export interface ReachabilityReport {
  unreachable: string[];
  noPathToEnd: string[];
  diagnostics: string[];
}

const EXCLUDED = new Set(['bpmn:Participant', 'bpmn:Lane', 'bpmn:Process', 'bpmn:TextAnnotation']);

function isFlowNode(node: ProcessNode): boolean {
  return !EXCLUDED.has(node.type) && ['activity', 'event', 'gateway'].includes(node.kind);
}
const LINK = 'bpmn:LinkEventDefinition';
const TERMINAL_DEFINITIONS = new Set([
  'bpmn:TerminateEventDefinition', 'bpmn:ErrorEventDefinition', 'bpmn:EscalationEventDefinition'
]);

function linkName(node: ProcessNode): string | undefined {
  return node.eventDefinitions.find((definition) => definition.type === LINK)?.name;
}

function eventDefinition(node: ProcessNode, types: Set<string>): boolean {
  return node.eventDefinitions.some((definition) => types.has(definition.type));
}

/** Structural reachability independently inside each process/subprocess scope. */
export function analyzeReachability(index: ProcessGraphIndex): ReachabilityReport {
  const { graph, nodeById } = index;
  const diagnostics: string[] = [];
  const scopes = new Map<string, ProcessNode[]>();
  const ignoredScopes = new Set<string>();
  for (const node of graph.nodes) if (node.isAdHoc) ignoredScopes.add(node.id);
  for (const node of graph.nodes) {
    const scope = index.scopeOf(node.id);
    if (!scope || ignoredScopes.has(scope) || !isFlowNode(node)) continue;
    const list = scopes.get(scope) ?? [];
    list.push(node);
    scopes.set(scope, list);
  }

  const forward = new Map<string, Set<string>>();
  const backward = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, from: string, to: string) => {
    const set = map.get(from) ?? new Set<string>();
    set.add(to);
    map.set(from, set);
  };
  for (const edge of graph.edges) {
    if (edge.kind !== 'sequence' || !edge.sourceId || !edge.targetId) continue;
    if (index.scopeOf(edge.sourceId) !== index.scopeOf(edge.targetId)) continue;
    add(forward, edge.sourceId, edge.targetId);
    add(backward, edge.targetId, edge.sourceId);
  }
  for (const node of graph.nodes) {
    if (node.attachedToRefId && index.scopeOf(node.id) === index.scopeOf(node.attachedToRefId)) {
      add(forward, node.attachedToRefId, node.id);
      add(backward, node.id, node.attachedToRefId);
    }
  }
  const catches = new Map<string, string[]>();
  for (const node of graph.nodes) {
    if (node.type !== 'bpmn:IntermediateCatchEvent' || !linkName(node)) continue;
    const key = `${index.scopeOf(node.id)}\0${linkName(node)}`;
    catches.set(key, [...(catches.get(key) ?? []), node.id]);
  }
  for (const node of graph.nodes) {
    if (node.type !== 'bpmn:IntermediateThrowEvent' || !linkName(node)) continue;
    for (const target of catches.get(`${index.scopeOf(node.id)}\0${linkName(node)}`) ?? []) {
      add(forward, node.id, target);
      add(backward, target, node.id);
    }
  }
  for (const edge of graph.edges) {
    if (edge.kind !== 'association' || !edge.sourceId || !edge.targetId) continue;
    const source = nodeById.get(edge.sourceId);
    const target = nodeById.get(edge.targetId);
    const boundary = source?.attachedToRefId ? source : target?.attachedToRefId ? target : undefined;
    const handler = source?.isForCompensation ? source : target?.isForCompensation ? target : undefined;
    if (boundary && handler && boundary.attachedToRefId && index.scopeOf(boundary.id) === index.scopeOf(handler.id)) {
      add(forward, boundary.id, handler.id);
      add(backward, handler.id, boundary.id);
    }
  }

  // A message start/catch with no sequence input is externally triggered.
  const messageTriggered = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.kind === 'message' && edge.targetId) messageTriggered.add(edge.targetId);
  }
  const rootsByScope = new Map<string, Set<string>>();
  for (const [scope, members] of scopes) {
    const starts = members.filter((node) => node.type === 'bpmn:StartEvent');
    const roots = rootsByScope.get(scope) ?? new Set<string>();
    for (const start of starts) roots.add(start.id);
    if (!starts.length) {
      const implicit = members.filter((node) =>
        node.incoming.length === 0 && !node.attachedToRefId && !node.isForCompensation &&
        !node.triggeredByEvent &&
        !(messageTriggered.has(node.id) && node.type !== 'bpmn:IntermediateCatchEvent')
      );
      for (const node of implicit) roots.add(node.id);
      diagnostics.push(implicit.length
        ? `В области ${scope} нет стартового события: вход от неявных корней`
        : `В области ${scope} нет стартового события и не найдено неявных корней`);
    }
    for (const node of members) {
      if (node.triggeredByEvent || (messageTriggered.has(node.id) &&
        (node.type === 'bpmn:StartEvent' || node.type === 'bpmn:IntermediateCatchEvent'))) roots.add(node.id);
    }
    rootsByScope.set(scope, roots);
  }

  const walk = (seeds: Iterable<string>, edges: Map<string, Set<string>>): Set<string> => {
    const seen = new Set<string>();
    const queue = [...seeds];
    for (let head = 0; head < queue.length; head++) {
      const id = queue[head];
      if (seen.has(id)) continue;
      seen.add(id);
      for (const next of edges.get(id) ?? []) if (!seen.has(next)) queue.push(next);
    }
    return seen;
  };
  const reachable = new Set<string>();
  const toEnd = new Set<string>();
  for (const [scope, members] of scopes) {
    for (const id of walk(rootsByScope.get(scope) ?? [], forward)) reachable.add(id);
    const ends = members.filter((node) => node.type === 'bpmn:EndEvent' ||
      (node.type === 'bpmn:IntermediateThrowEvent' &&
        (eventDefinition(node, TERMINAL_DEFINITIONS) || eventDefinition(node, new Set([LINK])))));
    for (const id of walk(ends.map((node) => node.id), backward)) toEnd.add(id);
  }

  // Propagate inter-pool message reachability without mixing it into sequence scopes.
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (edge.kind !== 'message' || !edge.sourceId || !edge.targetId || !reachable.has(edge.sourceId)) continue;
      const targetScope = index.scopeOf(edge.targetId);
      const targetRoots = rootsByScope.get(targetScope ?? '') ?? new Set<string>();
      const target = nodeById.get(edge.targetId);
      const externallyTriggered = target?.type === 'bpmn:StartEvent' || target?.type === 'bpmn:IntermediateCatchEvent';
      if (!targetRoots.has(edge.targetId) && !externallyTriggered) continue;
      for (const id of walk([edge.targetId], forward)) {
        if (!reachable.has(id)) { reachable.add(id); changed = true; }
      }
    }
  }

  // A reachable source can continue through a message transition into a
  // receiving scope and then follow that scope's sequence path to an end.
  changed = true;
  while (changed) {
    changed = false;
    for (const edge of graph.edges) {
      if (edge.kind !== 'message' || !edge.sourceId || !edge.targetId || !toEnd.has(edge.targetId)) continue;
      for (const id of walk([edge.sourceId], backward)) {
        if (!toEnd.has(id)) { toEnd.add(id); changed = true; }
      }
    }
  }

  const unreachable: string[] = [];
  for (const members of scopes.values()) {
    for (const node of members) {
      // Event subprocesses are triggered from their enclosing scope, not by a
      // sequence edge to their container; their internal starts root the scope.
      if (!reachable.has(node.id) && isFlowNode(node) && !node.triggeredByEvent) unreachable.push(node.id);
    }
  }
  const noPathToEnd = graph.nodes
    .filter((node) => isFlowNode(node) && !node.triggeredByEvent && !ignoredScopes.has(index.scopeOf(node.id) ?? '') && scopes.get(index.scopeOf(node.id) ?? '')?.includes(node) && !toEnd.has(node.id))
    .map((node) => node.id);
  return { unreachable, noPathToEnd, diagnostics };
}
