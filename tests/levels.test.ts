import { beforeEach, describe, expect, it } from 'vitest';
import { findCourse, trackOf } from '../src/game/courses';
import { marksOf } from '../src/game/marks';
import { computeStats } from '../src/physics/machine';
import { ORIGINAL_RULES, OWN_RULES } from '../src/physics/rules';
import { seededRandom } from '../src/math/random';
import type { Difficulty } from '../src/race/difficulty';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { Autopilot } from '../src/track/autopilot';

const [, STANDARD, EXPERT, MASTER] = DIFFICULTIES;
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

/** Una carrera entera. @returns segundos de los rivales que llegan, en orden */
function run(id: string, level: Difficulty, rules = OWN_RULES): number[] {
  const course = findCourse(id), track = trackOf(course), pilot = new Autopilot(track);
  const race = new Race(track, [computeStats(SHIPS[0], 0.5)], level, { rules, pace: course.pace, random: seededRandom(5) });
  for (let i = 0; i < 60 * 200 && !race.racers.slice(1).every((r) => r.finishSteps > 0 || !r.vehicle.present); i++) race.step([pilot.drive(race.ships[0], 0, 900)]);
  return race.racers.slice(1).filter((r) => r.finishSteps > 0).map((r) => r.finishSteps / 60).sort((a, b) => a - b);
}

describe('niveles de los rivales', () => {
  it('son cuatro, como en el original, y Expert queda entre Standard y Master, más cerca de Master', () => {
    expect(DIFFICULTIES.map(({ name }) => name)).toEqual(['Novice', 'Standard', 'Expert', 'Master']);
    for (const key of ['firstLapKmh', 'raceKmh', 'gap', 'gapGrowth', 'maxPower', 'cornering', 'sideAttack', 'spinAttack', 'leaps'] as const) {
      const way = (EXPERT[key] - STANDARD[key]) / (MASTER[key] - STANDARD[key]);
      expect(way, key).toBeGreaterThan(0.5);
      expect(way, key).toBeLessThan(0.75);
    }
  });

  it('en carrera también: el tiempo del ganador queda pasada la mitad del camino', () => {
    const [standard, expert, master] = [STANDARD, EXPERT, MASTER].map((level) => run('ocho', level)[0]), way = (standard - expert) / (standard - master);
    expect(way).toBeGreaterThan(0.45);
    expect(way).toBeLessThan(0.8);
  }, 30_000);

  it('los récords del nivel más alto son los que se guardaron cuando se llamaba Expert', () => {
    const course = { ...findCourse('metro'), id: 'niveles' };
    store.set(`${course.raceKey}.experto`, '6000');
    const marks = marksOf(course, OWN_RULES);
    expect(marks.race('race', 3).steps).toBe(6000);
    expect(marks.race('race', 2).steps).toBe(0);
  });

  it('con las físicas del original casi todos llegan también en Master', () => {
    // La cresta de Silent Ribbon los despedía, y en los bordes abiertos de Midnight Metro se salían derrapando.
    expect(run('cinta', MASTER, ORIGINAL_RULES).length).toBeGreaterThanOrEqual(28);
    expect(run('metro', MASTER, ORIGINAL_RULES).length).toBeGreaterThanOrEqual(28);
  }, 30_000);
});
