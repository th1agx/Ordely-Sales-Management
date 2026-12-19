import { describe, expect, it } from 'vitest';
import { curve } from './charts';

describe('curva dos gráficos', () => {
  it('passa pelos pontos e não passa do valor deles', () => {
    const points: [number, number][] = [
      [0, 100],
      [30, 100],
      [60, 10],
      [90, 100],
    ];
    const d = curve(points);
    for (const [x, y] of points) expect(d).toContain(`${x.toFixed(1)},${y.toFixed(1)}`);
    const heights = [...d.matchAll(/,(-?[\d.]+)/g)].map((match) => Number(match[1]));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...heights)).toBeLessThanOrEqual(100);
  });

  it('sem pontos, não desenha nada', () => {
    expect(curve([])).toBe('');
  });
});
