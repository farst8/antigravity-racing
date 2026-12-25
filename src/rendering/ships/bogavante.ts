import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing } from './forms';
import { drumNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Tres bocas en columna, en el centro de la popa. */
const NOZZLES: readonly Nozzle[] = [
  { x: 0, y: 20.4, z: 38, radius: 3.2 },
  { x: 0, y: 1.4, z: 39.4, radius: 3.2 },
  { x: 0, y: 11, z: 38.7, radius: 3.2 },
];

/** Verde militar a bandas, con galones amarillos en las puntas. */
const PAINT: Paint = { hull: 0x4c6b10, hullDeep: 0x2c420a, hullLight: 0x7c9a2c, accent: 0xf4ae1c };

/**
 * Bogavante: casco afilado con la proa partida en dos pinzas, cabina en gota a media altura y un bloque de motores que sube como
 * una torre hasta la popa. Dos alas en delta sujetan por fuera dos brazos largos, altos por detrás y en punta por delante.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.72);

  // Pinzas y costados, hasta el arranque de las alas.
  const claw = body(b, [
    [-50.2, [3, 0.9], [4.4, 0.8], [5.1, -0.4], [5, -4], [3, -4], [3, 0.9]],
    [-40, [2.9, 3], [5, 2.4], [7.3, 0.6], [6.5, -4], [2.8, -4], [2.9, 3]],
    [-29.4, [2.6, 5.3], [5.8, 4.2], [8.6, 2.4], [7.8, -4], [2.6, -4], [2.6, 5.3]],
    [-18, [4.8, 6.9], [7.4, 5.6], [9.8, 3.8], [8.7, -4], [0, -4], [4.8, 6.9]],
    [-7.4, [7, 8.6], [9, 7.6], [10.8, 5.6], [9.5, -4], [0, -4], [7, 8.6]],
    [3, [8.9, 9.2], [10.6, 8.2], [14.6, 4.4], [9.8, -4], [0, -4], [8.9, 9.2]],
  ], (i, k) => (k === 3 ? hullDark : k === 4 ? hullDeep : k === 2 ? (i % 2 ? hullDeep : low) : i % 2 ? hull : lit), 0x1c2410);
  for (let i = 0; i < 5; i++) for (const k of [0, 1, 2]) patch(b, cell(claw, i, k), [0.2, 0, 0.42, 1], k === 2 ? hull : hullLight, 0.16);
  for (const u of [0.5, 0.7]) for (const k of [0, 1, 2]) patch(b, cell(claw, 0, k), [u, 0, u + 0.1, 1], accent, 0.24);
  for (let i = 0; i < 4; i++) b.boxes(4, -3.2 + i * 1.1, -50.3, 1.5, 0.6, 0.5, i % 2 ? metalDark : dark);
  // Entre las pinzas, una boca de láminas bajo el cristal.
  b.quad(v(-2.6, 5.2, -29.2), v(-2.6, -4, -29.2), v(2.6, -4, -29.2), v(2.6, 5.2, -29.2), dark);
  for (let i = 0; i < 5; i++) b.boxes(0, -2.6 + i * 1.7, -29.6, 4.4, 0.8, 1, i % 2 ? metalDark : metal);

  glazing(b, [
    [-29.4, [0, 5.5], [2.2, 5.4], [2.6, 5.2]],
    [-20, [0, 9.8], [2.6, 9.5], [4.6, 6.8]],
    [-10.6, [0, 14], [3, 13.6], [6.4, 8.2]],
    [-5, [0, 14.8], [3.6, 14.4], [7.4, 8.9]],
    [3, [0, 16], [4.2, 15.6], [4.6, 15.2]],
  ], { tint: 0x2c4a66, frame: 0x22261a, posts: [1, 2, 3] });

  // Torre de motores.
  const tower = body(b, [
    [-5, [7.3, 8.9], [7.4, 8.9], [7.6, 8.8], [8, 8.4]],
    [3, [0, 16.1], [4.3, 15.7], [7, 12], [8.9, 9.2]],
    [15, [0, 20.9], [4.5, 20.5], [7.2, 14], [8.9, 9.6]],
    [27, [0, 23.2], [4.4, 22.9], [7, 15], [8.6, 9.4]],
    [36.2, [0, 25.2], [4.3, 24.9], [6.8, 15], [8, 8]],
  ], (i, k) => (i === 0 ? hull : k === 0 ? (i % 2 ? hullLight : lit) : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? hullDeep : hull));
  for (let i = 1; i < 4; i++) patch(b, cell(tower, i, 0), [0.36, 0, 0.6, 1], hullDeep, 0.16);
  for (const u of [0.72, 0.84]) for (const k of [0, 1]) patch(b, cell(tower, 3, k), [u, 0, u + 0.06, 1], accent, 0.24);
  mark(b, '77', cell(tower, 2, 1, 4, 2), [0.46, 0.42], v(0, 0, -1), 1.5, white);
  seam(b, cell(tower, 1, 1), [0.14, 0.14, 0.9, 0.84], 0.3, hullDeep);
  const stern = body(b, [[36.2, [0, 25.2], [4.3, 24.9]], [37.2, [0, 8], [8, 8]], [38.2, [0, -4], [5.2, -4]]], () => 0x25272d);
  for (const [i, w] of [[0, 0.5], [1, 0.6]] as const) for (const u of [0.12, 0.9]) patch(b, cell(stern, i, 0), [u - 0.04, 0.1, u + 0.02, 0.1 + w], metalDark, 0.24);

  // Alas en delta, gruesas en la raíz y con filo en la punta.
  const wing = body(b, [
    [3, [8.9, 9.2], [14.6, 4.4], [14.6, 3.9], [12, 0], [9.8, -4]],
    [16.4, [8.9, 9.6], [19.7, 3.5], [19.7, 2.7], [14.4, -0.2], [9.8, -4]],
    [31.8, [8.4, 8.8], [19.7, 2.9], [19.7, 2.3], [13.8, 0.4], [8.4, -3]],
    [37.4, [8, 7.9], [8.6, 7], [8.5, 6], [6.8, 1], [5.4, -4]],
  ], (i, k) => (k === 0 ? (i === 1 ? hull : i ? hullDeep : lit) : k === 1 ? hullLight : k === 2 ? hullDeep : low));
  for (const w of [0.2, 0.5]) patch(b, cell(wing, 1, 0), [0, w, 1, w + 0.12], hullLight, 0.18);
  seam(b, cell(wing, 1, 0), [0.1, 0.68, 0.9, 0.94], 0.3, hullDeep);

  // Brazos: filo delante, hombro alto detrás y una rampa de láminas hasta la punta de popa.
  const arm = body(b, [
    [-20.6, [19.6, 1.6], [21.3, 1.4], [21.5, 0], [21, -4], [19.6, -4], [19.6, 1.6]],
    [0, [19.6, 5.8], [22.8, 5.5], [23, 1.4], [22.4, -4], [19.6, -4], [19.6, 5.8]],
    [19, [19.6, 9.4], [24.4, 9.1], [24.6, 2.8], [23.7, -4], [19.6, -4], [19.6, 9.4]],
    [27, [19.6, 14.2], [25.4, 14.1], [25.5, 2.8], [24.6, -1.6], [19.6, -1.6], [19.6, 14.2]],
    [39.8, [19.6, 2.9], [25.4, 2.8], [25.5, 2.6], [25.3, 2.4], [19.6, 2.4], [19.6, 2.9]],
  ], (i, k) => (k === 0 ? (i === 3 ? 0x1c1e22 : i % 2 ? hullLight : lit) : k === 1 ? (i % 2 ? hull : lit) : k === 2 ? hullDeep : k === 3 ? low : hullDeep), 0x1c2410);
  slats(b, cell(arm, 3, 0), [0.06, 0.08, 0.96, 0.92], 5, false, hull);
  for (let i = 0; i < 3; i++) for (const k of [0, 1]) patch(b, cell(arm, i, k), [0.3, 0, 0.5, 1], hullDeep, 0.16);
  for (const u of [0.12, 0.26]) for (const k of [0, 1, 2]) patch(b, cell(arm, 0, k), [u, 0, u + 0.07, 1], accent, 0.24);
  for (let i = 0; i < 3; i++) b.boxes(20.4, -2.8 + i * 1.5, -20.7, 1.2, 0.7, 0.5, dark);
  mark(b, '77', cell(arm, 3, 1), [0.16, 0.34], v(0, 0, -1), 0.8, white);
  b.lamp(22.5, 14.6, 26.8, 3, 0.6, 0.8, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BOGAVANTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
