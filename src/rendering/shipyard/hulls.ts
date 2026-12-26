import type { Vec3 } from '../../math/vec3';
import type { Blueprint } from '../../shipyard/blueprint';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { grille, slats } from '../ships/decals';
import { body, machinery, slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { bentSkin, frame as edge, patch, seam, shade } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Hues, Row, Station, Tint } from './frame';
import { BELLY, COAL, DECK, FLANK, Frame, LIFT, LOWER, SLOPE, cell, dark, hullDark, metal, metalDark, rowOf, stationOf } from './frame';
import { NOSES } from './noses';

/** Las popas: el bloque de atrás, el que da el ancho, el alto y los hombros. La proa acaba siempre en su primera sección, así que casan todas con todas. */
export interface HullForm {
  /** De la junta con la proa, en 0, a la popa. */
  readonly rows: readonly Row[];
  /** La popa es más ancha que la proa y asoma por detrás de ella con dos bocas de aire, en vez de seguir su línea. */
  readonly step?: boolean;
  /** Tira en la que caben el dorsal y los dibujos del costado. */
  readonly side: number;
  /** Cuerpos a los lados: a qué distancia del casco va su centro, y su semiancho. */
  readonly pods?: { readonly gap: number; readonly half: number };
  /** Dos cascos: a qué distancia del centro van, y el puente. */
  readonly twin?: { readonly offset: number; readonly bridge: readonly Row[] };
  /** Lo que solo lleva esta: unas pocas marcas, que el dibujo lo pone la pintura. */
  readonly dress: (b: ShipBuilder, rows: readonly (readonly Vec3[])[], hues: Hues, form: Frame) => void;
}

/** Donde se juntan los dos bloques. */
export const JOINT = -6;

/** Junta que rodea una plancha grande. */
const outline = (b: ShipBuilder, rows: readonly (readonly Vec3[])[], i: number, k: number, hues: Hues): void => seam(b, cell(rows, i, k), [0.07, 0.1, 0.94, 0.9], 0.3, hues.low, LIFT.line);
/** Rejilla de salida de aire. */
const louvre = (b: ShipBuilder, rows: readonly (readonly Vec3[])[], i: number, k: number, area: readonly [number, number, number, number], n = 5): void => slats(b, cell(rows, i, k), area, n);

export const HULLS: readonly HullForm[] = [
  { // Cuña: hombros anchos que se cierran hacia atrás.
    side: SLOPE,
    rows: [[0, [6.4, 12.6], [18.4, 7.6], [18, 0.4], [14, -2.6]], [10, [6, 14.2], [22, 7.2], [21.4, -0.4], [15, -3.8]], [27, [5, 14], [20.8, 6.6], [20.2, -0.6], [15, -4]], [42, [8, 10.8], [17.6, 5.6], [17.4, -0.6], [14, -3.6]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      louvre(b, rows, 1, DECK, [0.3, 0, 0.8, 0.8]);
      seam(b, cell(rows, 2, SLOPE), [0.1, 0.12, 0.9, 0.88], 0.3, hues.second, LIFT.line);
      for (const i of [0, 1, 2]) patch(b, cell(rows, i, FLANK), [0, 0, 1, 0.24], hues.second, LIFT.line);
    },
  },
  { // Espina: un lomo alto y estrecho, de tres caras.
    side: SLOPE,
    rows: [[0, [4.6, 12.4], [14, 6], [13.6, -0.6], [10, -3]], [13, [3.8, 18.8], [13.6, 6.6], [13, -0.6], [9.6, -3.8]], [28, [3.6, 19.6], [14.6, 5.8], [14, -0.6], [10, -4.2]], [42, [4.4, 16], [15, 4.6], [14.4, -0.6], [10, -4]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      // Toma de aire en lo alto de la cuesta.
      louvre(b, rows, 0, DECK, [0.42, 0, 0.96, 0.9], 4);
      for (const i of [0, 1, 2]) patch(b, cell(rows, i, FLANK), [0, 0.16, 1, 0.5], hues.second, LIFT.line);
      louvre(b, rows, 2, SLOPE, [0.3, 0.76, 0.86, 0.95]);
    },
  },
  { // Hombreras: dos tomas de aire a los lados de la proa.
    side: FLANK, step: true,
    rows: [[0, [9, 11.4], [18.6, 9.6], [19.4, -0.8], [15.6, -3.2]], [9, [8.4, 13.4], [20, 10], [20.6, -0.8], [16.4, -3.8]], [29, [7.6, 13.6], [19.8, 9.4], [20, -0.8], [16, -3.8]], [41, [8.6, 11.2], [17.6, 8.2], [17.6, -0.6], [14, -3.2]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      louvre(b, rows, 1, DECK, [0.34, 0, 0.84, 0.8]);
      patch(b, cell(rows, 0, SLOPE), [0.14, 0, 0.5, 1], hues.second, LIFT.line);
      patch(b, cell(rows, 0, FLANK), [0.14, 0, 0.5, 1], hues.second, LIFT.line);
    },
  },
  { // Caparazón: una cúpula de caras planas.
    side: FLANK,
    rows: [[0, [7.6, 12.6], [17.6, 6.4], [17, -1], [12.4, -3.2]], [9, [9.6, 15.8], [21, 8.2], [20.2, -1], [14.4, -3.8]], [24, [9, 15.4], [20.8, 7.8], [20, -1], [14.2, -3.8]], [36, [6.4, 11], [16.6, 6], [16, -0.8], [11.6, -3]], [42, [4.6, 7.6], [12, 4.4], [11.6, -0.6], [9, -2.4]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      patch(b, cell(rows, 0, SLOPE), [0.1, 0.1, 0.94, 0.9], hues.second, LIFT.line);
      louvre(b, rows, 2, SLOPE, [0.16, 0.2, 0.84, 0.8], 6);
      edge(b, rows.map((row) => row[2]), 0.7, hues.trim);
    },
  },
  { // Plataforma: baja, ancha y de costados a plomo.
    side: FLANK,
    rows: [[0, [10, 11.6], [19.4, 8.4], [19.4, -1.4], [16, -3.6]], [14, [12.4, 12.4], [21.4, 9.4], [21.4, -1.4], [17, -4]], [31, [13, 12.6], [22, 9.6], [21.8, -1], [17, -3.8]], [42, [13.4, 11], [20.8, 8.6], [20.6, -0.4], [16.6, -3]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 0, DECK, hues);
      louvre(b, rows, 1, DECK, [0.2, 0, 0.8, 0.5], 7);
      grille(b, cell(rows, 2, DECK), [0.24, 0.36, 0.84, 0.9], 6, 5);
      for (const i of [0, 1, 2]) patch(b, cell(rows, i, FLANK), [0, 0.76, 1, 1], hues.trim, LIFT.line);
    },
  },
  { // Barcaza: alta, maciza y con las esquinas matadas.
    side: SLOPE,
    rows: [[0, [9.4, 12.8], [16.8, 8], [17.6, -2], [14, -4.4]], [7, [10.6, 17], [19, 11], [19.6, -2], [15.4, -4.8]], [31, [10.6, 17.4], [19.2, 11.2], [19.6, -2], [15.4, -4.8]], [41, [9.8, 14.4], [17.6, 9.6], [18, -1.6], [14.2, -4.2]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      slab(b, [v(rows[0][3].x + 0.6, rows[0][3].y + 1, JOINT - 2), v(rows[2][3].x + 1.6, rows[2][3].y + 1, 26), v(rows[3][3].x + 1, rows[3][3].y + 1, 35), v(rows[3][3].x, rows[3][3].y - 2.4, 34), v(rows[2][3].x + 0.4, rows[2][3].y - 2.6, 26), v(rows[0][3].x - 0.4, rows[0][3].y - 2.4, JOINT + 2)], v(-1.6, 0, 0), [hues.trim, COAL, hues.second]);
      louvre(b, rows, 1, DECK, [0.3, 0, 0.8, 0.8], 7);
    },
  },
  { // Talle: estrecha en medio, y se abre atrás.
    side: SLOPE,
    rows: [[0, [5.4, 11.8], [13, 6.2], [12.6, -0.6], [9.4, -3]], [12, [5, 12.8], [11.6, 6.2], [11, -0.6], [8.4, -3.2]], [27, [5.6, 12.4], [18, 5.8], [17.4, -0.4], [12, -3.4]], [42, [7, 10], [21.4, 5.2], [20.8, 0.2], [15, -2.6]]],
    dress: (b, rows, hues) => {
      outline(b, rows, 2, SLOPE, hues);
      for (let i = 0; i < 4; i++) patch(b, cell(rows, 0, SLOPE), [0.3 + i * 0.15, 0.24, 0.38 + i * 0.15, 0.8], dark, LIFT.line);
      louvre(b, rows, 1, DECK, [0.36, 0, 0.9, 0.84]);
      edge(b, rows.slice(1).map((row) => row[2]), 0.6, hues.trim);
    },
  },
  { // Joroba: un bloque alto justo detrás de la cabina.
    side: SLOPE,
    rows: [[0, [6, 12.4], [16, 6.2], [15.6, -0.8], [12, -3]], [5, [6.8, 20], [16.6, 7.4], [16, -0.8], [12, -3.6]], [25, [6.8, 20.6], [18, 7.4], [17.4, -0.8], [13, -4]], [42, [6.4, 14], [16.6, 6], [16, -0.6], [12, -3.6]]],
    dress: (b, rows, hues) => {
      // La frente del bloque es una toma de aire.
      louvre(b, rows, 0, DECK, [0.12, 0, 0.94, 0.84], 5);
      outline(b, rows, 1, SLOPE, hues);
      patch(b, cell(rows, 1, DECK), [0.1, 0, 0.42, 1], hues.second, LIFT.line);
      seam(b, cell(rows, 2, DECK), [0.1, 0, 0.9, 0.8], 0.3, hues.low, LIFT.line);
      louvre(b, rows, 2, SLOPE, [0.3, 0.76, 0.86, 0.95]);
    },
  },
  { // Delta: casi toda ala, fina y muy ancha atrás.
    side: SLOPE,
    rows: [[0, [6, 11.6], [16, 5], [15.6, 0.4], [11, -2.6]], [16, [5.6, 12.2], [24, 4.2], [23.4, 0.8], [12.6, -3]], [33, [5.4, 11.2], [30, 3.6], [29.4, 1.2], [12, -2.6]], [42, [5.2, 9], [26, 3.2], [25.4, 1.2], [11, -2]]],
    dress: (b, rows, hues) => {
      for (const i of [0, 1]) patch(b, cell(rows, i, SLOPE), [0, 0.8, 1, 0.94], hues.second, LIFT.line);
      outline(b, rows, 1, SLOPE, hues);
      louvre(b, rows, 1, DECK, [0.3, 0, 0.8, 0.8], 6);
      for (const w of [0.3, 0.62]) patch(b, cell(rows, 0, SLOPE), [0.3, w, 0.86, w + 0.2], w > 0.5 ? dark : hues.low, LIFT.line);
      edge(b, rows.map((row) => row[2]), 0.7, hues.trim);
    },
  },
  { // Tres cuerpos: uno en medio y un tambor a cada lado.
    side: SLOPE, pods: { gap: 5.4, half: 4.4 },
    rows: [[0, [5.4, 12], [12, 6.6], [11.6, -0.6], [8.6, -3]], [12, [5.6, 14.4], [12.6, 7], [12, -0.6], [9, -3.6]], [29, [5, 14.2], [12.6, 6.6], [12, -0.6], [9, -3.8]], [42, [5.4, 11], [11.4, 5.4], [11, -0.6], [8.4, -3.2]]],
    dress: (b, rows, hues, form) => {
      outline(b, rows, 1, SLOPE, hues);
      louvre(b, rows, 1, DECK, [0.3, 0, 0.84, 0.84]);
      const x = form.station(10).w + 5.4, y = form.station(10).side * 0.5, half = 4.4;
      const drum = (z: number, k: number): readonly [number, ...Array<readonly [number, number]>] => [z, [x - half * 0.5 * k, y + half * k], [x + half * 0.5 * k, y + half * k], [x + half * k, y + half * 0.4 * k], [x + half * k, y - half * 0.6 * k], [x + half * 0.5 * k, y - half * k], [x - half * 0.5 * k, y - half * k], [x - half * k, y - half * 0.6 * k], [x - half * k, y + half * 0.4 * k], [x - half * 0.5 * k, y + half * k]];
      const pod = body(b, [drum(-20, 0.74), drum(-12, 1), drum(18, 1), drum(32, 0.8)], (i, k) => (k === 0 ? (i === 1 ? hues.lit : hues.second) : k < 3 ? (i === 1 ? hues.hull : hues.secondDeep) : i === 1 ? hues.deep : hues.low), dark, COAL);
      edge(b, pod[0], 0.9, hues.trim);
      for (let i = 1; i < 4; i++) b.boxes(x, y - half * 0.7 + i * half * 0.35, -20.2, half * 1.1, 0.5, 0.8, i % 2 ? metal : metalDark);
      slats(b, [pod[1][2], pod[2][2], pod[2][3], pod[1][3]], [0.56, 0.2, 0.9, 0.8], 5);
      b.boxes(form.station(2).w + 1, y, 0, 4, 2.4, 9, hues.second, hues.trim);
      b.boxes(form.station(20).w + 1, y, 17, 4, 2.4, 9, hues.second, hues.trim);
    },
  },
  { // Dos cascos y un puente.
    side: SLOPE,
    rows: [[0, [2.6, 8.6], [6.8, 4.6], [6.6, -1], [5, -2.8]], [14, [2.8, 10.4], [7.8, 5.4], [7.6, -1], [5.8, -3.4]], [30, [2.8, 10.2], [7.6, 5.2], [7.4, -1], [5.6, -3.4]], [42, [3, 8.4], [6.4, 4.4], [6.2, -0.8], [5, -2.6]]],
    twin: { offset: 15, bridge: [[-14, [6, 6.4], [13, 4.4], [13, 2.4], [10, 1.4]], [-4, [7, 9.4], [14, 5.6], [14, 2], [11, 0.4]], [14, [7, 9.8], [14, 5.6], [14, 2], [11, 0.2]], [30, [7, 7], [13, 4.6], [13, 2.4], [10, 1.2]]] },
    dress: (b, rows, hues) => {
      outline(b, rows, 1, SLOPE, hues);
      patch(b, cell(rows, 0, SLOPE), [0.56, 0.14, 0.86, 0.86], hues.second, LIFT.line);
      louvre(b, rows, 2, FLANK, [0.16, 0.2, 0.7, 0.8]);
    },
  },
];

const grown = (plan: Blueprint): readonly [number, number] => [SIZE_FACTORS[plan.width], SIZE_FACTORS[plan.height]];

/** La sección que está a medio camino de otras dos. */
function between(a: Station, b: Station): Station {
  const half = (key: keyof Station): number => (a[key] + b[key]) / 2;
  return { z: b.z, deck: half('deck'), top: half('top'), w: half('w'), side: half('side'), foot: half('foot'), sill: half('sill'), keel: half('keel'), bottom: half('bottom') };
}

/** Mide las dos mitades de una nave y las casa. */
export function frameOf(plan: Blueprint): Frame {
  const { rows, step = false, twin, pods } = HULLS[plan.hull], nose = NOSES[plan.nose], [w, h] = grown(plan), long = SIZE_FACTORS[plan.length], ahead = SIZE_FACTORS[plan.noseSize];
  const own = rows.map((row) => stationOf(row, JOINT, [long, w, h])), slim = twin ? 0.46 : 1, tall = twin ? 0.72 : 1;
  const front = nose.rows.map((row) => stationOf(row, JOINT, [ahead, w * slim, h * tall]));
  // Con hombreras, la proa sigue su propia línea y se mete en la popa; sin ellas, las dos se encuentran a medio camino.
  const end = stationOf(nose.end, JOINT, [ahead, w * slim, h * tall]), hull = step ? own : [between(end, own[0]), ...own.slice(1)], last: readonly Station[] = step ? [end, { ...end, z: JOINT + 4 }] : [hull[0]];
  return new Frame([...front, ...last], hull, twin ? twin.offset * w : 0, twin ? twin.bridge.map((row) => stationOf(row, JOINT, [long, w, h])) : [], pods ? pods.gap + pods.half : 0);
}

/** Popa a la vista: marco, maquinaria y luces de posición. */
function stern(b: ShipBuilder, form: Frame, hues: Hues): void {
  const { z, w, deck, top, side, foot, sill, keel, bottom } = form.stern, last = rowOf(form.stern);
  const panel: Panel = [v(0, bottom + 0.6, z + 0.1), v(Math.min(keel, foot) * 0.94, bottom + 0.6, z + 0.1), v(Math.min(foot, w) * 0.9, side - 0.4, z + 0.1), v(0, side - 0.4, z + 0.1)];
  machinery(b, panel, 5, 2);
  edge(b, last.slice(1, 5), 0.7, metal);
  edge(b, last.slice(0, 2), 0.7, metal);
  b.lamp(w * 0.86, side - (side - sill) * 0.2, z + 0.4, 1.8, 0.8, 0.4, 0xff3a2a);
  patch(b, [v(0, side, z + 0.1), v(w * 0.8, side, z + 0.1), v(deck * 0.9, top - 0.6, z + 0.1), v(0, top - 0.6, z + 0.1)], [0, 0, 1, 1], shade(hues.low, 0.7), 0.1);
}

/** Las bocas de aire que asoman a los lados de la proa. */
function mouths(b: ShipBuilder, form: Frame, hues: Hues): void {
  const { z, deck, top, w, side, foot, sill, bottom } = form.joint, { w: inner } = form.station(z - 0.1), x = Math.min(inner - 1.4, w - 3), up = top + (side - top) * Math.max(0, (x - deck) / (w - deck));
  const face: Panel = [v(x, up, z), v(w, side, z), v(foot, sill, z), v(x, bottom, z)], front = (p: Vec3): Vec3 => v(p.x, p.y, z - 0.5);
  b.both(face[0], face[3], face[2], face[1], 0x0c0e14);
  for (let i = 1; i < 6; i++) { const t = i / 6; b.beam(v(x, up + (bottom - up) * t, z - 0.4), v(w + (foot - w) * t - 0.4, side + (sill - side) * t, z - 0.4), 0.8, 0.6, i % 2 ? metalDark : metal); }
  edge(b, [front(v(x, up, z)), front(face[1]), front(face[2])], 1, hues.second);
  b.lamp(w - 1, side - 1.4, z - 1, 1.2, 0.8, 0.5, 0xffb03a);
}

/** Dibuja la popa y devuelve las filas de su piel, para pintar encima. @param color el de cada plancha, según el dibujo elegido */
export function buildHull(b: ShipBuilder, form: Frame, hues: Hues, hull: number, color: Tint): Vec3[][] {
  const rows = form.hull.map(rowOf), { step, dress } = HULLS[hull];
  bentSkin(b, rows, color);
  const aft = rows[rows.length - 1], middle = v(0, (aft[0].y + aft[5].y) / 2, aft[0].z);
  b.both(middle, aft[2], aft[1], aft[0], COAL);
  b.both(middle, aft[4], aft[3], aft[2], COAL);
  b.both(middle, aft[5], aft[4], aft[4], COAL);
  if (step) mouths(b, form, hues);
  dress(b, rows, hues, form);
  stern(b, form, hues);
  return rows;
}

/** El puente entre dos cascos. */
export function buildBridge(b: ShipBuilder, form: Frame, hues: Hues): void {
  const rows = form.bridge.map(rowOf);
  bentSkin(b, rows, (i, k) => (k === DECK ? (i % 2 ? hues.second : shade(hues.second, 0.92)) : k === SLOPE ? hues.secondDeep : k === BELLY || k === LOWER ? hullDark : hues.low));
  const [front, back] = [rows[0], rows[rows.length - 1]];
  b.both(front[0], front[1], front[4], front[5], COAL);
  b.both(back[0], back[5], back[4], back[1], COAL);
  edge(b, front.slice(0, 3), 0.7, hues.trim);
  louvre(b, rows, 2, DECK, [0.2, 0, 0.8, 0.8], 6);
}
