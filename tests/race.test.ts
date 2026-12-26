import { describe, expect, it } from 'vitest';
import type { DriveInput } from '../src/input/driveInput';
import { neutralInput } from '../src/input/driveInput';
import * as C from '../src/physics/constants';
import { BALANCED, computeStats } from '../src/physics/machine';
import { Vehicle } from '../src/physics/vehicle';
import { EnergyAlarm } from '../src/game/energyAlarm';
import { FrameLog } from '../src/game/frameLog';
import { COURSES } from '../src/game/courses';
import { DIFFICULTIES } from '../src/race/difficulty';
import type { RaceEvent, RaceOptions } from '../src/race/race';
import { COUNTDOWN_STEPS, Race } from '../src/race/race';
import { SHIPS, pilotName } from '../src/race/roster';
import { arrivalsOf } from '../src/race/standings';
import { ChargeShell } from '../src/rendering/chargeShell';
import { Autopilot } from '../src/track/autopilot';
import { buildCircuit } from '../src/track/circuitBuilder';

const courses = COURSES.map(({ name, circuit, pace }) => ({ name, pace, course: buildCircuit(circuit) }));
const track = courses[0].course;
const stats = computeStats(BALANCED, 0.5);
const drive: DriveInput = { ...neutralInput(), accelerate: true };
const moving = (s: number, lateral = 0): Vehicle => {
  const v = new Vehicle(track, stats);
  v.reset(s, lateral);
  v.vel.copy(v.basis.forward).scale(35);
  return v;
};
/** Azar repetible: las carreras de prueba salen siempre igual. */
const seeded = (seed: number) => (): number => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
/** Carrera con la cuenta atrás ya pasada. */
function started(level: number, options: RaceOptions = {}, course = track): Race {
  const race = new Race(course, [stats], DIFFICULTIES[level], { random: seeded(7), ...options });
  while (!race.started) race.step([neutralInput()]);
  return race;
}
/** Coloca al jugador junto a un rival, ambos a la misma velocidad. */
function sideBySide(distance: number): Race {
  const race = started(0, { rivals: 1 });
  const [player, rival] = race.ships;
  player.reset(3000, 0);
  rival.reset(3000, distance);
  for (const v of race.ships) v.vel.copy(v.basis.forward).scale(32);
  return race;
}

describe('ataques', () => {
  it('doble toque lanza el golpe lateral; un toque o dos lentos, no', () => {
    const run = (gapSteps: number): string => {
      const v = moving(3000);
      v.step({ ...drive, strafeLeft: true, strafeLeftPressed: true });
      for (let i = 1; i < gapSteps; i++) v.step(drive);
      v.step({ ...drive, strafeLeft: true, strafeLeftPressed: true });
      return v.attack;
    };
    expect(run(6)).toBe('side');
    expect(run(20)).toBe('none');
  });

  it('el golpe dura 16 pasos y alcanza la velocidad lateral de la referencia', () => {
    const v = moving(3000);
    v.step({ ...drive, strafeLeftPressed: true });
    v.step({ ...drive, strafeLeftPressed: true });
    let steps = 0, peak = 0;
    while (v.attack === 'side' && steps < 60) { v.step(drive); steps++; peak = Math.max(peak, v.localLateral); }
    expect(steps).toBe(16);
    expect(peak).toBeGreaterThan(4.5);
    expect(peak).toBeLessThan(6);
  });

  it('el giro da cuatro vueltas en unos 117 pasos y termina recto', () => {
    const v = moving(3000);
    v.step({ ...drive, spinPressed: true });
    let steps = 0, angle = 0;
    while (v.attack === 'spin' && steps < 300) { angle = Math.abs(v.spinAngle); v.step(drive); steps++; }
    expect(angle / (Math.PI * 2)).toBeGreaterThan(3.8);
    expect(steps).toBeGreaterThan(95);
    expect(steps).toBeLessThan(130);
    expect(v.spinAngle).toBe(0);
  });

  it('dos o tres golpes destruyen a un rival y devuelven un 12,5 % de energía', () => {
    const race = sideBySide(70);
    const [player, rival] = race.ships;
    player.energy = 100;
    let hits = 0, sinceTap = 0;
    const seen: RaceEvent[] = [];
    for (let i = 0; i < 1200 && race.racers[0].kos === 0; i++) {
      // Vuelve a ponerse a tiro entre golpe y golpe.
      if (player.attack === 'none' && ++sinceTap > 40) {
        const { s, lateral } = rival.surface;
        player.reset(s, lateral - 70);
        player.energy = 100;
        player.vel.copy(rival.vel);
        race.step([{ ...drive, strafeLeftPressed: true }]);
        race.step([{ ...drive, strafeLeftPressed: true }]);
        sinceTap = 0;
      } else {
        race.step([drive]);
      }
      for (const e of race.events) { seen.push(e); if (e.type === 'contact' && e.attack) hits++; }
    }
    expect(race.racers[0].kos).toBe(1);
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(hits).toBeLessThanOrEqual(5);
    expect(player.energy).toBeCloseTo(100 + 178 * 0.125, 0);
    for (let i = 0; i < 120; i++) { race.step([drive]); seen.push(...race.events); }
    expect(seen.filter((e) => e.type === 'explosion').length).toBe(1);
  });

  it('rozar a una nave que ya está perdida no cuenta otro derribo', () => {
    const race = sideBySide(60);
    const [player, rival] = race.ships;
    race.step([drive]);
    rival.energy = 1;
    for (let i = 0; i < 60; i++) {
      // Encima de ella y separándose, una y otra vez: cada paso par es un contacto nuevo.
      player.reset(rival.surface.s, rival.surface.lateral - (i % 2 ? 400 : 20));
      player.vel.copy(rival.vel).addScaled(player.basis.left, 8);
      race.step([drive]);
    }
    expect(rival.status).not.toBe('racing');
    expect(race.racers[0].kos).toBe(1);
  });

  it('un roce sin ataque hace poco daño a los dos', () => {
    const race = sideBySide(60);
    const [player, rival] = race.ships;
    for (let i = 0; i < 40; i++) race.step([{ ...drive, strafeLeft: true }]);
    expect(player.energy).toBeLessThan(178);
    expect(player.energy).toBeGreaterThan(160);
    expect(rival.energy).toBeGreaterThan(rival.stats.maxEnergy - 18);
    expect(race.racers[0].kos).toBe(0);
  });
});

describe('energía, destrucción y caída', () => {
  it('el boost no funciona hasta que se desbloquea', () => {
    const v = moving(0);
    v.step({ ...drive, boostPressed: true });
    expect(v.boosting).toBe(false);
    v.boostUnlocked = true;
    v.step({ ...drive, boostPressed: true });
    expect(v.boosting).toBe(true);
  });

  it('el turbo sabe de dónde sale: del panel o de la energía', () => {
    const pad = track.zones.boostPads[0], v = moving(pad.start + pad.length / 2, pad.lateral);
    expect(v.boostKind).toBe(null);
    v.step(drive);
    expect(v.boostKind).toBe('pad');
    const own = moving(3000);
    own.boostUnlocked = true;
    own.step({ ...drive, boostPressed: true });
    expect(own.boostKind).toBe('energy');
  });

  it('sin energía la nave entra en trompo y explota', () => {
    const v = moving(3000);
    v.damage(1000);
    expect(v.status).toBe('spinningOut');
    for (let i = 0; i < C.SPIN_OUT_STEPS; i++) v.step(drive);
    expect(v.status).toBe('destroyed');
    v.reset(0);
    expect(v.status).toBe('racing');
    expect(v.energy).toBe(178);
  });

  describe('explotar cerca de la meta', () => {
    /** Una nave en la vuelta `lap`, a `left` unidades de la línea, que se queda sin energía. */
    const doomed = (left: number, lap = 3): Race => {
      const race = started(0, { rivals: 0 }), [ship] = race.ships, [me] = race.racers;
      ship.reset(track.length - left);
      ship.vel.copy(ship.basis.forward).scale(35);
      me.lap = lap;
      me.distance = lap * track.length - left;
      ship.damage(1000);
      return race;
    };
    /** Pasos hasta que se sabe cómo queda, y lo que se anuncia por el camino. */
    const settle = (race: Race): string[] => {
      const heard: string[] = [], [me] = race.racers;
      for (let i = 0; i < 400; i++) {
        race.step([drive]);
        for (const e of race.events) if (e.type === 'lap' || e.type === 'finish' || e.type === 'explosion') heard.push(e.type);
        expect(me.finishSteps > 0 && me.retiredAt > 0).toBe(false);
      }
      return heard;
    };

    it('ardiendo se cruza la meta: ha llegado, y después explota', () => {
      const race = doomed(1500);
      expect(settle(race)).toEqual(['lap', 'finish', 'explosion']);
      expect(race.racers[0].finishSteps).toBeGreaterThan(0);
      expect(arrivalsOf(race, track.length)[0].out).toBe(false);
    });

    it('si explota antes, pero los restos llegan arrastrándose, también', () => {
      const race = doomed(4300), [me] = race.racers;
      while (race.ships[0].present) race.step([drive]);
      expect([me.finishSteps, me.retiredAt]).toEqual([0, 0]);
      expect(settle(race)).toEqual(['lap', 'finish']);
      expect(me.finishSteps).toBeGreaterThan(0);
    });

    it('si se queda corta, o no era la última vuelta, está fuera desde que explota', () => {
      const short = doomed(9000);
      expect(settle(short)).toEqual(['explosion']);
      expect(arrivalsOf(short, track.length)[0]).toMatchObject({ out: true });
      const early = doomed(1500, 2);
      expect(settle(early)).toEqual(['explosion']);
      expect(early.racers[0].lap).toBe(3);
      expect(early.racers[0].finishSteps).toBe(0);
    });

    it('caerse de la pista no es llegar', () => {
      const race = started(0, { rivals: 0 }), [ship] = race.ships, [me] = race.racers;
      ship.reset(track.zones.open[0].start + 300, 200);
      ship.vel.copy(ship.basis.forward).scale(35);
      me.lap = 3;
      me.distance = 3 * track.length - 4000;
      for (let i = 0; i < 400; i++) race.step([{ ...drive, strafeLeft: true, steer: -0.5 }]);
      expect(ship.status).toBe('lost');
      expect(me.finishSteps).toBe(0);
      expect(me.retiredAt).toBeGreaterThan(0);
    });
  });

  it('al caer tarda lo que dura el grito y se estrella contra el suelo, con una sola explosión', () => {
    const race = started(0, { rivals: 0 }), [player] = race.ships;
    player.reset(track.zones.open[0].start + 300, 200);
    player.vel.copy(player.basis.forward).scale(35);
    let falling = 0, explosions = 0;
    for (let i = 0; i < 400; i++) {
      race.step([{ ...drive, strafeLeft: true, steer: -0.5 }]);
      if (player.status === 'falling') falling++;
      for (const e of race.events) if (e.type === 'explosion') { explosions++; expect(e.fallen).toBe(true); }
    }
    expect(falling / 60).toBeGreaterThan(1.6);
    expect(falling / 60).toBeLessThan(2.8);
    expect(player.pos.y).toBeLessThan(track.ground + 40);
    expect(explosions).toBe(1);
  });

  it('la envoltura se ve toda la zona de recarga, también con la barra llena, y se apaga al salir', () => {
    const pit = track.zones.pits[0], v = moving(pit.start + 200, pit.lateral), shell = new ChargeShell();
    for (let i = 0; i < 40; i++) { v.step(drive); shell.step(v.onPit, v.energy / v.stats.maxEnergy); }
    expect([v.onPit, v.recharging]).toEqual([true, false]);
    expect(shell.strength).toBeGreaterThan(0.95);
    while (v.onPit) v.step(drive);
    for (let i = 0; i < 60; i++) shell.step(v.onPit, 1);
    expect(shell.strength).toBeLessThan(0.02);
  });

  it('el medidor apunta los fotogramas tardíos y dónde ocurren, no el ritmo normal', () => {
    const log = new FrameLog(), load = { draws: 170, gpu: 5, programs: 14, height: 1080 };
    for (let i = 0; i < 400; i++) log.add(i === 200 ? 26 : 8.3 + (i % 3) * 0.4, 2, i / 400, 1, load);
    expect(log.hitches).toEqual([{ at: 0.5, lap: 1, ms: 26, own: 2, ...load }]);
    const report = log.report(['Pista']);
    expect(report).toContain('1; 50.0%; 26.0; 2.0; 5.0; 170; 14; 1080');
    expect(report).toContain('50%; 20; 1;');
  });

  it('en un tramo sin muros se cae al vacío; en uno con muros, no', () => {
    const push = { ...drive, strafeLeft: true, steer: -0.5 };
    const open = moving(track.zones.open[0].start + 300, 200);
    for (let i = 0; i < 300 && open.present; i++) open.step(push);
    expect(open.status).toBe('lost');
    const walled = moving(3000, 200);
    for (let i = 0; i < 60; i++) walled.step(push);
    expect(walled.status).toBe('racing');
  });

  it('los reventones se suceden hasta la explosión final, cada vez más fuertes', () => {
    const race = started(0, { rivals: 0 });
    race.ships[0].damage(1000);
    const stages: number[] = [];
    let explosions = 0;
    for (let i = 0; i < C.SPIN_OUT_STEPS + 30; i++) {
      race.step([drive]);
      for (const e of race.events) {
        if (e.type === 'blast') stages.push(e.stage);
        if (e.type === 'explosion') { explosions++; expect(stages.length).toBe(C.SPIN_OUT_BLASTS.length); }
      }
    }
    expect(explosions).toBe(1);
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    expect(stages[stages.length - 1]).toBe(1);
  });
});

describe('alarma de energía baja', () => {
  const beeps = (level: number): number => {
    const alarm = new EnergyAlarm();
    let count = 0;
    for (let i = 0; i < 600; i++) if (alarm.step(level, true)) count++;
    return count;
  };

  it('calla con energía de sobra y se acelera cuanto menos queda', () => {
    expect(beeps(0.5)).toBe(0);
    const [start, half, empty] = [beeps(0.3), beeps(0.15), beeps(0.02)];
    expect(half).toBeGreaterThan(start * 1.4);
    expect(empty).toBeGreaterThan(half * 1.4);
  });
});

describe('carrera', () => {
  it('cuenta tres, dos, uno y nadie se mueve hasta la salida', () => {
    const race = new Race(track, [stats], DIFFICULTIES[1], { random: seeded(3) });
    const from = race.ships.map((v) => v.s), counts: number[] = [];
    for (let i = 0; i < COUNTDOWN_STEPS; i++) {
      race.step([drive]);
      for (const e of race.events) if (e.type === 'count') counts.push(e.value);
    }
    expect(counts).toEqual([3, 2, 1, 0]);
    expect(race.ships.map((v) => v.s)).toEqual(from);
    expect(race.racers[0].position).toBe(30);
    race.step([drive]);
    expect(race.clock).toBe(1);
  });

  it('las naves esperan apagadas y posadas, y cada una se enciende y se eleva sin moverse del sitio', () => {
    const race = new Race(track, [stats], DIFFICULTIES[1], { random: seeded(3) }), [player] = race.ships, idle = { ...drive, accelerate: false };
    const woken: number[] = [], from = race.ships.map((v) => v.s), floor = player.height;
    expect(race.ships.every((v) => !v.awake && v.lit === 0)).toBe(true);
    for (let i = 0; i < COUNTDOWN_STEPS; i++) {
      race.step([idle]);
      for (const e of race.events) if (e.type === 'wake') woken.push(e.ship);
    }
    // Todos los rivales encienden su motor antes de salir; el jugador, solo cuando pide gas.
    expect([...woken].sort((a, b) => a - b)).toEqual(race.ships.slice(1).map((_, i) => i + 1));
    expect(player.awake).toBe(false);
    expect(player.height).toBeCloseTo(floor, 5);
    race.ships.slice(1).forEach((v, i) => {
      expect(v.height).toBeGreaterThan(floor + 4);
      expect(v.s).toBeCloseTo(from[i + 1], 5);
    });
  });

  it('quien no la encendió durante la cuenta sigue en el suelo hasta que acelera', () => {
    const race = new Race(track, [stats], DIFFICULTIES[1], { random: seeded(3), rivals: 0 }), [player] = race.ships;
    for (let i = 0; i < COUNTDOWN_STEPS + 120; i++) race.step([{ ...drive, accelerate: false, strafeLeft: true, steer: 1 }]);
    expect(player.lit).toBe(0);
    expect(player.kmh).toBeLessThan(5);
    race.step([{ ...drive, accelerate: true }]);
    expect(race.events.some((e) => e.type === 'wake' && e.ship === 0)).toBe(true);
    for (let i = 0; i < 240; i++) race.step([{ ...drive, accelerate: true }]);
    expect(player.lit).toBe(1);
    expect(player.kmh).toBeGreaterThan(500);
  });

  it('la espera de la pantalla de salida no se puede acortar acelerando', () => {
    const race = new Race(track, [stats], DIFFICULTIES[1], { random: seeded(3) }), lead = 100, counts: Array<readonly [number, number]> = [];
    race.reset(lead);
    for (let i = 0; !race.started; i++) {
      race.step([{ ...drive, accelerate: true, boostPressed: true }]);
      for (const e of race.events) if (e.type === 'count') counts.push([e.value, i]);
    }
    expect(counts).toEqual([[3, lead], [2, lead + 60], [1, lead + 120], [0, lead + 179]]);
  });

  it('dar marcha atrás sobre la meta no suma vueltas', () => {
    const race = started(0, { rivals: 0 }), [player] = race.ships, [you] = race.racers;
    const cross = (from: number, to: number): void => {
      const previous = player.s;
      player.reset(from, 0);
      race.standings.advance(you, previous, 1);
      player.reset(to, 0);
      race.standings.advance(you, from, 1);
    };
    const { length } = track;
    cross(length - 100, 100);
    expect(you.lap).toBe(1);
    for (let i = 0; i < 4; i++) { cross(100, length - 100); cross(length - 100, 100); }
    expect(you.lap).toBe(1);
  });

  it('dos jugadores salen a la par, los últimos, con 28 rivales por delante', () => {
    const race = new Race(track, [stats, stats], DIFFICULTIES[1], { random: seeded(3) }), [one, two] = race.ships;
    expect(race.ships.length).toBe(30);
    expect(race.players).toBe(2);
    expect(one.s).toBeCloseTo(two.s, 0);
    expect(one.surface.lateral).toBeCloseTo(-two.surface.lateral, 0);
    expect(race.racers.slice(2).every((r) => r.distance > race.racers[0].distance && r.distance > race.racers[1].distance)).toBe(true);
    expect(race.racers.slice(0, 2).map((r) => r.position).sort((a, b) => a - b)).toEqual([29, 30]);
    expect(new Set(race.racers.map((r) => pilotName(r.id, 2))).size).toBe(30);
  });

  it('cada jugador lleva su nave, y un derribo entre ellos es del que toca', () => {
    const race = new Race(track, [stats, stats], DIFFICULTIES[0], { random: seeded(3), rivals: 0 }), [one, two] = race.ships;
    while (!race.started) race.step([neutralInput(), neutralInput()]);
    for (let i = 0; i < 120; i++) race.step([drive, neutralInput()]);
    expect(one.speed).toBeGreaterThan(5);
    expect(two.speed).toBeLessThan(1);
    one.reset(3000, 0);
    two.reset(3000, 40);
    for (const v of race.ships) v.vel.copy(v.basis.forward).scale(32);
    race.step([drive, drive]);
    one.damage(1000);
    for (let i = 0; i < 5; i++) race.step([drive, drive]);
    expect(race.racers.map((r) => r.kos)).toEqual([0, 1]);
  });

  it('una carrera de dos entera: los dos llegan, cada uno con sus vueltas y su puesto', () => {
    const race = new Race(track, [stats, stats], DIFFICULTIES[0], { random: seeded(7) }), pilots = [new Autopilot(track), new Autopilot(track)];
    const laps = [0, 0], finish = [0, 0];
    for (let i = 0; i < 60 * 195 && race.racers.some((r) => r.finishSteps === 0 && r.retiredAt === 0); i++) {
      race.step(race.ships.slice(0, 2).map((v, k) => ({ ...pilots[k].drive(v) })));
      for (const e of race.events) {
        if (e.type === 'lap') laps[e.player]++;
        if (e.type === 'finish') finish[e.player] = e.position;
      }
    }
    const [one, two] = race.racers;
    for (const [k, r] of [one, two].entries()) {
      if (r.retiredAt > 0) continue;
      expect(laps[k]).toBe(3);
      expect(finish[k]).toBe(r.position);
    }
    expect(one.finishSteps + two.finishSteps).toBeGreaterThan(0);
  }, 30000);

  it('en prácticas no hay meta y el boost está abierto desde la salida, también al repetir', () => {
    const race = started(1, { rivals: 3, endless: true }), pilot = new Autopilot(track);
    let laps = 0;
    for (let i = 0; i < 60 * 60 * 5 && laps < 5; i++) {
      race.step([pilot.drive(race.ships[0])]);
      laps += race.events.filter((e) => e.type === 'lap').length;
      expect(race.events.some((e) => e.type === 'finish')).toBe(false);
    }
    expect(laps).toBe(5);
    race.reset();
    expect(race.ships.every((ship) => ship.boostUnlocked)).toBe(true);
  });

  it('las tres naves son distintas de verdad: velocidad, peso y agarre', () => {
    const [balanced, heavy, light] = [0, 1, 15].map((ship) => computeStats(SHIPS[ship], SHIPS[ship].engine));
    expect(heavy.mass).toBeGreaterThan(balanced.mass);
    expect(light.mass).toBeLessThan(balanced.mass);
    expect(heavy.maxEnergy).toBeGreaterThan(light.maxEnergy);
  });

  const every = courses.flatMap((c) => [0, 1, 2].map((level) => ({ ...c, level })));
  it.each(every)('una carrera entera en $name con dificultad $level: todos los puestos, meta y sin escabechina', ({ course, level, pace }) => {
    const race = started(level, { pace }, course);
    const pilot = new Autopilot(course);
    let laps = 0, finish = 0;
    for (let i = 0; i < 60 * 195 && race.racers.some((r) => r.finishSteps === 0 && r.retiredAt === 0); i++) {
      race.step([pilot.drive(race.ships[0])]);
      for (const e of race.events) {
        if (e.type === 'lap') laps++;
        if (e.type === 'finish') finish = e.position;
      }
      if (i % 60 === 0) for (const v of race.ships) expect(Number.isFinite(v.pos.x + v.vel.y)).toBe(true);
    }
    // Salvo en fácil, los rivales pueden destruir al piloto automático, que ni se defiende ni recarga: pasa una de cada cinco veces.
    const survived = race.racers[0].retiredAt === 0;
    if (level === 0) expect(survived).toBe(true);
    if (survived) {
      expect(laps).toBe(3);
      expect(finish).toBe(race.racers[0].position);
    }
    expect(race.standings.order.map((r) => r.position)).toEqual(race.racers.map((_, i) => i + 1));
    const arrived = race.standings.order.filter((r) => r.finishSteps > 0);
    // En difícil se arriesga más en los atajos del Abismo, y ahí caen de tres a ocho.
    expect(arrived.length).toBeGreaterThanOrEqual(level === 2 ? 20 : 24);
    for (let i = 1; i < arrived.length; i++) expect(arrived[i].finishSteps).toBeGreaterThanOrEqual(arrived[i - 1].finishSteps);
  }, 30000);
});
