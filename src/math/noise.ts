import { seededRandom } from './random';

const GRID = 64;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Ruido de valor suave, de 0 a 1, con una celda por unidad. Se repite cada 64 y es siempre el mismo para cada semilla. */
export function valueNoise(seed: number): (x: number, y: number) => number {
  const random = seededRandom(seed), grid = Float32Array.from({ length: GRID * GRID }, () => random());
  const at = (x: number, y: number): number => grid[(x & (GRID - 1)) + (y & (GRID - 1)) * GRID];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}
