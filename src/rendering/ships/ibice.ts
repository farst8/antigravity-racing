import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, machinery, patchThrough, ribs, slab } from './forms';
import type { Panel } from './parts';
import { drumNozzle, mark, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Un solo reactor, grande y alto, a popa del lomo. */
const NOZZLES: readonly Nozzle[] = [{ x: 0, y: 15.9, z: 38, radius: 4.4 }];

/** Amarillo de obra con bandas de óxido. */
const PAINT: Paint = { hull: 0xdcc81e, hullDeep: 0x9c8a12, hullLight: 0xf4e678, accent: 0xb0301e };

/**
 * Íbice: la cabina ocupa todo el morro, en gota y muy tendida. A los lados se abren dos cascos anchos de chapa acanalada, como
 * costillas, que se estrechan hacia atrás hasta acabar en punta bajo un cuerno. El reactor va en alto, dentro de una torre.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.1), low = shade(hullDeep, 0.66);

  const sides = body(b, [
    [-40.2, [3.2, 5], [3.3, 4.9], [3.2, 4.7], [0, 4.6]],
    [-30.4, [4.9, 6.9], [7, 3], [8.9, -2.2], [0, -2.4]],
    [-23, [6.3, 8.2], [8.8, 3.6], [9.8, -3.4], [0, -3.6]],
    [-16, [7.7, 9.7], [10.2, 6.5], [10.3, -4], [0, -4]],
    [-8.4, [4.2, 15.6], [9.8, 7], [9.8, -4], [0, -4]],
    [12, [5.4, 16.2], [9, 7.8], [9, -4], [0, -4]],
    [27, [6.4, 14.4], [8.5, 8.2], [8.5, -4], [0, -4]],
  ], (i, k) => (k === 2 ? hullDark : k === 1 ? (i < 3 ? hull : hullDeep) : i < 3 ? lit : i % 2 ? lit : hull), hullDeep);
  // Papada: la chapa de proa, inclinada, con sus láminas.
  const chin: Panel = [v(0, 4.6, -40.4), v(0, -2.6, -30.6), v(8.7, -2.4, -30.6), v(3, 4.6, -40.4)];
  slats(b, chin, [0.1, 0.02, 0.96, 0.96], 6, false, 0x4a4636);
  for (const u of [0.34, 0.68]) patch(b, cell(sides, 1, 0, 2, 2), [u - 0.1, 0.02, u + 0.08, 0.98], accent, 0.22);

  glazing(b, [
    [-40.2, [0, 5.4], [2.6, 5.2], [3.2, 4.9]],
    [-31, [0, 10.6], [2.6, 10.2], [4.9, 6.9]],
    [-23, [0, 15], [2.7, 14.6], [6.4, 8.3]],
    [-16, [0, 15.6], [3.4, 15.2], [7.8, 9.8]],
    [-8.4, [0, 16.1], [4.1, 15.8], [4.3, 15.6]],
  ], { tint: 0x3a50a0, frame: 0x26282f, posts: [1, 2, 3] });

  // Lomo y torre del motor, con la boca de láminas delante.
  const spine = body(b, [
    [-8.4, [0, 16.1], [4.2, 15.7]], [2, [0, 16.4], [4.8, 16]], [12, [0, 16.6], [5.3, 16.3]],
  ], (i) => (i ? lit : hullLight));
  const tower = body(b, [
    [12, [0, 16.6], [5.2, 16.3], [5.5, 15.8], [9, 7.8]],
    [15.2, [0, 21.5], [5.5, 21.2], [6.6, 15.4], [8.9, 8]],
    [27, [0, 21.6], [5.6, 21.3], [7, 13.6], [8.5, 8.2]],
    [36.6, [0, 21.7], [5.6, 21.5], [7.2, 13], [7.6, 10.4]],
  ], (i, k) => (k === 0 ? (i ? hullLight : dark) : i === 0 ? hull : k === 1 ? (i === 1 ? lit : hull) : i === 1 ? hull : hullDeep), undefined, 0x2a2c33);
  slats(b, cell(tower, 0, 0), [0.04, 0.02, 0.94, 0.92], 4, false, 0x8c8020);
  seam(b, cell(spine, 0, 0, 2, 1), [0.08, 0.14, 0.94, 0.8], 0.3, hullDeep);
  for (const k of [0, 1]) for (const [u0, u1] of [[0.42, 0.72], [0.78, 0.84]] as const) patch(b, cell(tower, 1, k), [u0, 0, u1, 1], accent, 0.22);
  mark(b, '85', cell(tower, 2, 1), [0.5, 0.46], v(0, 0, -1), 1.05, white);
  rivets(b, cell(tower, 2, 0), 6, 2, 0.1, hullDeep);
  b.both(v(0, 10.4, 36.6), v(7.6, 10.4, 36.6), v(8.5, 8.2, 27), v(0, 8.2, 27), hullDeep);

  // Cascos laterales: frente en rampa, techo casi plano y costado que se recoge hacia la punta.
  const shell = ribs([
    [0, [9, -2.2, -30.2], [25, -3.8, -20.8], [25, -3.9, -20.8], [25, -4, -20.8], [9.4, -4, -27]],
    [0, [10.4, 6.5, -16.4], [24.4, 6, -8.6], [25.6, 0, -8.6], [24.4, -4, -10], [10, -4, -16]],
    [0, [12.8, 7.2, 3], [25.1, 6.5, 5], [26.3, 1.2, 5], [21.6, -4, 5], [10, -4, 3]],
    [0, [15, 7.9, 20], [25.4, 7, 20], [26.2, 3, 19], [17, -4, 21], [10, -4, 20]],
    [0, [15.3, 7.6, 30], [21.8, 6.8, 30], [22, 4.6, 30], [16.6, -1, 30], [15.2, -1, 30]],
    [0, [15.2, 5.9, 45], [16, 5.8, 45], [16, 5.6, 45], [15.8, 5.4, 45], [15.2, 5.4, 45]],
  ]);
  skin(b, shell, (i, k) => (k === 0 ? (i ? hull : hullDeep) : k === 1 ? (i ? shade(hull, 0.86) : hullDeep) : k === 2 ? hullDeep : low));
  // Costillas: chapa acanalada a lo ancho del techo y del costado.
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const u = (j + 0.08) / 3;
    patch(b, cell(shell, i, 0), [u, 0, u + 0.1, 1], hullLight, 0.24);
    patch(b, cell(shell, i, 0), [u + 0.1, 0, u + 0.2, 1], hullDeep, 0.14);
    if (i) patch(b, cell(shell, i, 1), [u, 0, u + 0.12, 1], hullLight, 0.24);
  }
  b.both(shell[3][0], shell[4][0], shell[4][4], v(15, -4, 23.6), hullDeep);
  b.both(shell[4][0], shell[5][0], shell[5][4], shell[4][4], hullDeep);
  // Puente entre el cuerpo y los cascos, y popa negra con maquinaria.
  const deck = body(b, [
    [-16.2, [10.2, 6.5], [10.4, 6.5]], [3, [9.4, 7.5], [12.9, 7.2]], [22, [8.7, 8.1], [15.2, 7.9]], [27, [8.5, 8.2], [9.4, 8.1]],
  ], () => hullDeep);
  for (let i = 0; i < 3; i++) patch(b, cell(deck, 1, 0), [0.2 + i * 0.26, 0.2, 0.34 + i * 0.26, 0.8], metalDark, 0.2);
  b.both(v(15.2, 7.9, 23.4), v(9, 8.1, 27), v(9, -4, 27), v(15, -4, 23.6), 0x262830);
  b.both(v(0, 8.2, 27), v(9, 8.1, 27), v(9, -4, 27), v(0, -4, 27), 0x262830);
  machinery(b, [v(0.4, -3.6, 27.1), v(8.8, -3.6, 27.1), v(8.8, 7.6, 27.1), v(0.4, 7.6, 27.1)], 3, 4);
  b.boxes(4.4, 5.6, 27.6, 6, 0.7, 0.8, metal);

  // Cuernos: láminas finas de pie sobre las puntas de popa.
  const horns: Panel = [v(15.6, 7.8, 22), v(15.8, 5.8, 45), v(15.3, 20.3, 45), v(15.3, 20.3, 37.4)];
  slab(b, horns, v(-0.8, 0, 0), [hull, hullDeep, hullLight]);
  patchThrough(b, horns, [0.9, 0.06, 0.98, 0.94], accent, 0.8);
  seam(b, horns, [0.4, 0.1, 0.84, 0.86], 0.3, hullDeep);
  b.lamp(15, 20.6, 43.8, 0.8, 0.6, 1.4, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const IBICE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
