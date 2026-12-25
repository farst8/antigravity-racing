import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang } from './decals';
import { body, cell, glazing } from './forms';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -7, y: 1.6, z: 40.4, radius: 3.7 },
  { x: 7, y: 1.6, z: 40.4, radius: 3.7 },
  { x: 0, y: 14.6, z: 40.4, radius: 3.7 },
];

/** Granate con las bandas del costado en celeste. La comparte el Chacal. */
export const CANID_PAINT: Paint = { hull: 0x9c1226, hullDeep: 0x5c0a16, hullLight: 0xf2ecea, accent: 0x5cdcf6 };

/**
 * Zorro: morro largo de caja con bandas celestes a los lados, dos aletas cortas a la altura de la cabina y un bloque de popa
 * de tres caras con un reactor en cada vértice.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.72), sea = shade(accent, 0.72);

  const nose = body(b, [
    [-49.9, [0, 2.9], [3.2, 2.9], [4.4, 2.7, 0.4], [5.8, 2.3, 0.8], [6.1, -0.8, 2], [0, -0.8, 2]],
    [-32, [0, 6.4], [3.5, 6.3], [6, 4.6], [8.7, 3.4], [8.4, -0.8], [0, -0.8]],
    [-15, [0, 10], [3.7, 9.9], [7, 7.2], [11, 4.6], [10.6, -0.8], [0, -0.8]],
    [-0.6, [0, 12.8], [3.8, 12.7], [8.4, 8.6], [16.4, 5.7], [15.8, -0.8], [0, -0.8]],
    [5.8, [0, 13], [5.4, 12.6], [9, 9.2], [19.5, 6.2], [18.4, -0.8], [0, -0.8]],
  ], (i, k) => (k === 4 ? hullDark : k === 3 ? hull : k === 0 ? (i === 2 ? accent : i % 2 ? lit : hull) : k === 1 ? (i % 2 ? hull : lit) : i % 2 ? hull : shade(hull, 0.88)), 0x16171b);
  for (let i = 0; i < 4; i++) {
    patch(b, cell(nose, i, 3), [0, 0, 1, 0.18], accent, 0.14);
    patch(b, cell(nose, i, 3), [0, 0.52, 1, 1], sea, 0.14);
  }
  for (let i = 0; i < 3; i++) b.boxes(0, 2 - i * 1, -49.6 + i * 0.6, 8 + i, 0.4, 0.5, i % 2 ? hullDeep : metalDark);
  fang(b, cell(nose, 1, 1), [0.62, 0.02], [0.98, 0.98], 0.36, accent);
  // Garabato blanco: dos puntas de flecha en el lomo y una pincelada en la aleta.
  const arrow = (panel: Panel, at: number, way: number): void => {
    const notch = onPanel(panel, at + way * 0.13, 0, 0.16);
    b.both(onPanel(panel, at, 0, 0.16), onPanel(panel, at + way * 0.3, 0.74, 0.16), notch, notch, hullLight);
  };
  arrow(cell(nose, 1, 0), 0.44, -1);
  arrow(cell(nose, 1, 0), 0.6, 1);
  fang(b, cell(nose, 2, 2), [0.5, 0.02], [0.96, 0.96], 0.5, hullLight);
  fang(b, cell(nose, 1, 2), [0.9, 0.06], [0.3, 0.7], 0.3, hullLight);
  fang(b, cell(nose, 3, 2), [0.62, 0.02], [0.3, 0.94], 0.5, hullLight);
  mark(b, '81', cell(nose, 0, 0), [0.64, 0], v(-1, 0, 0), 0.8, hullLight, [1]);
  seam(b, cell(nose, 1, 1), [0.08, 0.16, 0.56, 0.86], 0.28, hullDeep);
  b.lamp(5.4, 0.6, -49, 0.6, 0.8, 0.5, 0xffe6a0);

  glazing(b, [
    [-0.6, [0, 13], [3.6, 13], [3.9, 12.6]], [4.6, [0, 16.8], [4.4, 16.5], [5.4, 12.4]], [14, [0, 17.4], [4.8, 17.2], [7.9, 11.1]], [20.6, [0, 17.9], [5.1, 17.7], [5.7, 16.9]],
  ], { tint: 0x26409c, frame: 0x1e1a22, posts: [1, 2] });

  // Bloque de popa.
  const rump = body(b, [
    [8, [5.4, 9], [8.8, 9], [11, 4.7], [10.8, 1.5], [9, -2.1], [0, -1.2]],
    [14, [7.4, 11.5], [8.2, 10.8], [11.7, 4.9], [11.2, 1.2], [8.8, -3], [0, -2]],
    [20.6, [5.3, 17.7], [8, 10.8], [12.4, 5], [11.6, 1], [9, -3.6], [0, -2.4]],
    [36, [4.6, 16], [7.5, 10.7, 1.5], [13.8, 3.8], [12.6, 0.6, 0.6], [9.6, -4.2], [0, -2.7, 0.6]],
  ], (i, k) => (k === 4 ? hullDark : k > 1 ? low : k ? (i % 2 ? hull : lit) : i % 2 ? hull : lit));
  for (let i = 0; i < 3; i++) {
    patch(b, cell(rump, i, 2), [0, 0.3, 1, 0.62], accent, 0.14);
    patch(b, cell(rump, i, 3), [0, 0.24, 1, 1], sea, 0.14);
  }
  const tower = body(b, [[20.3, [0, 24.7], [2.2, 24.6], [5.3, 17.6]], [36, [0, 19.8], [3.5, 19.7], [4.6, 16]]], (_, k) => (k ? hull : lit));
  b.both(v(0, 24.7, 20.3), v(2.2, 24.6, 20.3), v(5.3, 17.7, 20.3), v(0, 17.7, 20.3), 0x15161a);
  for (let i = 0; i < 4; i++) b.boxes(0, 23.4 - i * 1.6, 20.1, 4.4 + i * 1.3, 0.8, 0.6, hull);
  seam(b, cell(tower, 0, 0), [0.1, 0.14, 0.92, 0.84], 0.3, hullDeep);
  mark(b, '81', [rump[2][0], rump[3][0], rump[3][1], rump[2][1]], [0.5, 0.46], v(0, 0, -1), 1.2, hullLight);
  mark(b, '81', cell(rump, 2, 1), [0.5, 0.52], v(0, 0, -1), 1.3, hullLight);

  // Espalda de las aletas, con rejilla.
  const back: Panel = [v(8.8, 9, 8), v(19.5, 6.2, 6), v(18.4, -0.8, 6), v(9.4, -1.6, 8)];
  b.both(...back, 0x15161a);
  for (let i = 0; i < 4; i++) b.beam(between(back[0], back[3], (i + 0.5) / 4), between(back[1], back[2], (i + 0.5) / 4), 0.8, 0.6, hull, hullDeep);
  b.lamp(19.2, 5.2, 5, 0.6, 0.6, 1.2, 0xffb03a);

  // Popa negra de tres reactores.
  b.both(v(0, 19.7, 36.2), v(3.5, 19.6, 36.2), v(7.4, 10.6, 37.6), v(0, 10, 37.6), 0x1c1e24);
  b.both(v(0, 10, 37.6), v(7.4, 10.6, 37.6), v(13.7, 3.8, 36.2), v(9.6, -4.1, 36.2), 0x1c1e24);
  b.both(v(0, 10, 37.6), v(9.6, -4.1, 36.2), v(0, -2.7, 36.6), v(0, -2.7, 36.6), 0x111216);
  frame(b, [v(3.5, 19.6, 36.4), v(7.4, 10.6, 37.8), v(13.7, 3.8, 36.4), v(9.6, -4.1, 36.4), v(0, -2.7, 36.8)], 0.7, metal);
  b.boxes(0, 7, 37.8, 3, 3, 1, dark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ZORRO: ShipDesign = { nozzles: NOZZLES, paint: CANID_PAINT, build };
