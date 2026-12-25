import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang, slats } from './decals';
import { body, cell, glazing } from './forms';
import { blend, darkNozzle, drumNozzle, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -12.2, y: 1.8, z: 42, radius: 4 },
  { x: 12.2, y: 1.8, z: 42, radius: 4 },
  { x: 0, y: 12, z: 41.6, radius: 3.1 },
];

/** Verde oliva oscuro, colmillos de marfil y rotulación amarilla. */
const PAINT: Paint = { hull: 0x56502a, hullDeep: 0x2e2b14, hullLight: 0xe6e2d6, accent: 0xffe60a };

/**
 * Ciervo volante: dos colmillos de marfil larguísimos por delante de la cabina, que cuelga entre ellos. Detrás, dos jorobas con
 * toma de aire y tres reactores en triángulo, el de arriba sobre un lomo que sube hacia la popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.2), low = shade(hullDeep, 0.76);

  // Colmillos: del marfil de la punta al verde del casco.
  const at = (t: number, x: number, y: number): readonly [number, number] => [6.6 + (x - 6.6) * t, -0.6 + (y + 0.6) * t];
  const steps = [0.004, 0.2, 0.42, 0.64, 0.82, 1];
  body(b, steps.map((t) => [-45 + 41.5 * t, at(t, 13.6, 6.4), at(t, 23, 6.2), at(t, 24.4, -4), at(t, 11, -4), at(t, 13.6, 6.4)]),
    (i, k) => shade(blend(hullLight, hull, [0, 0.12, 0.34, 0.62, 0.86][i]), [1, 0.82, 0.5, 0.7][k]));

  const spine = body(b, [
    [-22.8, [0, 8], [5.1, 7.9], [5.2, 7.5], [0, 6.6]],
    [-16, [0, 9.5], [5.1, 9.4], [8.3, 5.4], [0, 3.8]],
    [-3.5, [0, 10.8], [5.1, 10.7], [13.2, 6.7], [0, -4]],
    [8.2, [0, 15.6], [3.7, 15.5], [11.8, 7.8], [0, -4]],
    [16.3, [0, 12.4], [3.4, 12.2], [11.4, 7.8], [0, -4]],
    [28, [0, 14.8], [3.2, 14.6], [10.6, 8], [0, -4]],
    [38.8, [0, 17.4, 0.8], [3.2, 17.3, 0.8], [10, 8, -0.4], [0, -4, 0.8]],
  ], (i, k) => (k === 2 ? (i < 2 ? low : hullDark) : k === 0 ? (i % 2 ? hull : lit) : i % 2 ? hullDeep : hull), hullDeep);
  // Uve amarilla bajo la cabina.
  patch(b, cell(spine, 0, 1), [0.1, 0.06, 0.98, 0.98], accent, 0.18);
  fang(b, cell(spine, 1, 1), [0.16, 0.02], [0.5, 0.96], 0.3, accent);
  patch(b, cell(spine, 1, 1), [0, 0.5, 0.42, 0.98], accent, 0.18);
  patch(b, cell(spine, 2, 1), [0.62, 0.04, 0.96, 0.16], accent, 0.18);
  for (const i of [3, 4]) seam(b, cell(spine, i, 0), [0.08, 0.14, 0.92, 0.84], 0.3, hullDeep);
  seam(b, cell(spine, 5, 1), [0.1, 0.1, 0.9, 0.84], 0.3, low);
  mark(b, '23', cell(spine, 4, 0), [0.5, 0], v(-1, 0, 0), 0.85, accent, [1]);

  glazing(b, [
    [-23, [0, 8.1], [5, 8], [5.2, 7.7]], [-11, [0, 16.7], [2, 16.6], [5.2, 9.9]], [-1.8, [0, 16.3], [2.8, 16.1], [5.1, 11]], [8.2, [0, 15.7], [3.6, 15.6], [3.7, 15.3]],
  ], { tint: 0x2476b8, frame: 0x24210f, posts: [1, 2] });

  // Jorobas laterales sobre los colmillos.
  const pod = body(b, [
    [-3.5, [13.2, 6.7], [13.4, 6.8], [17, 6.6], [23, 6.2], [24.4, -4], [0, -4]],
    [8, [11.8, 7.8], [11.9, 9.8], [17.2, 9.8], [23.1, 6.2], [24.4, -4], [0, -4]],
    [15.6, [11.4, 7.8], [11.7, 12], [17.3, 12], [23.1, 6.2], [24.4, -4], [0, -4]],
    [23.6, [10.8, 7.9], [11.5, 14], [17, 14], [22.4, 6.2], [23.7, -4], [0, -4]],
    [28, [10.6, 8], [10.8, 8.2], [17.4, 7.7], [21.6, 6.2], [22.8, -4], [0, -4]],
    [39, [10, 8], [10.1, 8], [16.6, 7.4], [18.9, 6.2, -0.6], [20.5, -4, 0.8], [0, -4, 0.8]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? (i % 2 ? hullDeep : shade(hullDeep, 1.14)) : i === 2 && k < 3 ? (k === 0 ? shade(accent, 0.7) : k === 1 ? accent : shade(accent, 0.86)) : i === 3 && k === 1 ? 0x17181c : k === 2 ? hull : i % 2 ? hull : lit), undefined, 0x191a1e);
  slats(b, cell(pod, 3, 1), [0.06, 0.06, 0.94, 0.94], 4, false, metalDark);
  patch(b, cell(pod, 2, 1), [0.3, 0.24, 0.72, 0.76], hull, 0.2);
  for (const i of [0, 1]) seam(b, cell(pod, i, 1), [0.12, 0.14, 0.94, 0.86], 0.3, hullDeep);
  seam(b, cell(pod, 4, 2), [0.1, 0.12, 0.9, 0.88], 0.3, hullDeep);
  mark(b, '23', cell(pod, 2, 3), [0.2, 0.5], v(0, 0, -1), 1.7, accent);
  mark(b, 'STAG', cell(pod, 0, 3), [0.36, 0.52], v(0, 0, -1), 0.85, hullLight);
  for (const [u0, u1] of [[0.4, 0.56], [0.7, 0.8]] as const) for (const k of [2, 3]) patch(b, cell(pod, 4, k), [u0, 0, u1, 1], hullDeep, 0.18);
  b.lamp(24.4, 4.6, 0, 0.6, 0.6, 2, 0xffd070);

  // Popa acanalada con los tres reactores.
  b.both(v(0, 17.3, 39.6), v(3.2, 17.2, 39.6), v(10, 8, 38.5), v(0, 8, 38.5), 0x191a1e);
  b.both(v(0, 8, 38.5), v(10, 8, 38.5), v(20.4, -4, 39.8), v(0, -4, 39.8), 0x191a1e);
  for (let i = 0; i < 7; i++) b.boxes(0, -3.2 + i * 1.5, 39.7 - i * 0.12, 38 - i * 2.4, 0.4, 0.6, i % 2 ? metal : metalDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 9.6 + i * 1.8, 38.9 + i * 0.2, 13.6 - i * 2.4, 0.4, 0.6, i % 2 ? metal : metalDark);
  b.beam(v(3.2, 17.4, 39.6), v(-3.2, 17.4, 39.6), 0.8, 0.6, dark, metal, false);
  for (const { x, y, z, radius } of NOZZLES) {
    if (x) drumNozzle(b, x, y, z, radius);
    else darkNozzle(b, x, y, z, radius);
  }
  return b.finish();
}

export const CIERVO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
