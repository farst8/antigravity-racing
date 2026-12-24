import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { HornPoint, Panel } from './parts';
import { drumNozzle, frame, horn, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.2, y: 9, z: 47, radius: 5 },
  { x: 8.2, y: 9, z: 47, radius: 5 },
];

/** Verde militar con dos bandas blancas y las mandíbulas de acero quemado en la punta. */
const PAINT: Paint = { hull: 0x44701a, hullDeep: 0x243d0c, hullLight: 0xe6e8de, accent: 0x8a5a14 };

/**
 * Ciervo volante: cabina entre dos mandíbulas de acero que salen por debajo de los hombros, lomo ancho a dos aguas y cajones
 * escalonados a los lados.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.18), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.7), wear = shade(hullLight, 0.8);

  // Mandíbulas: conos facetados, claros por delante y ahumados hacia los hombros.
  const jaw: readonly HornPoint[] = [[9.8, 2.6, -51, 0.2, 0.2], [10.5, 2.8, -48, 0.9, 0.8], [12.4, 3, -39, 2.7, 2.4], [14.4, 3, -26, 4.5, 3.9], [15.8, 2.8, -10, 5.5, 4.6], [16, 2.6, 14, 5.2, 4.4]];
  const STEEL = [0x9c5a52, 0xb9b2ac, 0x9b9a9c, 0x74757a, 0x54555c];
  horn(b, jaw, 8, (i, k) => shade(STEEL[i], [1.12, 0.9, 0.7, 0.56, 0.56, 0.7, 0.9, 1.2][k]));

  // Cuello gris bajo la cabina y costados verdes hasta los hombros.
  const neck = [
    [v(0, 3.4, -33), v(3.6, 3.2, -33), v(4.2, 0.4, -31), v(0, -0.4, -31)],
    [v(0, 5.6, -20), v(7, 5.2, -20), v(8, -1.6, -19), v(0, -2.4, -19)],
    [v(0, 8, -6), v(9.4, 7.8, -6), v(9.6, -2.4, -6), v(0, -3, -6)],
    [v(0, 9, 10), v(11, 9, 10), v(10, -2.4, 10), v(0, -3, 10)],
  ];
  skin(b, neck, (i, k) => (k === 2 ? low : k === 0 ? dusk : i === 0 ? 0x6c6d6a : i === 1 ? lit : hull));
  b.both(neck[0][0], neck[0][1], neck[0][2], neck[0][3], 0x54555a);
  patch(b, [neck[1][1], neck[2][1], neck[2][2], neck[1][2]], [0.1, 0.1, 0.94, 0.4], dusk, 0.16);

  // Cabina: cinco cristales, con un quiebro a media altura.
  const GLASS = 0x8fc0c4, SOOT = 0x1c221c;
  const sill = [v(3.4, 3.8, -33), v(7.2, 7, -17), v(9, 9.4, -3)], brow = [v(2.6, 4.6, -33), v(4.8, 11.6, -18), v(5, 16.4, -4)], ridge = [v(0, 4.8, -33.2), v(0, 12.8, -18), v(0, 17.6, -4)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], brow[i + 1], brow[i], shade(GLASS, i ? 1.1 : 0.92));
    b.both(brow[i], brow[i + 1], sill[i + 1], sill[i], shade(GLASS, i ? 0.8 : 0.7));
  }
  patch(b, [ridge[1], ridge[2], brow[2], brow[1]], [0.24, 0.1, 0.5, 0.9], shade(GLASS, 1.3), 0.12);
  patch(b, [brow[1], brow[2], sill[2], sill[1]], [0.4, 0.16, 0.86, 0.66], shade(GLASS, 1.02), 0.12);
  frame(b, [ridge[0], brow[0], sill[0], sill[1], sill[2], brow[2], ridge[2]], 0.46, SOOT);
  frame(b, [ridge[1], brow[1], sill[1]], 0.5, 0x6c7474);

  // Lomo a dos aguas, con branquias, una toma parda y la banda blanca.
  const back = [
    [v(0, 17.6, -4), v(5.2, 16.4, -4), v(10.4, 9.4, -3)],
    [v(0, 18.4, 8), v(7.6, 16.2, 9), v(12.2, 9.6, 10)],
    [v(0, 21, 20), v(8.4, 17.6, 20), v(12.6, 10, 20)],
    [v(0, 21.8, 28), v(8.6, 18, 28), v(12.8, 10, 28)],
    [v(0, 22.2, 32), v(8.6, 18.2, 32), v(12.8, 10, 32)],
    [v(0, 21, 43), v(8, 17.4, 43), v(12.4, 9.4, 43)],
  ];
  skin(b, back, (i, k) => (i === 3 ? shade(hullLight, k ? 0.86 : 1) : k ? (i % 2 ? hull : dusk) : i % 2 ? lit : hull));
  frame(b, back.map((r) => r[1]), 0.36, wear);
  frame(b, [back[2][0], back[2][1], back[2][2]], 0.36, wear);
  const gill: Panel = [back[0][1], back[1][1], back[1][2], back[0][2]];
  for (let i = 0; i < 6; i++) patch(b, gill, [0.34 + i * 0.09, 0.26, 0.38 + i * 0.09, 0.62], dark, 0.2);
  b.plate([v(0, 19.6, -1), v(3.6, 18.8, -1), v(4.4, 18.6, 7), v(0, 19.8, 7)], 1.6, accent, shade(accent, 0.6));
  for (let i = 0; i < 4; i++) b.boxes(0, 19.8, i * 1.9, 5.4, 0.5, 0.7, shade(accent, 0.55));
  b.both(v(0.3, 18.6, -3), v(0.3, 22.6, 0.6), v(0.3, 22.4, 3), v(0.3, 19, 2), hullLight);

  // Hombros: collarín que abraza la mandíbula y baja por fuera en una pestaña.
  const collar = [[v(8.8, 9.2, -8), v(17, 9.4, -9), v(22, 5.6, -9), v(22.6, -4, -10), v(20, -4, -10)], [v(9.6, 9.8, 0), v(17.4, 10, 0), v(22.6, 6, 0), v(23, -4, -2), v(20, -4, -2)]];
  skin(b, collar, (_, k) => [lit, hull, dusk, low][k]);
  for (const row of collar) for (let k = 0; k < 3; k++) b.both(row[k], row[k + 1], v(row[k + 1].x * 0.93, row[k + 1].y - 1.4, row[k + 1].z), v(row[k].x * 0.93, row[k].y - 1.4, row[k].z), hullDeep);
  frame(b, collar[0].slice(0, 4), 0.4, wear);

  // Cajón exterior con dorsal y banda, y encima otro más pequeño.
  const box = [
    [v(11, 9.6, 12), v(20.8, 9.4, 12), v(23, 7, 12), v(23, -3.4, 12), v(10, -3.4, 12)],
    [v(12, 10, 32), v(20.8, 9.8, 32), v(23, 7.4, 32), v(23, -2.8, 32), v(10, -2.8, 32)],
    [v(12, 9.4, 43), v(19.4, 9, 43), v(21.4, 6.8, 43), v(21.4, -1.6, 43), v(10, -1.6, 43)],
  ];
  skin(b, box, (i, k) => (k === 3 ? low : k === 0 ? hull : k === 1 ? lit : i ? dusk : hull));
  b.both(box[0][0], box[0][1], box[0][3], box[0][4], hullDeep);
  b.both(box[0][1], box[0][2], box[0][3], box[0][3], hullDeep);
  const wall: Panel = [box[0][2], box[1][2], box[1][3], box[0][3]];
  mark(b, '23', wall, [0.42, 0.5], v(0, 0, -1), 1.6, hullLight);
  patch(b, wall, [0.8, 0, 0.97, 1], hullLight, 0.16);
  patch(b, [box[0][1], box[1][1], box[1][2], box[0][2]], [0.8, 0, 0.97, 1], hullLight, 0.16);
  frame(b, [box[0][3], box[0][2], box[1][2], box[2][2], box[2][3]], 0.4, wear);
  const step = [[v(12.4, 13.2, 14), v(18.6, 12.4, 14), v(19.6, 9.4, 13)], [v(12.4, 14, 34), v(18.6, 13, 34), v(19.6, 9.8, 35)]];
  skin(b, step, (_, k) => (k ? dusk : lit));
  for (const row of step) b.both(row[0], row[1], row[2], v(12.4, 9.4, row[2].z), hullDeep);
  frame(b, [step[0][0], step[0][1], step[1][1], step[1][0]], 0.36, wear);
  seam(b, [step[0][0], step[1][0], step[1][1], step[0][1]], [0.12, 0.2, 0.86, 0.8], 0.26, hullDeep);

  // Popa.
  b.both(back[5][0], back[5][1], v(8, 0, 43), v(0, -2, 43), hullDark);
  b.both(back[5][1], back[5][2], v(12.4, -1.6, 43), v(8, 0, 43), hullDark);
  b.both(box[2][0], box[2][1], box[2][3], box[2][4], hullDark);
  b.both(box[2][1], box[2][2], box[2][3], box[2][3], hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 14.6 + i * 1.2, 43.6, 8 - i * 1.4, 0.5, 0.8, i % 2 ? metalDark : dark);
  b.lamp(17.6, 6, 43.4, 3, 1.4, 0.6, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CIERVO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
