import type { DriveInput } from '../input/driveInput';
import type { Dice } from '../math/random';
import { Vec3 } from '../math/vec3';
import type { Vehicle } from '../physics/vehicle';
import type { Race, RaceEvent, RaceView } from '../race/race';
import type { Racer } from '../race/racer';
import type { Placed } from '../race/standings';
import { pilotName } from '../race/roster';
import { arrivalsOf } from '../race/standings';
import type { Track } from '../track/track';
import { Memento } from './memento';
import { NO_ORDERS, blankOrders, keepGoing, pack, unpack } from './orders';

/** Pasos que se puede ir por delante de lo último que se sabe seguro de los demás: un cuarto de segundo. Más allá se les espera. */
export const MOST_AHEAD = 15;
/** Cada cuántos pasos se saca un número de cómo va la carrera, para compararlo con el de los demás. */
export const SUM_EVERY = 60;
/** Un mismo choque puede caer un paso antes o después al rehacer la carrera: a menos de estos pasos es el mismo. */
const SAME_THING = 20;

/** Un participante, con el número que tiene en este equipo. */
class SeenRacer implements Racer {
  constructor(readonly id: number, private readonly of: Racer) {}
  get vehicle(): Vehicle { return this.of.vehicle; }
  get distance(): number { return this.of.distance; }
  get lap(): number { return this.of.lap; }
  get position(): number { return this.of.position; }
  get lapSteps(): number[] { return this.of.lapSteps; }
  get finishSteps(): number { return this.of.finishSteps; }
  get retiredAt(): number { return this.of.retiredAt; }
  get glide(): number { return this.of.glide; }
  get glideSteps(): number { return this.of.glideSteps; }
  get kos(): number { return this.of.kos; }
}

/**
 * Una carrera que se corre a la vez en varios equipos. Todos la simulan entera y solo se mandan las órdenes de cada jugador; como los cálculos
 * dan lo mismo en todas partes (math/exact.ts), sale igual en todos. No se espera a nadie: de lo que aún no ha llegado se supone que cada uno
 * sigue haciendo lo mismo, y cuando llega se vuelve al último momento seguro y se rehace desde ahí.
 *
 * Hacia fuera es una carrera como otra cualquiera en la que el jugador de este equipo es siempre el primero.
 */
export class NetRace implements RaceView {
  readonly players: number;
  readonly ships: readonly Vehicle[];
  readonly racers: readonly Racer[];
  readonly standings: { readonly order: Racer[]; readonly laps: number };
  /** Lo que hay que ver y oír en este paso. Los choques y reventones, en cuanto parece que ocurren; vueltas, metas y derribos, cuando ya es seguro. */
  readonly events: RaceEvent[] = [];
  /** Naves que se habían dado por perdidas y no lo estaban. */
  readonly revived: number[] = [];
  /** Lo que se ha apartado cada nave al rehacer los últimos pasos, para que el dibujo no dé un salto. */
  readonly drift: readonly Vec3[];
  /** Jugadores que ya no corren, y es seguro. */
  readonly out: boolean[];
  /** Cómo estaba la carrera cuando ha terminado el último jugador: lo mismo en todos los equipos. Vacío hasta entonces. */
  final: readonly Placed[] = [];

  /** Órdenes de cada jugador, por pasos, y los que se han ido. */
  private readonly log: number[][];
  private readonly gone: boolean[];
  /** Pasos simulados, y los que no van a cambiar. */
  private present = 0;
  private settled = 0;
  private readonly memento: Memento;
  /** Número de cada participante en este equipo, por el que tiene en la carrera, y al revés. */
  private readonly seenAs: readonly number[];
  private readonly real: readonly number[];
  private readonly orders: DriveInput[];
  private readonly given: Array<DriveInput | null>;
  private readonly before: readonly Vec3[];
  private readonly shattered: boolean[];
  private readonly noticed = new Map<string, number>();
  private readonly sums = new Map<number, number>();
  private readonly scratch = new Float64Array(1);
  private readonly words = new Uint32Array(this.scratch.buffer);

  /**
   * @param race recién creada, con todas las naves y ajustes puestos y el azar en `dice`; nadie más debe tocarla
   * @param me número del jugador de este equipo; @param names cómo se llama cada jugador, por su número
   */
  constructor(private readonly race: Race, private readonly track: Track, private readonly dice: Dice, private readonly seed: number, readonly me: number, private readonly names: readonly string[] = []) {
    const { players, ships, racers, standings } = race;
    this.players = players;
    this.real = ships.map((_, i) => (i === 0 ? me : i <= me ? i - 1 : i));
    this.seenAs = ships.map((_, i) => this.real.indexOf(i));
    this.ships = this.real.map((i) => ships[i]);
    this.racers = this.real.map((i, id) => new SeenRacer(id, racers[i]));
    this.standings = { order: [...this.racers], laps: standings.laps };
    this.drift = ships.map(() => new Vec3());
    this.before = ships.map(() => new Vec3());
    this.shattered = ships.map(() => false);
    this.log = Array.from({ length: players }, () => []);
    this.gone = this.log.map(() => false);
    this.out = this.log.map(() => false);
    this.orders = blankOrders(players);
    this.given = [...this.orders];
    this.memento = new Memento([race, dice], [track, race.rules, ...ships.map((ship) => ship.stats)]);
  }

  get endless(): boolean { return this.race.endless; }
  get hunt(): boolean { return this.race.hunt; }
  get rules(): Race['rules'] { return this.race.rules; }
  get countdown(): number { return this.race.countdown; }
  get clock(): number { return this.race.clock; }
  get started(): boolean { return this.race.started; }
  get left(): number { return this.race.left; }
  nameOf(id: number): string { return id === 0 ? 'You' : this.names[this.real[id]] || pilotName(id, this.players); }
  gap(from: Vehicle, to: Vehicle): number { return this.race.gap(from, to); }

  /** Pasos dados hasta ahora, y cuántos de ellos se han dado sin saber lo que hacían todos los demás. */
  get steps(): number { return this.present; }
  get guessed(): number { return this.present - this.settled; }
  /** Pasos que ya no van a cambiar. */
  get settledSteps(): number { return this.settled; }
  /** Hay que esperar a los demás. */
  get stuck(): boolean { return this.guessed >= MOST_AHEAD; }

  /** @param lead pasos de espera antes del 3 */
  reset(lead: number): void {
    this.dice.state = this.seed;
    this.race.reset(lead);
    this.present = this.settled = 0;
    for (const log of this.log) log.length = 0;
    this.gone.fill(false);
    this.out.fill(false);
    this.shattered.fill(false);
    this.final = [];
    this.events.length = this.revived.length = 0;
    this.noticed.clear();
    this.sums.clear();
    this.memento.save();
    this.show();
  }

  /** Órdenes ajenas que han llegado: las de unos pasos seguidos. Las que ya se tenían no cuentan. @param player su número en la carrera */
  hear(player: number, first: number, orders: readonly number[]): void {
    const log = this.log[player];
    if (player === this.me || this.gone[player] || first > log.length) return;
    for (let i = log.length - first; i < orders.length; i++) log.push(orders[i]);
  }

  /** Pasos de los que se tienen las órdenes de un jugador. */
  heard(player: number): number { return this.log[player].length; }

  /** Las órdenes propias desde un paso. */
  since(first: number): readonly number[] { return this.log[this.me].slice(first); }

  /** Un jugador se ha ido: a partir de la última orden suya que se tiene, lleva su nave el piloto automático. */
  part(player: number): void { this.gone[player] = true; }
  hasLeft(player: number): boolean { return this.gone[player]; }

  /** El número que resume cómo estaba la carrera en ese paso, si ya es seguro. */
  sumAt(step: number): number | undefined { return this.sums.get(step); }

  /** Rehace lo que haga falta con lo que ha llegado desde la última vez. Va antes de `step`. */
  rewind(): void {
    const { race: { ships }, memento, present, before, drift, real } = this;
    this.events.length = this.revived.length = 0;
    for (const d of drift) d.set(0, 0, 0);
    const known = Math.min(present, ...this.log.map((log, player) => (this.gone[player] ? Infinity : log.length)));
    if (known <= this.settled) return;
    ships.forEach((ship, i) => before[i].copy(ship.pos));
    memento.restore();
    while (this.settled < known) {
      this.simulate(this.settled++);
      this.settle();
    }
    memento.save();
    for (let step = known; step < present; step++) this.simulate(step);
    real.forEach((i, seen) => { if (ships[i].present) drift[seen].subVectors(before[i], ships[i].pos); });
  }

  /** Un paso más, con las órdenes propias. @returns falso si no se puede dar hasta saber algo más de los demás */
  step(mine: DriveInput): boolean {
    if (this.stuck) return false;
    this.log[this.me].push(pack(mine));
    this.simulate(this.present++);
    for (const e of this.race.events) if (this.isNew(e, this.present)) this.tell(e);
    this.findWrecks();
    this.show();
    return true;
  }

  private simulate(step: number): void {
    this.log.forEach((log, player) => {
      const known = step < log.length;
      this.given[player] = !known && this.gone[player] ? null : unpack(known ? log[step] : keepGoing(log[log.length - 1] ?? NO_ORDERS), this.orders[player]);
    });
    this.race.step(this.given);
  }

  /** Lo que trae un paso que ya no va a cambiar. */
  private settle(): void {
    const { race, settled } = this;
    for (const e of race.events) if (isFirm(e) || this.isNew(e, settled)) this.tell(e);
    for (let i = 0; i < race.players; i++) this.out[this.seenAs[i]] = !race.ships[i].present && race.racers[i].retiredAt > 0;
    if (this.final.length === 0 && race.racers.every(({ id, finishSteps, retiredAt, vehicle }) => id >= race.players || this.gone[id] || finishSteps > 0 || (retiredAt > 0 && !vehicle.present))) {
      this.final = arrivalsOf(race, this.track.length).map((arrival) => ({ ...arrival, id: this.seenAs[arrival.id] }));
    }
    if (settled % SUM_EVERY === 0) this.sums.set(settled, this.sum());
  }

  /** Un número en el que cambia todo si cambia la última cifra de una sola nave. */
  private sum(): number {
    const { scratch, words } = this;
    let sum = this.dice.state;
    for (const { pos, vel, energy } of this.race.ships) {
      for (const value of [pos.x, pos.y, pos.z, vel.x, vel.y, vel.z, energy]) {
        scratch[0] = value;
        sum = (Math.imul(Math.imul(sum, 31) + words[0], 31) + words[1]) | 0;
      }
    }
    return sum >>> 0;
  }

  /** ¿Es un suceso de los que se enseñan en cuanto parece que ocurren, y aún no se ha enseñado? */
  private isNew(e: RaceEvent, step: number): boolean {
    if (isFirm(e) || e.type === 'explosion') return false;
    const key = `${e.type}.${e.type === 'contact' ? e.ships.join('.') : e.type === 'count' ? e.value : e.type === 'blast' ? `${e.ship}.${e.stage}` : 'ship' in e ? e.ship : ''}`, last = this.noticed.get(key);
    if (last !== undefined && Math.abs(step - last) < SAME_THING) return false;
    this.noticed.set(key, step);
    return true;
  }

  /** Las naves que faltan de pronto, o que vuelven a estar porque no se habían perdido. */
  private findWrecks(): void {
    this.ships.forEach((ship, seen) => {
      if (ship.present === !this.shattered[seen]) return;
      this.shattered[seen] = !ship.present;
      if (ship.present) this.revived.push(seen);
      else this.events.push({ type: 'explosion', ship: seen, fallen: ship.status === 'lost', pos: new Vec3().copy(ship.pos), vel: new Vec3().copy(ship.finalVel) });
    });
  }

  /** Apunta un suceso con los números de este equipo. */
  private tell(e: RaceEvent): void {
    const { seenAs, events } = this;
    if ('player' in e) events.push({ ...e, player: seenAs[e.player] });
    else if ('ships' in e) events.push({ ...e, ships: [seenAs[e.ships[0]], seenAs[e.ships[1]]] });
    else if ('ship' in e) events.push({ ...e, ship: seenAs[e.ship] });
    else events.push(e);
  }

  /** Pone al día la clasificación que se ve desde aquí. */
  private show(): void { this.race.standings.order.forEach(({ id }, i) => { this.standings.order[i] = this.racers[this.seenAs[id]]; }); }
}

/** Lo que no se puede desdecir: suma vueltas, récords y derribos, o acaba la carrera. */
const isFirm = ({ type }: RaceEvent): boolean => type === 'lap' || type === 'finish' || type === 'ko' || type === 'lead';
