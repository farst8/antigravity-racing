import { describe, expect, it } from 'vitest';
import { COURSES } from '../src/game/courses';
import { buildCircuit } from '../src/track/circuitBuilder';
import { createFrame, padSize } from '../src/track/track';

describe('trazados', () => {
  it.each(COURSES.map(({ id, circuit }) => [id, circuit] as const))('%s cierra la vuelta sin escalón en la meta', (_, circuit) => {
    const track = buildCircuit(circuit), a = createFrame(), b = createFrame();
    // Alrededor de la salida la pista es recta y llana: su dirección no cambia de golpe en ningún punto.
    for (let s = -900; s < 900; s += 60) {
      track.sample(track.wrap(s), a);
      track.sample(track.wrap(s + 60), b);
      expect(a.basis.forward.dot(b.basis.forward)).toBeGreaterThan(0.995);
    }
  });

  it.each(COURSES.map(({ id, circuit }) => [id, circuit] as const))('%s: los turbos crecen con la calzada, sin pisarse ni salirse', (_, circuit) => {
    const track = buildCircuit(circuit), { boostPads } = track.zones;
    boostPads.forEach((pad, i) => {
      const { halfWidth, bend } = track.sample(pad.start, createFrame());
      if (Math.abs(bend) < 0.001) expect(pad.halfWidth).toBeGreaterThanOrEqual(padSize(halfWidth).halfWidth - 1e-6);
      expect(Math.abs(pad.lateral) + pad.halfWidth).toBeLessThan(halfWidth);
      for (const other of boostPads.slice(i + 1)) {
        const together = track.wrap(other.start - pad.start) < pad.length || track.wrap(pad.start - other.start) < other.length;
        if (together) expect(Math.abs(other.lateral - pad.lateral)).toBeGreaterThanOrEqual(other.halfWidth + pad.halfWidth);
      }
    });
  });
});
