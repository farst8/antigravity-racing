import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Rib } from './forms';
import { body, cell, glazing, slab, stripe } from './forms';
import type { Panel } from './parts';
import { checks, drumNozzle, frame, mark, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Distancia del eje de la nave al de cada casco. */
const HULL_X = 13.3;

const NOZZLES: readonly Nozzle[] = [
  { x: -HULL_X, y: 2.3, z: 40.4, radius: 3 },
  { x: HULL_X, y: 2.3, z: 40.4, radius: 3 },
];

/** Añil en las cubiertas y gris de camuflaje en los costados. */
const PAINT: Paint = { hull: 0x2b2f96, hullDeep: 0x55575e, hullLight: 0xc9c7cc, accent: 0xf3f4f8 };

/** Media sección de un casco, del lomo a la quilla: se completa con su simétrica respecto al eje del casco. */
type Half = readonly [z: number, ...points: ReadonlyArray<readonly [x: number, y: number]>];
const whole = ([z, ...points]: Half): Rib => [
  z, ...points.map(([x, y]) => [HULL_X + x, y] as const), ...[...points].reverse().map(([x, y]) => [HULL_X - x, y] as const),
];

/**
 * Géminis: dos cascos gemelos, largos y afilados, unidos por una pasarela plana. Cada uno lleva su cubierta añil con filete
 * claro, su propia cabina alargada a media eslora y una aleta de cuadros echada hacia atrás sobre el reactor.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.22), low = shade(hullDeep, 0.7);

  const sections: readonly Half[] = [
    [-48.5, [0, -3.5], [2, -3.5], [4.7, -3.7], [4.8, -3.9], [4.8, -4]],
    [-43.5, [0, 2.4], [2, 2], [4.9, -2.4], [5.3, -3.4], [5.4, -4]],
    [-25, [0, 4.3], [2.4, 3.8], [5.5, 0], [6.4, -1.6], [6.7, -4]],
    [-4, [0, 6.3], [2.8, 5.7], [5.9, 2.6], [7.3, 0.6], [7.9, -4]],
    [5, [0, 7], [4.4, 7], [6.4, 3.8], [7.6, 1], [8.1, -4]],
    [18, [0, 8], [6.1, 6], [7, 3.8], [8.2, 1.5], [8.4, -4]],
    [25.6, [0, 9.8], [3.9, 9.4], [7, 4.4], [8.2, 1.5], [8.1, -3]],
    [34.6, [0, 7.3], [3.9, 6.8], [6.8, 3.6], [8.1, 1.4], [7.5, -1.7]],
    [39.2, [0, 5.7], [3.9, 5.3], [4.4, 3], [4.6, 1], [4.4, -1]],
  ];
  // Tiras simétricas a los dos lados del casco: cubierta, filete, costado y bajos.
  const strip = (k: number): number => (k > 4 ? 8 - k : k);
  const rows = body(b, sections.map(whole), (i, k) => {
    const s = strip(k);
    if (k === 4) return hullDark;
    if (i > 5) return s === 0 ? (i % 2 ? hullDeep : shade(hullDeep, 1.15)) : s === 1 ? hullDeep : low;
    return s === 0 ? (i % 2 ? hull : lit) : s === 1 ? hull : s === 2 ? hullDeep : (i % 2 ? low : hullDeep);
  }, hullDeep, dark);
  // Filete claro por el borde de la cubierta y camuflaje de placas en los costados.
  for (const k of [1, 7]) stripe(b, rows, k, k === 1 ? 0.7 : 0.14, k === 1 ? 0.86 : 0.3, hullLight, 0, 6);
  patch(b, cell(rows, 0, 0), [0.05, 0, 0.2, 1], hullLight, 0.2);
  patch(b, cell(rows, 0, 8), [0.05, 0, 0.2, 1], hullLight, 0.2);
  for (let i = 1; i < 5; i++) for (let j = 0; j < 3; j++) patch(b, cell(rows, i, 3), [j * 0.32 + 0.04, (j * 5 + i) % 3 * 0.16, j * 0.32 + 0.2, 0.6 + ((j + i) % 2) * 0.36], hullLight, 0.16);
  for (let i = 0; i < 7; i++) patch(b, cell(rows, 4, 3), [0.1 + i * 0.12, 0.22, 0.16 + i * 0.12, 0.9], dark, 0.24);
  // Lomo de popa a placas claras y dorsal.
  for (const k of [0, 8]) patch(b, cell(rows, 6, k), [0.12, 0.1, 0.62, 0.8], hullLight, 0.2);
  mark(b, '26', cell(rows, 6, 2), [0.42, 0.45], v(0, 0, -1), 1.2, accent);
  mark(b, '26', cell(rows, 1, 0), [0.24, 0.2], v(-1, 0, 0), 0.7, accent);
  seam(b, cell(rows, 2, 0), [0.1, 0.1, 0.9, 0.8], 0.26, lit);
  seam(b, cell(rows, 2, 8), [0.1, 0.2, 0.9, 0.9], 0.26, lit);

  glazing(b, ([
    [-6.6, [0, 6.2], [0.1, 6.2], [0.3, 6]],
    [1.6, [0, 9.4], [1.3, 9], [3.6, 6.8]],
    [9.2, [0, 13], [1.9, 12.6], [5.2, 6.9]],
    [18, [0, 11.4], [2.6, 10.9], [6.2, 6.1]],
    [25.6, [0, 9.9], [3.6, 9.6], [3.9, 9.4]],
  ] as readonly Half[]).map(whole), { tint: 0x2f7cc0, frame: 0x2a2d38, posts: [2, 3], opaque: (i, k) => {
    const s = k > 2 ? 4 - k : k;
    return k === 2 ? shade(0x2f7cc0, 0.7) : shade(0x2f7cc0, s === 0 ? 1.1 + 0.16 * (i % 2) : 0.72 + 0.12 * (i % 2));
  } });
  frame(b, [v(HULL_X + 0.3, 6, -6.6), v(HULL_X + 3.6, 6.8, 1.6), v(HULL_X + 5.2, 6.9, 9.2), v(HULL_X + 6.2, 6.1, 18), v(HULL_X + 3.9, 9.4, 25.6)], 0.6, 0x2a2d38);

  // Pasarela: cuña plana entre los dos cascos, con camuflaje dentado.
  const walk: Panel = [v(-5.8, 1.3, -3), v(-5.8, 2.3, 17.4), v(5.8, 2.3, 17.4), v(5.8, 1.3, -3)];
  slab(b, [v(-6.4, 1.3, -3), v(-6.4, 2.3, 17.4), v(6.4, 2.3, 17.4), v(6.4, 1.3, -3)], v(0, -2, 0), [hullDeep, hullDark, metal], true);
  for (let i = 0; i < 4; i++) patch(b, walk, [0.12 + i * 0.13, 0.02 + i * 0.24, 0.42 + i * 0.13, 0.26 + i * 0.24], hullLight, -0.16, true);
  patch(b, walk, [0.86, 0.02, 0.94, 0.98], dark, -0.2, true);
  b.boxes(0, 2.6, 7, 1.2, 0.5, 18, metalDark, metal);

  // Aletas de cuadros.
  const fin: Panel = [v(HULL_X + 0.35, 8.8, 26.4), v(HULL_X + 0.35, 5.4, 38.8), v(HULL_X + 0.35, 21.8, 42.7), v(HULL_X + 0.35, 21.8, 36.6)];
  slab(b, fin, v(-0.7, 0, 0), [accent, accent, hullLight]);
  for (const lift of [0.16, -0.86]) checks(b, fin, [0, 0, 1, 1], 4, 6, dark, lift);
  b.lamp(HULL_X, 22, 41.6, 0.7, 0.6, 1.2, 0xff3a2a);

  // Popa: marco con ranuras alrededor de cada boca.
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) b.boxes(HULL_X + side * 3.7, 0.4 + i * 1.6, 39.4, 0.9, 0.8, 0.6, metalDark);
  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GEMINIS: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
