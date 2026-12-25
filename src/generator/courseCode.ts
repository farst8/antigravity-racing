import { seededRandom } from '../math/random';

/**
 * Lo que mide el código de una pista generada: caben los parámetros (traits.ts) y más de diez mil pistas de cada combinación. Los de
 * siete letras eran de la primera versión del generador, con otros parámetros: ya no son de ninguna pista.
 */
export const CODE_LENGTH = 8;
/**
 * Letras que se añaden detrás cuando la pista lleva algo que no había al principio (traits.ts, EXTRAS). Las de ocho se quedan como
 * estaban: quien tenga un código, sus marcas y su fantasma siguen siendo de la misma pista.
 */
export const LONGEST_CODE = CODE_LENGTH + 2;
/** Las letras y las cifras que no se confunden con ninguna: el cero y el uno se leen como O e I. */
export const SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789';

/** Deja un texto como se escriben los códigos: mayúsculas, sin nada que sobre y con lo que se confunde unificado. */
export const cleanCode = (text: string): string =>
  text.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/[^A-Z2-9]/g, '').slice(0, LONGEST_CODE);

/** ¿Está entero? Entonces hay una pista para él: con ocho letras, sea el que sea; con diez, si las dos últimas son de las que se dan. */
export const isCode = (text: string): boolean => cleanCode(text) === text && (text.length === CODE_LENGTH || (text.length === LONGEST_CODE && extraOf(text) < EXTRA_KINDS));

/** Cuántos códigos hay. */
export const codeSpace = (): number => Number(SPACE);

/**
 * Un código es un número escrito con esas letras. Antes de escribirlo se baraja, multiplicándolo por otro sin divisores comunes con el
 * total: así dos pistas con los mismos parámetros no se parecen en el código. Al leerlo se deshace con el inverso.
 */
const SPACE = BigInt(SYMBOLS.length) ** BigInt(CODE_LENGTH), SHUFFLE = 5n ** 13n, SHIFT = 20270214171n;
const UNSHUFFLE = inverse(SHUFFLE, SPACE);

/** Inverso de `a` módulo `m` (algoritmo de Euclides extendido). */
function inverse(a: bigint, m: bigint): bigint {
  let [r0, r1, t0, t1] = [m, a % m, 0n, 1n];
  while (r1 > 0n) {
    const q = r0 / r1;
    [r0, r1, t0, t1] = [r1, r0 - q * r1, t1, t0 - q * t1];
  }
  return ((t0 % m) + m) % m;
}

/** @param number entero de 0 a codeSpace() */
export function codeFrom(number: number): string {
  let rest = (BigInt(number) * SHUFFLE + SHIFT) % SPACE, code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code = SYMBOLS[Number(rest % BigInt(SYMBOLS.length))] + code;
    rest /= BigInt(SYMBOLS.length);
  }
  return code;
}

export function numberOf(code: string): number {
  let rest = 0n;
  for (const letter of baseOf(code)) rest = rest * BigInt(SYMBOLS.length) + BigInt(SYMBOLS.indexOf(letter));
  return Number(((rest - SHIFT + SPACE) * UNSHUFFLE) % SPACE);
}

/** Las ocho primeras letras: de ellas sale el dibujo, lleve lo que lleve detrás. */
export const baseOf = (code: string): string => code.slice(0, CODE_LENGTH);

/** Mezclas de extras que se pueden pedir, sin contar la de siempre, que no se escribe. Si cambia, cambian los códigos de diez letras. */
export const EXTRA_KINDS = 1079;
const EXTRA_SPACE = SYMBOLS.length * SYMBOLS.length, EXTRA_SHUFFLE = 457, EXTRA_UNSHUFFLE = Number(inverse(BigInt(EXTRA_SHUFFLE), BigInt(EXTRA_SPACE)));
/** Lo que se corren las dos letras según las ocho de delante: así las mismas dos no dicen siempre lo mismo, y una errata casi siempre se nota. */
const shiftOf = (code: string): number => { let sum = 0; for (const letter of baseOf(code)) sum = (sum * 31 + SYMBOLS.indexOf(letter)) % EXTRA_SPACE; return sum; };

/** @param extra entero de 0 a EXTRA_KINDS: 0 es la de siempre, y se queda en ocho letras */
export function withExtra(code: string, extra: number): string {
  const base = baseOf(code);
  if (extra === 0) return base;
  const n = ((extra - 1) * EXTRA_SHUFFLE + shiftOf(base)) % EXTRA_SPACE;
  return base + SYMBOLS[Math.floor(n / SYMBOLS.length)] + SYMBOLS[n % SYMBOLS.length];
}
/** Lo que dicen las dos letras de más, desde 0 y sin contar la de siempre; -1 si no las lleva. */
function extraOf(code: string): number {
  if (code.length < LONGEST_CODE) return -1;
  const n = SYMBOLS.indexOf(code[CODE_LENGTH]) * SYMBOLS.length + SYMBOLS.indexOf(code[CODE_LENGTH + 1]);
  return (((n - shiftOf(code) + EXTRA_SPACE) % EXTRA_SPACE) * EXTRA_UNSHUFFLE) % EXTRA_SPACE;
}
/** El número de extras de un código; 0 si es de ocho letras. */
export const extraNumberOf = (code: string): number => extraOf(code) + 1;

export type Random = () => number;

/**
 * Azar de una pista: del mismo código y para lo mismo salen siempre los mismos números. El original hace igual con las suyas: guarda
 * las semillas para que al repetir la carrera vuelva la misma pista (course.c, sRandomCourseInitSeed1).
 * @param use para qué son: cada parte tiene los suyos, y así cambiar una no altera las demás
 */
export function randomOf(code: string, use: string): Random {
  // FNV-1a.
  let hash = 0x811c9dc5;
  for (const c of `${use}:${code}`) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  return seededRandom(hash);
}

export const between = (random: Random, from: number, to: number): number => from + (to - from) * random();
export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)];
export const chance = (random: Random, odds: number): boolean => random() < odds;
