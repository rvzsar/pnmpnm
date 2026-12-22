import { describe, expect, it } from 'vitest';
import { buildStructure, flattenStructure } from './structure';

const el = (id: string, type: string, parent?: unknown, name?: string) => ({
  id, type, parent, businessObject: name ? { name } : undefined
});

describe('buildStructure', () => {
  it('builds a plain nested tree and skips flows and labels', () => {
    const process = el('P', 'bpmn:Process');
    const lane = el('L', 'bpmn:Lane', process, 'Роль');
    const task = el('T', 'bpmn:Task', lane, 'Шаг');
    const flow = el('F', 'bpmn:SequenceFlow', process);

    const tree = buildStructure([process, lane, task, flow] as never[]);

    expect(tree).toHaveLength(1);
    expect(tree[0].children[0].name).toBe('Роль');
    expect(tree[0].children[0].children[0].id).toBe('T');
    expect(flattenStructure(tree).map((item) => item.depth)).toEqual([0, 1, 2]);
  });
});
