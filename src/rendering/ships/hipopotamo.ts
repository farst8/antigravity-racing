import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang, slats } from './decals';
import { body, cell, glazing, stripe } from './forms';
import { darkNozzle, mark, patch, rivets, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11.3, y: 5.3, z: 37.8, radius: 2.7 },
  { x: 11.3, y: 5.3, z: 37.8, radius: 2.7 },
  { x: -3.8, y: 5.3, z: 37.8, radius: 2.7 },
  { x: 3.8, y: 5.3, z: 37.8, radius: 2.7 },
];

/** Violeta con un cinturón azul noche. */
const PAINT: Paint = { hull: 0x8a48d0, hullDeep: 0x4c2488, hullLight: 0xe6dff2, accent: 0xffd21e };

/**
 * Hipopótamo: un cuerpo alto sobre dos patines anchos y largos, como un trineo. El cinturón azul noche rodea el casco y se
 * afila hacia el morro; encima van la cabina y una joroba con rejilla que acaba cortada a popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const lit = shade(hull, 1.14), navy = 0x1d1c52;

  const skid = body(b, [
    [-39.6, [12.6, 1.4], [21.6, 1.4], [21.8, 1.1], [12.6, 1.1], [12.6, 1.4]],
    [-27, [12.6, 1.4], [21.6, 1.4], [25, -4], [12.6, -4], [12.6, 1.4]],
    [6, [12.6, 1.4], [21.6, 1.4], [25, -4], [12.6, -4], [12.6, 1.4]],
    [39, [12.6, 1.4], [21.6, 1.4], [25, -4], [12.6, -4], [12.6, 1.4]],
  ], (i, k) => (k === 0 ? (i % 2 ? hull : lit) : k === 1 ? hull : k === 3 ? hullDeep : hullDark), hullDeep, 0x33363f);
  stripe(b, skid, 1, 0.5, 1, navy, 0);
  stripe(b, skid, 1, 0.1, 0.22, navy, 0);
  for (const i of [1, 2]) {
    seam(b, cell(skid, i, 0), [0.04, 0.12, 0.96, 0.88], 0.32, hullDeep);
    for (let j = 0; j < 3; j++) patch(b, cell(skid, i, 0), [0.16 + j * 0.3, 0.36, 0.3 + j * 0.3, 0.64], j % 2 ? metalDark : dark, 0.18);
  }
  for (let i = 0; i < 4; i++) b.boxes(18, -3 + i * 1.2, 39.1, 9.6 - i * 0.6, 0.5, 0.5, i % 2 ? metal : metalDark);
  b.lamp(22.4, 0.4, -36, 0.6, 0.6, 1.6, 0xffd070);
  for (const z of [-14, 24]) b.boxes(14, 1.8, z, 3.2, 1.2, 9, metalDark, metal);

  // Casco, del cinturón a los bajos.
  const hullRows = body(b, [
    [-27.4, [0, 6.5], [9, 6.4], [9.8, 6.1], [9.8, 5.8], [0, 5.7]],
    [-18, [0, 8.4], [8, 8.8], [12, 7.4], [14.6, 1.4], [0, 1.3]],
    [0, [0, 11.8], [8.9, 12.1], [14.7, 10.7], [15, 1.4], [0, 1.3]],
    [18, [0, 12.7], [9, 12.9], [15, 11.4], [15.2, 1.4], [0, 1.3]],
    [36, [0, 12.1], [8.9, 12.2], [15.4, 10.7], [15.6, 1.4], [0, 1.3]],
  ], (i, k) => (k === 3 ? (i ? hullDark : hullLight) : k === 2 ? (i === 0 ? hullLight : i % 2 ? hull : shade(hull, 0.92)) : k === 1 ? navy : i === 0 ? navy : hullDeep), navy, 0x23252b);
  patch(b, cell(hullRows, 0, 3), [0.42, 0, 0.6, 1], hull, 0.18);
  stripe(b, hullRows, 2, 0, 0.1, navy);
  fang(b, cell(hullRows, 1, 2), [0.02, 0.98], [0.5, 0.1], 0.9, hullLight);
  mark(b, 'HIPPO', cell(hullRows, 2, 2), [0.52, 0.56], v(0, 0, -1), 1.15, accent);
  mark(b, '29', cell(hullRows, 1, 2), [0.74, 0.62], v(0, 0, -1), 1, hullLight);
  for (const w of [0.44, 0.74]) for (let i = 0; i < 6; i++) patch(b, cell(hullRows, 3, 2), [0.42 + i * 0.09, w, 0.47 + i * 0.09, w + 0.2], dark, 0.2);
  rivets(b, cell(hullRows, 2, 1), 7, 1, 0.14, hullDeep);

  glazing(b, [
    [-22.4, [0, 9], [6.6, 8.8], [7, 8.5]],
    [-13.6, [0, 15.9], [5.2, 15.6], [8.1, 9.8]],
    [-6, [0, 16.5], [5.6, 16.2], [8.6, 11]],
    [0.2, [0, 17], [6, 16.7], [8.9, 12.2]],
  ], { tint: 0x2f7cc0, frame: 0x24223c, posts: [1, 2, 3] });

  // Techo, joroba con rejilla y popa acanalada.
  const roof = body(b, [
    [0.2, [0, 17], [6, 16.7], [8.9, 12.2]],
    [14.6, [0, 17.7], [6.6, 17.4], [9, 12.9]],
    [19, [0, 21], [5.5, 20.8], [9, 12.9]],
    [33, [0, 19.9], [5.7, 19.6], [8.9, 12.3]],
    [36, [0, 12.4], [8.8, 12.3], [8.9, 12.2]],
  ], (i, k) => (i === 3 ? metalDark : i === 1 && k === 0 ? dark : k === 0 ? (i ? lit : hull) : i === 0 ? hullLight : i === 2 ? hull : hullDeep));
  slats(b, cell(roof, 1, 0), [0.06, 0, 0.96, 0.9], 4, false, hull);
  patch(b, cell(roof, 0, 1), [0.34, 0.16, 0.74, 0.8], hull, 0.18);
  patch(b, cell(roof, 0, 1), [0.42, 0.34, 0.66, 0.5], hullDeep, 0.26);
  seam(b, cell(roof, 0, 0), [0.1, 0.14, 0.9, 0.84], 0.3, hullDeep);
  seam(b, cell(roof, 2, 0), [0.1, 0.14, 0.9, 0.84], 0.3, hullDeep);
  mark(b, '29', cell(roof, 2, 1), [0.48, 0.5], v(0, 0, -1), 1.45, hullLight);
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5, w = 5.7 + 3.1 * t;
    b.beam(v(-w, 19.8 - 7.4 * t, 33.2 + 3 * t), v(w, 19.8 - 7.4 * t, 33.2 + 3 * t), 0.7, 0.8, metal, metal, false);
  }
  b.lamp(5.2, 21.3, 31.6, 0.9, 0.7, 1.4, 0xff3a2a);

  for (const x of [7.5]) b.boxes(x, 5.6, 36.4, 0.8, 8, 0.8, metalDark);
  b.boxes(0, 10.4, 36.4, 26, 0.7, 0.8, metal);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const HIPOPOTAMO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
