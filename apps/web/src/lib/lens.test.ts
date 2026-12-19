import { describe, expect, it } from 'vitest';
import { lensMap } from './lens';

describe('mapa de refração do vidro', () => {
  const [width, height] = [80, 40];
  const map = lensMap(width, height, 20, 12);
  const at = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return [map[i]!, map[i + 1]!];
  };

  it('não desvia nada no meio', () => {
    expect(at(40, 20)).toEqual([128, 128]);
  });

  it('desvia para dentro em cada borda', () => {
    expect(at(0, 20)[0]).toBeGreaterThan(200);
    expect(at(79, 20)[0]).toBeLessThan(56);
    expect(at(40, 0)[1]).toBeGreaterThan(200);
    expect(at(40, 39)[1]).toBeLessThan(56);
  });

  it('desvia menos quanto mais longe do contorno', () => {
    expect(at(40, 0)[1]).toBeGreaterThan(at(40, 5)[1]!);
    expect(at(40, 5)[1]).toBeGreaterThan(at(40, 10)[1]!);
  });
});
