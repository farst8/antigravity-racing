import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { body, cell, glazing, machinery, patchThrough, slab, stripe } from './forms';
import type { Panel } from './parts';
import { darkNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -13.6, y: 5, z: 38.6, radius: 2.7 },
  { x: 13.6, y: 5, z: 38.6, radius: 2.7 },
  { x: -13.6, y: -0.9, z: 38.6, radius: 2.3 },
  { x: 13.6, y: -0.9, z: 38.6, radius: 2.3 },
];

/** Azul eléctrico de una sola pieza, collar de cobre y timones a franjas. */
const PAINT: Paint = { hull: 0x2433e2, hullDeep: 0x161d9c, hullLight: 0x6f7cf2, accent: 0xc8803e };
const STRIPE = 0xc9202b;

/**
 * Marlín: cuña azul de planchas rectas. Proa en punta de flecha con el capó negro y la cabina encima, dos hombros anchos con
 * la toma de aire delante, lomo que acaba en pico y dos timones finos en la punta de unas alas cortas y bajas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.72);

  const nose = body(b, [
    [-46.5, [0, 0.4], [3.8, 0.4], [5.4, 0], [5, -0.7], [0, -0.7]],
    [-41, [0, 3.7], [4.2, 3.6], [7.2, 2], [6.4, -1], [0, -1]],
    [-33, [0, 7.6], [5.6, 7], [9.8, 4.2], [8.4, -1.2], [0, -1.2]],
    [-24, [0, 9], [7.4, 8.4], [12.2, 5.6], [10.6, -0.5], [0, -0.6]],
    [-7, [0, 9.4], [9.2, 9.2], [13.6, 8.6], [12.6, 1], [0, 1]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? hullDeep : k === 0 ? 0x171a26 : i % 2 ? hull : lit), hullDeep);
  // Capó negro con el filo claro y dorsal en la punta.
  for (let i = 1; i < 4; i++) patch(b, cell(nose, i, 1), [0, 0.02, 1, 0.1], hullLight);
  mark(b, '62', cell(nose, 0, 0), [0.5, 0], v(-1, 0, 0), 0.9, white, [1]);
  seam(b, cell(nose, 3, 2), [0.4, 0.2, 0.92, 0.8], 0.3, hullLight);
  mark(b, '62', cell(nose, 3, 2), [0.66, 0.5], v(0, 0, -1), 0.8, accent);

  glazing(b, [
    [-32, [0, 8.8], [1.5, 8.8], [2.7, 8.2]],
    [-23, [0, 12.4], [2.3, 12.1], [5.8, 8.8]],
    [-14.5, [0, 15.2], [2.8, 14.9], [7.8, 9.4]],
    [-8, [0, 14.7], [4.6, 14.3], [8.9, 9.4]],
    [-1, [0, 14], [6, 13.6], [6.6, 13.4]],
  ], { tint: 0x3f86b8, frame: 0x20232e, posts: [2, 3] });

  // Hombros y lomo de una pieza, de la toma a la popa.
  const back = body(b, [
    [-8, [0, 13.4], [6.4, 12.9], [13.4, 10], [19.6, 8.8], [19.8, 5], [19.4, 1.2], [14, 1], [0, 1]],
    [-1.5, [0, 14.2], [6.2, 13.7], [14, 10.4], [19.8, 8.8], [21.6, 5], [21.2, 0.6], [14.6, -1.8], [0, -1.8]],
    [5, [0, 14.4], [5.4, 14], [14.8, 10.6], [19.8, 8.5], [23.4, 5], [23, 0.2], [15, -3.7], [0, -3.7]],
    [20, [0, 14.5], [3.8, 14.2], [14.4, 10], [19.4, 7.8], [22.6, 3.8], [21, -0.4], [15, -4], [0, -4]],
    [31, [0, 13.4], [5.6, 12], [14, 9.4], [18.8, 7], [20, 2], [19.4, -0.4], [15, -4], [0, -4]],
    [37.4, [0, 11.8], [8.4, 9.2], [14, 8.6], [18.2, 6], [18.6, 1.4], [18.4, -0.4], [14.6, -3.8], [0, -3.8]],
  ], (i, k) => (k === 0 ? (i > 2 ? lit : hull) : k === 1 ? (i > 2 ? hull : lit) : k === 2 ? hull : k === 3 ? (i % 2 ? hull : hullDeep) : k === 4 ? hullDeep : k === 5 ? low : hullDark), dark, 0x20242f);
  for (let k = 1; k < 5; k++) { stripe(b, back, k, 0, 1, accent, 0, 1); stripe(b, back, k, 0, 1, k % 2 ? hullLight : hull, 1, 2); }
  // Tomas de aire: caja negra con álabes.
  for (let i = 0; i < 5; i++) b.boxes(16.6, 2.2 + i * 1.4, -8.4, 5.2, 0.4, 1.4, i % 2 ? metalDark : metal);
  b.boxes(16.6, 9.1, -8.4, 6.4, 0.7, 2, hullLight);
  b.lamp(20.4, 5, -7.2, 0.6, 1, 1.2, 0xffc94a);

  // Pico de popa con su boca oscura.
  const peak = body(b, [
    [31, [0, 13.5], [5.6, 12.1], [9, 9.8], [6.8, 3], [0, 2.6]],
    [38, [0, 11.6], [3.6, 11], [7.4, 8], [4.6, 3.4], [0, 3]],
    [44.4, [0, 9.8], [1.7, 9.7], [3.2, 7.2], [1.8, 4.8], [0, 4.6]],
  ], (_, k) => (k === 0 ? lit : k === 1 ? hull : k === 2 ? hullDeep : low), undefined, dark);
  seam(b, cell(peak, 0, 0), [0.1, 0.12, 0.9, 0.84], 0.3, hullLight);
  b.lamp(0, 7.2, 44.5, 1.6, 1.4, 0.3, 0xff3a2a);

  // Rejillas, juntas y rótulo de los hombros.
  const deck = cell(back, 2, 2, 3, 3), aft = cell(back, 3, 2, 4, 3), roof = cell(back, 2, 1, 3, 2);
  seam(b, roof, [0.08, 0.1, 0.94, 0.88], 0.3, hullLight);
  for (let i = 0; i < 8; i++) patch(b, roof, [0.18 + i * 0.09, 0.5, 0.235 + i * 0.09, 0.8], dark, 0.2);
  seam(b, aft, [0.1, 0.12, 0.9, 0.88], 0.3, hullLight);
  patch(b, aft, [0.3, 0.3, 0.7, 0.7], hullDeep, 0.2);
  mark(b, 'MARLIN', deck, [0.52, 0.9], v(0, 0, -1), 0.95, white);
  mark(b, 'MARLIN', cell(back, 2, 3, 3, 4), [0.56, 0.5], v(0, 0, -1), 0.6, hullLight);

  // Alas cortas a ras de suelo y timones finos, que siguen por debajo hacia dentro.
  slab(b, [v(22, 0.4, 4), v(25.8, 0.2, 6.8), v(26.8, 0, 24), v(26.8, 0, 44.6), v(24.8, 0, 44.6), v(18, 0.2, 37.4)], v(0, -0.9, 0), [hull, hullDark, hullLight]);
  const fin: Panel = [v(26.4, 0, 14), v(26.6, 0, 44.8), v(27.3, 17, 44.8), v(27, 14.6, 20.4)];
  slab(b, [v(26, -0.2, 6.8), v(27, 14.4, 20.2), v(27.4, 18.6, 24.8), v(27.4, 20.5, 41.4), v(27.4, 16.8, 44.8), v(26, -0.2, 44.8)], v(-1.1, 0, 0), [hull, hullDeep, hullLight]);
  slab(b, [v(26, -0.2, 7.4), v(26, -0.2, 44.8), v(24.6, -4, 44.8), v(24.8, -4, 15)], v(-1, 0, 0), [hullDeep, low, hullLight]);
  const tail: Panel = [v(26.3, 0.4, 39.4), v(26.1, 0.4, 44.8), v(27.4, 16.8, 44.8), v(27.4, 20, 39.4)];
  for (let i = 0; i < 9; i++) patchThrough(b, tail, [0, i / 9, 1, (i + 1) / 9], i % 2 ? white : STRIPE, 1.1);
  for (let i = 0; i < 7; i++) patch(b, fin, [0.16 + i * 0.02, 0.16 + i * 0.1, 0.3 + i * 0.02, 0.2 + i * 0.1], hullLight, 0.18);
  mark(b, '62', fin, [0.58, 0.5], v(0, 0, -1), 1.5, white);
  patch(b, fin, [0.76, 0.1, 0.8, 0.3], metalDark, 0.24);

  // Popa: maquinaria, entre dos parejas de toberas apiladas.
  machinery(b, [v(0, -3.4, 37.6), v(9.6, -3.4, 37.6), v(9.6, 1.6, 37.6), v(0, 1.6, 37.6)], 4, 2);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARLIN: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
