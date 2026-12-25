import type { DriveInput } from '../input/driveInput';
import { Vec3, clamp } from '../math/vec3';
import * as C from '../physics/constants';
import type { MachineStats } from '../physics/machine';
import { computeStats } from '../physics/machine';
import type { Rules } from '../physics/rules';
import { OWN_RULES } from '../physics/rules';
import { Vehicle } from '../physics/vehicle';
import { Autopilot } from '../track/autopilot';
import { CornerLimits } from '../track/cornerLimits';
import type { Track } from '../track/track';
import type { Difficulty } from './difficulty';
import { paced } from './difficulty';
import type { Racer } from './racer';
import { createRacer } from './racer';
import type { RaceField } from './rivalDriver';
import { RivalDriver } from './rivalDriver';
import { RIVALS, SHIPS, pilotName } from './roster';
import { Standings } from './standings';

/** Lo ocurrido en un paso; lo consumen el sonido, los efectos, el HUD y la vibración. */
export type RaceEvent =
  | { readonly type: 'contact'; readonly pos: Vec3; readonly vel: Vec3; readonly strength: number; readonly ships: readonly [number, number]; readonly attack: boolean }
  | { readonly type: 'explosion'; readonly pos: Vec3; readonly vel: Vec3; readonly ship: number; /** Se estrella tras caer de la pista. */ readonly fallen: boolean }
  /** Reventón parcial durante el trompo, o al pisar una mina; `stage` va de 0 a 1 según se acerca el final. */
  | { readonly type: 'blast'; readonly pos: Vec3; readonly vel: Vec3; readonly ship: number; readonly stage: number }
  /** Una nave enciende el motor en la parrilla. */
  | { readonly type: 'wake'; readonly ship: number; readonly pos: Vec3 }
  /** Cuenta atrás: 3, 2, 1 y 0 para la salida. */
  | { readonly type: 'count'; readonly value: number }
  /** Un jugador destruye a otra nave. */
  | { readonly type: 'ko'; readonly player: number }
  /** Un jugador completa una vuelta: la que acaba de terminar y su duración en pasos. */
  | { readonly type: 'lap'; readonly player: number; readonly lap: number; readonly steps: number }
  | { readonly type: 'finish'; readonly player: number; readonly position: number }
  /** Un jugador toma la cabeza. */
  | { readonly type: 'lead'; readonly player: number };

export const LAPS = 3;
/** Vuelta en la que se abre el boost manual. */
const BOOST_LAP = 2;
/** Vueltas de una carrera sin fin: más de las que nadie va a dar. */
const ENDLESS_LAPS = 999;
/** Parrilla en cuatro carriles escalonados, cada puesto 100 unidades por detrás (racer.c, Racer_SetupStartPositions). */
const GRID_FIRST = 146;
const GRID_SPACING = 100;
const GRID_LANE = 50;
/** Un número por segundo hasta la salida (racer.c, gRaceIntroTimer: 220, 160, 100 y 40). */
export const COUNTDOWN_STEPS = 3 * C.STEPS_PER_SECOND;
/** Los rivales encienden el motor a lo largo de la cuenta, cada uno en su momento y todos antes de salir (racer.c, unk_2A4: de 1 a 150 pasos). */
const WAKE_SPREAD = 150;
/** Ritmo del piloto automático que lleva al jugador después de la meta. */
const COOLDOWN_KMH = 560;
/** Y la que coge si viene un hueco sin pista, desde donde se le da carrera: despacio no se llega al otro lado. */
const COOLDOWN_LEAP_KMH = 900;
const COOLDOWN_RUN_UP = 4000;
/** Tras la salida el orden baila: tomar la cabeza no cuenta hasta pasado este tiempo. */
const LEAD_MIN_STEPS = 5 * C.STEPS_PER_SECOND;
/** En Death Race, energía de los rivales (racer.c, energy y maxEnergy por 0.5) y ajuste de motor más alto que llevan (cpu.c, de 0 a 0.2). */
const HUNTED_ENERGY = 0.5;
const HUNTED_ENGINE = 0.2;
/** Una mina estalla como uno de los reventones del trompo: de 0 a 1. */
const MINE_BLAST = 0.35;
/** Cuando quedan estos, dejan de dar vueltas y plantan cara: si no, el final sería buscar a uno solo por toda la pista (propio). */
const LAST_STAND = 6;

export interface RaceOptions {
  readonly laps?: number;
  /** Número de rivales; por defecto, los que hacen falta para juntar las 30 naves del original. */
  readonly rivals?: number;
  readonly random?: () => number;
  /** Ritmo de los rivales en esta pista: 1 es el de una pista normal. */
  readonly pace?: number;
  /** Prácticas: no hay meta y el boost está abierto desde la salida (racer.c, GAMEMODE_PRACTICE con RACER_STATE_CAN_BOOST). */
  readonly endless?: boolean;
  /**
   * Death Race: tampoco hay meta, y se gana cuando no queda ningún rival en la pista, lo haya sacado quien lo haya sacado. Llevan la mitad
   * de energía y el boost está abierto desde la salida (racer.c, GAMEMODE_DEATH_RACE y Racer_RetireRacer).
   */
  readonly hunt?: boolean;
  /** Con qué físicas se corre; las mismas para todas las naves. */
  readonly rules?: Rules;
}

/** Lo que se ve de una carrera: de aquí leen las cámaras, los marcadores, el sonido y los dibujos. En línea no es la propia carrera (net/netRace.ts). */
export type RaceView = Pick<Race, 'players' | 'endless' | 'hunt' | 'rules' | 'ships' | 'racers' | 'events' | 'countdown' | 'clock' | 'started' | 'left' | 'gap' | 'nameOf'> & {
  readonly standings: Pick<Standings, 'order' | 'laps'>;
};

/** Jugadores, rivales, clasificación y choques entre todas las naves. Los jugadores son siempre los primeros de cada lista. */
export class Race {
  /** Cuántos jugadores hay. */
  readonly players: number;
  readonly endless: boolean;
  /** Death Race: se trata de destruir a todos. */
  readonly hunt: boolean;
  readonly rules: Rules;
  readonly ships: readonly Vehicle[];
  readonly racers: readonly Racer[];
  readonly standings: Standings;
  readonly events: RaceEvent[] = [];
  /** Pasos que faltan para la salida, y pasos desde ella. */
  countdown = COUNTDOWN_STEPS;
  clock = 0;
  private tuned: Difficulty;

  private readonly drivers: readonly RivalDriver[];
  /** Quien lleva la nave de cada jugador después de la meta. */
  private readonly pilots: readonly Autopilot[];
  private readonly random: () => number;
  private readonly pace: number;
  private readonly field: RaceField & { clock: number };
  /** Jugador que va en cabeza, o -1. */
  private leader = -1;
  private readonly touching = new Set<number>();
  /** Último jugador que ha tocado cada nave, y pasos que quedan para atribuirle su destrucción (racer.c, unk_28C y unk_288). */
  private readonly toucher: number[];
  private readonly credit: number[];
  private readonly exploded: boolean[];
  /** Pasos que tarda cada nave en encender el motor desde que empieza la cuenta. */
  private readonly delays: number[];
  /** Pasos que lleva ardiendo cada nave. */
  private readonly burning: number[];
  private readonly delta = new Vec3();
  private readonly closing = new Vec3();

  /** @param stats la nave de cada jugador */
  constructor(private readonly track: Track, stats: readonly MachineStats[], level: Difficulty, options: RaceOptions = {}) {
    const extra = stats.length - 1, { hunt = false, endless = hunt, laps = endless ? ENDLESS_LAPS : LAPS, rivals = RIVALS.length - extra, random = Math.random, pace = 1, rules = OWN_RULES } = options;
    this.players = stats.length;
    this.endless = endless;
    this.hunt = hunt;
    this.rules = rules;
    this.pace = pace;
    this.tuned = paced(level, pace);
    this.random = random;
    this.pilots = stats.map(() => new Autopilot(track));
    // Un segundo jugador ocupa el sitio del primer rival: los demás conservan su número.
    const entries = RIVALS.slice(extra, extra + rivals);
    const corners = new CornerLimits(track, rules.freeFlight);
    this.drivers = entries.map(() => new RivalDriver(track, corners, random, hunt, rules));
    const machine = (ship: number): MachineStats => {
      if (!hunt) return computeStats(SHIPS[ship], SHIPS[ship].engine);
      const own = computeStats(SHIPS[ship], random() * HUNTED_ENGINE);
      return { ...own, maxEnergy: own.maxEnergy * HUNTED_ENERGY };
    };
    this.ships = [...stats.map((own) => new Vehicle(track, own, rules)), ...entries.map((r) => new Vehicle(track, machine(r.ship), rules))];
    this.racers = this.ships.map((v, i) => createRacer(i, v));
    this.standings = new Standings(this.racers, track.length, laps);
    this.field = { racers: this.racers, players: this.racers.slice(0, this.players), laps, clock: 0 };
    this.credit = this.ships.map(() => 0);
    this.toucher = this.ships.map(() => 0);
    this.exploded = this.ships.map(() => false);
    for (const rival of this.ships.slice(this.players)) rival.spinOutSteps = rules.rivalSpinOut;
    this.burning = this.ships.map(() => 0);
    this.delays = this.ships.map(() => 0);
    this.reset();
  }

  get level(): Difficulty { return this.tuned; }
  set level(level: Difficulty) { this.tuned = paced(level, this.pace); }

  /** Edificios contra los que se estrella quien se sale volando. */
  set obstacles(test: ((pos: Vec3) => boolean) | null) { for (const ship of this.ships) ship.obstructed = test; }

  get started(): boolean { return this.countdown <= 0; }

  /** Rivales que siguen corriendo. */
  /** Cómo se llama un participante en las tablas. */
  nameOf(id: number): string { return pilotName(id, this.players); }

  get left(): number { return this.racers.reduce((count, { id, vehicle }) => count + Number(id >= this.players && vehicle.status === 'racing'), 0); }

  /**
   * Nueva parrilla: los rivales se barajan un poco, y ese orden dice lo bueno que será hoy cada uno.
   * @param lead pasos de espera antes del 3, mientras llega la pantalla de la salida
   * @param line quién sale en cada puesto, del primero al último; sin decirlo, los rivales por su orden y los jugadores detrás, a la par si son dos
   */
  reset(lead = 0, line: readonly number[] | null = null): void {
    const { players } = this, grid = this.racers.slice(players);
    const seed = new Map(grid.map((r) => [r, r.id + this.random() * 9]));
    grid.sort((a, b) => (seed.get(a) ?? 0) - (seed.get(b) ?? 0));
    const place = (r: Racer, row: number, lane = (row % 4) * 2 - 3): void => r.vehicle.reset(this.track.length - GRID_FIRST - row * GRID_SPACING, lane * GRID_LANE);
    if (line) line.forEach((id, row) => place(this.racers[id], row));
    else {
      grid.forEach((r, i) => place(r, i));
      this.field.players.forEach((r, i) => place(r, grid.length, players === 1 ? undefined : i * 2 - 1));
    }
    this.standings.reset();
    const hunters = Math.min(this.level.hunters, this.drivers.length);
    grid.forEach((r, i) => this.drivers[r.id - players].reset(r, i, i < hunters, this.level, this.endless ? LAPS : this.standings.laps));
    this.clock = 0;
    for (const r of this.racers) {
      r.kos = 0;
      r.vehicle.boostUnlocked = this.endless;
      r.vehicle.park();
      this.delays[r.id] = 1 + Math.floor(this.random() * WAKE_SPREAD);
    }
    this.countdown = COUNTDOWN_STEPS + lead;
    this.leader = -1;
    this.events.length = 0;
    this.touching.clear();
    this.credit.fill(0);
    this.exploded.fill(false);
    this.burning.fill(0);
  }

  /** Tras `reset`, coloca a los jugadores en otro sitio, ya en marcha, y da la salida en el paso siguiente. */
  launch(s: number, kmh: number): void {
    for (const { vehicle: v } of this.field.players) {
      v.reset(s);
      v.boostUnlocked = this.endless;
      v.vel.copy(v.basis.forward).scale(kmh / C.KMH_PER_UNIT);
      v.speed = v.localForward = kmh / C.KMH_PER_UNIT;
    }
    this.standings.reset();
    this.countdown = 1;
  }

  /** @param inputs las órdenes de cada jugador; a quien no las da, porque se ha ido, lo lleva el piloto automático */
  step(inputs: ReadonlyArray<DriveInput | null>): void {
    const { players } = this;
    this.events.length = 0;
    if (!this.started) {
      this.stepCountdown(inputs);
      return;
    }
    this.clock++;
    this.field.clock = this.clock;
    for (const r of this.racers) {
      const { vehicle: v } = r;
      if (!v.present) {
        if (this.standings.slide(r, this.clock)) this.reportLap(r);
        continue;
      }
      const previousS = v.s;
      const command = r.id >= players ? this.drivers[r.id - players].drive(r, this.field, this.level) : r.finishSteps > 0 ? this.pilots[r.id].drive(v, 0, this.track.gapAhead(v.s, COOLDOWN_RUN_UP) ? COOLDOWN_LEAP_KMH : COOLDOWN_KMH) : inputs[r.id] ?? this.pilots[r.id].drive(v);
      // Quien no la encendió durante la cuenta sale desde el suelo.
      if (command.accelerate) this.wake(v, r.id);
      v.step(command);
      const completed = this.standings.advance(r, previousS, this.clock);
      if (r.lap >= BOOST_LAP) v.boostUnlocked = true;
      v.safe = r.finishSteps > 0;
      // A quien ya arde no se le canta la vuelta, salvo que sea la última.
      if (completed && (v.status === 'racing' || r.finishSteps > 0)) this.reportLap(r);
    }
    for (let i = this.ships.length - 1; i > 0; i--) {
      for (let j = i - 1; j >= 0; j--) this.collide(j, i);
    }
    this.ships.forEach((ship, i) => this.settle(ship, i));
    if (this.hunt) this.stepHunt();
    this.standings.sort();
    this.reportPlayers();
  }

  /** Distancia de pista con signo desde una nave hasta otra: positiva si la otra va por delante. */
  gap(from: Vehicle, to: Vehicle): number {
    const d = this.track.wrap(to.s - from.s);
    return d > this.track.length / 2 ? d - this.track.length : d;
  }

  /** Las naves esperan quietas y apagadas mientras corre la cuenta: la de un jugador se enciende y se eleva en cuanto pide gas. */
  private stepCountdown(inputs: ReadonlyArray<DriveInput | null>): void {
    // Con el motor en marcha, ruge en parado; la nave no se mueve hasta la salida.
    for (const { id, vehicle: v } of this.racers) {
      const order = id < this.players ? inputs[id] : null, waited = COUNTDOWN_STEPS - this.countdown;
      if (order ? order.accelerate : waited >= this.delays[id]) this.wake(v, id);
      v.idle();
      const revving = order ? order.accelerate : (this.countdown + id * 17) % 45 < 26;
      v.thrust = v.awake && revving ? v.stats.thrustHigh * 2 : 0;
    }
    if (this.countdown <= COUNTDOWN_STEPS && this.countdown % C.STEPS_PER_SECOND === 0) this.events.push({ type: 'count', value: this.countdown / C.STEPS_PER_SECOND });
    this.countdown--;
    if (this.countdown > 0) return;
    for (const v of this.ships) v.thrust = 0;
    this.events.push({ type: 'count', value: 0 });
  }

  private wake(v: Vehicle, ship: number): void {
    if (v.awake) return;
    v.rouse();
    this.events.push({ type: 'wake', ship, pos: new Vec3().copy(v.pos) });
  }

  /** Los últimos que quedan van a por el jugador. Al caer el último, quien siga entero ha ganado, con el depósito lleno (racer.c, Racer_RetireRacer). */
  private stepHunt(): void {
    const { left } = this;
    if (left > LAST_STAND) return;
    if (left > 0) {
      for (const driver of this.drivers) driver.hunt();
      return;
    }
    for (const r of this.field.players) {
      if (r.finishSteps > 0 || r.vehicle.status !== 'racing') continue;
      r.finishSteps = this.clock;
      r.vehicle.energy = r.vehicle.stats.maxEnergy;
      r.vehicle.safe = true;
    }
  }

  private reportLap({ id, lap, lapSteps }: Racer): void {
    if (id < this.players) this.events.push({ type: 'lap', player: id, lap: lap - 1, steps: lapSteps[lapSteps.length - 1] });
  }

  private reportPlayers(): void {
    const { players } = this.field;
    for (const { id, finishSteps, position } of players) if (finishSteps === this.clock) this.events.push({ type: 'finish', player: id, position });
    const leader = players.find((r) => r.position === 1 && r.finishSteps === 0)?.id ?? -1;
    if (leader >= 0 && leader !== this.leader && this.drivers.length > 0 && !this.hunt && this.clock > LEAD_MIN_STEPS) this.events.push({ type: 'lead', player: leader });
    this.leader = leader;
  }

  /** Choque entre dos naves; `a` va antes en la lista, y los jugadores son los primeros (racer.c, Racer_Update). */
  private collide(ia: number, ib: number): void {
    const a = this.ships[ia], b = this.ships[ib];
    const key = ia * this.ships.length + ib;
    const near = Math.abs(b.pos.x - a.pos.x) < C.SHIP_CONTACT && Math.abs(b.pos.z - a.pos.z) < C.SHIP_CONTACT;
    const distance = near && a.present && b.present ? this.delta.subVectors(b.pos, a.pos).length() : Infinity;
    if (distance > C.SHIP_CONTACT) {
      this.touching.delete(key);
      return;
    }
    this.closing.subVectors(b.vel, a.vel);
    const reach = Math.max(distance, 0.01);
    const attackA = a.attack !== 'none', attackB = b.attack !== 'none';
    // Cada una encaja la parte que corresponde a la masa de la otra (racer.c, collidingStrength).
    const pushOnA = b.stats.mass / (a.stats.mass + b.stats.mass);

    if (!this.touching.has(key)) {
      this.touching.add(key);
      const impact = (Math.abs(this.delta.dot(this.closing)) / reach) * C.CONTACT_DAMAGE;
      if (ia < this.players) this.owe(ib, ia);
      if (ib < this.players) this.owe(ia, ib);
      const strong = this.rules.strongAttacks || this.players === 1;
      if (attackA && !attackB) b.damage(impact * (strong && ia < this.players ? C.PLAYER_ATTACK_DAMAGE : 1), true);
      else if (attackB && !attackA) a.damage(impact * (strong && ib < this.players ? C.PLAYER_ATTACK_DAMAGE : 1), true);
      else {
        a.damage(impact * pushOnA, true);
        b.damage(impact * (1 - pushOnA), true);
      }
      this.events.push({
        type: 'contact', ships: [ia, ib], attack: attackA || attackB, strength: clamp(impact / 12, 0.1, 1),
        pos: new Vec3().lerpVectors(a.pos, b.pos, 0.5), vel: new Vec3().lerpVectors(a.vel, b.vel, 0.5),
      });
    }

    // Solo se separan mientras se acercan. Quien ataca no retrocede; el golpeado recibe el triple.
    if (this.delta.dot(this.closing) > 0) return;
    let shareA = pushOnA, shareB = 1 - pushOnA;
    let overlap = C.SHIP_CONTACT - distance;
    if (attackA || attackB) overlap = Math.max(C.ATTACK_MIN_OVERLAP, overlap);
    if (attackA && !attackB) {
      shareA = 0; shareB = C.ATTACK_PUSH;
      b.slipTimer = C.ATTACKED_SLIP_STEPS;
    } else if (attackB && !attackA) {
      shareA = C.ATTACK_PUSH; shareB = 0;
      a.slipTimer = C.ATTACKED_SLIP_STEPS;
    }
    a.vel.addScaled(this.delta, (-shareA * overlap) / reach);
    b.vel.addScaled(this.delta, (shareB * overlap) / reach);
  }

  /** Si la nave revienta en los próximos segundos, el derribo es de ese jugador. Rozar a una que ya está perdida no cuenta otra vez. */
  private owe(ship: number, player: number): void {
    if (this.ships[ship].status !== 'racing') return;
    this.toucher[ship] = player;
    this.credit[ship] = C.KO_CREDIT_STEPS;
  }

  /** Atribuye destrucciones y avisa de las explosiones. */
  private settle(ship: Vehicle, i: number): void {
    if (this.credit[i] > 0) {
      if (ship.status !== 'racing') {
        this.credit[i] = 0;
        const { id: player, vehicle } = this.racers[this.toucher[i]];
        this.racers[player].kos++;
        if (vehicle.status === 'racing') {
          const { maxEnergy } = vehicle.stats;
          vehicle.energy = Math.min(maxEnergy, vehicle.energy + maxEnergy * C.KO_ENERGY);
        }
        this.events.push({ type: 'ko', player });
      } else {
        this.credit[i]--;
      }
    }
    if (ship.mineHit) this.events.push({ type: 'blast', ship: i, stage: MINE_BLAST, pos: new Vec3().copy(ship.pos), vel: new Vec3().copy(ship.vel) });
    if (ship.status === 'spinningOut') {
      const stage = C.SPIN_OUT_BLASTS.findIndex((at) => Math.round((at * ship.spinOutSteps) / C.SPIN_OUT_STEPS) === this.burning[i]);
      this.burning[i]++;
      if (stage >= 0) {
        this.events.push({
          type: 'blast', ship: i, stage: stage / (C.SPIN_OUT_BLASTS.length - 1),
          pos: new Vec3().copy(ship.pos), vel: new Vec3().copy(ship.vel),
        });
      }
    }
    if (!ship.present && !this.exploded[i]) {
      this.exploded[i] = true;
      this.events.push({
        type: 'explosion', ship: i, fallen: ship.status === 'lost', pos: new Vec3().copy(ship.pos), vel: new Vec3().copy(ship.finalVel),
      });
    }
  }
}
