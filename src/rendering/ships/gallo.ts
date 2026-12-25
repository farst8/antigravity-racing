import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing } from './forms';
import type { Panel } from './parts';
import { between, blend, darkNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -13.4, y: 0, z: 43.6, radius: 3 },
  { x: 13.4, y: 0, z: 43.6, radius: 3 },
  { x: -4.5, y: 0, z: 43.6, radius: 3 },
  { x: 4.5, y: 0, z: 43.6, radius: 3 },
];

/** Rojo vivo que se enciende en amarillo hacia el morro. */
const PAINT: Paint = { hull: 0xd21018, hullDeep: 0x7a080e, hullLight: 0xf6efec, accent: 0xffd21a };

/**
 * Gallo: morro ancho y plano que pasa del amarillo al rojo, cristal corrido de lado a lado y, encima, una cresta alta entre dos
 * tomas de aire. La popa baja en un foso con rejilla hasta cuatro reactores en fila.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.72), flame = (t: number): number => blend(accent, hull, t);

  const heat = [0, 0.04, 0.2, 0.42, 0.64, 0.84, 1, 1];
  const rows = body(b, [
    [-40.4, [0, -0.8], [9.4, -0.8], [9.7, -0.9], [9.7, -1.1], [0, -1.1]],
    [-36.8, [0, 0.8], [10.6, 0.9], [16.7, 1], [17.6, -2.8], [0, -2.9]],
    [-34.6, [0, 1.6], [11.6, 1.6], [17.3, 1.4], [18.6, -4], [0, -4]],
    [-29, [0, 3.5], [13, 3.4], [18.4, 2.3], [20, -4], [0, -4]],
    [-23.4, [0, 5.3], [14.4, 5.2], [19.4, 3.2], [21.4, -4], [0, -4]],
    [-17.9, [0, 7.1], [15.6, 7], [20.4, 4.2], [22.7, -4], [0, -4]],
    [1.9, [0, 11.4], [13, 10.9], [21.6, 4.8], [23.7, -4], [0, -4]],
    [21.7, [0, 11.2], [12.8, 10.8], [21, 4.8], [22.8, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : shade(flame(heat[i]), k === 0 ? 1.06 : k === 1 ? 0.96 : 0.8)), 0x17181c);
  // Faros en las esquinas rojas del morro.
  b.both(v(9.8, -0.9, -40.5), v(16.9, 0.9, -36.9), v(18.8, -4, -34.7), v(9.8, -1.2, -40.4), hullDeep);
  b.lamp(15.2, -1.2, -37.6, 2, 1.6, 0.8, 0xfff2c8);
  mark(b, '55', cell(rows, 4, 0), [0.42, 0], v(-1, 0, 0), 1, hullDeep, [1]);
  mark(b, '55', [rows[6][2], rows[7][2], rows[7][3], rows[6][3]], [0.5, 0.52], v(0, 0, -1), 1.75, hullLight);
  mark(b, 'ROOSTER', [rows[5][2], rows[6][2], rows[6][3], rows[5][3]], [0.56, 0.55], v(0, 0, -1), 0.85, hullLight);
  for (const i of [2, 3, 4]) seam(b, cell(rows, i, 0), [0.12, 0.08, 0.9, 0.9], 0.26, shade(flame(heat[i]), 0.7));

  glazing(b, [[-17.9, [0, 7.4], [9, 7.4], [15.6, 7.1]], [-8, [0, 9.8], [12.6, 9.4], [18.6, 6.2]], [1.9, [0, 12], [13, 11.2], [21.6, 5.1]]], { tint: 0x26409c, frame: 0x201a22, posts: [1] });
  for (const x of [5.6]) b.beam(v(x, 7.6, -17.8), v(x, 12, 1.8), 0.5, 0.4, 0x201a22, 0x201a22);

  // Tomas de aire a los lados de la cresta.
  const scoop = body(b, [
    [2.1, [12.8, 10.9], [16.6, 11.7], [21.8, 7.9], [21.6, 4.7]], [21.7, [12.8, 10.8], [17.6, 14.2], [22.6, 10.6], [21, 4.8]],
  ], (_, k) => (k === 2 ? hullDeep : k ? hull : lit));
  for (const [row, z] of [[scoop[0], 2], [scoop[1], 21.8]] as const) {
    b.both(row[0], row[1], row[2], row[3], 0x121317);
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4, p = between(row[0], row[3], t), q = between(row[1], row[2], t);
      b.beam(v(p.x, p.y, z), v(q.x, q.y, z), 0.5, 0.6, z > 9 ? hullDeep : metalDark, z > 9 ? hull : metal);
    }
  }
  for (const k of [0, 1]) for (const [u0, u1] of [[0.16, 0.34], [0.6, 0.86]] as const) patch(b, cell(scoop, 0, k), [u0, 0, u1, 1], hullLight, 0.16);
  patch(b, cell(scoop, 0, 0), [0.34, 0.6, 0.6, 1], hullLight, 0.16);

  // Cresta: base ancha y copete echado hacia delante, con el frente en rejilla.
  const crest = [[v(4.9, 11.3, 2.1), v(2.9, 16.6, 3.9), v(2, 22.6, 1.9)], [v(4.8, 11.1, 21.5), v(2.9, 16.8, 17.4), v(2, 22.6, 9.6)]] as const;
  for (const i of [0, 1]) {
    b.both(crest[0][i], crest[1][i], crest[1][i + 1], crest[0][i + 1], i ? lit : hull);
    b.both(v(0, crest[0][i].y, crest[0][i].z), crest[0][i], crest[0][i + 1], v(0, crest[0][i + 1].y, crest[0][i + 1].z), i ? 0x15161a : hullLight);
    b.both(v(0, crest[1][i].y, crest[1][i].z), crest[1][i], crest[1][i + 1], v(0, crest[1][i + 1].y, crest[1][i + 1].z), i ? hull : hullDeep);
  }
  b.both(v(0, 22.6, 1.9), crest[0][2], crest[1][2], v(0, 22.6, 9.6), lit);
  for (let i = 0; i < 3; i++) b.boxes(0, 18 + i * 1.6, 3.2 - i * 0.5, 5 - i * 0.5, 0.7, 0.6, hull);
  const side: Panel = [crest[0][0], crest[1][0], crest[1][1], crest[0][1]];
  mark(b, '55', side, [0.46, 0.5], v(0, 0, -1), 1.05, hullLight);
  b.lamp(0, 21.6, 10, 2.4, 1, 0.5, 0xff3a2a, false);

  // Foso de popa con rejilla entre dos lomos.
  const pit = body(b, [
    [22, [0, 6.3], [11, 6.2], [12.9, 10.6], [19.2, 4.8], [22.7, -4], [0, -4]], [41.2, [0, 6], [10.9, 5.9], [11.1, 6], [17.8, 1.9], [19.1, -4], [0, -4]],
  ], (_, k) => (k === 4 ? hullDark : k === 3 ? hullDeep : k === 2 ? hullLight : k ? low : hull), undefined, 0x202228);
  b.both(v(0, 11.2, 21.9), v(12.9, 10.7, 21.9), v(11, 6.2, 21.9), v(0, 6.3, 21.9), hullDeep);
  b.boxes(0, 9.2, 22, 22, 0.6, 0.5, hullLight);
  slats(b, cell(pit, 0, 0), [0.18, 0, 0.96, 0.58], 6, false, hullDeep);
  for (const [u0, w0, u1, w1] of [[0.12, 0, 0.3, 0.6], [0.3, 0, 0.62, 0.24], [0.74, 0.3, 0.86, 1]] as const) patch(b, cell(pit, 0, 2), [u0, w0, u1, w1], hull, 0.18);
  patch(b, cell(pit, 0, 3), [0.06, 0, 0.62, 0.5], hullLight, 0.18);
  patch(b, cell(pit, 0, 3), [0.74, 0, 0.9, 1], hullLight, 0.18);

  for (let i = 0; i < 2; i++) b.boxes(0, 4 + i * 1, 41.4, 25 - i * 4, 0.4, 0.6, i ? metal : metalDark);
  b.boxes(9, 0, 41.4, 0.8, 7, 0.6, dark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GALLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
