import type { CourseSpec } from '../game/courses';
import { marksOf } from '../game/marks';
import type { Mode } from '../game/modes';
import { formatMark } from '../game/records';
import type { Settings } from '../game/settings';
import { PHYSICS } from '../game/settings';
import { RULES } from '../physics/rules';

/** Un dato de una ficha: qué es y cuánto vale. */
export type Fact = readonly [label: string, value: string];

/**
 * Récords de una pista con las físicas elegidas. Si no son las de siempre se dice, porque los tiempos son otros.
 * @param mode a qué se va a correr, para la marca de la carrera entera; en prácticas o en un campeonato no la hay
 */
export function recordFacts(course: CourseSpec, { physics, difficulty }: Settings, mode: Mode | null): Fact[] {
  const marks = marksOf(course, RULES[physics]), facts: Fact[] = [['Lap record', formatMark(marks.lap.steps)]];
  if (mode && mode !== 'practice') facts.push(['Course record', formatMark(marks.race(mode, difficulty).steps)]);
  if (physics > 0) facts.push(['Physics', PHYSICS[physics]]);
  return facts;
}
