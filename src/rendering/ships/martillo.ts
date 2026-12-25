import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang } from './decals';
import { body, cell, patchThrough, slab } from './forms';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -7.6, y: 0, z: 43, radius: 2.8 },
  { x: 7.6, y: 0, z: 43, radius: 2.8 },
  { x: 0, y: 0.4, z: 43.4, radius: 3.2 },
];

/** Azul cobalto con espiga blanca en el morro. */
const PAINT: Paint = { hull: 0x2246e0, hullDeep: 0x14298c, hullLight: 0xf2f3f6, accent: 0x9fc4ff };

/**
 * Martillo: morro larguísimo rayado en espiga con unas aletas en la punta, como la cabeza de un tiburón martillo. Detrás, una
 * cabina negra tallada, tomas de aire a los lados y un alerón fino sobre un solo montante.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.72), pale = shade(hullLight, 0.86), grey = shade(hullLight, 0.66);

  const nose = body(b, [
    [-57.8, [0, -0.3], [0.4, -0.3], [0.5, -0.5], [0.4, -0.7], [0, -0.7]],
    [-54.2, [0, 0], [3.4, -0.1], [6, -0.5], [6, -2.7], [0, -2.7]],
    [-42.6, [0, 1.8], [4, 1.4], [7, -0.1], [7, -2.9], [0, -2.9]],
    [-27, [0, 3.8], [4.8, 3.4], [8.9, 1.2], [9, -3.3], [0, -3.3]],
    [-12, [0, 5.8], [6, 5.4], [10.8, 3], [10.8, -3.7], [0, -3.7]],
    [0.6, [0, 6], [8, 5.6], [12.4, 4.4], [12.4, -4], [0, -4]],
  ], (i, k) => (k === 3 ? (i ? hullDark : dark) : i === 0 ? pale : k === 2 ? grey : k ? pale : hullLight), dark);
  // Espiga: bandas que nacen junto al lomo, van hacia delante y bajan rectas por el costado.
  for (const i of [1, 2, 3, 4]) {
    const n = i === 1 ? 2 : i === 4 ? 2 : 3;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.35) / n, d = 0.46 / n, lean = 0.4 / n;
      const top = cell(nose, i, 0), mid = cell(nose, i, 1), side = cell(nose, i, 2);
      b.both(onPanel(top, u + lean, 0.34, 0.14), onPanel(top, u + lean + d, 0.34, 0.14), onPanel(top, u + d, 1, 0.14), onPanel(top, u, 1, 0.14), hull);
      b.both(onPanel(mid, u, 0, 0.14), onPanel(mid, u + d, 0, 0.14), onPanel(mid, Math.max(0, u + d - lean), 1, 0.14), onPanel(mid, Math.max(0, u - lean), 1, 0.14), hull);
      patch(b, side, [Math.max(0, u - lean), 0, Math.max(0, u + d - lean), 1], hullDeep, 0.16);
    }
  }
  mark(b, '47', cell(nose, 1, 0), [0.24, 0], v(-1, 0, 0), 0.62, hull, [1]);

  // Aletas del morro con placa en la punta.
  const canard: Panel = [v(6, -2.4, -53.2), v(7, -2.5, -42.6), v(15.8, -2.5, -40.8), v(15.8, -2.4, -50.6)];
  slab(b, canard, v(0, -0.6, 0), [hullLight, grey, hull]);
  patch(b, canard, [0.56, 0, 1, 1], hull, -0.16);
  const plate: Panel = [v(16, -2.9, -50.6), v(16, -2.9, -40.8), v(16, 4.3, -37.1), v(16, 4.3, -45.2)];
  slab(b, plate, v(-0.6, 0, 0), [hull, hullDeep, hullLight]);
  patchThrough(b, plate, [0, 0, 0.3, 1], hullLight, 0.6);
  b.lamp(16, 4.5, -44.6, 0.7, 0.4, 1.2, 0xffd070);

  // Casco: tomas negras por delante, costados altos y popa que cae hacia los motores.
  const hullRows = body(b, [
    [0.8, [0, 6], [4.6, 6], [12.4, 4.8], [12.5, 4.6], [12.5, -4], [0, -4]],
    [4.4, [0, 9], [4.6, 8.8], [12, 5.3], [19, 4.6], [20, -4], [0, -4]],
    [15.4, [0, 12.8], [5.2, 12.6], [11.6, 6.9], [18.9, 4.7], [20, -4], [0, -4]],
    [25.6, [0, 12.5], [6, 12.4], [11.6, 6.7], [18.8, 4.7], [20, -4], [0, -4]],
    [29.6, [0, 12.4], [6.3, 12.3], [11.2, 6.3], [17.4, 4.5], [18.4, -4], [0, -4]],
    [40.6, [0, 6.8, 1.8], [6, 6.6, 1.8], [8.6, 5], [13.6, 2.4], [14.3, -4, -0.9], [0, -4, -0.9]],
  ], (i, k) => (k === 4 ? hullDark : i === 0 ? (k === 3 ? 0x0c0d10 : hullDeep) : k === 3 ? (i % 2 ? hullDeep : shade(hullDeep, 1.18)) : k === 2 ? (i % 2 ? lit : hull) : k === 1 ? hull : i % 2 ? hull : lit), undefined, 0x202228);
  for (let i = 0; i < 3; i++) b.beam(v(13.2, 3 - i * 2.4, 1), v(19, 3 - i * 2.4, 4.1), 0.5, 0.6, metalDark, metal);
  for (const u of [0.16, 0.7]) patch(b, cell(hullRows, 2, 0), [u, 0, u + 0.2, 1], hullLight, 0.18);
  for (const w of [0.12, 0.56]) for (const i of [2, 3]) patch(b, cell(hullRows, i, 2), [i === 2 ? 0 : 0, w, i === 2 ? 1 : 0.9, w + 0.26], hullLight, 0.18);
  for (const u of [0.2, 0.68]) for (let i = 0; i < 4; i++) patch(b, cell(hullRows, 2, 1), [u, 0.12 + i * 0.2, u + 0.26, 0.22 + i * 0.2], dark, 0.2);
  mark(b, '47', cell(hullRows, 2, 3), [0.42, 0.52], v(0, 0, -1), 1.75, hullLight);
  mark(b, 'HAMMER', cell(hullRows, 4, 3), [0.5, 0.5], v(0, 0, -1), 0.6, hullLight);
  seam(b, cell(hullRows, 4, 1), [0.08, 0.14, 0.9, 0.84], 0.3, hullDeep);
  seam(b, cell(hullRows, 4, 0), [0.3, 0.12, 0.92, 0.84], 0.3, hullDeep);
  fang(b, cell(hullRows, 3, 3), [0.96, 0.02], [0.3, 0.96], 0.5, hullLight);

  // Cabina tallada: punta delante, dos hombros y corte en diagonal detrás.
  const g = [v(0, 6.1, -12), v(8, 6.2, -6.4), v(12.5, 4.9, 0.7), v(11.7, 7, 15.4), v(5, 13, 9.8), v(0, 13.1, 9.8)];
  b.both(g[0], g[1], g[4], g[5], 0x0d2c3a);
  b.both(g[1], g[2], g[3], g[4], 0x071a24);
  b.both(g[4], g[3], v(5.3, 12.8, 15.4), v(5.3, 12.8, 15.4), hull);
  frame(b, [g[0], g[1], g[2], g[3], g[4], g[5]], 0.6, 0x1a1c22);
  frame(b, [g[1], g[4]], 0.45, 0x1a1c22);

  // Alerón con un único montante.
  slab(b, [v(0.4, 11.6, 30.4), v(0.4, 9.6, 36.6), v(0.4, 16.2, 39.4), v(0.4, 16.2, 35)], v(-0.8, 0, 0), [hullLight, hullLight, grey], true);
  const wing: Panel = [v(0, 17, 34.5), v(0, 17, 43.8), v(12.8, 17, 43.8), v(12.8, 17, 34.5)];
  slab(b, wing, v(0, -0.9, 0), [hull, hullDeep, accent]);
  patch(b, wing, [0, 0, 1, 0.34], hullLight, 0.16);
  patch(b, wing, [0, 0.9, 1, 1], hullLight, 0.16);
  b.lamp(12.2, 16.6, 44, 0.8, 0.6, 0.5, 0xff3a2a);

  // Popa.
  b.both(v(0, 5, 41.8), v(5.8, 4.9, 41.8), v(14, -4, 39.9), v(0, -4, 39.9), 0x202228);
  for (let i = 0; i < 3; i++) b.boxes(11.4 - i * 0.8, -3 + i * 1.2, 40.4, 2.6, 0.5, 0.6, i % 2 ? metal : low);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARTILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
