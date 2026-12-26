import { describe, expect, it } from 'vitest';
import { findCourse, trackOf } from '../src/game/courses';
import type { DriveInput } from '../src/input/driveInput';
import { neutralInput } from '../src/input/driveInput';
import { rollDice, seededRandom } from '../src/math/random';
import { MOST_AHEAD, NetRace } from '../src/net/netRace';
import { keepGoing, pack, unpack } from '../src/net/orders';
import { computeStats } from '../src/physics/machine';
import { DIFFICULTIES } from '../src/race/difficulty';
import type { RaceEvent } from '../src/race/race';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { Autopilot } from '../src/track/autopilot';
import type { Track } from '../src/track/track';

const SEED = 4711, LEAD = 40;
const stats = (players: number) => [5, 12, 20].slice(0, players).map((ship) => computeStats(SHIPS[ship], SHIPS[ship].engine));

function newRace(track: Track, players: number, laps = 1) {
  const dice = rollDice(SEED);
  return { dice, race: new Race(track, stats(players), DIFFICULTIES[2], { random: dice, laps }) };
}

/** Un jugador nervioso: el piloto automático, con volantazos, golpes y trompos que nadie puede adivinar. */
function nervous(track: Track, seed: number) {
  const pilot = new Autopilot(track), random = seededRandom(seed), out = neutralInput();
  let swerve = 0, left = 0;
  return (race: NetRace): DriveInput => {
    if (left-- <= 0) {
      left = 8 + random() * 40;
      swerve = random() < 0.4 ? (random() - 0.5) * 1.6 : 0;
    }
    const base = pilot.drive(race.ships[0]);
    Object.assign(out, base);
    out.steer = Math.max(-1, Math.min(1, base.steer + swerve));
    out.strafeLeftPressed = random() < 0.05;
    out.strafeRightPressed = random() < 0.05;
    out.boostPressed = random() < 0.01;
    out.spinPressed = random() < 0.004;
    return out;
  };
}

/** Lo que mueven las naves de una carrera, con todas sus cifras y en el orden de la carrera. */
const placesOf = (race: { readonly ships: Race['ships'] }): number[] => race.ships.flatMap(({ pos, vel, energy }) => [pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, energy]);

interface Parcel { readonly at: number; readonly to: number; readonly from: number; readonly first: number; readonly orders: readonly number[] }

/** Corre la misma carrera en varios equipos, con una red que retrasa y pierde paquetes. */
function runTogether(track: Track, players: number, steps: number, { delay = 6, jitter = 4, loss = 0.1, laps = 1, nerves = 90, each }: { delay?: number; jitter?: number; loss?: number; laps?: number; nerves?: number; each?: (nets: readonly NetRace[], events: readonly RaceEvent[][]) => void }) {
  const nets = Array.from({ length: players }, (_, me) => { const { race, dice } = newRace(track, players, laps); return new NetRace(race, track, dice, SEED, me); });
  const drivers = nets.map((_, me) => nervous(track, nerves + me)), weather = seededRandom(5), heard: RaceEvent[][] = nets.map(() => []), parcels: Parcel[] = [];
  let most = 0, waits = 0;
  for (const net of nets) net.reset(LEAD);
  for (let now = 0; nets.some((net) => net.steps < steps); now++) {
    for (let i = parcels.length - 1; i >= 0; i--) {
      if (parcels[i].at > now) continue;
      const [{ to, from, first, orders }] = parcels.splice(i, 1);
      nets[to].hear(from, first, orders);
    }
    nets.forEach((net, me) => {
      net.rewind();
      heard[me].push(...net.events);
      if (net.steps < steps) {
        net.events.length = 0;
        if (!net.step(drivers[me](net))) waits++;
        heard[me].push(...net.events);
      }
      most = Math.max(most, net.guessed);
      // Como en la red de verdad, cada paquete lleva también lo último que el otro no ha confirmado.
      nets.forEach((_, to) => { if (to !== me && weather() >= loss) { const first = nets[to].heard(me); parcels.push({ at: now + delay + Math.floor(weather() * jitter), to, from: me, first, orders: net.since(first) }); } });
    });
    each?.(nets, heard);
  }
  for (let i = 0; i < 3; i++) for (const a of nets) for (const b of nets) if (a !== b) b.hear(a.me, b.heard(a.me), a.since(b.heard(a.me)));
  nets.forEach((net, me) => { net.rewind(); heard[me].push(...net.events); });
  return { nets, heard, most, waits };
}

describe('órdenes por la red', () => {
  it('se empaquetan en 32 bits y vuelven iguales', () => {
    const random = seededRandom(1), out = neutralInput(), again = neutralInput();
    for (let i = 0; i < 500; i++) {
      const input = Object.fromEntries(Object.entries(neutralInput()).map(([key, value]) => [key, typeof value === 'number' ? random() * 2 - 1 : random() < 0.5])) as unknown as DriveInput;
      const orders = pack(input);
      expect(Number.isInteger(orders) && orders >= 0 && orders < 2 ** 32).toBe(true);
      unpack(orders, out);
      expect(out).toMatchObject({ ...input, steer: expect.closeTo(input.steer, 2) as number, pitch: expect.closeTo(input.pitch, 2) as number });
      expect(pack(unpack(pack(out), again))).toBe(orders);
      expect(unpack(keepGoing(orders), again)).toMatchObject({ steer: out.steer, accelerate: input.accelerate, strafeLeft: input.strafeLeft, boostPressed: false, spinPressed: false, strafeLeftPressed: false });
    }
  });
});

describe('una carrera en varios equipos', () => {
  it('sale igual en todos, y como si se hubiera corrido en uno solo sabiéndolo todo', () => {
    for (const [id, players] of [['metro', 2], ['canon', 3]] as const) {
      const track = trackOf(findCourse(id)), { nets, most, waits } = runTogether(track, players, 960, {});
      const { race, dice } = newRace(track, players), orders = nets.map((net) => net.since(0)), given = nets.map(neutralInput);
      dice.state = SEED;
      race.reset(LEAD);
      for (let step = 0; step < 960; step++) race.step(orders.map((log, i) => unpack(log[step], given[i])));
      expect(most).toBeGreaterThan(5);
      expect(waits).toBeLessThan(200);
      for (const net of nets) {
        expect(net.guessed).toBe(0);
        // Desde cada equipo, el primero es el suyo.
        expect(net.ships[0].pos).toEqual(race.ships[net.me].pos);
        expect(placesOf({ ships: race.ships.map((_, i) => net.ships[net.racers.findIndex(({ vehicle }) => vehicle === net.ships[i])]) }).length).toBe(placesOf(race).length);
        const inOrder = race.ships.map((_, i) => net.ships[i === net.me ? 0 : i < net.me ? i + 1 : i]);
        expect(placesOf({ ships: inOrder })).toEqual(placesOf(race));
        expect(net.standings.order.map(({ vehicle }) => inOrder.indexOf(vehicle))).toEqual(race.standings.order.map(({ id: racer }) => racer));
        for (const step of [480, 900]) expect(net.sumAt(step)).toBe(nets[0].sumAt(step));
      }
      expect(nets[0].sumAt(480)).not.toBe(nets[0].sumAt(900));
    }
  }, 60_000);

  it('nadie se adelanta más de la cuenta: si no llega nada de los demás, se espera', () => {
    const track = trackOf(findCourse('metro')), { race, dice } = newRace(track, 2), net = new NetRace(race, track, dice, SEED, 0);
    net.reset(LEAD);
    let given = 0;
    for (let i = 0; i < 40; i++) {
      net.rewind();
      if (net.step(neutralInput())) given++;
    }
    expect([given, net.stuck, net.steps]).toEqual([MOST_AHEAD, true, MOST_AHEAD]);
    net.hear(1, 0, [0, 0, 0]);
    net.rewind();
    expect(net.guessed).toBe(MOST_AHEAD - 3);
    // Un paquete que deja un hueco no sirve; uno repetido, tampoco estorba.
    net.hear(1, 9, [0, 0]);
    net.hear(1, 1, [0, 0, 0, 0]);
    expect(net.heard(1)).toBe(5);
  });

  it('cada vuelta, derribo y meta se cuenta una sola vez y a la vez en todos, y cada explosión se ve', () => {
    // Con estos nervios llegan los dos a la meta.
    const track = trackOf(findCourse('ocho')), { nets, heard } = runTogether(track, 2, 3400, { laps: 1, nerves: 20 }), firm = (me: number) => heard[me].filter(({ type }) => ['lap', 'finish', 'ko', 'lead'].includes(type));
    // Cada equipo da el número 0 al suyo: visto desde el otro, los números van cambiados.
    const swapped = firm(1).map((e) => ({ ...e, player: 1 - (e as { player: number }).player }));
    expect(firm(0).filter(({ type }) => type === 'lap').length).toBe(2);
    expect(swapped).toEqual(firm(0));
    for (const [me, net] of nets.entries()) {
      const wrecks = heard[me].filter((e) => e.type === 'explosion');
      for (const [ship, { present }] of net.ships.entries()) if (!present) expect(wrecks.some((e) => e.type === 'explosion' && e.ship === ship)).toBe(true);
      expect(heard[me].filter((e) => e.type === 'count').map((e) => (e.type === 'count' ? e.value : -1))).toEqual([3, 2, 1, 0]);
    }
    expect(nets[0].final.length).toBe(30);
    expect(nets[1].final.map(({ id, ...rest }) => ({ id: id > 1 ? id : 1 - id, ...rest }))).toEqual(nets[0].final);
  }, 60_000);

  it('si un jugador se va, su nave sigue en carrera', () => {
    const track = trackOf(findCourse('metro')), { race, dice } = newRace(track, 2), net = new NetRace(race, track, dice, SEED, 1), drive = nervous(track, 3);
    net.reset(0);
    net.hear(0, 0, Array.from({ length: 10 }, () => 0));
    for (let i = 0; i < 20; i++) { net.rewind(); net.step(drive(net)); }
    net.part(0);
    for (let i = 0; i < 900; i++) { net.rewind(); expect(net.step(drive(net))).toBe(true); }
    expect(net.racers[1].distance).toBeGreaterThan(8000);
    expect(net.ships[1].speed * 21.6).toBeGreaterThan(400);
  }, 30_000);
});
