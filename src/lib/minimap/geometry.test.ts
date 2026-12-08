import { describe, expect, it } from 'vitest';
import {
  contentBounds,
  fitBounds,
  intersectRect,
  mapRect,
  toDiagram,
  toMinimap
} from './geometry';

describe('minimap geometry', () => {
  it('unions shape and edge bounds', () => {
    expect(
      contentBounds(
        [{ x: 10, y: 20, width: 30, height: 40 }],
        [[{ x: 60, y: 0 }, { x: 80, y: 90 }]]
      )
    ).toEqual({ x: 10, y: 0, width: 70, height: 90 });
  });

  it('returns null for an empty diagram', () => {
    expect(contentBounds([])).toBeNull();
  });

  it('fits content with padding and centers it', () => {
    const transform = fitBounds({ x: 0, y: 0, width: 100, height: 100 }, 200, 120, 10);

    expect(transform.scale).toBeCloseTo(1);
    expect(toMinimap({ x: 0, y: 0 }, transform)).toEqual({ x: 50, y: 10 });
    expect(toMinimap({ x: 100, y: 100 }, transform)).toEqual({ x: 150, y: 110 });
  });

  it('round-trips points between diagram and minimap space', () => {
    const transform = fitBounds({ x: -40, y: 25, width: 300, height: 180 }, 180, 120, 6);
    const point = { x: 123.5, y: -12.25 };
    const roundTrip = toDiagram(toMinimap(point, transform), transform);

    expect(roundTrip.x).toBeCloseTo(point.x);
    expect(roundTrip.y).toBeCloseTo(point.y);
  });

  it('maps and clips rectangles to the minimap', () => {
    const transform = fitBounds({ x: 0, y: 0, width: 100, height: 100 }, 100, 100, 0);
    const mapped = mapRect({ x: 10, y: 20, width: 40, height: 30 }, transform);

    expect(mapped).toEqual({ x: 10, y: 20, width: 40, height: 30 });
    expect(intersectRect(mapped, { x: 0, y: 0, width: 25, height: 100 })).toEqual({
      x: 10,
      y: 20,
      width: 15,
      height: 30
    });
    expect(intersectRect(mapped, { x: 60, y: 0, width: 20, height: 20 })).toBeNull();
  });
});
