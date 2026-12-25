import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { drumNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Un reactor enorme, a ras de suelo. */
const NOZZLES: readonly Nozzle[] = [{ x: 0, y: 1.3, z: 42.4, radius: 4.6 }];

/** Rojo carmín con galones amarillos en el morro. */
const PAINT: Paint = { hull: 0xd8101c, hullDeep: 0x860812, hullLight: 0xf2e8e2, accent: 0xf2d61c };

/**
 * Cardenal: dardo larguísimo de morro romo, con una toma de aire en el cuello y la cabina muy atrás. Lleva una deriva alta en
 * la cola y, al final de dos alas finas, dos paneles verticales a ras de suelo, los tres con el canto amarillo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.72), coal = 0x17181c;

  const rows = body(b, [
    [-59, [0, 0.1], [3, 0], [3.2, -0.2], [3, -0.6], [0, -0.7]],
    [-47, [0, 2.3], [3.8, 2.1], [5.6, -1.4], [6.3, -4], [0, -4]],
    [-32, [0, 5.3], [4, 5.1], [7.2, 0.2], [7.9, -4], [0, -4]],
    [-30.2, [0, 9], [3.9, 8.8], [7.4, 0.5], [8.2, -4], [0, -4]],
    [-17, [0, 9], [3.3, 8.8], [8.8, 1], [9.5, -4], [0, -4]],
    [-13.6, [0, 7.5], [3.9, 7.3], [9.2, 1.1], [9.8, -4], [0, -4]],
    [0, [0, 8.6], [5.6, 8.5], [10.2, 1.4], [10.8, -4], [0, -4]],
    [18.4, [0, 9.1], [7.6, 9], [11.4, 1.8], [11.8, -4], [0, -4]],
    [25.8, [0, 16.1], [5.4, 15.9], [11.8, 1.9], [11.6, -4], [0, -4]],
    [35.6, [0, 15], [5.3, 14.8], [11, 1.8], [11, -4], [0, -4]],
    [40.4, [0, 14.4], [5.2, 14.2], [6.8, 6.6], [7.4, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : i === 2 && k === 0 ? dark : k === 2 ? (i % 2 ? hullDeep : shade(hull, 0.84)) : k === 1 ? (i % 2 ? hull : lit) : i === 5 ? coal : i % 2 ? lit : hull), hullDeep, 0x26282e);
  // Galones amarillos del morro: rodean lomo y costado.
  for (const [i, u0, u1] of [[0, 0.36, 0.48], [0, 0.56, 0.82], [1, 0.26, 0.42], [1, 0.52, 0.66], [1, 0.78, 0.9]] as const) for (const k of [0, 1, 2]) patch(b, cell(rows, i, k), [u0, 0, u1, 1], accent, 0.16);
  slats(b, cell(rows, 2, 0), [0.02, 0, 0.98, 0.94], 3, true, hull);
  for (const k of [0, 1]) patch(b, cell(rows, 3, k), [0.36, 0, 0.84, k ? 0.62 : 1], hullLight, 0.18);
  mark(b, '36', cell(rows, 3, 0), [0.6, 0], v(-1, 0, 0), 0.95, hullDeep, [1]);
  mark(b, 'CARDINAL', cell(rows, 6, 2), [0.42, 0.48], v(0, 0, -1), 0.95, hullLight);
  for (const i of [4, 5]) seam(b, cell(rows, i, 1), [0.1, 0.14, 0.9, 0.86], 0.28, hullDeep);
  seam(b, cell(rows, 6, 1), [0.06, 0.2, 0.92, 0.84], 0.28, hullDeep);
  mark(b, '36', cell(rows, 8, 1), [0.5, 0.42], v(0, 0, -1), 1.75, hullLight);
  for (let i = 0; i < 4; i++) patch(b, cell(rows, 7, 1), [0.3, 0.3 + i * 0.14, 0.9, 0.36 + i * 0.14], dark, 0.2);

  glazing(b, [
    [-2.8, [0, 9.6], [2.8, 9.5], [3.4, 9]],
    [9, [0, 15.2], [4.4, 14.8], [6.7, 9.4]],
    [18.4, [0, 15.8], [5, 15.5], [7.8, 9.3]],
    [25.8, [0, 16.3], [5.4, 16.1], [5.7, 15.8]],
  ], { tint: 0x2c3f8a, frame: 0x24222a, posts: [1, 2] });

  // Cola: voladizo sobre el reactor.
  const tail = body(b, [
    [25.8, [0, 16.2], [5.4, 16], [5.5, 15.8], [5.5, 9]], [40.4, [0, 14.5], [5.3, 14.3], [6, 11], [6.6, 7]], [45.4, [0, 13.4], [5, 13.2], [5.2, 11], [5.2, 8.6]],
  ], (i, k) => (k === 0 ? (i ? hull : lit) : hullDeep), undefined);
  b.both(tail[2][0], tail[2][1], tail[2][3], v(0, 8.6, 45.4), hullDeep);
  b.both(v(0, 8.6, 45.4), tail[2][3], tail[1][3], v(0, 7, 40.4), low);
  seam(b, cell(tail, 0, 0), [0.12, 0.2, 0.6, 0.84], 0.3, hullDeep);
  b.lamp(0, 11, 45.6, 6, 1, 0.5, 0xff3a2a);
  for (let i = 0; i < 4; i++) b.boxes(6.4 - i * 0.05, -2.8 + i * 2.2, 40.6, 1.4, 0.8, 0.6, i % 2 ? metal : metalDark);

  // Deriva y paneles, con el canto de ataque amarillo.
  const deriva: Panel = [v(0.5, 15, 31), v(0.5, 13.2, 44.6), v(0.5, 29.4, 49.6), v(0.5, 29.4, 42.6)];
  slab(b, deriva, v(-1, 0, 0), [hull, hull, accent], true);
  for (const side of [1, -1]) {
    const x = side * 0.66;
    b.quad(v(x, 15, 31), v(x, 15, 33), v(x, 27.8, 43), v(x, 29.4, 42.6), accent);
    b.quad(v(x, 29.4, 42.6), v(x, 27.8, 42.4), v(x, 27.8, 49.2), v(x, 29.4, 49.6), accent);
  }
  mark(b, '36', deriva, [0.56, 0.3], v(0, 0, -1), 0.95, hullLight);
  const wing: Panel = [v(11.4, 1.9, 25), v(11.2, 1.9, 36), v(25.4, 0.4, 36), v(25.4, 0.4, 28)];
  slab(b, wing, v(0, -0.9, 0), [hull, low, hullLight]);
  for (const u of [0.22, 0.78]) patch(b, wing, [u, 0, u + 0.16, 1], hullLight, -0.16);
  const shield: Panel = [v(26.2, -4, 9.6), v(26.2, -4, 41.2), v(26, 3, 45), v(25.8, 7.4, 20.4)];
  slab(b, shield, v(-0.9, 0, 0), [hull, hullDeep, accent]);
  for (const x of [26.36, 25]) {
    b.both(v(x, -4, 9.6), v(x, -4, 12), v(x, 6, 21), v(x - 0.4, 7.4, 20.4), accent);
    b.both(v(x - 0.4, 7.4, 20.4), v(x - 0.1, 6, 20.8), v(x, 1.7, 44.2), v(x - 0.2, 3, 45), accent);
  }
  mark(b, '36', shield, [0.6, 0.4], v(0, 0, -1), 1.4, hullLight);
  b.lamp(26, 3.4, 43.6, 0.8, 0.6, 1.4, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CARDENAL: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
