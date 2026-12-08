export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MinimapTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Bounding box of shapes and edge waypoints, or null for an empty diagram. */
export function contentBounds(
  rects: readonly Rect[],
  edges: readonly (readonly Point[])[] = []
): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const rect of rects) {
    if (!isFiniteRect(rect)) continue;
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }

  for (const edge of edges) {
    for (const point of edge) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY)
  };
}

/** Uniformly fits diagram bounds into a canvas with padding and centers it. */
export function fitBounds(
  bounds: Rect,
  width: number,
  height: number,
  padding = 8
): MinimapTransform {
  const availableWidth = Math.max(1, width - padding * 2);
  const availableHeight = Math.max(1, height - padding * 2);
  const scale = Math.min(
    availableWidth / Math.max(1, bounds.width),
    availableHeight / Math.max(1, bounds.height)
  );

  return {
    scale,
    offsetX: padding + (availableWidth - bounds.width * scale) / 2 - bounds.x * scale,
    offsetY: padding + (availableHeight - bounds.height * scale) / 2 - bounds.y * scale
  };
}

export function toMinimap(point: Point, transform: MinimapTransform): Point {
  return {
    x: point.x * transform.scale + transform.offsetX,
    y: point.y * transform.scale + transform.offsetY
  };
}

export function toDiagram(point: Point, transform: MinimapTransform): Point {
  return {
    x: (point.x - transform.offsetX) / transform.scale,
    y: (point.y - transform.offsetY) / transform.scale
  };
}

export function mapRect(rect: Rect, transform: MinimapTransform): Rect {
  const origin = toMinimap({ x: rect.x, y: rect.y }, transform);
  return {
    x: origin.x,
    y: origin.y,
    width: rect.width * transform.scale,
    height: rect.height * transform.scale
  };
}

export function intersectRect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);

  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

function isFiniteRect(rect: Rect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width >= 0 &&
    rect.height >= 0
  );
}
