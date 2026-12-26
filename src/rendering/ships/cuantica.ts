import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Rib } from './forms';
import { body, cell, glazing, patchThrough, ribs, slab } from './forms';
import type { Panel } from './parts';
import { faced, horn, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -10.8, y: 6.7, z: 35.9, radius: 2.3 },
  { x: 10.8, y: 6.7, z: 35.9, radius: 2.3 },
  { x: -10.8, y: 1.5, z: 35.3, radius: 1.9 },
  { x: 10.8, y: 1.5, z: 35.3, radius: 1.9 },
  { x: 0, y: 8.4, z: 34.6, radius: 2.2 },
];

/** Blanco, celeste en las bandas y morado en morros y perfiles. */
const PAINT: Paint = { hull: 0xd5dbe6, hullDeep: 0x3f9ccb, hullLight: 0xf2f5fa, accent: 0x8f4fcb };

/** Costilla de un flotador: de `inner` a `outer`, con el lomo en `top`, el faldón metido hasta `skirt` y la panza en `bottom`. */
const hoop = (z: number, inner: number, outer: number, top: number, bottom: number, skirt = outer, dz = 0): Rib => {
  const h = top - bottom, w = outer - inner;
  return [z, [inner + w * 0.08, top], [outer - w * 0.2, top], [outer, top - h * 0.18, dz], [outer, top - h * 0.36, dz], [skirt, top - h * 0.42, dz], [skirt, bottom + h * 0.14, dz],
    [outer - w * 0.24, bottom, dz], [inner + w * 0.16, bottom], [inner, bottom + h * 0.2], [inner, top - h * 0.16], [inner + w * 0.08, top]];
};

/**
 * Quantum Speeder, n.º 47, según la lámina del usuario: dos flotadores largos con su motor, su aleta y su cilindro de energía al
 * costado, y la cabina en una barquilla propia, más alta, sujeta entre los dos por tirantes de luz.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep: sky, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const ash = shade(hull, 0.72), gun = 0x3c4252, ink = 0x141a2a, violet = shade(accent, 0.72), beam = 0x5fd4ff;

  // Flotador: punta morada, collar celeste, lomo blanco y hueco del cilindro.
  const float = body(b, [
    hoop(-36, 8.1, 9.4, 3, 2.2),
    hoop(-30.2, 7.7, 12.8, 4.6, -0.2),
    hoop(-22.6, 7.6, 14.3, 6.4, -1),
    hoop(-14, 7.6, 14.8, 7, -1.4),
    hoop(-6.6, 7.6, 14.8, 7.2, -1.4),
    hoop(-5.2, 7.6, 14.8, 7.2, -1.4, 12.6),
    hoop(6.4, 7.6, 14.8, 7.2, -1.4, 12.6),
    hoop(8, 7.4, 15, 7, -1.4),
    hoop(28.6, 7.4, 15, 5, -1.4),
  ], (i, k) => {
    if (i === 0) return k < 2 ? accent : k < 5 ? shade(accent, 0.86) : violet;
    if (i === 1) return k < 2 ? sky : k < 5 ? shade(sky, 0.88) : shade(sky, 0.62);
    if (k === 3 && i > 3 && i < 6) return shade(hull, 0.6);
    if ((k === 4) && i > 3 && i < 7) return i === 5 ? gun : ink;
    return k === 0 ? hullLight : k === 1 ? hull : k === 2 ? (i > 3 && i < 7 ? accent : hull) : k < 5 ? shade(hull, 0.88) : k < 8 ? ash : shade(hull, 0.84);
  }, violet, gun);
  // Cuña blanca que muerde el collar, tapas del lomo y dorsal.
  const collar = cell(float, 1, 0);
  patch(b, collar, [0.3, 0.2, 1, 0.8], hullLight, 0.14);
  patch(b, collar, [0.18, 0.02, 0.3, 0.98], sky, 0.16);
  seam(b, cell(float, 2, 0), [0.12, 0.16, 0.86, 0.84], 0.16, metalDark);
  mark(b, '47', cell(float, 3, 0), [0.5, 0.5], v(0, 0, -1), 1.02, ink);
  mark(b, 'QUANTUM', cell(float, 1, 1), [0.5, 0.5], v(0, 0, -1), 0.24, white, [1, -1], 0.2);
  // Canal de servicio del lomo, hasta la boca del motor.
  const deck = cell(float, 5, 0);
  patch(b, deck, [0, 0.3, 0.6, 0.66], 0x8d929e, 0.18);
  patch(b, deck, [0.6, 0.2, 1, 0.78], 0x767c8a, 0.24);
  patch(b, deck, [0.04, 0.36, 0.5, 0.42], metalDark, 0.26);
  for (const row of [2, 3, 4]) b.pipe(float[row].slice(0, 5), 0.16, 0x4a5162);
  // Carenado bajo del costado de fuera, con su ranura ámbar, y su gemelo menor por dentro.
  const cheek = body(b, [
    [-24.4, [14, 3.6], [14.3, 3.2], [14.3, 1.6], [13.6, 1]],
    [-18, [14.4, 4.2], [16.3, 3.2], [16.3, 0.8], [14, -0.6]],
    [-8, [14.7, 4.5], [17.4, 3.2], [17.4, 0.7], [14, -1.2]],
    [-3.6, [14.7, 4.2], [15.2, 3.2], [15.2, 0.9], [13.6, -1]],
  ], (i, k) => (k === 0 ? hullLight : k === 1 ? (i === 2 ? ash : hull) : ash));
  patch(b, cell(cheek, 1, 1), [0.52, 0.5, 0.96, 0.62], ink, 0.14);
  b.lamp(17.4, 2.05, -10.6, 0.3, 0.32, 3, 0xffc24a);
  patch(b, cell(cheek, 1, 1), [0.02, 0.5, 0.36, 0.6], accent, 0.14);
  body(b, [
    [-26, [7.7, 2.6], [7.6, 2.2], [7.7, 1.2]],
    [-20, [7.6, 3.6], [6.2, 2.6], [7.6, 0.4]],
    [-14.6, [7.6, 3.6], [6.2, 2.6], [7.6, 0.4]],
    [-12.6, [7.6, 3.2], [7.5, 2.4], [7.6, 1]],
  ], (_, k) => (k ? ash : hull));
  // Cilindro de energía.
  horn(b, [[14, 2.2, -4.4, 0.4, 0.4], [14, 2.2, -3.4, 1.4, 1.4], [14, 2.2, -0.6, 1.5, 1.5], [14, 2.2, -0.5, 0.9, 0.9]], 8, (i, k) => (i === 1 ? (k % 2 ? metal : metalDark) : hullDark));
  horn(b, [[14, 2.2, -0.6, 1, 1], [14, 2.2, 3, 1, 1]], 8, (_, k) => (k % 2 ? beam : 0xaeeaff), b.light);
  horn(b, [[14, 2.2, 2.9, 0.9, 0.9], [14, 2.2, 3, 1.5, 1.5], [14, 2.2, 5.2, 1.4, 1.4], [14, 2.2, 6.6, 0.5, 0.5]], 8, (i, k) => (i === 1 ? (k % 2 ? metal : metalDark) : hullDark));

  // Motor: boca con marco morado inclinado, caja blanca y anillos de color a popa.
  const shell = (z: number, x0: number, x1: number, top: number, low: number, lean = 0): Rib => {
    const h = top - low, w = x1 - x0;
    return [z, [x0 + w * 0.2, top], [x1 - w * 0.2, top], [x1, top - h * 0.36, -lean * 0.36], [x1, low, -lean], [x0, low, -lean], [x0, top - h * 0.36, -lean * 0.36], [x0 + w * 0.2, top]];
  };
  const box = body(b, [
    shell(15.6, 8.6, 13.8, 8.4, 5, 2), shell(12.6, 8.2, 14.2, 8.9, 4.6, 4.4), shell(12.2, 7.2, 15.1, 9.8, 4, 4.8), shell(15.2, 7, 15.4, 9.9, 3.8, 4.8),
    shell(24.6, 7, 15.4, 9.9, 3.6), shell(28.4, 7.2, 15, 9.7, 3.8), shell(29.6, 7.4, 14.6, 9.5, 4), shell(32, 7.8, 13.9, 9.2, 4.2), shell(33.2, 8.4, 13.2, 8.8, 4.6),
  ], (i, k) => (i === 0 ? ink : i < 3 ? (k === 1 || k === 5 ? shade(accent, 1.08) : k === 0 ? accent : violet) : i === 5 ? accent : i === 6 ? (k ? shade(sky, 0.86) : sky) : i === 7 ? hullDark : k === 0 ? hullLight : k === 1 || k === 5 ? hull : shade(hull, 0.86)), undefined, ink);
  const mouth: Panel = faced([v(8.3, 8.6, 13), v(14.1, 8.6, 13), v(13.8, 4.8, 9), v(8.6, 4.8, 9)]);
  for (let i = 0; i < 5; i++) b.beam(v(8.4, 5.2 + i * 0.8, 10.4 + i * 0.74), v(14, 5.2 + i * 0.8, 10.4 + i * 0.74), 0.9, 0.22, gun, 0x6d7382);
  b.both(...mouth, ink);
  const flank = cell(box, 3, 2), crown = cell(box, 3, 0);
  mark(b, '47', flank, [0.4, 0.44], v(0, 0, -1), 0.8, ink);
  for (const [u, color] of [[0.66, accent], [0.78, sky], [0.87, sky]] as const) b.both(...([[u + 0.1, 0.12], [u + 0.1 + (color === accent ? 0.09 : 0.05), 0.12], [u + (color === accent ? 0.09 : 0.05), 0.86], [u, 0.86]].map(([s, t]) => {
    const [p, q, r, o] = flank, near = v(p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s, p.z + (q.z - p.z) * s), far = v(o.x + (r.x - o.x) * s, o.y + (r.y - o.y) * s, o.z + (r.z - o.z) * s);
    return v(near.x + (far.x - near.x) * t + 0.16, near.y + (far.y - near.y) * t, near.z + (far.z - near.z) * t);
  }) as unknown as Panel), color);
  seam(b, crown, [0.12, 0.08, 0.9, 0.92], 0.16, metalDark);
  // Toberas gemelas, una sobre otra.
  for (const { x, y, z, radius } of NOZZLES.filter((n) => n.x > 0)) {
    b.turned(x, y, [[z - 7, radius * 1.1], [z - 4.4, radius * 1.24], [z - 4, radius * 1.12], [z - 3.4, radius * 1.24], [z, radius * 0.98], [z - 2, radius * 0.74], [z - 2, 0.05]], 14, (seg, face) => (seg > 3 ? dark : seg === 3 ? (face % 2 ? 0x4d525e : 0x6d7382) : seg ? hullDark : metalDark));
  }

  // Aletas altas sobre los motores y alas cortas a ras de panza.
  const fin: Panel = [v(11.2, 9.7, 19.6), v(11.2, 9.7, 30.6), v(12.9, 14.9, 33.4), v(12.9, 14.9, 28.2)];
  slab(b, fin, v(-0.7, 0.1, 0), [hull, hull, accent]);
  for (const area of [[0, 0, 0.14, 1], [0.14, 0.86, 1, 1]] as const) patchThrough(b, fin, area, accent, 0.7);
  patchThrough(b, fin, [0.62, 0.34, 0.92, 0.78], shade(hull, 0.84), 0.7);
  const wing: Panel = [v(15, 3.6, 9), v(15, 3.6, 25.4), v(22.2, 0.9, 27), v(22.2, 0.9, 20.4)];
  slab(b, wing, v(0, -0.7, 0), [hullLight, ash, sky]);
  patch(b, wing, [0, 0, 0.2, 0.8], sky, 0.14);
  patch(b, wing, [0, 0.8, 1, 1], accent, 0.16);
  seam(b, wing, [0.62, 0.12, 0.96, 0.76], 0.16, metalDark);

  // Patines con luz por debajo.
  for (const z of [-15.6, 20.8]) {
    b.boxes(11.2, -1.9, z, 5.4, 1, 11, gun);
    b.lamp(11.2, -2.7, z, 4.4, 0.7, 9, beam);
  }

  // Barquilla de la cabina.
  const pod = body(b, [
    [-9.8, [0, 8.4], [1.2, 8.2], [1.7, 7.6], [1.2, 6.9], [0, 6.8]],
    [-5.8, [0, 10], [2.1, 9.7], [3.1, 8.2], [2.3, 6.2], [0, 6]],
    [1, [0, 10.8], [3, 10.4], [4.4, 8.8], [3.4, 5.8], [0, 5.6]],
    [10, [0, 11.2], [3.4, 10.8], [4.9, 8.8], [3.8, 5.6], [0, 5.4]],
    [15, [0, 14], [2.6, 13.4], [5, 9.2], [3.9, 5.5], [0, 5.3]],
    [22, [0, 12.8], [2.6, 12.3], [4.6, 8.9], [3.6, 5.6], [0, 5.4]],
    [27.4, [0, 11.5], [2.5, 11.1], [4.1, 8.6], [3.2, 5.8], [0, 5.6]],
    [28.6, [0, 11.4], [2.45, 11], [4, 8.6], [3.1, 5.85], [0, 5.65]],
    [31, [0, 10.9], [2.2, 10.6], [3.4, 8.5], [2.6, 6.1], [0, 5.9]],
  ], (i, k) => (i === 0 ? (k < 2 ? sky : shade(sky, 0.7)) : i === 6 ? sky : i === 7 ? accent : k === 0 ? hullLight : k === 1 ? hull : k === 2 ? ash : shade(ash, 0.8)), shade(sky, 0.9), ink);
  glazing(b, [
    [-6.4, [0, 9.9], [1.7, 9.7], [2.3, 9]],
    [-1.6, [0, 12], [2.2, 11.4], [3.6, 9.4]],
    [3.4, [0, 13.6], [2.7, 12.9], [4.2, 9.8]],
    [8, [0, 14.4], [2.8, 13.6], [4.4, 10.2]],
    [11.6, [0, 14.7], [2.4, 14.1], [3.4, 12.2]],
  ], { tint: 0x46c8cf, frame: accent, size: 0.8, posts: [4] });
  // Lomo entre la cabina y la caja, y tomas de los costados.
  skin(b, ribs([
    [8, [4.4, 10.2], [4.5, 10], [4.8, 9]],
    [11.6, [3.4, 12.2], [4.4, 10.4], [4.9, 9]],
    [15, [2.6, 13.6], [4.4, 10.5], [5, 9.2]],
  ]), (_, k) => (k ? hull : hullLight));
  skin(b, ribs([[11.6, [0, 14.7], [2.4, 14.1], [3.4, 12.2]], [15, [0, 14.1], [2.6, 13.5], [3.6, 11.8]]]), (_, k) => (k ? hull : hullLight));
  seam(b, cell(pod, 4, 0), [0.1, 0, 0.94, 0.94], 0.16, metalDark);
  const ear = body(b, [
    [13, [4.4, 10.2], [6, 9.8], [6.4, 8.6], [5.8, 7.4], [4.4, 7.2], [4.2, 8.6], [4.4, 10.2]],
    [11.4, [4, 10.6, 0.4], [6.2, 10.2, 0.4], [6.7, 8.6, 0], [6.1, 7, -0.6], [4, 6.8, -0.6], [3.8, 8.6], [4, 10.6, 0.4]],
    [13, [4, 10.8], [6.3, 10.4], [6.9, 8.6], [6.2, 6.8], [4, 6.6], [3.8, 8.6], [4, 10.8]],
    [21.6, [3.4, 10], [4.4, 9.4], [4.6, 8.6], [4.2, 7.4], [3.6, 7.2], [3.5, 8.4], [3.4, 10]],
  ], (i, k) => (i === 0 ? ink : i === 1 ? sky : k === 0 ? hullLight : k === 1 ? hull : ash), ink);
  patch(b, cell(ear, 2, 1), [0.16, 0.2, 0.56, 0.5], accent, 0.14);
  for (let i = 0; i < 3; i++) b.boxes(5.2, 7.9 + i * 0.8, 12.2, 2.2, 0.24, 0.8, metalDark);
  b.turned(0, 8.4, [[30.4, 2.7], [31.4, 2.9], [34.6, 2.2], [32.6, 1.7], [32.6, 0.05]], 14, (seg, face) => (seg > 1 ? dark : face % 2 ? 0x4d525e : 0x6d7382));

  // Tirantes: dos pares de luz delante y dos tubos metálicos detrás.
  for (const z of [-2.6, 1.2]) {
    b.beam(v(3.2, 7.4, z + 2.2), v(8, 6.4, z - 1.6), 1.9, 0.9, metal, hullLight);
    b.beam(v(3.4, 7.9, z + 2.1), v(7.7, 7, z - 1.4), 0.9, 0.4, beam, beam, true, b.light);
  }
  for (const z of [21.4, 24.4]) {
    b.beam(v(3, 9.2, z), v(7.6, 8.4, z + 0.3), 1.5, 1.5, metal, white);
    for (const [x, y] of [[4, 9], [7.2, 8.5]] as const) b.boxes(x, y, z + 0.1, 0.7, 2.2, 2.2, metalDark);
  }
  b.pipe([v(4, 7, 27), v(5.6, 6.6, 28.4), v(5.8, 6, 26), v(7.4, 5.4, 24)], 0.9, 0x5d6372);
  slats(b, cell(float, 7, 8), [0.1, 0.2, 0.5, 0.8], 5);
  return b.finish();
}

export const CUANTICA: ShipDesign = { nozzles: NOZZLES, flame: 0x8aa8ff, under: 0x2fb8e8, paint: PAINT, build };
