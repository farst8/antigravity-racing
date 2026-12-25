import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { darkNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.5, y: 1.2, z: 41, radius: 2.4 },
  { x: 8.5, y: 1.2, z: 41, radius: 2.4 },
  { x: -2.9, y: 1.2, z: 41, radius: 2.4 },
  { x: 2.9, y: 1.2, z: 41, radius: 2.4 },
];

/** Rojo oscuro anillado en negro, hombros blancos y alerón amarillo. */
const PAINT: Paint = { hull: 0xb01424, hullDeep: 0x6a0a14, hullLight: 0xf1e6e0, accent: 0xf2d61c };

/**
 * Coralillo: morro en punta entre dos colmillos anillados que salen de los hombros. El lomo lleva los mismos anillos, con una
 * toma de aire detrás, y sobre la popa se levanta un alerón ancho con las puntas dobladas hacia abajo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.7), coal = 0x16171b;

  const neck = body(b, [
    [-52, [0, 0], [2, -0.1], [2.3, -0.3], [2, -0.6], [0, -0.7]],
    [-37.6, [0, 4.6], [2.6, 4.4], [5.8, 1.8], [4.2, -1.8], [0, -1.9]],
    [-24, [0, 5.6], [5.4, 5.4], [8.2, 3], [6.8, -3], [0, -3.1]],
    [-9, [0, 6.6], [8.7, 6.4], [9.6, 4], [9, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? hullDeep : k === 0 ? lit : i % 2 ? hull : lit), hullDeep);
  seam(b, cell(neck, 0, 0), [0.3, 0.16, 0.92, 0.84], 0.26, hullDeep);
  mark(b, '17', cell(neck, 0, 0), [0.74, 0], v(-1, 0, 0), 0.8, hullLight, [1]);
  for (let i = 0; i < 3; i++) patch(b, cell(neck, 1, 1), [0.2 + i * 0.16, 0.2, 0.28 + i * 0.16, 0.8], coal, 0.2);

  glazing(b, [
    [-37.6, [0, 4.9], [2, 4.8], [2.7, 4.4]],
    [-24, [0, 8.6], [2.7, 8.3], [5.5, 5.5]],
    [-14, [0, 11.2], [3.2, 10.8], [7.7, 6.3]],
    [-8.8, [0, 12.5], [3.5, 12.1], [8.7, 6.6]],
  ], { tint: 0x33509c, frame: 0x26222a, posts: [1, 2, 3] });

  // Lomo anillado, toma de aire y caída hasta la popa.
  const back = body(b, [
    [-8.8, [0, 12.4], [3.6, 12.1], [8.7, 6.5]],
    [2, [0, 12.4], [3.5, 12.1], [8.7, 7.4]],
    [12.8, [0, 12.4], [3.6, 12.1], [8.6, 8.2]],
    [17, [0, 15.2], [3.9, 15], [8.6, 8.2]],
    [28, [0, 11], [5.4, 10.6], [8.6, 7.4]],
    [39.6, [0, 6.6], [8.2, 6.5], [8.7, 6.4]],
  ], (i, k) => (i < 2 ? coal : i === 2 ? (k ? hull : dark) : k ? (i === 3 ? hull : hullDeep) : i === 3 ? lit : hull), undefined);
  for (const i of [0, 1]) for (const k of [0, 1]) for (const u of [0.24, 0.72]) patch(b, cell(back, i, k), [u, 0, u + 0.22, 1], hull, 0.16);
  for (let i = 0; i < 4; i++) b.boxes(0.55 + i * 0.95, 13.7, 14.8, 0.4, 1.7, 2.8, hull);
  seam(b, cell(back, 3, 0), [0.14, 0.14, 0.9, 0.84], 0.3, hullDeep);
  seam(b, cell(back, 4, 0), [0.1, 0.12, 0.9, 0.86], 0.3, hullDeep);

  // Hombros: tramo blanco con ventanas rojas y tramo rojo con el dorsal.
  const hip = body(b, [
    [-9.6, [8.7, 6.5], [17.8, 4.5], [19.5, -1, -2.4], [19.6, -3.9, -5], [0, -4]],
    [6.6, [8.7, 7.8], [19, 5.4], [23.4, 3.2], [23.3, -2.9], [0, -4]],
    [11.6, [8.6, 8.2], [19.4, 5.5], [23.4, 3.9], [23.2, -2.9], [0, -4]],
    [28, [8.6, 7.4], [18, 4.6], [19.8, 3.4], [19, -3.4], [0, -4]],
    [39.6, [8.7, 6.4], [15.8, 3.4, 1.6], [16.7, 3, 2.4], [14, -4, -1.2], [0, -4, -1.2]],
  ], (i, k) => (k === 3 ? hullDark : i < 1 ? (k === 0 ? hullLight : k === 1 ? shade(hullLight, 0.9) : shade(hullLight, 0.76)) : k === 0 ? (i === 1 ? hullLight : i % 2 ? hull : lit) : k === 1 ? hull : i === 2 ? hullDeep : low));
  patch(b, cell(hip, 0, 0), [0.3, 0, 0.7, 0.66], hull, 0.18);
  patch(b, cell(hip, 0, 0), [0.42, 0, 0.58, 0.52], hullLight, 0.26);
  patch(b, cell(hip, 1, 0), [0.62, 0, 1, 1], hull, 0.18);
  fang(b, cell(hip, 0, 2), [0.98, 0.98], [0.5, 0.02], 0.6, hull);
  seam(b, cell(hip, 2, 2), [0.06, 0.14, 0.9, 0.86], 0.3, hull);
  mark(b, '17', cell(hip, 2, 0), [0.46, 0.5], v(0, 0, -1), 1.75, hullLight);
  mark(b, 'CORAL', cell(hip, 3, 2), [0.5, 0.5], v(0, 0, -1), 0.7, hullLight);
  b.lamp(23.6, 3.4, 9, 0.5, 0.8, 1.6, 0xffb03a);

  // Colmillos anillados.
  const claw = body(b, [
    [-39.4, [12.3, 1.3], [12.6, 1.3], [12.8, 0.8], [12.3, 0.8], [12.3, 1.3]],
    [-25, [10.6, 4], [15, 3], [16.2, -1.6], [11, -1.7], [10.6, 4]],
    [-9.6, [8.7, 6.5], [17.8, 4.5], [19.6, -3.9, -5], [9.6, -3.9, -5], [8.7, 6.5]],
  ], (_, k) => (k === 2 ? low : k === 1 ? hullDeep : k === 0 ? lit : hull));
  for (const i of [0, 1]) for (const k of [0, 1, 3]) for (let j = 0; j < 3; j++) patch(b, cell(claw, i, k), [(j + 0.5) / 3, 0, (j + 0.92) / 3, 1], coal, 0.18);

  // Popa negra inclinada.
  b.both(v(0, 6.6, 39.6), v(8.7, 6.4, 39.6), v(8.7, -4, 38.4), v(0, -4, 38.4), 0x24262c);
  b.both(v(8.7, 6.4, 39.6), v(16.7, 3, 42), v(14, -4, 38.4), v(8.7, -4, 38.4), 0x1b1d22);
  for (let i = 0; i < 3; i++) b.boxes(4.4, -3.2 + i * 0.9, 39 + i * 0.1, 7, 0.4, 0.5, i % 2 ? metal : metalDark);
  b.beam(v(-8.8, 6.7, 39.8), v(8.8, 6.7, 39.8), 0.7, 0.6, metal, metal, false);

  // Alerón: plano central, puntas dobladas y dos montantes en uve.
  const flat: Panel = [v(0, 17, 34), v(0, 17, 40.6), v(11.4, 17, 40.6), v(11.4, 17, 34)], tip: Panel = [v(11.4, 17, 34), v(11.4, 17, 40.6), v(14.8, 10.7, 40.6), v(14.8, 10.7, 34.8)];
  slab(b, flat, v(0, -0.8, 0), [accent, hullDeep, accent]);
  slab(b, tip, v(-0.7, -0.4, 0), [accent, hullDeep, accent]);
  for (const p of [flat, tip]) for (const u of [0.24, 0.62]) patch(b, p, [u, 0, u + 0.1, 1], hull, 0.18);
  slab(b, [v(3, 10.6, 28), v(5.2, 6.8, 37.6), v(8.8, 16.8, 40), v(7.6, 16.8, 31.6)], v(-0.8, 0.2, 0), [hull, hullDeep, accent]);
  b.lamp(14.9, 11.2, 40.2, 0.6, 1, 1, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CORALILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
