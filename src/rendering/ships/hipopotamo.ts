import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { grille, vent } from './decals';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -7.6, y: 10, z: 45, radius: 4.8 },
  { x: 7.6, y: 10, z: 45, radius: 4.8 },
];

/** Violeta el casco; patines, cuna de la cabina y toma de aire en azul marino. */
const PAINT: Paint = { hull: 0x8f4fc8, hullDeep: 0x3c3f86, hullLight: 0xd9c6f4, accent: 0xffd21e };
const SOOT = 0x17161c;

/**
 * Hipopótamo: una caja alta sobre dos patines anchos. La cabina cuelga por delante, el casco se abre hacia la popa y encima
 * lleva una toma de aire como la joroba de un camión.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const navy = hullDeep, navyLit = shade(hullDeep, 1.3), night = shade(hullDeep, 0.6), wear = shade(hullLight, 0.92);
  const lit = shade(hull, 1.14), dusk = shade(hull, 0.76), plum = shade(hull, 0.54);
  const GLASS = 0xb98f8c, GLASS_FRONT = 0xb0825e, GLASS_SIDE = 0xaaa37c;

  // Patines: tapa plana, chaflán por fuera y proa en rampa.
  const ski = [
    [v(11, 0.6, -45), v(21, 0.8, -46), v(24.6, 0.2, -44.6), v(24.4, -2, -44), v(11.4, -2, -43)],
    [v(10.4, 5, -36), v(21.4, 5, -36), v(27, 1.6, -36), v(26, -3, -35), v(11, -3, -35)],
    [v(10.4, 5.6, 6), v(22.4, 5.6, 6), v(28, 2, 6), v(27, -3, 6), v(11, -3, 6)],
    [v(10.4, 5.4, 36), v(21.6, 5.4, 36), v(26.8, 2, 36), v(25.8, -2.6, 36), v(11, -2.6, 36)],
    [v(11, 4, 43), v(20.4, 4, 43), v(24.6, 1.6, 42), v(23.6, -1.4, 42), v(11.6, -1.4, 43)],
  ];
  skin(b, ski, (i, k) => (k === 0 ? (i === 0 ? navyLit : navy) : k === 1 ? navyLit : k === 2 ? navy : night));
  for (const i of [0, 4]) {
    const r = ski[i];
    b.both(r[0], r[1], r[3], r[4], i ? hullDark : night);
    b.both(r[1], r[2], r[3], r[3], i ? hullDark : night);
  }
  for (let i = 0; i < 4; i++) b.both(ski[i][0], ski[i + 1][0], ski[i + 1][4], ski[i][4], night);
  frame(b, ski.map((r) => r[1]), 0.36, wear);
  frame(b, ski.map((r) => r[2]), 0.36, shade(wear, 0.8));
  frame(b, [ski[0][0], ski[1][0], ski[2][0]], 0.36, wear);
  frame(b, [ski[2][0], ski[2][1], ski[2][2]], 0.26, night);
  // Malla de la toma sobre cada proa y dorsal en el chaflán de popa.
  const lid: Panel = [ski[1][0], ski[2][0], ski[2][1], ski[1][1]], bevel: Panel = [ski[2][1], ski[3][1], ski[3][2], ski[2][2]];
  grille(b, lid, [0.02, 0.14, 0.24, 0.86], 8, 9);
  seam(b, lid, [0.36, 0.5, 0.86, 0.86], 0.26, night);
  seam(b, [ski[2][0], ski[3][0], ski[3][1], ski[2][1]], [0.12, 0.5, 0.84, 0.86], 0.26, night);
  mark(b, '29', bevel, [0.7, 0.5], v(0, 0, -1), 1.35, 0xf4f4fa);

  // Cuna azul de la cabina: frente inclinado con dorsal y costados que bajan hasta los patines.
  const cradle = [
    [v(0, 13, -37), v(6, 12.8, -36.6), v(9.4, 4.4, -36), v(7, 1.6, -34), v(0, 1.2, -34)],
    [v(0, 13.2, -24), v(7.2, 13, -24), v(12.6, 4.6, -24), v(10, 1, -24), v(0, 0.6, -24)],
    [v(0, 13.8, -8), v(8.6, 13.4, -8), v(14.2, 5, -8), v(12, 0.8, -8), v(0, 0.4, -8)],
  ];
  skin(b, cradle, (i, k) => (k === 1 ? (i ? navy : navyLit) : k === 0 ? navy : night));
  const chinTop = v(4.8, 4.2, -40.4), chinMid = v(0, 4.2, -40.8);
  b.both(cradle[0][0], cradle[0][1], chinTop, chinMid, navy);
  b.both(cradle[0][1], cradle[0][2], chinTop, chinTop, navyLit);
  b.both(chinMid, chinTop, cradle[0][3], cradle[0][4], night);
  b.both(chinTop, cradle[0][2], cradle[0][3], cradle[0][3], night);
  mark(b, '29', [v(-5.4, 12.4, -37.4), v(5.4, 12.4, -37.4), v(4.4, 4.6, -40.4), v(-4.4, 4.6, -40.4)], [0.5, 0.42], v(-1, 0, 0), 1.05, 0xf4f4fa, [1]);
  frame(b, [cradle[0][1], cradle[0][2], cradle[1][2], cradle[2][2]], 0.36, wear);
  frame(b, [chinMid, chinTop, cradle[0][2]], 0.36, wear);

  // Cabina: parabrisas tostado, techo malva y ventanas laterales oliva.
  const base = [v(0, 13.2, -37), v(5.8, 13, -36.4), v(8.4, 13.6, -9)], roofLine = [v(0, 19.6, -28), v(4.6, 19.2, -27.6), v(6.4, 20.6, -9), v(0, 21, -9)];
  b.both(base[0], base[1], roofLine[1], roofLine[0], GLASS_FRONT);
  b.both(roofLine[0], roofLine[1], roofLine[2], roofLine[3], GLASS);
  b.both(base[1], base[2], roofLine[2], roofLine[1], GLASS_SIDE);
  const windshield: Panel = [base[0], base[1], roofLine[1], roofLine[0]], window: Panel = [base[1], base[2], roofLine[2], roofLine[1]];
  patch(b, windshield, [0, 0.16, 0.7, 0.62], shade(GLASS_FRONT, 0.78), 0.12);
  patch(b, window, [0.5, 0.2, 0.92, 0.66], shade(GLASS_SIDE, 0.74), 0.12);
  patch(b, window, [0.12, 0.62, 0.44, 0.9], shade(GLASS_SIDE, 1.24), 0.12);
  frame(b, [base[0], base[1], base[2], roofLine[2], roofLine[1], roofLine[0]], 0.6, SOOT);
  frame(b, [base[1], roofLine[1]], 0.6, SOOT);
  frame(b, [roofLine[3], roofLine[2]], 0.6, SOOT);

  // Casco: caja que se ensancha hacia abajo y hacia la popa.
  const hullRows = [
    [v(0, 21, -9), v(6.6, 20.6, -9), v(12.6, 9, -12), v(15.4, 5.4, -16), v(12, 1, -8)],
    [v(0, 22, 8), v(8, 21.4, 8), v(15, 9.6, 8), v(18.4, 5.6, 8), v(13, 1, 8)],
    [v(0, 21.4, 38), v(9, 20.6, 38), v(16.4, 10, 38), v(18.8, 5.6, 39), v(14, 1, 38)],
  ];
  skin(b, hullRows, (i, k) => (k === 0 ? (i ? dusk : lit) : k === 1 ? (i ? hull : lit) : k === 2 ? (i ? dusk : hull) : plum));
  frame(b, hullRows.map((r) => r[1]), 0.36, wear);
  frame(b, hullRows.map((r) => r[3]), 0.4, wear);
  frame(b, [hullRows[2][1], hullRows[2][2], hullRows[2][3]], 0.36, wear);
  const flank: Panel = [hullRows[1][1], hullRows[2][1], hullRows[2][2], hullRows[1][2]], fore: Panel = [hullRows[0][1], hullRows[1][1], hullRows[1][2], hullRows[0][2]];
  const skirt: Panel = [hullRows[1][2], hullRows[2][2], hullRows[2][3], hullRows[1][3]];
  patch(b, flank, [0.06, 0.4, 0.98, 0.5], navy, 0.16);
  patch(b, flank, [0.2, 0.6, 0.98, 0.65], navy, 0.16);
  for (let i = 0; i < 4; i++) patch(b, skirt, [0.72 + i * 0.06, 0.12, 0.75 + i * 0.06, 0.88], dark, 0.2);
  seam(b, [hullRows[0][0], hullRows[1][0], hullRows[1][1], hullRows[0][1]], [0.2, 0.2, 0.8, 0.8], 0.26, plum);
  seam(b, fore, [0.2, 0.12, 0.84, 0.46], 0.26, plum);
  mark(b, 'HIPPO', [hullRows[1][1], hullRows[2][1], hullRows[2][2], hullRows[1][2]], [0.24, 0.84], v(0, 0, -1), 0.78, accent);
  // Emblema propio: tres gotas que saltan delante del nombre.
  for (const [u, w, s] of [[0.6, 0.74, 1], [0.76, 0.62, 0.72], [0.88, 0.52, 0.5]] as const) {
    const at = (du: number, dw: number): Vec3 => onPanel(fore, u + du * s, w + dw * s, 0.2);
    b.both(at(0, -0.16), at(0.07, 0.02), at(0, 0.1), at(-0.07, 0.02), accent);
  }

  // Joroba: toma de aire en cuña con la rejilla al frente y un respiradero redondo a cada lado.
  const hump = [
    [v(0, 27, 6), v(7, 26.6, 6), v(9.4, 20.8, 4)],
    [v(0, 28.2, 20), v(7.8, 27.6, 20), v(11, 19.2, 20)],
    [v(0, 25.6, 40), v(7.4, 25, 40), v(11, 18.6, 40)],
  ];
  skin(b, hump, (i, k) => (k ? (i ? navy : navyLit) : i ? navyLit : navy));
  b.both(hump[0][0], hump[0][1], hump[0][2], v(0, 21.4, 4), dark);
  for (let i = 0; i < 5; i++) {
    const t = 0.16 + i * 0.17, edge = between(hump[0][1], hump[0][2], t);
    b.boxes(0, edge.y, edge.z - 0.3, edge.x * 2 - 1.4, 0.44, 0.7, i % 2 ? metalDark : shade(metalDark, 1.4));
  }
  frame(b, [hump[0][0], hump[0][1], hump[0][2], v(0, 21.4, 3.8)], 0.7, wear);
  frame(b, hump.map((r) => r[1]), 0.36, wear);
  frame(b, hump.map((r) => r[2]), 0.36, wear);
  seam(b, [hump[1][0], hump[2][0], hump[2][1], hump[1][1]], [0.16, 0.2, 0.84, 0.8], 0.26, night);
  const cheek: Panel = [hump[1][1], hump[2][1], hump[2][2], hump[1][2]];
  vent(b, cheek, [0.36, 0.5], 1.8);

  // Popa: portón oscuro con costillas, luces y dos reactores.
  b.both(hump[2][0], hump[2][1], v(9, 20.6, 39.8), v(0, 21.4, 39.8), hullDark);
  b.both(hump[2][1], hump[2][2], v(9, 20.6, 39.8), v(9, 20.6, 39.8), night);
  b.both(hullRows[2][0], hullRows[2][1], hullRows[2][2], v(0, 10, 38), hullDark);
  b.both(v(0, 10, 38), hullRows[2][2], hullRows[2][4], v(0, 1, 38), hullDark);
  b.both(hullRows[2][2], hullRows[2][3], hullRows[2][4], hullRows[2][4], plum);
  for (let i = 0; i < 4; i++) b.boxes(0, 17 + i * 1, 38.6, 12 - i, 0.44, 0.8, i % 2 ? metalDark : dark);
  b.boxes(0, 9.6, 38.8, 3.4, 11, 1.4, metalDark, metal);
  b.lamp(13.6, 9.4, 38.8, 2, 2.4, 0.8, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const HIPOPOTAMO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
