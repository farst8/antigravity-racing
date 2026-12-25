import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang } from './decals';
import { body, cell, glazing, machinery, slab } from './forms';
import { drumNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.7, y: 11, z: 29, radius: 3.6 },
  { x: 4.7, y: 11, z: 29, radius: 3.6 },
];

/** Azul celeste con bandas blancas y el marco de la cabina amarillo. */
const PAINT: Paint = { hull: 0x188ed6, hullDeep: 0x0c5584, hullLight: 0xeef2f6, accent: 0xf6ea12 };

/**
 * Zapatero: el casco viaja en alto, como el insecto que patina en el agua, apoyado con dos puntales en dos flotadores muy
 * largos. Lleva una góndola de motor sobre el lomo y la cabina asomada al morro, en un marco amarillo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.74), gold = shade(accent, 0.86);

  // Flotadores.
  const float = body(b, [
    [-58, [16, -2.1], [16.2, -2.1], [16.4, -2.1], [16.5, -2.3], [16, -2.3], [16, -2.1]],
    [-50, [15.8, -2.3], [17.9, -0.9], [21.6, -0.9], [26, -2.3], [16, -2.3], [15.8, -2.3]],
    [-44, [15.6, -2.3], [18.6, -0.1], [23.2, -0.1], [26.2, -2.3], [16, -2.3], [15.6, -2.3]],
    [-14, [15.1, -2.3], [18.2, 0.8], [24, 0.8], [27.3, -2.3], [16, -2.3], [15.1, -2.3]],
    [18, [14.6, -2.3], [17.8, 1.8], [25.2, 1.8], [28.8, -2.3], [16, -2.3], [14.6, -2.3]],
    [27.8, [14.4, -2.3, -2.4], [17.6, 1.8, -0.2], [25.7, 1.8, 2], [29.2, -2.3, 2], [16, -2.3], [14.4, -2.3, -2.4]],
  ], (i, k) => (k > 2 ? hullDark : k === 1 ? (i % 2 ? hull : lit) : k === 0 ? low : hullDeep), undefined, hullDeep);
  patch(b, cell(float, 2, 1), [0.24, 0.14, 1, 0.86], hullLight, 0.14);
  patch(b, cell(float, 3, 1), [0, 0.14, 0.94, 0.86], hullLight, 0.14);
  mark(b, 'STRIDER', cell(float, 3, 1), [0.42, 0.5], v(0, 0, -1), 0.85, hullDeep);
  for (let i = 0; i < 5; i++) for (const k of [3, 2]) patch(b, cell(float, k, 2), [0.06 + i * 0.19, 0.04, 0.15 + i * 0.19, 0.96], dark, 0.16);
  b.lamp(22.6, -0.6, -47.4, 1.2, 0.5, 1.2, 0xffe6a0);
  slab(b, [v(13.2, 5.6, 5.8), v(13.2, 5.6, 15.6), v(17.9, 1.7, 18.2), v(17.9, 1.5, 9.4)], v(-0.6, -0.7, 0), [hull, hullDeep, hullLight]);
  b.beam(v(12.4, 5.2, 13.4), v(18.4, 1.6, 15.8), 0.8, 0.8, metalDark, metal);

  // Morro con la rejilla debajo y el marco amarillo de la cabina.
  const nose = body(b, [
    [-34, [0, 10.1], [3.1, 10], [3.4, 9.7], [5, 5.2, 2.5], [0, 5.2, 2.5]],
    [-27.6, [0, 12.1], [4.7, 12], [6.6, 11.3], [6.6, 5.2], [0, 5.2]],
    [-14.8, [0, 14.6], [6.7, 14.7], [10.2, 13.9], [10, 5.1], [0, 5.1]],
    [-7, [0, 17], [7.6, 17.1], [10.9, 16.9], [11.7, 5.2], [0, 5.2]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? (i % 2 ? hull : lit) : k ? gold : accent), 0x15161a);
  for (let i = 0; i < 3; i++) b.boxes(0, 9 - i * 1.3, -33.9 + i * 0.7, 7 + i, 0.6, 0.6, i % 2 ? hull : metalDark);
  patch(b, cell(nose, 0, 2), [0.3, 0.1, 0.96, 0.6], hullLight, 0.16);
  fang(b, cell(nose, 2, 2), [0.6, 0.98], [0.2, 0.02], 0.4, hullLight);
  patch(b, cell(nose, 1, 2), [0.82, 0.02, 1, 0.98], hullLight, 0.16);
  glazing(b, [
    [-27.6, [0, 12.5], [3, 12.5], [4.7, 12.2]], [-19.7, [0, 18.8], [3, 18.6], [5.7, 13.7]], [-14.8, [0, 20.3], [3, 20], [6.7, 14.9]], [-7, [0, 22.3], [3, 22.2], [7.6, 17.3]],
  ], { tint: 0x26409c, frame: 0x1c1d2a, posts: [1, 2] });
  b.both(v(3, 22.1, -6.9), v(7.6, 17.2, -6.9), v(10.9, 16.9, -6.9), v(7.4, 19.4, -6.9), gold);

  // Casco alto.
  const rows = body(b, [
    [-7, [0, 22.2], [3, 22.1], [7.4, 19.4], [10.9, 17], [11.8, 5.2], [0, 5.2]],
    [5.6, [0, 23.2], [5.8, 23], [10.4, 18.4], [13.4, 14.9], [13.3, 5.4], [0, 5.4]],
    [16, [0, 20.5], [6.4, 20.3], [9.8, 16.8], [13.6, 13.4], [13.3, 5.8], [0, 5.8]],
    [25.5, [0, 15.6], [6, 15.6], [9.1, 15.4], [13.4, 9.7], [12.4, 6.6], [0, 6.6]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? (i % 2 ? hull : hullDeep) : k === 0 ? hull : k === 1 ? lit : i % 2 ? shade(hull, 1.3) : hull), undefined, 0x202228);
  for (const [u0, u1] of [[0.36, 0.56], [0.7, 0.8]] as const) patch(b, cell(rows, 0, 0), [u0, 0, u1, 1], hullLight, 0.16);
  mark(b, '38', cell(rows, 0, 3), [0.56, 0.5], v(0, 0, -1), 2, hullLight);
  mark(b, 'STRIDER', cell(rows, 1, 3), [0.5, 0.36], v(0, 0, -1), 0.62, hullLight);
  patch(b, cell(rows, 1, 3), [0.08, 0.6, 0.92, 0.78], hullLight, 0.16);
  patch(b, cell(rows, 2, 3), [0.16, 0.06, 0.4, 0.94], hullLight, 0.16);
  patch(b, cell(rows, 2, 3), [0.52, 0.06, 0.9, 0.5], hullLight, 0.16);
  seam(b, cell(rows, 0, 2), [0.1, 0.14, 0.92, 0.86], 0.3, hullDeep);
  seam(b, cell(rows, 1, 2), [0.1, 0.14, 0.92, 0.86], 0.3, hullDeep);

  // Góndola del motor, con la toma delante y la salida de aire detrás.
  const pod = body(b, [
    [8, [0, 25.1], [4.9, 25], [6.6, 21]], [14.6, [0, 24.6], [5.5, 24.4], [7.4, 19.6]], [15, [0, 22.9], [5.8, 22.8], [7.6, 19.2]], [28.3, [0, 22.1], [6.3, 22], [8.6, 18.8]],
  ], (i, k) => (k ? (i % 2 ? hullDeep : hull) : i ? lit : hull));
  b.both(v(0, 25.1, 8), v(4.9, 25, 8), v(5.9, 22.9, 5.8), v(0, 23.1, 5.8), 0x121317);
  for (let i = 0; i < 6; i++) b.boxes(0.5 + i * 0.9, 24.1, 6.8, 0.35, 2, 2, metalDark);
  for (const k of [0, 1]) {
    patch(b, cell(pod, 0, k), [0.3, 0, 0.6, 1], hullLight, 0.16);
    for (const [u0, u1] of [[0.02, 0.14], [0.36, 0.56], [0.72, 0.82]] as const) patch(b, cell(pod, 2, k), [u0, 0, u1, 1], hullLight, 0.16);
  }
  mark(b, '38', cell(pod, 2, 0), [0.24, 0], v(-1, 0, 0), 0.7, hullLight, [1]);
  b.both(v(0, 22.1, 28.3), v(6.3, 22, 28.3), v(8.6, 18.8, 28.3), v(0, 18.8, 28.3), 0x121317);
  for (let i = 0; i < 3; i++) b.boxes(0, 21.4 - i * 1, 28.4, 12.6 + i * 1.4, 0.4, 0.6, i % 2 ? metal : hullDeep);
  b.both(v(0, 18.8, 28.3), v(8.6, 18.8, 28.3), v(9.1, 15.4, 25.6), v(0, 15.6, 25.6), hullDeep);
  b.both(v(8.6, 18.8, 28.3), v(7.6, 19.2, 15), v(9.5, 16.2, 20), v(9.1, 15.4, 25.6), hullDeep);
  b.lamp(7, 20.6, 28.6, 0.9, 1, 0.5, 0xff3a2a);

  machinery(b, [v(9.8, 7.4, 25.7), v(12.2, 7.4, 25.7), v(12.6, 9.8, 25.7), v(9.8, 13.6, 25.7)], 1, 3);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ZAPATERO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
