import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, machinery, slab } from './forms';
import { darkNozzle, frame, mark, patch, seam, shade, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.8, y: 1.5, z: 43.8, radius: 3.4 },
  { x: 4.8, y: 1.5, z: 43.8, radius: 3.4 },
  { x: 0, y: 16.6, z: 47.4, radius: 2.8 },
];

/** Verde esmeralda y oro, con llamas granate en el lomo. */
const PAINT: Paint = { hull: 0x138a48, hullDeep: 0x0b5a2e, hullLight: 0x5fd08c, accent: 0xf0b40e };

/**
 * Escarabajo: caparazón verde, ancho y de costados a plomo, y encajado en él un cuerpo dorado con la cabina en gota sobre el
 * morro. El lomo baja a popa en láminas negras y de ahí sale un pilón con un cohete pequeño encima.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metalDark, dark, hullDark, white } = PALETTE;
  const gold = accent, bronze = shade(accent, 0.74), red = 0xb8241a, lit = shade(hull, 1.16);

  const shell = body(b, [
    [-37, [0, 3], [10.6, 3.1], [11.2, 3], [11, 2.6], [0, 2.6]],
    [-31, [0, 3.6], [12.8, 3.8], [17.2, 2.2], [13, -3.9], [0, -4]],
    [-23.4, [0, 6], [15.4, 6.2], [23.6, 5.7], [24.7, -3.9], [0, -4]],
    [-11, [0, 7.2], [16.4, 7.2], [26.2, 7.2], [27.4, -3.9], [0, -4]],
    [1, [0, 8.2], [16.6, 8.2], [28.8, 8.4], [30, -3.9], [0, -4]],
    [3.4, [0, 11.2], [22.6, 11.1], [28.4, 8.2], [29.4, -3.9], [0, -4]],
    [16, [0, 9.3], [20.8, 9.2], [25, 7.4], [25.8, -3.9], [0, -4]],
    [29, [0, 7.3], [18.8, 7.2], [21.2, 6.6], [21.9, -3.9], [0, -4]],
    [42.6, [0, 5.7], [10.6, 5.7], [10.9, 5.5], [11, -2.8], [0, -2.9]],
  ], (i, k) => (k === 3 ? hullDark : i === 4 && k === 0 ? 0x14161b : k === 2 ? (i === 0 ? hullDeep : i % 2 ? hullDeep : shade(hullDeep, 1.18)) : k === 1 ? (i % 2 ? hull : lit) : i > 4 ? (i % 2 ? hull : lit) : i % 2 ? lit : hull), hullDeep, 0x202228);
  // Estrías claras en la cubierta de popa y rejillas del costado.
  for (let i = 5; i < 8; i++) for (const w of [0.66, 0.78, 0.9]) patch(b, cell(shell, i, 0), [0, w, 1, w + 0.035], hullLight, 0.18);
  slats(b, cell(shell, 6, 2), [0.02, 0.24, 0.98, 0.86], 7, false, 0x2c5a3c);
  slats(b, cell(shell, 0, 3), [0.24, 0.24, 0.94, 0.99], 5, false, 0x2c5a3c);
  mark(b, '44', cell(shell, 3, 2), [0.5, 0.5], v(0, 0, -1), 1.55, white);
  for (const i of [2, 3]) seam(b, cell(shell, i, 1), [0.08, 0.12, 0.92, 0.88], 0.3, hullDeep);
  seam(b, cell(shell, 5, 1), [0.06, 0.14, 0.94, 0.86], 0.3, hullDeep);
  seam(b, cell(shell, 7, 2), [0.1, 0.16, 0.9, 0.84], 0.3, hull);
  b.beam(v(17, 8.5, 1.2), v(28.6, 8.5, 1.2), 0.7, 0.6, hullLight);
  b.lamp(28.9, 7.6, -0.6, 0.6, 0.8, 1.6, 0xffd070);

  // Cuerpo dorado: flancos que suben desde el caparazón hasta la cabina.
  const flank = body(b, [
    [-47, [3.3, 3.4], [3.5, 3.1]], [-44, [2.9, 7.1], [5.4, 3.1]], [-34.6, [8.3, 9.7], [12.2, 4]], [-22.6, [9.6, 13.1], [16.6, 6.9]],
    [-17, [5.7, 15.9], [16.7, 7.4]], [2.6, [7, 14.7], [16.7, 8.5]], [4.4, [7, 14.5], [11.8, 11.4]], [27.6, [10.2, 7.6], [10.5, 7.4]],
  ], (i) => (i === 3 ? shade(gold, 1.1) : i % 2 ? gold : i > 4 ? bronze : shade(gold, 0.94)));
  b.both(v(0, 3.4, -47), v(3.3, 3.4, -47), v(2.9, 7.1, -44), v(0, 7.4, -44), 0x15171c);
  b.both(v(0, 3.4, -47), v(3.4, 3.2, -47), v(10.6, 2.8, -37), v(0, 2.8, -37), bronze);
  const roof = body(b, [[-17, [0, 16.1], [5.8, 15.9]], [-6, [0, 15.6], [6.4, 15.3]], [4.4, [0, 14.8], [7.1, 14.5]]], (i) => (i ? gold : shade(gold, 1.08)));
  const grate = body(b, [[4.4, [0, 14.8], [7.1, 14.5]], [27.6, [0, 7.8], [10.3, 7.6]]], () => dark);
  slats(b, cell(grate, 0, 0), [0, 0, 1, 0.98], 8, false, shade(gold, 0.86));
  // Llamas granate sobre el lomo y los flancos.
  for (const [u, w, s] of [[0.1, 0.2, 0.34], [0.3, 0.62, 0.3], [-0.1, 0.9, 0.2]] as const) tongue(b, cell(roof, 1, 0), [1, w], [u, w * 0.9], s, red);
  tongue(b, cell(flank, 4, 0), [0.96, 0.2], [0.2, 0.42], 0.24, red);
  tongue(b, cell(flank, 4, 0), [0.9, 0.52], [0.4, 0.66], 0.2, red);
  frame(b, [v(3.4, 3.6, -47), v(5.4, 3.2, -44), v(12.2, 4.2, -34.6), v(16.7, 7.1, -22.6), v(16.8, 8.6, 2.6)], 0.5, bronze);

  glazing(b, [
    [-44, [0, 7.6], [2, 7.5], [2.9, 7.1]],
    [-34.6, [0, 13.8], [5, 13.4], [8.4, 9.8]],
    [-29, [0, 15.1], [5.8, 14.7], [9, 11.4]],
    [-22.6, [0, 15.9], [6, 15.6], [9.7, 13.2]],
    [-17, [0, 16.3], [5.7, 16.1], [5.9, 15.9]],
  ], { tint: 0x2c4a94, frame: 0x26282e, posts: [1, 3] });

  // Pilón y cohete, con el morro de latón y una deriva blanca.
  slab(b, [v(1, 7.2, 27.4), v(1, 10, 32.4), v(1, 13.4, 33.4), v(1, 13.4, 43.4), v(1, 5.6, 42.6)], v(-2, 0, 0), [hull, hull, hullLight], true);
  b.turned(0, 16.6, [[27.2, 2.8], [27.2, 4.5], [30, 4.4], [30, 4.1], [38, 4.1], [38.4, 4.3], [40, 4.3], [40.4, 4.1], [46.6, 3.6]], 8,
    (seg, face) => (seg === 0 ? dark : seg === 1 ? (face % 2 ? bronze : gold) : seg === 2 || seg === 5 || seg === 6 || seg === 4 ? bronze : face === 0 || face === 7 ? white : face % 2 ? hull : lit), false);
  b.boxes(0, 16.6, 27.6, 5, 5, 0.5, 0x15171c);
  slab(b, [v(0.4, 20, 36.4), v(0.4, 24.9, 38.4), v(0.4, 26.4, 44.9), v(0.4, 20, 44.2)], v(-0.8, 0, 0), [0xe6ebe8, 0xe6ebe8, hullLight], true);
  for (const lift of [0.62, -0.62]) b.quad(v(lift, 21.6, 38), v(lift, 22.8, 38.4), v(lift, 23, 44.4), v(lift, 21.6, 44.3), hull);
  b.lamp(0, 26.6, 44, 0.8, 0.6, 1.4, 0xff3a2a);

  machinery(b, [v(9.4, -2.4, 42.8), v(10.6, -2.4, 42.8), v(10.6, 5.2, 42.8), v(9.4, 5.2, 42.8)], 1, 0);
  b.boxes(0, 1.6, 43, 1, 7, 0.8, metalDark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ESCARABAJO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
