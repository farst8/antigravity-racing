import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { grille, slats } from './decals';
import type { Panel } from './parts';
import { between, blend, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Toberas comunes al Zorro y al Chacal. */
export const CANID_NOZZLES: readonly Nozzle[] = [
  { x: -6.4, y: 6, z: 47, radius: 4.6 },
  { x: 6.4, y: 6, z: 47, radius: 4.6 },
];

/** Granate, con las caras altas en rojo claro y los bajos verde agua. */
export const CANID_PAINT: Paint = { hull: 0x7e0a14, hullDeep: 0x4c060d, hullLight: 0xf0d8d4, accent: 0x3cc4b4 };

/** Rojo empolvado de las caras claras. */
export const powder = ({ hull, hullLight }: Paint): number => blend(hull, hullLight, 0.32);

/** Mitad delantera común a los dos hermanos: morro largo de caja, cabina, torre de popa con dorsal y bajos de color. */
export function canid(b: ShipBuilder, livery: Paint, digits: string, snout: 'box' | 'slot'): void {
  const { hull, hullDeep, hullLight, accent } = livery, { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.24), rose = powder(livery), low = shade(hullDeep, 0.7), wear = shade(hullLight, 0.86);

  // Morro y fuselaje: tapa, chaflán, costado claro, faldón de color y panza.
  const body = [
    [v(0, 4.4, -50), v(5, 4, -50), v(6.6, 1.6, -49.4), v(6.6, -0.6, -49), v(6.2, -2.8, -48.6), v(0, -3, -48.6)],
    [v(0, 7, -30), v(5.6, 6.4, -30), v(8.6, 2.4, -29), v(8.8, -0.4, -29), v(8.2, -3, -29), v(0, -3.2, -29)],
    [v(0, 9.8, -8), v(6.4, 9, -8), v(11.4, 3.2, -6), v(11.8, 0, -6), v(11, -3.2, -6), v(0, -3.6, -6)],
    [v(0, 13, 14), v(7.4, 12, 14), v(13, 4.6, 14), v(13.4, 0.4, 14), v(12.4, -3, 14), v(0, -3.6, 14)],
    [v(0, 13.6, 30), v(8, 12.6, 30), v(12.6, 5.4, 32), v(12.8, 1, 32), v(11.6, -2, 32), v(0, -2.6, 32)],
  ];
  skin(b, body, (i, k) => (k === 4 ? low : k === 3 ? accent : k === 2 ? shade(rose, i % 2 ? 0.8 : 0.88) : k === 1 ? (i % 2 ? rose : shade(rose, 1.08)) : i % 2 ? lit : hull));
  const nose: Panel = [v(0, 4.4, -50), v(5, 4, -50), v(6.2, -2.8, -48.6), v(0, -3, -48.6)];
  b.both(...nose, dark);
  b.both(body[0][1], body[0][2], body[0][3], body[0][4], hullDeep);
  slats(b, nose, [0, 0.16, 0.92, 0.9], 5, true, 0x3a3034);
  frame(b, body.map((r) => r[1]), 0.36, wear);
  frame(b, body.map((r) => r[3]), 0.3, hullDeep);
  frame(b, [v(0, 4.6, -50), v(0, 7.2, -30), v(0, 10, -8)], 0.3, hullDeep);
  frame(b, [nose[0], nose[1], nose[2]], 0.4, wear);

  // Toma del morro con una flecha: abultada en uno y a ras en el otro.
  const flat = snout === 'slot', top: Panel = flat ? [v(0, 5.8, -41), v(0, 7.2, -30), v(3, 6.7, -30), v(3, 5.4, -41)] : [v(0, 8.2, -42), v(0, 8.6, -33), v(3.2, 8.2, -33), v(3.4, 7.8, -42)];
  if (!flat) {
    b.plate([top[0], top[1], top[2], top[3]], 3.4, lit, hullDeep);
    frame(b, [top[0], top[3], top[2]], 0.34, wear);
  }
  const mouth: Panel = flat ? [v(0, 5.7, -43.6), v(3.4, 5.4, -43.6), v(3.4, 5, -45.2), v(0, 5.3, -45.2)] : [v(0, 8, -42.2), v(3.2, 7.6, -42.2), v(3.2, 5.2, -42.2), v(0, 5.4, -42.2)];
  grille(b, mouth, [0, 0.06, 1, 0.94], 5, 3);
  const tip = flat ? 1 : 0;
  b.both(onPanel(top, tip ? 0.9 : 0.1, 0, 0.24), onPanel(top, tip ? 0.1 : 0.9, 0.72, 0.24), onPanel(top, tip ? 0.32 : 0.68, 0, 0.24), onPanel(top, tip ? 0.9 : 0.1, 0, 0.24), hullLight);

  // Mallas del capó, branquias y emblema propio: una garra de tres trazos.
  const hood: Panel = [body[1][0], body[2][0], body[2][1], body[1][1]], flank: Panel = [body[1][1], body[2][1], body[2][2], body[1][2]];
  grille(b, hood, [0.34, 0.3, 0.62, 0.84], 6, 4);
  patch(b, hood, [0.66, 0.36, 0.9, 0.62], dark, 0.18);
  for (let i = 0; i < 5; i++) patch(b, flank, [0.6 + i * 0.05, 0.2, 0.625 + i * 0.05, 0.72], hullDeep, 0.18);
  for (let i = 0; i < 3; i++) b.both(onPanel(flank, 0.26 + i * 0.05, 0.24, 0.2), onPanel(flank, 0.3 + i * 0.05, 0.24, 0.2), onPanel(flank, 0.26 + i * 0.05, 0.74, 0.2), onPanel(flank, 0.26 + i * 0.05, 0.74, 0.2), 0xf6ead0);

  // Cabina malva con un montante.
  const GLASS = 0xa8789a, SOOT = 0x180c12;
  slats(b, [v(0, 10.4, -10), v(6.4, 9.6, -10), v(7, 10.4, -6), v(0, 11.2, -6)], [0, 0, 1, 1], 7, false, 0x30383c);
  const sill = [v(5.6, 10.2, -6), v(7.4, 11.6, 6), v(7.6, 13, 19)], eave = [v(4.6, 11, -6), v(4.6, 17, 5), v(5, 19, 17)], ridge = [v(0, 11.6, -6.2), v(0, 17.8, 5), v(0, 19.8, 17)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], eave[i + 1], eave[i], shade(GLASS, i ? 0.9 : 1.16));
    b.both(eave[i], eave[i + 1], sill[i + 1], sill[i], shade(GLASS, i ? 1.06 : 0.82));
  }
  patch(b, [eave[1], eave[2], sill[2], sill[1]], [0.3, 0.2, 0.7, 0.8], shade(GLASS, 1.26), 0.12);
  frame(b, [ridge[0], eave[0], sill[0], sill[1], sill[2], eave[2]], 0.42, SOOT);
  frame(b, [ridge[1], eave[1], sill[1]], 0.3, shade(GLASS, 1.3));

  // Torre de popa: tapa con rejilla, costados inclinados con el dorsal y canto trasero de acero.
  const tower = [
    [v(0, 21.4, 15), v(4, 21, 15), v(8.4, 12.4, 15)],
    [v(0, 24, 22), v(4.4, 23.6, 22), v(10.4, 11.6, 23)],
    [v(0, 26, 38), v(4.4, 25.6, 38), v(12, 10.4, 40)],
  ];
  skin(b, tower, (i, k) => (k ? (i ? hull : hullDeep) : i ? lit : hull));
  b.both(tower[0][0], tower[0][1], v(4.6, 19, 14.8), v(0, 19.8, 14.8), dark);
  for (let i = 0; i < 3; i++) b.boxes(0, 20 + i * 0.5, 14.6, 8, 0.24, 0.5, i % 2 ? metalDark : shade(metalDark, 1.4));
  slats(b, [tower[1][0], tower[2][0], tower[2][1], tower[1][1]], [0.2, 0.2, 0.76, 0.84], 7);
  mark(b, digits, [tower[1][1], tower[2][1], tower[2][2], tower[1][2]], [0.46, 0.4], v(0, 0, -1), 1.6, hullLight);
  frame(b, tower.map((r) => r[1]), 0.36, wear);
  const steel = 0x8d9196, rear = [v(0, 26.4, 39.4), v(4.8, 26, 39.4), v(12.8, 10, 41.4), v(11, 1, 38), v(0, -1, 38)];
  frame(b, [rear[0], rear[1], rear[2], rear[3]], 1.1, steel);
  b.both(tower[2][0], tower[2][1], tower[2][2], v(0, 8, 40), hullDark);
  b.both(v(0, 8, 40), tower[2][2], v(11.4, 1, 36), v(0, -1, 36), hullDark);
  b.both(body[4][2], tower[2][2], v(11.4, 1, 36), body[4][3], hullDeep);
  for (let i = 0; i < 5; i++) b.boxes(0, 13 + i * 2.2, 40, 6.4 - i * 0.6, 0.8, 1, i % 2 ? metalDark : dark);
  b.lamp(3, 24.6, 40, 1.6, 0.9, 0.8, 0xff3a2a);
}

/** Zorro: el hermano de las alas. Dos planchas en delta con bocas en el filo y un panel claro bajo la torre. */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const rose = powder(livery), wear = shade(hullLight, 0.86);
  canid(b, livery, '81', 'box');

  const root = [v(9, 7, -7), v(9.6, 11.4, 22)], tip = v(27, 3.4, 17), heel = v(12.8, 6.4, 33);
  const wing: Panel = [root[0], root[1], tip, tip];
  b.both(...wing, rose);
  b.both(root[1], heel, tip, tip, shade(rose, 0.8));
  const drop = (y: number, t: number): [typeof tip, typeof tip, typeof tip] => [v(11.6, y, -6), v(26.4 - t, y + 0.6, 17.4), v(12, y, 32)];
  const [p, q, r] = drop(-3, 1.6), [s, t, u] = drop(1.4, 0);
  b.both(root[0], tip, t, s, hull);
  b.both(s, t, q, p, accent);
  b.both(tip, heel, u, t, hullDeep);
  b.both(t, u, r, q, shade(accent, 0.7));
  b.both(p, q, r, r, shade(hullDeep, 0.6));
  frame(b, [root[0], tip, heel], 0.44, wear);
  frame(b, [root[0], root[1]], 0.34, wear);
  // Bocas en el filo y greca pintada.
  const lead: Panel = [between(root[0], tip, 0.42), between(root[0], tip, 0.95), between(root[1], tip, 0.95), between(between(root[0], root[1], 0.3), tip, 0.42)];
  slats(b, lead, [0, 0.12, 0.92, 0.6], 6, false, 0x55585e);
  const plate: Panel = [between(root[0], tip, 0.3), between(root[1], tip, 0.2), between(root[1], tip, 0.6), between(root[0], tip, 0.62)];
  seam(b, plate, [0.4, 0.1, 0.86, 0.5], 0.34, shade(rose, 1.3));
  seam(b, plate, [0.5, 0.5, 0.92, 0.84], 0.34, shade(rose, 1.3));
  // Panel claro inclinado entre la torre y el ala.
  const slant: Panel = [v(10.6, 11.6, 24), v(12.6, 10.4, 38), v(17, 6, 34), v(14.6, 8, 23)];
  b.both(...slant, shade(rose, 1.08));
  b.both(slant[1], slant[2], v(12.8, 2, 34), v(12, 4, 38), hullDeep);
  b.both(slant[2], slant[3], heel, v(12.8, 2, 34), hullDeep);
  frame(b, [slant[0], slant[1], slant[2], slant[3]], 0.36, wear);
  b.lamp(26.4, 3.2, 18.4, 0.9, 1, 1.4, 0xff3a2a);

  for (const { x, y, z, radius } of CANID_NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ZORRO: ShipDesign = { nozzles: CANID_NOZZLES, paint: CANID_PAINT, build };
