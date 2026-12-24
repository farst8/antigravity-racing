import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11.6, y: 5, z: 42, radius: 4.2 },
  { x: 11.6, y: 5, z: 42, radius: 4.2 },
];

/** Magenta con llamas amarillas en la popa. */
const PAINT: Paint = { hull: 0xcc3cac, hullDeep: 0x7a1c62, hullLight: 0xf08ad6, accent: 0xd6d41e };
const GLASS = 0x6f9d98;

/** Casco en planta: profundidad, semiancho y altura del hombro. */
const HULL: ReadonlyArray<readonly [z: number, w: number, top: number]> = [
  [-44, 8.6, 3], [-34, 15.6, 5.2], [-20, 21.4, 7.6], [-4, 25, 9.4], [12, 25.6, 10.4], [26, 23.4, 10.4], [38, 18.6, 9.4],
];

/**
 * Salamandra: casco de lancha con el parabrisas casi a ras, desde la proa hasta media eslora. Dos lomos con toma de aire flanquean
 * el hueco del centro, y una aleta sola, alta y echada atrás, remata la popa entre llamas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const lit = shade(hull, 1.16), dusk = shade(hull, 0.76), plum = shade(hullDeep, 0.62), rim = 0x5c1030;

  const rings = HULL.map(([z, w, top]) => [v(0, top * 1.06, z), v(w * 0.4, top, z), v(w * 0.76, top * 0.78, z), v(w, 2, z), v(w * 0.92, -2.6, z), v(w * 0.62, -4, z), v(0, -4.2, z)]);
  skin(b, rings, (i, k) => (k > 3 ? hullDark : k === 3 ? (i > 4 ? hullDeep : dusk) : k === 2 ? (i % 2 ? hull : shade(hull, 0.92)) : k === 1 ? lit : hull));
  const stern = rings[6];
  b.both(stern[0], stern[1], stern[5], stern[6], hullDark);
  b.both(stern[1], stern[2], stern[4], stern[5], hullDark);
  b.both(stern[2], stern[3], stern[4], stern[4], hullDark);
  // Proa: frontal plano con dorsal y dos ranuras, y mejillas negras.
  b.both(v(0, 4.6, -43), v(4.4, 4.4, -43), v(3.6, -1.6, -49), v(0, -1.6, -49.4), dusk);
  b.both(v(4.4, 4.4, -43), rings[0][2], rings[0][4], v(3.6, -1.6, -49), 0x35112c);
  b.both(rings[0][2], rings[0][3], rings[0][4], rings[0][4], plum);
  b.both(v(0, -1.6, -49.4), v(3.6, -1.6, -49), rings[0][4], v(0, -4.2, -44), hullDark);
  const plate: Panel = [v(-3.6, -1.6, -49.1), v(3.6, -1.6, -49.1), v(4.4, 4.4, -43.1), v(-4.4, 4.4, -43.1)];
  mark(b, '66', plate, [0.5, 0.66], v(-1, 0, 0), 0.82, white, [1]);
  for (const w of [0.1, 0.24]) patch(b, plate, [0.12, w, 0.88, w + 0.07], dark, 0.24, true);

  // Parabrisas largo a ras del casco, con reflejos en diagonal.
  const [g0, g1, g2] = [v(4.4, 4.9, -43), v(8.2, 9.4, -20), v(6.4, 13.4, -8)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.5, p.z);
  b.both(mid(g0), g0, g1, mid(v(0, 11, -20)), GLASS);
  b.both(v(0, 11.5, -20), g1, g2, mid(g2), shade(GLASS, 1.14));
  const pane: Panel = [mid(g0), v(0, 11.5, -20), g1, g0];
  for (const [u, k] of [[0.12, 1.3], [0.36, 0.72], [0.6, 1.36], [0.8, 0.78]] as const) b.both(...([[u, 0], [u + 0.1, 0], [u + 0.2, 1], [u + 0.08, 1]].map(([s, t]) => { const p = between(between(pane[0], pane[1], s), between(pane[3], pane[2], s), t * 0.94); return v(p.x, p.y + 0.12, p.z); }) as unknown as Panel), shade(GLASS, k));
  frame(b, [mid(g0), g0, g1, g2, mid(g2)], 0.7, 0x2c2028);

  // Lomo central: sube tras el cristal y cae hacia la popa por el hueco entre los hombros.
  const crest = [
    [v(0, 14, -8), v(6.4, 13.4, -8), v(9, 8.4, -10)], [v(0, 16.4, 4), v(6.8, 15.4, 4), v(9.6, 9.6, 4)],
    [v(0, 16.2, 16), v(6.6, 15.2, 16), v(9.4, 10, 16)], [v(0, 13.6, 38), v(6.4, 12.8, 38), v(8.8, 9.6, 38)],
  ];
  skin(b, crest, (i, k) => (k ? (i === 0 ? dusk : hullDeep) : i === 1 ? lit : hull));
  b.both(crest[3][0], crest[3][1], crest[3][2], v(0, 6, 38), plum);
  const spine: Panel = [crest[2][0], crest[3][0], crest[3][1], crest[2][1]];
  seam(b, [crest[0][0], crest[1][0], crest[1][1], crest[0][1]], [0.16, 0.1, 0.6, 0.72], 0.26, dusk);

  // Hombros con toma de láminas amarillas y aros rojos.
  const pods = [
    [v(9.8, 9.8, -10), v(10.6, 9.8, -10), v(14.8, 8.4, -9), v(15.4, 6, -8)], [v(9.6, 15.4, -3), v(11.4, 15.6, -3), v(16, 13.4, -2), v(19.6, 7.4, -1)],
    [v(9.4, 15.8, 14), v(11.6, 16, 14), v(17, 13.4, 14), v(20.6, 8, 14)], [v(9, 14.4, 28), v(11.4, 14.4, 28), v(16.6, 12, 28), v(19.8, 7.8, 28)], [v(8.8, 12, 38), v(10.6, 12, 38), v(14.8, 10.4, 38), v(17, 7, 38)],
  ];
  skin(b, pods, (i, k) => (i === 0 ? hullDeep : k === 0 ? hullLight : k === 1 ? (i === 1 ? hullLight : lit) : hull));
  for (let i = 0; i < 4; i++) b.both(pods[i][0], pods[i + 1][0], v(9, 8.6, pods[i + 1][0].z), v(9.4, 8, pods[i][0].z), hullDeep);
  b.both(pods[4][0], pods[4][2], pods[4][3], v(8.8, 7, 38), plum);
  const mouth: Panel = [pods[0][1], pods[0][2], pods[1][2], pods[1][1]];
  patch(b, mouth, [0.06, 0.1, 0.94, 0.94], dark, 0.24);
  for (let i = 0; i < 4; i++) patch(b, mouth, [0.12, 0.16 + i * 0.19, 0.88, 0.26 + i * 0.19], shade(accent, 0.72), 0.36);
  for (const [i, t] of [[1, 0.06], [2, 0.12]] as const) frame(b, pods[i].slice(1).map((p, k) => { const q = between(p, pods[i + 1][k + 1], t); return v(q.x, q.y + 0.1, q.z); }), 0.6, rim);

  // Costados: juntas, escotillas y dorsal.
  for (const i of [2, 4, 5]) frame(b, rings[i].slice(2, 5).map((p) => v(p.x * 1.006, p.y + 0.06, p.z)), 0.3, hullDeep);
  frame(b, rings.slice(0, 6).map((r) => v(r[2].x, r[2].y + 0.12, r[2].z)), 0.34, plum);
  mark(b, '66', [rings[2][2], rings[3][2], rings[3][3], rings[2][3]], [0.44, 0.54], v(0, 0, -1), 1.44, white);
  seam(b, [rings[3][2], rings[4][2], rings[4][3], rings[3][3]], [0.52, 0.16, 0.86, 0.8], 0.28, dusk);
  const cheek: Panel = [rings[1][1], rings[2][1], rings[2][2], rings[1][2]];
  seam(b, cheek, [0.5, 0.42, 0.72, 0.78], 0.26, hullDeep);

  // Llamas: banda amarilla a popa y lenguas que corren hacia proa.
  const flank: Panel = [rings[5][2], rings[6][2], rings[6][3], rings[5][3]], quarter: Panel = [rings[4][2], rings[6][2], rings[6][3], rings[4][3]], cover: Panel = [pods[3][1], pods[4][1], pods[4][3], pods[3][3]], shoulder: Panel = [pods[2][1], pods[3][1], pods[3][3], pods[2][3]];
  patch(b, flank, [0.5, 0, 1, 1], accent, 0.16);
  patch(b, spine, [0.72, 0, 1, 1], accent, 0.16);
  patch(b, cover, [0.36, 0, 1, 1], accent, 0.5);
  for (let i = 0; i < 4; i++) {
    tongue(b, quarter, [0.78, 0.12 + i * 0.25], [i % 2 ? 0.3 : 0.12, 0.1 + i * 0.24], 0.2, accent, 0.3);
    tongue(b, spine, [0.74, 0.12 + i * 0.24], [i % 2 ? 0.34 : 0.06, 0.16 + i * 0.22], 0.22, accent, 0.22);
    if (i < 3) tongue(b, shoulder, [1, 0.18 + i * 0.32], [i % 2 ? 0.36 : 0.56, 0.22 + i * 0.3], 0.26, accent, 0.5);
    if (i < 3) tongue(b, cover, [0.4, 0.18 + i * 0.32], [0, 0.18 + i * 0.32], 0.26, accent, 0.5);
  }

  // Aleta única, alta y muy tendida, con su llama.
  const [f0, f1, f2, f3] = [v(0.9, 12, 26), v(0.9, 12, 37), v(0.4, 35, 53), v(0.4, 34, 46.6)], fin: Panel = [f0, f1, f2, f3];
  b.both(...fin, hull);
  b.both(between(f0, f1, 0.72), f1, f2, between(f3, f2, 0.62), accent);
  for (let i = 0; i < 6; i++) {
    const at = (u: number, w: number): Vec3 => { const p = between(between(f0, f1, u), between(f3, f2, u), w); return v(p.x + 0.12, p.y, p.z); }, w = 0.06 + i * 0.15;
    b.both(at(0.74, w), at(0.74, w + 0.1), at(0.2 + (i % 2) * 0.18, w + 0.12), at(0.44, w + 0.03), accent);
  }
  for (const [p, q, paint] of [[f0, f3, lit], [f3, f2, lit], [f1, f2, shade(accent, 0.7)]] as const) b.quad(p, q, v(-q.x, q.y, q.z), v(-p.x, p.y, p.z), paint);
  b.lamp(0, 35.2, 50, 0.9, 0.6, 3, 0xff3a2a);

  for (let i = 0; i < 4; i++) b.boxes(0, 0.4 + i * 1.6, 38.4, 9, 0.7, 0.8, metalDark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const SALAMANDRA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
