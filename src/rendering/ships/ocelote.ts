import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { fang, slats } from './decals';
import { body, cell, ribs, slab } from './forms';
import type { Panel } from './parts';
import { darkNozzle, frame, mark, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -14, y: 0.8, z: 48.4, radius: 3.8 },
  { x: 14, y: 0.8, z: 48.4, radius: 3.8 },
];

/** Azul lavanda con el lomo y los costados atigrados. */
const PAINT: Paint = { hull: 0x7c84cc, hullDeep: 0x4c5296, hullLight: 0xaab2ee, accent: 0xe6d01c };

/**
 * Ocelote: aguja larguísima y baja. El lomo es una punta de lanza negra y atigrada, con la cabina en flecha encajada en él; los
 * hombros se abren de golpe tras dos bocas de láminas, y un alerón recto cruza la popa sobre dos montantes.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const lit = shade(hull, 1.12), low = shade(hullDeep, 0.7), coal = 0x17181d;

  const spear = body(b, [
    [-66, [0, -3.5], [0.4, -3.5], [0.6, -3.7], [0.9, -4], [0, -4]],
    [-52, [0, 1], [2.1, 0.4], [4.2, -0.8], [7.4, -4], [0, -4]],
    [-43, [0, 4.2], [3, 3.5], [6.1, 2], [9.8, -4], [0, -4]],
    [-33, [0, 7], [4.2, 6.1], [8, 4.7], [12, -4], [0, -4]],
    [-14.4, [0, 11], [7.8, 10], [12.2, 6.2], [15.4, -4], [0, -4]],
    [4.6, [0, 13.5], [8, 13.1], [15.7, 7.5], [18.8, -4], [0, -4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? (i % 2 ? hull : lit) : i < 2 ? accent : i === 2 ? (k ? accent : coal) : coal), hullDeep);
  // Atigrado: cuñas negras alternas a los dos lados del espinazo.
  const tiger = (panel: Panel, count: number, size: number): void => {
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5) / count, bend = (0.5 + (i * 3) % 4 * 0.16) / count;
      if (i % 2) fang(b, panel, [u, 0], [u - bend, 0.78], size / count, coal);
      else fang(b, panel, [u, 1], [u + bend, 0.24], size / count, coal);
    }
  };
  tiger(cell(spear, 0, 0), 5, 0.8);
  tiger(cell(spear, 0, 1), 5, 0.8);
  tiger(cell(spear, 1, 0), 5, 0.8);
  tiger(cell(spear, 1, 1), 5, 0.8);
  tiger(cell(spear, 2, 1), 5, 0.8);
  // Costado: planchas atornilladas y rótulo.
  for (let i = 2; i < 5; i++) seam(b, cell(spear, i, 2), [0.04, 0.12, 0.96, 0.88], 0.28, i % 2 ? hullDeep : hullLight);
  rivets(b, cell(spear, 3, 2), 7, 1, 0.1, hullDeep);
  mark(b, 'OCELOT', cell(spear, 4, 2), [0.5, 0.52], v(0, 0, -1), 1.35, white);
  mark(b, '39', cell(spear, 3, 2), [0.6, 0.52], v(0, 0, -1), 1.2, white);

  // Cabina en flecha: punta delante y dos alas de cristal que bajan hasta los hombros.
  const [nose, brow, wing, back] = [v(0, 9.9, -20), v(8, 10.3, -14.4), v(15.6, 7.8, 4.6), v(8, 13.6, 13)];
  const crown = v(0, 13.8, -0.4);
  b.both(nose, brow, v(8, 13.4, -0.4), crown, 0x2b4090);
  b.both(brow, wing, v(8, 13.4, -0.4), v(8, 13.4, -0.4), 0x1a2862);
  b.both(crown, v(8, 13.4, -0.4), back, v(0, 13.8, 0.4), 0x3a54a8);
  b.both(v(8, 13.4, -0.4), wing, back, back, 0x22347c);
  frame(b, [nose, brow, wing, back, v(0, 13.9, 0.2)], 0.7, 0x24262e);
  frame(b, [brow, v(8, 13.5, -0.4), back], 0.5, 0x24262e);
  b.beam(v(-8, 13.5, -0.4), v(8, 13.5, -0.4), 0.6, 0.5, 0x24262e, metalDark, false);

  // Lomo atigrado, de la cabina al montante del alerón.
  const spine = body(b, [
    [0.2, [0, 13.6], [0.4, 13.6], [0.6, 13.5]],
    [13, [0, 13.7], [8, 13.5], [12.9, 9.2]],
    [31.6, [0, 12.2], [8.2, 11.9], [8.4, 11.8]],
  ], () => accent);
  b.both(v(8, 13.5, 13), wing, v(12.9, 9.2, 13), v(12.9, 9.2, 13), accent);
  tiger(cell(spine, 1, 0), 8, 0.85);
  tiger(cell(spine, 1, 1), 7, 0.8);
  tiger(cell(spine, 0, 0), 5, 0.8);

  // Hombros: boca de láminas al frente, techo lavanda y costado atigrado.
  const hip = ribs([
    [0, [15.8, 7.4, 4.6], [24.8, 4.2, 7.6], [27.4, -3.9, 5], [18.6, -4, 1]],
    [0, [15.6, 7.8, 6], [25, 4.4, 8], [27.4, -3.9, 6.6], [18, -4, 6]],
    [0, [12.4, 9.8, 18], [24.4, 5.2, 18], [27.1, -3.9, 18], [12, -4, 18]],
    [0, [8.4, 11.8, 31.6], [23.5, 6, 29], [26.8, -3.9, 30], [9, -4, 30]],
    [0, [8.4, 10.4, 41], [21, 5.2, 41], [22.8, -3.9, 40.6], [9.2, -4, 41]],
    [0, [8.3, 9, 48.8], [19.2, 4.6, 46.8], [21, -3.9, 44], [9.4, -4, 44]],
  ]);
  skin(b, hip, (i, k) => (k === 2 ? hullDark : k === 1 ? accent : i % 2 ? hull : lit));
  slats(b, hip[0] as unknown as Panel, [0.02, 0.02, 0.98, 0.98], 5, false, hull);
  frame(b, [hip[0][0], hip[0][1], hip[0][2]], 0.7, hullLight);
  for (let i = 1; i < 5; i++) tiger(cell(hip, i, 1), i === 1 ? 5 : 6, 0.9);
  for (const i of [1, 2]) seam(b, cell(hip, i, 0), [0.06, 0.12, 0.94, 0.88], 0.28, hullDeep);
  mark(b, '39', cell(hip, 3, 0), [0.5, 0.56], v(0, 0, -1), 1.35, white);
  b.lamp(24.8, 5.2, 27, 0.7, 0.6, 1.4, 0xffc94a);

  // Popa: dos bloques negros con su boca y, entre ellos, una rampa con persiana.
  b.both(hip[5][0], hip[5][1], hip[5][2], hip[5][3], 0x202228);
  b.both(v(8.4, 11.8, 31.6), hip[5][0], hip[5][3], v(9.2, -4, 34), hullDeep);
  b.both(v(0, 12.2, 31.6), v(8.4, 11.9, 31.6), v(8.9, 4.7, 40.4), v(0, 4.7, 40.4), hull);
  const lower: Panel = [v(0, 4.7, 40.4), v(8.9, 4.7, 40.4), v(9.4, -4, 33), v(0, -4, 33)];
  b.both(...lower, low);
  for (let i = 0; i < 4; i++) b.boxes(1.3 + i * 2.2, 0.2, 37.2, 0.9, 5, 2.4, dark);
  seam(b, [v(0, 12.2, 31.6), v(8.4, 11.9, 31.6), v(8.9, 4.7, 40.4), v(0, 4.7, 40.4)], [0.06, 0.14, 0.92, 0.86], 0.3, hullLight);

  // Alerón recto sobre dos montantes.
  slab(b, [v(8.6, 11.8, 31.6), v(8.4, 16.4, 35.6), v(8.4, 16.4, 48.8), v(8.6, 9, 48.8)], v(-0.8, 0, 0), [hull, hullDeep, hullLight]);
  const plank: Panel = [v(0, 17, 35.4), v(0, 17, 49), v(18, 17, 49), v(18, 17, 39.2)];
  slab(b, [v(0, 17, 35.4), v(8, 17, 35.4), v(18, 17, 39.2), v(18, 17, 49), v(0, 17, 49)], v(0, -0.8, 0), [hull, hullDeep, hullLight]);
  seam(b, plank, [0.5, 0.06, 0.92, 0.94], 0.36, hullDeep);
  patch(b, plank, [0.92, 0, 0.99, 1], accent, 0.18);
  for (let i = 0; i < 5; i++) patch(b, plank, [0.92, i / 5 + 0.03, 0.99, i / 5 + 0.1], coal, 0.24);
  b.lamp(18, 17.4, 48, 0.8, 0.6, 1.4, 0xff3a2a);

  for (const x of [20]) b.boxes(x, 0.4, 46, 0.8, 6, 1, metal);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const OCELOTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
