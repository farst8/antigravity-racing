import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { body, cell, machinery, slab, stripe } from './forms';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, patch, rivets, seam, shade, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.8, y: 2.6, z: 39.6, radius: 3.8 },
  { x: 4.8, y: 2.6, z: 39.6, radius: 3.8 },
];

/** Naranja tostado con franjas claras por los costados. */
const PAINT: Paint = { hull: 0xd8601e, hullDeep: 0x96400f, hullLight: 0xf08a4a, accent: 0xf5f0e6 };

/** Lomos en cuña: arranque, punta y pie de atrás, cada uno con profundidad, altura y semiancho. */
const RIDGES: ReadonlyArray<readonly [front: readonly number[], crest: readonly number[], foot: readonly number[]]> = [
  [[-28.7, 12.1, 8.4], [-8.4, 24.6, 7.4], [-12.4, 14.2, 10]],
  [[-12.4, 14.2, 10], [13.2, 24.6, 7.4], [9, 14.2, 10.4]],
  [[9, 14.3, 10.4], [31, 19.7, 7.9], [26.4, 12.2, 10]],
  [[26.4, 12.2, 10], [43.6, 12.5, 7.6], [39.4, 7.6, 10]],
];

/**
 * Armadillo: casco de almendra, ancho y blindado, con un escalón a media popa. Sobre el espinazo se escalonan cuatro lomos en
 * cuña, cada uno con su rejilla negra detrás, y el parabrisas, bajo y tendido, cruza el morro de lado a lado.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.12), low = shade(hullDeep, 0.72);

  const front = body(b, [
    [-46.6, [0, 0.6], [5.2, 0.5], [7, 0], [8.7, -1], [8.8, -2.8], [0, -2.9]],
    [-43.3, [0, 3.2], [6, 3], [10.6, 0.6], [16.2, -2.5], [16.2, -2.8], [0, -2.9]],
    [-38.4, [0, 7.3], [6.8, 7.1], [12, 3.6], [17.8, -2.2], [17.9, -2.8], [0, -2.9]],
    [-28.7, [0, 12.2], [8.4, 12], [15.2, 6.4], [21, -2], [21, -2.8], [0, -2.9]],
    [-12.8, [0, 14.2], [10, 14.2], [20.8, 8.5], [26.3, -2.6], [26.3, -2.8], [0, -2.9]],
    [0, [0, 14.2], [10.3, 14.2], [21.1, 8.8], [27.5, 0.4], [26.3, -2.8], [0, -2.9]],
    [15.4, [0, 14], [10.4, 14], [21.3, 8.8], [28.8, 3.6], [26.4, -2.8], [0, -2.9]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? low : k === 2 ? (i % 2 ? hull : hullDeep) : i % 2 ? lit : hull), low);
  // Tras el escalón el costado cae a plomo y la panza sube hacia la popa.
  const rear = body(b, [
    [15.4, [0, 14], [10.4, 14], [21.2, 8.7], [25.4, 1.6], [26.3, -2.8], [0, -2.9]],
    [27.4, [0, 12.2], [9.9, 12.1], [20.2, 7.8], [24.4, 1.8], [26, -2.7], [0, -2.9]],
    [40.6, [0, 7.6, -1.2], [10, 7.5, -1.2], [16.4, 5.4], [18.8, 4.2], [18.8, 4], [0, -2.9, -3.2]],
  ], (i, k) => (k === 4 ? low : k === 3 ? hullDeep : k === 2 ? (i ? hullDeep : hull) : i ? hull : lit));
  slab(b, [front[6][2], front[6][3], front[6][4], v(21, 0, 15.4)], v(0, 0, 0.7), [hullDeep, 0x1c1d22, metal]);
  // Franjas claras de proa a popa y placas remachadas.
  stripe(b, front, 1, 0.3, 0.44, hullLight, 2);
  stripe(b, front, 1, 0.62, 0.72, hullLight, 2);
  stripe(b, front, 2, 0.06, 0.14, hullLight, 0);
  stripe(b, rear, 1, 0.3, 0.44, hullLight);
  stripe(b, rear, 1, 0.62, 0.72, hullLight);
  for (let i = 3; i < 6; i++) seam(b, cell(front, i, 2), [0.06, 0.2, 0.94, 0.86], 0.3, i % 2 ? hullDeep : lit);
  rivets(b, cell(front, 4, 2), 6, 2, 0.12, hullLight);
  rivets(b, cell(front, 5, 2), 6, 2, 0.12, hullLight);
  mark(b, '30', cell(rear, 0, 2), [0.54, 0.52], v(0, 0, -1), 1.4, accent);
  mark(b, '30', cell(front, 1, 0), [0.5, 0], v(-1, 0, 0), 0.92, accent, [1]);
  for (const u of [0.36, 0.52, 0.68]) tongue(b, cell(front, 4, 2), [u + 0.14, 0.62], [u - 0.12, 0.34], 0.16, dark);

  // Parabrisas de lado a lado: dos cristales al frente y un triángulo a cada costado.
  const up = (p: Vec3, k = 0.22): Vec3 => v(p.x + k * 0.6, p.y + k, p.z), [a, c, d] = [up(front[2][1]), up(front[3][1]), up(v(15, 6.2, -29.8))];
  b.both(v(0, 7.6, -38.4), v(0, 12.5, -28.7), c, a, 0x23367c);
  b.both(v(0, 10, -33.6), v(0, 12.5, -28.7), c, v(7.7, 9.8, -33.6), 0x31489a);
  b.both(a, c, d, d, 0x18265c);
  frame(b, [v(0, 7.6, -38.4), a, d, c, v(0, 12.5, -28.7)], 0.7, 0x24252b);
  b.beam(v(0, 7.8, -38.2), v(0, 12.6, -28.8), 0.6, 0.6, 0x24252b, metalDark, false);
  // Boca de proa.
  b.boxes(0, -1.4, -46.4, 15, 1.4, 1.2, dark);
  for (const x of [2.4, 6]) b.lamp(x, -0.1, -46.8, 1.6, 0.6, 0.5, 0xffc94a);

  // Lomos.
  RIDGES.forEach(([[z0, y0, w0], [z1, y1, w1], [z2, y2, w2]], i) => {
    const top: Panel = [v(0, y0, z0), v(0, y1, z1), v(w1, y1, z1), v(w0, y0, z0)], back: Panel = [v(0, y1, z1), v(w1, y1, z1), v(w2, y2, z2), v(0, y2, z2)];
    b.both(...top, i % 2 ? lit : hull);
    b.both(v(w0, y0, z0), v(w1, y1, z1), v(w2, y2, z2), v(w2, y2, z2), hullDeep);
    b.both(...back, 0x1a1b20);
    for (let j = 1; j < 5; j++) {
      const t = j / 5, w = w1 + (w2 - w1) * t - 0.3;
      b.beam(v(-w, y1 + (y2 - y1) * t, z1 + (z2 - z1) * t + 0.2), v(w, y1 + (y2 - y1) * t, z1 + (z2 - z1) * t + 0.2), 0.5, 1, 0x8a4418, hull, false);
    }
    b.beam(v(-w1, y1, z1), v(w1, y1, z1), 0.7, 0.7, hullLight, hullLight, false);
    if (i < 3) patch(b, top, [0.36, 0.3, 0.6, 0.62], accent, 0.2);
    if (i < 3) patch(b, top, [0.66, 0.3, 0.72, 0.62], accent, 0.2);
    seam(b, top, [0.1, 0.12, 0.92, 0.84], 0.3, hullDeep);
  });
  b.lamp(0, 13, 43.4, 3, 0.6, 0.8, 0xff3a2a);

  // Popa negra entre los costados, con las dos bocas juntas en el centro.
  const stern: Panel = [v(0, 7.4, 39.4), v(10, 7.4, 39.4), v(10.2, -2.8, 37.4), v(0, -2.8, 37.4)];
  b.both(...stern, 0x24262c);
  b.both(v(10, 7.4, 39.4), v(18.8, 4.1, 40.6), v(18.8, 4, 40.6), v(10.2, -2.8, 37.4), 0x1a1b20);
  machinery(b, [v(10.2, 0, 38.4), v(16, 2.6, 39.8), v(16, 4, 40.2), v(10.2, 5.4, 39.2)], 2, 1);
  b.beam(v(-10, 7.6, 39.6), v(10, 7.6, 39.6), 0.8, 0.8, metal, metal, false);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ARMADILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
