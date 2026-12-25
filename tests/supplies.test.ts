import { beforeEach, describe, expect, it } from 'vitest';
import { compile } from '../src/editor/compile';
import { sketchOf } from '../src/editor/convert';
import type { Item, Sketch } from '../src/editor/sketch';
import { readSketch, writeSketch } from '../src/editor/sketchFile';
import { Workbench } from '../src/editor/workbench';
import { GeneratorLog } from '../src/game/generatorLog';
import { baseOf, codeFrom, codeSpace, isCode, pick } from '../src/generator/courseCode';
import type { Generated } from '../src/generator/courseGenerator';
import { generate } from '../src/generator/courseGenerator';
import { EXTRA_KEYS, TRAITS, USUAL, findCode, traitsOf, withExtras } from '../src/generator/traits';
import type { ExtraKey, Traits } from '../src/generator/traits';
import { seededRandom } from '../src/math/random';
import { neutralInput } from '../src/input/driveInput';
import { computeStats } from '../src/physics/machine';
import { DIFFICULTIES } from '../src/race/difficulty';
import { Race } from '../src/race/race';
import { SHIPS } from '../src/race/roster';
import { buildCircuit } from '../src/track/circuitBuilder';
import { flies } from '../src/track/leapAim';

const random = seededRandom(2027);
/** La misma pista base con otros extras. */
const like = (code: string, extras: Partial<Pick<Traits, ExtraKey>>): Generated => generate(withExtras(code, { ...USUAL, ...extras }));
const sketchFor = ({ circuit, traits }: Generated): Sketch => sketchOf(circuit, { name: 'Prueba', place: traits.place, music: 'muteCity', neon: 0x37e8ff });
const kinds = (items: readonly Item[], kind: Item['kind']): Item[] => items.filter((item) => item.kind === kind);

beforeEach(() => {
  const store = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

describe('códigos de diez letras', () => {
  it('sin nada especial son los de siempre, de ocho; con algo, llevan dos más', () => {
    for (let i = 0; i < 200; i++) {
      const base = codeFrom(Math.floor(random() * codeSpace())), extras = Object.fromEntries(EXTRA_KEYS.map((key) => [key, pick<unknown>(random, TRAITS[key])])) as unknown as Pick<Traits, ExtraKey>, code = withExtras(base, extras);
      expect(withExtras(base, USUAL)).toBe(base);
      expect(traitsOf(base)).toMatchObject(USUAL);
      expect(isCode(code)).toBe(true);
      expect(code).toHaveLength(EXTRA_KEYS.every((key) => extras[key] === USUAL[key]) ? 8 : 10);
      expect(baseOf(code)).toBe(base);
      expect(traitsOf(code)).toEqual({ ...traitsOf(base), ...extras });
    }
  });

  it('dos letras de más que no dicen nada no valen, y una de menos tampoco', () => {
    const base = codeFrom(123456789), code = withExtras(base, { ...USUAL, bands: 'lots' }), symbols = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789'];
    expect(isCode(code.slice(0, 9))).toBe(false);
    expect(symbols.flatMap((a) => symbols.map((b) => base + a + b)).filter(isCode)).toHaveLength(1079);
  });

  it('pedir otra cantidad de turbos conserva el dibujo; pedir otro sitio, no', () => {
    const log = new GeneratorLog(random), before = log.code = findCode({ ...USUAL, place: 'city' }, random);
    log.wants.pads = TRAITS.pads.indexOf('tons') + 1;
    log.adapt();
    expect(baseOf(log.code)).toBe(before);
    expect(traitsOf(log.code).pads).toBe('tons');
    log.wants.place = TRAITS.place.indexOf('ocean') + 1;
    log.adapt();
    expect(traitsOf(log.code)).toMatchObject({ place: 'ocean', pads: 'tons' });
  });
});

describe('turbos y energía a la carta', () => {
  const BASES = Array.from({ length: 5 }, () => findCode({ ...USUAL, section: 'none' }, random));

  it('hay los turbos que se piden', () => {
    for (const base of BASES) {
      const counts = TRAITS.pads.map((pads) => like(base, { pads, chain: 'easy' }).track.zones.boostPads.length);
      // En una vuelta corta y revirada, pocos y los normales pueden ser los mismos.
      for (let i = 1; i < counts.length; i++) expect(counts[i], `${base} ${counts}`).toBeGreaterThan(counts[i - 1] - Number(i === 2));
    }
  }, 30000);

  it('fáciles van en fila, y difíciles de un borde al otro', () => {
    /** De un turbo al siguiente, cuando están seguidos: lo que hay que apartarse, respecto a la calzada. */
    const swing = (code: string, chain: Traits['chain']): number => {
      const { zones: { boostPads } } = like(code, { pads: 'many', chain }).track, steps = boostPads.flatMap((pad, i) => { const next = boostPads[i + 1]; return next && next.start - pad.start < 2600 ? [Math.abs(next.lateral - pad.lateral)] : []; });
      return steps.reduce((sum, n) => sum + n, 0) / steps.length;
    };
    for (const base of BASES) expect(swing(base, 'hard'), base).toBeGreaterThan(swing(base, 'easy') * 4);
  }, 30000);

  it('hay las zonas de energía que se piden, igual de anchas todas', () => {
    for (const base of BASES) for (const pits of [1, 3, 5] as const) {
      const widths = (['narrow', 'normal', 'wide', 'full'] as const).map((pitWidth) => {
        const { features, missing, track: { zones } } = like(base, { pits, pitWidth });
        expect([features.stops, missing], `${base} ${pits} ${pitWidth}`).toEqual([pits, 0]);
        // La del final son dos franjas, menos la que va de lado a lado.
        expect(zones.pits).toHaveLength(pitWidth === 'full' ? pits : pits + 1);
        expect(zones.pits.every(({ lateral }) => (lateral === 0) === (pitWidth === 'full'))).toBe(true);
        return Math.min(...zones.pits.map(({ halfWidth }) => halfWidth));
      });
      for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThan(widths[i - 1]);
    }
  }, 60000);
});

describe('pistas con bandas de salto', () => {
  const SHAPES = ['ring', 'blocks', 'hairpins', 'spikes', 'slalom'] as const;
  const courses = SHAPES.map((shape) => generate(findCode({ shape, bands: 'lots', section: 'none', size: 'long', hills: 'gentle' }, random)));

  it('las de atajo llevan de verdad a otro tramo, y las demás cruzan la calzada', () => {
    let shortcuts = 0;
    for (const { code, track, features } of courses) {
      const { leaps } = track.zones;
      expect(leaps.length, code).toBeGreaterThan(0);
      expect(features.leaps, code).toBe(leaps.length);
      for (const pad of leaps) {
        if (!pad.landing) { expect(pad.lateral, code).toBe(0); continue; }
        shortcuts++;
        expect(pad.landing.kmh, code).toBeLessThanOrEqual(900);
        for (const kmh of [pad.landing.kmh ?? 0, 900]) expect(flies(track, pad, pad.landing, kmh), code).toBe(true);
      }
    }
    expect(shortcuts).toBeGreaterThan(courses.length * 2);
  }, 30000);

  it('los rivales las usan y casi todos acaban', () => {
    let leaped = 0;
    for (const { code, track } of courses.slice(0, 3)) {
      const race = new Race(track, [computeStats(SHIPS[0], 0.5)], DIFFICULTIES[3], { rivals: 29, laps: 2 }), up = new Set<number>();
      for (let i = 0; i < 60 * 300 && race.racers.slice(1).some(({ finishSteps }, k) => finishSteps === 0 && race.ships[k + 1].present); i++) {
        race.step([neutralInput()]);
        race.ships.forEach((ship, k) => { if (k > 0 && ship.leaping) up.add(k); });
      }
      leaped += up.size;
      expect(race.racers.slice(1).filter(({ finishSteps }) => finishSteps > 0).length, code).toBeGreaterThan(20);
    }
    expect(leaped).toBeGreaterThan(30);
  }, 60000);

  it('pasan al editor con sus atajos, y se guardan', () => {
    for (const built of courses) {
      const sketch = sketchFor(built), again = buildCircuit(compile(sketch).circuit).zones.leaps, { leaps } = built.track.zones;
      expect(kinds(sketch.items, 'leap'), built.code).toHaveLength(leaps.length);
      expect(again.map(({ landing }) => landing !== null), built.code).toEqual(leaps.map(({ landing }) => landing !== null));
      expect(readSketch(writeSketch(sketch))?.items).toEqual(JSON.parse(writeSketch(sketch)).items ?? sketch.items);
    }
  }, 30000);
});

describe('en el editor', () => {
  const bench = (seed: number): Workbench => new Workbench(sketchFor(generate(findCode({ ...USUAL, shape: 'hairpins', section: 'none' }, seededRandom(seed)))));

  it('una banda nueva cae donde sirve de atajo, y se puede llevar al siguiente', () => {
    const one = bench(3);
    one.layer = 'items';
    one.add('leap');
    one.update(Infinity);
    const { index } = one, first = one.leapOf(index);
    expect(one.sketch.items[index].kind).toBe('leap');
    expect(first?.landing).toBeTruthy();
    expect(one.aim()).toBe(true);
    one.update(Infinity);
    const next = one.leapOf(one.index);
    expect(next?.landing).toBeTruthy();
    expect(next?.start).not.toBe(first?.start);
  });

  it('se reparten turbos y energía por toda la vuelta, y deshacer devuelve lo que había', () => {
    for (const seed of [1, 2, 3]) {
      const one = bench(seed), before = JSON.stringify(one.sketch.items), counts: number[] = [];
      for (const pads of TRAITS.pads) { one.layPads(pads, 'easy'); counts.push(kinds(one.sketch.items, 'boost').length); }
      for (let i = 1; i < counts.length; i++) expect(counts[i], `${seed}: ${counts}`).toBeGreaterThan(counts[i - 1]);
      for (const width of TRAITS.pitWidth) for (const zones of [1, 3, 5]) { one.layPits(zones, width); expect(one.zones, `${seed} ${width}`).toBe(zones); }
      expect(kinds(one.sketch.items, 'boost')).toHaveLength(counts[counts.length - 1]);
      one.update(Infinity);
      expect(one.track.zones.pits).toHaveLength(5);
      one.undo();
      one.undo();
      expect(JSON.stringify(one.sketch.items)).toBe(before);
    }
  }, 30000);
});
