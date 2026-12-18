import type { SerializedDefinitions, SerializedNode } from './moddleGraph';

interface ModdleFactory {
  create(type: string, attrs?: Record<string, unknown>): unknown;
}

/**
 * Rebuilds real moddle elements from the worker's plain graph. The factory is
 * the modeler's own moddle instance, so no second moddle copy is bundled into
 * the main entry point.
 */
export function hydrateModdleGraph(data: SerializedDefinitions, instance: ModdleFactory): unknown {
  const created = new Map<string, Record<string, unknown>>();

  for (const node of data.nodes) {
    created.set(node.id, instance.create(node.type, {}) as Record<string, unknown>);
  }

  const decode = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(decode);
    if (value && typeof value === 'object' && '$ref' in value) {
      return created.get((value as { $ref: string }).$ref);
    }
    return value;
  };

  const parentOf = (node: SerializedNode) => (node.parent ? created.get(node.parent) : undefined);

  for (const node of data.nodes) {
    const element = created.get(node.id);
    if (!element) throw new Error(`Missing moddle node ${node.id}`);
    for (const [name, value] of Object.entries(node.props)) element[name] = decode(value);
    if (node.attrs) {
      const attrs = (element as { $attrs: Record<string, string> }).$attrs;
      for (const [name, value] of Object.entries(node.attrs)) attrs[name] = value;
    }
    const parent = parentOf(node);
    if (parent) element.$parent = parent;
  }

  const root = created.get(data.root);
  if (!root) throw new Error('Missing root moddle node');
  return root;
}
