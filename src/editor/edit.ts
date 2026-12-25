import { clamp } from '../math/vec3';
import { SECTIONS } from '../generator/blueprint';
import { FALL, RUN } from '../generator/layout';
import { PAD, PIT } from '../generator/supplies';
import { aimLeap, sightings } from '../track/leapAim';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Compiled, Route } from './compile';
import { compile, sizeOfLoop } from './compile';
import type { Bend, Item, ItemKind, Piece, PieceKind, Sketch, Spot } from './sketch';
import { LIMITS, isRound, lengthRange, roundRange } from './sketch';

/** Lo que mide una esquina nueva, y cuánto se aparta cada una de las dos de una chicane. */
const NEW_RADIUS = 1500;
const CHICANE = { from: 0.36, to: 0.64, aside: 0.17, most: 900 } as const;
/** Hueco que se deja alrededor de una pieza que se pone sola. */
const ELBOW = 300;
/** Paso con el que se busca sitio. */
const SEARCH = 200;
/** Curva más cerrada en la que se pone sola una pieza grande. */
const CALM = 6000;

/** Cambia de sitio todo lo que está puesto en la vuelta, porque las esquinas ya no son las mismas. */
function relocate(sketch: Sketch, move: (spot: Spot) => Spot): void {
  for (const spot of [sketch.start, ...sketch.heights, ...sketch.widths, ...sketch.pieces, ...sketch.items]) Object.assign(spot, move({ corner: spot.corner, along: spot.along }));
}

/** Pone una esquina en ese sitio de la vuelta: de momento queda en línea y no se nota. @returns cuál es */
export function addCorner(sketch: Sketch, { corner, along }: Spot, point: { readonly x: number; readonly z: number }): number {
  if (sketch.corners.length >= LIMITS.corners[1]) return corner;
  const at = clamp(along, 0.05, 0.95);
  relocate(sketch, (spot) => {
    if (spot.corner !== corner) return { ...spot, corner: spot.corner > corner ? spot.corner + 1 : spot.corner };
    return spot.along < at ? { corner, along: spot.along / at } : { corner: corner + 1, along: (spot.along - at) / (1 - at) };
  });
  sketch.corners.splice(corner + 1, 0, { x: point.x, z: point.z, radius: NEW_RADIUS, bank: null });
  return corner + 1;
}

/** Quita una esquina: la pista va derecha de la anterior a la siguiente. */
export function removeCorner(sketch: Sketch, route: Route, k: number): void {
  const n = sketch.corners.length;
  if (n <= LIMITS.corners[0]) return;
  const before = (k + n - 1) % n, one = route.sideLength(before), two = route.sideLength(k), shifted = (corner: number): number => (corner > k ? corner - 1 : corner);
  relocate(sketch, ({ corner, along }) => ({
    corner: shifted(corner === k ? before : corner),
    along: corner === before ? (along * one) / (one + two) : corner === k ? (one + along * two) / (one + two) : along,
  }));
  sketch.corners.splice(k, 1);
}

/** Mete un quiebro en la recta que sale de una esquina. @returns la primera de las dos esquinas nuevas */
export function addChicane(sketch: Sketch, corner: number): number {
  const { corners } = sketch, a = corners[corner], b = corners[(corner + 1) % corners.length], long = Math.hypot(b.x - a.x, b.z - a.z), hx = (b.x - a.x) / long, hz = (b.z - a.z) / long;
  if (corners.length + 2 > LIMITS.corners[1]) return corner;
  const aside = Math.min(CHICANE.most, long * CHICANE.aside), at = (t: number, side: number): { x: number; z: number } => ({ x: a.x + hx * long * t + hz * aside * side, z: a.z + hz * long * t - hx * aside * side });
  const first = addCorner(sketch, { corner, along: CHICANE.from }, at(CHICANE.from, 1));
  addCorner(sketch, { corner: first, along: (CHICANE.to - CHICANE.from) / (1 - CHICANE.from) }, at(CHICANE.to, -1));
  return first;
}

/** Trozo de la vuelta que ocupa una pieza, desde su sitio: lo que tiene detrás y lo que tiene delante. */
export function extentOf(piece: Piece): readonly [behind: number, ahead: number] {
  if (piece.kind === 'jump') return [RUN, FALL];
  return piece.kind === 'loop' ? [0, sizeOfLoop(piece).length] : [0, piece.length];
}

/** Dice si en un tramo ya hay una pieza que no deja poner otra. */
function takenBy(pieces: readonly Piece[], route: Route): (d: number, length: number) => boolean {
  const spans = pieces.filter(({ kind }) => kind !== 'open' && kind !== 'tunnel').map((piece) => { const [back, front] = extentOf(piece); return [route.distanceOf(piece) - back - ELBOW, back + front + ELBOW * 2] as const; });
  return (d, length) => spans.some(([from, long]) => route.wrap(d - from) < long || route.wrap(from - d) < length);
}

/** Sitio para algo que mide eso: el primero, a partir de `near`, en el que la pista va casi recta y no hay otra pieza. @returns la distancia a la salida, o nada si no lo hay */
function freePlace({ pieces }: Sketch, { route }: Compiled, track: Track, near: number, [behind, ahead]: readonly [number, number]): number | null {
  const f = createFrame(), { total } = route, taken = takenBy(pieces, route), free = (d: number): boolean => Math.abs(track.sample(track.fromPlan(route.wrap(d) / total), f).curvature) < 1 / CALM && !taken(d, SEARCH);
  for (let tried = 0; tried < total; tried += SEARCH) {
    let clear = true;
    for (let d = -behind; d <= ahead && clear; d += SEARCH) clear = free(near + tried + d);
    if (clear) return route.wrap(near + tried);
  }
  return null;
}

/** Añade una pieza donde quepa, de `near` en adelante; si no cabe en ningún sitio, ahí mismo, y el editor dirá lo que pasa. @returns cuál es */
export function addPiece(sketch: Sketch, compiled: Compiled, track: Track, kind: PieceKind, near: number): number {
  const { route } = compiled, { pieces, corners } = sketch, piece = newPiece(kind, route.spotAt(near));
  pieces.push(piece);
  if (kind === 'loop') {
    // Un looping va en una recta sin otro: se prueba en cada una, a ver si queda dentro sin encoger las curvas de al lado ni caer donde hay otra pieza.
    const { corner } = piece, others = pieces.slice(0, -1), before = compiled.omitted.length, tightened = (radii: readonly number[]): boolean => radii.some((radius, i) => radius < Math.min(LIMITS.radius[0], compiled.radii[i]) - 1);
    if (piece.kind === 'loop') piece.shift = clamp(Math.ceil((compiled.halfAt(near) * 2) / 100 + 2.5) * 100, piece.shift, LIMITS.shift[1]);
    for (const along of [0.5, 0.25, 0.75, 0.1]) for (let i = 0; i < corners.length; i++) {
      Object.assign(piece, { corner: (corner + i) % corners.length, along });
      const { omitted, radii, route: grown } = compile(sketch), at = grown.distanceOf(piece), taken = takenBy(others, grown), [, front] = extentOf(piece);
      if (omitted.length <= before && !tightened(radii) && !taken(at, front)) return pieces.length - 1;
    }
    Object.assign(piece, route.spotAt(near));
    return pieces.length - 1;
  }
  if (kind === 'open' || kind === 'tunnel') return pieces.length - 1;
  const at = freePlace({ ...sketch, pieces: pieces.slice(0, -1) }, compiled, track, near, extentOf(piece));
  if (at !== null) Object.assign(piece, route.spotAt(at));
  return pieces.length - 1;
}

/** Pieza nueva de cada clase, con medidas corrientes. Los saltos no bajan nada: así la pista de detrás no cambia de altura. */
function newPiece(kind: PieceKind, spot: Spot): Piece {
  switch (kind) {
    case 'jump': return { ...spot, kind, rise: 150, drop: 0 };
    case 'loop': return { ...spot, kind, radius: 1350, shift: 1000 };
    case 'tunnel': return { ...spot, kind, length: 5000 };
    case 'open': return { ...spot, kind, length: 3000 };
    default: return { ...spot, kind, length: kind === 'half pipe' ? 8000 : 9000, half: SECTIONS[kind].half };
  }
}

const ITEMS: Readonly<Record<ItemKind, Omit<Item, keyof Spot | 'kind'>>> = {
  boost: { length: PAD.length, lateral: 0, half: PAD.halfWidth }, leap: { length: LIMITS.leap[0], lateral: 0, half: 130 }, energy: { length: 3000, lateral: LIMITS.lateral[1], half: PIT.halfWidth },
  ice: { length: 1600, lateral: 0, half: 160 }, mud: { length: 1000, lateral: 0, half: 130 },
};
export const newItem = (kind: ItemKind, spot: Spot): Item => ({ kind, ...ITEMS[kind], ...spot });

/** Semiancho de una banda de salto que deja sitio para rodearla, respecto al de la calzada, y lo más que mide sola. */
const BAND_SHARE = 0.42, BAND_HALF = 170, BAND_EDGE = 14;
/** Hasta dónde se busca un atajo para una banda nueva, de lo que hay cogido en adelante. */
const BAND_SEARCH = 14000;
/** Sitios en los que se prueba volando, de los que parecen valer. */
const BAND_TRIES = 6;

/**
 * Sitio para una banda de salto: el primero, a partir de `near`, desde el que se llega volando a un tramo de más adelante, y el lado de la
 * calzada en el que tiene que ir. @param reach hasta dónde se busca, hacia atrás si es negativo; con 0, solo se mira qué lado vale
 * @returns nada si no hay ninguno
 */
export function findShortcut({ route, halfAt }: Compiled, track: Track, near: number, reach = BAND_SEARCH): { readonly d: number; readonly lateral: number; readonly half: number } | null {
  let tried = 0;
  for (let away = 0; away <= Math.min(Math.abs(reach), route.total) && tried < BAND_TRIES; away += SEARCH) {
    const d = route.wrap(near + away * (Math.sign(reach) || 1)), wide = halfAt(d), half = Math.min(BAND_HALF, wide * BAND_SHARE), lateral = wide - half - BAND_EDGE;
    for (const side of [1, -1]) {
      const pad = { start: track.fromPlan(d / route.total), length: LIMITS.leap[0], lateral: side * lateral, halfWidth: half, landing: null }, found = sightings(track, pad);
      if (found.length === 0) continue;
      tried++;
      if (aimLeap(track, pad, found)) return { d, lateral: side * lateral, half };
    }
  }
  return null;
}

/** Deja cada valor dentro de lo que se admite. Los sitios, de una esquina que exista. */
export function tidy(sketch: Sketch): void {
  const within = (value: number, [least, most]: readonly [number, number]): number => clamp(value, least, most);
  for (const spot of [sketch.start, ...sketch.heights, ...sketch.widths, ...sketch.pieces, ...sketch.items]) {
    spot.corner = clamp(Math.trunc(spot.corner), 0, sketch.corners.length - 1);
    spot.along = clamp(spot.along, 0, 1);
  }
  sketch.bank = within(sketch.bank, LIMITS.bank);
  sketch.corners.forEach((corner: Bend) => {
    corner.x = within(corner.x, LIMITS.reach);
    corner.z = within(corner.z, LIMITS.reach);
    corner.radius = within(corner.radius, LIMITS.radius);
    if (corner.bank !== null) corner.bank = within(corner.bank, LIMITS.bank);
  });
  for (const rise of sketch.heights) rise.y = within(rise.y, LIMITS.y);
  for (const breadth of sketch.widths) breadth.half = within(breadth.half, LIMITS.half);
  for (const piece of sketch.pieces) {
    if (piece.kind === 'loop') {
      piece.radius = within(piece.radius, LIMITS.loop);
      piece.shift = within(piece.shift, LIMITS.shift);
    } else if (piece.kind === 'jump') {
      piece.rise = within(piece.rise, LIMITS.rise);
      piece.drop = within(piece.drop, LIMITS.drop);
    } else {
      piece.length = within(piece.length, lengthRange(piece.kind) ?? [0, 0]);
      if (isRound(piece)) piece.half = within(piece.half, roundRange(piece.kind));
    }
  }
  for (const item of sketch.items) {
    item.length = within(item.length, lengthRange(item.kind) ?? [0, 0]);
    item.lateral = within(item.lateral, LIMITS.lateral);
    item.half = within(item.half, LIMITS.spot);
  }
}
