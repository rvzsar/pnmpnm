export interface BreadcrumbNode {
  id: string;
  name: string;
  ancestors: string[];
}

/** Updates the drill-down path after a root.set event. */
export function updateBreadcrumbs(stack: BreadcrumbNode[], next: BreadcrumbNode | null): BreadcrumbNode[] {
  if (!next) return [];
  const current = stack[stack.length - 1];
  if (!current) return [next];
  if (current.id === next.id) return stack;
  if (next.ancestors.includes(current.id)) return [...stack, next];
  const index = stack.findIndex((item) => item.id === next.id);
  return index >= 0 ? stack.slice(0, index + 1) : [next];
}
