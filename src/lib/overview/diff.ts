import type { OverviewData } from '../overview/types';

export interface DiffEntry {
  id: string;
  name: string;
  type: string;
  kind: 'added' | 'removed' | 'changed';
}

export interface DiffSummary {
  entries: DiffEntry[];
  added: number;
  removed: number;
  changed: number;
}

function geometry(data: OverviewData): Map<string, string> {
  const result = new Map<string, string>();
  for (const shape of data.shapes) {
    result.set(shape.elementId, [shape.x, shape.y, shape.width, shape.height].join(','));
  }
  for (const edge of data.edges) {
    result.set(
      edge.elementId,
      edge.points.map((point) => `${point.x},${point.y}`).join(';')
    );
  }
  return result;
}

/** Compares two parsed diagrams without touching the modeler. */
export function diffOverviews(before: OverviewData, after: OverviewData): DiffSummary {
  const oldEntries = new Map(before.entries.map((entry) => [entry.id, entry]));
  const newEntries = new Map(after.entries.map((entry) => [entry.id, entry]));
  const oldGeometry = geometry(before);
  const newGeometry = geometry(after);
  const entries: DiffEntry[] = [];
  let added = 0;
  let removed = 0;
  let changed = 0;

  for (const [id, entry] of newEntries) {
    const previous = oldEntries.get(id);
    if (!previous) {
      added += 1;
      entries.push({ id, name: entry.name, type: entry.type, kind: 'added' });
      continue;
    }
    if (
      previous.name !== entry.name ||
      previous.type !== entry.type ||
      previous.documentation !== entry.documentation ||
      oldGeometry.get(id) !== newGeometry.get(id)
    ) {
      changed += 1;
      entries.push({ id, name: entry.name, type: entry.type, kind: 'changed' });
    }
  }

  for (const [id, entry] of oldEntries) {
    if (!newEntries.has(id)) {
      removed += 1;
      entries.push({ id, name: entry.name, type: entry.type, kind: 'removed' });
    }
  }

  return { entries, added, removed, changed };
}
