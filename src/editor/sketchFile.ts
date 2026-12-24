import { RACE_THEMES } from '../audio/localAudio';
import { PLACES } from '../generator/traits';
import { tidy } from './edit';
import type { Bend, Breadth, Item, Piece, Rise, Sketch, Spot } from './sketch';
import { ITEM_KINDS, LIMITS, PIECE_KINDS } from './sketch';

/** Marca de los archivos de pista, para reconocerlos al abrirlos. */
const FORMAT = 'race-course', VERSION = 1;
const LONGEST_NAME = 24;

/** Nombre que se puede enseñar en cualquier sitio: letras, cifras y poco más. */
export const cleanName = (text: string): string => text.normalize('NFC').replace(/[^\p{L}\p{N} '&.!?-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, LONGEST_NAME);

/** Con dos decimales basta, y el archivo se puede leer. */
const round = (_: string, value: unknown): unknown => (typeof value === 'number' && !Number.isInteger(value) ? Number(value.toFixed(5)) : value);

type Raw = Readonly<Record<string, unknown>>;
class Unreadable extends Error {}

const raw = (value: unknown): Raw => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Unreadable();
  return value as Raw;
};
const number = (value: unknown): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Unreadable();
  return value;
};
const spot = (from: Raw): Spot => ({ corner: number(from.corner), along: number(from.along) });
function list<T>(value: unknown, [least, most]: readonly [number, number], read: (from: Raw) => T): T[] {
  if (!Array.isArray(value) || value.length < least || value.length > most) throw new Unreadable();
  return value.map((one) => read(raw(one)));
}
function one<T>(value: unknown, known: readonly T[]): T {
  const found = known.find((option) => option === value);
  if (found === undefined) throw new Unreadable();
  return found;
}

function piece(from: Raw): Piece {
  const kind = one(from.kind, PIECE_KINDS), at = spot(from);
  switch (kind) {
    case 'loop': return { ...at, kind, radius: number(from.radius), shift: number(from.shift) };
    case 'jump': return { ...at, kind, rise: number(from.rise), drop: number(from.drop) };
    case 'tunnel': case 'open': return { ...at, kind, length: number(from.length) };
    default: return { ...at, kind, length: number(from.length), half: number(from.half) };
  }
}

/** Una pista con cada cosa en su orden, venga de donde venga, y sin nada que no se conozca. */
const whole = (from: Raw): Sketch => ({
  name: cleanName(typeof from.name === 'string' ? from.name : '').trim() || 'My course',
  place: one(from.place, PLACES), music: one(from.music, RACE_THEMES), neon: Math.trunc(number(from.neon)) & 0xffffff, bank: number(from.bank), start: spot(raw(from.start)),
  corners: list(from.corners, LIMITS.corners, (c): Bend => ({ x: number(c.x), z: number(c.z), radius: number(c.radius), bank: c.bank === null || c.bank === undefined ? null : number(c.bank) })),
  heights: list(from.heights, LIMITS.points, (c): Rise => ({ ...spot(c), y: number(c.y) })),
  widths: list(from.widths, LIMITS.points, (c): Breadth => ({ ...spot(c), half: number(c.half) })),
  pieces: list(from.pieces, LIMITS.things, piece),
  items: list(from.items, LIMITS.things, (c): Item => ({ ...spot(c), kind: one(c.kind, ITEM_KINDS), length: number(c.length), lateral: number(c.lateral), half: number(c.half) })),
});

/** La misma pista da siempre el mismo texto. */
export const writeSketch = (sketch: Sketch): string => JSON.stringify({ format: FORMAT, version: VERSION, ...whole(sketch as unknown as Raw) }, round, 1);

/** Lee una pista de un archivo o de lo guardado. Puede venir de cualquiera: solo se coge lo que se conoce, y dentro de sus límites. @returns nada si no se entiende */
export function readSketch(text: string): Sketch | null {
  try {
    const from = raw(JSON.parse(text));
    if (from.format !== FORMAT || from.version !== VERSION) return null;
    const sketch = whole(from);
    tidy(sketch);
    return sketch;
  } catch (error) {
    if (error instanceof Unreadable || error instanceof SyntaxError) return null;
    throw error;
  }
}
