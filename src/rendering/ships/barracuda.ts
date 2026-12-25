import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { bolt } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { between, drumNozzle, mark, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Un único reactor grande en el centro del ancla. */
const NOZZLES: readonly Nozzle[] = [{ x: 0, y: 11, z: 40.2, radius: 5.4 }];

/** Azul noche con rayos cian y rotulación amarilla. */
const PAINT: Paint = { hull: 0x2b2f78, hullDeep: 0x14163c, hullLight: 0xf4e01c, accent: 0x1fe4f2 };

/**
 * Barracuda: cuerpo de aguja que se abre atrás en tres aletas gruesas iguales, una hacia arriba y dos hacia los lados, como un
 * ancla. El reactor queda en el cruce de las tres y un rayo cian recorre cada aleta.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.24), low = shade(hullDeep, 0.8);

  const rows = body(b, [
    [-47.2, [0, 4.8], [3, 4.7], [3.4, 3.6], [3, 1.8], [0, 1.8]],
    [-40, [0, 7], [3, 6.9], [4.6, 3.9], [4.2, -1.4], [0, -1.5]],
    [-22, [0, 13], [3, 12.8], [8.5, 4.4], [8, -0.2], [0, -0.4]],
    [0.8, [0, 16.8], [4.2, 16], [10.3, 6.8], [9, 0.5], [0, 0.4]],
    [9.4, [0, 20.1], [3.6, 20], [11.1, 8], [9.4, 0.8], [0, 0.7]],
    [13, [0, 20.1], [4, 20], [11.6, 8.5], [9.6, 1], [0, 0.8]],
    [37.4, [0, 20.1], [5.8, 20], [10.9, 9.4], [6, 0.8], [0, 0.6]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? (i % 2 ? hullDeep : low) : k === 1 ? (i % 2 ? hull : lit) : i === 0 ? hullDeep : i % 2 ? hull : lit), hullDeep, 0x2a2c33);
  patch(b, cell(rows, 1, 0), [0.24, 0, 0.62, 1], hullLight, 0.18);
  seam(b, cell(rows, 1, 0), [0.7, 0.12, 0.96, 0.86], 0.26, low);
  // Barbilla: dos aletas de tiburón a ras de suelo.
  slab(b, [v(4.2, 3.2, -40), v(10.3, 2.6, -22.2), v(8.2, 4.2, -22.2)], v(-0.6, -1, 0), [hull, hullDeep, accent]);
  slab(b, [v(4.2, 2.8, -40), v(10.3, 2.4, -22.2), v(9.6, -1.8, -22.2), v(4, -1.5, -40)], v(-1.4, 0, 0), [hullDeep, low, metalDark]);
  bolt(b, cell(rows, 1, 1), [0.04, 0.42], [0.98, 0.36], 4, 0.26, 0.12, accent);
  bolt(b, cell(rows, 2, 1), [0.02, 0.3], [0.6, 0.14], 3, 0.2, 0.09, accent);
  patch(b, cell(rows, 2, 1), [0.5, 0.52, 0.86, 1], hullLight, 0.18);
  patch(b, cell(rows, 2, 2), [0.5, 0, 0.94, 0.94], hullLight, 0.18);
  patch(b, cell(rows, 2, 2), [0.06, 0.1, 0.4, 0.9], shade(hullLight, 0.62), 0.18);
  mark(b, '54', cell(rows, 5, 1), [0.42, 0.52], v(0, 0, -1), 1.75, hullLight);
  seam(b, cell(rows, 5, 1), [0.7, 0.1, 0.95, 0.9], 0.3, hullDeep);
  rivets(b, cell(rows, 3, 1), 4, 2, 0.16, hullDeep);

  glazing(b, [
    [-20, [0, 14], [2.8, 13.8], [3.4, 12.8]], [-8, [0, 16.7], [3.2, 16.4], [5.9, 12.2]], [0.8, [0, 18.6], [3.4, 18.2], [7.2, 12.2]], [9.4, [0, 20.4], [3.5, 20.2], [3.9, 19.6]],
  ], { tint: 0x27409c, frame: 0x1b1c26, posts: [1, 2] });

  // Aleta de arriba: canto delantero negro con costillas y espalda acanalada.
  const front = [v(3.5, 20, 9.4), v(2, 26.3, 13.4), v(2, 36.2, 11.3)], rear = [v(5.8, 20, 37.8), v(4.3, 27.4, 32.6), v(2.8, 36.2, 26.6)];
  const lowSide: Panel = [front[0], rear[0], rear[1], front[1]], topSide: Panel = [front[1], rear[1], rear[2], front[2]];
  b.both(...lowSide, hull);
  b.both(...topSide, lit);
  for (const i of [0, 1]) {
    b.both(front[i], front[i + 1], v(0, front[i + 1].y, front[i + 1].z), v(0, front[i].y, front[i].z), dark);
    b.both(rear[i], rear[i + 1], v(0, rear[i + 1].y, rear[i + 1].z), v(0, rear[i].y, rear[i].z), 0x2f3138);
  }
  b.both(v(0, 36.2, 11.3), v(0, 36.2, 26.6), rear[2], front[2], hullDeep);
  bolt(b, topSide, [0.06, 0.62], [0.94, 0.26], 3, 0.34, 0.16, accent);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9, x = 5.8 - 3 * t, y = 20 + 16.2 * t, z = 37.8 - 11.2 * t;
    b.beam(v(-x + 0.3, y, z + 0.1), v(x - 0.3, y, z + 0.1), 0.7, 0.7, i % 2 ? metal : metalDark, i % 2 ? metal : metalDark, false);
    if (i < 6) b.beam(v(-1.7, 24 + i * 2, 12.6 + (i < 1 ? -0.4 : 0.6 - i * 0.42)), v(1.7, 24 + i * 2, 12.6 + (i < 1 ? -0.4 : 0.6 - i * 0.42)), 0.6, 0.5, metalDark, metalDark, false);
  }

  // Aletas laterales, del mismo grueso que la de arriba.
  const top: Panel = [v(11.6, 8.4, 13), v(10.9, 9.4, 38.6), v(23.2, -1.2, 31), v(25.6, -0.8, 9)], under: Panel = [v(9.6, 1, 13), v(6, 0.8, 38), v(20.6, -4.6, 31), v(22.4, -4, 9.4)];
  b.both(...top, lit);
  b.both(...under, low);
  b.both(top[0], top[3], under[3], under[0], dark);
  b.both(top[3], top[2], under[2], under[3], hullDeep);
  b.both(top[2], top[1], under[1], under[2], 0x2f3138);
  bolt(b, top, [0.08, 0.84], [0.92, 0.68], 4, 0.2, 0.09, accent);
  seam(b, top, [0.1, 0.08, 0.86, 0.46], 0.34, hullDeep);
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.6) / 8.4;
    b.beam(between(top[1], top[2], t), between(under[1], under[2], t), 0.8, 0.8, i % 2 ? metal : metalDark, i % 2 ? metal : metalDark);
    if (i < 6) b.beam(between(top[0], top[3], t), between(under[0], under[3], t), 0.5, 0.6, metalDark, metalDark);
  }
  b.lamp(24.4, -2.4, 9.6, 0.7, 0.7, 1.2, 0xffd070);
  b.lamp(0, 35.4, 27, 1.8, 0.8, 0.6, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BARRACUDA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
