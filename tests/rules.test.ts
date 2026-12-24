import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findCourse } from '../src/game/courses';
import { forgetGhosts } from '../src/game/ghost';
import { marksOf } from '../src/game/marks';
import { PHYSICS, PHYSICS_NOTES, loadSettings, saveSettings } from '../src/game/settings';
import type { DriveInput } from '../src/input/driveInput';
import { neutralInput } from '../src/input/driveInput';
import { InputManager } from '../src/input/inputManager';
import { Vec3 } from '../src/math/vec3';
import * as C from '../src/physics/constants';
import { BALANCED, computeStats } from '../src/physics/machine';
import type { Rules } from '../src/physics/rules';
import { ORIGINAL_RULES, OWN_RULES, RULES } from '../src/physics/rules';
import { Vehicle } from '../src/physics/vehicle';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { designOf, shipGeometry } from '../src/rendering/shipModel';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';
import { EIGHT_CIRCUIT } from '../src/track/eightCircuit';
import { METRO_CIRCUIT } from '../src/track/metroCircuit';
import type { TrackZones } from '../src/track/track';
import { Track } from '../src/track/track';

const stats = computeStats(BALANCED, 0.5), drive: DriveInput = { ...neutralInput(), accelerate: true };
const metro = buildCircuit(METRO_CIRCUIT);
const NONE: TrackZones = { boostPads: [], pits: [], open: [], tunnels: [], loops: [], jumps: [], leaps: [], grounds: [], gaps: [], mines: [], rails: [] };

/** Anillo llano y enorme, casi una recta. */
function ring(halfWidth: number, zones: Partial<TrackZones> = {}): Track {
  const R = 100_000;
  return new Track(Array.from({ length: 80 }, (_, i) => {
    const a = (i / 80) * Math.PI * 2;
    return { pos: new Vec3(Math.cos(a) * R, 0, Math.sin(a) * R), halfWidth, bank: 0, bend: 0 };
  }), { ...NONE, ...zones });
}
const plane = ring(5000);
/** Una nave ya en marcha, a la velocidad y en el carril que se digan. */
function rolling(rules: Rules, kmh = 700, track = plane, lateral = 0): Vehicle {
  const v = new Vehicle(track, stats, rules);
  v.reset(2000, lateral);
  v.vel.copy(v.basis.forward).scale(kmh / C.KMH_PER_UNIT);
  for (let i = 0; i < 2; i++) v.step(drive);
  return v;
}
/** Lo que gira en un segundo, en grados. */
function turned(v: Vehicle, input: Partial<DriveInput>): number {
  let total = 0;
  const before = new Vec3();
  for (let i = 0; i < 60; i++) {
    before.copy(v.basis.forward);
    v.step({ ...drive, ...input });
    total += Math.acos(Math.min(1, before.dot(v.basis.forward)));
  }
  return (total * 180) / Math.PI;
}

describe('físicas del original', () => {
  it('sin decir nada se corre con las nuestras', () => {
    expect(RULES).toEqual([OWN_RULES, ORIGINAL_RULES]);
    expect(new Race(metro, [stats], DIFFICULTIES[0], { rivals: 0 }).rules).toBe(OWN_RULES);
  });

  it('con L o R se gira menos que en las nuestras mientras empujan de lado, y lo mismo sin tocarlos', () => {
    const [own, original] = RULES.map((rules) => turned(rolling(rules), { steer: 1, strafeRight: true }));
    expect(original).toBeLessThan(own - 5);
    expect(turned(rolling(ORIGINAL_RULES), { steer: 1 })).toBeCloseTo(turned(rolling(OWN_RULES), { steer: 1 }), 6);
  });

  it('un golpe sin L ni R mantenidos no quita el agarre', () => {
    const [own, original] = RULES.map((rules) => {
      const v = rolling(rules);
      v.step({ ...drive, strafeLeft: true, strafeLeftPressed: true });
      v.step(drive);
      v.step({ ...drive, strafeLeft: true, strafeLeftPressed: true });
      // Sin gas la nave agarra siempre que nada se lo impida.
      v.step(neutralInput());
      expect(v.attack).toBe('side');
      return v.gripping;
    });
    expect([own, original]).toEqual([false, true]);
  });

  it('el boost puede gastar hasta la última gota, sin destruir la nave', () => {
    const [own, original] = RULES.map((rules) => {
      const v = rolling(rules);
      v.boostUnlocked = true;
      v.energy = 5;
      v.step({ ...drive, boostPressed: true });
      for (let i = 0; i < 60; i++) v.step(drive);
      expect(v.status).toBe('racing');
      return v.energy;
    });
    expect([own, original]).toEqual([C.BOOST_MIN_ENERGY, 0]);
  });

  it('un panel ocupa el sitio del boost que se estaba pagando, y acelera sin pedir gas', () => {
    const track = ring(5000, { boostPads: [{ start: 2000, length: 400, lateral: 0, halfWidth: 200 }] }), [own, original] = RULES.map((rules) => {
      const v = new Vehicle(track, stats, rules);
      v.reset(1950);
      v.vel.copy(v.basis.forward).scale(30);
      v.boostUnlocked = true;
      v.step({ ...drive, boostPressed: true });
      for (let i = 0; i < 6; i++) v.step(drive);
      expect(v.padTimer).toBeGreaterThan(90);
      const paying = v.boostTimer > 0, kind = v.boostKind;
      v.step(neutralInput());
      return { paying, kind, thrust: v.thrust > 0 };
    });
    expect(own).toEqual({ paying: true, kind: 'pad', thrust: false });
    expect(original).toEqual({ paying: false, kind: 'pad', thrust: true });
  });

  it('por encima de 2000 km/h el motor no empuja', () => {
    expect(rolling(OWN_RULES, 2200).thrust).toBeGreaterThan(0);
    expect(rolling(ORIGINAL_RULES, 2200).thrust).toBe(0);
  });

  it('más alta que los muros la nave vuela libre: puede salirse de la pista y perderse', () => {
    const track = ring(200), [own, original] = RULES.map((rules) => {
      const v = rolling(rules, 700, track);
      v.pos.y += 90;
      v.vel.addScaled(v.basis.left, 30);
      for (let i = 0; i < 400 && v.status === 'racing'; i++) v.step(neutralInput());
      return v.status;
    });
    expect(own).toBe('racing');
    expect(original).not.toBe('racing');
  });

  it('a ras del suelo los muros sujetan igual con unas que con otras', () => {
    for (const rules of RULES) {
      const v = rolling(rules, 700, ring(200));
      for (let i = 0; i < 200; i++) v.step({ ...drive, strafeLeft: true });
      expect(Math.abs(v.surface.lateral)).toBeLessThanOrEqual(200);
      expect(v.status).toBe('racing');
    }
  });

  it('donde no hay muros, el borde no recoge a quien cae rozándolo', () => {
    const track = ring(200, { open: [{ start: 0, length: 60_000 }] }), [own, original] = RULES.map((rules) => {
      const v = rolling(rules, 700, track);
      v.pos.y += 60;
      v.pos.addScaled(v.surface.basis.left, -225);
      for (let i = 0; i < 90 && v.status === 'racing'; i++) v.step(neutralInput());
      return v.status;
    });
    expect(own).toBe('racing');
    expect(original).toBe('falling');
  });

  it('los loopings se pasan a buena velocidad sin despegarse', () => {
    const track = buildCircuit(EIGHT_CIRCUIT), v = new Vehicle(track, stats, ORIGINAL_RULES), pilot = new Autopilot(track);
    let distance = 0, last = v.s;
    for (let i = 0; i < 60 * 90 && distance < track.length && v.status === 'racing'; i++) {
      v.step(pilot.drive(v));
      const d = track.wrap(v.s - last);
      distance += d > track.length / 2 ? d - track.length : d;
      last = v.s;
    }
    expect(v.status).toBe('racing');
    expect(distance).toBeGreaterThanOrEqual(track.length);
  });

  it('una nave tarda en explotar lo que en el original, y a dos jugadores sus golpes no hacen más daño que los demás', () => {
    const hurt = (rules: Rules, players: number): number => {
      const race = new Race(metro, Array.from({ length: players }, () => stats), DIFFICULTIES[0], { rivals: 1, rules, random: () => 0.5 });
      while (!race.started) race.step(race.ships.slice(0, players).map(() => neutralInput()));
      race.ships.forEach((ship, i) => {
        ship.reset(3000 + (i > 0 && i < players ? 4000 : 0), i === 0 ? 0 : 44);
        ship.vel.copy(ship.basis.forward).scale(32);
      });
      const [player] = race.ships, rival = race.ships[players], full = rival.energy;
      player.attack = 'side';
      player.attackDir = 1;
      rival.vel.addScaled(rival.basis.left, -4);
      for (let i = 0; i < 6 && rival.energy === full; i++) race.step(race.ships.slice(0, players).map(() => drive));
      expect(rival.energy).toBeLessThan(full);
      return full - rival.energy;
    };
    expect(hurt(ORIGINAL_RULES, 1)).toBeCloseTo(hurt(OWN_RULES, 1), 6);
    expect(hurt(ORIGINAL_RULES, 2) * C.PLAYER_ATTACK_DAMAGE).toBeCloseTo(hurt(OWN_RULES, 2), 6);
    const race = new Race(metro, [stats], DIFFICULTIES[0], { rivals: 1, rules: ORIGINAL_RULES });
    expect(race.ships.map(({ spinOutSteps }) => spinOutSteps)).toEqual([150, 150]);
  });

  it('30 naves acaban una carrera', () => {
    const race = new Race(metro, [stats], DIFFICULTIES[1], { rules: ORIGINAL_RULES, laps: 1, random: () => 0.37 }), pilot = new Autopilot(metro);
    for (let i = 0; i < 60 * 80 && race.racers.some((r) => r.finishSteps === 0 && r.vehicle.present); i++) race.step([pilot.drive(race.ships[0])]);
    expect(race.racers.filter((r) => r.finishSteps > 0).length).toBeGreaterThanOrEqual(28);
  });
});

describe('opción de físicas', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); },
    });
  });

  it('se recuerda, y quien ya jugaba sigue con las nuestras', () => {
    expect(PHYSICS).toHaveLength(RULES.length);
    expect(PHYSICS_NOTES).toHaveLength(RULES.length);
    localStorage.setItem('eleccion', JSON.stringify({ difficulty: 2 }));
    const settings = loadSettings(3);
    expect(RULES[settings.physics]).toBe(OWN_RULES);
    settings.physics = 1;
    saveSettings(settings);
    expect(RULES[loadSettings(3).physics]).toBe(ORIGINAL_RULES);
  });

  it('cada una guarda sus récords, y los que ya había siguen siendo de las nuestras', () => {
    const course = findCourse('metro');
    localStorage.setItem(course.lapKey, '2400');
    localStorage.setItem(`${course.raceKey}.contrarreloj`, '7300');
    const own = marksOf(course, OWN_RULES), original = marksOf(course, ORIGINAL_RULES);
    expect([own.lap.steps, original.lap.steps]).toEqual([2400, 0]);
    expect([own.race('trial', 1).steps, original.race('trial', 1).steps]).toEqual([7300, 0]);
    expect(original.lap.offer(2600)).toBe(true);
    expect(original.race('race', 1).offer(8000)).toBe(true);
    expect([own.lap.steps, own.race('race', 1).steps]).toEqual([2400, 0]);
    expect(localStorage.getItem(course.lapKey)).toBe('2400');
    expect(marksOf(course, ORIGINAL_RULES)).toBe(original);
  });

  it('al olvidar una pista se van sus fantasmas, los de todas las físicas', () => {
    for (const key of ['a.fantasma', 'a.original.fantasma', 'b.original.fantasma']) localStorage.setItem(key, 'x');
    forgetGhosts('a');
    expect(['a.fantasma', 'a.original.fantasma', 'b.original.fantasma'].map((key) => localStorage.getItem(key))).toEqual([null, null, 'x']);
  });

  it('las naves encogen enteras, con sus toberas, y las de siempre no cambian', () => {
    const width = (size?: number): number => {
      const geometry = shipGeometry({ ship: 0, livery: 0, size });
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      return max.x - min.x;
    };
    expect(width(ORIGINAL_RULES.shipSize) / width()).toBeCloseTo(ORIGINAL_RULES.shipSize, 4);
    const [own, small] = [undefined, ORIGINAL_RULES.shipSize].map((size) => designOf({ ship: 0, livery: 0, size }).nozzles[0]);
    expect(small.x / own.x).toBeCloseTo(ORIGINAL_RULES.shipSize, 6);
    expect(small.radius / own.radius).toBeCloseTo(ORIGINAL_RULES.shipSize, 6);
  });

  it('la palanca gira como la del original solo con sus físicas', () => {
    const pad = { index: 0, connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    const input = new InputManager({ addEventListener: () => {} } as unknown as Window), steer = (x: number): number => {
      pad.axes[0] = x;
      input.poll();
      return input.all.drive.steer;
    };
    const smooth = [0.05, 0.5, 0.8].map(steer);
    input.directSteering = true;
    const direct = [0.05, 0.5, 0.8].map(steer);
    expect(smooth[0]).toBe(0);
    expect(smooth[1]).toBeCloseTo(0.444, 2);
    expect(direct[0]).toBe(0);
    expect(direct[1]).toBeCloseTo(0.635, 2);
    expect(direct[2]).toBe(1);
    vi.unstubAllGlobals();
  });
});
