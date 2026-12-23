import type { SerializedDefinitions, SerializedNode } from '../bpmn/moddleGraph';
import type {
  EdgeKind,
  EventDefinitionInfo,
  GraphIssue,
  NodeKind,
  ProcessEdge,
  ProcessGraph,
  ProcessNode
} from './types';

const EDGE_KINDS: Record<string, EdgeKind> = {
  'bpmn:SequenceFlow': 'sequence',
  'bpmn:MessageFlow': 'message',
  'bpmn:Association': 'association',
  'bpmn:DataAssociation': 'dataAssociation',
  'bpmn:DataInputAssociation': 'dataAssociation',
  'bpmn:DataOutputAssociation': 'dataAssociation'
};

const SKIP_TYPES = new Set([
  'bpmn:Definitions',
  'bpmn:Diagram',
  'bpmn:BPMNPlane',
  'bpmn:BPMNShape',
  'bpmn:BPMNEdge',
  'bpmn:LaneSet',
  'bpmn:Collaboration',
  'bpmn:Documentation',
  'bpmn:FormalExpression',
  'bpmn:Expression',
  'bpmn:ConditionExpression'
]);

function ref(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '$ref' in value) {
    const id = (value as { $ref: unknown }).$ref;
    return typeof id === 'string' ? id : null;
  }
  return null;
}

function refs(value: unknown): string[] {
  return (Array.isArray(value) ? value : [])
    .map(ref)
    .filter((id): id is string => Boolean(id));
}

function refOf(node: SerializedNode, key: string): string | null {
  return ref(node.props[key] ?? node.attrs?.[key]);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nodeKind(type: string): NodeKind {
  if (type === 'bpmn:Process') return 'process';
  if (type === 'bpmn:Participant') return 'participant';
  if (type === 'bpmn:Lane') return 'lane';
  if (type.includes('Gateway')) return 'gateway';
  if (type.includes('Event')) return 'event';
  if (type.includes('Task') || type.includes('SubProcess') || type.includes('Activity')) return 'activity';
  if (type.includes('Data')) return 'data';
  if (type.includes('Annotation')) return 'annotation';
  return 'other';
}

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Tolerant XML attribute extraction for refs moddle drops when unresolved. */
export function xmlRefs(xml: string): Map<string, { sourceRef?: string; sourceRefs?: string[]; targetRef?: string }> {
  const result = new Map<string, { sourceRef?: string; sourceRefs?: string[]; targetRef?: string }>();
  const tag = /<([a-zA-Z0-9:_-]+)\b([^>]*?)(\/?>)/g;
  for (const match of xml.matchAll(tag)) {
    const [, type, attrs, close] = match;
    if (!type.includes('Flow') && !type.includes('Association')) continue;
    const id = /id="([^"]+)"/.exec(attrs)?.[1];
    if (!id) continue;
    let content = '';
    if (close !== '/>') {
      const end = xml.indexOf(`</${type}`, match.index + match[0].length);
      if (end >= 0) content = xml.slice(match.index + match[0].length, end);
    }
    const sourceRefs = [...content.matchAll(/<(?:[a-zA-Z0-9_-]+:)?sourceRef\b[^>]*>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?sourceRef\s*>/g)]
      .map((refMatch) => refMatch[1].trim()).filter(Boolean);
    const targetRef = /targetRef="([^"]+)"/.exec(attrs)?.[1] ??
      /<(?:[a-zA-Z0-9_-]+:)?targetRef\b[^>]*>([^<]+)<\/(?:[a-zA-Z0-9_-]+:)?targetRef\s*>/.exec(content)?.[1]?.trim();
    result.set(id, {
      sourceRef: /sourceRef="([^"]+)"/.exec(attrs)?.[1] ?? sourceRefs[0],
      sourceRefs: sourceRefs.length > 1 ? sourceRefs : undefined,
      targetRef
    });
  }
  return result;
}

/** Pure builder from a serialized moddle graph; no bpmn-js runtime required. */
export function buildProcessGraph(
  graph: SerializedDefinitions,
  version = 1,
  xml?: string
): ProcessGraph {
  const rawRefs = xml ? xmlRefs(xml) : new Map<string, { sourceRef?: string; sourceRefs?: string[]; targetRef?: string }>();
  const byKey = new Map<string, SerializedNode>();
  const idByKey = new Map<string, string>();
  const serializedById = new Map<string, SerializedNode>();
  for (const node of graph.nodes) {
    byKey.set(node.id, node);
    if (typeof node.props.id === 'string') {
      idByKey.set(node.id, node.props.id);
      serializedById.set(node.props.id, node);
    }
  }

  const nodes: ProcessNode[] = [];
  const edges: ProcessEdge[] = [];
  const issues: GraphIssue[] = [];
  const seenIds = new Set<string>();
  const nodeById = new Map<string, ProcessNode>();

  for (const node of graph.nodes) {
    if (!node.type.startsWith('bpmn:') || node.type.endsWith('Label') || node.type.endsWith('EventDefinition') || SKIP_TYPES.has(node.type)) continue;
    if (EDGE_KINDS[node.type]) continue;
    const id = typeof node.props.id === 'string' ? node.props.id : node.id;
    if (seenIds.has(id)) {
      issues.push({ code: 'DUPLICATE_ID', id });
      continue;
    }
    seenIds.add(id);
    const documentation = refs(node.props.documentation)
      .map((docKey) => text(byKey.get(docKey)?.props.text))
      .filter(Boolean)
      .join('\n');
    const parentId = node.parent ? idByKey.get(node.parent) : undefined;
    const eventDefinitions: EventDefinitionInfo[] = refs(node.props.eventDefinitions)
      .map((key) => {
        const definition = byKey.get(key);
        if (!definition) return null;
        return {
          type: definition.type,
          name: text(definition.props.name),
          refId:
            refOf(definition, 'messageRef') ??
            refOf(definition, 'errorRef') ??
            refOf(definition, 'signalRef') ??
            refOf(definition, 'escalationRef') ??
            undefined,
          activityRef: refOf(definition, 'activityRef') ?? undefined,
          waitForCompletion:
            typeof definition.props.waitForCompletion === 'boolean'
              ? definition.props.waitForCompletion
              : undefined,
          condition: text(byKey.get(ref(definition.props.conditionExpression ?? definition.props.condition) ?? '')?.props.body),
          parallelMultiple: typeof definition.props.parallelMultiple === 'boolean' ? definition.props.parallelMultiple : undefined
        };
      })
      .filter(Boolean) as EventDefinitionInfo[];

    const item: ProcessNode = {
      id,
      type: node.type,
      kind: nodeKind(node.type),
      name: normalize(text(node.props.name)),
      documentation: normalize(documentation),
      parentId,
      processRef: refOf(node, 'processRef') ?? undefined,
      laneIds: [],
      incoming: [],
      outgoing: [],
      eventDefinitions,
      attachedToRefId: refOf(node, 'attachedToRef') ?? undefined,
      parallelMultiple: typeof node.props.parallelMultiple === 'boolean' ? node.props.parallelMultiple : undefined,
      cancelActivity:
        typeof node.props.cancelActivity === 'boolean' ? node.props.cancelActivity : undefined,
      isInterrupting:
        typeof node.props.isInterrupting === 'boolean' ? node.props.isInterrupting : undefined,
      isForCompensation: Boolean(node.props.isForCompensation),
      isAdHoc: node.type === 'bpmn:AdHocSubProcess' || Boolean(node.props.isAdHoc),
      triggeredByEvent: Boolean(node.props.triggeredByEvent),
      isCompensationHandler: Boolean(node.props.isForCompensation)
    };
    nodes.push(item);
    nodeById.set(id, item);
  }

  // Lanes reference their members by flowNodeRef, possibly nested.
  for (const node of graph.nodes) {
    if (node.type !== 'bpmn:Lane') continue;
    const laneId = idByKey.get(node.id);
    if (!laneId) continue;
    const chain: string[] = [laneId];
    let parent = node.parent ? byKey.get(node.parent) : undefined;
    while (parent) {
      if (parent.type === 'bpmn:Lane') {
        const id = idByKey.get(parent.id);
        if (id) chain.unshift(id);
      }
      parent = parent.parent ? byKey.get(parent.parent) : undefined;
    }
    const lane = nodeById.get(laneId);
    if (lane) {
      const outerLane = chain.length > 1 ? chain[chain.length - 2] : undefined;
      let owner = node.parent ? byKey.get(node.parent) : undefined;
      while (owner && owner.type !== 'bpmn:Process' && owner.type !== 'bpmn:Lane') {
        owner = owner.parent ? byKey.get(owner.parent) : undefined;
      }
      lane.parentId = outerLane ?? (owner?.type === 'bpmn:Process' ? idByKey.get(owner.id) : undefined);
    }
    for (const memberKey of refs(node.props.flowNodeRef)) {
      const memberId = idByKey.get(memberKey);
      if (!memberId) continue;
      const member = nodeById.get(memberId);
      if (member) member.laneIds = [...chain];
    }
  }
  for (const node of nodes) {
    if (node.laneIds.length) node.role = node.laneIds.map((id) => nodeById.get(id)?.name ?? id).join(' / ');
  }

  // Edges are authoritative via sourceRef/targetRef, not <incoming>/<outgoing> tags.
  for (const node of graph.nodes) {
    const kind = EDGE_KINDS[node.type];
    if (!kind) continue;
    const id = typeof node.props.id === 'string' ? node.props.id : node.id;
    if (seenIds.has(id)) {
      issues.push({ code: 'DUPLICATE_ID', id });
      continue;
    }
    seenIds.add(id);
    const raw = rawRefs.get(id);
    const rawSource = node.props.sourceRef;
    const sourceIds = Array.isArray(rawSource) ? refs(rawSource) :
      raw?.sourceRefs?.length ? raw.sourceRefs :
      [refOf(node, 'sourceRef') ?? raw?.sourceRef].filter((value): value is string => Boolean(value));
    const sourceId = sourceIds[0];
    const targetId = refOf(node, 'targetRef') ?? raw?.targetRef;
    for (const source of sourceIds) {
      if (!nodeById.has(source)) issues.push({ code: 'DANGLING_SOURCE', id: source, edgeId: id });
    }
    if (targetId && !nodeById.has(targetId)) issues.push({ code: 'DANGLING_TARGET', id: targetId, edgeId: id });
    edges.push({
      id,
      type: node.type,
      kind,
      sourceId,
      sourceIds: sourceIds.length > 1 ? sourceIds : undefined,
      targetId,
      name: normalize(text(node.props.name)),
      condition: normalize(text(byKey.get(ref(node.props.conditionExpression) ?? '')?.props.body)),
      parentId: node.parent ? idByKey.get(node.parent) : undefined
    });
  }

  const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
  for (const edge of edges) {
    if (edge.kind !== 'sequence') continue;
    if (edge.sourceId && nodeById.has(edge.sourceId)) nodeById.get(edge.sourceId)!.outgoing.push(edge.id);
    if (edge.targetId && nodeById.has(edge.targetId)) nodeById.get(edge.targetId)!.incoming.push(edge.id);
  }
  for (const node of nodes) {
    const serialized = serializedById.get(node.id);
    const defaultId = serialized ? refOf(serialized, 'default') : null;
    if (defaultId && edgeById.has(defaultId)) {
      node.defaultFlowId = defaultId;
      edgeById.get(defaultId)!.isDefault = true;
    }
  }

  const definitions = graph.nodes.find((node) => node.type === 'bpmn:Definitions');
  const rootIds = definitions ? refs(definitions.props.rootElements).map((key) => idByKey.get(key) ?? key) : [];

  return { version, rootIds, nodes, edges, issues };
}
