import type { ProcessGraph, ProcessGraphIndex } from './types';

const indexCache = new WeakMap<ProcessGraph, { version: number; index: ProcessGraphIndex }>();

/** Cached lookup tables over a semantic graph; ordered maps preserve XML order. */
export function buildIndex(graph: ProcessGraph): ProcessGraphIndex {
  const cached = indexCache.get(graph);
  if (cached?.version === graph.version) return cached.index;
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const edgeById = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const children = new Map<string, string[]>();
  const outgoingSeq = new Map<string, string[]>();
  const incomingSeq = new Map<string, string[]>();

  for (const node of graph.nodes) {
    if (node.parentId) {
      const list = children.get(node.parentId) ?? [];
      list.push(node.id);
      children.set(node.parentId, list);
    }
  }
  for (const node of graph.nodes) {
    outgoingSeq.set(node.id, node.outgoing);
    incomingSeq.set(node.id, node.incoming);
  }

  const scopeOf = (id: string): string | undefined => {
    let current = nodeById.get(id);
    while (current?.parentId) {
      const parent = nodeById.get(current.parentId);
      if (!parent) return current.parentId;
      if (parent.kind === 'process' || ['bpmn:SubProcess', 'bpmn:AdHocSubProcess', 'bpmn:Transaction'].includes(parent.type)) return parent.id;
      current = parent;
    }
    return current?.id;
  };

  const lanePathOf = (id: string): string[] => nodeById.get(id)?.laneIds ?? [];

  const index = { graph, nodeById, edgeById, children, outgoingSeq, incomingSeq, scopeOf, lanePathOf };
  indexCache.set(graph, { version: graph.version, index });
  return index;
}

export { analyzeSese } from './sese';
export type { SeseReason, SeseReasonCode, SeseReport } from './sese';
export { buildSemanticStructure } from './structure';
