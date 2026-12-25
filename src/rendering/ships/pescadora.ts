import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang, slats } from './decals';
import { body, cell, glazing, patchThrough, slab } from './forms';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -14, y: 1, z: 44, radius: 3.8 },
  { x: 14, y: 1, z: 44, radius: 3.8 },
  { x: 0, y: 1.2, z: 44, radius: 3.8 },
];

/** Azul petróleo con el lomo naranja. */
const PAINT: Paint = { hull: 0x1c5674, hullDeep: 0x0e3046, hullLight: 0xf4c21c, accent: 0xf08a1c };

/**
 * Águila pescadora: morro afilado, cabina negra tallada en un lomo naranja y dos pontones anchos con la toma de aire en el
 * frente. En la cola, tres derivas iguales echadas hacia atrás, a rayas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.2), low = shade(hullDeep, 0.72), rust = shade(accent, 0.72), white = 0xf2f0e8;

  const nose = body(b, [
    [-54.6, [0, 1.9], [0.3, 1.8], [0.4, 1.6], [0.3, 1.4], [0, 1.4]],
    [-43.2, [0, 6.2], [1.8, 5.8], [4.6, 2], [3.9, -2.2], [0, -2.2]],
    [-26, [0, 9.2], [2.9, 8.8], [7.9, 3.4], [7.4, -3.1], [0, -3.2]],
    [-15.5, [0, 9.6], [5.4, 9], [10.2, 5.4], [9.9, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? (i % 2 ? hullDeep : low) : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? lit : hull), low);
  seam(b, cell(nose, 1, 1), [0.14, 0.16, 0.94, 0.86], 0.28, hullDeep);
  // Garras pintadas a los lados del morro.
  for (let i = 0; i < 4; i++) fang(b, cell(nose, i < 2 ? 1 : 2, 2), [i < 2 ? 0.94 - i * 0.24 : 0.86 - (i - 2) * 0.4, 0.96], [i < 2 ? 0.7 - i * 0.24 : 0.5 - (i - 2) * 0.4, 0.12], i < 2 ? 0.14 : 0.22, i % 2 ? white : 0xd8222a);
  mark(b, '61', cell(nose, 1, 0), [0.62, 0], v(-1, 0, 0), 0.6, hullLight, [1]);
  b.lamp(3.6, 3.4, -45, 0.5, 0.5, 1.4, 0xffe6a0);

  // Lomo naranja con dos nervios que bajan hasta la popa.
  const cowl = body(b, [
    [-26, [0, 9.1], [2.9, 9], [3.1, 8.7]],
    [-12.5, [0, 10], [6.3, 9.9], [10.8, 5.6]],
    [-8, [0, 10.3], [6.9, 10.2], [11.1, 6.2]],
    [2.8, [0, 16.5], [4.5, 16.4], [11.5, 7.4]],
    [21, [0, 15.1], [7.9, 15], [12.4, 9.5]],
    [23, [0, 14.9], [8.1, 14.8], [12.2, 9.4]],
  ], (i, k) => (k ? (i % 2 ? shade(accent, 0.86) : accent) : i === 3 ? shade(accent, 1.08) : accent));
  b.both(v(8.1, 14.8, 23), v(8.2, 6.9, 43.4), v(12.2, 9.4, 23), v(12.2, 9.4, 23), accent);
  b.both(v(8.1, 14.8, 23), v(6.5, 10, 23), v(8.1, 6.9, 43.4), v(8.1, 6.9, 43.4), rust);
  b.both(v(0, 14.9, 23), v(8.1, 14.8, 23), v(6.5, 10, 23), v(0, 10, 23), rust);
  slats(b, [v(0, 14, 23.1), v(0, 10.6, 23.1), v(6.2, 10.6, 23.1), v(6.6, 14, 23.1)], [0, 0, 1, 1], 3, false, metalDark);
  const deck: Panel = [v(0, 10, 23), v(0, 6.9, 43.4), v(8.1, 6.9, 43.4), v(6.5, 10, 23)];
  b.both(...deck, hullDeep);
  seam(b, deck, [0.1, 0.16, 0.9, 0.84], 0.3, low);
  seam(b, cell(cowl, 3, 0), [0.12, 0.12, 0.92, 0.84], 0.34, rust);
  seam(b, cell(cowl, 3, 1), [0.1, 0.14, 0.92, 0.8], 0.34, rust);
  mark(b, '61', cell(cowl, 3, 0), [0.5, 0], v(-1, 0, 0), 1.2, hullDeep, [1]);

  glazing(b, [
    [-26, [0, 9.4], [1.8, 9.3], [2.9, 8.9]], [-12.5, [0, 15.1], [2.9, 14.7], [6.3, 10]], [-8, [0, 15.7], [3.4, 15.3], [7, 10.3]], [2.8, [0, 16.8], [4.4, 16.7], [4.7, 16.4]],
  ], { tint: 0x0d2c44, frame: 0x14161c, posts: [1, 2] });

  // Pontones: boca negra, tapa con ranuras y costado con el dorsal.
  const pod = body(b, [
    [-15.5, [10.2, 5.5], [24.6, 5, 5.7], [27.2, -4, 5.7], [9.9, -4], [0, -4]],
    [2, [11.3, 7], [24.1, 6.2], [26.9, -4], [10, -4], [0, -4]],
    [23, [12.2, 9.4], [23.5, 7.4], [26.4, -4], [10, -4], [0, -4]],
    [37, [9.4, 8], [20.8, 6.8], [22.6, -4], [10, -4], [0, -4]],
    [43.4, [8.2, 6.9], [18.4, 6.2, -0.4], [21.4, -4, -4.6], [10, -4, -4.6], [0, -4, -4.6]],
  ], (i, k) => (k > 1 ? hullDark : k ? (i % 2 ? hullDeep : shade(hullDeep, 1.2)) : i % 2 ? lit : hull), undefined, 0x1a1c21);
  const mouth: Panel = [v(10.2, 5.4, -15.5), v(9.9, -4, -15.5), v(27.2, -4, -9.8), v(24.6, 5, -9.8)];
  b.both(...mouth, 0x0e0f13);
  for (let i = 0; i < 4; i++) b.beam(between(mouth[0], mouth[1], (i + 0.5) / 4), between(mouth[3], mouth[2], (i + 0.5) / 4), 0.6, 0.8, metalDark, metal);
  frame(b, [mouth[0], mouth[3], mouth[2]], 0.6, hullDeep);
  for (const w of [0.34, 0.7]) for (let i = 0; i < 7; i++) patch(b, cell(pod, i < 4 ? 0 : 1, 0), i < 4 ? [0.34 + i * 0.16, w, 0.42 + i * 0.16, w + 0.22] : [0.06 + (i - 4) * 0.14, w, 0.13 + (i - 4) * 0.14, w + 0.22], dark, 0.2);
  seam(b, cell(pod, 1, 0), [0.5, 0.14, 0.94, 0.86], 0.32, hullDeep);
  seam(b, cell(pod, 2, 0), [0.08, 0.2, 0.92, 0.84], 0.32, hullDeep);
  mark(b, '61', cell(pod, 1, 1), [0.4, 0.5], v(0, 0, -1), 1.8, hullLight);
  mark(b, 'OSPREY', cell(pod, 2, 1), [0.5, 0.5], v(0, 0, -1), 0.8, hullLight);
  rivets(b, cell(pod, 0, 1), 5, 1, 0.16, low);

  // Tres derivas a rayas.
  for (const x of [0, 13]) {
    const deriva: Panel = [v(x + 0.4, 8, 28.4), v(x + 0.4, 6.4, 43.2), v(x + 0.4, 26.2, 50), v(x + 0.4, 26.2, 42.7)];
    slab(b, deriva, v(-0.8, 0, 0), [accent, accent, hullDeep], x === 0);
    if (x) patchThrough(b, deriva, [0.5, 0, 0.84, 1], hullDeep, 0.8);
    else for (const s of [0.56, -0.56]) b.quad(v(s, 7.2, 35.8), v(s, 6.6, 40.8), v(s, 26.2, 48.8), v(s, 26.2, 46.4), hullDeep);
    if (x) mark(b, '61', deriva, [0.66, 0.4], v(0, 0, -1), 0.8, hullLight);
  }
  b.lamp(13, 25.6, 50, 0.7, 1.2, 0.5, 0xff3a2a);

  // Popa inclinada y acanalada.
  for (let i = 0; i < 6; i++) b.boxes(0, -3.2 + i * 1.7, 39.4 + i * 0.76, 40 - i * 0.9, 0.5, 0.6, i % 2 ? metal : metalDark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const PESCADORA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
