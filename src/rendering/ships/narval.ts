import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { body, cell, glazing, patchThrough, slab } from './forms';
import type { Panel } from './parts';
import { between, darkNozzle, drumNozzle, frame, mark, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.4, y: 3.8, z: 41.4, radius: 2.4 },
  { x: 8.4, y: 3.8, z: 41.4, radius: 2.4 },
  { x: 0, y: 3.6, z: 42, radius: 3.8 },
];

/** Dos azules: ultramar en el morro y la torre, añil en las alas. */
const PAINT: Paint = { hull: 0x4c55b4, hullDeep: 0x1a22b0, hullLight: 0xf0f2fa, accent: 0x8f98e6 };

/**
 * Narval: una cuña ancha que nace a ras de suelo, con una torre alta detrás de la cabina, cortada a plomo por delante y con
 * rejilla. En la cola, dos timones abiertos hacia fuera.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.62), sea = shade(hullDeep, 1.2);

  const wedge = body(b, [
    [-47.6, [0, -3.7], [5.2, -3.7], [5.3, -3.8], [5.4, -4], [0, -4]],
    [-34, [0, 4.1], [5.3, 4], [8.8, 0.8], [12.8, -4], [0, -4]],
    [-21.4, [0, 6.6], [7, 6.4], [12.8, 3.4], [19.7, -4], [0, -4]],
    [-8.4, [0, 9], [8.4, 9], [16.6, 5], [26.4, -4], [0, -4]],
    [6, [0, 10], [8.6, 10.1], [17.6, 5.4], [27.8, -4], [0, -4]],
    [19.4, [0, 11], [8.9, 11.1], [18.6, 6.2], [29, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : i < 2 ? (k === 2 ? hullDeep : k === 1 ? sea : hullDeep) : k === 2 ? (i % 2 ? hull : shade(hull, 0.88)) : i % 2 ? lit : hull), low);
  for (const [u0, u1] of [[0.1, 0.24], [0.4, 0.54]] as const) for (const k of [1, 2]) patch(b, cell(wedge, 2, k), [u0, 0, u1, 1], hullDeep, 0.18);
  patch(b, cell(wedge, 0, 0), [0.34, 0, 0.46, 1], accent, 0.18);
  mark(b, '18', cell(wedge, 0, 0), [0.74, 0], v(-1, 0, 0), 0.95, hullLight, [1]);
  for (const k of [1, 2]) seam(b, cell(wedge, 1, k), [0.1, 0.14, 0.92, 0.86], 0.3, low);
  mark(b, '18', cell(wedge, 4, 2), [0.4, 0.38], v(0, 0, -1), 2, hullLight);
  mark(b, 'NARWHAL', cell(wedge, 3, 2), [0.46, 0.62], v(0, 0, -1), 0.75, hullLight);
  seam(b, cell(wedge, 4, 1), [0.08, 0.14, 0.92, 0.86], 0.32, hullDeep);
  rivets(b, cell(wedge, 3, 1), 6, 1, 0.14, hullDeep);
  b.lamp(9.4, -2.6, -37.4, 1, 0.6, 1.4, 0xffe6a0);

  // Cola más estrecha que las alas, y la espalda de las alas con rejilla.
  const tail = body(b, [
    [19.4, [8.9, 11.1], [18.6, 6.2], [18.6, 5.9], [7, -4], [0, -4]],
    [23, [8.9, 11.2], [19.8, 5.2], [19.8, 4.8], [7, -4], [0, -4]],
    [38.8, [6.7, 9.5, 1], [13, 4.4], [13, 4], [5, -2.3], [0, -2.3]],
  ], (i, k) => (k > 2 ? hullDark : k === 2 ? low : i ? hull : lit), undefined, 0x1a1c21);
  const back: Panel = [v(18.6, 6, 19.6), v(7, -4, 19.6), v(28.8, -4, 19.6), v(28.8, -4, 19.6)];
  b.both(v(18.6, 6.1, 19.4), v(19.8, 5, 23), v(7, -4, 23), v(29, -4, 19.4), 0x15171c);
  for (let i = 0; i < 4; i++) b.beam(between(back[0], back[1], 0.24 + i * 0.2).addScaled(v(0, 0, 1), 2), between(back[0], back[2], 0.24 + i * 0.2).addScaled(v(0, 0, 1), 0.5), 0.5, 0.7, metalDark, metal);
  for (const u of [0.2, 0.5]) patch(b, cell(tail, 1, 0), [u, 0, u + 0.2, 1], hullDeep, 0.18);

  // Torre.
  const tower = body(b, [
    [-5, [0, 23.6], [1.8, 23.5], [5.2, 14.7], [8.5, 9.2]],
    [22.6, [0, 18.6], [3.8, 18.4], [6.4, 14.8], [8.9, 11.3]],
    [31, [0, 14.2], [5, 13.9], [7.2, 11.6], [7.9, 10.6]],
    [39.8, [0, 9.8], [6.5, 9.6], [6.6, 9.5], [6.7, 9.4]],
  ], (i, k) => (k === 0 ? (i ? hullDeep : sea) : i % 2 ? shade(hullDeep, 0.84) : hullDeep));
  b.both(v(0, 23.6, -5), v(1.8, 23.5, -5), v(5.2, 14.7, -5), v(0, 14.7, -5), 0x111318);
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.4) / 5, w = 1.8 + 3.4 * t;
    b.boxes(0, 23.4 - 8.8 * t, -5.2, w * 2 - 0.4, 0.8, 0.6, accent);
  }
  frame(b, [v(1.8, 23.5, -5), v(5.2, 14.7, -5)], 0.6, hullDeep);
  seam(b, cell(tower, 0, 1), [0.06, 0.2, 0.6, 0.9], 0.34, low);
  mark(b, '18', cell(tower, 1, 0), [0.5, 0], v(-1, 0, 0), 0.7, hullLight, [1]);
  for (const w of [0.2, 0.44, 0.68]) patch(b, cell(tower, 0, 2), [0.64, w, 0.92, w + 0.12], dark, 0.2);
  seam(b, cell(tower, 1, 0), [0.1, 0.12, 0.9, 0.84], 0.3, low);

  glazing(b, [
    [-34, [0, 4.4], [5, 4.3], [5.4, 3.9]], [-21, [0, 11.2], [4.6, 10.9], [7.1, 6.5]], [-8.4, [0, 14], [5, 13.8], [8.4, 9.1]], [-5, [0, 14.9], [5, 14.8], [8.4, 9.3]],
  ], { tint: 0x0f3444, frame: 0x14182c, posts: [1, 2] });

  // Timones abiertos.
  const rudder: Panel = [v(19.8, 5.4, 23.2), v(13, 4.6, 38.9), v(22.4, 13.6, 39), v(25.1, 13.9, 31)];
  slab(b, rudder, v(-0.6, 0.6, 0), [hull, hullDeep, accent]);
  for (const u of [0.22, 0.62]) patchThrough(b, rudder, [u, 0, u + 0.16, 1], hullDeep, 0.85);
  b.lamp(23.6, 13.9, 38.6, 0.8, 0.6, 1, 0xff3a2a);

  for (let i = 0; i < 5; i++) b.boxes(0, -1.4 + i * 2.1, 39.4 + i * 0.1, 13 + (i < 3 ? i * 5 : (5 - i) * 7), 0.5, 0.6, i % 2 ? metal : metalDark);
  for (const { x, y, z, radius } of NOZZLES) {
    if (x) darkNozzle(b, x, y, z, radius);
    else drumNozzle(b, x, y, z, radius);
  }
  return b.finish();
}

export const NARVAL: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
