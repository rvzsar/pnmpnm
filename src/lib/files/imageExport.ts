const BPMN_GENERATOR_COMMENT = '<!-- created with bpmn-js / http://bpmn.io -->\n';

export function cleanBpmnSvg(svg: string): string {
  return svg.replace(BPMN_GENERATOR_COMMENT, '');
}

export function parseSvgSize(svg: string): { width: number; height: number } {
  const root = svg.match(/<svg\b[^>]*>/i)?.[0] ?? '';

  const width = Number.parseFloat((root.match(/\bwidth="([^"]+)"/) || [])[1] || '');
  const height = Number.parseFloat((root.match(/\bheight="([^"]+)"/) || [])[1] || '');

  if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
    return { width, height };
  }

  const viewBox = ((root.match(/\bviewBox="([^"]+)"/) || [])[1] || '').split(/[\s,]+/).map(Number);
  if (viewBox.length === 4 && viewBox[2] > 0 && viewBox[3] > 0) {
    return { width: viewBox[2], height: viewBox[3] };
  }

  return { width: 800, height: 600 };
}

export async function svgToPng(svg: string, scale = 2): Promise<Blob> {
  const { width, height } = parseSvgSize(svg);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));

  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable');

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))),
        'image/png'
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Не удалось отрисовать SVG'));
    image.src = url;
  });
}