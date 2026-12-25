import { describe, expect, it } from 'vitest';
import { RIVALS, SHIPS } from '../src/race/roster';
import { LIVERY_NAMES, designOf, liveryOf, shipGeometry } from '../src/rendering/shipModel';

describe('naves', () => {
  it.each(SHIPS.map((s, ship) => ({ name: s.name, ship })))('$name tiene un modelo de su tamaño, con las toberas a popa y ligero de triángulos', ({ ship }) => {
    const geometry = shipGeometry({ ship, livery: 0 });
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    for (const value of [...min.toArray(), ...max.toArray()]) expect(Number.isFinite(value)).toBe(true);
    // Todas ocupan más o menos lo mismo que la caja con la que chocan; el Zorro es la más estrecha y el Cuervo, la más ancha.
    expect(max.x - min.x).toBeGreaterThan(30);
    expect(max.x - min.x).toBeLessThan(59);
    expect(max.x + min.x).toBeCloseTo(0, 0);
    expect(max.z - min.z).toBeLessThan(105);
    expect(geometry.index!.count / 3).toBeLessThan(3700);
    for (const { x, z } of designOf({ ship, livery: 0 }).nozzles.slice(0, 2)) {
      expect(z).toBeGreaterThan(0);
      expect(Math.abs(x)).toBeLessThan(max.x);
    }
  });

  it('cada una sale de fábrica con su propia pintura y admite las demás', () => {
    const own = SHIPS.map((_, ship) => liveryOf({ ship, livery: 0 }).hull);
    expect(new Set(own).size).toBe(SHIPS.length);
    LIVERY_NAMES.forEach((_, livery) => expect(liveryOf({ ship: 0, livery }).hull).toBeTypeOf('number'));
  });

  it('los rivales las usan todas y no hay dos iguales en la parrilla', () => {
    expect(new Set(RIVALS.map((r) => r.ship)).size).toBe(Math.min(SHIPS.length, RIVALS.length));
    expect(new Set(RIVALS.map((r) => `${r.ship}.${r.livery}`)).size).toBe(RIVALS.length);
    for (const { ship, livery } of RIVALS) {
      expect(SHIPS[ship]).toBeDefined();
      expect(LIVERY_NAMES[livery]).toBeDefined();
    }
  });
});
