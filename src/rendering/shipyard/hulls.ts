import type { Vec3 } from '../../math/vec3';
import { clamp } from '../../math/vec3';
import type { Blueprint } from '../../shipyard/blueprint';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { grille, slats, vent } from '../ships/decals';
import { body, machinery, slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { frame as edge, patch, rivets, seam, shade } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Hues, Ring, Station } from './frame';
import { COAL, LIFT, boxy, cell, dark, dome, Frame, hullDark, lens, metal, metalDark, round, soft, tub } from './frame';

type Row = readonly [z: number, w: number, top: number, side: number, bottom: number];

export interface HullForm {
  readonly ring: Ring;
  readonly stations: readonly Row[];
  /** Entre dónde y dónde puede ir la cabina: 0 es la proa del casco y 1, la popa. */
  readonly seat: readonly [front: number, back: number];
  /** Tira del costado en la que caben el dorsal y los dibujos, y las que miran hacia arriba. */
  readonly side: number;
  readonly tops: readonly number[];
  /** Dos cascos: a qué distancia del centro van, y el puente. */
  readonly twin?: { readonly offset: number; readonly bridge: readonly Row[] };
  /** Lo que solo lleva este casco. */
  readonly dress: (b: ShipBuilder, rows: readonly (readonly Vec3[])[], hues: Hues, form: Frame) => void;
}

/** Rejilla de aire en la última plancha de una tira y juntas en las demás: lo que lleva cualquier casco. */
function plates(b: ShipBuilder, rows: readonly (readonly Vec3[])[], strips: readonly number[], hues: Hues): void {
  const last = rows.length - 2;
  for (const k of strips) for (let i = 0; i <= last; i++) seam(b, cell(rows, i, k), [0.06, 0.1, 0.94, 0.9], 0.24, i % 2 ? hues.deep : hues.low, LIFT.line);
  slats(b, cell(rows, last, strips[strips.length - 1]), [0.3, 0.24, 0.82, 0.76], 5);
}

/** Aro que abraza el casco en una de sus secciones. */
const hoop = (b: ShipBuilder, row: readonly Vec3[], size: number, color: number, upTo = 4): void => edge(b, row.slice(0, upTo + 1), size, color);

export const HULLS: readonly HullForm[] = [
  { // Dardo.
    ring: soft, seat: [0.1, 0.62], side: 2, tops: [0, 1],
    stations: [[-13, 5.2, 5.6, 1.8, -2.4], [-5, 7.6, 7.8, 2.2, -3.2], [4, 9.8, 9, 2.6, -3.8], [14, 10.8, 9.2, 2.8, -3.8], [23, 10.2, 8.8, 2.8, -3.4], [29, 8.6, 7.8, 2.6, -2.6]],
    dress: (b, rows, hues) => {
      plates(b, rows, [2], hues);
      // Quilla y espinazo en relieve.
      b.boxes(0, rows[3][0].y + 0.4, 21, 1.6, 1.4, 14, hues.deep, hues.second);
      for (let i = 0; i < 4; i++) patch(b, cell(rows, 3, 1), [0.14 + i * 0.2, 0.2, 0.24 + i * 0.2, 0.8], dark, LIFT.line);
      hoop(b, rows[1], 0.5, hues.trim);
    },
  },
  { // Punta de flecha.
    ring: soft, seat: [0.12, 0.58], side: 1, tops: [0, 1, 2],
    stations: [[-13, 5, 4.6, 1.4, -1.8], [-4, 9.4, 6.4, 1.6, -2.8], [6, 14.4, 7.6, 1.8, -3.4], [16, 19, 7.9, 2, -3.4], [24, 20.6, 7.4, 2, -3], [29, 20, 6.4, 2, -2.2]],
    dress: (b, rows, hues) => {
      plates(b, rows, [2], hues);
      // Filo del ataque, y rejillas a los lados del lomo.
      edge(b, rows.map((row) => row[3]), 0.7, hues.trim);
      for (const i of [2, 3]) grille(b, cell(rows, i, 1), [0.2, 0.24, 0.8, 0.76], 7, 4);
      vent(b, cell(rows, 3, 2), [0.5, 0.46], 1.9);
    },
  },
  { // Barril.
    ring: round, seat: [0.08, 0.6], side: 2, tops: [0, 1],
    stations: [[-13, 6.4, 8, 2, -4], [-6, 8.4, 9.8, 2, -5], [4, 9.6, 10.8, 2, -5.6], [15, 9.8, 11, 2, -5.6], [23, 9.2, 10.4, 2, -5.2], [29, 7.6, 8.8, 2, -4.2]],
    dress: (b, rows, hues) => {
      plates(b, rows, [2], hues);
      hoop(b, rows[1], 0.6, hues.second);
      hoop(b, rows[4], 0.8, metalDark, 6);
      rivets(b, cell(rows, 2, 1), 6, 1, 0.08, hues.low, 0.6);
      rivets(b, cell(rows, 3, 1), 5, 1, 0.08, hues.low, 0.6);
      vent(b, cell(rows, 3, 2), [0.3, 0.5], 1.7);
    },
  },
  { // Ladrillo.
    ring: boxy, seat: [0.1, 0.56], side: 3, tops: [0, 1],
    stations: [[-13, 9.4, 7, 1.6, -3.2], [-8, 11.8, 9.2, 1.8, -4.2], [2, 12.6, 10.4, 2, -4.6], [13, 12.8, 10.6, 2, -4.6], [23, 12.6, 10.2, 2, -4.4], [29, 11.6, 8.8, 2, -3.4]],
    dress: (b, rows, hues) => {
      for (let i = 0; i < rows.length - 1; i++) {
        rivets(b, cell(rows, i, 1), 4, 1, 0.12, hues.low, 0.8);
        rivets(b, cell(rows, i, 3), 4, 1, 0.1, metal, 0.7);
        hoop(b, rows[i], 0.5, i % 2 ? metalDark : hues.deep);
      }
      grille(b, cell(rows, 3, 1), [0.16, 0.2, 0.84, 0.8], 6, 4);
      slats(b, cell(rows, 4, 2), [0.16, 0.2, 0.84, 0.8], 5);
      // Faldones.
      slab(b, [v(rows[1][4].x + 0.4, 0.2, -8), v(rows[2][4].x + 0.6, 0.2, 21), v(rows[2][4].x - 0.6, -4.8, 18), v(rows[1][4].x - 0.6, -4.8, -4)], v(-0.8, 0, 0), [hues.second, hullDark, metalDark]);
    },
  },
  { // Caparazón.
    ring: dome, seat: [0.06, 0.46], side: 2, tops: [0, 1],
    stations: [[-13, 7.8, 5.6, 1, -2.2], [-6, 13, 8.8, 1.2, -3.2], [3, 16.2, 11.6, 1.4, -4], [13, 16.6, 12, 1.4, -4], [22, 14.6, 10.6, 1.4, -3.6], [29, 10.6, 7.8, 1.4, -2.6]],
    dress: (b, rows, hues) => {
      // Escamas del caparazón.
      for (let i = 1; i < rows.length - 1; i++) for (const k of [1, 2]) {
        seam(b, cell(rows, i, k), [0.05, 0.06, 0.95, 0.94], 0.34, hues.low, LIFT.line);
        patch(b, cell(rows, i, k), [0.24, 0.26, 0.76, 0.74], (i + k) % 2 ? hues.second : hues.lit, LIFT.line);
      }
      edge(b, rows.map((row) => row[4]), 0.9, hues.trim);
      slats(b, cell(rows, 3, 3), [0.2, 0.2, 0.8, 0.8], 6);
    },
  },
  { // Dos cascos y un puente.
    ring: soft, seat: [0.16, 0.6], side: 2, tops: [0, 1],
    stations: [[-13, 3.8, 5, 1.6, -2.2], [-5, 5.2, 6.8, 2, -3], [5, 5.8, 7.8, 2.2, -3.4], [16, 5.8, 8, 2.2, -3.4], [29, 4.8, 6.8, 2.2, -2.6]],
    twin: { offset: 13, bridge: [[-7, 12, 4.6, 3.2, 1.6], [0, 13, 6.4, 3.4, 0.6], [12, 13, 6.8, 3.4, 0.4], [21, 12.4, 5.4, 3.2, 1.2]] },
    dress: (b, rows, hues) => {
      plates(b, rows, [2], hues);
      hoop(b, rows[1], 0.45, hues.trim);
      hoop(b, rows[3], 0.6, metalDark);
    },
  },
  { // Raya.
    ring: lens, seat: [0.1, 0.56], side: 1, tops: [0, 1, 2],
    stations: [[-13, 7, 4.4, 1.6, -1], [-6, 13.4, 6.4, 1.8, -1.6], [3, 18.6, 7.6, 2, -2], [12, 20, 7.6, 2, -2], [21, 17.4, 6.8, 2, -1.6], [29, 11.6, 5.6, 2, -0.8]],
    dress: (b, rows, hues) => {
      edge(b, rows.map((row) => row[3]), 0.8, hues.trim);
      for (let i = 1; i < 4; i++) seam(b, cell(rows, i, 1), [0.08, 0.1, 0.92, 0.9], 0.26, hues.deep, LIFT.line);
      // Branquias.
      for (const i of [2, 3]) slats(b, cell(rows, i, 2), [0.2, 0.16, 0.8, 0.62], 6);
      vent(b, cell(rows, 3, 1), [0.5, 0.5], 1.8);
    },
  },
  { // Avispa.
    ring: soft, seat: [0.04, 0.34], side: 2, tops: [0, 1],
    stations: [[-13, 7.4, 6.4, 2, -2.6], [-6, 11.4, 8.6, 2.2, -3.4], [1, 9, 8.6, 2.4, -3.4], [8, 5.4, 7.4, 2.6, -2.4], [14, 6.4, 8, 2.6, -2.8], [21, 11.2, 9.6, 2.6, -3.6], [29, 10, 8.4, 2.6, -3]],
    dress: (b, rows, hues) => {
      plates(b, rows, [2], hues);
      // La cintura enseña las tripas.
      machinery(b, cell(rows, 3, 2), 4, 3);
      for (const [i, y] of [[0, 6.8], [1, 5], [2, 3.4]] as const) b.pipe([v(8.4 - i * 0.4, y, 0), v(6.6, y, 6), v(6.8, y, 13), v(9 + i * 0.3, y, 19)], 0.8, i % 2 ? hues.trim : metal);
      hoop(b, rows[3], 0.8, metalDark);
      hoop(b, rows[1], 0.5, hues.second);
    },
  },
  { // Carguero.
    ring: boxy, seat: [0.04, 0.4], side: 3, tops: [0, 1],
    stations: [[-13, 11, 8.6, 2.4, -3.4], [-8, 13.6, 12, 2.6, -4.6], [3, 14.2, 13, 2.8, -5], [15, 14.2, 13, 2.8, -5], [24, 14, 12.6, 2.8, -4.8], [29, 13, 11, 2.8, -3.8]],
    dress: (b, rows, hues) => {
      // Contenedor de costado acanalado, con sus flejes.
      for (const i of [2, 3]) for (let n = 0; n < 6; n++) patch(b, cell(rows, i, 3), [0.06 + n * 0.16, 0.06, 0.13 + n * 0.16, 0.94], n % 2 ? hues.low : hues.lit, LIFT.line);
      for (let i = 1; i < rows.length; i++) hoop(b, rows[i], 0.8, i % 2 ? metalDark : hues.second);
      rivets(b, cell(rows, 1, 3), 4, 2, 0.12, metal, 0.8);
      grille(b, cell(rows, 4, 2), [0.14, 0.14, 0.86, 0.86], 5, 3);
      seam(b, cell(rows, 2, 1), [0.1, 0.14, 0.9, 0.86], 0.4, hues.low, LIFT.line);
      seam(b, cell(rows, 3, 1), [0.1, 0.14, 0.9, 0.86], 0.4, hues.low, LIFT.line);
    },
  },
  { // Lancha.
    ring: tub, seat: [0.18, 0.62], side: 3, tops: [2],
    stations: [[-13, 6.6, 5.8, 1.6, -2.4], [-5, 10.8, 7.4, 2, -3.4], [5, 13.6, 8.4, 2.4, -4], [15, 14.4, 9, 2.6, -4], [23, 14.2, 9.4, 2.8, -3.6], [29, 13.4, 9.4, 3, -2.8]],
    dress: (b, rows, hues) => {
      // Tablas en la cubierta y barandilla en la borda.
      for (let i = 0; i < rows.length - 1; i++) for (let n = 0; n < 4; n++) patch(b, cell(rows, i, 0), [0.02, 0.06 + n * 0.24, 0.98, 0.24 + n * 0.24], (n + i) % 2 ? 0x6b4a30 : 0x7d5839, LIFT.line);
      edge(b, rows.slice(1).map((row) => { const rail = row[2]; return v(rail.x + 0.8, rail.y + 1.2, rail.z); }), 0.5, metal);
      for (const row of rows.slice(1)) b.beam(v(row[2].x + 0.8, row[2].y, row[2].z), v(row[2].x + 0.8, row[2].y + 1.2, row[2].z), 0.4, 0.4, metal);
      edge(b, rows.map((row) => row[4]), 0.7, hues.trim);
      for (const i of [2, 3]) slats(b, cell(rows, i, 3), [0.24, 0.24, 0.76, 0.66], 5);
    },
  },
];

/** Las medidas de los cascos están tomadas algo cortas: con esto, una nave normal mide lo que las de serie. */
const LONG = 1.14;

/** Mide el casco de un plano. */
export function frameOf(plan: Blueprint): Frame {
  const { ring, stations, twin } = HULLS[plan.hull], [l, w, h] = [plan.length, plan.width, plan.height].map((size) => SIZE_FACTORS[size]);
  const scale = ([z, half, top, side, bottom]: Row): Station => ({ z: z * l * LONG, w: half * w, top: top * h, side: side * h, bottom: bottom * (0.5 + 0.5 * h) });
  return new Frame(stations.map(scale), ring, twin ? twin.offset * w : 0, twin ? twin.bridge.map(scale) : []);
}

/** Popa a la vista: marco, maquinaria y luces de posición. */
function stern(b: ShipBuilder, form: Frame, hues: Hues): void {
  const { z, w, top, side, bottom } = form.stern, back = form.rows()[form.stations.length - 1], half = w * 0.8;
  edge(b, back.slice(0, 6), 0.6, hues.deep);
  const low = bottom + (side - bottom) * 0.3, high = side + (top - side) * 0.55, panel: Panel = [v(0, low, z + 0.1), v(half, low, z + 0.1), v(half * 0.9, high, z + 0.1), v(0, high, z + 0.1)];
  machinery(b, panel, clamp(Math.round(half / 2.4), 2, 7), 1);
  b.lamp(w * 0.8, side + (top - side) * 0.3, z + 0.3, 1.2, 0.8, 0.4, 0xff3a2a);
}

/** Dibuja el casco y devuelve las filas de su piel, para pintar encima. @param color el de cada plancha, según el dibujo elegido */
export function buildHull(b: ShipBuilder, form: Frame, hues: Hues, hull: number, color: (row: number, strip: number) => number): Vec3[][] {
  const { stations, ring } = form, rows = body(b, stations.map((s) => [s.z, ...ring(s)] as const), color, hues.deep, COAL);
  HULLS[hull].dress(b, rows, hues, form);
  stern(b, form, hues);
  return rows;
}

/** El puente entre dos cascos. */
export function buildBridge(b: ShipBuilder, form: Frame, hues: Hues): void {
  const rows = body(b, form.bridge.map((s) => [s.z, ...soft(s)] as const), (i, k) => (k < 2 ? (i % 2 ? hues.second : shade(hues.second, 0.9)) : k === 2 ? hues.secondDeep : hullDark), hues.secondDeep, COAL);
  edge(b, rows[0].slice(0, 4), 0.5, hues.trim);
  for (const i of [0, 1, 2]) seam(b, cell(rows, i, 1), [0.1, 0.12, 0.9, 0.88], 0.24, metalDark, LIFT.line);
  grille(b, cell(rows, 2, 1), [0.2, 0.2, 0.8, 0.8], 6, 5);
}
