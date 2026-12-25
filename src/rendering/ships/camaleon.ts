import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { blotches, slats } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.6, y: 2, z: 40, radius: 3.4 },
  { x: 4.6, y: 2, z: 40, radius: 3.4 },
];

/** Camuflaje de selva, con la espina y las aletas en verde botella. */
const PAINT: Paint = { hull: 0x73801a, hullDeep: 0x3a450e, hullLight: 0xe9e6d6, accent: 0x124a30 };

/**
 * Camaleón: caparazón ancho y bajo, pintado de camuflaje y partido a lo largo por una espina verde que empieza en rejilla,
 * sigue en cabina y termina en la tapa del motor. Dos aletas abiertas hacia fuera detrás de la cabina.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.1), leaf = [shade(hull, 1.56), shade(hullDeep, 0.92), shade(hull, 0.72)] as const, moss = shade(accent, 0.74);

  const shell = body(b, [
    [-44, [5.3, -2.5], [5.5, -2.6], [5.6, -2.9], [0, -2.9]],
    [-41.2, [5.3, -1.2], [9, -2], [14, -2.9], [0, -3]],
    [-28, [5.3, 5.6], [12, 3.2], [17.3, -2.9], [0, -3]],
    [-16.8, [6.4, 9.3], [15.6, 5.2], [22, -2.9], [0, -3]],
    [-10.8, [6.5, 9.6], [16.9, 5.7], [23.8, -2.9], [0, -3]],
    [2, [6.5, 9.7], [17.6, 5.8], [23.8, -2.9], [0, -3]],
    [15.3, [6.6, 9.8], [18.4, 6], [23.8, -2.9], [0, -3]],
    [27.4, [8.1, 8], [18.6, 5.6], [23.8, -2.9], [0, -3]],
    [37, [9.3, 6.4], [17.2, 3.4, 1.2], [10, -2.9, -1], [0, -3, -1]],
  ], (i, k) => (k === 2 ? hullDark : k === 1 ? (i % 2 ? shade(hull, 0.86) : hull) : i % 2 ? hull : lit), undefined, 0x24262c);
  for (let i = 1; i < 8; i++) {
    blotches(b, cell(shell, i, 0), i === 1 || i > 2 ? 3 : 2, 11 + i, 3, leaf);
    blotches(b, cell(shell, i, 1), i === 4 ? 2 : 3, 37 + i, 2.8, leaf);
  }
  mark(b, 'CHAMELEON', cell(shell, 5, 1), [0.5, 0.56], v(0, 0, -1), 0.85, hullLight);
  b.lamp(13.2, -0.4, -34, 1.2, 0.6, 1.6, 0xffe6a0);

  // Espina: rejilla del morro, cabina y tapa.
  b.both(v(0, -2.4, -44.1), v(5.3, -2.4, -44.1), v(5.3, 5.7, -28), v(0, 5.8, -28), accent);
  const grate: Panel = [v(0, -2.4, -44.1), v(0, 5.8, -28), v(5.3, 5.7, -28), v(5.3, -2.4, -44.1)];
  slats(b, grate, [0.06, 0, 0.92, 0.66], 6, false, dark);
  frame(b, [v(5.3, -2.4, -44.1), v(5.3, 5.7, -28)], 0.4, moss);
  glazing(b, [
    [-28, [0, 5.9], [5.1, 5.9], [5.4, 5.5]], [-16.8, [0, 12.4], [4, 12.2], [6.5, 9.4]], [-3, [0, 12.7], [4, 12.5], [6.6, 9.7]], [11.2, [0, 13], [4, 12.8], [6.6, 9.8]], [15.4, [0, 10.2], [6.4, 10.1], [6.7, 9.8]],
  ], { tint: 0x2a7cc0, frame: 0x16261c, posts: [1, 2, 3] });
  const deck = body(b, [
    [15.4, [0, 10], [6.5, 9.9], [6.7, 9.7]], [27.4, [0, 9.8], [6.9, 9.7], [8.2, 8]], [37, [0, 9.7, 1.9], [7.2, 9.6, 1.9], [9.3, 6.4]],
  ], (i, k) => (k ? moss : i ? accent : shade(accent, 1.16)));
  slats(b, cell(deck, 1, 0), [0.1, 0, 0.92, 0.7], 6, false, moss);
  seam(b, cell(deck, 0, 0), [0.12, 0.14, 0.9, 0.86], 0.3, moss);
  mark(b, '95', cell(deck, 0, 0), [0.5, 0], v(-1, 0, 0), 1, hullLight, [1]);
  b.boxes(0, 8.6, 38.4, 13, 0.9, 0.6, hullLight);

  // Aletas abiertas, con el dorsal.
  const fin: Panel = [v(11.7, 8.1, 11.9), v(11.7, 6, 34.6), v(15.2, 15.7, 22.8), v(15.2, 16.2, 11.9)];
  slab(b, fin, v(-0.7, 0.2, 0), [accent, accent, hullLight]);
  mark(b, '95', fin, [0.36, 0.52], v(0, 0, -1), 1.25, hullLight);
  b.lamp(15, 16.4, 13, 0.6, 0.5, 1.4, 0xff3a2a);

  // Popa negra bajo la tapa.
  b.both(v(0, 6.6, 38.2), v(9, 6.5, 38.2), v(17, 3.4, 38.2), v(10, -2.8, 36.4), 0x24262c);
  b.both(v(0, 6.6, 38.2), v(10, -2.8, 36.4), v(0, -2.8, 36.4), v(0, -2.8, 36.4), 0x24262c);
  for (let i = 0; i < 3; i++) b.boxes(10.8, 1.6 + i * 1.3, 38.2, 4 - i * 0.6, 0.5, 0.6, i % 2 ? metal : metalDark);
  b.boxes(0, 2, 38.2, 0.8, 8, 0.7, dark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CAMALEON: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
