import type { Difficulty } from '../race/difficulty';
import { DIFFICULTIES } from '../race/difficulty';
import { inService } from '../race/roster';
import type { Cup } from './cups';
import { findCup } from './cups';

/** Puntos por puesto, del primero al último (racer.c, gRacePositionPoints). */
export const POINTS = [100, 93, 87, 81, 76, 71, 66, 62, 58, 54, 50, 47, 44, 41, 38, 35, 33, 31, 29, 27, 25, 23, 22, 21, 20, 19, 18, 17, 16, 15] as const;
/** Naves de repuesto con las que se empieza, según la dificultad (racer.c, gTotalLives). */
export const SPARES = [5, 4, 3, 2] as const;
/** Rivales que hay que destruir en una carrera para ganar otra nave de repuesto (racer.c, gRacersKOd). */
export const KOS_FOR_SPARE = 5;

const KEY = 'campeonato';
const BEST = 'copa';
/** Cuando había tres niveles se guardaba su posición: así se siguen leyendo las copas de entonces. */
const FORMER: ReadonlyArray<Difficulty['id']> = ['novato', 'estandar', 'experto'];

/** Nave y pintura con las que corre un jugador. */
export interface Mount { readonly ship: number; readonly livery: number }
/** Cómo acaba alguien una carrera. Van por orden de llegada. */
export interface Arrival {
  readonly id: number;
  /** Destruido o fuera de la pista: no puntúa. */
  readonly out: boolean;
}
/** Lo mismo con su tiempo, en pasos; el de quien aún corría es el que haría a ese ritmo. */
export interface TimedArrival extends Arrival { readonly steps: number }
/** Cómo va alguien en la general. */
export interface Row {
  readonly id: number;
  readonly rank: number;
  readonly points: number;
  /** Lo que ha sumado en la última carrera. */
  readonly gained: number;
  /** Puestos ganados con ella en la general, o perdidos si es negativo. */
  readonly climbed: number;
}
/** El mejor final guardado de una copa. */
export interface CupMark { readonly rank: number; readonly points: number }

interface Saved {
  readonly cup: string; readonly courses: readonly string[]; readonly players: 1 | 2; readonly level: Difficulty['id']; readonly round: number; readonly spares: number;
  readonly points: readonly number[]; readonly gained: readonly number[]; readonly order: readonly number[]; readonly mounts: readonly Mount[];
  readonly history: ReadonlyArray<readonly number[]>;
  /** Solo en las guardadas con tres niveles. */
  readonly difficulty?: number;
}

const whole = (value: unknown, low: number, high: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
/** Es una lista con cada número de 0 a `count` una sola vez. */
const isOrder = (list: unknown, count: number): boolean => Array.isArray(list) && list.length === count && new Set(list).size === count && list.every((id) => whole(id, 0, count - 1));

/** Una copa en juego, para uno o dos jugadores: qué carrera toca, los puntos de todos y las naves de repuesto. Se guarda al acabar cada carrera. */
export class Championship {
  /** Carreras terminadas; también, la que toca, contando desde 0. */
  round = 0;
  spares: number;
  /** Puntos de cada participante, por su número en la carrera, y los de la última. */
  private points: number[];
  private gained: number[];
  /** Orden de llegada de la última carrera; vacío antes de la primera. */
  private order: number[] = [];
  /** Puesto de cada jugador en cada carrera terminada; 0 si no llegó. */
  history: ReadonlyArray<readonly number[]> = [];

  /** @param entrants cuántos corren; los jugadores son los primeros números */
  constructor(readonly cup: Cup, readonly players: 1 | 2, readonly entrants: number, readonly difficulty: number, public mounts: readonly Mount[]) {
    this.spares = SPARES[difficulty];
    this.points = Array.from({ length: entrants }, () => 0);
    this.gained = [...this.points];
  }

  /** Pista de la carrera que toca. */
  get course(): string { return this.cup.courses[this.round]; }
  get finished(): boolean { return this.round >= this.cup.courses.length; }

  /** Quién sale en cada puesto: al revés de como llegaron en la anterior (cpu.c, la parrilla del Gran Premio). En la primera, la de siempre. */
  get line(): readonly number[] | null { return this.order.length > 0 ? [...this.order].reverse() : null; }

  /** El que más cerca va del primer jugador en puntos: es a quien hay que vigilar. Nadie antes de la primera carrera. */
  get nemesis(): number {
    if (this.round === 0) return -1;
    const [mine] = this.points;
    let best = -1, least = Infinity;
    for (const { id, points } of this.table()) {
      if (id < this.players || Math.abs(points - mine) >= least) continue;
      best = id;
      least = Math.abs(points - mine);
    }
    return best;
  }

  /** Suma los puntos de una carrera y pasa a la siguiente. @param arrivals todos, por orden de llegada */
  score(arrivals: readonly Arrival[]): void {
    this.gained.fill(0);
    arrivals.forEach(({ id, out }, i) => {
      if (out) return;
      this.gained[id] = POINTS[Math.min(i, POINTS.length - 1)];
      this.points[id] += this.gained[id];
    });
    this.order = arrivals.map(({ id }) => id);
    this.history = [...this.history, Array.from({ length: this.players }, (_, player) => arrivals.findIndex(({ id, out }) => id === player && !out) + 1)];
    this.round++;
    this.save();
  }

  /** Gasta una nave de repuesto. @returns falso si no quedaba ninguna */
  spend(): boolean {
    if (this.spares === 0) return false;
    this.spares--;
    this.save();
    return true;
  }

  award(): void {
    this.spares++;
    this.save();
  }

  /** La general. A igualdad de puntos manda la última carrera y, si no la hubo, los jugadores van delante (menus.c, la tabla del Gran Premio). */
  table(): readonly Row[] {
    const last = new Map(this.order.map((id, i) => [id, i])), rank = (points: readonly number[]): number[] =>
      points.map((_, id) => id).sort((a, b) => points[b] - points[a] || (last.get(a) ?? a) - (last.get(b) ?? b));
    const before = new Map(rank(this.points.map((points, id) => points - this.gained[id])).map((id, i) => [id, i]));
    return rank(this.points).map((id, i) => ({ id, rank: i + 1, points: this.points[id], gained: this.gained[id], climbed: this.round > 1 ? (before.get(id) ?? i) - i : 0 }));
  }

  save(): void {
    if (this.finished) {
      forget();
      this.keepMark();
      return;
    }
    const { cup, players, difficulty, round, spares, points, gained, order, mounts, history } = this;
    const saved: Saved = { cup: cup.id, courses: cup.courses, players, level: DIFFICULTIES[difficulty].id, round, spares, points, gained, order, mounts, history };
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* Sin almacenamiento, la copa dura lo que la sesión. */ }
  }

  /** El mejor final es de quien corre solo. */
  private keepMark(): void {
    if (this.players > 1) return;
    const { rank, points } = this.table().find(({ id }) => id === 0) as Row, best = markOf(this.cup, this.difficulty);
    if (best && (best.rank < rank || (best.rank === rank && best.points >= points))) return;
    try { localStorage.setItem(`${BEST}.${this.cup.id}.${DIFFICULTIES[this.difficulty].id}`, JSON.stringify({ rank, points })); } catch { /* Sin almacenamiento no hay marca. */ }
  }

  /** La copa a medias, si hay una y sigue valiendo: que no hayan cambiado las pistas ni el número de naves. */
  static resume(entrants: number, known: (mount: Mount) => boolean): Championship | null {
    let saved: Partial<Saved>;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> ?? {}; } catch { return null; }
    const cup = findCup(saved.cup, saved.courses), { players, round, spares, points, gained, order, history } = saved, mounts = Array.isArray(saved.mounts) ? saved.mounts.map((mount) => ({ ...mount, ship: inService(mount?.ship) })) : null;
    const level = saved.level ?? FORMER[saved.difficulty ?? -1], difficulty = DIFFICULTIES.findIndex(({ id }) => id === level);
    if (!cup || (players !== 1 && players !== 2) || difficulty < 0) return null;
    if (!whole(round, 0, cup.courses.length - 1) || !whole(spares, 0, 99) || !mounts || mounts.length !== players || !mounts.every(known)) return null;
    const tally = (list: unknown): list is number[] => Array.isArray(list) && list.length === entrants && list.every((n) => whole(n, 0, 9999));
    if (!tally(points) || !tally(gained) || (round > 0 && !isOrder(order, entrants))) return null;
    if (!Array.isArray(history) || history.length !== round || !history.every((places) => Array.isArray(places) && places.length === players && places.every((n) => whole(n, 0, entrants)))) return null;
    const championship = new Championship(cup, players, entrants, difficulty, mounts);
    Object.assign(championship, { round, spares, points: [...points], gained: [...gained], order: round > 0 ? [...order ?? []] : [], history });
    return championship;
  }
}

/** Se acabó la copa a medias. */
export function forget(): void {
  try { localStorage.removeItem(KEY); } catch { /* Tampoco se había guardado. */ }
}

export function markOf({ id }: Pick<Cup, 'id'>, difficulty: number): CupMark | null {
  const level = DIFFICULTIES[difficulty].id;
  try {
    const saved = JSON.parse(localStorage.getItem(`${BEST}.${id}.${level}`) ?? localStorage.getItem(`${BEST}.${id}.${FORMER.indexOf(level)}`) ?? 'null') as Partial<CupMark> | null;
    return saved && whole(saved.rank, 1, 99) && whole(saved.points, 0, 9999) ? { rank: saved.rank, points: saved.points } : null;
  } catch { return null; }
}
