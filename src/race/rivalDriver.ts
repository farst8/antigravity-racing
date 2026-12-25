import type { DriveInput } from '../input/driveInput';
import { neutralInput } from '../input/driveInput';
import { clamp } from '../math/vec3';
import * as C from '../physics/constants';
import type { Rules } from '../physics/rules';
import { OWN_RULES } from '../physics/rules';
import { Autopilot } from '../track/autopilot';
import type { CornerLimits } from '../track/cornerLimits';
import { LeapPilot } from '../track/leapPilot';
import type { GroundKind, LeapPad, Track, TrackZone } from '../track/track';
import { createFrame, isSteep } from '../track/track';
import type { Difficulty } from './difficulty';
import type { Racer } from './racer';

/** Lo que cada rival puede ver de la carrera. */
export interface RaceField {
  readonly racers: readonly Racer[];
  /** Los que llevan personas. */
  readonly players: readonly Racer[];
  readonly laps: number;
  /** Pasos desde la salida. */
  readonly clock: number;
}

// Referencia: cpu.c, Cpu_GenerateInputs.
/** Cada rival decide una vez cada cuatro pasos, por turnos. */
const DECISION_STEPS = 4;
/** Velocidad extra por cada unidad de retraso respecto al plan, y respecto al jugador. */
const PLAN_GAIN = 0.05;
const HUNT_GAIN = 0.01;
/** Retraso a partir del cual se corre al máximo y se usa el boost. */
const FAR_BEHIND = 1000;
const BOOST_BEHIND = 200;
const HUNT_RANGE = 2000;
const GAP_REFRESH_STEPS = 256;
/** En Death Race, quien se ha quedado atrás no persigue: afloja a esta parte de su ritmo y espera a que el jugador dé la vuelta (propio). */
const AMBUSH = 0.6;
/** Alcance de los ataques: distancia a lo largo de la pista y entre carriles. */
const ATTACK_AHEAD = 184;
const ATTACK_ASIDE = 92;
/** El doble toque se teclea en los pasos 3 y 1 de una cuenta de 5, como en el original. */
const TAP_COUNT = 5;
/** Tregua tras la salida, con la parrilla todavía apretada. */
const TRUCE_STEPS = 6 * C.STEPS_PER_SECOND;

// Ajustes propios para esta pista.
const LANE_SPEED = 5;
const WALL_MARGIN = 48;
const EDGE_MARGIN = 105;
/** Sin margen que recoja a quien pisa el borde de un tramo abierto, hay que dejar sitio también para el empujón de otra nave. */
const BARE_EDGE_MARGIN = 150;
const INSIDE_LINE = 95_000;
const PIT_SIGHT = 3200;
const PAD_SIGHT = 1500;
const NARROWS_SIGHT = 2600;
const PASS_ASIDE = 78;
/** Distancia a la que ve el hielo y el barro, y hueco que les deja (cpu.c, segmentDirt y segmentIce: 46 unidades). */
const GROUND_SIGHT = 2400;
const GROUND_ROOM = 46;
/** Cuánto más deprisa cambia de carril cuando lo que viene es barro: a su ritmo normal no llegaría a apartarse. */
const DODGE_URGENCY = 2.2;
/** Potencia mínima al levantar el pie: evita que el motor se apague y se encienda a cada paso. */
const MIN_POWER = 0.2;
const POWER_GAIN = 0.12;
/** Un atajo por el aire se decide a esta distancia de su banda, con tiempo para coger el turbo que lleva delante. */
const LEAP_SIGHT = 3600;
/** Y a esta otra se confirma: hay que ir ya lanzado y en el carril. */
const LEAP_CHECK = 1700;
const LEAP_KMH = 700;
const LEAP_ASIDE = 80;
/** Lo que le puede faltar entonces para la velocidad que pide la banda: aún queda recta para cogerla, y casi siempre un turbo. */
const LEAP_SLACK = 60;
/** Y lo que tiene que faltarle para la que lo haría pasarse de largo: de ahí a la banda aún se acelera. */
const LEAP_SPARE = 90;
/** Potencia mínima con la que se ataca el salto. */
const LEAP_POWER = 1.08;
/** Desde dónde se coge carrera para un hueco. */
const GAP_RUN_UP = 3500;
/** Cuánto hay que pasarse de lo que admite una curva para frenar de verdad: en las del cartucho hay huecos y turbos que acaban en una horquilla. */
const BRAKE_OVER = 1.15;
/** Y en una cresta con la pista de canto, cuando la pista no sujeta a quien se despega. */
const CREST_BRAKE_OVER = 1.04;
/** Energía por debajo de la cual se cuida la nave, en partes de la que cabe, y lo que se afloja entonces en las curvas. */
const FRAIL = 0.4;
const FRAIL_CORNERING = 0.86;
/** Energía con la que se atreve a gastar boost y con la que ya busca la recarga, en partes de la que cabe; más si el boost puede dejarlo a cero. */
const BOOST_ENERGY = 0.45;
const PIT_ENERGY = 0.55;
const BARE_BOOST_ENERGY = 0.62;
const BARE_PIT_ENERGY = 0.7;
/** Deriva a partir de la cual levanta el pie para recuperar el agarre, si las físicas no lo recogen en el borde (racer.c, sin acelerar se vuelve a agarrar). */
const SLIP = 3;
/** Pasos que mira por delante antes de girar sobre sí mismo: en plena curva, o junto a un borde abierto, el giro lo saca de la pista. */
const SPIN_AHEAD = 70;
/** Curvatura a partir de la cual el rival no gasta el boost. */
const BOOST_CURVATURE = 1 / 5000;
/** Y en las del cartucho tampoco lo gasta si lo que habrá al acabarse, a tantos pasos, no admite ir tanto más deprisa. */
const BOOST_STEPS = 80;
const BOOST_ROOM = 1.3;

/** Conduce una nave rival: ritmo, trazada, adelantamientos, recarga, boost y ataques. */
export class RivalDriver {
  /** Carril que ocupa ahora mismo la nave, medido desde el centro. */
  lane = 0;
  private wantedLane = 0;
  private homeLane = 0;
  private targetSpeed = 0;
  private behind = 0;
  private huntGap = 0;
  private hunting = false;
  private charging = false;
  /** Hay barro o minas delante y se está apartando. */
  private dodging = false;
  private taps = 0;
  private spins = false;
  private boosts = false;
  /** Banda de salto que tiene delante, y si piensa usarla. */
  private band: LeapPad | null = null;
  private leaping = false;
  /** Carril exacto en el que quiere caer. */
  private readonly aim = { s: 0, lateral: 0 };
  /** Dónde y cuándo empezó el salto en curso. */
  private readonly takeoff = { distance: 0, clock: 0 };
  /** Lo ganado al plan por el aire en esta vuelta primera o en el resto de la carrera. */
  private bonus = 0;
  private bonusLap = 1;
  private flying = false;
  /** Tiempo previsto para la primera vuelta y para el total de `laps`; de ahí en adelante se sigue al mismo ritmo. */
  private readonly plan = { firstLap: 0, race: 0, laps: 0 };
  private readonly pilot: Autopilot;
  private readonly leaper: LeapPilot;
  /** Físicas que no recogen a quien se sale: aquí se cuida más. */
  private readonly bare: boolean;
  private readonly edgeMargin: number;
  private readonly boostEnergy: number;
  private readonly pitEnergy: number;
  /** Pista del cartucho: más rota que las nuestras, y con curvas que castigan más. */
  private readonly wary: boolean;
  private readonly ahead = createFrame();
  private readonly command = neutralInput();
  /** Suelo que rodea si puede. */
  private readonly shunned: ReadonlyArray<TrackZone & { readonly kind?: GroundKind | 'mine' }>;

  /** @param hunted en Death Race: ni recarga ni deja que lo pillen en la zona de energía (cpu.c, segmentPit) */
  constructor(private readonly track: Track, private readonly corners: CornerLimits, private readonly random: () => number, private readonly hunted = false, { openMargin, reserve }: Rules = OWN_RULES) {
    const { grounds, pits, mines } = track.zones;
    this.shunned = Object.freeze([...grounds, ...(hunted ? pits : []), ...mines.map(({ s, lateral }) => ({ start: track.wrap(s - C.MINE_REACH), length: 2 * C.MINE_REACH, lateral, halfWidth: C.MINE_REACH, kind: 'mine' as const }))]);
    this.pilot = new Autopilot(track);
    this.leaper = new LeapPilot(track);
    this.wary = track.zones.rails.length > 0;
    this.bare = openMargin === 0;
    this.edgeMargin = openMargin > 0 ? EDGE_MARGIN : BARE_EDGE_MARGIN;
    this.boostEnergy = reserve > 0 ? BOOST_ENERGY : BARE_BOOST_ENERGY;
    this.pitEnergy = reserve > 0 ? PIT_ENERGY : BARE_PIT_ENERGY;
  }

  /** @param rank puesto previsto, desde 0; @param hunter si persigue a un jugador en lugar de seguir su plan; @param laps vueltas en las que se abren los huecos previstos */
  reset(me: Racer, rank: number, hunter: boolean, level: Difficulty, laps: number): void {
    const { surface } = me.vehicle;
    this.lane = this.wantedLane = this.homeLane = surface.lateral;
    this.hunting = hunter;
    this.charging = this.spins = this.boosts = false;
    this.leaping = this.flying = false;
    this.band = null;
    this.bonus = 0;
    this.bonusLap = 1;
    this.taps = 0;
    this.huntGap = 200;
    this.targetSpeed = level.raceKmh / C.KMH_PER_UNIT;
    // Tiempos previstos por puesto: los huecos crecen hacia la cola (cpu.c, func_i3_80116A50).
    const delay = (rank * level.gap + (level.gapGrowth * rank * (rank - 1)) / 2) * C.STEPS_PER_SECOND;
    const steps = (distance: number, kmh: number): number => (distance * C.KMH_PER_UNIT) / kmh;
    this.plan.laps = laps;
    this.plan.firstLap = steps(this.track.length, level.firstLapKmh) + delay / laps;
    this.plan.race = this.plan.firstLap + steps(this.track.length * (laps - 1), level.raceKmh) + (delay * (laps - 1)) / laps;
  }

  /** Deja de correr por su cuenta y va a por el jugador. */
  hunt(): void { this.hunting = true; }

  drive(me: Racer, field: RaceField, level: Difficulty): DriveInput {
    const v = me.vehicle;
    this.followLeap(me, field);
    if (field.clock % DECISION_STEPS === me.id % DECISION_STEPS) this.decide(me, field, level);
    const pace = this.dodging ? LANE_SPEED * DODGE_URGENCY : LANE_SPEED;
    this.lane += clamp(this.wantedLane - this.lane, -pace, pace);

    Object.assign(this.command, this.pilot.drive(v, this.lane, Infinity, this.leaping, this.dodging ? DODGE_URGENCY : 1));
    const { command } = this;
    if (this.leaping && this.band) this.leaper.steer(v, this.band, this.aim, command);
    command.accelerate = true;
    // Mantiene la velocidad pedida: la de equilibrio más una corrección por la diferencia.
    const cruise = (this.targetSpeed * (1 - C.DRAG_FORWARD)) / v.stats.thrustHigh;
    v.power = this.leaping ? Math.max(LEAP_POWER, level.maxPower) : clamp(cruise + (this.targetSpeed - v.speed) * POWER_GAIN, MIN_POWER, level.maxPower);
    // Un hueco se salta lanzado, vaya como vaya la carrera: quien llega despacio se queda corto.
    if (this.track.gapAhead(v.s, GAP_RUN_UP)) v.power = Math.max(v.power, 1);
    command.brake = (this.wary || this.bare) && !v.airborne && !this.leaping && v.speed > this.corners.at(v.s) * (this.bare && isSteep(v.surface.basis.up) ? CREST_BRAKE_OVER : BRAKE_OVER);
    if (this.bare && !v.airborne && v.ground !== 'ice' && Math.abs(v.localLateral) > SLIP) command.accelerate = command.strafeLeft = command.strafeRight = false;
    if (command.brake) command.accelerate = false;
    // Con el morro abajo se vuela menos, igual que un jugador experto.
    if (v.airborne && command.pitch === 0) command.pitch = -0.5;

    command.boostPressed = this.boosts;
    command.spinPressed = this.spins;
    command.strafeLeftPressed = command.strafeRightPressed = false;
    this.boosts = this.spins = false;
    if (this.taps !== 0) {
      const left = this.taps > 0, count = Math.abs(this.taps);
      if (count === 3 || count === 1) {
        if (left) command.strafeLeftPressed = true;
        else command.strafeRightPressed = true;
      }
      this.taps -= Math.sign(this.taps);
    }
    return command;
  }

  /** Termina el atajo al volver al asfalto y suma al plan lo ganado: si no, el rival se pararía a esperar su hora. */
  private followLeap(me: Racer, field: RaceField): void {
    const { leaping } = me.vehicle;
    if (leaping && !this.flying) {
      this.takeoff.distance = me.distance;
      this.takeoff.clock = field.clock;
    }
    if (!leaping && this.flying) {
      const pace = this.track.length / this.plan.firstLap, gained = me.distance - this.takeoff.distance - (field.clock - this.takeoff.clock) * pace;
      if (this.leaping && gained > 0) {
        this.bonus += gained;
        if (this.bonusLap === 1) this.plan.race -= gained / pace;
      }
      this.leaping = false;
    }
    this.flying = leaping;
    // Desde la segunda vuelta el plan parte del tiempo real de la primera, que ya cuenta sus atajos.
    if (this.bonusLap === 1 && me.lap > 1) this.bonus = 0;
    this.bonusLap = me.lap;
  }

  /** Elige si saltará la banda que viene. Quien va retrasado se arriesga más; quien llega lento o descolocado, se echa atrás. */
  private considerLeap(me: Racer, level: Difficulty): void {
    const v = me.vehicle, { s, lateral } = v.surface;
    if (v.leaping) return;
    const band = this.track.leapAhead(s, LEAP_SIGHT);
    if (band !== this.band) {
      this.band = band;
      this.leaping = !!band?.landing && this.random() < level.leaps * (this.behind > BOOST_BEHIND ? 2 : 1);
      if (band?.landing) {
        this.lane = lateral;
        this.aim.s = band.landing.s;
        this.aim.lateral = band.landing.lateral + (this.random() - 0.5) * LEAP_ASIDE;
      }
    }
    if (!this.leaping || !band) return;
    const ahead = this.track.wrap(band.start - s);
    if (ahead < LEAP_CHECK && ahead > LEAP_CHECK - 2 * DECISION_STEPS * v.speed && (v.kmh < Math.max(LEAP_KMH, (band.landing?.kmh ?? 0) - LEAP_SLACK) || v.kmh > (band.landing?.most ?? Infinity) - LEAP_SPARE || Math.abs(lateral - LeapPilot.lane(band)) > LEAP_ASIDE)) this.leaping = false;
  }

  private decide(me: Racer, field: RaceField, level: Difficulty): void {
    this.setPace(me, field, level);
    this.considerLeap(me, level);
    if (this.leaping && this.band) this.wantedLane = LeapPilot.lane(this.band);
    else this.chooseLane(me, field, level);
    if (field.clock > TRUCE_STEPS && !this.leaping) this.considerAttack(me, field, level);
    const v = me.vehicle;
    this.track.sample(v.s + v.speed * 25, this.ahead);
    this.boosts = v.boostUnlocked && !v.boosting && !v.airborne && this.behind > BOOST_BEHIND
      && v.energy > v.stats.maxEnergy * this.boostEnergy && Math.abs(this.ahead.curvature) < BOOST_CURVATURE
      && (!(this.wary || this.bare) || this.corners.at(v.s + v.speed * BOOST_STEPS) > v.speed * BOOST_ROOM);
  }

  /** Velocidad pedida: la del plan de carrera, o la necesaria para vigilar a un jugador. */
  private setPace(me: Racer, field: RaceField, level: Difficulty): void {
    const { clock, laps } = field;
    const { length } = this.track;
    const lastStretch = me.lap >= laps && me.distance > length * (laps - 1 / 3);
    const prey = this.hunting && !lastStretch ? this.nearestPlayer(me, field) : null;
    const top = (level.raceKmh * level.maxPower) / C.KMH_PER_UNIT;

    const firstLap = me.lapSteps[0] ?? this.plan.firstLap;
    const pace = me.lap === 1 ? length / firstLap : (length * (this.plan.laps - 1)) / Math.max(1, this.plan.race - firstLap);
    const planned = (me.lap === 1 ? clock * pace : length + (clock - firstLap) * pace) + this.bonus;
    if (prey) {
      if ((me.id + clock) % GAP_REFRESH_STEPS < DECISION_STEPS) this.huntGap = this.random() * 400 - 10;
      // En Death Race no se persigue a quien saca vueltas, sino a quien se tiene cerca.
      this.behind = (this.hunted ? this.gapTo(me, prey) : prey.distance - me.distance) + this.huntGap;
      const near = this.behind < HUNT_RANGE;
      this.targetSpeed = near ? prey.vehicle.speed + this.behind * HUNT_GAIN : this.hunted ? pace * AMBUSH : top;
      // En la primera vuelta nadie corre más que su plan.
      if (me.lap === 1) this.targetSpeed = Math.min(this.targetSpeed, pace * 1.08);
    } else {
      this.behind = planned - me.distance;
      this.targetSpeed = this.behind > FAR_BEHIND ? top : pace + this.behind * PLAN_GAIN;
    }
    this.targetSpeed = Math.min(clamp(this.targetSpeed, pace * 0.6, top), this.corners.at(me.vehicle.s) * level.cornering * (this.wary && me.vehicle.energy < me.vehicle.stats.maxEnergy * FRAIL ? FRAIL_CORNERING : 1));
  }

  private chooseLane(me: Racer, field: RaceField, level: Difficulty): void {
    const v = me.vehicle;
    const { energy, stats: { maxEnergy }, s } = v;
    this.track.sample(s + v.speed * 20, this.ahead);
    // Se cierra hacia el interior de la curva que viene, sin que todos acaben en el mismo carril.
    let lane = this.homeLane * 0.75 + clamp(this.ahead.curvature * INSIDE_LINE, -110, 110);

    if (!this.hunted && (this.charging ? energy > maxEnergy * 0.97 : energy < maxEnergy * this.pitEnergy)) this.charging = !this.charging;
    const pit = this.charging ? this.upcoming(this.track.zones.pits, s, PIT_SIGHT) : null;
    const pad = level.seeksPads ? this.upcoming(this.track.zones.boostPads, s, PAD_SIGHT) : null;
    const zone = pit ?? pad;
    if (zone) lane = zone.lateral + clamp(this.homeLane * 0.2, -zone.halfWidth * 0.5, zone.halfWidth * 0.5);

    // Se mira el suelo antes de buscar hueco y otra vez después: nadie adelanta por el barro si puede evitarlo.
    const { halfWidth: room } = v.surface;
    lane = this.avoidGrounds(this.avoidTraffic(me, field, this.avoidGrounds(lane, s, room)), s, room);
    // Se cuenta también el ancho que viene: a la salida del tubo hay que estar ya en el centro.
    const halfWidth = Math.min(this.ahead.halfWidth, v.surface.halfWidth, this.track.sample(s + NARROWS_SIGHT, this.ahead).halfWidth);
    const open = this.track.isOpen(s) || this.track.isOpen(s + v.speed * 25);
    const limit = Math.max(0, halfWidth - (open ? this.edgeMargin : WALL_MARGIN));
    this.wantedLane = clamp(lane, -limit, limit);
  }

  /** Rodea el hielo, el barro y lo demás que no quiere pisar por el lado más cercano a su carril. Si no dejan paso, sigue recto. */
  private avoidGrounds(lane: number, s: number, halfWidth: number): number {
    const { shunned } = this;
    this.dodging = false;
    if (shunned.length === 0) return lane;
    const near = shunned.filter((z) => this.track.wrap(z.start - s) < GROUND_SIGHT || this.track.wrap(s - z.start) < z.length), limit = halfWidth - WALL_MARGIN;
    const free = (l: number): boolean => Math.abs(l) <= limit && near.every((z) => Math.abs(l - z.lateral) >= z.halfWidth + GROUND_ROOM - 1);
    this.dodging = near.some((z) => z.kind === 'mud' || z.kind === 'mine');
    if (free(lane)) return lane;
    const ways = near.flatMap((z) => [z.lateral - z.halfWidth - GROUND_ROOM, z.lateral + z.halfWidth + GROUND_ROOM]).filter(free);
    return ways.length === 0 ? lane : ways.reduce((best, l) => (Math.abs(l - lane) < Math.abs(best - lane) ? l : best));
  }

  /** Busca hueco para adelantar: se aparta 92 unidades del que va delante (cpu.c, func_i3_80117A4C). */
  private avoidTraffic(me: Racer, field: RaceField, lane: number): number {
    const v = me.vehicle;
    let nearest = Infinity, chosen = lane;
    for (const other of field.racers) {
      if (other === me || !other.vehicle.present) continue;
      const gap = this.gapTo(me, other);
      const closing = v.speed - other.vehicle.speed;
      if (gap <= 0 || gap > 150 + Math.max(0, closing) * 40 || gap >= nearest) continue;
      const { lateral } = other.vehicle.surface;
      if (Math.abs(lateral - v.surface.lateral) > PASS_ASIDE && Math.abs(lateral - lane) > PASS_ASIDE) continue;
      nearest = gap;
      const side = v.surface.lateral === lateral ? Math.sign(-lateral || 1) : Math.sign(v.surface.lateral - lateral);
      const room = v.surface.halfWidth - WALL_MARGIN - side * lateral;
      chosen = lateral + (room > ATTACK_ASIDE ? side : -side) * ATTACK_ASIDE;
    }
    return chosen;
  }

  /** Con alguien al costado, a veces golpea; con un jugador justo detrás, a veces gira. */
  private considerAttack(me: Racer, field: RaceField, level: Difficulty): void {
    const v = me.vehicle;
    const { halfWidth, lateral } = v.surface;
    if (v.attack !== 'none' || v.airborne || this.taps !== 0 || halfWidth * 2 < ATTACK_AHEAD || this.track.isOpen(v.s + v.speed * 20)) return;
    for (const other of field.racers) {
      if (other === me || !other.vehicle.present || other.finishSteps > 0) continue;
      const gap = this.gapTo(me, other), aside = other.vehicle.surface.lateral - lateral;
      if (Math.abs(gap) > ATTACK_AHEAD || Math.abs(aside) > ATTACK_ASIDE * 1.4) continue;
      // Entre rivales también hay golpes, pero pocos: si no, la parrilla se vaciaría sola.
      const human = field.players.includes(other), rate = human ? 1 : 0.15;
      const roll = this.random();
      if (Math.abs(gap) < ATTACK_ASIDE && roll < level.sideAttack * rate) this.taps = Math.sign(aside || 1) * TAP_COUNT;
      else if (gap < 0 && human && roll < level.sideAttack * rate + level.spinAttack && !(this.bare && this.tricky(v))) this.spins = true;
      else continue;
      return;
    }
  }

  /** Si lo que viene pide ir agarrado: una curva justa o un borde sin muro. */
  private tricky({ s, speed }: Racer['vehicle']): boolean {
    return [0.5, 1].some((k) => this.track.isOpen(s + speed * SPIN_AHEAD * k) || this.corners.at(s + speed * SPIN_AHEAD * k) < speed * 1.1);
  }

  /** De los jugadores que siguen en carrera, el que tiene más cerca. */
  private nearestPlayer(me: Racer, field: RaceField): Racer | null {
    let nearest: Racer | null = null;
    for (const r of field.players) {
      if (r.finishSteps > 0 || r.retiredAt > 0) continue;
      if (!nearest || Math.abs(r.distance - me.distance) < Math.abs(nearest.distance - me.distance)) nearest = r;
    }
    return nearest;
  }

  /** Distancia con signo hasta otra nave, por el camino corto. */
  private gapTo(me: Racer, other: Racer): number {
    const d = this.track.wrap(other.vehicle.s - me.vehicle.s);
    return d > this.track.length / 2 ? d - this.track.length : d;
  }

  private upcoming(zones: readonly TrackZone[], s: number, sight: number): TrackZone | null {
    return zones.find((z) => this.track.wrap(z.start - s) < sight || this.track.wrap(s - z.start) < z.length) ?? null;
  }
}
