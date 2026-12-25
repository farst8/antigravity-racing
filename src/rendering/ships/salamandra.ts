import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, slab } from './forms';
import type { Panel } from './parts';
import { darkNozzle, frame, mark, patch, seam, shade, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -5.6, y: 4.6, z: 35, radius: 3.1 },
  { x: 5.6, y: 4.6, z: 35, radius: 3.1 },
  { x: -13.2, y: 2.4, z: 37, radius: 2.4 },
  { x: 13.2, y: 2.4, z: 37, radius: 2.4 },
];

/** Rosa encendido que arde en amarillo hacia la popa. */
const PAINT: Paint = { hull: 0xdc3c90, hullDeep: 0x96205e, hullLight: 0xf68ac0, accent: 0xf6d21a };

/**
 * Salamandra: casco de lancha rápida, muy ancho y de faldones largos. El parabrisas sube desde la proa hasta el lomo, dos
 * tomas de aire lo flanquean y, detrás, una sola aleta enorme cuelga de la popa entre llamas pintadas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.12), low = shade(hullDeep, 0.8), red = 0xd8231c, coal = 0x22242a;

  const rows = body(b, [
    [-50, [0, -2.3], [4.9, -2.4], [5, -2.6], [5, -2.7], [5.2, -2.9], [0, -3]],
    [-40, [0, 7.2], [5, 7], [6.4, 5.4], [9.8, 2.4], [14.5, -2.8], [0, -3.1]],
    [-30, [0, 12.8], [5, 12.4], [5.9, 8.8], [11.2, 5.6], [18.7, -2.8], [0, -3.2]],
    [-23, [0, 16.4], [5, 16.1], [6.3, 10], [13.6, 6.4], [21.6, -2.8], [0, -3.3]],
    [-15.4, [0, 17.7], [5, 17.4], [6.6, 11.2], [16, 7.4], [24.5, -2.8], [0, -3.4]],
    [-8, [0, 18.4], [4.9, 18.2], [7.2, 12], [16.6, 7.8], [25, -2.8], [0, -3.5]],
    [13.6, [0, 16.2], [5.6, 15.9], [7.9, 11.6], [18.2, 8], [26.9, -2.8], [0, -3.7]],
    [24.4, [0, 15], [6.1, 14.8], [9, 10.6], [18.6, 7], [25.4, -2.6], [0, -4]],
    [29.4, [0, 11.9], [6.2, 11.8], [9, 9.4], [18, 6], [24.4, -2.1], [0, -4, -1.6]],
    [32, [0, 10], [6.4, 9.9], [9, 8.5, 1], [17.1, 3.7, 5], [24.3, -2, -2.4], [0, -4, -4]],
  ], (i, k) => {
    if (k === 4) return hullDark;
    if (i > 6) return k === 0 ? accent : k === 3 ? shade(accent, 0.82) : k === 1 ? shade(accent, 0.9) : shade(accent, 1.04);
    return k === 0 ? (i % 2 ? hull : lit) : k === 1 ? hullDeep : k === 2 ? (i % 2 ? lit : hull) : i % 2 ? hull : shade(hull, 0.9);
  }, hullDeep, coal);
  // Llamas: lenguas rojas y amarillas que avanzan sobre el rosa, y otras rosas que entran en el amarillo.
  for (const [k, count] of [[0, 2], [2, 3], [3, 5]] as const) for (let j = 0; j < count; j++) {
    const w = (j + 0.5) / count, reach = 0.1 + ((j * 7 + k * 3) % 5) * 0.09, size = 0.86 / count;
    tongue(b, cell(rows, 6, k), [1.04, w], [reach, w + 0.06], size, red, 0.17);
    tongue(b, cell(rows, 6, k), [1.04, w], [reach + 0.34, w + 0.04], size * 0.7, accent, 0.24);
    tongue(b, cell(rows, 7, k), [0.86, w + 0.08], [0.1, w + 0.02], size * 0.36, red, 0.17);
  }
  // Placas, dorsal y rejilla de proa.
  for (let i = 1; i < 6; i++) seam(b, cell(rows, i, 3), [0.05, 0.1, 0.95, 0.9], 0.28, i % 2 ? hullDeep : hullLight);
  seam(b, cell(rows, 1, 2), [0.1, 0.1, 0.9, 0.86], 0.28, hullDeep);
  mark(b, '66', cell(rows, 3, 3), [0.5, 0.5], v(0, 0, -1), 1.35, white);
  mark(b, '66', cell(rows, 0, 0), [0.62, 0], v(-1, 0, 0), 0.95, white, [1]);
  slats(b, cell(rows, 0, 0), [0.1, 0, 0.32, 0.72], 2, false, 0x5a1a3c);
  seam(b, cell(rows, 5, 0), [0.06, 0.16, 0.62, 0.8], 0.3, hullDeep);
  patch(b, cell(rows, 5, 0), [0.7, 0.2, 0.86, 0.76], dark, 0.2);
  frame(b, rows.map((r) => r[4]), 0.6, low);

  // Parabrisas: un cristal al frente y un triángulo largo a cada lado.
  const glass = body(b, [
    [-41, [0, 7.4], [4.9, 7.2], [5.2, 6.8]], [-32, [0, 12.2], [5.1, 11.9], [5.9, 8.7]], [-23, [0, 16.9], [5.1, 16.6], [6.5, 10.1]],
  ], (i, k) => (k ? 0x18245e : i ? 0x32489a : 0x263a82));
  b.both(glass[2][1], v(5.2, 17.6, -15.4), v(6.8, 11.4, -15.4), glass[2][2], 0x18245e);
  frame(b, [v(0, 7.4, -41), glass[0][1], glass[1][1], glass[2][1], v(0, 16.9, -23)], 0.7, 0x2a2430);
  frame(b, [glass[0][2], glass[2][2], v(6.8, 11.4, -15.4), glass[2][1]], 0.6, 0x2a2430);
  b.beam(v(-5.1, 12.1, -32), v(5.1, 12.1, -32), 0.6, 0.6, 0x2a2430, metalDark, false);

  // Tomas de aire: rampa de láminas delante, lomo en cuña y salida negra detrás.
  const pod = body(b, [
    [-15.4, [6.7, 11.3], [10, 9.9], [15.9, 7.7], [16.1, 7.4], [7, 10]],
    [-9, [7.3, 12], [10.2, 14], [16.2, 11.6], [17, 7.9], [7.4, 11]],
    [4, [7.8, 12], [10.4, 13.8], [16.8, 11.3], [17.8, 7.9], [7.8, 11]],
    [16.8, [8, 11.8], [10.7, 13.3], [17.4, 10.8], [18.4, 7.8], [8, 11]],
  ], (i, k) => (i === 0 ? dark : k === 1 ? (i % 2 ? lit : hullLight) : k === 0 ? hullDeep : hull), undefined, dark);
  slats(b, cell(pod, 0, 1), [0.06, 0.04, 0.96, 0.96], 5, false, hull);
  seam(b, cell(pod, 1, 1), [0.1, 0.14, 0.9, 0.84], 0.28, hullDeep);
  for (let i = 0; i < 3; i++) patch(b, cell(pod, 2, 1), [0.2 + i * 0.16, 0.24, 0.28 + i * 0.16, 0.76], dark, 0.2);
  frame(b, [pod[3][0], pod[3][1], pod[3][2]], 0.6, metal);

  // Aleta única, colgada de la popa.
  const fin: Panel = [v(0.6, 9.4, 32), v(0.6, 10, 48), v(0.6, 32.8, 48), v(0.6, 27, 34)];
  slab(b, [v(0.6, 14, 24.4), v(0.6, 19.4, 25), v(0.6, 33.5, 42), v(0.6, 32.7, 48), v(0.6, 10, 48), v(0.6, 8, 42), v(0.6, 9.4, 33)], v(-1.2, 0, 0), [hull, hull, hullLight], true);
  for (const side of [1, -1]) {
    const x = 0.6 * side, at = (y: number, z: number, lift: number): Vec3 => v(x + lift * side, y, z);
    b.quad(at(10, 48, 0.1), at(32.7, 48, 0.1), at(32.9, 45.6, 0.1), at(9.2, 45.4, 0.1), accent);
    for (let i = 0; i < 7; i++) {
      const y = 11 + i * 3.1, tip = 38.4 + ((i * 5) % 4) * 1.6;
      b.quad(at(y - 1.6, 45.6, 0.12), at(y + 1.7, 45.6, 0.12), at(y + 0.9, 42.4, 0.12), at(y + 0.2, tip, 0.12), red);
      b.quad(at(y - 1.1, 45.6, 0.2), at(y + 1.2, 45.6, 0.2), at(y + 0.7, 43.8, 0.2), at(y + 0.2, tip + 3, 0.2), accent);
    }
  }
  mark(b, 'SALAMANDER', fin, [0.26, 0.34], v(0, 0, -1), 0.42, white);
  b.lamp(0, 33.4, 46.4, 0.9, 0.7, 2, 0xff3a2a);

  // Popa negra, tendida hacia atrás, entre dos rejillas.
  for (const x of [9.4]) b.boxes(x, 4, 33.4, 0.8, 7, 1, metalDark);
  for (let i = 0; i < 3; i++) b.boxes(17.6, -0.6 + i * 1.2, 32.6 + i * 0.7, 4.4 - i, 0.5, 0.8, metalDark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const SALAMANDRA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
