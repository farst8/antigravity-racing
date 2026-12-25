import { beforeEach, describe, expect, it } from 'vitest';
import { SPARES, Championship } from '../src/game/championship';
import { findCourse, trackOf } from '../src/game/courses';
import { CUPS, drawWildCup, newCup } from '../src/game/cups';
import { codeOf, generatedCourse, idOf, raceKeyOf } from '../src/game/generatedCourses';
import { GeneratorLog } from '../src/game/generatorLog';
import { SYMBOLS, cleanCode, codeFrom, codeSpace, isCode, numberOf, pick, randomOf } from '../src/generator/courseCode';
import { generate } from '../src/generator/courseGenerator';
import { inspect } from '../src/generator/inspector';
import { LENGTHS } from '../src/generator/layout';
import { CHARACTER_NAMES, PLACES, TRAITS, TRAIT_KEYS, codeOfTraits, drawCharacter, findCode, fits, traitsOf } from '../src/generator/traits';
import type { Traits } from '../src/generator/traits';
import { seededRandom } from '../src/math/random';
import { surround } from '../src/rendering/surroundings';
import { buildCircuit } from '../src/track/circuitBuilder';
import { createFrame } from '../src/track/track';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } } });
});

const random = seededRandom(77), f = createFrame();
/** Una muestra con todos los caracteres, sitios y medidas, y lo demás como caiga. */
const SAMPLE = [...CHARACTER_NAMES.flatMap((name) => Array.from({ length: 4 }, () => findCode({}, random, name))), ...PLACES.flatMap((place) => TRAITS.size.map((size) => findCode({ place, size }, random)))];
/** Un código escrito sin mirar: sus parámetros pueden ser cualquiera. */
const typed = (): string => Array.from({ length: 8 }, () => pick(random, [...SYMBOLS])).join('');

describe('códigos', () => {
  it('se escriben de cualquier manera: minúsculas, guiones, y ceros y unos que son letras', () => {
    expect(cleanCode(' tu-0m1ngs ')).toBe('TUOMINGS');
    expect(isCode('TUOMINGS')).toBe(true);
    expect(isCode('TUOMING')).toBe(false);
    expect(codeOf('x-tu0mings')).toBe('TUOMINGS');
    expect(codeOf('metro')).toBeNull();
    expect(findCourse('x-tu0mings').code).toBe('TUOMINGS');
  });

  it('cada número tiene el suyo, y se lee de vuelta', () => {
    for (const n of [0, 1, 2, 1574640, codeSpace() - 1, ...Array.from({ length: 200 }, () => Math.floor(random() * codeSpace()))]) {
      expect(isCode(codeFrom(n))).toBe(true);
      expect(numberOf(codeFrom(n))).toBe(n);
    }
  });

  it('llevan dentro los parámetros', () => {
    for (let i = 0; i < 200; i++) {
      const traits = Object.fromEntries(TRAIT_KEYS.map((key) => [key, pick<unknown>(random, TRAITS[key])])) as unknown as Traits;
      expect(traitsOf(codeOfTraits(traits, Math.floor(random() * 10000)))).toEqual(traits);
    }
  });

  it('se encuentra uno que cumpla lo que se pide', () => {
    const wish = { place: 'canyon', width: 'narrow', loops: 2, ice: 'lots' } as const;
    for (let i = 0; i < 100; i++) expect(fits(findCode(wish, random), wish)).toBe(true);
  });

  it('sin pedir nada sale de todo, extremos incluidos', () => {
    const met = new Map<string, Set<unknown>>(TRAIT_KEYS.map((key) => [key, new Set()]));
    for (let i = 0; i < 700; i++) for (const [key, value] of Object.entries(traitsOf(findCode({}, random)))) met.get(key)?.add(value);
    for (const key of TRAIT_KEYS) expect([...met.get(key) ?? []].sort(), key).toEqual([...TRAITS[key]].sort());
  });

  it('un carácter solo da lo suyo, y los últimos que han salido no se repiten casi nunca', () => {
    for (let i = 0; i < 60; i++) {
      expect(traitsOf(findCode({}, random, 'leaps')).jumps).toBeGreaterThan(2);
      expect(traitsOf(findCode({}, random, 'tangle')).shape).toBe('knot');
      expect(traitsOf(findCode({}, random, 'ledge')).drops).toBe('all');
      // Con lo pedido no todos valen: los que quedan sí lo admiten.
      expect(['streets', 'leaps', 'rink', 'ledge', 'carnival']).toContain(drawCharacter({ shape: 'blocks' }, random));
    }
    const seen = CHARACTER_NAMES.slice(0, 6), again = Array.from({ length: 400 }, () => drawCharacter({}, random, seen)).filter((name) => seen.includes(name));
    expect(again.length).toBeLessThan(20);
  });
});

describe('pistas generadas', () => {
  it('el mismo código da siempre la misma pista', () => {
    const code = SAMPLE[7], [a, b] = [generate(code), generate(code)];
    expect(b.circuit).toEqual(a.circuit);
    expect(b.features).toEqual(a.features);
    expect(b.track.length).toBe(a.track.length);
  });

  it('con cualquier mezcla de parámetros sale una que se puede terminar y que los cumple', () => {
    let short = 0;
    for (const code of [...SAMPLE, ...Array.from({ length: 30 }, typed)]) {
      const { track, traits, kmh, features, missing, circuit } = generate(code), { zones } = track;
      // A las que saca el generador no les falta nada, salvo alguna cosa si llevan bandas de salto, que ocupan mucho. Un código escrito
      // sin mirar puede pedirlo todo a la vez en una vuelta en la que no cabe.
      expect(missing, code).toBeLessThanOrEqual(SAMPLE.includes(code) && traits.bands === 'none' ? 0 : 2);
      if (missing > 0) short++;
      expect(track.length, code).toBeGreaterThan(LENGTHS[traits.size][0] * 0.8);
      expect(kmh, code).toBeGreaterThan(550);
      expect(features, code).toMatchObject({ jumps: traits.jumps, loops: traits.loops });
      if (traits.section === 'many') expect(features.sections.length, code).toBeGreaterThan(1);
      else expect(new Set(features.sections), code).toEqual(new Set(traits.section === 'none' ? [] : [traits.section]));
      expect(features.crossings > 0, code).toBe(traits.shape === 'knot');
      for (const [key, count] of [['drops', features.drops], ['ice', features.ice], ['mud', features.mud]] as const) if (missing === 0 || traits[key] === 'none') expect(count > 0, code).toBe(traits[key] !== 'none');
      expect(zones.grounds.length, code).toBe(features.ice + features.mud);
      expect(circuit.maxBank === 0, code).toBe(traits.banks === 'none');
      expect(new Set(zones.pits.map(({ lateral }) => Math.sign(lateral))), code).toEqual(new Set(traits.pitWidth === 'full' ? [0] : [1, -1]));
      expect(zones.boostPads.length > 0 || traits.pads === 'none', code).toBe(true);
      if (traits.bands === 'none') expect(zones.leaps, code).toHaveLength(0);
      expect(track.sample(0, f).basis.up.y, code).toBeGreaterThan(0.99);
      expect(track.isOpen(0) || track.isOpen(track.length - 500), code).toBe(false);
    }
    expect(short).toBeLessThan(8);
  }, 60000);

  it('la inspección rechaza lo que no se puede correr', () => {
    const { circuit } = generate(SAMPLE[0]);
    // La misma pista con la calzada tan ancha que las curvas se doblan sobre sí mismas.
    expect(inspect(buildCircuit({ ...circuit, halfWidths: [[0, 1500], [1, 1500]] }))).toHaveProperty('fault');
  });

  it('lo que la rodea no se mete en la pista', () => {
    for (const code of SAMPLE) {
      const { track, theme } = generatedCourse(code) as Required<ReturnType<typeof generatedCourse>>, { city, sea, rocks, ice, sphere } = surround(track, theme.place, randomOf(code, 'scenery'));
      const points = Array.from({ length: Math.floor(track.length / 200) }, (_, i) => { const { pos: { x, y, z } } = track.sample(i * 200, f); return { x, y: y - track.ground, z }; });
      const gap = (x: number, z: number, w = 0, d = 0): number => Math.min(...points.map((p) => Math.hypot(Math.max(0, Math.abs(p.x - x) - w), Math.max(0, Math.abs(p.z - z) - d))));
      for (const { x, z, base } of city?.arcologies ?? []) expect(gap(x, z, base / 2, base / 2), code).toBeGreaterThan(1000);
      for (const { x, z, w, d } of city?.islands ?? []) expect(gap(x, z, w / 2, d / 2), code).toBeGreaterThan(200);
      if (sphere) {
        // Con sus aros de tráfico, que dan la vuelta por fuera.
        expect(gap(sphere.x, sphere.z), code).toBeGreaterThan(sphere.radius * 1.5);
        for (const { x, z, base } of city?.arcologies ?? []) expect(Math.hypot(x - sphere.x, z - sphere.z), code).toBeGreaterThan(sphere.radius + base / 2);
      }
      for (const [x, z] of ice?.camps ?? []) expect(gap(x, z, 1100, 1000), code).toBeGreaterThan(350);
      for (const { x, z, radius } of [...ice?.crystals ?? [], ...ice?.mountains ?? []]) expect(gap(x, z), code).toBeGreaterThan(radius * 1.3 + 400);
      for (const [x, z] of [...sea?.lighthouses ?? [], ...sea?.rigs ?? []]) expect(gap(x, z), code).toBeGreaterThan(700);
      for (const { alongX, at } of sea?.routes ?? []) for (const p of points) if (Math.abs((alongX ? p.z : p.x) - at) < 200) expect(p.y, code).toBeGreaterThan(450);
      for (const at of rocks?.arches ?? []) expect(track.zones.jumps.some(({ start, lip }) => track.wrap(at * track.length - start) < lip - start + 6000), code).toBe(false);
    }
  }, 40000);
});

describe('lo que recuerda el generador', () => {
  it('guarda la última pista, lo pedido y las corridas, y suelta los fantasmas de las más viejas', () => {
    const log = new GeneratorLog(random), codes = Array.from({ length: 14 }, typed);
    log.wants.place = 3;
    log.wants.mud = 2;
    log.draw();
    expect(traitsOf(log.code).place).toBe('ocean');
    expect(traitsOf(log.code).mud).toBe('some');
    expect(log.fits).toBe(true);
    expect(log.asked).toBe(2);
    for (const code of codes) {
      store.set(`${raceKeyOf(code)}.fantasma`, 'x');
      log.race(code);
    }
    log.race(codes[5]);
    const again = new GeneratorLog(random);
    expect(again.code).toBe(log.code);
    expect(again.wants.place).toBe(3);
    expect(again.raced).toHaveLength(12);
    expect(again.raced[0]).toBe(codes[5]);
    expect(store.has(`${raceKeyOf(codes[0])}.fantasma`)).toBe(false);
    expect(store.has(`${raceKeyOf(codes[13])}.fantasma`)).toBe(true);
  });

  it('de la primera versión, con códigos de siete letras, no queda nada que estorbe', () => {
    store.set('generador', JSON.stringify({ code: 'TUOMING', raced: ['TUOMING', 'ABCDEFG'], wants: { place: 3, ice: 2 } }));
    store.set(`${raceKeyOf('TUOMING')}.fantasma`, 'x');
    const log = new GeneratorLog(random);
    expect(isCode(log.code)).toBe(true);
    expect(log.asked).toBe(0);
    expect(log.raced).toEqual([]);
    expect(store.has(`${raceKeyOf('TUOMING')}.fantasma`)).toBe(false);
  });

  it('dos seguidas no se parecen: cambia el sitio y casi siempre el dibujo', () => {
    const log = new GeneratorLog(random), run = Array.from({ length: 60 }, () => { log.draw(); return traitsOf(log.code); });
    expect(run.filter((traits, i) => i > 0 && traits.place === run[i - 1].place).length).toBeLessThan(6);
    expect(run.filter((traits, i) => i > 0 && traits.shape === run[i - 1].shape).length).toBeLessThan(25);
  });

  it('con un dato ilegible empieza de cero', () => {
    store.set('generador', '{"version":2,"code":"no","raced":[1,"ABC"],"wants":{"place":99}}');
    const log = new GeneratorLog(random);
    expect(isCode(log.code)).toBe(true);
    expect(log.raced).toEqual([]);
    expect(log.wants.place).toBe(0);
  });
});

describe('X Cup', () => {
  const mount = { ship: 0, livery: 0 }, known = (): boolean => true;

  it('son seis pistas generadas en seis sitios distintos, con una corta y una larga para acabar', () => {
    const cup = drawWildCup(random);
    for (let i = 0; i < 80; i++) {
      const traits = drawWildCup(random).courses.map((id) => traitsOf(codeOf(id) ?? '')), sizes = traits.map(({ size }) => size);
      expect(new Set(traits.map(({ place }) => place)).size).toBe(6);
      expect(new Set(traits.map(({ shape }) => shape)).size).toBeGreaterThan(2);
      expect(['long', 'marathon']).toContain(sizes[5]);
      expect(sizes.some((size) => size === 'sprint' || size === 'short')).toBe(true);
    }
    expect(newCup('wild', random).courses).not.toEqual(cup.courses);
    expect(new Set(cup.courses).size).toBe(6);
    expect(trackOf(findCourse(cup.courses[0])).length).toBeGreaterThan(0);
    expect(newCup('titan', random)).toBe(CUPS[0]);
  });

  it('se deja a medias y se sigue con las mismas seis', () => {
    const cup = new Championship(drawWildCup(random), 1, 30, 1, [mount]);
    cup.score(Array.from({ length: 30 }, (_, id) => ({ id, out: false })));
    const again = Championship.resume(30, known);
    expect(again?.cup).toEqual(cup.cup);
    expect(again?.round).toBe(1);
    expect(again?.spares).toBe(SPARES[1]);
    const saved = JSON.parse(store.get('campeonato') ?? '{}') as { courses: string[] };
    saved.courses[2] = 'metro';
    store.set('campeonato', JSON.stringify(saved));
    expect(Championship.resume(30, known)).toBeNull();
    expect(idOf('TUOMINGS')).toBe('x-TUOMINGS');
  });
});
