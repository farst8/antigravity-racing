import type { Vec3 } from '../../math/vec3';
import { slats } from '../ships/decals';
import type { Rib } from '../ships/forms';
import { body, slab } from '../ships/forms';
import { bentSkin, frame as edge, patch, seam } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Frame, Hues, Row, Station, Tint, Works } from './frame';
import { COAL, DECK, FLANK, LIFT, SLOPE, cell, metal, metalDark, rowOf } from './frame';

/** Las proas: el bloque de delante, de la punta a donde empiezan los hombros. Sobre él va la cabina. */

/** Una proa ya medida, para rematarla. */
interface Bow { readonly b: ShipBuilder; readonly rows: readonly (readonly Vec3[])[]; readonly hues: Hues; readonly form: Frame; readonly tip: Station; readonly twin: boolean }
export interface NoseForm {
  /** De la punta hacia la junta con la popa, que está en 0. */
  readonly rows: readonly Row[];
  /** Cómo acaba cuando la popa no sigue su línea. */
  readonly end: Row;
  readonly dress: (bow: Bow) => void;
}

const lamps = ({ b, tip }: Bow, color = 0xfff1cc): void => b.lamp(tip.w * 0.74, tip.side + 0.1, tip.z - 0.3, Math.max(0.8, tip.w * 0.2), 0.9, 0.5, color);
const outline = ({ b, rows, hues }: Bow, i: number, k: number): void => seam(b, cell(rows, i, k), [0.08, 0.12, 0.92, 0.88], 0.3, hues.low, LIFT.line);
/** Franja a lo largo de una tira de la piel. */
const ribbon = ({ b, rows }: Bow, k: number, from: number, to: number, color: number, first = 0): void => { for (let i = first; i < rows.length - 1; i++) patch(b, cell(rows, i, k), [0, from, 1, to], color, LIFT.line); };

export const NOSES: readonly NoseForm[] = [
  { // Lanza: una caja larga que se va afilando.
    rows: [[-42, [3.2, 2.6], [5.4, 2], [5.6, -0.8], [4.8, -1.2]], [-26, [3.6, 6.4], [8.4, 3.6], [8.4, -0.8], [6.6, -2.2]], [-11, [4.6, 9.8], [11, 5], [10.8, -0.8], [8.4, -2.8]]],
    end: [0, [5, 11.6], [12.4, 6], [12, -0.8], [9.4, -3.2]],
    dress: (bow) => {
      lamps(bow);
      outline(bow, 1, SLOPE);
      ribbon(bow, FLANK, 0.1, 0.46, bow.hues.second);
      seam(bow.b, cell(bow.rows, 0, DECK), [0.3, 0, 0.94, 0.8], 0.28, bow.hues.low, LIFT.line);
    },
  },
  { // Flecha: en punta.
    rows: [[-45, [0.4, 0.9], [0.8, 0.5], [0.7, 0], [0.4, -0.3]], [-29, [3.2, 5.2], [7.8, 2.6], [7.4, -0.6], [5, -1.8]], [-12, [5, 9.6], [13, 4.8], [12.4, -0.8], [9, -3]]],
    end: [0, [5.8, 12], [15, 6], [14.4, -0.8], [10.8, -3.4]],
    dress: (bow) => {
      const { b, rows, hues } = bow;
      patch(b, cell(rows, 0, DECK), [0.5, 0, 1, 1], hues.second, LIFT.line);
      patch(b, cell(rows, 0, SLOPE), [0.5, 0, 1, 1], hues.second, LIFT.line);
      outline(bow, 1, SLOPE);
      edge(b, rows.map((row) => row[2]), 0.6, hues.trim);
    },
  },
  { // Pala: baja, ancha y roma.
    rows: [[-36, [8, 1], [9.6, 0.4], [9.4, -1.2], [8, -1.6]], [-27, [9.4, 4.8], [17, 2.2], [16.4, -1.4], [13.6, -3]], [-11, [8.6, 9], [19.6, 4], [19, -1.4], [15.4, -3.8]]],
    end: [0, [8, 11.4], [18.6, 5.4], [18, -1.4], [14.6, -3.8]],
    dress: (bow) => {
      const { b, rows, hues, tip } = bow;
      b.lamp(tip.w * 1.2, 0.9, tip.z + 3, 2.4, 0.8, 0.8, 0xfff1cc);
      outline(bow, 1, DECK);
      outline(bow, 1, SLOPE);
      edge(b, rows.map((row) => row[2]), 0.7, hues.trim);
      slats(b, cell(rows, 0, DECK), [0.5, 0.2, 0.86, 0.9], 4);
    },
  },
  { // Horquilla: dos puntas largas y el capó hundido entre ellas.
    rows: [[-26, [4.4, 3], [6.8, 2], [6.6, -1], [5, -2]], [-12, [5.6, 8.4], [12.4, 4.6], [12, -1], [9.4, -3]]],
    end: [0, [6, 11.6], [15, 6], [14.6, -1], [11, -3.4]],
    dress: (bow) => {
      const { b, rows, hues, form, twin } = bow, k = twin ? 0.46 : 1;
      const prong = (z: number, x: number, half: number, high: number, low: number): Rib => [z, [x - half, high - 0.3], [x + half * 0.2, high], [x + half, high * 0.3 + low * 0.7 + 1], [x + half * 0.8, low], [x - half, low]];
      const [root, mid] = [form.station(-9), form.station(-22)], tine = body(b, [
        [-45, [9 * k, 0.4], [9.2 * k, 0.5], [9.4 * k, 0.2], [9.3 * k, -0.2], [9 * k, -0.2]], prong(-30, 9.8 * k, 3 * k, 4.4, -1.4), prong(-18, mid.w + 2.6 * k, 4 * k, 6.6, -2), prong(-6, root.w + 1.6 * k, 4.4 * k, 8, -2.2), prong(2, root.w + 0.4 * k, 3.4 * k, 7, -1.6),
      ], (i, s) => (s === 0 ? (i % 2 ? hues.hull : hues.lit) : s === 1 ? hues.hull : s === 2 ? hues.deep : hues.low), hues.trim, COAL);
      for (const i of [1, 2]) patch(b, cell(tine, i, 1), [0, 0.6, 1, 0.86], hues.trim, LIFT.line);
      slats(b, cell(rows, 0, DECK), [0.1, 0, 0.9, 0.9], 6);
    },
  },
  { // Reja: cuña de labio ancho y lomo alto.
    rows: [[-38, [2.6, 1.8], [5.6, 0.4], [5.8, -2], [4.8, -2.4]], [-24, [4, 8.2], [12.4, 2.4], [12.4, -2], [9.4, -3.4]], [-9, [5, 12], [17, 4.4], [16.6, -2], [12.8, -4]]],
    end: [0, [5.6, 13], [17.4, 5.4], [17, -2], [13, -4]],
    dress: (bow) => {
      const { b, rows, hues } = bow;
      lamps(bow);
      outline(bow, 1, SLOPE);
      patch(b, cell(rows, 0, SLOPE), [0.4, 0.12, 0.94, 0.86], hues.second, LIFT.line);
      ribbon(bow, FLANK, 0, 0.3, hues.trim);
    },
  },
  { // Bigotes: afilada, con dos alas pequeñas delante.
    rows: [[-41, [2.6, 1.6], [4.6, 1.2], [4.6, -0.8], [3.8, -1.2]], [-25, [4, 6.6], [8.8, 3.6], [8.6, -0.8], [6.6, -2.2]], [-10, [5.4, 10], [13, 5.2], [12.6, -0.8], [9.4, -3]]],
    end: [0, [5.8, 11.8], [14.4, 6], [14, -0.8], [10.6, -3.4]],
    dress: (bow) => {
      const { b, hues, tip, twin } = bow, z = tip.z, k = twin ? 0.5 : 1, y = tip.side - 0.4;
      slab(b, [v(tip.w - 1, y, z + 2.4), v(20 * k, y + 1.4, z + 8), v(20 * k, y + 1.4, z + 13), v(tip.w + 0.4, y + 0.6, z + 13)], v(0, -0.9, 0), [hues.second, hues.low, hues.trim]);
      slab(b, [v(20 * k, y + 0.6, z + 7), v(20 * k, y + 0.6, z + 14), v(20.8 * k, y + 5.6, z + 14.6), v(20.6 * k, y + 4.8, z + 11)], v(-0.8, 0, 0), [hues.hull, hues.deep, hues.trim]);
      outline(bow, 1, SLOPE);
      ribbon(bow, FLANK, 0.2, 0.6, hues.second, 1);
    },
  },
  { // Martillo: un travesaño en la punta, con las placas de pie.
    rows: [[-40, [3.2, 2.2], [5, 1.6], [5, -0.8], [4, -1.2]], [-34, [3, 3.8], [5.8, 2.4], [5.8, -0.8], [4.6, -1.6]], [-13, [5, 9.2], [10.6, 5], [10.4, -0.8], [8, -2.8]]],
    end: [0, [5.8, 11.4], [13, 6], [12.6, -0.8], [9.6, -3.2]],
    dress: (bow) => {
      const { b, hues, tip, twin } = bow, k = twin ? 0.56 : 1, z = tip.z + 3.4, y = tip.side - 0.2, x = 13.4 * k;
      slab(b, [v(0, y + 0.8, z - 4), v(x, y + 0.4, z - 1.6), v(x, y + 0.4, z + 4.4), v(0, y + 0.8, z + 4.4)], v(0, -1.6, 0), [hues.lit, hues.low, hues.trim]);
      slab(b, [v(x + 0.6, y - 2, z - 2.6), v(x + 0.6, y - 2, z + 5.4), v(x + 1.4, y + 7.4, z + 7.4), v(x + 1.4, y + 7.4, z + 3)], v(-1.1, 0, 0), [hues.hull, hues.deep, hues.trim]);
      b.lamp(x - 2, y - 0.2, z - 2.4, 2, 0.8, 0.6, 0xfff1cc);
      outline(bow, 1, SLOPE);
      outline(bow, 1, DECK);
    },
  },
  { // Proa redonda: roma y panzuda.
    rows: [[-32, [5, 1.6], [8, 0.4], [7.8, -1.8], [6, -2.4]], [-26, [8.4, 6], [15.4, 2.8], [15, -2.2], [12, -3.6]], [-12, [8.8, 10], [19, 5], [18.4, -2.2], [14.4, -4]]],
    end: [0, [8.4, 12], [19, 6], [18.4, -2.2], [14.4, -4]],
    dress: (bow) => {
      const { b, rows, hues } = bow;
      ribbon(bow, FLANK, 0, 0.34, hues.trim);
      patch(b, cell(rows, 0, DECK), [0.2, 0, 0.9, 0.84], hues.second, LIFT.line);
      outline(bow, 1, SLOPE);
      b.lamp(12.6 * (rows[0][2].x / 8), 1, rows[0][0].z + 3.6, 2, 1, 1.4, 0xfff1cc);
    },
  },
  { // Corta: casi todo cabina.
    rows: [[-25, [4, 3], [7.4, 2], [7.2, -1.2], [5.6, -2]], [-15, [6.4, 8.8], [14, 4.4], [13.6, -1.2], [10.4, -3.2]]],
    end: [0, [7, 12], [17, 6], [16.4, -1.2], [12.6, -3.6]],
    dress: (bow) => {
      const { b, rows, hues } = bow;
      lamps(bow);
      slats(b, cell(rows, 0, DECK), [0.16, 0, 0.6, 0.9], 3);
      patch(b, cell(rows, 0, SLOPE), [0.3, 0.1, 0.9, 0.9], hues.second, LIFT.line);
      edge(b, rows.map((row) => row[2]), 0.6, hues.trim);
    },
  },
  { // Parrilla: caja abierta por delante.
    rows: [[-31, [8, 4.6], [10.8, 3], [10.8, -2], [9, -3]], [-19, [8.6, 8.4], [13.8, 5], [13.6, -2], [10.8, -3.8]], [-8, [8.6, 10.8], [15.8, 6], [15.4, -2], [12, -4]]],
    end: [0, [8.4, 12], [16.4, 6.6], [16, -2], [12.4, -4]],
    dress: (bow) => {
      const { b, rows, hues, tip } = bow;
      patch(b, [v(0, tip.top - 0.8, tip.z), v(tip.deck, tip.top - 0.8, tip.z), v(tip.keel * 0.96, tip.bottom + 0.8, tip.z), v(0, tip.bottom + 0.8, tip.z)], [0, 0, 1, 1], 0x0c0e14, 0.1);
      for (let i = 1; i < 5; i++) b.boxes(0, tip.bottom + 0.6 + ((tip.top - tip.bottom - 1.2) * i) / 5, tip.z - 0.3, tip.deck * 1.9, 0.6, 1, i % 2 ? metalDark : metal);
      edge(b, rows[0].slice(0, 5), 1, hues.trim);
      b.lamp(tip.w - 1.2, 0.8, tip.z - 0.4, 1.6, 2, 0.5, 0xfff1cc);
      outline(bow, 0, SLOPE);
      slats(b, cell(rows, 1, FLANK), [0.2, 0.16, 0.8, 0.84], 5);
    },
  },
  { // Tridente: una punta larga y dos cortas a los lados.
    rows: [[-44, [1.4, 0.9], [2.4, 0.6], [2.4, -0.6], [1.8, -0.8]], [-26, [3.4, 6.6], [7.4, 3.4], [7.2, -0.8], [5.4, -2.2]], [-10, [5, 10.4], [14, 5.2], [13.6, -0.8], [10, -3]]],
    end: [0, [5.6, 12], [16, 6], [15.6, -0.8], [11.6, -3.4]],
    dress: (bow) => {
      const { b, hues, form, twin } = bow, k = twin ? 0.46 : 1, x = form.station(-8).w + 1.4 * k;
      const spike = body(b, [[-32, [x + 1.4 * k, 0.6], [x + 1.6 * k, 0.6], [x + 1.6 * k, 0.2], [x + 1.4 * k, 0.2]], [-14, [x - 1.6 * k, 5], [x + 2.6 * k, 4], [x + 3 * k, -0.8], [x - 1.6 * k, -1]], [2, [x - 1.6 * k, 6.4], [x + 3.4 * k, 5], [x + 3.4 * k, -1], [x - 1.6 * k, -1.4]]],
        (i, s) => (s === 0 ? (i ? hues.hull : hues.second) : s === 1 ? (i ? hues.deep : hues.secondDeep) : hues.low), hues.trim, COAL);
      edge(b, [spike[0][1], spike[1][1], spike[2][1]], 0.6, hues.trim);
      outline(bow, 1, SLOPE);
      seam(b, cell(bow.rows, 0, DECK), [0.3, 0, 0.94, 0.8], 0.28, hues.low, LIFT.line);
    },
  },
];

/** Dibuja la proa y devuelve las filas de su piel, para pintar encima. @param color el de cada plancha, contando desde la punta */
export function buildNose({ b, frame: form, hues, plan }: Works, color: Tint): Vec3[][] {
  const rows = form.nose.map(rowOf), { tip } = form, [front] = rows, middle = v(0, (tip.top + tip.bottom) / 2, tip.z);
  bentSkin(b, rows, color);
  // La punta, cerrada.
  b.both(middle, front[0], front[1], front[2], hues.low);
  b.both(middle, front[2], front[3], front[4], COAL);
  b.both(middle, front[4], front[5], front[5], COAL);
  NOSES[plan.nose].dress({ b, rows, hues, form, tip, twin: form.twin });
  return rows;
}
