import { describe, expect, it } from 'vitest';
import { updateBreadcrumbs, type BreadcrumbNode } from './rootStack';

const root: BreadcrumbNode = { id: 'P', name: 'Процесс', ancestors: [] };
const child: BreadcrumbNode = { id: 'Sub', name: 'Подпроцесс', ancestors: ['P'] };

describe('updateBreadcrumbs', () => {
  it('pushes a child and pops back to the parent', () => {
    const drilldown = updateBreadcrumbs([root], child);
    expect(drilldown.map((item) => item.id)).toEqual(['P', 'Sub']);
    expect(updateBreadcrumbs(drilldown, root).map((item) => item.id)).toEqual(['P']);
  });

  it('resets when an unrelated root is opened', () => {
    const other: BreadcrumbNode = { id: 'P2', name: 'Другой', ancestors: [] };
    expect(updateBreadcrumbs([root, child], other).map((item) => item.id)).toEqual(['P2']);
  });
});
