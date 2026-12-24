import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { bolt, slats } from './decals';
import type { Panel } from './parts';
import { darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -5.4, y: 6.4, z: 45, radius: 4.6 },
  { x: 5.4, y: 6.4, z: 45, radius: 4.6 },
];

/** Azul noche con rayos celestes y las tripas en azul acero. */
const PAINT: Paint = { hull: 0x17329a, hullDeep: 0x0d1a56, hullLight: 0xd4def8, accent: 0x5fe6f4 };

/**
 * Barracuda: morro en cuña separado del cuerpo por un escalón, cabina larga y tumbada, y una cola de tres planos, uno hacia
 * arriba y dos hacia los lados, que tragan aire por el filo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.24), dusk = shade(hull, 0.78), low = shade(hullDeep, 0.72), wear = shade(hullLight, 0.8);
  const STEEL = 0x3c70a8, steelLit = shade(STEEL, 1.22), steelDeep = shade(STEEL, 0.66);

  // Morro: cuña de tapa inclinada, con un rayo en el faldón.
  const nose = [
    [v(0, 1.4, -42), v(6.6, 1, -41.4), v(7.6, -2, -41), v(0, -2.2, -41)],
    [v(0, 7.4, -22), v(7.4, 6.2, -19), v(10.6, -2.4, -16), v(0, -3, -17)],
  ];
  skin(b, nose, (_, k) => [lit, hull, low][k]);
  b.both(nose[0][0], nose[0][1], nose[0][2], nose[0][3], hullDeep);
  b.both(nose[1][0], nose[1][1], nose[1][2], nose[1][3], dusk);
  const cheek: Panel = [nose[0][1], nose[1][1], nose[1][2], nose[0][2]];
  bolt(b, cheek, [0.1, 0.72], [0.9, 0.74], 8, 0.16, 0.12, accent);
  for (let i = 0; i < 5; i++) patch(b, cheek, [0.62 + i * 0.05, 0.18, 0.65 + i * 0.05, 0.44], dark, 0.2);
  mark(b, '54', [v(-6, 2.8, -36), v(6, 2.8, -36), v(6, 1.4, -41.6), v(-6, 1.4, -41.6)], [0.5, 0.3], v(-1, 0, 0), 0.92, hullLight, [1]);
  frame(b, [nose[0][0], nose[0][1], nose[1][1], nose[1][2]], 0.4, wear);

  // Cuerpo de acero: más estrecho, con costillas en los costados.
  const trunk = [
    [v(0, 5.4, -21), v(6, 4.6, -21), v(8, -1, -20), v(0, -2.6, -20)],
    [v(0, 8.6, -8), v(7.4, 7.4, -8), v(9.4, -1, -8), v(0, -3, -8)],
    [v(0, 12.4, 8), v(8.4, 11.4, 8), v(10.4, -0.6, 8), v(0, -3, 8)],
    [v(0, 16, 22), v(8, 15, 22), v(11, 0, 22), v(0, -2.6, 22)],
  ];
  skin(b, trunk, (i, k) => (k === 0 ? steelLit : k === 1 ? (i % 2 ? STEEL : shade(STEEL, 0.88)) : steelDeep));
  const ribs: Panel = [trunk[1][1], trunk[2][1], trunk[2][2], trunk[1][2]];
  for (let i = 0; i < 6; i++) patch(b, ribs, [0.08 + i * 0.15, 0.16, 0.16 + i * 0.15, 0.62], steelLit, 0.3);
  seam(b, [trunk[0][1], trunk[1][1], trunk[1][2], trunk[0][2]], [0.16, 0.14, 0.9, 0.72], 0.28, steelDeep);

  // Cabina: gota larga de cristal tostado.
  const GLASS = 0xb08e86, GLASS_SIDE = 0x9c8a6c, SOOT = 0x141620;
  const sill = [v(4.4, 7, -16), v(7.4, 9.6, -3), v(6, 15, 16)], ridge = [v(0, 8.4, -17), v(0, 16.4, 0), v(0, 19.4, 15)], eave = [v(2.6, 8, -16.6), v(4.8, 14.6, -1), v(4, 18.4, 15)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], eave[i + 1], eave[i], i ? GLASS : shade(GLASS, 1.12));
    b.both(eave[i], eave[i + 1], sill[i + 1], sill[i], i ? GLASS_SIDE : shade(GLASS_SIDE, 0.84));
  }
  patch(b, [eave[1], eave[2], sill[2], sill[1]], [0.14, 0.2, 0.7, 0.6], shade(GLASS_SIDE, 1.28), 0.12);
  patch(b, [ridge[1], ridge[2], eave[2], eave[1]], [0.3, 0.14, 0.52, 0.94], shade(GLASS, 1.26), 0.12);
  frame(b, [ridge[0], eave[0], sill[0], sill[1], sill[2], eave[2], ridge[2]], 0.5, SOOT);

  // Cola: el centro lleva el dorsal; encima, la deriva; a los lados, las alas. Cada plano traga aire por delante.
  const hub = [v(2.4, 19.6, 14), v(12.2, 8.2, 14)], hubBack = [v(2.2, 19, 42), v(12.4, 7.6, 43)];
  const flank: Panel = [hub[0], hubBack[0], hubBack[1], hub[1]];
  b.both(...flank, hull);
  b.both(v(0, 20, 14), hub[0], hub[1], v(0, 8.4, 14), hullDeep);
  mark(b, '54', flank, [0.5, 0.48], v(0, 0, -1), 1.7, hullLight);
  frame(b, [hub[0], hub[1]], 0.5, wear);
  const plane = (root: readonly [Vec3, Vec3], tip: readonly [Vec3, Vec3], thick: Vec3, zigzag: readonly [readonly [number, number], readonly [number, number]]): void => {
    const under = (p: Vec3, k: number): Vec3 => v(Math.max(0, p.x - thick.x * k), p.y - thick.y * k, p.z);
    const top: Panel = [root[0], root[1], tip[1], tip[0]], base: Panel = [under(root[0], 1), under(root[1], 0.5), under(tip[1], 0.3), under(tip[0], 0.7)];
    b.both(...top, hull);
    b.both(...base, dusk);
    b.both(tip[0], tip[1], base[2], base[3], wear);
    b.both(root[1], tip[1], base[2], base[1], hullDeep);
    slats(b, [root[0], tip[0], base[3], base[0]], [0, 0, 1, 1], 6, false, 0x3f4452);
    frame(b, [root[0], tip[0], tip[1]], 0.44, wear);
    bolt(b, top, zigzag[0], zigzag[1], 6, 0.1, 0.09, accent);
  };
  plane([v(1.8, 20.4, 18), v(1.8, 19.4, 42)], [v(1.6, 33.4, 33), v(1.4, 32, 43)], v(3.6, 0, 0), [[0.16, 0.5], [0.9, 0.66]]);
  plane([v(12, 8.8, 14), v(12.4, 8.4, 43)], [v(25, 5.2, 21), v(25, 4.2, 40)], v(0, 5.4, 0), [[0.06, 0.74], [0.94, 0.74]]);
  // Varillas celestes sobre los planos.
  b.beam(v(2.8, 25.4, 30), v(2.8, 25, 40), 1.6, 1.8, STEEL, steelLit);
  b.beam(v(17, 8.2, 22), v(17.4, 7.6, 34), 2, 1.8, STEEL, steelLit);
  b.beam(v(4, 20.2, 32), v(4.4, 20, 47), 0.7, 0.7, STEEL, steelLit);

  // Popa.
  b.both(v(0, 19, 42), hubBack[0], hubBack[1], v(0, 7.6, 43), hullDark);
  b.both(v(0, 7.6, 43), hubBack[1], v(10.6, -0.4, 42), v(0, -2, 42), hullDark);
  b.both(v(12, 8.4, 14), hubBack[1], v(10.6, -0.4, 42), v(10.6, -0.6, 14), hullDeep);
  b.both(v(0, -3, 14), v(10.6, -0.6, 14), v(10.6, -0.4, 42), v(0, -2, 42), low);
  for (let i = 0; i < 4; i++) b.boxes(0, 12 + i * 1.3, 42.8, 6 - i, 0.5, 0.8, i % 2 ? metalDark : dark);
  b.lamp(24.4, 3.8, 40.4, 1.4, 0.8, 0.8, 0xff3a2a);
  b.lamp(0, 31.4, 43.2, 1, 1.4, 0.6, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BARRACUDA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
