import { describe, expect, it } from 'vitest';
import { neutralInput } from '../src/input/driveInput';
import { computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import * as C from '../src/physics/constants';
import { HUNTED } from '../src/race/difficulty';
import type { RaceEvent } from '../src/race/race';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { seededRandom } from '../src/math/random';
import { Autopilot } from '../src/track/autopilot';
import { BOX_CIRCUIT } from '../src/track/boxCircuit';
import { buildCircuit } from '../src/track/circuitBuilder';
import { createFrame } from '../src/track/track';

const track = buildCircuit(BOX_CIRCUIT), stats = computeStats(SHIPS[0], SHIPS[0].engine);
const started = (rivals = 29, seed = 7): Race => {
  const race = new Race(track, [stats], HUNTED, { hunt: true, rivals, random: seededRandom(seed) });
  while (!race.started) race.step([neutralInput()]);
  return race;
};

describe('la pista de Death Race', () => {
  const f = createFrame();
  it('es un cuadrado de pie: suelo, pared, techo y pared, siempre con la gravedad hacia fuera', () => {
    const middle = track.ground + 1400 + 5800;
    let floor = 0, roof = 0, walls = 0;
    for (let s = 0; s < track.length; s += 50) {
      const { pos, basis: { up, left, forward } } = track.sample(s, f);
      expect(Math.abs(pos.z)).toBeLessThan(1e-6);
      expect(Math.abs(left.z)).toBeGreaterThan(0.999);
      // Arriba es siempre hacia dentro.
      expect(-pos.x * up.x - (pos.y - middle) * up.y).toBeGreaterThan(0);
      if (up.y > 0.999) { floor++; expect(forward.x).toBeGreaterThan(0.999); }
      if (up.y < -0.999) { roof++; expect(forward.x).toBeLessThan(-0.999); }
      if (Math.abs(up.x) > 0.999) walls++;
    }
    expect(floor).toBeGreaterThan(100);
    expect(roof).toBeGreaterThan(100);
    expect(walls).toBeGreaterThan(200);
    expect(track.sample(0, f).basis.up.y).toBeGreaterThan(0.999);
  });

  it('se da la vuelta entera sin despegarse, también a tope', () => {
    const v = new Vehicle(track, stats), pilot = new Autopilot(track);
    let highest = 0, travelled = 0;
    for (let i = 0; i < 60 * 60 && travelled < track.length * 2; i++) {
      if (i % 100 === 0) v.boostUnlocked = true;
      const before = v.s, input = pilot.drive(v);
      input.boostPressed = true;
      v.energy = v.stats.maxEnergy;
      v.step(input);
      travelled += track.wrap(v.s - before);
      highest = Math.max(highest, v.height);
      expect(v.status).toBe('racing');
    }
    expect(travelled).toBeGreaterThan(track.length * 2);
    expect(highest).toBeLessThan(C.AIR_BLEND_HEIGHT);
  });

  const places = [['la pared que sube', 0.23], ['el techo', 0.48], ['la esquina', 0.555], ['la pared que baja', 0.74]] as const;
  it.each(places)('quien se sale en %s cae al vacío y acaba lejos de la pista', (_, at) => {
    for (const side of [1, -1]) {
      const v = new Vehicle(track, stats), pilot = new Autopilot(track);
      v.reset(at * track.length - 900);
      v.vel.copy(v.basis.forward).scale(40);
      let steps = 0, fell = 0;
      for (; steps < 900 && v.present; steps++) {
        const input = pilot.drive(v);
        if (v.s > at * track.length - 300) { input.strafeLeft = side > 0; input.strafeRight = side < 0; input.steer = -side * 0.5; }
        v.step(input);
        if (v.status === 'falling' && fell === 0) fell = steps;
      }
      expect(v.status).toBe('lost');
      // Se da cuenta enseguida: nada de quedarse flotando al lado.
      expect(steps - fell).toBeLessThanOrEqual(C.FALL_STEPS + 1);
      expect(fell).toBeLessThan(200);
    }
  });

  it('en los tramos con muro no hay quien se salga', () => {
    const v = new Vehicle(track, stats), pilot = new Autopilot(track);
    v.reset(0.29 * track.length);
    v.vel.copy(v.basis.forward).scale(40);
    while (track.wrap(v.s - 0.29 * track.length) < 0.12 * track.length) {
      const input = pilot.drive(v);
      input.strafeLeft = true;
      input.steer = -0.4;
      v.energy = v.stats.maxEnergy;
      v.step(input);
      expect(v.status).toBe('racing');
    }
  });
});

describe('Death Race', () => {
  it('sale con el boost abierto y los rivales a media energía', () => {
    const race = started();
    expect(race.ships[0].boostUnlocked).toBe(true);
    expect(race.ships[0].stats.maxEnergy).toBe(stats.maxEnergy);
    expect(race.left).toBe(29);
    for (const { stats: { maxEnergy } } of race.ships.slice(1)) expect(maxEnergy).toBeLessThan(100);
  });

  it('se gana al caer el último, lo haya sacado quien lo haya sacado, y las vueltas no acaban nada', () => {
    const race = started(4), pilot = new Autopilot(track), all: RaceEvent[] = [];
    const run = (steps: number): void => { for (let i = 0; i < steps; i++) { race.step([pilot.drive(race.ships[0])]); all.push(...race.events); } };
    run(60 * 75);
    expect(race.racers[0].lap).toBeGreaterThan(3);
    expect(all.some(({ type }) => type === 'finish' || type === 'lead')).toBe(false);
    for (const ship of race.ships.slice(1, 4)) ship.damage(9999);
    run(5);
    expect(race.left).toBe(1);
    expect(race.racers[0].finishSteps).toBe(0);
    race.ships[0].energy = 20;
    race.ships[4].damage(9999);
    run(1);
    expect(race.left).toBe(0);
    expect(race.racers[0].finishSteps).toBe(race.clock);
    expect(race.ships[0].energy).toBe(stats.maxEnergy);
    expect(race.events.filter(({ type }) => type === 'finish')).toHaveLength(1);
    race.reset();
    expect(race.left).toBe(4);
  });

  it('sin nadie que los cace, los rivales aguantan: ni se caen solos ni se matan entre ellos', () => {
    const race = started();
    race.ships[0].damage(9999);
    for (let i = 0; i < 60 * 60; i++) race.step([neutralInput()]);
    expect(race.left).toBeGreaterThan(18);
  }, 30000);

  it('quien cae antes que el último rival no gana', () => {
    const race = started(2);
    race.ships[0].damage(9999);
    race.step([neutralInput()]);
    for (const ship of race.ships.slice(1)) ship.damage(9999);
    for (let i = 0; i < 300; i++) race.step([neutralInput()]);
    expect(race.racers[0].finishSteps).toBe(0);
  });
});
