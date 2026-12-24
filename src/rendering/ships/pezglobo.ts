import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -21, y: 6.4, z: 44, radius: 4.8 },
  { x: 21, y: 6.4, z: 44, radius: 4.8 },
];

/** Rosa el flotador y blanca la burbuja. */
const PAINT: Paint = { hull: 0xc75a82, hullDeep: 0x6e2a46, hullLight: 0xe4e4e2, accent: 0x7c5c94 };

/**
 * Pez globo: un flotador redondo con una burbuja blanca encima. La cabina es la boca, dos bultos con branquias hacen de ojos y
 * los motores salen por detrás como dos aletas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.18), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.66), bone = hullLight, ash = shade(hullLight, 0.8), slate = shade(hullLight, 0.52);

  // Flotador: anillo de sección redonda, abierto por la popa.
  const ringAt = (deg: number): Vec3[] => {
    const a = (deg * Math.PI) / 180, s = Math.sin(a), c = -Math.cos(a), at = (r: number, y: number): Vec3 => v(s * r, y, c * r * 1.42 + 1);
    return [at(17.4, 7.6), at(21, 8.4), at(25, 6), at(26.4, 2.2), at(24.4, -2), at(18, -3.4)];
  };
  const rim = [0, 14, 30, 48, 68, 90, 112, 134].map(ringAt);
  skin(b, rim, (i, k) => (k === 4 ? low : k === 3 ? hullDeep : k === 2 ? (i % 2 ? dusk : shade(hull, 0.88)) : k === 1 ? (i % 2 ? hull : lit) : lit));
  for (const i of [1, 3, 5]) frame(b, rim[i].slice(0, 5), 0.26, hullDeep);
  b.both(rim[7][1], rim[7][2], rim[7][3], rim[7][4], hullDark);
  b.both(rim[7][0], rim[7][1], rim[7][4], rim[7][5], hullDark);
  for (let i = 0; i < 7; i++) b.both(rim[i][5], rim[i + 1][5], v(0, -3.8, rim[i + 1][5].z), v(0, -3.8, rim[i][5].z), low);
  const chin: Panel = [v(0, 7.4, -35.2), v(5.6, 7, -34.4), v(6.2, 0.4, -36.2), v(0, 0.2, -38)];
  slats(b, chin, [0, 0, 1, 1], 5, true, 0x4a4d54);
  b.both(chin[0], chin[1], rim[1][1], rim[0][1], lit);
  b.both(chin[1], chin[2], v(8.4, 0.4, -33), v(8.2, 6.6, -31), dusk);
  b.both(chin[2], chin[3], rim[0][4], rim[1][4], hullDeep);
  frame(b, [chin[0], chin[1], chin[2], chin[3]], 0.6, dusk);
  const gill: Panel = [rim[2][1], rim[3][1], rim[3][3], rim[2][3]];
  b.both(onPanel(gill, 0.5, 0.74, 0.8), onPanel(gill, 0.7, 0.66, 0.8), onPanel(gill, 0.7, 0.86, 0.8), onPanel(gill, 0.7, 0.86, 0.8), dark);

  // Burbuja: del labio de la cabina a la popa, con la raya de en medio.
  const arch = (z: number, w: number, h: number, y: number): Vec3[] => [0, 0.17, 0.36, 0.56, 0.78, 1].map((t) => v(Math.sin((t * Math.PI) / 2) * w, y + Math.cos((t * Math.PI) / 2) * h, z + t * 1.4));
  const shell = [arch(-13, 17.4, 14.4, 7.4), arch(-10.6, 18.4, 15.4, 7.6), arch(2, 19.4, 17, 7.8), arch(14, 19, 16.4, 7.8), arch(25, 16, 12.6, 7.6), arch(33, 10, 7, 7), arch(36, 3, 2, 6.8)];
  skin(b, shell, (i, k) => (i === 0 ? ash : k === 0 ? shade(bone, i % 2 ? 0.94 : 1) : k > 3 ? ash : (i + k) % 2 ? bone : shade(bone, 0.93)));
  frame(b, shell.slice(1, 6).map((r) => r[1]), 0.26, slate);
  for (const i of [2, 3, 4]) frame(b, shell[i], 0.24, slate);
  frame(b, shell[0], 0.6, 0x1a141c);

  // Boca: cristal grande y convexo entre el labio y el flotador.
  const lipAt = [v(0, 8, -25), v(5, 8, -24.6), v(9.6, 8, -23), v(13.4, 8, -20), v(16.2, 8, -15.6), v(17.4, 7.6, -11.6)];
  const bulge = shell[0].map((p, k) => { const m = between(p, lipAt[k], 0.5); return v(m.x * 1.03, m.y + 3 * (1 - k / 5), m.z - 3 * (1 - k / 5)); });
  for (let k = 0; k < 5; k++) {
    b.both(shell[0][k], shell[0][k + 1], bulge[k + 1], bulge[k], shade(accent, [1.2, 0.94, 1.32, 0.9, 1.1][k]));
    b.both(bulge[k], bulge[k + 1], lipAt[k + 1], lipAt[k], shade(accent, [0.9, 1.24, 0.82, 1.1, 0.78][k]));
  }
  for (const [k, tone] of [[0, 0xd8906c], [2, 0xb87a9c], [3, 0xd8906c]] as const) patch(b, [shell[0][k], shell[0][k + 1], bulge[k + 1], bulge[k]], [0.3, 0.14, 0.62, 0.94], tone, 0.14);
  frame(b, lipAt, 0.6, 0x1a141c);
  for (let k = 0; k < 5; k++) b.both(lipAt[k], lipAt[k + 1], ringAt([0, 14, 30, 48, 62, 72][k + 1])[0], ringAt([0, 14, 30, 48, 62, 72][k])[0], dusk);

  // Ojos: dos bultos con branquias delante y láminas en el costado.
  const eye = (z: number, r: number, y: number, x: number): Vec3[] => [0, 1, 2, 3, 4, 5].map((k) => { const a = -1.3 + k * 0.62; return v(x + Math.sin(a) * r, y + Math.cos(a) * r, z); });
  const lump = [eye(-11.4, 0.5, 17.6, 13.4), eye(-8.6, 3.4, 18.4, 14), eye(-2, 5.6, 18.8, 14.4), eye(9, 5.8, 18.8, 14.2), eye(17, 3.8, 17.6, 13), eye(24, 0.6, 15.4, 11.6)];
  skin(b, lump, (i, k) => (k > 3 ? ash : (i + k) % 2 ? bone : shade(bone, 0.93)));
  frame(b, lump[2], 0.24, slate);
  for (let k = 0; k < 4; k++) patch(b, [lump[1][k], lump[2][k], lump[2][k + 1], lump[1][k + 1]], [0.1, 0.36, 0.96, 0.7], dark, 0.18);
  const temple: Panel = [lump[2][3], lump[3][3], lump[3][4], lump[2][4]];
  for (let i = 0; i < 3; i++) patch(b, temple, [0.34 + i * 0.2, 0, 0.44 + i * 0.2, 0.9], slate, 0.2);

  // Motores: barriles rosa que salen de los costados, con zuncho remachado.
  const drum = [[8, 3.4], [12, 5.4], [18, 6.2], [31, 6], [31.2, 6.6], [35, 6.4], [35.4, 5]] as const;
  b.turned(21, 5.6, drum, 10, (seg, face) => (seg === 4 ? dusk : seg > 4 ? hullDeep : [lit, hull, hull, dusk, hullDeep, low, hullDeep, dusk, hull, lit][face]));
  const at = (face: number, z: number): Vec3 => { const a = (face / 10) * Math.PI * 2; return v(21 + Math.sin(a) * 6.1, 5.6 + Math.cos(a) * 6.1, z); };
  const hoop: Panel = [at(2, 18), at(2, 31), at(3, 31), at(3, 18)], crown: Panel = [at(0, 18), at(0, 31), at(1, 31), at(1, 18)];
  mark(b, '43', hoop, [0.56, 0.5], v(0, 0, -1), 0.9, dark);
  seam(b, crown, [0.3, 0.14, 0.86, 0.86], 0.26, hullDeep);
  const belly: Panel = [at(3, 14), at(3, 26), at(4, 26), at(4, 14)];
  for (let i = 0; i < 6; i++) patch(b, belly, [0.06 + i * 0.13, 0.1, 0.12 + i * 0.13, 0.7], dark, 0.24);
  for (let i = 0; i < 3; i++) { const a = 0.2 + i * 0.9; b.boxes(21 + Math.sin(a) * 6.6, 5.6 + Math.cos(a) * 6.6, 33, 0.8, 0.8, 0.8, dark); }

  // Popa: puerta entre los dos motores.
  b.both(shell[5][0], shell[5][3], v(9, -2, 32), v(0, -3, 34), hullDark);
  b.both(shell[5][3], shell[4][5], v(15, -2, 26), v(9, -2, 32), hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 1 + i * 2.2, 35, 9, 1, 1, i % 2 ? metalDark : dark);
  b.lamp(6.6, 2.4, 34.4, 3, 1.2, 1.6, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const PEZ_GLOBO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
