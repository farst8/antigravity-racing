import { describe, expect, it } from 'vitest';
import { neutralInput } from '../src/input/driveInput';
import * as C from '../src/physics/constants';
import { BALANCED, computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { COURSES } from '../src/game/courses';
import { buildCircuit } from '../src/track/circuitBuilder';
import { HAND_CIRCUIT } from '../src/track/handCircuit';
import type { GroundZone } from '../src/track/track';

const track = buildCircuit(HAND_CIRCUIT), stats = computeStats(BALANCED, 0.5);
const gas = { ...neutralInput(), accelerate: true };
const zone = (kind: GroundZone['kind'], wide = 0): GroundZone => track.zones.grounds.find((g) => g.kind === kind && g.halfWidth > wide) as GroundZone;

/** Nave lanzada recta por una mancha, o por el carril limpio de al lado. */
function onto({ start, lateral }: Pick<GroundZone, 'start' | 'lateral'>, kmh = 800): Vehicle {
  const v = new Vehicle(track, stats);
  v.reset(track.wrap(start + 60), lateral);
  v.vel.copy(v.basis.forward).scale(kmh / C.KMH_PER_UNIT);
  v.step(gas);
  return v;
}

describe('hielo y barro', () => {
  const mud = zone('mud'), ice = zone('ice', 300);

  it('el barro frena como el pedal de freno, y con turbo no', () => {
    const after = (v: Vehicle): number => { for (let i = 0; i < 20; i++) v.step(gas); return v.kmh; };
    const clean = after(onto({ start: mud.start, lateral: 270 })), slow = after(onto(mud)), turbo = onto(mud);
    expect(clean).toBeGreaterThan(780);
    expect(slow).toBeLessThan(clean * 0.83);
    expect(slow).toBeGreaterThan(clean * 0.65);
    turbo.padTimer = C.BOOST_STEPS;
    expect(after(turbo)).toBeGreaterThan(clean);
  });

  it('en el hielo se gira la nave pero no el rumbo, y L y R casi no empujan', () => {
    const drift = (at: Pick<GroundZone, 'start' | 'lateral'>, input: Partial<typeof gas>): number => {
      const v = onto(at), from = v.surface.lateral;
      for (let i = 0; i < 25; i++) v.step({ ...gas, ...input });
      return Math.abs(v.surface.lateral - from);
    };
    const before = { start: track.wrap(ice.start - 1100), lateral: 0 };
    expect(drift(ice, { steer: 0.4 })).toBeLessThan(drift(before, { steer: 0.4 }) * 0.5);
    expect(drift(ice, { strafeLeft: true })).toBeLessThan(drift(before, { strafeLeft: true }) * 0.6);
    const v = onto(ice);
    for (let i = 0; i < 25; i++) v.step({ ...gas, steer: 0.4 });
    expect(v.ground).toBe('ice');
    expect(v.gripping).toBe(false);
    expect(v.kmh).toBeGreaterThan(760);
  });

  it('por ahora solo los tiene la pista de la mano', () => {
    for (const { id, circuit } of COURSES) expect((circuit.grounds ?? []).length > 0).toBe(id === 'mano');
  });

  it('los rivales los rodean cuando pueden', () => {
    const race = new Race(track, [stats], DIFFICULTIES[1], { rivals: 29, laps: 3 });
    let mired = 0, passing = 0;
    for (let i = 0; i < 60 * 75; i++) {
      race.step([neutralInput()]);
      for (const { vehicle: v } of race.racers.slice(1)) {
        if (!v.present || !track.zones.grounds.some((g) => g.kind === 'mud' && track.wrap(v.s - g.start) < g.length)) continue;
        passing++;
        if (v.ground === 'mud') mired++;
      }
    }
    expect(passing).toBeGreaterThan(500);
    expect(mired / passing).toBeLessThan(0.3);
  });
});
