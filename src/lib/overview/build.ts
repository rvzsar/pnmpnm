import type { SerializedDefinitions, SerializedNode } from '../bpmn/moddleGraph';
import { contentBounds } from '../minimap/geometry';
import type {
  OverviewData,
  OverviewEdge,
  OverviewEntry,
  OverviewPoint,
  OverviewQualityNode,
  OverviewShape
} from './types';

const NON_ELEMENTS = new Set([
  'bpmn:Definitions',
  'bpmn:Process',
  'bpmn:Collaboration',
  'bpmn:Documentation'
]);

function ref(value: unknown): string | null {
  if (value && typeof value === 'object' && '$ref' in value) {
    const id = (value as { $ref: unknown }).$ref;
    return typeof id === 'string' ? id : null;
  }
  return null;
}

function number(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function refs(value: unknown): string[] {
  return list(value)
    .map(ref)
    .filter((id): id is string => Boolean(id));
}


function extensionKey(value: unknown, byId: Map<string, SerializedNode>): string {
  return refs(value)
    .map((id) => {
      const node = byId.get(id);
      if (!node) return '';
      const props = Object.keys(node.props)
        .sort()
        .map((key) => `${key}=${text(node.props[key])}`)
        .join(',');
      return `${node.type}(${props})`;
    })
    .filter(Boolean)
    .sort()
    .join('|');
}

/** Builds lightweight, DOM-free geometry and search data from a parsed graph. */
export function buildOverview(graph: SerializedDefinitions): OverviewData {
  const byId = new Map<string, SerializedNode>();
  for (const node of graph.nodes) byId.set(node.id, node);

  const shapes: OverviewShape[] = [];
  const edges: OverviewEdge[] = [];
  const entries: OverviewEntry[] = [];
  const quality: OverviewQualityNode[] = [];

  for (const node of graph.nodes) {
    if (node.type.endsWith('BPMNShape')) {
      const elementId = ref(node.props.bpmnElement);
      const boundsNode = byId.get(ref(node.props.bounds) ?? '');
      const element = byId.get(elementId ?? '');
      if (!elementId || !boundsNode || !element) continue;
      shapes.push({
        id: node.id,
        elementId: element.props.id ? String(element.props.id) : elementId,
        type: element.type,
        name: text(element.props.name),
        x: number(boundsNode.props.x),
        y: number(boundsNode.props.y),
        width: number(boundsNode.props.width),
        height: number(boundsNode.props.height),
        parentId: element.parent
      });
      continue;
    }

    if (node.type.endsWith('BPMNEdge')) {
      const elementId = ref(node.props.bpmnElement);
      const element = byId.get(elementId ?? '');
      if (!elementId || !element) continue;
      const points: OverviewPoint[] = [];
      for (const pointId of refs(node.props.waypoint)) {
        const point = byId.get(pointId);
        if (point) points.push({ x: number(point.props.x), y: number(point.props.y) });
      }
      if (points.length < 2) continue;
      edges.push({
        id: node.id,
        elementId: element.props.id ? String(element.props.id) : elementId,
        type: element.type,
        points,
        sourceId: ref(element.props.sourceRef) ?? undefined,
        targetId: ref(element.props.targetRef) ?? undefined,
        parentId: element.parent
      });
      continue;
    }

    if (node.type.startsWith('bpmndi:') || node.type.startsWith('dc:') || node.type.startsWith('di:')) {
      continue;
    }
    if (NON_ELEMENTS.has(node.type) || node.type.endsWith('Label')) continue;

    const id = node.props.id ? String(node.props.id) : node.id;
    if (typeof node.props.id !== 'string') continue;

    const documentation = refs(node.props.documentation)
      .map((docId) => text(byId.get(docId)?.props.text))
      .filter(Boolean)
      .join('\n');

    const conditionNode = byId.get(ref(node.props.conditionExpression) ?? '');
    entries.push({
      id,
      name: text(node.props.name),
      type: node.type,
      documentation,
      parentId: node.parent,
      condition: text(conditionNode?.props.body),
      isDefault: Boolean(ref(node.props.default)),
      extensionKey: extensionKey(node.props.extensionElements, byId)
    });

    quality.push({
      id,
      type: node.type,
      incoming: refs(node.props.incoming).map((target) => ({ target: { id: target } })),
      outgoing: refs(node.props.outgoing).map((target) => ({
        source: { id },
        target: { id: target }
      }))
    });
  }

  return {
    shapes,
    edges,
    entries,
    quality,
    bounds: contentBounds(shapes, edges.map((edge) => edge.points)),
    size: shapes.length + edges.length
  };
}
