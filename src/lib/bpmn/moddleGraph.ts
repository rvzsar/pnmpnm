export interface SerializedNode {
  id: string;
  type: string;
  props: Record<string, unknown>;
  attrs?: Record<string, string>;
  parent?: string;
}

export interface SerializedDefinitions {
  root: string;
  nodes: SerializedNode[];
}

interface ModdleLike {
  $type?: string;
  id?: unknown;
  $attrs?: Record<string, string>;
  $parent?: ModdleLike;
  [key: string]: unknown;
}

/**
 * Converts a moddle definitions graph into a plain, reference-safe structure
 * that can cross a worker boundary. Moddle elements keep references in
 * non-enumerable properties and expose methods on their prototype, so neither
 * structured clone nor JSON preserves a usable graph on its own.
 *
 * Traversal is iterative: a long chain of sequence flows would overflow the
 * stack with a recursive walk.
 */
export function serializeModdleGraph(root: ModdleLike): SerializedDefinitions {
  const nodes: SerializedNode[] = [];
  const index = new Map<string, SerializedNode>();
  const keys = new WeakMap<object, string>();
  const used = new Set<string>();
  const pending: ModdleLike[] = [root];
  let generated = 0;

  const keyOf = (object: ModdleLike): string => {
    let key = keys.get(object);
    if (!key) {
      if (typeof object.id === 'string' && object.id && !used.has(object.id)) {
        key = object.id;
      } else {
        // '$' cannot appear in a valid XML id, so generated keys cannot clash.
        do {
          key = `$generated_${generated++}`;
        } while (used.has(key));
      }
      keys.set(object, key);
      used.add(key);
    }
    return key;
  };

  const encode = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(encode);
    if (value && typeof value === 'object') return { $ref: keyOf(value as ModdleLike) };
    return value;
  };

  const collect = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) collect(item);
      return;
    }
    if (value && typeof value === 'object') pending.push(value as ModdleLike);
  };

  while (pending.length) {
    const object = pending.pop()!;
    const key = keyOf(object);
    if (index.has(key)) continue;
    if (typeof object.$type !== 'string' || !object.$type) {
      throw new Error('Cannot serialize a moddle node without a type');
    }

    const props: Record<string, unknown> = {};
    const node: SerializedNode = { id: key, type: object.$type, props };
    index.set(key, node);
    nodes.push(node);

    for (const name of Object.getOwnPropertyNames(object)) {
      if (name === '$type' || name === '$attrs' || name === '$parent') continue;
      const value = object[name];
      props[name] = encode(value);
      collect(value);
    }

    const attrs = object.$attrs;
    if (attrs && Object.keys(attrs).length) node.attrs = { ...attrs };
    if (object.$parent) {
      node.parent = keyOf(object.$parent);
      pending.push(object.$parent);
    }
  }

  return { root: keyOf(root), nodes };
}
