import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, patchThrough, slab, stripe } from './forms';
import type { Panel } from './parts';
import { darkNozzle, mark, patch, seam, shade, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11.6, y: 0.2, z: 37.4, radius: 2.7 },
  { x: 11.6, y: 0.2, z: 37.4, radius: 2.7 },
  { x: -4.1, y: 0.2, z: 37, radius: 2.7 },
  { x: 4.1, y: 0.2, z: 37, radius: 2.7 },
];

/** Amarillo dorado con el borde rojo y negro. */
const PAINT: Paint = { hull: 0xf5c11a, hullDeep: 0xcf8a10, hullLight: 0xfde27a, accent: 0xdc2a1c };

/**
 * Carey: casco bajo en forma de almendra, partido a proa en dos puntas largas por las que baja el capó negro. Todo el borde
 * lleva un filete rojo y otro negro, la cabina corre a lo largo del centro y un alerón ancho cierra la popa sobre dos aletas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.12), coal = 0x181a20;

  // Medio casco: canto de la hendidura, cubierta, quiebro, filete rojo, faldón negro y panza.
  const deck = body(b, [
    [-49.5, [5, -2.2], [5.1, -2.2], [5.2, -2.3], [5.4, -2.4], [5.6, -2.6], [6, -3], [5, -3], [5, -2.2]],
    [-37, [5, 1.3], [6.6, 1.2], [8, 0.9], [9.5, 0.6], [10.7, -0.2], [13.6, -2.9], [5, -3], [5, 1.3]],
    [-25, [5, 5.7], [7.6, 5.5], [10.8, 4.2], [14, 1], [15, 0], [17.9, -2.9], [5, -3], [5, 5.7]],
    [-12, [6.2, 8.6], [9, 6.4], [13.6, 4.4], [18, 1], [18.9, 0], [21.2, -2.9], [6, -3], [6.2, 8.6]],
    [-9, [6.3, 8.9], [9.4, 8.3], [14.8, 6.2], [19, 1], [19.9, 0], [22.1, -2.9], [6, -3], [6.3, 8.9]],
    [3, [6.4, 9.1], [10.4, 8], [16.4, 5.9], [20.4, 1], [21.3, 0], [23.7, -2.9], [6, -3], [6.4, 9.1]],
    [13, [6.4, 9], [11, 7.4], [17, 5.6], [21.2, 1], [22.1, 0], [24.5, -2.9], [6, -3], [6.4, 9]],
    [26, [6.4, 8.8], [11, 6.9], [16.7, 4.9], [20.3, 1], [21.2, 0], [23.5, -2.9], [6, -3], [6.4, 8.8]],
    [36.2, [6.4, 5.9, -1], [9.4, 5.7, -1], [15.9, 3.4], [17.4, 1], [18, 0], [19.7, -2.9], [6, -3], [6.4, 5.9, -1]],
  ], (i, k) => (k === 0 ? (i === 3 ? coal : i < 3 ? lit : hull) : k === 1 ? (i === 3 ? coal : i % 2 ? hull : lit) : k === 2 ? (i % 2 ? hull : hullDeep) : k === 3 ? accent : k === 6 ? hullDark : coal));
  stripe(b, deck, 4, 0.42, 0.56, hull);
  // Capó negro entre las dos puntas, con nervios.
  body(b, [[-37.4, [0, -2.4], [5, -2.4]], [-31, [0, 2.1], [5, 1.7]], [-25, [0, 5.9], [5, 5.6]]], (i) => (i ? 0x22252e : coal));
  for (const x of [1.6, 3.4]) b.beam(v(x, -1.6, -36.6), v(x, 5.6, -25.6), 0.4, 0.4, metalDark);
  b.quad(v(-5, -2.4, -37.4), v(5, -2.4, -37.4), v(5, -3, -37.4), v(-5, -3, -37.4), dark);

  glazing(b, [
    [-25, [0, 6.1], [4.6, 5.9], [5, 5.5]],
    [-14.6, [0, 11.7], [4.7, 11.4], [6, 8.5]],
    [-2, [0, 12], [4.9, 11.7], [6.4, 9.1]],
    [11, [0, 11.9], [4.9, 11.6], [6.4, 9.1]],
    [15.6, [0, 9.4], [6, 9.2], [6.4, 9]],
  ], { tint: 0x2f4490, frame: 0x23252d, posts: [1, 2, 3] });

  // Cubierta de motor, con su filete rojo y las ranuras.
  const hatch = body(b, [[15.6, [0, 9.4], [6.4, 9]], [25, [0, 9.2], [6.4, 8.9]], [35.2, [0, 6.1], [6.4, 5.9]]], (i) => (i ? hullDeep : hull));
  for (let i = 0; i < 5; i++) b.boxes(2.4 * i * 0.55, 9.35, 22, 0.7, 0.5, 4, coal);
  seam(b, cell(hatch, 1, 0), [0.1, 0.1, 0.9, 0.86], 0.3, hull);
  for (let i = 3; i < 7; i++) patch(b, cell(deck, i, 0), [0, 0.04, 1, i === 3 ? 0.2 : 0.16], accent, 0.18);

  // Rejillas a los lados, juntas de las puntas y dorsal.
  slats(b, cell(deck, 6, 1), [0.16, 0.12, 0.9, 0.9], 6, false, 0x33363f);
  seam(b, cell(deck, 1, 1, 2, 2), [0.1, 0.12, 0.92, 0.86], 0.26, hullDeep);
  seam(b, cell(deck, 2, 2), [0.1, 0.12, 0.8, 0.86], 0.26, hullLight);
  seam(b, cell(deck, 7, 2), [0.1, 0.12, 0.9, 0.86], 0.26, hullLight);
  mark(b, '74', cell(deck, 4, 2), [0.56, 0.5], v(0, 0, -1), 1.25, coal);
  // Dos zarpazos negros sobre el hombro.
  for (const [u, w] of [[0.1, 0.34], [0.36, 0.46]] as const) tongue(b, cell(deck, 5, 1), [u + 0.5, w + 0.1], [u - 0.1, w - 0.14], 0.24, coal);
  // Tomas de aire de los hombros, con el labio amarillo.
  b.beam(v(6.6, 9, -9.4), v(14.6, 6.3, -9.2), 0.7, 0.7, hullLight);
  b.lamp(15.6, 0.5, -22, 0.8, 0.5, 1.4, 0xffc94a);

  // Aletas y alerón.
  const fin: Panel = [v(10.4, 7, 15.4), v(10.2, 6, 34.4), v(11.6, 17.6, 32), v(11.6, 17.4, 24.8)];
  slab(b, fin, v(-0.9, 0, 0), [hull, hullDeep, hullLight]);
  patchThrough(b, fin, [0.2, 0.08, 0.92, 0.18], coal, 0.9);
  mark(b, '74', fin, [0.66, 0.5], v(0, 0, -1), 1.5, coal);
  const wing: Panel = [v(-11.9, 18.2, 24.4), v(-11.9, 18.4, 35), v(11.9, 18.4, 35), v(11.9, 18.2, 24.4)];
  slab(b, wing, v(0, -0.8, 0), [hull, hullDeep, lit], true);
  patch(b, wing, [0.76, 0.02, 0.92, 0.98], coal, 0.16, true);
  seam(b, [v(0.4, 18.2, 24.4), v(0.4, 18.4, 35), v(11.9, 18.4, 35), v(11.9, 18.2, 24.4)], [0.12, 0.08, 0.66, 0.92], 0.3, hullLight);
  for (const x of [11.4]) b.lamp(x, 18.9, 34.4, 0.8, 0.6, 1, 0xff3a2a);

  // Popa: panel negro inclinado, con las cuatro bocas en fila.
  const stern: Panel = [v(0, 5.8, 35.2), v(9, 5.6, 35.2), v(9, -2.8, 36.4), v(0, -2.8, 36.4)];
  b.both(...stern, coal);
  b.both(v(9, 5.6, 35.2), v(15.9, 3.4, 36.2), v(19.4, -2.8, 36.4), v(9, -2.8, 36.4), coal);
  slats(b, stern, [0.02, 0.06, 0.98, 0.24], 4, false, 0x3a3d46);
  b.beam(v(0, 5.9, 35.4), v(9.2, 5.7, 35.4), 0.8, 0.7, metal);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CAREY: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
