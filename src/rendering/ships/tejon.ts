import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { grille, slats, vent } from './decals';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.4, y: 7, z: 43, radius: 4.8 },
  { x: 8.4, y: 7, z: 43, radius: 4.8 },
];

/** Azul de competición con una franja amarilla de proa a popa. */
const PAINT: Paint = { hull: 0x1a46b8, hullDeep: 0x0e2468, hullLight: 0xdce6fa, accent: 0xffd400 };

/**
 * Tejón: coche de carreras sin ruedas. Capó corto con toma de aire, parabrisas curvo, dos cajones anchos a los lados y un
 * alerón de dos planchas entre pletinas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.2), dusk = shade(hull, 0.78), low = shade(hullDeep, 0.7), wear = shade(hullLight, 0.84), gold = shade(accent, 1.06);

  // Carrocería: parachoques, capó, techo y caída hasta la popa.
  const body = [
    [v(0, 2.4, -41), v(5.2, 2.3, -41), v(9.6, 2, -40), v(11, -1.6, -39), v(0, -2, -39)],
    [v(0, 4.8, -38), v(5.4, 4.7, -38), v(10, 4, -37), v(12, -2.2, -36), v(0, -2.6, -36)],
    [v(0, 9.4, -20), v(5.8, 9.2, -20), v(11.4, 7.8, -18), v(14.6, -2.4, -18), v(0, -3, -18)],
    [v(0, 12, -6), v(6, 12, -6), v(12.4, 10.6, -4), v(15.4, -2.4, -4), v(0, -3, -4)],
    [v(0, 17.4, 0), v(6, 17.2, 0), v(9.6, 15.8, 0), v(15.4, 4, 2), v(0, -3, 2)],
    [v(0, 18.4, 12), v(6.2, 18.2, 12), v(10.4, 16.6, 12), v(15.4, 5, 12), v(0, -3, 12)],
    [v(0, 20, 18), v(6.2, 19.8, 18), v(10.8, 17.4, 19), v(15, 5, 20), v(0, -2.8, 20)],
    [v(0, 17.2, 37), v(6, 17, 37), v(10.4, 14.6, 37), v(13.4, 3.6, 37), v(0, -1.6, 37)],
  ];
  skin(b, body, (i, k) => (k === 3 ? low : k === 0 ? gold : k === 1 ? (i % 2 ? hull : lit) : i === 0 ? hullDeep : i % 2 ? dusk : hull));
  b.both(...([body[0][0], body[0][2], body[0][3], body[0][4]] as unknown as Panel), hullDeep);
  grille(b, [body[0][0], body[0][2], body[0][3], body[0][4]], [0.06, 0.2, 0.92, 0.8], 10, 3);
  // Ribete fino a cada lado de la franja.
  for (let i = 0; i < 7; i++) if (i !== 3) patch(b, [body[i][1], body[i + 1][1], body[i + 1][2], body[i][2]], [0, 0.14, 1, 0.3], accent, 0.16);
  const hood: Panel = [v(-4.6, 6.6, -31), v(4.6, 6.6, -31), v(4.4, 4.9, -37.6), v(-4.4, 4.9, -37.6)];
  mark(b, '72', hood, [0.5, 0.56], v(-1, 0, 0), 1.25, 0xf6f6fa, [1]);
  frame(b, [body[1][0], body[1][1], body[1][2], body[1][3]], 0.4, wear);
  frame(b, [body[1][2], body[2][2], body[3][2]], 0.4, wear);
  // Toma del capó.
  b.plate([v(0, 10.6, -28), v(3.2, 10.4, -28), v(3.4, 10.6, -21), v(0, 10.8, -21)], 3.4, gold, shade(accent, 0.76));
  grille(b, [v(0, 10, -28.2), v(3, 9.8, -28.2), v(3, 7.6, -28.2), v(0, 7.6, -28.2)], [0, 0, 1, 1], 5, 3);
  patch(b, [body[1][2], body[2][2], body[2][3], body[1][3]], [0.5, 0.24, 0.82, 0.62], dark, 0.18);

  // Parabrisas: tres caras y techo corto de cristal verde agua.
  const GLASS = 0x7fb0a8, SOOT = 0x0f1218;
  const base = [v(0, 9.8, -21), v(6.6, 9.8, -19), v(11.6, 10.6, -9), v(11.4, 12, -1)], top = [v(0, 17.4, -9), v(5, 17.2, -8.6), v(8.6, 16.6, -4), v(9.6, 16, 0)];
  for (let i = 0; i < 3; i++) b.both(base[i], base[i + 1], top[i + 1], top[i], shade(GLASS, [1.06, 0.86, 0.72][i]));
  b.both(top[0], top[1], v(6, 17.6, 0), v(0, 17.8, 0), shade(GLASS, 1.24));
  b.both(top[1], top[2], top[3], v(6, 17.6, 0), shade(GLASS, 1.14));
  patch(b, [base[0], base[1], top[1], top[0]], [0, 0.4, 0.8, 0.72], shade(GLASS, 0.7), 0.12);
  patch(b, [base[1], base[2], top[2], top[1]], [0.3, 0.3, 0.72, 0.62], shade(GLASS, 1.16), 0.12);
  frame(b, [base[0], base[1], base[2], base[3], top[3], v(6, 17.7, 0.2), v(0, 17.9, 0.2)], 0.6, SOOT);

  // Rejillas del lomo, respiradero y panel del costado.
  const deck: Panel = [body[6][0], body[7][0], body[7][1], body[6][1]], shoulder: Panel = [body[6][1], body[7][1], body[7][2], body[6][2]];
  for (let i = 0; i < 6; i++) {
    patch(b, deck, [0.1 + i * 0.13, 0.24, 0.155 + i * 0.13, 1], dark, 0.24);
    patch(b, shoulder, [0.1 + i * 0.13, 0, 0.155 + i * 0.13, 0.5], dark, 0.24);
  }
  vent(b, [body[5][2], body[6][2], body[6][3], body[5][3]], [0.3, 0.16], 1.4);
  seam(b, [body[4][2], body[5][2], body[5][3], body[4][3]], [0.1, 0.12, 0.9, 0.5], 0.26, hullDeep);

  // Cajones: boca en cuña con malla junto a unas láminas, tapa redondeada y costado con el nombre.
  const pod = [
    [v(14, 1.4, -21), v(16.6, 2.6, -22), v(26, 1.2, -24), v(27.4, -3, -23.4), v(14, -3, -21)],
    [v(14, 7.4, -13), v(19, 9.4, -15), v(29.4, 7.4, -17), v(32, -2.6, -18), v(14, -3, -14)],
    [v(13.6, 9.4, 8), v(20, 11, 8), v(29.8, 9, 8), v(32, -2, 8), v(14, -3, 8)],
    [v(13, 8.8, 22), v(18, 10.2, 22), v(27, 8.4, 20), v(29.6, -0.6, 19), v(13, -2.4, 22)],
  ];
  skin(b, pod, (i, k) => (k === 3 ? low : i === 0 ? (k === 0 ? hullDeep : k === 1 ? dusk : hull) : k === 2 ? dusk : k === 1 ? lit : hull));
  const mouth: Panel = [pod[0][1], pod[1][1], pod[1][2], pod[0][2]];
  grille(b, mouth, [0.04, 0.1, 0.96, 0.9], 7, 8);
  slats(b, [pod[0][0], pod[1][0], pod[1][1], pod[0][1]], [0, 0, 1, 1], 6);
  b.both(pod[0][0], pod[0][2], pod[0][3], pod[0][4], hullDeep);
  frame(b, pod.map((r) => r[2]), 0.44, wear);
  frame(b, [pod[0][1], pod[1][1], pod[1][2], pod[1][3], pod[0][3]], 0.44, wear);
  frame(b, [pod[3][1], pod[3][2], pod[3][3]], 0.44, wear);
  const wall: Panel = [pod[1][2], pod[2][2], pod[2][3], pod[1][3]];
  mark(b, 'BADGER', wall, [0.52, 0.52], v(0, 0, -1), 0.95, accent);
  rivets(b, [pod[2][2], pod[3][2], pod[3][3], pod[2][3]], 4, 1, 0.14, hullDeep, 0.7);
  b.both(pod[3][0], pod[3][1], pod[3][3], pod[3][4], hullDark);
  b.both(pod[3][1], pod[3][2], pod[3][3], pod[3][3], hullDark);

  // Popa.
  b.both(body[7][0], body[7][2], body[7][3], body[7][4], hullDark);
  b.boxes(0, 6.4, 37.8, 5, 9, 1.4, metalDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 3.6 + i * 1.9, 38.8, 4, 0.8, 0.7, i % 2 ? dark : shade(metalDark, 1.3));

  // Alerón: dos planchas escalonadas y pletinas que bajan hasta la carrocería.
  const plank = (y: number, z: number, deep: number, rise: number): void => {
    const slab: readonly [Vec3, Vec3, Vec3, Vec3] = [v(0, y, z), v(15.4, y, z), v(15.4, y + rise, z + deep), v(0, y + rise, z + deep)];
    b.plate(slab, 0.9, lit, hullDeep, low);
    patch(b, slab, [0, 0, 0.36, 1], gold, 0.16);
    patch(b, slab, [0.42, 0, 0.48, 1], accent, 0.16);
    frame(b, [slab[0], slab[1]], 0.36, wear);
  };
  plank(20.6, 31, 8, 1.4);
  plank(25, 38, 8, 1.8);
  const end: Panel = [v(16, 18, 24), v(16.4, 29, 45), v(16.4, 25.4, 47), v(15.2, 9.6, 37)], inner = end.map((p) => v(p.x - 1, p.y, p.z)) as unknown as Panel;
  b.both(...end, hull);
  b.both(...inner, dusk);
  for (let k = 0; k < 4; k++) b.both(end[k], end[(k + 1) % 4], inner[(k + 1) % 4], inner[k], k ? hullDeep : wear);
  rivets(b, end, 5, 0, 0.12, hullDeep, 0.6);
  patch(b, end, [0.3, 0.36, 0.74, 0.5], 0xf6f6fa, 0.18);
  patch(b, end, [0.36, 0.58, 0.62, 0.7], accent, 0.18);
  b.lamp(13, 26, 46.4, 3, 0.8, 0.7, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const TEJON: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
