import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.6, y: 7.6, z: 44, radius: 4.2 },
  { x: 4.6, y: 7.6, z: 44, radius: 4.2 },
];

/** Celeste pálido, blanco en los costados y la cabina en verde mostaza. */
const PAINT: Paint = { hull: 0x5fb4cc, hullDeep: 0x2f6c80, hullLight: 0xf0f8fa, accent: 0xa9a11c };

/**
 * Zapatero: dos patines larguísimos y, colgada entre ellos, una cabina en gota con el lomo en joroba. Solo la sujetan dos alas
 * cortas a media eslora.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, dark } = PALETTE;
  const lit = shade(hull, 1.2), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.6), wear = shade(hullLight, 0.94);

  // Patines: viga de cinco caras con la proa cortada en bisel y una boca de láminas.
  const ski = [
    [v(16.6, 0.4, -46), v(17.6, 6.4, -41.6), v(23, 6.8, -41.6), v(26, 2.6, -44.4), v(24.6, -3, -51), v(17, -3, -51)],
    [v(16.2, 1, -20), v(17.2, 7.6, -20), v(23, 8, -20), v(26.4, 3.4, -20), v(25, -3, -20), v(16.8, -3, -20)],
    [v(16.2, 1.8, 30), v(17.2, 9, 30), v(23, 9.4, 30), v(26.4, 4.6, 30), v(25, -1.8, 30), v(16.8, -1.8, 30)],
    [v(16.8, 2.4, 45), v(17.6, 8.6, 45), v(22.6, 9, 45), v(25.4, 4.8, 45), v(24, -0.6, 45), v(17.2, -0.6, 45)],
  ];
  skin(b, ski, (i, k) => [dusk, i === 1 ? hull : lit, lit, i === 1 ? shade(hull, 0.9) : hull, low][k]);
  for (let i = 0; i < 3; i++) b.both(ski[i][0], ski[i + 1][0], ski[i + 1][5], ski[i][5], hullDeep);
  const prow: Panel = [ski[0][1], ski[0][2], ski[0][4], ski[0][5]];
  b.both(...prow, hull);
  b.both(ski[0][0], ski[0][1], ski[0][5], ski[0][5], dusk);
  b.both(ski[0][2], ski[0][3], ski[0][4], ski[0][4], lit);
  slats(b, prow, [0.08, 0.12, 0.92, 0.94], 5, true, 0x50545a);
  frame(b, [ski[0][1], ski[0][2], ski[0][3], ski[0][4]], 0.36, wear);
  frame(b, ski.map((r) => r[2]), 0.36, wear);
  frame(b, ski.map((r) => r[1]), 0.3, wear);
  b.both(ski[3][1], ski[3][2], ski[3][4], ski[3][5], hullDark);
  b.both(ski[3][2], ski[3][3], ski[3][4], ski[3][4], hullDark);
  const wall: Panel = [ski[0][3], ski[1][3], ski[1][4], ski[0][4]], aft: Panel = [ski[1][3], ski[2][3], ski[2][4], ski[1][4]], lid: Panel = [ski[1][1], ski[2][1], ski[2][2], ski[1][2]];
  mark(b, 'STRIDER', wall, [0.58, 0.4], v(0, 0, -1), 0.72, wear);
  for (let i = 0; i < 6; i++) patch(b, aft, [0.72 + i * 0.044, 0.22, 0.74 + i * 0.044, 0.8], dark, 0.2);
  seam(b, lid, [0.06, 0.14, 0.42, 0.86], 0.26, hullDeep);
  b.beam(v(20, 9.6, 12), v(20.2, 9.9, 26), 1.6, 1, accent, shade(accent, 1.4));

  // Cabina en gota: bañera celeste, cerco mostaza y cristal.
  const pod = [
    [v(0, 6.4, -31), v(3.4, 6, -31), v(4.2, 2.4, -30.4), v(3, -0.6, -29.6), v(0, -0.8, -29.6)],
    [v(0, 9, -20), v(6.4, 8, -20), v(8.4, 3.2, -19), v(6, -1.8, -18), v(0, -2.2, -18)],
    [v(0, 12.4, -6), v(8.6, 10.4, -6), v(11, 4.4, -4), v(8, -2, -4), v(0, -2.6, -4)],
    [v(0, 15, 8), v(8.8, 12, 8), v(11.4, 5.6, 8), v(8.4, -1.4, 8), v(0, -2.2, 8)],
    [v(0, 15.6, 24), v(8.4, 12.6, 24), v(10.8, 7, 24), v(8, 0.4, 24), v(0, -0.6, 24)],
    [v(0, 13.6, 40), v(7, 11.8, 40), v(8.6, 7.6, 40), v(6.4, 2.6, 40), v(0, 2, 40)],
  ];
  skin(b, pod, (i, k) => (k === 3 ? low : k === 2 ? hullDeep : k === 1 ? (i === 0 ? dusk : i < 3 ? hull : lit) : i < 2 ? accent : i === 2 ? hull : hullLight));
  b.both(pod[0][0], pod[0][1], pod[0][3], pod[0][4], dark);
  frame(b, pod.map((r) => r[1]), 0.3, wear);
  frame(b, pod.map((r) => r[2]), 0.3, hullDeep);
  const nose: Panel = [pod[0][0], pod[1][0], pod[1][1], pod[0][1]];
  slats(b, nose, [0.06, 0.1, 0.42, 0.84], 4, false, shade(accent, 0.7));

  const GLASS = 0xb08e92;
  const rail = [v(3.6, 7.4, -25.6), v(8, 10.8, -8), v(5.6, 17.6, 1.4)], pane = [v(1.6, 8, -25.6), v(4.6, 15.4, -9), v(3.4, 19.4, 0)], ridge = [v(0, 8.4, -25.8), v(0, 16.6, -9), v(0, 20.4, 0)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], pane[i + 1], pane[i], shade(GLASS, i ? 0.92 : 1.18));
    b.both(pane[i], pane[i + 1], rail[i + 1], rail[i], shade(GLASS, i ? 0.8 : 1));
  }
  patch(b, [pane[0], pane[1], rail[1], rail[0]], [0.4, 0.2, 0.8, 0.8], shade(GLASS, 1.26), 0.12);
  frame(b, [ridge[0], pane[0], rail[0]], 0.9, accent);
  frame(b, [rail[0], rail[1], rail[2], ridge[2]], 1, accent);
  b.both(rail[1], rail[2], v(6.4, 16, 6), v(9, 11.4, 4), shade(accent, 0.74));

  // Costado blanco con dorsal y joroba con su toma.
  const flank: Panel = [v(8.7, 12.2, 8), v(8.4, 12.8, 24), v(10.8, 7.2, 24), v(11.4, 5.8, 8)];
  mark(b, '38', flank, [0.54, 0.52], v(0, 0, -1), 1.1, hullDeep);
  b.both(v(8.8, 12.1, 8), v(6.6, 16.4, 6), v(6.8, 17, 24), v(8.4, 12.7, 24), hullLight);
  const hump = [
    [v(0, 23, 8), v(4.6, 22.4, 8), v(6.4, 16.4, 6)],
    [v(0, 24, 20), v(5, 23.2, 20), v(6.8, 17, 20)],
    [v(0, 22, 42), v(4.8, 21.2, 42), v(6.4, 14.4, 42)],
  ];
  skin(b, hump, (i, k) => (k ? (i ? hull : dusk) : i ? lit : hull));
  const mouth: Panel = [hump[0][0], hump[0][1], hump[0][2], v(0, 18, 6)];
  b.both(...mouth, dark);
  slats(b, mouth, [0, 0.1, 0.9, 0.9], 5, true, 0x50545a);
  frame(b, [hump[0][0], hump[0][1], hump[0][2]], 0.4, wear);
  frame(b, hump.map((r) => r[1]), 0.34, wear);
  vent(b, [hump[1][1], hump[2][1], hump[2][2], hump[1][2]], [0.72, 0.44], 1.5);
  seam(b, [hump[1][0], hump[2][0], hump[2][1], hump[1][1]], [0.5, 0.2, 0.9, 0.84], 0.26, hullDeep);
  b.both(rail[2], ridge[2], v(0, 20.8, 6), v(6.4, 16.6, 6), dusk);

  // Alas cortas hasta los patines.
  b.plate([v(9.6, 7, 10), v(17, 6, 14), v(17, 6.4, 28), v(9.6, 7.4, 26)], 2.6, hullLight, hull, hullDeep);
  frame(b, [v(9.6, 7.1, 10), v(17, 6.1, 14)], 0.4, dusk);

  // Popa.
  b.both(hump[2][0], hump[2][1], hump[2][2], v(0, 13.6, 42), hullDark);
  b.both(v(0, 14, 41), v(7, 12, 41), v(6.4, 2.6, 40), v(0, 2, 40), hullDark);
  b.both(pod[5][1], pod[5][2], pod[5][3], pod[5][3], hullDeep);
  for (let i = 0; i < 3; i++) b.boxes(0, 16 + i * 1.6, 42.4, 6.6, 0.7, 0.7, i % 2 ? hullDeep : dark);
  b.lamp(20.4, 5.6, 45.4, 3.4, 1, 0.6, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ZAPATERO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
