import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, machinery, slab } from './forms';
import type { Panel } from './parts';
import { between, drumNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -5.2, y: 1.6, z: 41.6, radius: 3.6 },
  { x: 5.2, y: 1.6, z: 41.6, radius: 3.6 },
];

/** Azul añil con las aletas y las franjas amarillas. */
const PAINT: Paint = { hull: 0x4552b4, hullDeep: 0x2a3070, hullLight: 0xf0f2f8, accent: 0xffe20e };

/**
 * Tejón: morro ancho en cuña, cabina acristalada de lado a lado y dos aletas gruesas amarillas con las tomas de aire en el
 * canto delantero. Sobre la cola, un alerón alto entre dos derivas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.76), amber = shade(accent, 0.82);

  const nose = body(b, [
    [-52.3, [0, 1.3], [5, 1.3], [7.8, 1.1], [7.2, -0.8], [0, -0.9]],
    [-46, [0, 5.5], [4.6, 5.5], [9, 0.6], [8.4, -1.4], [0, -1.5]],
    [-28, [0, 9.3], [9.8, 9.3], [13.4, 5.6], [12.8, -3.4], [0, -3.4]],
    [-24, [0, 10], [10.2, 10], [14.3, 8], [14.2, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? hullDeep : k === 1 ? (i ? hull : hullDeep) : i ? lit : hull), low);
  for (const [w0, w1] of [[0, 0.22], [0.34, 0.42], [0.62, 0.7]] as const) for (const i of [0, 1]) patch(b, cell(nose, i, 0), [0, w0, 1, w1], accent, 0.16);
  seam(b, cell(nose, 1, 1), [0.1, 0.16, 0.92, 0.84], 0.3, hullDeep);
  mark(b, '72', cell(nose, 1, 2), [0.6, 0.45], v(0, 0, -1), 0.95, hullLight);
  b.lamp(6.2, 0.2, -52.5, 1.6, 0.5, 0.5, 0xffd070);

  glazing(b, [[-28, [0, 9.5], [9.6, 9.5], [9.8, 9.2]], [-22.5, [0, 14.8], [6.4, 14.7], [10.6, 10]], [-11, [0, 16.2], [8.3, 16], [11.6, 10.8]]], { tint: 0x2476b8, frame: 0x1d2036, posts: [1, 2] });
  b.beam(v(0, 9.6, -28), v(0, 14.9, -22.5), 0.7, 0.6, 0x1d2036, 0x1d2036, false);

  // Techo con el dorsal grande, rejilla en la caída y cola plana.
  const roof = body(b, [
    [-11, [0, 16.1], [8.3, 16], [11.6, 10.8]],
    [9.8, [0, 16], [8.3, 15.9], [11.5, 10.6]],
    [23.6, [0, 8.6], [8.4, 8.4], [12, 7.7]],
    [40.6, [0, 6.5], [9, 6.4], [9.2, 6.2]],
  ], (i, k) => (i === 1 && k ? hull : k ? hullDeep : i === 1 ? hull : lit));
  mark(b, '72', cell(roof, 0, 0), [0.5, 0], v(-1, 0, 0), 1.9, hullLight, [1]);
  slats(b, cell(roof, 1, 0), [0.14, 0, 0.84, 0.76], 5, false, hullDeep);
  patch(b, cell(roof, 0, 1), [0.24, 0, 0.42, 1], hullLight, 0.18);
  patch(b, cell(roof, 0, 1), [0.72, 0, 0.92, 1], hullLight, 0.18);
  patch(b, cell(roof, 2, 0), [0.02, 0, 0.4, 0.96], hullLight, 0.18);
  for (const [w0, w1] of [[0, 0.2], [0.36, 0.5], [0.66, 0.8]] as const) patch(b, cell(roof, 2, 0), [0.46, w0, 0.98, w1], accent, 0.18);
  seam(b, cell(roof, 0, 0), [0.03, 0.08, 0.97, 0.92], 0.3, hullDeep);

  // Aletas gruesas: canto delantero negro, lomo amarillo y costado que se recoge hacia la popa.
  const wing = body(b, [
    [-24.2, [10.2, 10], [14.3, 8], [14.4, 7.6], [14.2, -4], [0, -4]],
    [-19.4, [10.8, 10.4], [20.5, 8.2, 1], [28.8, 1], [17.9, -4, -2], [0, -4, -2]],
    [7, [11.5, 10.7, 3], [20, 7.6, 2], [28.8, 1, -1], [17.9, -4, 6], [0, -4, 6]],
    [15.3, [11, 9.6], [17.9, 7.6], [18, 3], [17.9, -4], [0, -4]],
    [22, [8.4, 8.4, 1.6], [12.9, 7.7], [16.6, 2], [16.6, -3.8], [0, -4]],
    [39.6, [9, 6.4], [9.4, 6.2], [12.3, -0.4], [12.4, -2.8], [0, -3]],
  ], (i, k) => (k === 3 ? hullDark : i === 0 ? (k === 2 ? 0x141519 : k ? amber : accent) : i === 1 ? (k === 2 ? hullDeep : k ? amber : accent) : i === 2 ? (k ? hullDeep : lit) : k === 0 ? hull : k === 1 ? (i === 3 ? hull : lit) : hullDeep), undefined, 0x24262c);
  for (let i = 0; i < 4; i++) {
    const t = (i + 0.7) / 4.4, p = cell(wing, 0, 2);
    b.beam(between(p[0], p[3], t), between(p[1], p[2], t), 0.6, 0.7, metalDark, metal);
  }
  for (const [w0, w1] of [[0.5, 0.64], [0.78, 0.92]] as const) patch(b, cell(wing, 1, 1), [0.24 + w0 * 0.2, w0, 0.99, w1], hullDeep, 0.18);
  seam(b, cell(wing, 1, 0), [0.08, 0.14, 0.94, 0.9], 0.34, amber);
  mark(b, 'BADGER', cell(wing, 1, 2), [0.5, 0.34], v(0, 0, -1), 0.95, hullLight);
  patch(b, cell(wing, 2, 1), [0.3, 0, 0.62, 1], hullLight, 0.18);
  patch(b, cell(wing, 3, 1), [0.1, 0, 0.46, 1], hullLight, 0.18);
  patch(b, cell(wing, 4, 1), [0.14, 0.02, 0.42, 0.98], hullLight, 0.18);
  seam(b, cell(wing, 4, 1), [0.5, 0.12, 0.92, 0.86], 0.3, hullDeep);

  // Alerón entre dos derivas.
  const deriva: Panel = [v(9.5, 8.3, 23.6), v(9.5, 6.4, 39.8), v(9.5, 23, 41.7), v(9.5, 23, 34.7)];
  slab(b, deriva, v(-0.7, 0, 0), [hull, hullDeep, hullLight]);
  mark(b, '72', deriva, [0.62, 0.5], v(0, 0, -1), 1.2, hullLight);
  const top: Panel = [v(0, 23.4, 34.6), v(0, 23.4, 41.8), v(9.6, 23.4, 41.8), v(9.6, 23.4, 34.6)];
  slab(b, top, v(0, -0.8, 0), [hull, hullDeep, hullLight]);
  for (const [w0, w1] of [[0, 0.16], [0.34, 0.46], [0.64, 0.8]] as const) patch(b, top, [0, w0, 1, w1], accent, 0.16);
  b.lamp(0, 22.9, 42, 6, 0.7, 0.5, 0xff3a2a);

  // Popa negra con los dos reactores.
  b.boxes(0, 5.7, 39.6, 17, 0.8, 1, hullLight);
  machinery(b, [v(9.8, -2.6, 39.8), v(12, -2.6, 39.8), v(11.4, 0.6, 39.8), v(9.8, 3.6, 39.8)], 1, 4);
  for (let i = 0; i < 3; i++) b.boxes(0, -3 + i * 0.7, 39.6, 20, 0.3, 0.5, i % 2 ? metal : dark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const TEJON: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
