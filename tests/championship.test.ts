import { beforeEach, describe, expect, it } from 'vitest';
import type { Arrival } from '../src/game/championship';
import { Championship, POINTS, SPARES, markOf } from '../src/game/championship';
import { findCourse, trackOf } from '../src/game/courses';
import { CUPS } from '../src/game/cups';
import { computeStats } from '../src/physics/machine';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';

const [CUP] = CUPS, MOUNT = { ship: 3, livery: 2 }, known = (): boolean => true;
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

/** Todos llegan en este orden, salvo los que se quedan fuera. */
const arrive = (order: readonly number[], out: readonly number[] = []): Arrival[] => order.map((id) => ({ id, out: out.includes(id) }));
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const cup = (players: 1 | 2 = 1, difficulty = 1): Championship => new Championship(CUP, players, 30, difficulty, Array.from({ length: players }, () => MOUNT));

describe('copas', () => {
  it.each(CUPS)('$name tiene seis pistas distintas y conocidas', ({ courses }) => {
    expect(new Set(courses).size).toBe(6);
    for (const id of courses) expect(findCourse(id).id).toBe(id);
  });
});

describe('puntos y general', () => {
  it('reparte los puntos del original y nada a quien no llega', () => {
    const c = cup();
    c.score(arrive(range(30), [28, 29]));
    const table = c.table(), of = (id: number): number => table.find((r) => r.id === id)?.points ?? -1;
    expect(POINTS).toHaveLength(30);
    expect([of(0), of(1), of(27), of(28), of(29)]).toEqual([100, 93, 17, 0, 0]);
    expect(table.map(({ rank }) => rank)).toEqual(range(30).map((i) => i + 1));
  });

  it('desempata por la última carrera y cuenta los puestos ganados', () => {
    const c = cup(), swapped = [1, 0, ...range(30).slice(2)];
    c.score(arrive(range(30)));
    expect(c.table()[0]).toMatchObject({ id: 0, climbed: 0 });
    c.score(arrive(swapped));
    // Los dos tienen 193: gana quien quedó delante en la segunda.
    expect(c.table().slice(0, 2)).toMatchObject([{ id: 1, points: 193, gained: 100, climbed: 1 }, { id: 0, points: 193, gained: 93, climbed: -1 }]);
  });

  it('la parrilla es la llegada anterior al revés', () => {
    const c = cup();
    expect(c.line).toBeNull();
    c.score(arrive([5, 0, ...range(30).filter((id) => id !== 5 && id !== 0)]));
    expect(c.line?.slice(-2)).toEqual([0, 5]);
    expect(c.line?.[0]).toBe(29);
  });

  it('señala como rival al más cercano en puntos, nunca al otro jugador', () => {
    const c = cup(2);
    expect(c.nemesis).toBe(-1);
    c.score(arrive([7, 1, 0, 9, ...range(30).filter((id) => ![7, 1, 0, 9].includes(id))]));
    expect(c.nemesis).toBe(9);
  });
});

describe('naves de repuesto', () => {
  it('empieza con las de su dificultad, se gastan y se ganan', () => {
    const c = cup(1, 2);
    expect(c.spares).toBe(SPARES[2]);
    for (let i = 0; i < SPARES[2]; i++) expect(c.spend()).toBe(true);
    expect(c.spend()).toBe(false);
    c.award();
    expect(c.spares).toBe(1);
  });
});

describe('copa a medias', () => {
  it('se retoma tal como estaba', () => {
    const c = cup(2);
    c.score(arrive(range(30).reverse(), [1]));
    expect(c.history).toEqual([[30, 0]]);
    c.spend();
    const back = Championship.resume(30, known);
    expect(back?.table()).toEqual(c.table());
    expect(back).toMatchObject({ round: 1, players: 2, spares: c.spares, difficulty: 1, course: CUP.courses[1] });
    expect(back?.line).toEqual(c.line);
    expect(back?.history).toEqual(c.history);
  });

  it('no vale si está estropeada, si falta una nave o si corren otros', () => {
    const c = cup();
    c.score(arrive(range(30)));
    expect(Championship.resume(20, known)).toBeNull();
    expect(Championship.resume(30, () => false)).toBeNull();
    store.set('campeonato', store.get('campeonato')?.replace('"round":1', '"round":77') ?? '');
    expect(Championship.resume(30, known)).toBeNull();
    store.set('campeonato', '{');
    expect(Championship.resume(30, known)).toBeNull();
  });

  it('al terminar se olvida y guarda el mejor final', () => {
    const play = (order: readonly number[]): void => { const c = cup(); for (let i = 0; i < 6; i++) c.score(arrive(order)); expect(c.finished).toBe(true); };
    play([4, 0, ...range(30).filter((id) => id !== 4 && id !== 0)]);
    expect(Championship.resume(30, known)).toBeNull();
    expect(markOf(CUP, 1)).toEqual({ rank: 2, points: 93 * 6 });
    play(range(30));
    play([...range(30)].reverse());
    expect(markOf(CUP, 1)).toEqual({ rank: 1, points: 600 });
    expect(markOf(CUP, 0)).toBeNull();
  });

  it('lo guardado con tres niveles sigue valiendo: el Expert de entonces es el Master de ahora', () => {
    const c = cup(1, 3);
    c.score(arrive(range(30)));
    const { level, ...rest } = JSON.parse(store.get('campeonato') ?? '{}') as { level: string };
    expect(level).toBe(DIFFICULTIES[3].id);
    store.set('campeonato', JSON.stringify({ ...rest, difficulty: 2 }));
    expect(Championship.resume(30, known)).toMatchObject({ round: 1, difficulty: 3 });
    store.set('campeonato', JSON.stringify({ ...rest, difficulty: 7 }));
    expect(Championship.resume(30, known)).toBeNull();
    store.set(`copa.${CUP.id}.2`, JSON.stringify({ rank: 3, points: 500 }));
    expect(markOf(CUP, 3)).toEqual({ rank: 3, points: 500 });
    expect(markOf(CUP, 2)).toBeNull();
    expect(store.has(`copa.${CUP.id}.2`)).toBe(true);
  });

  it('hay naves de repuesto para cada nivel, y menos cuanto más difícil', () => {
    expect(SPARES).toHaveLength(DIFFICULTIES.length);
    expect([...SPARES].sort((a, b) => b - a)).toEqual([...SPARES]);
  });
});

describe('parrilla de la carrera', () => {
  it('coloca a cada uno en su puesto, el primero delante', () => {
    const track = trackOf(findCourse('metro')), race = new Race(track, [computeStats(SHIPS[0], 0.5)], DIFFICULTIES[1]), line = [...range(30)].reverse();
    race.reset(0, line);
    const places = line.map((id) => race.ships[id].s);
    for (let i = 1; i < places.length; i++) expect(places[i]).toBeLessThan(places[i - 1]);
    expect(race.standings.order[0].id).toBe(29);
  });
});
