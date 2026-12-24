import { COURSE_BYTES, COURSE_COUNT } from './cartridge';

/** Sección de la pista entre un punto y el siguiente (fzx_course.h, TRACK_SHAPE_*), en el orden del cartucho. */
const SHAPES = ['road', 'walled', 'pipe', 'cylinder', 'halfPipe', 'tunnel', 'air', 'open'] as const;
export type Shape = (typeof SHAPES)[number];
/** A qué lado de la calzada va una cosa. */
export type Side = 'left' | 'right' | 'middle' | 'all';
/** Dónde transcurre una pista y qué cielo tiene (fzx_course.h, VENUE_* y SKYBOX_*), en el orden del cartucho. */
export const VENUES = ['mute', 'port', 'blue', 'sand', 'forest', 'white', 'sector', 'canyon', 'fire', 'silence'] as const;
export type Venue = (typeof VENUES)[number];
export const SKIES = ['purple', 'turquoise', 'desert', 'blue', 'night', 'orange', 'sunset', 'skyBlue'] as const;
export type SkyName = (typeof SKIES)[number];
/** Lo que adorna un punto: puertas, edificios y carteles (fzx_course.h, GATE_*, BUILDING_* y SIGN_*). */
export const GATES = ['square', 'start', 'hexagon'] as const;
export const BUILDINGS = ['tall', 'short', 'spire', 'crag', 'gold'] as const;
export const SIGNS = ['screen', 'board', 'banner', 'holo', 'overhead'] as const;

/** Punto del trazado, y lo que hay desde él hasta el siguiente. Medidas en unidades: diez son un metro. */
export interface Knot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Lo que mide la calzada a cada lado de la línea. */
  readonly left: number;
  readonly right: number;
  /** Peralte en grados, positivo hacia la derecha. */
  readonly bank: number;
  readonly shape: Shape;
  /** Aquí se forma la parrilla: la meta está donde acaba. */
  readonly start: boolean;
  /** Recarga; con «all», a los dos lados y no en el centro. */
  readonly pit: Side | null;
  readonly dash: Side | null;
  readonly dirt: Side | null;
  readonly ice: Side | null;
  readonly jump: Side | null;
  readonly mines: Side | null;
  /** Qué asfalto lleva, de los que tiene su forma en ese sitio (fzx_course.h, ROAD_*, PIPE_*, TUNNEL_*...). */
  readonly finish: number;
  readonly gate: (typeof GATES)[number] | null;
  readonly building: { readonly kind: (typeof BUILDINGS)[number]; readonly side: Side } | null;
  readonly sign: (typeof SIGNS)[number] | null;
}

export interface OriginalLayout {
  readonly venue: Venue;
  readonly sky: SkyName;
  /** En el orden en que se recorren, empezando por el de la meta. */
  readonly knots: readonly Knot[];
}

/** Los lados de cada cosa, por su número en el cartucho (fzx_course.h, PIT_*, DASH_*, DIRT_*, ICE_*, JUMP_*, LANDMINE_*). */
const SPREAD: readonly Side[] = ['all', 'left', 'right', 'middle'], CENTRED: readonly Side[] = ['middle', 'left', 'right'];
const SPREAD_SIDES = 3;

/** Dónde está cada cosa dentro del bloque de una pista. */
const AT = { count: 0x1, venue: 0x2, sky: 0x3, checksum: 0x4, points: 0x20, banks: 0x520, pit: 0x5a0, dash: 0x5e0, dirt: 0x620, ice: 0x660, jump: 0x6a0, mines: 0x6e0, gate: 0x720, building: 0x760, sign: 0x7a0 } as const;
const POINT_BYTES = 20, MOST_POINTS = 64, FEWEST_POINTS = 4;
/** Lo que lleva cada punto en sus últimos cuatro bytes: el tipo de asfalto y la forma. Lo demás no cuenta para la suma de control. */
const TYPE_MASK = 0x3f, SHAPE_SHIFT = 6, FARTHEST = 30000;

/** Marcas que el original pone mientras corre y no guarda (fzx_course.h, TRACK_JOIN_MASK, TRACK_FORM_MASK, TRACK_FLAG_CONTINUOUS). */
const KEPT_OUT = 0x40038600;

/** Suma de control de una pista (course.c, Course_CalculateChecksum), con la precisión de la consola. */
export function checksum(view: DataView, count: number): number {
  const f = Math.fround;
  let sum = count;
  for (let i = 0; i < count; i++) {
    const p = AT.points + i * POINT_BYTES, x = view.getFloat32(p), y = view.getFloat32(p + 4), z = view.getFloat32(p + 8), left = view.getInt16(p + 12), right = view.getInt16(p + 14);
    const high = f(f(f(1.1) + f(f(0.7) * i)) * y), deep = f(f(f(f(2.2) + f(f(1.2) * i)) * z) * f(f(4.4) + f(f(0.9) * i))), wide = f(f(f(f(5.5) + f(f(0.8) * i)) * right) * f(4.8));
    const whole = Math.trunc(f(f(f(f(x + high) + deep) + left) + wide));
    sum = (sum + whole + Math.imul(view.getInt32(p + 16) & ~KEPT_OUT, 0xfe - i) + Math.imul(view.getInt16(AT.banks + i * 2), 0x93de - i * 2)) | 0;
  }
  const weights = [0, 0x10, 0x80, 0x100, 0x800, 0x1000, 0x8000, 0x10000, 0x80000];
  for (let i = 0; i < count; i++) weights.forEach((weight, k) => { sum = (sum + Math.imul(view.getInt8(AT.pit + k * MOST_POINTS + i), i + (k === 0 ? 0 : weight))) | 0; });
  return sum >>> 0;
}

const isSide = (sides: readonly Side[], value: number): boolean => value >= -1 && value < sides.length;

/** @param block los datos de una pista @returns nada si no son los de una pista de verdad */
export function readLayout(block: Uint8Array): OriginalLayout | null {
  const view = new DataView(block.buffer, block.byteOffset, block.byteLength), count = view.getInt8(AT.count);
  if (count < FEWEST_POINTS || count > MOST_POINTS || view.getUint32(AT.checksum) !== checksum(view, count)) return null;
  const knots: Knot[] = [];
  for (let i = 0; i < count; i++) {
    const p = AT.points + i * POINT_BYTES, info = view.getInt32(p + 16), x = view.getFloat32(p), y = view.getFloat32(p + 4), z = view.getFloat32(p + 8), left = view.getInt16(p + 12), right = view.getInt16(p + 14);
    const kind = (at: number): number => view.getInt8(at + i), things = { pit: kind(AT.pit), dirt: kind(AT.dirt), ice: kind(AT.ice) }, lined = { dash: kind(AT.dash), mines: kind(AT.mines) }, jump = kind(AT.jump);
    if (![x, y, z].every((v) => Math.abs(v) < FARTHEST) || left <= 0 || right <= 0 || !Object.values(things).every((v) => isSide(SPREAD, v)) || ![...Object.values(lined), jump].every((v) => isSide(CENTRED, v))) return null;
    const shape = SHAPES[(info >> SHAPE_SHIFT) & 7], building = kind(AT.building);
    knots.push({
      x, y, z, left, right, bank: view.getInt16(AT.banks + i * 2), shape, start: shape === 'road' && (info & TYPE_MASK) === 0,
      finish: info & TYPE_MASK, gate: GATES[kind(AT.gate)] ?? null, sign: SIGNS[kind(AT.sign)] ?? null,
      // De cada edificio hay tres seguidos: a los dos lados, a la izquierda y a la derecha.
      building: building >= 0 && building < BUILDINGS.length * SPREAD_SIDES ? { kind: BUILDINGS[Math.floor(building / SPREAD_SIDES)], side: SPREAD[building % SPREAD_SIDES] } : null,
      pit: SPREAD[things.pit] ?? null, dirt: SPREAD[things.dirt] ?? null, ice: SPREAD[things.ice] ?? null, dash: CENTRED[lined.dash] ?? null, mines: CENTRED[lined.mines] ?? null, jump: jump === 0 ? 'all' : CENTRED[jump] ?? null,
    });
  }
  // Se cuenta desde donde acaba la parrilla: ahí está la meta (course_gadgets.c, Course_SegmentsInit).
  const first = knots.findIndex((k) => k.start);
  if (first < 0) return null;
  let line = first;
  while (knots[line % count].start && line < first + count) line++;
  return { venue: VENUES[view.getInt8(AT.venue)] ?? VENUES[0], sky: SKIES[view.getInt8(AT.sky)] ?? SKIES[0], knots: [...knots.slice(line % count), ...knots.slice(0, line % count)] };
}

/** Las 24, en el orden del cartucho, o nada si alguna no es como debe. */
export function readLayouts(bytes: Uint8Array): OriginalLayout[] | null {
  if (bytes.length !== COURSE_BYTES * COURSE_COUNT) return null;
  const layouts = Array.from({ length: COURSE_COUNT }, (_, i) => readLayout(bytes.slice(i * COURSE_BYTES, (i + 1) * COURSE_BYTES)));
  return layouts.every((one) => one !== null) ? layouts : null;
}
