import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -25, y: 6, z: 46, radius: 3.4 },
  { x: 25, y: 6, z: 46, radius: 3.4 },
  { x: 0, y: 8, z: 42, radius: 5.2 },
];

/** Turquesa intenso con dos anillas naranja en cada pinza. */
const PAINT: Paint = { hull: 0x1787a6, hullDeep: 0x0c4a60, hullLight: 0xd6eef4, accent: 0xff9a4a };

/**
 * Martín pescador: dardo de lomo facetado con las alas en delta y, en cada punta, un motor largo que llega hasta el morro,
 * partido por una junta negra.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.22), dusk = shade(hull, 0.78), low = shade(hullDeep, 0.66), wear = shade(hullLight, 0.84);

  // Fuselaje: morro plano con una escalera de ranuras y costados que caen hacia fuera.
  const body = [
    [v(0, 1.4, -49), v(3.6, 1.2, -48.4), v(5, -1.6, -47.4), v(0, -2.2, -48)],
    [v(0, 4.6, -34), v(4.4, 4.2, -34), v(7.6, -1.6, -33), v(0, -2.8, -33)],
    [v(0, 7.6, -18), v(5.2, 7, -18), v(10.4, -0.6, -17), v(0, -3.2, -17)],
    [v(0, 10, -2), v(8, 9.6, -2), v(12, 1, -2), v(0, -3.2, -2)],
    [v(0, 13, 16), v(8.4, 12, 16), v(12.4, 2, 16), v(0, -2.8, 16)],
    [v(0, 12, 38), v(7.6, 11, 38), v(9.4, 2.4, 38), v(0, -1, 38)],
  ];
  skin(b, body, (i, k) => (k === 2 ? low : k ? (i % 2 ? dusk : hull) : i % 2 ? lit : hull));
  b.both(body[0][0], body[0][1], body[0][2], body[0][3], hullDeep);
  frame(b, body.slice(0, 4).map((r) => r[1]), 0.34, wear);
  const strip: Panel = [v(0, 1.8, -46.6), v(0, 7.8, -18), v(2.4, 7.5, -18), v(2, 1.6, -46.6)];
  for (let i = 0; i < 12; i++) patch(b, strip, [0.05 + i * 0.076, 0, 0.09 + i * 0.076, 1], dark, 0.2);
  const cheek: Panel = [body[1][1], body[3][1], body[3][2], body[1][2]];
  for (let i = 0; i < 6; i++) patch(b, cheek, [0.5 + i * 0.04, 0.28, 0.52 + i * 0.04, 0.5], hullDeep, 0.2);
  seam(b, [body[2][1], body[3][1], body[3][2], body[2][2]], [0.2, 0.5, 0.9, 0.9], 0.26, hullDeep);

  // Cabina malva.
  const GLASS = 0xa07a9c, SOOT = 0x141018;
  const sill = [v(3.6, 7.2, -21), v(7.4, 9, -6), v(5.6, 17.4, 5)], brow = [v(1.6, 8, -21), v(4, 15, -5), v(4, 19, 4)], ridge = [v(0, 8.2, -21), v(0, 16, -5), v(0, 19.6, 4)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], brow[i + 1], brow[i], shade(GLASS, i ? 0.96 : 1.2));
    b.both(brow[i], brow[i + 1], sill[i + 1], sill[i], shade(GLASS, i ? 0.82 : 1));
  }
  patch(b, [ridge[0], ridge[1], brow[1], brow[0]], [0.4, 0.1, 0.72, 0.9], 0xc89a6a, 0.12);
  frame(b, [ridge[0], brow[0], sill[0], sill[1], sill[2], ridge[2]], 0.5, SOOT);

  // Lomo facetado: tres filas de placas que suben y vuelven a caer.
  const back = [
    [v(0, 20, 4), v(4.6, 19.2, 4.4), v(8.6, 9.8, -1)],
    [v(0, 22, 14), v(5.4, 20.8, 14), v(10.2, 11, 12)],
    [v(0, 22.4, 24), v(5.6, 21, 24), v(10.6, 11, 24)],
    [v(0, 19, 38), v(5, 17.8, 38), v(9, 9.6, 38)],
  ];
  skin(b, back, (i, k) => (k ? (i === 1 ? hull : dusk) : i === 1 ? lit : hull));
  for (const row of back) frame(b, row, 0.3, hullDeep);
  frame(b, back.map((r) => r[1]), 0.36, wear);
  frame(b, back.map((r) => r[0]), 0.26, hullDeep);
  for (let i = 1; i < 3; i++) seam(b, [back[i][0], back[i + 1][0], back[i + 1][1], back[i][1]], [0.14, 0.16, 0.86, 0.84], 0.26, dusk);
  vent(b, [back[2][1], back[3][1], back[3][2], back[2][2]], [0.6, 0.3], 1.4);

  // Alas en delta, con un pliegue a media cuerda.
  const wing = [v(9.4, 9.4, 0), v(10.6, 11, 24), v(9.2, 9.6, 37)], joint = [v(21.6, 5.4, 12), v(21.6, 7.6, 25), v(21.6, 7, 35)];
  for (let i = 0; i < 2; i++) {
    b.both(wing[i], wing[i + 1], joint[i + 1], joint[i], i ? dusk : lit);
    b.both(v(wing[i].x, wing[i].y - 6, wing[i].z), v(wing[i + 1].x, wing[i + 1].y - 6, wing[i + 1].z), v(21.6, joint[i + 1].y - 3, joint[i + 1].z), v(21.6, joint[i].y - 3, joint[i].z), low);
  }
  b.both(wing[0], joint[0], v(21.6, 2.4, 12), v(9.4, 3.4, 0), hullDeep);
  b.both(wing[2], joint[2], v(21.6, 4, 35), v(9.2, 3.6, 37), hullDeep);
  frame(b, [wing[0], joint[0]], 0.4, wear);
  frame(b, [between(wing[0], wing[1], 0.5), between(joint[0], joint[1], 0.5)], 0.3, hullDeep);

  // Pinzas: tramo largo delante, junta negra y bloque trasero más alto.
  const arm = (z: number, half: number, top: number, foot: number): Panel => [v(25 - half, top, z), v(25 + half, top - 0.3, z), v(25 + half, foot, z), v(25 - half, foot, z)];
  const box = (from: Panel, to: Panel, tones: readonly number[]): void => { for (let k = 0; k < 4; k++) b.both(from[k], to[k], to[(k + 1) % 4], from[(k + 1) % 4], tones[k]); };
  const bow = arm(-50, 2, 3.4, -1.6), mid = arm(10, 4, 8.6, -1), neck = arm(9, 3.4, 8, -0.4), nape = arm(24, 3.4, 9.6, 0.6), hip = arm(23, 4, 11, 0), tail = arm(43, 3.8, 11.4, 1.6);
  box(bow, mid, [lit, hull, low, dusk]);
  box(neck, nape, [0x2c2e34, 0x1f2126, dark, 0x1f2126]);
  box(hip, tail, [lit, hull, low, dusk]);
  for (const face of [mid, hip]) b.both(...face, hullDeep);
  b.both(...tail, hullDark);
  b.both(...bow, hullDeep);
  slats(b, bow, [0.12, 0.1, 0.88, 0.9], 6, true, 0x6a6e74);
  const roof: Panel = [bow[0], mid[0], mid[1], bow[1]], side: Panel = [bow[1], mid[1], mid[2], bow[2]], inner: Panel = [bow[0], mid[0], mid[3], bow[3]];
  for (const [u0, u1] of [[0.13, 0.17], [0.2, 0.24]] as const) for (const panel of [roof, side]) patch(b, panel, [u0, 0, u1, 1], accent, 0.18);
  for (const [u0, u1] of [[0.13, 0.17], [0.2, 0.24]] as const) patch(b, inner, [u0, 0, u1, 1], accent, -0.18);
  seam(b, side, [0.4, 0.2, 0.7, 0.84], 0.26, hullDeep);
  seam(b, side, [0.72, 0.2, 0.97, 0.84], 0.26, hullDeep);
  mark(b, '13', [hip[1], tail[1], tail[2], hip[2]], [0.5, 0.44], v(0, 0, -1), 1.1, hullLight);
  frame(b, [bow[1], mid[1]], 0.34, wear);
  frame(b, [hip[0], hip[1], tail[1]], 0.36, wear);
  b.beam(v(29.2, 2, 6), v(29.2, 3, 27), 0.8, 1.4, metalDark);
  b.lamp(28.4, 10, 43.4, 1, 1.4, 0.6, 0xff3a2a);

  // Popa.
  b.both(back[3][0], back[3][1], v(6, 0, 38), v(0, -1, 38), hullDark);
  b.both(back[3][1], back[3][2], body[5][2], v(6, 0, 38), hullDark);
  for (let i = 0; i < 3; i++) b.boxes(0, 15 + i * 1.4, 38.5, 7 - i * 1.4, 0.6, 0.8, i % 2 ? metalDark : dark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARTIN_PESCADOR: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
