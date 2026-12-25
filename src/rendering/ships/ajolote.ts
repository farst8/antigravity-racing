import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, machinery, patchThrough, slab } from './forms';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -5.8, y: 2, z: 36.6, radius: 3.9 },
  { x: 5.8, y: 2, z: 36.6, radius: 3.9 },
];

/** Verde agua con el lomo rojo y ribetes en la popa. */
const PAINT: Paint = { hull: 0x35ada4, hullDeep: 0x1f6f6c, hullLight: 0xdcf0ec, accent: 0xe0222e };

/**
 * Ajolote: casco ancho de aletas facetadas, con un caparazón rojo en punta sobre el lomo y la cabina en la frente. La popa se
 * abre en dos colas y, entre ellas, un arco echado hacia atrás se levanta sobre los dos reactores.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.14), low = shade(hullDeep, 0.74), wine = shade(accent, 0.7);

  const hump = body(b, [
    [-46.4, [0, 3.8], [3.5, 3.6], [3.7, 3.3]],
    [-42.6, [0, 8.6], [3, 8.4], [6.4, 4]],
    [-33, [0, 14.2], [4.2, 14], [13.4, 5.8]],
    [-30, [0, 15.9], [4.7, 15.6], [14.8, 6.4]],
    [-18, [0, 17.2], [6.9, 17], [17.8, 8]],
    [-14, [0, 17.4], [7.2, 17.2], [17.9, 8.2]],
    [9.6, [0, 16.1], [7.6, 15.9], [18, 9.3]],
    [22, [0, 11.9], [8.9, 11.7], [17.2, 7.6]],
    [34, [0, 8.4], [10.8, 8.1], [17.6, 5.6]],
  ], (i, k) => (i < 5 ? (k ? (i % 2 ? accent : shade(accent, 0.86)) : i % 2 ? shade(accent, 1.12) : accent) : i === 5 ? (k ? hull : accent) : k ? hullDeep : i % 2 ? hull : lit));
  // El caparazón rojo se cierra en punta contra el lomo verde.
  const red = (p: Vec3): Vec3 => v(p.x + 0.12, p.y + 0.16, p.z);
  b.both(red(hump[5][1]), red(hump[6][1]), red(hump[5][2]), red(hump[5][2]), shade(accent, 0.9));
  frame(b, [red(hump[1][2]), red(hump[3][2]), red(hump[5][2]), red(hump[6][1])], 0.6, wine);
  b.beam(v(-7.7, 16.2, 9.7), v(7.7, 16.2, 9.7), 0.6, 0.6, wine, wine, false);
  seam(b, cell(hump, 5, 0), [0.1, 0.12, 0.6, 0.8], 0.3, wine);

  // Aletas: costado casi a plomo y borde alto.
  const fin = body(b, [
    [-46.4, [3.6, 3.4], [3.7, 3.3], [3.5, 2.9], [0, 2.9]],
    [-30, [14.6, 6.4], [17, 5.4], [14.6, -3.2], [0, -3.4]],
    [-21, [17.2, 7.8], [25.4, 6.8], [26.8, -3.9], [0, -4]],
    [-8, [17.9, 8.6], [26.6, 8], [28, -3.9], [0, -4]],
    [5.6, [18, 9.3], [27.8, 9.4], [29.1, -3.9], [0, -4]],
    [20, [17.4, 7.7], [26.4, 7], [27.4, -3.9], [0, -4]],
    [34, [17.6, 5.6], [24.8, 4.5], [25.6, -3.9], [0, -4]],
  ], (i, k) => (k === 2 ? hullDark : k === 1 ? (i === 0 ? hullDeep : i % 2 ? hullDeep : shade(hullDeep, 1.16)) : i % 2 ? hull : lit), low);
  body(b, [
    [34, [10.9, 8.1], [17.6, 5.6], [24.8, 4.5], [25.6, -3.9], [11, -4], [10.9, 8.1]],
    [43.6, [22.2, 3], [22.6, 2.9], [23.8, 2.6], [24.1, -3.9], [22.4, -4], [22.2, 3]],
  ], (_, k) => (k === 4 ? 0x1f2126 : k === 3 ? hullDark : k === 2 ? hullDeep : k ? hull : lit), undefined, 0x1f2126);
  // Franjas blancas del lomo, ribetes rojos de popa, rejillas y dorsal.
  for (const z of [-4, 1]) {
    patch(b, cell(hump, 5, 1), [(z + 14) / 23.6, 0.6, (z + 16.5) / 23.6, 1], hullLight, 0.2);
    patch(b, cell(fin, 3, 0), [(z + 8) / 13.6, 0, (z + 10.5) / 13.6, 1], hullLight, 0.2);
  }
  for (const [u0, u1] of [[0.24, 0.44], [0.52, 0.62], [0.7, 0.8]] as const) {
    patch(b, cell(hump, 7, 1), [u0, 0, u1, 1], accent, 0.2);
    for (const k of [0, 1]) patch(b, cell(fin, 5, k), [u0, 0, u1, 1], accent, 0.2);
  }
  for (const i of [6, 7]) slats(b, cell(hump, i, 0), [0.26, 0, 0.84, 0.66], 6, true, hull);
  patch(b, cell(fin, 1, 0), [0.2, 0, 0.62, 1], hullLight, 0.18);
  for (const [w0, w1] of [[0.02, 0.24], [0.34, 0.52], [0.62, 0.78]] as const) patch(b, cell(fin, 0, 2), [0.5, w0, 0.98, w1], dark, 0.2);
  mark(b, '41', cell(fin, 3, 1), [0.5, 0.52], v(0, 0, -1), 1.7, hullLight);
  mark(b, 'AXOLOTL', cell(fin, 4, 1), [0.5, 0.5], v(0, 0, -1), 0.72, hullLight);
  for (const i of [2, 4]) seam(b, cell(fin, i, 0), [0.08, 0.14, 0.92, 0.86], 0.3, hullDeep);
  b.lamp(28.4, 9.2, 4.6, 0.6, 0.6, 1.6, 0xffd070);

  // Cabina en la frente: luna y dos cristales en ala.
  const lens = (p: Vec3, k = 0.3): Vec3 => v(p.x + k * 0.5, p.y + k, p.z - k * 0.3), [a, c] = [lens(hump[1][1]), lens(hump[3][1])], [d, e] = [v(9.4, 9.7, -33), v(10.6, 14.4, -20.4)];
  b.both(v(0, 9, -42.8), v(0, 16.2, -30), c, a, 0x2c4290);
  b.both(v(0, 12.6, -36.4), v(0, 16.2, -30), c, between(a, c, 0.5), 0x3a56a6);
  b.both(a, c, e, d, 0x1c2a62);
  frame(b, [v(0, 9, -42.8), a, d, e, c, v(0, 16.2, -30)], 0.7, 0x26282f);
  frame(b, [a, c], 0.5, 0x26282f);

  // Arco sobre los motores: dos patas inclinadas y el travesaño.
  const leg: Panel = [v(9.6, 11.4, 22), v(11, 8, 34.6), v(8, 21.3, 45.6), v(8, 22, 37)];
  slab(b, leg, v(-0.9, -0.2, 0), [hull, hullDeep, hullLight]);
  for (const u of [0.3, 0.56]) patchThrough(b, leg, [u, 0, u + 0.14, 1], accent, 0.9);
  const bar: Panel = [v(0, 22.2, 37), v(0, 21.5, 45.6), v(8, 21.5, 45.6), v(8, 22.2, 37)];
  slab(b, bar, v(0, -0.8, 0), [hull, hullDeep, hullLight]);
  for (const u of [0.3, 0.56]) patch(b, bar, [u, 0, u + 0.14, 1], accent, 0.18);
  b.lamp(0, 21.4, 45.8, 5, 0.7, 0.5, 0xff3a2a);

  // Popa negra a lo ancho, con maquinaria a los lados.
  b.both(v(0, 8.4, 34), v(10.8, 8.1, 34), v(11, -4, 34), v(0, -4, 34), 0x202228);
  slats(b, [v(0, 7.6, 34.2), v(9.8, 7.4, 34.2), v(9.8, 6.2, 34.2), v(0, 6.2, 34.2)], [0, 0, 1, 1], 5, false, metalDark);
  machinery(b, [v(12, -3, 35), v(21.4, -3, 43), v(21.4, 2, 43), v(12, 5.4, 35)], 3, 1);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const AJOLOTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
