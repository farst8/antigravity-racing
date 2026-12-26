import { describe, expect, it } from 'vitest';
import { FLEET, RIVALS, SHIPS, inService } from '../src/race/roster';
import { LIVERY_NAMES, designOf, liveryOf, shipGeometry } from '../src/rendering/shipModel';

describe('naves', () => {
  it.each(FLEET.map((ship) => ({ name: SHIPS[ship].name, ship })))('$name tiene un modelo de su tamaño, con las toberas a popa y ligero de triángulos', ({ ship }) => {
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
    const own = FLEET.map((ship) => liveryOf({ ship, livery: 0 }).hull);
    expect(new Set(own).size).toBe(FLEET.length);
    LIVERY_NAMES.forEach((_, livery) => expect(liveryOf({ ship: 0, livery }).hull).toBeTypeOf('number'));
  });

  it('las que se quitaron no salen en ningún sitio, y lo que se guardó con ellas pasa a otra', () => {
    expect(FLEET).toHaveLength(50);
    for (const ship of [2, 3, 4, 6, 8]) {
      expect(FLEET).not.toContain(ship);
      expect(SHIPS[inService(ship)]).toBeDefined();
    }
    for (const ship of FLEET) expect(inService(ship)).toBe(ship);
  });

  it('los rivales las usan todas y no hay dos iguales en la parrilla', () => {
    expect(new Set(RIVALS.map((r) => r.ship)).size).toBe(Math.min(FLEET.length, RIVALS.length));
    expect(new Set(RIVALS.map((r) => `${r.ship}.${r.livery}`)).size).toBe(RIVALS.length);
    for (const { ship, livery } of RIVALS) {
      expect(SHIPS[ship]).toBeDefined();
      expect(LIVERY_NAMES[livery]).toBeDefined();
    }
  });
});
