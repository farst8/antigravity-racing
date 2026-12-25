import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { body, cell, glazing, slab } from './forms';
import type { Panel } from './parts';
import { darkNozzle, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11.4, y: 4.5, z: 39.4, radius: 3.5 },
  { x: 11.4, y: 4.5, z: 39.4, radius: 3.5 },
];

/** Gris de caza, morro azul marino y escamas azules en las derivas. */
const PAINT: Paint = { hull: 0x989ba7, hullDeep: 0x5f6373, hullLight: 0xc4c7d2, accent: 0x2f42b0 };

/**
 * Garza: caza de combate. Morro largo y romo en azul marino, cabina facetada muy alta sobre el centro, dos góndolas en rombo
 * con su reactor a los lados de la popa y, en la punta de unas alas cortas, derivas altísimas que siguen por debajo del ala.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const navy = shade(accent, 0.62), low = shade(hullDeep, 0.8);

  const hullRows = body(b, [
    [-41, [0, 5], [3.4, 4.9], [5.9, 3.2, 0.3], [4.6, 1.5], [0, 1.4]],
    [-31, [0, 6.8], [4.4, 6.6], [8.1, 3.1, 1.6], [5.8, 0.4], [0, 0.3]],
    [-21.4, [0, 8.5], [5.1, 8.3], [10.2, 3, 2.8], [7, -0.7, 2.8], [0, -0.8, 2.8]],
    [-10, [0, 9.8], [6.8, 9], [11.8, 3.7], [8.4, -0.8], [0, -0.9]],
    [4, [0, 10.6], [8.4, 9.9], [13.5, 4.6], [10.4, -0.8], [0, -0.9]],
    [12, [0, 10.6], [8.4, 9.9], [19.6, 4.7], [17, -0.8], [0, -0.9]],
    [22, [0, 10.4], [8.4, 9.7], [9.4, 4.6], [8.6, -0.8], [0, -0.9]],
  ], (i, k) => (k === 3 ? hullDark : i < 2 ? (k === 0 ? accent : k === 1 ? shade(accent, 0.8) : navy) : k === 0 ? hullLight : k === 1 ? (i % 2 ? hull : shade(hull, 1.08)) : k === 2 ? (i === 4 ? dark : hullDeep) : hullDeep), navy);
  // Morro: junta, sensores y dorsal.
  patch(b, cell(hullRows, 1, 0), [0.88, 0, 0.96, 1], hullLight, 0.2);
  patch(b, cell(hullRows, 1, 1), [0.88, 0, 0.96, 1], hullLight, 0.2);
  seam(b, cell(hullRows, 0, 0), [0.24, 0.14, 0.86, 0.8], 0.26, shade(accent, 1.4));
  mark(b, '48', cell(hullRows, 1, 0), [0.42, 0], v(-1, 0, 0), 0.92, white, [1]);
  for (const x of [1.6, 3.6]) b.boxes(x, 3.2, -41, 1.1, 1.6, 0.5, dark);
  mark(b, '48', cell(hullRows, 2, 1, 4, 2), [0.4, 0.5], v(0, 0, -1), 1.45, white);
  seam(b, cell(hullRows, 3, 1), [0.42, 0.14, 0.94, 0.86], 0.28, hullDeep);
  for (let i = 0; i < 4; i++) patch(b, cell(hullRows, 3, 2), [0.2 + i * 0.12, 0.2, 0.26 + i * 0.12, 0.7], metalDark, 0.2);
  // Toma de aire del costado, con sus láminas.
  slats(b, cell(hullRows, 4, 2), [0.04, 0.06, 0.96, 0.94], 4, true, 0x8f93a0);
  b.beam(v(13.6, 4.8, 4), v(19.7, 4.9, 12), 0.7, 0.7, hullLight);

  glazing(b, [
    [-15.6, [0, 10], [2.8, 9.9], [3.4, 9.5]],
    [-6, [0, 13], [3.5, 12.7], [5.8, 9.6]],
    [1, [0, 15.2], [4.1, 14.8], [7.6, 10]],
    [4, [0, 15.5], [4.3, 15.1], [8.5, 10]],
    [15.4, [0, 16.6], [4.7, 16.3], [5, 15.9]],
  ], { tint: 0x2f86c0, frame: 0x3a3d4a, posts: [1, 3] });
  // Carenado: sube tras el cristal y acaba en un corte inclinado con rejilla.
  const cowl = body(b, [
    [4, [8.4, 10.1], [8.5, 10], [8.6, 9.8]],
    [15.4, [4.8, 16.1], [8.4, 10], [8.6, 9.7]],
    [26, [4.7, 16.4], [8, 10.2, -1.6], [8.6, 9.6, -2]],
  ], (i, k) => (k ? hullDeep : i ? hull : hullLight));
  const spine = body(b, [[15.4, [0, 16.8], [4.8, 16.3]], [26, [0, 16.8], [4.7, 16.4]]], () => hullLight);
  seam(b, cell(spine, 0, 0), [0.14, 0.1, 0.86, 0.84], 0.28, hullDeep);
  seam(b, cell(cowl, 1, 0), [0.1, 0.12, 0.86, 0.8], 0.28, hullDeep);
  const gill: Panel = [v(0, 10.2, 24.4), v(8, 10.2, 24.4), v(6.4, 3.8, 21.8), v(0, 3.8, 21.8)];
  b.both(v(0, 16.8, 26), v(4.7, 16.4, 26), v(8, 10.2, 24.4), v(0, 10.2, 24.4), hullDeep);
  b.both(...gill, dark);
  slats(b, gill, [0, 0.06, 0.98, 0.94], 4, true, 0x9a9daa);
  b.both(v(0, 3.8, 21.8), v(6.4, 3.8, 21.8), v(8.6, -0.8, 22), v(0, -0.9, 22), 0x2c2f38);
  b.lamp(0, 14.4, 25.8, 3.6, 0.8, 0.5, 0xff3a2a);

  // Góndolas en rombo.
  const pod = body(b, [
    [11.8, [8.4, 9.9], [13.4, 7.6], [19.6, 4.7], [17, -0.8], [8.4, -0.8], [7, 4], [8.4, 9.9]],
    [22, [9.8, 10.2], [13.6, 7.6], [18.4, 4.7], [15.9, -0.8], [8.4, -0.8], [6.9, 3.8], [9.8, 10.2]],
    [32.6, [11, 10.9], [13.9, 7.8], [17, 4.7], [14.5, -0.9], [8.5, -0.9], [6.7, 3.5], [11, 10.9]],
    [34.4, [11.2, 11.1], [14, 7.9], [16.8, 4.7], [14.4, -0.9], [8.5, -0.9], [6.6, 3.5], [11.2, 11.1]],
    [37.8, [11.5, 11.3], [13.9, 8], [16.4, 4.7], [14.1, -0.9], [8.6, -0.9], [6.5, 3.4], [11.5, 11.3]],
  ], (i, k) => (i === 2 ? metal : k === 0 ? (i ? hullLight : hull) : k === 1 ? hull : k === 2 ? hullDeep : k === 5 ? hull : low), undefined, dark);
  seam(b, cell(pod, 0, 1), [0.3, 0.14, 0.92, 0.86], 0.28, hullDeep);
  seam(b, cell(pod, 1, 0, 2, 2), [0.12, 0.12, 0.8, 0.88], 0.28, hullDeep);
  patch(b, cell(pod, 1, 1), [0.3, 0.3, 0.5, 0.7], accent, 0.24);

  // Alas y derivas, con las escamas azules pegadas al canto de popa.
  const wing: Panel = [v(19.4, 5, 12), v(15.4, 5, 38), v(24.6, 5, 38), v(24.4, 5, 14)];
  slab(b, wing, v(0, -1, 0), [hull, hullDeep, hullLight]);
  seam(b, wing, [0.3, 0.16, 0.9, 0.86], 0.3, hullDeep);
  patch(b, wing, [0.92, 0.04, 0.99, 0.96], hullDeep, 0.2);
  const fin: Panel = [v(24.5, 4.8, 13.6), v(24.5, 4.8, 38.2), v(28, 29, 38.2), v(28, 29, 30)], keel: Panel = [v(24.5, 4.8, 13.6), v(24.5, 4.8, 38.2), v(27.9, -3.6, 38.2), v(27.9, -3.6, 22)];
  slab(b, fin, v(-1, 0, 0), [hull, hullDeep, hullLight]);
  slab(b, keel, v(-1, 0, 0), [hullDeep, low, hullLight]);
  const scale = (panel: Panel, u: number, w: number, du: number, dw: number): void => {
    for (const lift of [0.18, -1.2]) {
      const at = (x: number, y: number): Vec3 => onPanel(panel, u + x * du, w + y * dw, lift);
      b.both(at(-1, 0), at(-0.6, -0.9), at(0.6, -0.9), at(1, 0), accent);
      b.both(at(1, 0), at(0.6, 0.9), at(-0.6, 0.9), at(-1, 0), shade(accent, 1.3));
    }
  };
  for (let i = 0; i < 6; i++) scale(fin, 0.8 - i * 0.02, 0.1 + i * 0.16, 0.13 + i * 0.012, 0.07);
  scale(keel, 0.8, 0.26, 0.13, 0.2);
  scale(keel, 0.82, 0.74, 0.13, 0.2);
  b.lamp(28, 29.2, 36.8, 0.8, 0.6, 1.6, 0xff3a2a);
  mark(b, 'HERON', fin, [0.36, 0.2], v(0, 0, -1), 0.72, white);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GARZA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
