import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang } from './decals';
import { body, cell, glazing } from './forms';
import type { Panel } from './parts';
import { drumNozzle, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';
import { CANID_PAINT } from './zorro';

const NOZZLES: readonly Nozzle[] = [
  { x: -18, y: 1.8, z: 41.6, radius: 3.2 },
  { x: 18, y: 1.8, z: 41.6, radius: 3.2 },
  { x: 0, y: 1, z: 42.6, radius: 3.4 },
  { x: 0, y: 11.2, z: 42, radius: 3.4 },
];

/** Los colores del Zorro, un punto más oscuros. */
const PAINT: Paint = { ...CANID_PAINT, hull: 0x90101f };

/**
 * Chacal: hermano del Zorro, más bajo. El morro largo se ensancha hasta dos vainas exteriores con su propio reactor, y en el
 * centro queda la torre, con otros dos reactores uno encima de otro.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.2), low = shade(hullDeep, 0.72), sea = shade(accent, 0.72);

  const nose = body(b, [
    [-49.9, [0, 2.9], [3.2, 2.9], [4.7, 1.2, 1], [6.1, -0.4, 2], [6, -0.8, 2], [0, -0.8, 2]],
    [-32, [0, 4.9], [3.6, 4.8], [6.4, 2.6], [8.7, 0.3], [8.4, -1.5], [0, -1.6]],
    [-15, [0, 7.2], [3.8, 7.1], [7.6, 4.6], [11.1, 1.6], [10.7, -2.3], [0, -2.4]],
    [2.8, [0, 9.5], [3.9, 9.5], [8.4, 6], [12.6, 2.5], [12.2, -3.4], [0, -3.5]],
    [8.5, [0, 9.6], [5.5, 9.4], [8.8, 6.2], [13.2, 2.9], [13, -4], [0, -4]],
    [20.4, [0, 9.6], [7.8, 9], [9.6, 6.6], [12.9, 3], [13, -4], [0, -4]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? hullDeep : k === 0 ? (i % 2 ? lit : hull) : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? shade(hull, 0.86) : hull), 0x16171b);
  for (let i = 0; i < 4; i++) {
    patch(b, cell(nose, i, 3), [i ? 0 : 0.4, 0.04, 1, 0.24], accent, 0.14);
    patch(b, cell(nose, i, 3), [0, 0.52, 1, 1], sea, 0.14);
  }
  for (let i = 0; i < 3; i++) b.boxes(0, 2 - i * 1, -49.6 + i * 0.6, 8 + i, 0.4, 0.5, i % 2 ? hullDeep : metalDark);
  const arrow = (panel: Panel, at: number, way: number): void => {
    const notch = onPanel(panel, at + way * 0.13, 0, 0.16);
    b.both(onPanel(panel, at, 0, 0.16), onPanel(panel, at + way * 0.3, 0.74, 0.16), notch, notch, hullLight);
  };
  for (const i of [0, 1]) {
    arrow(cell(nose, i, 0), 0.42, -1);
    arrow(cell(nose, i, 0), 0.58, 1);
  }
  mark(b, '82', cell(nose, 2, 0), [0.6, 0], v(-1, 0, 0), 1, hullLight, [1]);
  for (const k of [1, 2]) seam(b, cell(nose, 2, k), [0.08, 0.12, 0.94, 0.88], 0.3, hullDeep);
  for (const k of [1, 2]) patch(b, cell(nose, 4, k), [0.02, 0, 0.24, 1], hullLight, 0.16);
  b.lamp(5.4, 0.4, -48.6, 0.6, 0.8, 0.5, 0xffe6a0);

  glazing(b, [
    [2.8, [0, 9.8], [3.7, 9.7], [4, 9.4]], [8, [0, 13.5], [4.6, 13.3], [5.8, 9.5]], [18.4, [0, 14.4], [5, 14.2], [7.8, 9.1]], [20.6, [0, 14.6], [5.3, 14.4], [6, 13.4]],
  ], { tint: 0x26409c, frame: 0x1e1a22, posts: [1, 2] });

  // Torre: frente a plomo con rejilla y caída hasta los dos reactores centrales.
  const tower = body(b, [
    [20.3, [0, 21.7], [2.2, 21.6], [5.3, 14.4], [7.9, 8.9], [12.9, 3], [13, -4], [0, -4]],
    [36, [0, 16.9], [3.6, 16.8], [5.6, 13], [7.4, 8], [12.8, 2.9], [12.9, -4], [0, -4]],
    [38.8, [0, 16.3, -1.2], [3.6, 16.2, -1.2], [5, 10.6], [5.7, 6.6, 1], [5, 1.4, 1], [4.3, -4, 1], [0, -4, 1]],
  ], (i, k) => (k === 5 ? hullDark : k === 4 ? low : i ? hullDeep : k === 0 ? lit : k === 3 ? hull : k % 2 ? hull : shade(hull, 0.9)), undefined, 0x1c1e24);
  b.both(v(0, 21.7, 20.2), v(2.2, 21.6, 20.2), v(5.3, 14.4, 20.2), v(0, 14.4, 20.2), 0x15161a);
  for (let i = 0; i < 4; i++) b.boxes(0, 20.4 - i * 1.6, 20, 4.2 + i * 1.3, 0.8, 0.6, hull);
  mark(b, '82', cell(tower, 0, 1), [0.5, 0.5], v(0, 0, -1), 1.15, hullLight);
  mark(b, '82', cell(tower, 0, 3), [0.5, 0.5], v(0, 0, -1), 1.15, hullLight);
  seam(b, cell(tower, 0, 0), [0.1, 0.14, 0.92, 0.84], 0.3, hullDeep);

  // Vainas exteriores.
  const pod = body(b, [
    [8.6, [13, 2.9], [13.1, 2.9], [13.2, 2.9], [13.3, 2.8], [13.2, -4], [13, -4], [13, 2.9]],
    [14.6, [12.9, 3], [14.7, 4.7], [18, 4.5], [23.5, 2.9], [20.8, -4], [13, -4], [12.9, 3]],
    [25, [12.8, 3], [15.4, 7.8], [19.2, 7.8], [23.5, 2.9], [20.6, -4], [13.4, -4], [12.8, 3]],
    [36.2, [12.8, 3], [15.5, 7.8, 2.8], [18.8, 7.8, 2.8], [23.5, 2.9], [20.5, -4, 2.8], [14, -4, 2.8], [12.8, 3]],
  ], (i, k) => (k === 5 ? low : k === 4 ? hullDark : k === 3 ? hullDeep : k === 1 ? lit : k === 0 ? shade(hull, 0.86) : i % 2 ? hull : lit), undefined, 0x1c1e24);
  for (const i of [0, 1, 2]) {
    patch(b, cell(pod, i, 3), [0, 0.18, 1, 0.34], accent, 0.14);
    patch(b, cell(pod, i, 3), [0, 0.56, 1, 1], sea, 0.14);
  }
  fang(b, cell(pod, 1, 2), [0.1, 0.12], [0.98, 0.9], 0.6, hullLight);
  fang(b, cell(pod, 0, 2), [0.96, 0.1], [0.5, 0.94], 0.4, hullLight);
  mark(b, 'JACKAL', cell(pod, 2, 2), [0.46, 0.5], v(0, 0, -1), 0.6, hullLight);
  seam(b, cell(pod, 2, 1), [0.12, 0.16, 0.9, 0.84], 0.3, hullDeep);
  for (let i = 0; i < 4; i++) b.boxes(18, -2.6 + i * 2.4, 37.6 + (i % 3 ? 0 : 0.8), 6 + (i === 1 || i === 2 ? 2.4 : 0), 0.5, 0.6, i % 2 ? metal : metalDark);
  b.lamp(23.6, 3.2, 16, 0.6, 0.6, 1.6, 0xffb03a);

  for (let i = 0; i < 3; i++) b.boxes(0, 5.6 + i * 0.9, 39.8 - i * 0.2, 9, 0.4, 0.6, i % 2 ? metal : dark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CHACAL: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
