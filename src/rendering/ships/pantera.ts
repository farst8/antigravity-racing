import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { bolt, slats } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { darkNozzle, frame, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -13.4, y: 0.6, z: 41.4, radius: 2.8 },
  { x: 13.4, y: 0.6, z: 41.4, radius: 2.8 },
  { x: -4.5, y: 0.6, z: 41.4, radius: 2.8 },
  { x: 4.5, y: 0.6, z: 41.4, radius: 2.8 },
];

/** Azul casi negro con rayos amarillos. */
const PAINT: Paint = { hull: 0x20235e, hullDeep: 0x0f1030, hullLight: 0xe8eaf0, accent: 0xffee1c };

/**
 * Pantera: agazapada, con las garras delanteras y los cuartos traseros más anchos que el talle. Un rayo amarillo recorre cada
 * zarpa; detrás de la cabina, el lomo termina en una rejilla en cuesta con dos orejas blancas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.24), low = shade(hullDeep, 0.8);

  const front = body(b, [
    [-46.3, [0, -0.1], [7.4, -0.2], [7.6, -0.4], [7.4, -0.6], [0, -0.6]],
    [-31.8, [0, 4.6], [10.2, 4.3], [21.5, 1.7], [18.6, -2.9], [0, -2.9]],
    [-25.4, [0, 6.8], [10.6, 6.4], [22.1, 1.9], [19.4, -4], [0, -4]],
    [-13, [0, 10.6], [8.4, 10.3], [23.3, 2.3], [20.2, -4], [0, -4]],
    [-9.4, [0, 11], [12.2, 7.9], [23.7, 2.4], [20.4, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? low : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? lit : hull), hullDeep, 0x101116);
  mark(b, '42', cell(front, 0, 0), [0.68, 0], v(-1, 0, 0), 1.5, hullLight, [1]);
  bolt(b, cell(front, 0, 1), [0.5, 0.6], [0.94, 0.62], 1, 0.16, 0.1, accent);
  bolt(b, [front[1][1], front[4][1], front[4][2], front[1][2]], [0.02, 0.76], [0.94, 0.74], 3, 0.18, 0.09, accent);
  seam(b, cell(front, 2, 0), [0.1, 0.12, 0.92, 0.84], 0.32, hullDeep);
  seam(b, cell(front, 1, 0), [0.1, 0.12, 0.92, 0.84], 0.32, hullDeep);
  mark(b, 'PANTHER', cell(front, 2, 2), [0.5, 0.45], v(0, 0, -1), 0.62, hullLight);
  b.lamp(13.2, 0.8, -38.6, 1.6, 0.6, 1, 0xffe6a0);

  const waist = body(b, [
    [-9.4, [0, 11], [12.2, 7.9], [16.2, 4.7], [13.4, -0.2], [0, -0.2]], [13, [0, 11], [12.2, 8.7], [16.2, 4.8], [13.4, -0.2], [0, -0.2]],
  ], (_, k) => (k === 3 ? hullDark : k === 2 ? low : k ? hull : hullDeep));
  for (let i = 0; i < 4; i++) patch(b, cell(waist, 0, 1), [0.16 + i * 0.18, 0.24, 0.26 + i * 0.18, 0.8], dark, 0.2);
  b.beam(v(16, 1.4, -9), v(16, 1.4, 12.8), 1, 1, metal, metalDark);
  b.beam(v(15.4, 3, -9), v(15.4, 3, 12.8), 0.6, 0.6, metalDark, metalDark);

  glazing(b, [[-13, [0, 10.8], [8, 10.7], [8.4, 10.2]], [-9.4, [0, 11.6], [7.8, 11.4], [12, 8]], [3.5, [0, 13.8], [6.6, 13.6], [12.2, 8.5]]], { tint: 0x2a4aa0, frame: 0x14162a, posts: [1] });
  b.both(v(6.6, 13.6, 3.5), v(12.2, 8.5, 3.5), v(12.2, 8.8, 13), v(12.2, 8.8, 13), 0x1f3a86);
  frame(b, [v(6.6, 13.6, 3.5), v(12.2, 8.8, 13)], 0.5, 0x14162a);

  const roof = body(b, [
    [3.5, [0, 13.6], [6.5, 13.5], [6.7, 13.3]], [13, [0, 14], [6.3, 13.9], [12.2, 8.7]], [32.3, [0, 15], [5.7, 14.9], [12, 8.7]], [37.4, [0, 8.8], [6.6, 8.7], [12.2, 8.5]],
  ], (i, k) => (i === 2 ? (k ? hullDeep : 0x14151b) : k ? hullLight : i ? hull : lit));
  slats(b, cell(roof, 2, 0), [0.04, 0, 0.96, 0.96], 5, false, hullDeep);
  for (const [u0, u1] of [[0.02, 0.2], [0.42, 0.6]] as const) patch(b, cell(roof, 1, 1), [u0, 0, u1, 1], hull, 0.18);
  patch(b, cell(roof, 1, 1), [0.2, 0.62, 0.42, 1], hull, 0.18);
  mark(b, '42', cell(roof, 1, 0), [0.56, 0], v(-1, 0, 0), 1.5, hullLight, [1]);
  seam(b, cell(roof, 0, 0), [0.1, 0.1, 0.92, 0.84], 0.32, hullDeep);
  // Orejas.
  const ear: Panel = [v(9.2, 11.4, 26.4), v(9.2, 11.2, 37), v(15, 13.2, 37), v(14.7, 13.7, 34)];
  slab(b, ear, v(-0.3, -0.9, 0), [hullLight, hullDeep, hullLight]);
  slab(b, [v(11.8, 8.6, 27), v(11.8, 8.6, 37.2), v(14.8, 12.8, 37), v(14.4, 13, 34)], v(-0.8, 0.2, 0), [hull, hullDeep, hullLight]);

  const rear = body(b, [
    [13, [12.2, 8.7], [23.6, 4.9], [20.4, -4], [0, -4]], [26, [12.1, 8.7], [21.6, 4.9], [18.6, -4], [0, -4]], [38.8, [12.2, 8.5, -1.4], [19.4, 4.9], [16.4, -4, -0.4], [0, -4, -0.4]],
  ], (i, k) => (k === 2 ? hullDark : k ? (i ? hullDeep : low) : i ? hull : lit), 0x101116, 0x1c1e24);
  bolt(b, [rear[0][0], rear[2][0], rear[2][1], rear[0][1]], [0.02, 0.66], [0.94, 0.56], 3, 0.24, 0.12, accent);
  mark(b, '42', [rear[0][1], rear[2][1], rear[2][2], rear[0][2]], [0.5, 0.5], v(0, 0, -1), 1.75, hullLight);
  for (let i = 0; i < 4; i++) b.beam(v(15.4 - i * 0.2, 6 - i * 2.3, 12.9), v(22.6 - i * 0.8, 3.6 - i * 1.9, 12.9), 0.5, 0.6, metalDark, metal);
  b.lamp(23.4, 4.4, 14.6, 0.5, 0.7, 1.8, 0xffb03a);

  b.both(v(0, 8.7, 37.6), v(12.2, 8.5, 37.6), v(19.3, 4.8, 38.9), v(16.4, -4, 38.5), 0x1c1e24);
  b.both(v(0, 8.7, 37.6), v(16.4, -4, 38.5), v(0, -4, 38.5), v(0, -4, 38.5), 0x1c1e24);
  for (let i = 0; i < 2; i++) b.boxes(0, 6.4 + i * 1.2, 38.2, 27 - i * 5, 0.5, 0.6, i ? metal : metalDark);
  for (const x of [9]) b.boxes(x, 0.8, 38.8, 0.8, 8, 0.6, metalDark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const PANTERA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
