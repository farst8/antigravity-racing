import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Panel } from './parts';
import { darkNozzle, frame, patch, seam, shade, skin } from './parts';
import type { ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';
import { CANID_NOZZLES, CANID_PAINT, canid, powder } from './zorro';

const PAINT: Paint = { ...CANID_PAINT, hull: 0x86080f };

/** Chacal: hermano del Zorro, sin alas. En su lugar, dos cajones de empuje que salen de las caderas hacia arriba y hacia fuera. */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, dark } = PALETTE;
  const lit = shade(hull, 1.3), rose = powder(livery), low = shade(hullDeep, 0.6), wear = shade(hullLight, 0.86);
  canid(b, livery, '82', 'slot');

  // Cadera: cuña baja con el faldón de color.
  const hip = [[v(10, 7.4, -4), v(11.6, 2, -5), v(11, -3, -5)], [v(11, 10.4, 12), v(20.6, 2.6, 12), v(19.4, -2.8, 12)], [v(11.6, 9.4, 30), v(20, 3, 28), v(18.6, -2, 28)]];
  skin(b, hip, (i, k) => (k ? (i ? shade(accent, 0.78) : accent) : i ? hull : rose));
  b.both(hip[0][2], hip[1][2], hip[2][2], v(11, -2.6, 28), low);
  b.both(hip[2][0], hip[2][1], hip[2][2], v(11, -2.6, 28), hullDark);
  frame(b, hip.map((r) => r[1]), 0.4, wear);

  // Cajón: boca al frente, tapa brillante y costado con cinco ranuras.
  const at = (z: number, x: number, y: number, w: number, h: number): Panel => [v(x - w, y + h * 0.7, z), v(x + w * 0.7, y + h, z), v(x + w, y - h * 0.8, z), v(x - w * 0.7, y - h, z)];
  const crate = [at(6, 16.6, 8, 3.4, 3), at(14, 18.8, 10.4, 5, 4.2), at(40, 21.4, 13.6, 5, 4.2), at(43, 21.6, 13.8, 4, 3.2)];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
    b.both(crate[i][k], crate[i + 1][k], crate[i + 1][(k + 1) % 4], crate[i][(k + 1) % 4], [i ? lit : rose, i ? hull : rose, low, hullDeep][k]);
  }
  b.both(...crate[0], dark);
  b.both(...crate[3], dark);
  slats(b, crate[0], [0.08, 0.1, 0.92, 0.9], 5, true, 0x44484e);
  const lid: Panel = [crate[1][0], crate[2][0], crate[2][1], crate[1][1]], wall: Panel = [crate[1][1], crate[2][1], crate[2][2], crate[1][2]];
  seam(b, lid, [0.08, 0.14, 0.92, 0.84], 0.3, hullDeep);
  for (let i = 0; i < 5; i++) patch(b, wall, [0.2 + i * 0.12, 0.42, 0.29 + i * 0.12, 0.62], dark, 0.2);
  frame(b, [crate[0][1], crate[1][1], crate[2][1], crate[3][1]], 0.4, wear);
  frame(b, [crate[0][0], crate[1][0], crate[2][0]], 0.34, wear);
  frame(b, [crate[2][0], crate[2][1], crate[2][2]], 0.34, wear);
  // Refuerzo entre el cajón y la torre.
  b.both(v(8.6, 13, 20), v(14.6, 13, 18), v(16.6, 15.6, 36), v(9.6, 15.4, 36), hull);
  b.both(v(9.6, 15.4, 36), v(16.6, 15.6, 36), v(17, 10, 36), v(10.8, 9, 36), hullDark);
  b.lamp(21.6, 13.8, 43.2, 4, 2, 0.5, 0xff3a2a);

  for (const { x, y, z, radius } of CANID_NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CHACAL: ShipDesign = { nozzles: CANID_NOZZLES, paint: PAINT, build };
