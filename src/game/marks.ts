import type { Rules } from '../physics/rules';
import { DIFFICULTIES } from '../race/difficulty';
import { LIVERY_NAMES } from '../rendering/shipModel';
import { isShip } from '../shipyard/fleet';
import type { CourseSpec } from './courses';
import { GhostStore, ghostKeyOf } from './ghost';
import type { Mode } from './modes';
import { BestTime, keyUnder } from './records';

/** Las marcas guardadas de una pista con unas físicas. */
export class Marks {
  readonly lap: BestTime;
  readonly ghosts: GhostStore;
  /** Mejor carrera en cada dificultad, y a solas. */
  private readonly races: readonly BestTime[];
  private readonly trial: BestTime;
  /** Lo que se ha tardado en no dejar a nadie. */
  private readonly hunt: BestTime;

  constructor(course: CourseSpec, rules: Rules) {
    const lapKey = keyUnder(course.lapKey, rules), raceKey = keyUnder(course.raceKey, rules);
    this.lap = new BestTime(lapKey);
    this.races = DIFFICULTIES.map((d) => new BestTime(`${raceKey}.${d.id}`));
    this.trial = new BestTime(`${raceKey}.contrarreloj`);
    this.hunt = new BestTime(`${raceKey}.caza`);
    this.ghosts = new GhostStore(ghostKeyOf(raceKey), (look) => isShip(look.ship) && LIVERY_NAMES[look.livery] !== undefined);
  }

  /** Marca de la carrera entera que toca batir. */
  race(mode: Mode, difficulty: number): BestTime { return mode === 'death' ? this.hunt : mode === 'trial' ? this.trial : this.races[difficulty]; }
}

const known = new Map<string, Marks>();

/** Las de una pista concreta con unas físicas: siempre el mismo objeto, para que el menú y la carrera vean lo mismo. */
export function marksOf(course: CourseSpec, rules: Rules): Marks {
  const key = keyUnder(course.id, rules), marks = known.get(key) ?? new Marks(course, rules);
  known.set(key, marks);
  return marks;
}
