import type { OverviewData } from './types';

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;'
  })[char] ?? char);
}

/** Exports the overview without importing the whole diagram into SVG DOM. */
export function overviewToSvg(data: OverviewData): string {
  const bounds = data.bounds ?? { x: 0, y: 0, width: 1, height: 1 };
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">`,
    `<rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="#ffffff"/>`
  ];

  for (const edge of data.edges) {
    const points = edge.points.map((point) => `${point.x},${point.y}`).join(' ');
    parts.push(
      `<polyline points="${points}" fill="none" stroke="#94a3b8" stroke-width="1.5"/>`
    );
  }

  for (const shape of data.shapes) {
    const common = `fill="#64748b" stroke="#ffffff" stroke-width="1"`;
    if (shape.type.includes('Event')) {
      parts.push(
        `<ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" ${common}/>`
      );
    } else if (shape.type.includes('Gateway')) {
      const points = [
        `${shape.x + shape.width / 2},${shape.y}`,
        `${shape.x + shape.width},${shape.y + shape.height / 2}`,
        `${shape.x + shape.width / 2},${shape.y + shape.height}`,
        `${shape.x},${shape.y + shape.height / 2}`
      ].join(' ');
      parts.push(`<polygon points="${points}" ${common}/>`);
    } else {
      parts.push(
        `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" ${common}/>`
      );
    }
  }

  for (const shape of data.shapes) {
    if (!shape.name) continue;
    parts.push(
      `<text x="${shape.x + shape.width / 2}" y="${shape.y - 4}" font-family="sans-serif" font-size="12" text-anchor="middle">${escapeXml(shape.name)}</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
