import type { ProcessGraph, ProcessNode } from './types';
import type { StructureNode } from '../bpmn/structure';

const SKIP = new Set(['bpmn:SequenceFlow', 'bpmn:MessageFlow', 'bpmn:Association']);

/** Build a plain navigation tree from semantic parents and lane membership. */
export function buildSemanticStructure(graph: ProcessGraph): StructureNode[] {
  const byId = new Map<string, StructureNode>();
  const parentOf = new Map<string, string>();
  for (const node of graph.nodes) {
    if (!node.id || SKIP.has(node.type) || node.type.endsWith('Label')) continue;
    byId.set(node.id, { id: node.id, name: node.name || node.type.replace('bpmn:', ''), type: node.type, children: [] });
    if (node.laneIds.length && node.laneIds[node.laneIds.length - 1] !== node.id) {
      // flowNodeRef membership is authoritative for its lane placement even
      // when the moddle containment parent is the process rather than lane.
      parentOf.set(node.id, node.laneIds[node.laneIds.length - 1]);
    } else if (node.parentId) {
      parentOf.set(node.id, node.parentId);
    }
  }

  // Display a participant's referenced process beneath the pool rather than
  // as a second top-level root. A process remains standalone if unreferenced.
  const processById = new Map(graph.nodes.filter((node) => node.kind === 'process').map((node) => [node.id, node]));
  for (const participant of graph.nodes) {
    if (participant.kind !== 'participant' || !participant.processRef || !processById.has(participant.processRef)) continue;
    if (!parentOf.has(participant.processRef)) parentOf.set(participant.processRef, participant.id);
  }

  const roots: StructureNode[] = [];
  for (const node of graph.nodes) {
    const view = byId.get(node.id);
    if (!view) continue;
    const parentId = parentOf.get(node.id);
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent && parent.id !== view.id) parent.children.push(view);
    else roots.push(view);
  }
  return roots;
}
