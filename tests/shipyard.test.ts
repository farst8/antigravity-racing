import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YARD_VOICES } from '../src/audio/engineVoices';
import { SYMBOLS } from '../src/generator/courseCode';
import { seededRandom } from '../src/math/random';
import { computeStats, topSpeed } from '../src/physics/machine';
import { SHIPS } from '../src/race/roster';
import { COCKPITS } from '../src/rendering/shipyard/cockpits';
import { ENGINES } from '../src/rendering/shipyard/engines';
import { EXTRA_BUILDERS } from '../src/rendering/shipyard/extras';
import { FINS } from '../src/rendering/shipyard/fins';
import { HULLS } from '../src/rendering/shipyard/hulls';
import { NOSES } from '../src/rendering/shipyard/noses';
import { WINGS } from '../src/rendering/shipyard/wings';
import { designOf, shipGeometry } from '../src/rendering/shipModel';
import type { Blueprint, Trait } from '../src/shipyard/blueprint';
import { BALLASTS, COSTS, DESIGN_LENGTH, GRADES, HEAVIEST, LIGHTEST, POINTS, RATED, classOf, cleanDesign, cleanShipName, countOf, readDesign, spacedDesign, spent, weightOf, withTrait, writeDesign } from '../src/shipyard/blueprint';
import { EXTRAS, PARTS } from '../src/shipyard/catalogue';
import type { Slot } from '../src/shipyard/catalogue';
import { MODELS, randomPlan } from '../src/shipyard/drafts';
import type * as Fleet from '../src/shipyard/fleet';

const [FALCONET] = MODELS;
const some = (count: number, seed = 11): Blueprint[] => { const random = seededRandom(seed); return Array.from({ length: count }, () => randomPlan(random)); };

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } }, location: { search: '' } });
});

describe('código de una nave propia', () => {
  it('va y vuelve entero, también dictado en grupos y en minúsculas', () => {
    for (const plan of [...MODELS, ...some(300)]) {
      const { name, ...traits } = plan, code = writeDesign(plan), about = (plan as { about?: string }).about;
      expect(code).toHaveLength(DESIGN_LENGTH);
      expect(name).toBe(cleanShipName(name));
      expect(readDesign(code)).toEqual(about === undefined ? traits : Object.fromEntries(Object.entries(traits).filter(([key]) => key !== 'about')));
      expect(cleanDesign(spacedDesign(code).toLowerCase())).toBe(code);
    }
  });

  it('con una letra cambiada, o dos bailadas, no es de ninguna', () => {
    const random = seededRandom(5);
    let slipped = 0, tried = 0;
    for (const plan of some(60, 3)) {
      const code = writeDesign(plan), at = Math.floor(random() * (DESIGN_LENGTH - 1)), other = SYMBOLS[(SYMBOLS.indexOf(code[at]) + 1 + Math.floor(random() * (SYMBOLS.length - 1))) % SYMBOLS.length];
      const changed = code.slice(0, at) + other + code.slice(at + 1), swapped = code.slice(0, at) + code[at + 1] + code[at] + code.slice(at + 2);
      for (const wrong of [changed, swapped]) {
        if (wrong === code) continue;
        tried++;
        if (readDesign(wrong)) slipped++;
      }
    }
    // La suma de comprobación deja pasar, como mucho, una de cada mil.
    expect(tried).toBeGreaterThan(100);
    expect(slipped).toBeLessThanOrEqual(1);
    expect([readDesign(''), readDesign('A'.repeat(DESIGN_LENGTH)), readDesign('9'.repeat(DESIGN_LENGTH)), readDesign(`${'A'.repeat(DESIGN_LENGTH - 1)}0`)]).toEqual([null, null, null, null]);
  });

  it('quien se salta los puntos o pone piezas que no hay no pasa', () => {
    const cheat = (change: Partial<Blueprint>): string => writeDesign({ ...FALCONET, ...change });
    expect(readDesign(cheat({ body: 4, boost: 4, grip: 4 }))).toBeNull();
    expect(readDesign(cheat({ body: 4, boost: 4, grip: 1 }))).toBeNull();
    expect(readDesign(cheat({ hull: 15 }))).toBeNull();
    expect(readDesign(cheat({ ballast: 7 }))).toBeNull();
    expect(readDesign(cheat({ body: 4, boost: 4, grip: 0 }))).not.toBeNull();
  });
});

describe('límites de una nave propia', () => {
  it('no se puede tener todo: una A en turbo y otra en agarre no caben, y al subir una letra de más se queda como estaba', () => {
    const poor: Blueprint = { ...FALCONET, body: 0, boost: 0, grip: 0 }, boosted = withTrait(poor, 'boost', 4);
    expect(boosted.boost).toBe(4);
    expect(withTrait(boosted, 'grip', 4)).toBe(boosted);
    expect(withTrait(boosted, 'grip', 2).grip).toBe(2);
    for (const plan of some(200)) {
      expect(spent(plan)).toBeLessThanOrEqual(POINTS);
      // El azar no deja puntos con los que aún se podría subir algo.
      for (const trait of RATED) if (plan[trait] < 4) expect(withTrait(plan, trait, plan[trait] + 1)).toBe(plan);
    }
  });

  it('las naves de serie que vienen del original también cumplen el reparto', () => {
    // Las treinta primeras de la lista del original: ninguna gasta más de lo que puede gastar una propia.
    const costs = SHIPS.map(({ body, boost, grip }) => COSTS.body[GRADES.indexOf(body)] + COSTS.boost[GRADES.indexOf(boost)] + COSTS.grip[GRADES.indexOf(grip)]);
    expect(costs.filter((cost) => cost <= POINTS).length).toBeGreaterThanOrEqual(30);
  });

  it('el peso sale del diseño: cada pieza, cada medida y cada extra cuentan', () => {
    const base: Blueprint = { ...FALCONET, extras: 0, ballast: 2 };
    const heavier = (change: Partial<Blueprint>): void => expect(weightOf({ ...base, ...change }), JSON.stringify(change)).toBeGreaterThan(weightOf(base));
    for (const size of ['length', 'width', 'height', 'noseSize', 'span', 'finSize', 'engineSize'] as const) heavier({ [size]: 4 });
    EXTRAS.forEach((_, i) => heavier({ extras: 1 << i }));
    heavier({ hull: 8 });
    heavier({ engines: 6 });
    heavier({ ballast: 6 });
    // Ni las letras ni la pintura pesan.
    expect(weightOf({ ...base, body: 0, boost: 0, grip: 0, pattern: 7, paint: 1, number: 100 })).toBe(weightOf(base));
    const small = { length: 0, width: 0, height: 0, noseSize: 0, span: 0, finSize: 0, engineSize: 0 }, big = { length: 4, width: 4, height: 4, noseSize: 4, span: 4, finSize: 4, engineSize: 4 };
    const lightest = weightOf({ ...base, ...small, hull: 0, nose: 0, cockpit: 3, wings: 0, fins: 0, engines: 0, ballast: 0 }), heaviest = weightOf({ ...base, ...big, hull: 8, nose: 3, cockpit: 5, wings: 8, fins: 8, engines: 6, extras: 1023, ballast: 6 });
    expect([lightest, heaviest]).toEqual([LIGHTEST, HEAVIEST]);
    for (const plan of some(200)) {
      const weight = weightOf(plan);
      expect(weight).toBeGreaterThanOrEqual(LIGHTEST);
      expect(weight).toBeLessThanOrEqual(HEAVIEST);
      expect(weight % 10).toBe(0);
    }
  });

  it('el peso se nota al correr: la ligera gira mejor y la pesada corre más', () => {
    const light = computeStats(classOf({ ...FALCONET, ballast: 0 }), 0.5), heavy = computeStats(classOf({ ...FALCONET, ballast: BALLASTS.length - 1, hull: 8 }), 0.5);
    expect(light.mass).toBeLessThan(heavy.mass);
    expect(light.turnGrip).toBeGreaterThan(heavy.turnGrip);
    expect(topSpeed(light)).toBeLessThan(topSpeed(heavy));
  });
});

describe('modelo de una nave propia', () => {
  it('cada pieza del catálogo tiene quien la haga y cada motor su sonido', () => {
    const built: Readonly<Record<Slot, number>> = { hull: HULLS.length, nose: NOSES.length, cockpit: COCKPITS.length, wings: WINGS.length, fins: FINS.length, engines: ENGINES.length };
    for (const slot of Object.keys(PARTS) as Slot[]) expect(built[slot], slot).toBe(PARTS[slot].length);
    expect(EXTRA_BUILDERS).toHaveLength(EXTRAS.length);
    expect(YARD_VOICES).toHaveLength(PARTS.engines.length);
  });

  /** Naves que entre todas llevan cada pieza, cada medida extrema y cada dibujo, y otras cuantas al azar. */
  const sweep: Array<readonly [string, Blueprint]> = [
    ...(['hull', 'nose', 'cockpit', 'wings', 'fins', 'engines', 'pattern'] as const).flatMap((trait: Trait) => Array.from({ length: countOf(trait) }, (_, i) => {
      const [plan] = some(1, i * 31 + trait.length), size = i % 2 === 0 ? 0 : 4;
      return [`${trait} ${i}`, { ...plan, [trait]: i, length: size, width: 4 - size, height: size, noseSize: 4 - size, span: size, finSize: 4 - size, engineSize: size, wingTilt: size, wingPlace: 4 - size, seat: size, extras: i % 3 === 0 ? 1023 : plan.extras }] as const;
    })),
    ...some(40, 77).map((plan, i) => [`al azar ${i}`, plan] as const),
  ];
  it('con cualquier mezcla de piezas sale entero, de un tamaño con el que se puede correr y con sus toberas', async () => {
    const { pose, SAMPLE } = await import('../src/shipyard/fleet');
    for (const [what, plan] of sweep) {
      pose(plan, SAMPLE);
      const look = { ship: SAMPLE, livery: 0 }, geometry = shipGeometry(look), { nozzles } = designOf(look);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      for (const value of [...min.toArray(), ...max.toArray()]) expect(Number.isFinite(value), what).toBe(true);
      expect(geometry.getAttribute('position').array.every(Number.isFinite), what).toBe(true);
      expect(max.x - min.x, what).toBeGreaterThan(17);
      expect(max.x - min.x, what).toBeLessThan(64);
      expect(max.z - min.z, what).toBeGreaterThan(40);
      expect(max.z - min.z, what).toBeLessThan(110);
      expect(max.x + min.x, what).toBeCloseTo(0, 0);
      expect(geometry.index!.count / 3, what).toBeLessThan(6000);
      expect(nozzles.length, what).toBeGreaterThan(0);
      expect(nozzles.length, what).toBeLessThanOrEqual(4);
      for (const { x, z } of nozzles.slice(0, 2)) {
        expect(z, what).toBeGreaterThan(0);
        expect(Math.abs(x), what).toBeLessThan(max.x + 1);
      }
      geometry.dispose();
    }
  });
});

describe('flota', () => {
  /** El módulo recién cargado, como al volver a abrir el juego. */
  async function reopened(): Promise<typeof Fleet> {
    vi.resetModules();
    return import('../src/shipyard/fleet');
  }

  it('las propias siguen ahí al volver, cada una con su número, y borrar una no mueve las demás', async () => {
    let fleet = await reopened();
    const [a, b, c] = MODELS.slice(0, 3).map((plan) => fleet.addShip(plan)!);
    expect([a, b, c].every((ship) => fleet.isKept(ship) && fleet.isShip(ship))).toBe(true);
    fleet.dropShip(b);
    fleet = await reopened();
    expect(fleet.ownShips()).toEqual([a, c]);
    expect([fleet.shipAt(a).name, fleet.shipAt(c).name]).toEqual([MODELS[0].name, MODELS[2].name]);
    expect(fleet.isShip(b)).toBe(false);
    expect(() => fleet.shipAt(b)).toThrow();
    // El hueco que quedó lo ocupa la siguiente.
    expect(fleet.addShip(MODELS[4])).toBe(b);
  });

  it('no caben más de las que hay sitio, y lo que no se entiende se pasa por alto', async () => {
    store.set('nave-propia.0', 'no es nada').set('nave-propia.1', '{"code":"ABCD","name":"Rota"}').set('nave-propia.2', JSON.stringify({ code: writeDesign(FALCONET), name: '<b>Mía</b>' }));
    const fleet = await reopened();
    expect(fleet.ownShips().map((ship) => fleet.shipAt(ship).name)).toEqual(['bMíab']);
    for (let i = 1; i < fleet.MOST_OWN_SHIPS; i++) expect(fleet.addShip(FALCONET)).not.toBeNull();
    expect(fleet.addShip(FALCONET)).toBeNull();
  });

  it('sin sitio donde guardar, valen para lo que dure la sesión', async () => {
    const fleet = await reopened();
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    const ship = fleet.addShip(FALCONET)!;
    expect(fleet.keepShip(ship, { ...FALCONET, name: 'Otra' })).toBe(false);
    expect(fleet.shipAt(ship).name).toBe('Otra');
  });

  it('las de fuera reciben siempre el mismo número, no se guardan ni salen entre las propias', async () => {
    const fleet = await reopened(), code = writeDesign(FALCONET), guest = fleet.admitShip(code, 'Visita')!;
    expect(fleet.admitShip(code, 'Visita')).toBe(guest);
    expect(fleet.admitShip(code, 'Otra')).not.toBe(guest);
    expect(fleet.admitShip('CHAPUZA', 'Otra')).toBeNull();
    expect([fleet.isShip(guest), fleet.isKept(guest), fleet.ownShips().length, store.size]).toEqual([true, false, 0, 0]);
  });

  it('no repite nombres', async () => {
    const fleet = await reopened();
    const names = Array.from({ length: 4 }, () => { const name = fleet.freshName('Wonderful Kite'); fleet.addShip({ ...FALCONET, name }); return name; });
    expect(new Set(names).size).toBe(4);
    for (const name of names) expect(cleanShipName(name)).toBe(name);
  });

  it('cada nave suena según sus motores, y más grave cuanto más grandes son', async () => {
    vi.resetModules();
    const [{ addShip }, { voiceOf }] = await Promise.all([import('../src/shipyard/fleet'), import('../src/audio/engineVoices')]);
    const rates = [0, 2, 4].map((engineSize) => voiceOf(addShip({ ...FALCONET, engineSize })!).voice.rate);
    expect(rates[0]).toBeGreaterThan(rates[1]);
    expect(rates[1]).toBeGreaterThan(rates[2]);
  });
});
