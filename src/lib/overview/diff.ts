import type { OverviewData, OverviewShape } from '../overview/types';

export interface DiffFlags {
  semantic: boolean;
  moved: boolean;
  resized: boolean;
}

export interface DiffEntry extends DiffFlags {
  id: string;
  name: string;
  type: string;
  added?: boolean;
  removed?: boolean;
  dx?: number;
  dy?: number;
}

export interface MoveGroup {
  dx: number;
  dy: number;
  count: number;
  ids: string[];
}

export interface DiffSummary {
  entries: DiffEntry[];
  moveGroups: MoveGroup[];
  added: number;
  removed: number;
  changed: number;
  moved: number;
  resized: number;
}

const TOLERANCE = 1;

function norm(value?: string): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function changed(a: number, b: number): boolean {
  return Math.abs(a - b) >= TOLERANCE;
}

function relative(shape: OverviewShape, shapes: Map<string, OverviewShape>) {
  const parent = shape.parentId ? shapes.get(shape.parentId) : undefined;
  return {
    x: shape.x - (parent?.x ?? 0),
    y: shape.y - (parent?.y ?? 0),
    width: shape.width,
    height: shape.height,
    parentId: shape.parentId
  };
}

function entrySemanticChanged(a: OverviewData['entries'][number], b: OverviewData['entries'][number]): boolean {
  return (
    norm(a.name) !== norm(b.name) ||
    a.type !== b.type ||
    norm(a.documentation) !== norm(b.documentation) ||
    norm(a.condition) !== norm(b.condition) ||
    Boolean(a.isDefault) !== Boolean(b.isDefault) ||
    a.parentId !== b.parentId ||
    norm(a.extensionKey) !== norm(b.extensionKey)
  );
}

/** Semantic diff separated from layout, with parent-relative coordinates and flags. */
export function diffOverviews(before: OverviewData, after: OverviewData): DiffSummary {
  const oldEntries = new Map(before.entries.map((entry) => [entry.id, entry]));
  const newEntries = new Map(after.entries.map((entry) => [entry.id, entry]));
  const oldShapes = new Map(before.shapes.map((shape) => [shape.elementId, shape]));
  const newShapes = new Map(after.shapes.map((shape) => [shape.elementId, shape]));
  const oldEdges = new Map(before.edges.map((edge) => [edge.elementId, edge]));
  const newEdges = new Map(after.edges.map((edge) => [edge.elementId, edge]));

  const entries: DiffEntry[] = [];
  const counts = { added: 0, removed: 0, changed: 0, moved: 0, resized: 0 };

  for (const [id, entry] of newEntries) {
    const previous = oldEntries.get(id);
    if (!previous) {
      counts.added += 1;
      entries.push({ id, name: entry.name, type: entry.type, added: true, semantic: true, moved: false, resized: false });
      continue;
    }

    const oldEdge = oldEdges.get(id);
    const newEdge = newEdges.get(id);
    const edgeChanged = Boolean(
      oldEdge && newEdge && (oldEdge.sourceId !== newEdge.sourceId || oldEdge.targetId !== newEdge.targetId)
    );
    const semantic = entrySemanticChanged(previous, entry) || edgeChanged;

    const oldShape = oldShapes.get(id);
    const newShape = newShapes.get(id);
    let moved = false;
    let resized = false;
    let dx = 0;
    let dy = 0;
    if (oldShape && newShape) {
      const a = relative(oldShape, oldShapes);
      const b = relative(newShape, newShapes);
      dx = Math.round(b.x - a.x);
      dy = Math.round(b.y - a.y);
      moved = changed(a.x, b.x) || changed(a.y, b.y) || a.parentId !== b.parentId;
      resized = changed(a.width, b.width) || changed(a.height, b.height);
    }

    if (!semantic && !moved && !resized) continue;
    if (semantic) counts.changed += 1;
    if (moved) counts.moved += 1;
    if (resized) counts.resized += 1;
    entries.push({ id, name: entry.name, type: entry.type, semantic, moved, resized, dx, dy });
  }

  for (const [id, entry] of oldEntries) {
    if (newEntries.has(id)) continue;
    counts.removed += 1;
    entries.push({ id, name: entry.name, type: entry.type, removed: true, semantic: true, moved: false, resized: false });
  }

  const groups = new Map<string, MoveGroup>();
  for (const entry of entries) {
    if (!entry.moved || entry.semantic) continue;
    const key = `${entry.dx ?? 0}:${entry.dy ?? 0}`;
    const group = groups.get(key) ?? { dx: entry.dx ?? 0, dy: entry.dy ?? 0, count: 0, ids: [] };
    group.count += 1;
    group.ids.push(entry.id);
    groups.set(key, group);
  }

  return { entries, moveGroups: [...groups.values()].sort((a, b) => b.count - a.count), ...counts };
}
