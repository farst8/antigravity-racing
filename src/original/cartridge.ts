/**
 * Lee las pistas del cartucho de F-Zero X que tenga quien juega. Solo se leen sus datos de trazado, 24 bloques de dos kilobytes: ni
 * imágenes, ni modelos, ni música. El juego no trae ninguno; salen siempre del archivo que se elige.
 */

/** Lo que ocupa una pista (fzx_course.h, CourseData) y las que trae el cartucho, sin contar la de Death Race ni la del final. */
export const COURSE_BYTES = 0x7e0;
export const COURSE_COUNT = 24;
const ALL_BYTES = COURSE_BYTES * COURSE_COUNT;

/** Dónde empiezan los bloques en cada edición, por la letra de su código (fzerox, yamls/…/assets.yaml, course_data). */
const EDITIONS: Readonly<Record<string, number>> = { E: 0x2ad1e0, P: 0x2bfe30, J: 0x2ad660 };
/** La cabecera de un cartucho de Nintendo 64: con qué empieza y dónde lleva el código del juego. */
const HEADER_BYTES = 0x40, MAGIC = [0x80, 0x37, 0x12, 0x40] as const, CODE_AT = 0x3b;

/** Orden en que cada programa de copia deja los bytes, de cuatro en cuatro: tal cual (.z64), de dos en dos (.v64) o del revés (.n64). */
const ORDERS = [[0, 1, 2, 3], [1, 0, 3, 2], [3, 2, 1, 0]] as const;
type Order = (typeof ORDERS)[number];

function straighten(bytes: Uint8Array, order: Order): Uint8Array {
  return bytes.map((_, i) => bytes[(i & ~3) + order[i & 3]]);
}

export type Reading = { readonly bytes: Uint8Array } | { readonly problem: string };

/** Lo que hace falta de un archivo: no se lee entero. */
export type Source = Pick<Blob, 'size' | 'slice'>;

/** Lo que dice la cabecera: en qué orden van los bytes y dónde empiezan las pistas, o por qué no vale el archivo. */
function identify(raw: Uint8Array): { readonly order: Order; readonly at: number } | { readonly problem: string } {
  const order = ORDERS.find((one) => MAGIC.every((byte, i) => raw[one[i]] === byte));
  if (!order || raw.length < HEADER_BYTES) return { problem: 'That is not a Nintendo 64 cartridge file. If it is inside a zip, take it out first' };
  const code = String.fromCharCode(...straighten(raw, order).subarray(CODE_AT, CODE_AT + 4)), at = EDITIONS[code[3]];
  if (!code.startsWith('CFZ')) return { problem: 'That cartridge is not F-Zero X' };
  return at === undefined ? { problem: 'That edition of F-Zero X is not supported' } : { order, at };
}

const finish = (blocks: Uint8Array, order: Order): Reading => (blocks.length === ALL_BYTES ? { bytes: straighten(blocks, order) } : { problem: 'That file is incomplete' });

/** @returns los bloques de las 24 pistas, seguidos, o por qué no han podido ser, en una frase para la pantalla */
export async function readCartridge(file: Source): Promise<Reading> {
  const take = async (from: number, length: number): Promise<Uint8Array> => new Uint8Array(await file.slice(from, from + length).arrayBuffer());
  const found = identify(await take(0, HEADER_BYTES));
  return 'problem' in found ? found : finish(await take(found.at, ALL_BYTES), found.order);
}

/** Lo mismo con lo que saca del cartucho `jugar-con-nvidia.sh`: la cabecera y, detrás, los bloques, tal como van en el archivo. */
export function readExtract(extract: Uint8Array): Reading {
  const found = identify(extract.subarray(0, HEADER_BYTES));
  return 'problem' in found ? found : finish(extract.subarray(HEADER_BYTES), found.order);
}
