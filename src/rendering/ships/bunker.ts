import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell } from './forms';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, onPanel, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -10, y: 6.3, z: 42, radius: 3.5 },
  { x: 10, y: 6.3, z: 42, radius: 3.5 },
  { x: 0, y: 6.3, z: 42, radius: 3.5 },
];

/** Arena con faldón granate y bandas oscuras en la cubierta. */
const PAINT: Paint = { hull: 0xdcc85a, hullDeep: 0xa08c34, hullLight: 0xf4e69a, accent: 0xb0202c };

/**
 * Búnker: carro de combate sin orugas. Flota sobre un faldón granate de barcaza; encima, un cuello de chapa acanalada, una
 * caja en cuña con la cubierta a bandas, la cabina de cristal plano y una torreta. Tres bocas en fila asoman por la popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const wine = shade(accent, 0.62), navy = 0x23294e, lit = shade(hull, 1.08);

  const skirt = body(b, [
    [-38.4, [0, 2.5], [12, 2.5], [12.2, 2.3], [0, 2]],
    [-30, [0, 2.5], [24.2, 2.5], [23.8, 1.6], [0, -0.4]],
    [-19, [0, 2.5], [24.2, 2.5], [21.8, -4], [0, -4]],
    [8, [0, 2.5], [24.2, 2.5], [21.8, -4], [0, -4]],
    [34.4, [0, 2.5], [24.2, 2.5], [21.6, -4], [0, -4]],
    [41, [0, 2.5], [17.2, 2.5], [17, 2.2], [0, 2]],
  ], (_, k) => (k === 0 ? shade(accent, 0.8) : k === 1 ? wine : hullDark));
  for (let i = 1; i < 4; i++) for (let j = 0; j < 3; j++) seam(b, cell(skirt, i, 1), [j / 3 + 0.02, 0.16, (j + 1) / 3 - 0.02, 0.84], 0.4, shade(accent, 0.4));
  frame(b, [skirt[0][1], skirt[1][1], skirt[4][1], skirt[5][1]], 0.9, accent);
  for (const z of [-24, 32]) b.lamp(24.2, 1.4, z, 0.5, 0.8, 2, 0xffb03a);

  // Cuello acanalado: baja bajo la caja y crece a popa para alojar los motores.
  const neck = body(b, [
    [-22, [0, 5.6], [17, 5.6], [17, 2.5]], [28.4, [0, 5.6], [17, 5.6], [17, 2.5]],
  ], () => metalDark, 0x3a3e48);
  for (let i = 0; i < 20; i++) patch(b, cell(neck, 0, 1), [i / 20, 0, i / 20 + 0.025, 1], metal, 0.2);
  const block = body(b, [
    [28, [0, 10.6], [12, 10.6], [17, 5.6], [17, 2.5]], [41, [0, 10.6], [12, 10.6], [17, 5.6], [17, 2.5]],
  ], (_, k) => (k === 1 ? 0x6d717c : metalDark), undefined, 0x23252b);
  for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) patch(b, cell(block, 0, k), [i / 6 + 0.02, 0, i / 6 + 0.09, 1], k ? metal : shade(metal, 0.86), 0.24);

  // Caja: morro en cuña, cubierta plana y costados inclinados.
  const box = body(b, [
    [-38.6, [0, 5.8], [12, 5.7], [12.2, 5.6], [0, 5.2]],
    [-30.6, [0, 9.4], [13.6, 9.3], [23.8, 5.6], [0, 5.2]],
    [-17, [0, 15.4], [17.8, 15.3], [23.8, 5.6], [0, 5.2]],
    [3, [0, 15.4], [17.8, 15.3], [23.8, 5.6], [0, 5.2]],
    [23, [0, 15.4], [17.8, 15.3], [23.8, 5.6], [0, 5.2]],
    [28.8, [0, 10.6], [12.2, 10.6], [23.6, 5.6, -1.2], [0, 5.2]],
  ], (i, k) => (k === 2 ? hullDark : k === 1 ? (i === 1 ? hull : i === 4 ? hullDeep : i % 2 ? hull : lit) : i < 2 ? lit : hull), hullDeep);
  // Bandas antideslizantes de la cubierta, a lo ancho.
  for (const [i, u0, u1] of [[2, 0.02, 0.3], [2, 0.66, 0.98], [3, 0.3, 0.46], [3, 0.72, 0.96]] as const) {
    patch(b, cell(box, i, 0), [u0, 0, u1, 0.98], navy, 0.16);
    for (const u of [u0 - 0.07, u1 + 0.02]) patch(b, cell(box, i, 0), [Math.max(0, u), 0, Math.min(1, u + 0.05), 0.98], hullLight, 0.16);
  }
  // Morro: rótulo, faros rasgados y remaches.
  const bow = cell(box, 1, 0);
  mark(b, 'BUNKER', bow, [0.5, 0], v(-1, 0, 0), 1.15, accent, [1]);
  for (const side of [0.36, 0.72]) b.both(...([[0.2, side], [0.1, side + 0.24], [0.3, side + 0.26], [0.42, side + 0.04]].map(([u, w]) => onPanel(cell(box, 0, 0), u + 0.3, w, 0.2)) as unknown as Panel), side < 0.5 ? 0xffd890 : 0x1c1f26);
  rivets(b, cell(box, 1, 1), 5, 2, 0.14, hullDeep);
  for (const i of [2, 3]) rivets(b, cell(box, i, 1), 6, 2, 0.1, hullDeep);
  mark(b, '64', cell(box, 3, 1), [0.56, 0.5], v(0, 0, -1), 1.6, navy);
  seam(b, cell(box, 2, 1), [0.14, 0.2, 0.62, 0.8], 0.36, hullDeep);
  // Popa de la caja: persiana y chaflanes oscuros.
  slats(b, cell(box, 4, 0), [0.1, 0, 0.94, 0.72], 4, false, 0x7a6b28);
  patch(b, cell(box, 4, 1), [0.24, 0.12, 0.8, 0.5], navy, 0.2);

  // Cabina de cristal plano y torreta.
  const cab = body(b, [
    [-13.8, [0, 15.6], [11.2, 15.5], [11.3, 15.3]],
    [-5.6, [0, 21.9], [6.5, 21.7], [11.3, 15.3]],
    [5, [0, 21.9], [6.5, 21.7], [11.3, 15.3]],
    [20.3, [0, 21.9], [6.5, 21.7], [11.3, 15.3]],
  ], (i, k) => (i === 2 ? (k ? hull : lit) : i === 0 ? (k ? 0x20306e : 0x35509c) : k ? 0x1b2860 : 0x2c4186), undefined, hullDeep);
  frame(b, [v(0, 15.7, -13.8), cab[0][1], cab[1][1], v(0, 21.9, -5.6)], 0.8, metalDark);
  frame(b, [cab[1][1], cab[2][1], cab[2][2], cab[0][2]], 0.8, metalDark);
  b.beam(v(0, 15.7, -13.8), v(0, 21.9, -5.6), 0.6, 0.6, metalDark, metal, false);
  for (let i = 0; i < 6; i++) patch(b, cell(cab, 2, 1), [0.16 + i * 0.13, 0.36, 0.22 + i * 0.13, 0.72], dark, 0.2);
  for (let i = 0; i < 3; i++) b.boxes(0, 16.8 + i * 1.7, 20.5, 14 - i * 2, 0.8, 0.5, i % 2 ? navy : hullLight);
  const turret = body(b, [
    [7, [0, 21.9], [6.3, 21.7], [6.4, 21.6]], [9.4, [0, 25.1], [4.8, 25], [6.4, 21.6]], [18, [0, 25.1], [4.8, 25], [6.4, 21.6]], [20.3, [0, 21.9], [6.3, 21.7], [6.4, 21.6]],
  ], (i, k) => (k ? hullDeep : i === 1 ? hullLight : hull));
  seam(b, cell(turret, 1, 0), [0.14, 0.1, 0.86, 0.8], 0.36, hullDeep);
  patch(b, cell(turret, 0, 0), [0.2, 0.1, 0.8, 0.8], navy, 0.2);
  b.beam(v(5.2, 24.8, 16.4), v(5.2, 27.6, 18), 0.3, 0.3, metal);
  b.lamp(0, 25.6, 12, 2.4, 0.8, 1.2, 0xff7a2a);

  for (const x of [5, 15]) b.boxes(x, 6.4, 41.2, 0.8, 7, 0.8, metalDark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BUNKER: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
