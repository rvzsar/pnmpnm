import { describe, expect, it } from 'vitest';
import { cleanBpmnSvg, parseSvgSize } from './imageExport';

describe('image export helpers', () => {
  it('strips the bpmn-js generator comment', () => {
    const svg = '<!-- created with bpmn-js / http://bpmn.io -->\n<svg></svg>';
    expect(cleanBpmnSvg(svg)).toBe('<svg></svg>');
  });

  it('reads width and height from the svg root', () => {
    expect(parseSvgSize('<svg width="110" height="90" viewBox="345 195 110 90"></svg>')).toEqual({
      width: 110,
      height: 90
    });
  });

  it('falls back to the viewBox', () => {
    expect(parseSvgSize('<svg viewBox="0 0 320 200"></svg>')).toEqual({ width: 320, height: 200 });
  });

  it('falls back to a default size', () => {
    expect(parseSvgSize('<svg></svg>')).toEqual({ width: 800, height: 600 });
  });
});