import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { grille, vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6.4, y: 5.4, z: 46, radius: 4.4 },
  { x: 6.4, y: 5.4, z: 46, radius: 4.4 },
];

/** Azul vivo con el espinazo y las costillas en blanco. */
const PAINT: Paint = { hull: 0x1f62e0, hullDeep: 0x113a96, hullLight: 0xeceef4, accent: 0xb98a72 };

/**
 * Pez martillo: cuello larguísimo con costillas pintadas, una plancha blanca en flecha en el morro y otra igual en la cola, las
 * dos con las puntas vueltas hacia arriba.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.18), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.7), bone = hullLight, ash = shade(hullLight, 0.8), wear = shade(hullLight, 0.86);

  // Cuello: cada corte se echa hacia atrás por los lados, así las costillas salen en espiga.
  const neckAt = (t: number): Vec3[] => {
    const z = -46 + t * 42, w = 3 + t * 7.4, h = 2.4 + t * 6.4;
    return [v(0, h, z), v(0.9, h - 0.05, z), v(w * 0.62, h * 0.8, z + 1.6 + t * 2), v(w, h * 0.3, z + 3 + t * 3.4), v(w * 0.86, -1.6 - t, z + 3 + t * 3.4), v(0, -2 - t, z + 3)];
  };
  const steps = [0, 0.07, 0.15, 0.23, 0.32, 0.41, 0.51, 0.61, 0.71, 0.81, 0.91, 1];
  skin(b, steps.map(neckAt), (i, k) => (k === 0 ? bone : k > 3 ? low : i % 2 ? (k === 3 ? ash : bone) : i === 0 ? hull : k === 3 ? dusk : k === 2 ? hull : lit));
  const front = neckAt(0), snout = v(0, 0.4, -48.6);
  for (let k = 0; k < 5; k++) b.both(front[k], front[k + 1], snout, snout, k < 2 ? hull : dusk);

  // Planchas en flecha: tablero, punta vuelta hacia arriba y cantos.
  const boomerang = (bow: Vec3, elbow: Vec3, tip: Vec3, deep: number): void => {
    const aft = (p: Vec3, k: number): Vec3 => v(p.x, p.y + 0.3, p.z + deep * k);
    const slab: readonly [Vec3, Vec3, Vec3, Vec3] = [bow, elbow, aft(elbow, 1), aft(bow, 1.1)], up: readonly [Vec3, Vec3, Vec3, Vec3] = [elbow, tip, aft(tip, 0.72), aft(elbow, 1)];
    b.plate(slab, 0.8, bone, ash, shade(ash, 0.8));
    b.plate(up, 0.8, bone, ash, shade(ash, 0.8));
    frame(b, [aft(bow, 0.55), aft(elbow, 0.5), aft(tip, 0.36)].map((p) => v(p.x, p.y + 0.16, p.z)), 0.26, metalDark);
    for (const k of [0.34, 0.7]) frame(b, [between(slab[0], slab[1], k), between(slab[3], slab[2], k)].map((p) => v(p.x, p.y + 0.1, p.z)), 0.26, metalDark);
    frame(b, [slab[2], slab[1]], 0.3, metalDark);
  };
  boomerang(v(0, -1.6, -43), v(8.6, -1, -36.6), v(15, 4.4, -30.6), 8.6);
  b.beam(v(3, -0.4, -43), v(6.4, 1, -31), 1.2, 1.2, hull, lit);

  // Cabina de cristal tostado.
  const GLASS = accent, SOOT = 0x141620;
  const sill = [v(4.6, 7.4, -8), v(9.8, 7.6, 2), v(8, 12.4, 13)], ridge = [v(0, 8.6, -9), v(0, 15.2, 5), v(0, 17, 13)], eave = [v(2.4, 8.4, -8.8), v(4.6, 14.2, 5), v(3.6, 16.4, 13)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], eave[i + 1], eave[i], shade(GLASS, i ? 0.92 : 1.1));
    b.both(eave[i], eave[i + 1], sill[i + 1], sill[i], shade(GLASS, i ? 0.74 : 0.86));
  }
  patch(b, [eave[0], eave[1], sill[1], sill[0]], [0.36, 0.16, 0.66, 0.84], shade(GLASS, 1.24), 0.12);
  frame(b, [ridge[0], eave[0], sill[0], sill[1], sill[2], eave[2], ridge[2]], 0.5, SOOT);

  // Cuerpo: hombros anchos con boca de malla, costado con dorsal y lomo que cae hacia la popa.
  const hullRows = [
    [v(8.6, 7.8, -4), v(14, 7.6, -5), v(20.6, 5.4, -5.6), v(20.8, -2.6, -5), v(9, -3, -4)],
    [v(9, 11, 8), v(15.4, 10.6, 8), v(21.8, 6.6, 8), v(21.8, -3, 8), v(9, -3, 8)],
    [v(7, 13.4, 24), v(13.4, 11.4, 24), v(19.4, 7.2, 24), v(19.8, -2.2, 24), v(8, -2.8, 24)],
    [v(5, 11, 42), v(10, 9.4, 42), v(13.6, 7, 41), v(14, -0.6, 40), v(6, -1.4, 42)],
  ];
  skin(b, hullRows, (i, k) => (k === 3 ? low : k === 2 ? (i === 1 ? dusk : shade(hull, 0.9)) : k === 1 ? (i ? hull : lit) : i === 1 ? hull : lit));
  const mouth: Panel = [hullRows[0][0], hullRows[0][2], hullRows[0][3], hullRows[0][4]];
  b.both(...mouth, hullDeep);
  b.both(hullRows[0][0], hullRows[0][1], hullRows[0][2], hullRows[0][2], hull);
  grille(b, mouth, [0.3, 0.2, 0.9, 0.84], 8, 6);
  frame(b, hullRows.map((r) => r[2]), 0.4, wear);
  frame(b, [hullRows[0][0], hullRows[0][1], hullRows[0][2], hullRows[0][3]], 0.4, wear);
  mark(b, '47', [hullRows[0][2], hullRows[1][2], hullRows[1][3], hullRows[0][3]], [0.5, 0.5], v(0, 0, -1), 1.35, bone);
  const flank: Panel = [hullRows[1][2], hullRows[2][2], hullRows[2][3], hullRows[1][3]];
  for (let i = 0; i < 6; i++) patch(b, flank, [0.3 + i * 0.09, 0.2, 0.34 + i * 0.09, 0.62], dark, 0.2);
  seam(b, [hullRows[1][1], hullRows[2][1], hullRows[2][2], hullRows[1][2]], [0.14, 0.14, 0.86, 0.84], 0.26, hullDeep);

  // Lomo con la espina blanca y los dos respiraderos.
  const back = [
    [v(0, 17.2, 13), v(3.8, 16.4, 13), v(9, 11.4, 11)],
    [v(0, 16.8, 26), v(4, 15.8, 26), v(7.2, 13, 26)],
    [v(0, 13, 43), v(3.4, 12.2, 43), v(5, 11, 42)],
  ];
  skin(b, back, (i, k) => (k ? (i ? hull : dusk) : lit));
  b.both(v(9, 11, 8), hullRows[2][0], back[1][2], back[0][2], hull);
  vent(b, [back[0][1], back[1][1], back[1][2], back[0][2]], [0.42, 0.5], 1.4);
  frame(b, [v(0, 17.4, 14), v(0, 17, 26), v(0, 13.2, 42)], 0.4, wear);
  b.both(v(0.4, 17, 13.6), v(0.4, 20.6, 17.6), v(0.4, 19.4, 19.4), v(0.4, 17, 17), bone);

  // Cola: montante y plancha.
  b.both(v(1.2, 15.6, 26), v(0.8, 20, 32), v(0.8, 20, 38), v(1.2, 13.6, 38), ash);
  b.both(v(0, 15.8, 25.4), v(1.2, 15.6, 26), v(0.8, 20, 32), v(0, 20, 31.4), bone);
  boomerang(v(0, 19.6, 27), v(7.6, 19.6, 33), v(16, 24.6, 39), 12);
  b.lamp(15.6, 24.8, 48, 0.9, 0.9, 0.8, 0xff3a2a);

  // Popa.
  b.both(back[2][0], back[2][1], v(5, -1.2, 42), v(0, -1.6, 42), hullDark);
  b.both(back[2][1], back[2][2], hullRows[3][4], v(5, -1.2, 42), hullDark);
  b.both(hullRows[3][0], hullRows[3][1], hullRows[3][3], hullRows[3][4], hullDark);
  b.both(hullRows[3][1], hullRows[3][2], hullRows[3][3], hullRows[3][3], hullDark);
  b.both(v(0, -3, -1), hullRows[1][4], hullRows[2][4], v(0, -3, 24), low);
  b.both(v(0, -3, 24), hullRows[2][4], hullRows[3][4], v(0, -1.6, 42), low);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARTILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
