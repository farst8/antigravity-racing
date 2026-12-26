import type { Random } from '../generator/courseCode';
import { findSeries } from '../generator/traits';
import { codeOf, idOf } from './generatedCourses';
import { CUP_NAMES, originalCourses, originalsOfCup } from './originalCourses';
import { findOwn, nameOwn, ownCourses, ownIdOf } from './ownCourses';

/** Un campeonato: varias carreras seguidas en las que se suman puntos. */
export interface Cup {
  /** Con él se guardan la copa a medias y las marcas. */
  readonly id: string;
  readonly name: string;
  /** Pistas por orden, con los nombres de courses.ts. */
  readonly courses: readonly string[];
}

/** Para cambiar qué pistas lleva una copa, su orden o cuántas son, basta con tocar esta lista. */
export const CUPS: readonly Cup[] = [
  { id: 'titan', name: 'Titan Cup', courses: ['marea', 'ocho', 'cinta', 'canon', 'abismo', 'placa'] },
  { id: 'spade', name: 'Spade Cup', courses: ['metro', 'duna', 'puente', 'helice', 'caldera', 'puerto'] },
  // Las seis de la selva, de la más abierta a la más cerrada; el árbol, para el final.
  { id: 'jade', name: 'Jade Cup', courses: ['copas', 'catarata', 'templo', 'tronco', 'torrente', 'arbol'] },
];

/** Las cuatro del original, con sus pistas en su orden (menus.c, el Gran Premio). Hacen falta las del cartucho. */
const ORIGINAL_KINDS = ['jack', 'queen', 'king', 'joker'] as const;
const ORIGINAL_CUPS: readonly Cup[] = ORIGINAL_KINDS.map((id, i) => ({ id, name: CUP_NAMES[i], courses: originalsOfCup(i) }));

/** La de pistas al azar, como en el original (fzx_course.h, de COURSE_X_1 a COURSE_X_6). Las nuestras salen del generador. */
const WILD = { id: 'comodin', name: 'X Cup' } as const;
/** Carreras de las copas que llevan pistas al azar. */
const WILD_RACES = 6;

/** Las copas que se pueden empezar. */
export type CupKind = 'titan' | 'spade' | 'jade' | (typeof ORIGINAL_KINDS)[number] | 'wild' | 'own';

export const isOriginal = (kind: string): boolean => ORIGINAL_CUPS.some(({ id }) => id === kind);
/** Aún no se puede correr: es una de las del original y no se ha leído ningún cartucho. */
export const needsCartridge = (kind: CupKind): boolean => isOriginal(kind) && originalCourses().length === 0;

/** Copa de pistas generadas, distintas cada vez y que no se parecen entre sí. */
export const drawWildCup = (random: Random): Cup => ({ ...WILD, courses: findSeries(WILD_RACES, random).map(idOf) });

const OWN = { id: 'propias', name: 'Maker Cup' } as const;
/** Las propias que valen para una copa, de la última que se tocó a la primera: las que los pilotos de pruebas terminan. */
const cupReady = (): string[] => ownCourses().filter(({ kmh }) => kmh !== null).slice(0, WILD_RACES).map(({ id }) => nameOwn(id));
export const ownReady = (): number => cupReady().length;
/** Copa de pistas propias. Si no hay seis, las que faltan son generadas. */
export function drawOwnCup(random: Random): Cup {
  const own = cupReady();
  return { ...OWN, courses: [...own, ...drawWildCup(random).courses.slice(own.length)] };
}

/** La copa guardada con ese nombre y esas pistas, si aún existe tal cual. Las generadas se rehacen con sus códigos. */
export function findCup(id: unknown, courses: unknown): Cup | null {
  if (id === WILD.id) return Array.isArray(courses) && courses.length === WILD_RACES && courses.every((c) => typeof c === 'string' && codeOf(c)) ? { ...WILD, courses: courses as string[] } : null;
  // Una pista propia se puede haber cambiado a mitad de copa, y se corre como esté; si se ha borrado, la copa ya no se puede acabar.
  if (id === OWN.id) return Array.isArray(courses) && courses.length === WILD_RACES && courses.every((c) => typeof c === 'string' && (codeOf(c) || findOwn(ownIdOf(c) ?? ''))) ? { ...OWN, courses: courses as string[] } : null;
  const cup = [...CUPS, ...(originalCourses().length > 0 ? ORIGINAL_CUPS : [])].find((c) => c.id === id);
  return cup && JSON.stringify(cup.courses) === JSON.stringify(courses) ? cup : null;
}

/** Las que llevan siempre las mismas pistas. */
const settled = (kind: CupKind): Cup => [...CUPS, ...ORIGINAL_CUPS].find(({ id }) => id === kind) ?? CUPS[0];
/** Una copa nueva de esa clase: las que llevan pistas al azar no se repiten. */
export const newCup = (kind: CupKind, random: Random): Cup => (kind === 'wild' ? drawWildCup(random) : kind === 'own' ? drawOwnCup(random) : settled(kind));
/** Nombre de una copa, y el que tiene al guardarla. */
export const labelOf = (kind: CupKind): Pick<Cup, 'id' | 'name'> => (kind === 'wild' ? WILD : kind === 'own' ? OWN : settled(kind));
/** De qué clase es una copa que se está jugando. */
export const kindOf = ({ id }: Cup): CupKind => (id === WILD.id ? 'wild' : id === OWN.id ? 'own' : id as CupKind);
/** Sus seis pistas antes de empezarla; nulas, las que saldrán al azar, y todas si aún no se conocen. */
export function previewCup(kind: CupKind): ReadonlyArray<string | null> {
  const known = kind === 'wild' || needsCartridge(kind) ? [] : kind === 'own' ? cupReady() : settled(kind).courses;
  return Array.from({ length: WILD_RACES }, (_, i) => known[i] ?? null);
}
/** Lo que se ofrece en GP Race, en orden. Las propias, solo si hay alguna. */
export const cupKinds = (): readonly CupKind[] => ['titan', 'spade', 'jade', ...ORIGINAL_KINDS, 'wild', ...(ownReady() > 0 ? ['own' as const] : [])];
/** Qué pistas lleva cada una, en una frase. */
export function describeCup(kind: CupKind): string {
  if (needsCartridge(kind)) return 'Needs the file from your cartridge: press A to choose it';
  if (isOriginal(kind)) return 'Six courses from your cartridge, in their own order';
  if (kind === 'titan') return 'The first championship: a loop, long jumps, open edges and nothing but right angles';
  if (kind === 'spade') return 'The second championship: a road that swells and shrinks, a broken bridge, a double helix and a volcano';
  if (kind === 'jade') return 'The third championship: into the jungle, over the treetops, behind a waterfall and down a giant root';
  if (kind === 'wild') return 'Six new courses, drawn at random every time';
  const own = ownReady();
  return own >= WILD_RACES ? 'Your own courses: the last six you have worked on' : `${own} of your own courses, and the rest drawn at random`;
}
