import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Rib } from './forms';
import { body, cell } from './forms';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, rivets, seam, shade, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -9, y: 0.6, z: 43.6, radius: 3.3 },
  { x: 9, y: 0.6, z: 43.6, radius: 3.3 },
  { x: 0, y: 0.6, z: 43.6, radius: 3.3 },
];

/** Negro con llamas rojas en las alas y testigos rojos en los brazos. */
const PAINT: Paint = { hull: 0x2c2d33, hullDeep: 0x15161a, hullLight: 0xe2e2e4, accent: 0xf0161a };

/**
 * Cuervo: la más ancha de todas. Dos brazos en punta por delante, una cubierta blanca entre ellos y, sobre una torre, el puente
 * de mando con el pico hacia proa. Las alas gruesas acaban en llamas rojas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.32), low = shade(hullDeep, 0.8), pale = shade(hullLight, 0.8), blood = shade(accent, 0.7);

  // Brazos.
  const arm = body(b, [
    [-59, [9.7, 1.8], [9.9, 1.8], [10.1, 1.7], [10, 1.5], [9.7, 1.5], [9.7, 1.8]],
    [-41, [8.6, 7], [12.6, 6.9], [21.7, 2], [18.6, -4], [8.6, -4], [8.6, 7]],
    [-20, [8.5, 9.1], [12, 9], [23.8, 2.4], [19.3, -4], [8.5, -4], [8.5, 9.1]],
    [-1, [8.4, 10.8], [11.4, 10.7], [26, 2.8], [20, -4], [8.4, -4], [8.4, 10.8]],
  ], (i, k) => (k === 4 ? hullDeep : k === 3 ? hullDark : k === 2 ? low : k ? (i % 2 ? hull : lit) : lit));
  for (const [i, u] of [[1, 0.2], [1, 0.58], [1, 0.95], [2, 0.38], [2, 0.8]] as const) {
    const p = onPanel(cell(arm, i, 1), u, 0.44, 0.2);
    b.lamp(p.x, p.y, p.z, 2.2, 1, 2.2, accent);
  }
  for (const i of [1, 2]) seam(b, cell(arm, i, 1), [0.04, 0.14, 0.96, 0.88], 0.32, hullDeep);
  patch(b, cell(arm, 1, 2), [0.1, 0, 0.9, 0.3], pale, 0.16);
  mark(b, 'RAVEN', cell(arm, 2, 2), [0.5, 0.45], v(0, 0, -1), 0.85, hullLight);

  // Cubierta blanca entre los brazos.
  const deck = body(b, [
    [-41, [0, 2.6], [8.7, 2.6], [8.7, -4], [0, -4]], [-28, [0, 5.4], [8.6, 5.4], [8.6, -4], [0, -4]], [-14, [0, 8.6], [8.5, 8.6], [8.5, -4], [0, -4]], [-1, [0, 10.6], [8.4, 10.6], [8.4, -4], [0, -4]],
  ], (i, k) => (k ? hullDark : i === 1 ? hullLight : i ? pale : hull), hullDeep);
  patch(b, cell(deck, 0, 0), [0.24, 0.28, 0.86, 1], hullLight, 0.16);
  mark(b, '93', cell(deck, 1, 0), [0.52, 0], v(-1, 0, 0), 1.7, hullDeep, [1]);
  for (const u of [0.1, 0.42, 0.74]) patch(b, cell(deck, 2, 0), [u, 0, u + 0.16, 1], hull, 0.16);
  rivets(b, cell(deck, 0, 0), 2, 3, 0.16, hullDeep);

  // Alas gruesas con la boca negra delante y llamas detrás.
  const wing = body(b, [
    [-1, [0, 10.8], [20.6, 10.8], [34.9, 2.6], [28.8, -4], [0, -4]], [32, [0, 7.6], [21.3, 7.5], [30, 1.2], [25.4, -4], [0, -4]],
  ], (_, k) => (k === 3 ? hullDark : k === 2 ? low : k ? lit : hull), undefined, 0x17181c);
  const mouth: Panel = [v(11.4, 10.6, -1.1), v(20.6, 10.7, -1.1), v(34.8, 2.6, -1.1), v(25.8, 2.8, -1.1)];
  b.both(...mouth, 0x0d0e11);
  b.both(v(25.8, 2.8, -1.1), v(34.8, 2.6, -1.1), v(28.8, -4, -1.1), v(20, -4, -1.1), 0x0d0e11);
  for (let i = 0; i < 4; i++) b.beam(between(mouth[0], mouth[3], (i + 0.5) / 4), between(mouth[1], mouth[2], (i + 0.5) / 4), 0.6, 0.7, metalDark, metal);
  for (let i = 0; i < 2; i++) b.beam(v(24.4 - i * 2.4, 1 - i * 2.4, -1.3), v(33 - i * 2.2, 1 - i * 2.4, -1.3), 0.6, 0.7, metalDark, metal);
  for (const k of [0, 1, 2]) {
    const p = cell(wing, 0, k), from = k ? 0 : 0.42, n = k ? 3 : 2;
    patch(b, p, [0.74, from, 1, 1], k > 1 ? blood : accent, 0.16);
    for (let i = 0; i < n; i++) {
      const w = from + ((i + 0.5) / n) * (1 - from);
      tongue(b, p, [0.75, w], [i % 2 ? 0.44 : 0.28, w + (i % 2 ? 0.06 : -0.04)], (1 - from) / n, k > 1 ? blood : accent);
    }
  }
  seam(b, cell(wing, 0, 1), [0.04, 0.12, 0.24, 0.88], 0.34, hullDeep);
  mark(b, '93', cell(wing, 0, 2), [0.16, 0.5], v(0, 0, -1), 1.1, hullLight);

  // Popa en anillos grises que se cierran.
  const ring = (t: number): Rib => [32.2 + 8.5 * t, [0, 7.4 - 1.4 * t], [17 - 5.5 * t, 7.3 - 1.4 * t], [24.7 - 5.7 * t, 1.2], [18 - 3 * t, -4], [0, -4]];
  body(b, [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1].map(ring), (i, k) => (k === 3 ? hullDark : shade(i % 2 ? 0x5a5c64 : 0x2c2e34, k === 2 ? 0.7 : 1)), undefined, 0x1a1c21);

  // Torre.
  const front: Panel = [v(0, 10.8, -1.2), v(0, 20.2, 2.4), v(4.6, 20.1, 2.4), v(8.3, 10.8, -1.2)], flank: Panel = [v(8.3, 10.8, -1.2), v(7.6, 7.4, 32), v(4.7, 20, 20.4), v(4.6, 20.1, 2.4)];
  b.both(...front, pale);
  b.both(...flank, hull);
  b.both(v(0, 20, 20.4), v(4.7, 20, 20.4), v(7.6, 7.4, 32), v(0, 7.4, 32), hullDeep);
  for (const u of [0.12, 0.42, 0.72]) patch(b, front, [u, 0, u + 0.14, 1], hull, 0.16);
  // El costado va alabeado: el dorsal se apoya en su mitad trasera, que sí es plana.
  mark(b, '93', [flank[0], flank[1], flank[2], v(5.4, 23.4, -12.8)], [0.64, 0.42], v(0, 0, -1), 1.5, hullLight);
  for (let i = 0; i < 4; i++) b.boxes(0, 17.6 - i * 2.4, 22.8 + i * 2.2, 8 + i * 1, 0.6, 0.6, i % 2 ? metal : metalDark);

  // Puente de mando.
  const head = body(b, [
    [-12.7, [0, 23.4], [5.5, 23.3], [5.8, 23.1], [5.5, 22.9], [0, 22.9]],
    [2.4, [0, 29.6], [4.2, 29.4], [9, 23.2], [4.7, 20.2], [0, 20.2]],
    [11.5, [0, 30.8], [4.6, 30.6], [10, 23.1], [4.7, 20.1], [0, 20.1]],
    [20.4, [0, 30.8], [4.8, 30.6], [10.8, 23, 3.1], [4.7, 20], [0, 20]],
  ], (i, k) => (k > 1 ? hullDeep : k ? (i ? hull : hullLight) : i ? lit : hullLight));
  b.both(v(0, 30.8, 20.4), v(4.8, 30.6, 20.4), v(10.8, 23, 23.5), v(0, 23, 23.5), hullDeep);
  b.both(v(0, 23, 23.5), v(10.8, 23, 23.5), v(4.7, 20, 20.4), v(0, 20, 20.4), low);
  const pane = cell(head, 0, 0), wingPane = cell(head, 0, 1);
  patch(b, pane, [0.34, 0, 0.94, 0.94], 0x14324a, 0.2);
  patch(b, wingPane, [0.4, 0.08, 0.94, 0.66], 0x102638, 0.2);
  patch(b, pane, [0.6, 0, 0.66, 0.94], hull, 0.26);
  frame(b, [head[0][1], head[1][1]], 0.6, hullDeep);
  patch(b, pane, [0.08, 0, 0.18, 1], hull, 0.18);
  seam(b, cell(head, 1, 0), [0.14, 0.12, 0.9, 0.84], 0.3, hullDeep);
  seam(b, cell(head, 2, 1), [0.1, 0.12, 0.8, 0.84], 0.3, hullDeep);
  b.lamp(0, 27, 22.2, 5, 1, 0.6, 0xff3a2a, false);
  b.lamp(10.6, 23.2, 21, 0.6, 0.6, 1.4, 0xff3a2a);

  b.boxes(4.5, 0.6, 41, 0.7, 7, 0.6, dark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CUERVO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
