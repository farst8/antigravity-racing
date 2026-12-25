import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang, slats } from './decals';
import { body, cell, glazing } from './forms';
import { blend, drumNozzle, frame, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Un reactor grande, en el centro de la popa. */
const NOZZLES: readonly Nozzle[] = [{ x: 0, y: 10.4, z: 41, radius: 4.8 }];

/** Verde petróleo con pinceladas blancas y testigos amarillos. */
const PAINT: Paint = { hull: 0x127a78, hullDeep: 0x0a4648, hullLight: 0xeef2f2, accent: 0xf0e61a };

/**
 * Martín pescador: un casco facetado de pico largo que vuela entre dos paredes altas y delgadas, tan largas como él. Las
 * paredes suben en cuña y acaban a popa en tres testigos amarillos cada una.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.2), low = shade(hullDeep, 0.76), pale = shade(hullLight, 0.86);

  const rows = body(b, [
    [-52, [0, 2.7], [2.7, 2.6], [2.8, 2.5], [2.9, 2.4], [3, 2.2], [0, 2.2]],
    [-45, [0, 4.9], [3.1, 4.8], [5, 1.8], [6.2, 0], [6.7, -1], [0, -1]],
    [-24, [0, 11.2], [3.6, 11.1], [6.9, 5], [8.6, 1.6], [9.8, -1], [0, -1]],
    [-9, [0, 11.6], [7.2, 10], [9, 6.4], [11, 2], [12, -1], [0, -1]],
    [0.4, [0, 19.1], [5.2, 19], [9.2, 13.4], [12.4, 4.5], [13.6, -0.9], [0, -0.9]],
    [15.6, [0, 20.6], [6.9, 20.4], [13.2, 12.6], [19.8, 4.4], [19.7, -0.3], [0, -0.3]],
    [27.5, [0, 20], [6, 19.9], [12.6, 12.2], [19.8, 4.3], [19.7, -0.2], [0, -0.2]],
    [32, [0, 19.6], [5.7, 19.5], [10, 14.4], [13.9, 8], [13, 0], [0, 0]],
    [37.5, [0, 19.1], [5.3, 19], [8.5, 15], [11.3, 10.8], [6, 0.6], [0, 0.6]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? low : k === 2 ? (i % 2 ? hullDeep : hull) : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? lit : hull), low, 0x1c1e24);
  slats(b, cell(rows, 1, 0), [0.1, 0, 0.96, 0.5], 4, false, low);
  mark(b, '13', cell(rows, 0, 0), [0.56, 0], v(-1, 0, 0), 0.56, hullLight, [1]);
  for (const [i, u0, u1] of [[2, 0.62, 0.96], [4, 0.36, 0.6], [6, 0.3, 0.8]] as const) for (const k of [1, 2]) patch(b, cell(rows, i, k), [u0, 0.04, u1, 1], k > 1 ? pale : hullLight, 0.16);
  fang(b, cell(rows, 5, 1), [0.3, 0.02], [0.74, 0.96], 0.5, hullLight);
  fang(b, cell(rows, 5, 2), [0.74, 0.02], [0.4, 0.96], 0.5, pale);
  patch(b, cell(rows, 4, 0), [0.38, 0, 0.6, 1], hullLight, 0.16);
  seam(b, cell(rows, 5, 0), [0.1, 0.12, 0.92, 0.84], 0.32, hullDeep);
  seam(b, cell(rows, 7, 0), [0.12, 0.12, 0.88, 0.84], 0.28, hullDeep);
  for (const k of [1, 2]) seam(b, cell(rows, 1, k), [0.1, 0.12, 0.92, 0.86], 0.28, hullDeep);
  b.lamp(4.8, 1.8, -46, 0.6, 0.5, 1.4, 0xffe6a0);

  glazing(b, [
    [-24, [0, 11.5], [2, 11.5], [3.7, 11.1]], [-14.8, [0, 15.6], [3, 15.2], [6, 10.7]], [-9, [0, 17], [3.8, 16.5], [7.4, 10.2]], [0.4, [0, 19.6], [5.1, 19.4], [9.3, 13.5]],
  ], { tint: 0x103a5e, frame: 0x101c20, posts: [1, 2] });

  // Paredes laterales.
  const wall = body(b, [
    [-45, [19.7, -4], [19.7, 2.3], [21.5, 2.3], [21.5, -4], [19.7, -4]],
    [-14, [19.7, -4], [19.7, 8.2], [22.9, 8.2], [22.9, -4], [19.7, -4]],
    [17.4, [19.7, -4], [19.7, 14], [24.3, 14], [24.3, -4], [19.7, -4]],
    [43, [19.7, -4], [19.7, 14], [25.4, 14], [25.4, -4], [19.7, -4]],
  ], (i, k) => (k === 1 ? lit : k === 3 ? hullDark : k === 0 ? hullDeep : i % 2 ? shade(hull, 0.86) : hull), dark, hullDeep);
  for (const [i, u0, u1] of [[0, 0.1, 0.18], [0, 0.4, 0.5], [0, 0.64, 0.74]] as const) for (const k of [1, 2]) patch(b, cell(wall, i, k), [u0, 0, u1, 1], blend(hull, accent, 0.45), 0.14);
  seam(b, cell(wall, 1, 2), [0.06, 0.1, 0.94, 0.9], 0.34, hullDeep);
  mark(b, 'KINGFISHER', cell(wall, 1, 2), [0.5, 0.62], v(0, 0, -1), 1, hullLight);
  mark(b, '13', cell(wall, 2, 2), [0.5, 0.5], v(0, 0, -1), 2.3, hullLight);
  patch(b, cell(wall, 2, 2), [0.86, 0.06, 0.96, 0.94], hullLight, 0.14);
  patch(b, cell(wall, 2, 1), [0.3, 0, 0.7, 1], hullLight, 0.14);
  for (const y of [-1.4, 5, 11.5]) b.lamp(22.6, y, 43.1, 2.4, 2.4, 0.5, accent);
  for (const z of [16, 25]) b.beam(v(18.6, 2.6, z), v(20, 2.6, z), 3, 2.4, metalDark, metal);

  // Embocadura hexagonal del reactor.
  const hex = [v(0, 16.4, 38), v(3.5, 16.3, 38), v(7.4, 10.4, 38), v(3.6, 4.4, 38), v(0, 4.4, 38)];
  b.both(hex[0], hex[1], hex[2], v(0, 10.4, 38), 0x24262c);
  b.both(v(0, 10.4, 38), hex[2], hex[3], hex[4], 0x24262c);
  frame(b, hex, 0.8, hullLight);
  b.lamp(8.6, 13.4, 37.6, 0.8, 0.8, 0.6, 0xff3a2a);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARTIN_PESCADOR: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
