import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin, slabFin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -13.6, y: 1.8, z: 36, radius: 3.8 },
  { x: 13.6, y: 1.8, z: 36, radius: 3.8 },
  { x: 0, y: 4, z: 40, radius: 2.8 },
];

/** Azul eléctrico de una sola pieza, collar de cobre y timones a franjas. */
const PAINT: Paint = { hull: 0x2433e2, hullDeep: 0x161d9c, hullLight: 0x6f7cf2, accent: 0xc8803e };
const GLASS = { front: 0x6f7391, side: 0x4c5072, back: 0x868aa6 } as const;
const STRIPE = 0xc9202b;

/**
 * Marlín: cuña azul de planchas rectas. Morro estrecho con la cabina larga encima, dos hombros con collar de cobre y toma
 * iluminada, lomo facetado en el centro y, por fuera de los hombros, dos aletas altas con el canto de atrás a franjas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.18), low = shade(hullDeep, 0.72);

  // Fuselaje: punta roma y baja que se ensancha hasta el collar y sigue por el centro hasta la popa.
  const body = [
    [v(0, 2.4, -48), v(2.9, 2.2, -48), v(3.6, 0.6, -48), v(2.9, -0.9, -48), v(0, -1, -48)],
    [v(0, 4.6, -38), v(4.5, 4.2, -38), v(6.2, 1.2, -38), v(4.9, -1.9, -38), v(0, -2.1, -38)],
    [v(0, 7, -24), v(6.4, 6.6, -24), v(8.6, 2, -24), v(6.6, -2.8, -24), v(0, -3, -24)],
    [v(0, 9.4, -10), v(7.6, 8.8, -10), v(10, 2.8, -10), v(8, -3.4, -10), v(0, -3.6, -10)],
    [v(0, 9.6, 4), v(8, 8.6, 4), v(10, 3, 4), v(9, -3.6, 4), v(0, -3.8, 4)],
    [v(0, 8.6, 32), v(7.6, 7.6, 32), v(9, 3, 32), v(8, -3, 32), v(0, -3.2, 32)],
  ];
  skin(b, body, (i, k) => (k === 3 ? hullDark : k === 2 ? (i < 3 ? hullDeep : low) : k === 0 ? (i === 0 ? lit : hull) : i === 2 ? lit : hull));
  b.both(...([body[0][0], body[0][1], body[0][2], v(0, 0.6, -48)] as Panel), hullDeep);
  b.both(v(0, 0.6, -48), body[0][2], body[0][3], body[0][4], low);

  // Cabina: capó negro de dos caras, parabrisas largo, travesaño y cristal de atrás cerrado en pico.
  const [c0, c1, c2, c3, c4] = [v(3, 4.5, -41), v(3.4, 8.6, -33), v(4, 12.8, -17), v(3.6, 12.6, -9), v(1.4, 10.4, -2)];
  const [s1, s2, s3] = [v(5.2, 5.6, -33), v(7, 8, -16), v(6.2, 8.9, -7)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.5, p.z);
  b.both(mid(c0), c0, c1, mid(c1), 0x1b1e2a);
  b.both(c0, s1, c1, c1, dark);
  b.both(mid(c1), c1, c2, mid(c2), GLASS.front);
  b.both(between(mid(c1), mid(c2), 0.5), between(c1, c2, 0.62), c2, mid(c2), shade(GLASS.front, 1.25));
  b.both(c1, s1, s2, c2, GLASS.side);
  b.both(mid(c2), c2, c3, mid(c3), GLASS.back);
  b.both(c2, s2, s3, c3, shade(GLASS.side, 1.2));
  b.both(mid(c3), c3, c4, mid(c4), hull);
  b.both(c3, s3, c4, c4, hullDeep);
  frame(b, [c0, s1, s2, s3, c3], 1, 0x2c2a26);
  frame(b, [mid(c2), c2, s2], 0.8, metal);
  frame(b, [mid(c1), c1, s1], 0.6, metalDark);
  frame(b, [mid(c3), c3], 0.8, 0x2c2a26);
  b.lamp(0, 11.6, -0.4, 0.9, 0.7, 1.2, 0xff3a2a);

  // Lomo: cresta facetada que sube desde la cabina, abre en dos hombreras y termina en pico.
  const ridge = [
    [v(0, 10.8, -4), v(2, 10, -4), v(6.6, 8.6, -4)], [v(0, 12.4, 10), v(3.4, 11.2, 10), v(8, 8.6, 10)],
    [v(0, 12.6, 22), v(5.6, 11.8, 22), v(8.8, 8.2, 22)], [v(0, 11.2, 31), v(4.6, 10.4, 31), v(7.8, 7.8, 31)], [v(0, 8.2, 38), v(2.2, 7.8, 38), v(5, 6, 38)],
  ];
  skin(b, ridge, (i, k) => (k === 0 ? (i === 0 ? hullLight : i === 1 ? hull : lit) : i === 1 ? hullLight : i === 2 ? hull : hullDeep));
  b.both(...([ridge[4][0], ridge[4][1], ridge[4][2], v(0, 1, 34)] as Panel), hullDark);
  b.both(ridge[4][2], ridge[3][2], v(8, -3, 32), v(0, 1, 34), low);
  b.lamp(5.8, 12.2, 22.4, 0.8, 0.6, 1.2, 0xff3a2a);
  seam(b, [ridge[1][0], ridge[2][0], ridge[2][1], ridge[1][1]], [0.12, 0.14, 0.88, 0.86], 0.3, hullLight);

  // Hombros: frente inclinado con la toma, collar de cobre y plancha larga que cae hacia fuera.
  const pod = (z: number, x0: number, y0: number, x1: number, y1: number, bottom: number): Vec3[] => [v(x0, y0, z), v(x1, y1, z), v(x1 + 1, y1 - 3.4, z), v(x1 - 0.6, bottom, z), v(8, bottom - 0.2, z)];
  const pods = [pod(-12, 8.6, 6.4, 14.6, 4.4, -2.6), pod(-8.6, 8.6, 7.6, 15.8, 5.4, -3.2), pod(-4.6, 8.6, 8, 16.6, 5.8, -3.4), pod(6, 8, 8.8, 19, 6.6, -3.8), pod(33, 7.6, 7.8, 19.4, 6.2, -3)];
  skin(b, pods, (i, k) => (i === 1 ? (k < 3 ? accent : hullDark) : k === 0 ? (i === 0 ? hullDeep : i === 2 ? lit : hull) : k === 1 ? (i === 2 ? lit : hullDeep) : k === 2 ? hullDeep : hullDark));
  b.both(...([pods[0][0], pods[0][1], pods[0][2], pods[0][4]] as Panel), hullDark);
  b.both(pods[0][4], pods[0][2], pods[0][3], pods[0][4], dark);
  b.boxes(12.4, 1.2, -12.2, 5, 3.4, 1.4, 0x3a3528);
  b.lamp(12.4, 1.2, -13, 3.6, 2, 0.6, 0xffc94a);
  b.both(...([pods[4][0], pods[4][1], pods[4][3], pods[4][4]] as Panel), hullDark);

  // Rejillas y rótulo sobre la plancha del hombro.
  const deck: Panel = [pods[3][0], pods[4][0], pods[4][1], pods[3][1]];
  for (let i = 0; i < 9; i++) patch(b, deck, [0.36 + i * 0.062, 0.12, 0.396 + i * 0.062, 0.3], dark, 0.2);
  seam(b, deck, [0.33, 0.07, 0.93, 0.35], 0.26, hullLight);
  const front: Panel = [pods[2][0], pods[3][0], pods[3][1], pods[2][1]];
  seam(b, front, [0.12, 0.14, 0.9, 0.84], 0.26, hullLight);
  mark(b, 'MARLIN', deck, [0.62, 0.66], v(0, 0, -1), 1.3, white);

  // Aletas: planchas altas, algo abiertas, que bajan más que el casco y cierran los hombros por fuera.
  const fin: Panel = [v(21, -5.4, 3), v(22.4, -4.4, 37), v(27, 20.6, 38.4), v(26, 19, 20)];
  slabFin(b, fin, 1.5, hull, hullDeep, hullLight);
  b.both(v(19, 6, 8), v(19.4, 5.6, 32), v(22.6, 4, 35), v(21.4, 5, 9), hull);
  b.both(v(19, -2, 8), v(19.4, -2, 32), v(21.6, -3, 35), v(20.4, -4, 9), hullDark);
  for (let i = 0; i < 7; i++) {
    const w = 0.36 + i * 0.086;
    patch(b, fin, [0.86, w, 1, w + 0.086], i % 2 ? white : STRIPE, 0.18);
    const back = fin.map((p) => v(p.x - 1.5, p.y, p.z)) as unknown as Panel;
    b.both(...([[0.86, w], [0.86, w + 0.086], [1, w + 0.086], [1, w]].map(([u, k]) => {
      const p = onPanel(back, u, k);
      return v(p.x - 0.18, p.y, p.z);
    }) as unknown as Panel), i % 2 ? white : STRIPE);
  }
  patch(b, fin, [0.82, 0.5, 0.86, 0.58], metalDark, 0.24);
  patch(b, fin, [0.82, 0.8, 0.86, 0.88], metalDark, 0.24);
  for (let i = 0; i < 9; i++) patch(b, fin, [0.17 + i * 0.006, 0.12 + i * 0.056, 0.25 + i * 0.006, 0.145 + i * 0.056], hullLight, 0.18);
  mark(b, '62', fin, [0.6, 0.42], v(0, 0, -1), 1.4, white);
  mark(b, '62', [v(-3.6, 3.5, -44), v(3.6, 3.5, -44), v(3, 2.6, -48), v(-3, 2.6, -48)], [0.5, 0.42], v(-1, 0, 0), 0.74, white, [1]);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARLIN: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
