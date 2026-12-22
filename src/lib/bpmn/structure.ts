export interface FlatStructureNode {
  node: StructureNode;
  depth: number;
}

export interface StructureNode {
  id: string;
  name: string;
  type: string;
  children: StructureNode[];
}

interface ElementLike {
  id: string;
  type: string;
  parent?: ElementLike;
  labelTarget?: unknown;
  businessObject?: { name?: string };
}

const SKIP = new Set(['bpmn:SequenceFlow', 'bpmn:Association', 'bpmn:MessageFlow']);

/** Plain hierarchy for the navigation tree; never stores modeler elements. */
export function buildStructure(elements: ElementLike[]): StructureNode[] {
  const byId = new Map<string, StructureNode>();
  const nodes: StructureNode[] = [];

  for (const element of elements) {
    if (!element.id || element.labelTarget || SKIP.has(element.type)) continue;
    if (!element.type.startsWith('bpmn:') || element.type.endsWith('Label')) continue;
    const node: StructureNode = {
      id: element.id,
      name: element.businessObject?.name?.trim() || element.type.replace('bpmn:', ''),
      type: element.type,
      children: []
    };
    byId.set(element.id, node);
  }

  for (const element of elements) {
    const node = byId.get(element.id);
    if (!node) continue;
    const parent = element.parent ? byId.get(element.parent.id) : undefined;
    if (parent) parent.children.push(node);
    else nodes.push(node);
  }

  return nodes;
}

export function flattenStructure(nodes: StructureNode[], depth = 0): FlatStructureNode[] {
  const result: FlatStructureNode[] = [];
  for (const node of nodes) {
    result.push({ node, depth });
    if (node.children.length) result.push(...flattenStructure(node.children, depth + 1));
  }
  return result;
}
