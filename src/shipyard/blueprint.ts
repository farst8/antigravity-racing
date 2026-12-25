import { SYMBOLS } from '../generator/courseCode';
import { clamp } from '../math/vec3';
import type { Grade } from '../physics/machine';
import type { ShipClass } from '../race/roster';
import type { Slot } from './catalogue';
import { COLOURS, CORE_KILOS, EMBLEMS, EXTRAS, FINISHES, FLAMES, GLASSES, NOTCHES, PARTS, PATTERNS, SIZES, SIZE_FACTORS, SIZE_KILOS } from './catalogue';

/**
 * El plano de una nave propia: qué pieza lleva en cada parte, sus medidas, su pintura y sus características. Son todo números, que se
 * escriben en un código corto; el código basta para volver a hacer la nave en otro equipo, con las mismas cuentas.
 */
export interface Traits {
  readonly hull: number; readonly length: number; readonly width: number; readonly height: number;
  readonly nose: number; readonly noseSize: number;
  readonly cockpit: number; readonly seat: number;
  readonly wings: number; readonly span: number; readonly wingPlace: number; readonly wingTilt: number;
  readonly fins: number; readonly finSize: number;
  readonly engines: number; readonly engineSize: number;
  /** Un bit por cada extra. */
  readonly extras: number;
  readonly pattern: number; readonly paint: number; readonly second: number; readonly trim: number; readonly glass: number;
  /** Brillo de la pintura, emblema y color del fuego. */
  readonly finish: number; readonly emblem: number; readonly flame: number;
  /** De 0 a 99, o NO_NUMBER. */
  readonly number: number;
  /** De 0 (E) a 4 (A). */
  readonly body: number; readonly boost: number; readonly grip: number;
  readonly ballast: number;
}
export type Trait = keyof Traits;
export interface Blueprint extends Traits { readonly name: string }

export const NO_NUMBER = 100;
export const GRADES = ['E', 'D', 'C', 'B', 'A'] as const satisfies readonly Grade[];

/**
 * Lo que cuesta cada letra, de la E a la A, y los puntos que hay para repartir. Son los del original para sus naves a medida
 * (machine_create_stats.c, sMachineStatWeightings y MACHINE_STAT_MAX_WEIGHTING): dos aes en turbo y agarre no caben, y ninguna de
 * las treinta naves de serie se pasa.
 */
export type Rated = 'body' | 'boost' | 'grip';
export const RATED: readonly Rated[] = ['body', 'boost', 'grip'];
export const COSTS: Readonly<Record<Rated, readonly number[]>> = { body: [0, 1, 2, 4, 5], boost: [0, 1, 2, 6, 8], grip: [0, 1, 2, 6, 8] };
export const POINTS = 13;
export const spent = (plan: Traits): number => RATED.reduce((sum, trait) => sum + COSTS[trait][plan[trait]], 0);

/** Lastre: cuánto se aligera o se carga lo que pesan las piezas. */
export const BALLASTS: readonly number[] = [-0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2];
/** Entre qué pesos va cualquier nave (racer.c: las cuentas del motor interpolan de 780 a 2340). */
export const LIGHTEST = 780;
export const HEAVIEST = 2340;

const COUNTS: Readonly<Record<Trait, number>> = {
  hull: PARTS.hull.length, length: SIZES.length, width: SIZES.length, height: SIZES.length,
  nose: PARTS.nose.length, noseSize: SIZES.length, cockpit: PARTS.cockpit.length, seat: NOTCHES,
  wings: PARTS.wings.length, span: SIZES.length, wingPlace: NOTCHES, wingTilt: NOTCHES,
  fins: PARTS.fins.length, finSize: SIZES.length, engines: PARTS.engines.length, engineSize: SIZES.length,
  finish: FINISHES.length, emblem: EMBLEMS.length, flame: FLAMES.length,
  extras: 2 ** EXTRAS.length, pattern: PATTERNS.length,
  paint: COLOURS.length, second: COLOURS.length, trim: COLOURS.length, glass: GLASSES.length, number: NO_NUMBER + 1,
  body: GRADES.length, boost: GRADES.length, grip: GRADES.length, ballast: BALLASTS.length,
};
/** Cuántos valores hay de cada cosa. */
export const countOf = (trait: Trait): number => COUNTS[trait];

/** Kilos de una pieza con las medidas que lleva. */
export function kilosOf(plan: Traits, slot: Slot): number {
  const { kilos } = PARTS[slot][plan[slot]], { length, width, height, noseSize, span, finSize, engineSize } = plan;
  switch (slot) {
    case 'hull': return kilos * SIZE_FACTORS[length] * SIZE_FACTORS[width] * (0.4 + 0.6 * SIZE_FACTORS[height]);
    case 'nose': return kilos * SIZE_FACTORS[noseSize] * SIZE_FACTORS[width];
    case 'wings': return kilos * SIZE_KILOS[span];
    case 'fins': return kilos * SIZE_KILOS[finSize];
    case 'engines': return kilos * SIZE_KILOS[engineSize];
    default: return kilos;
  }
}

/** Lo que pesan todas las piezas, sin lastre. */
export function dryWeight(plan: Traits): number {
  const extras = EXTRAS.reduce((sum, { kilos }, i) => sum + (hasExtra(plan, i) ? kilos : 0), 0);
  return CORE_KILOS + extras + (Object.keys(PARTS) as Slot[]).reduce((sum, slot) => sum + kilosOf(plan, slot), 0);
}

/** El peso con el que corre, de diez en diez kilos. */
export const weightOf = (plan: Traits): number => clamp(Math.round((dryWeight(plan) * (1 + BALLASTS[plan.ballast])) / 10) * 10, LIGHTEST, HEAVIEST);

export const hasExtra = ({ extras }: Traits, i: number): boolean => (extras & (1 << i)) !== 0;

const sizeWord = (weight: number): string => (weight < 1050 ? 'Featherweight' : weight < 1350 ? 'Light' : weight < 1700 ? 'Middleweight' : weight < 2050 ? 'Heavy' : 'Heavyweight');
/** La nave tal como la entiende el resto del juego. */
export function classOf(plan: Blueprint): ShipClass {
  const weight = weightOf(plan), part = (slot: Slot): string => PARTS[slot][plan[slot]].phrase ?? PARTS[slot][plan[slot]].name.toLowerCase(), hull = part('hull').replace(/ hull$/, '');
  return {
    name: plan.name, body: GRADES[plan.body], boost: GRADES[plan.boost], grip: GRADES[plan.grip], weight, engine: 0.5, role: `${sizeWord(weight)}, your own design`,
    description: `${hull[0].toUpperCase()}${hull.slice(1)} hull, ${part('nose')} nose, ${part('wings')}, ${part('fins')} and ${part('engines')}.`,
  };
}

/** Lo que ocupa cada cosa en un código. `gear` son las ruedas y los patines que tuvo una versión: ya no están, y al leerlas se dejan. */
type Layout = ReadonlyArray<readonly [Trait | 'gear' | 'gearSize', number]>;
interface Format {
  readonly version: bigint; readonly layout: Layout; readonly space: bigint; readonly length: number;
  /** Para lo que se guardó con otras listas: el número que tiene ahora cada pieza de entonces, o la que ocupa el sitio de una retirada. */
  readonly moved: Partial<Record<Trait, readonly number[]>>;
}
/** Suma de comprobación: una letra cambiada no da otra nave, sino ninguna. */
const VERSIONS = 8n, CHECK = 997n;
const BASE = BigInt(SYMBOLS.length);

function format(version: bigint, layout: Layout, moved: Format['moved'] = {}): Format {
  const space = layout.reduce((product, [, room]) => product * BigInt(room), 1n) * VERSIONS * CHECK;
  let length = 0;
  for (let reach = 1n; reach < space; reach *= BASE) length++;
  // En grupos enteros de cuatro letras.
  return { version, layout, space, length: Math.ceil(length / 4) * 4, moved };
}

/** Los primeros códigos, de cuando solo había piezas de carreras: se siguen leyendo, y lo que no dicen es lo normal. */
const FIRST = format(1n, [
  ['hull', 16], ['length', 5], ['width', 5], ['height', 5], ['nose', 20], ['noseSize', 5], ['cockpit', 16], ['seat', 5], ['wings', 20], ['span', 5], ['wingPlace', 5], ['wingTilt', 5],
  ['fins', 16], ['finSize', 5], ['engines', 16], ['engineSize', 5], ['extras', 4096], ['pattern', 20], ['paint', 32], ['second', 32], ['trim', 32], ['glass', 16], ['number', 101],
  ['body', 5], ['boost', 5], ['grip', 5], ['ballast', 8],
]);
const UNSAID: Partial<Record<Trait, number>> = { finish: 0, emblem: 0, flame: 0 };

/** Una lista igual hasta `same`, y desde ahí, lo que se dice. */
const after = (same: number, ...rest: readonly number[]): readonly number[] => [...Array.from({ length: same }, (_, i) => i), ...rest];
/** Extra retirado: se queda sin poner. */
const GONE = -1;
/** Los de cuando hubo drakkars, tronos y ruedas. Donde iba una pieza retirada queda la más parecida de las que siguen. */
const LEGENDS = format(2n, [
  ['hull', 48], ['length', 5], ['width', 5], ['height', 5], ['nose', 48], ['noseSize', 5], ['cockpit', 48], ['seat', 5], ['wings', 48], ['span', 5], ['wingPlace', 5], ['wingTilt', 5],
  ['fins', 48], ['finSize', 5], ['engines', 48], ['engineSize', 5], ['gear', 32], ['gearSize', 5], ['extras', 2 ** 28], ['pattern', 48], ['paint', 48], ['second', 48], ['trim', 48], ['glass', 24],
  ['finish', 12], ['emblem', 40], ['flame', 20], ['number', 101], ['body', 5], ['boost', 5], ['grip', 5], ['ballast', 8],
], {
  hull: after(10, 10, 9, 2, 11, 12, 13, 14, 15, 9, 16),
  nose: after(12, 9, 3, 12, 13, 7, 14, 15, 16),
  cockpit: after(8, 5, 4, 8, 0, 3, 9, 3),
  wings: after(12, 12, 13, 14, 15, 16, 16, 3, 0),
  fins: after(10, 6, 10, 9, 11, 12),
  engines: after(14, 8),
  extras: after(10, GONE, 10, 11, GONE, GONE, GONE, GONE, 12, GONE, GONE),
  pattern: after(12, 0, 12, 13, 14, 15, 16, 17, 18),
});

/** Los de ahora. Hay sitio para más piezas de las que hay: así valdrán cuando haya más. */
const CURRENT = format(3n, [
  ['hull', 48], ['length', 5], ['width', 5], ['height', 5], ['nose', 48], ['noseSize', 5], ['cockpit', 48], ['seat', 5], ['wings', 48], ['span', 5], ['wingPlace', 5], ['wingTilt', 5],
  ['fins', 48], ['finSize', 5], ['engines', 48], ['engineSize', 5], ['extras', 2 ** 28], ['pattern', 48], ['paint', 48], ['second', 48], ['trim', 48], ['glass', 24],
  ['finish', 24], ['emblem', 48], ['flame', 32], ['number', 101], ['body', 5], ['boost', 5], ['grip', 5], ['ballast', 8],
]);
const TRAITS = Object.keys(COUNTS) as Trait[];
export const DESIGN_LENGTH = CURRENT.length;

const checkOf = (value: bigint): bigint => (value * 31n + 7n) % CHECK;

export function writeDesign(plan: Traits): string {
  const { version, layout, length } = CURRENT;
  let value = 0n;
  for (const [trait, room] of layout) value = value * BigInt(room) + BigInt(trait === 'gear' || trait === 'gearSize' ? 0 : plan[trait]);
  value = value * VERSIONS + version;
  let rest = value * CHECK + checkOf(value), code = '';
  for (let i = 0; i < length; i++) {
    code = SYMBOLS[Number(rest % BASE)] + code;
    rest /= BASE;
  }
  return code;
}

/** Deja un texto como se escriben los códigos, venga con guiones, con espacios o en minúsculas. */
export const cleanDesign = (text: string): string => text.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/[^A-Z2-9]/g, '').slice(0, DESIGN_LENGTH);
/** En grupos de cuatro, para leerlo. */
export const spacedDesign = (code: string): string => code.replace(/(.{4})(?=.)/g, '$1 ');

/** @returns la nave de un código; nada si no es de ninguna, o si es de una que se salta el reparto de puntos */
export function readDesign(code: string): Traits | null {
  let rest = 0n;
  for (const letter of code) {
    const digit = SYMBOLS.indexOf(letter);
    if (digit < 0) return null;
    rest = rest * BASE + BigInt(digit);
  }
  let value = rest / CHECK;
  const found = [CURRENT, LEGENDS, FIRST].find(({ length, version, space }) => length === code.length && rest < space && value % VERSIONS === version);
  if (!found || checkOf(value) !== rest % CHECK) return null;
  value /= VERSIONS;
  const traits: Partial<Record<Layout[number][0], number>> = found === FIRST ? { ...UNSAID } : {};
  for (const [trait, room] of [...found.layout].reverse()) {
    traits[trait] = Number(value % BigInt(room));
    value /= BigInt(room);
  }
  const { gear: _, gearSize: __, ...now } = traits;
  for (const [trait, list] of Object.entries(found.moved) as Array<[Trait, readonly number[]]>) {
    const before = now[trait] ?? 0;
    now[trait] = trait === 'extras' ? list.reduce((sum, i, old) => (i !== GONE && (before & (1 << old)) !== 0 ? sum | (1 << i) : sum), 0) : list[before] ?? before;
  }
  return isSound(now) ? now : null;
}

/** ¿Está entero, son piezas que hay y le llegan los puntos? */
export function isSound(traits: Partial<Record<Trait, unknown>>): traits is Traits {
  if (!TRAITS.every((trait) => { const value = traits[trait]; return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < COUNTS[trait]; })) return false;
  return spent(traits as Traits) <= POINTS;
}

export const NAME_ROOM = 14;
/** Deja del nombre de una nave solo lo que se puede escribir. */
export const cleanShipName = (text: string): string => text.replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').replace(/^ /, '').slice(0, NAME_ROOM);

/** Cambia una característica del plano; si no llegan los puntos para esa letra, lo deja como estaba. */
export function withTrait(plan: Blueprint, trait: Trait, value: number): Blueprint {
  const next = { ...plan, [trait]: value };
  return isSound(next) ? next : plan;
}
