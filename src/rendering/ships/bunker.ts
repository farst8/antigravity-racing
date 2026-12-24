import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, checks, darkNozzle, frame, mark, patch, rivets, seam, shade, tread } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -12, y: 6.6, z: 47, radius: 4.4 },
  { x: 12, y: 6.6, z: 47, radius: 4.4 },
];

/** Arena de camión militar, bajos rojos y motor de hierro colado. */
const PAINT: Paint = { hull: 0xdcc06a, hullDeep: 0xa98b3e, hullLight: 0xf2e0a4, accent: 0xb0202c };
const GLASS = 0x9a78b4;

/**
 * Búnker: furgón blindado de planchas remachadas. Morro en cuña con las esquinas cortadas, cadenas de goma en todas las aristas,
 * cristal malva hundido entre dos rellanos antideslizantes, joroba de ventilación y un motor de hierro a todo lo ancho.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const warm = shade(hull, 1.06), tan = shade(hull, 0.88), link = 0x6b6f78, iron = 0x3a3b41;

  // Las esquinas que mandan: techo, faldón y morro.
  const [roof0, roof1] = [v(22.4, 13, -24), v(22, 13, 30)], [foot0, foot1] = [v(25.4, -2, -35), v(25, -2, 31)], chin = v(13.6, -1.6, -45);
  const mid = (p: Vec3): Vec3 => v(0, p.y, p.z);
  const slope: Panel = [mid(chin), chin, roof0, mid(roof0)], flank: Panel = [roof0, roof1, foot1, foot0];
  b.both(...slope, hull);
  b.both(chin, foot0, roof0, roof0, tan);
  b.both(...flank, tan);
  b.both(mid(roof0), roof0, roof1, mid(roof1), warm);
  b.both(mid(roof1), roof1, foot1, mid(foot1), hullDark);
  // Bajos rojos.
  const drop = (p: Vec3): Vec3 => v(p.x * 0.96, p.y - 1.9, p.z + (p.z < 0 ? 1 : 0));
  b.both(mid(chin), chin, drop(chin), mid(drop(chin)), accent);
  b.both(chin, foot0, drop(foot0), drop(chin), accent);
  b.both(foot0, foot1, drop(foot1), drop(foot0), accent);
  b.both(mid(drop(chin)), drop(chin), drop(foot0), v(0, -3.9, -34), hullDark);
  b.both(v(0, -3.9, -34), drop(foot0), drop(foot1), v(0, -3.9, 31), hullDark);

  // Cadenas de goma por las aristas y a media eslora.
  const half = 0.44, belt = [between(roof0, roof1, half), between(foot0, foot1, half + 0.06)] as const;
  tread(b, v(0.2, 13.2, -24), v(roof0.x, 13.2, -24), 7, 1.5, link);
  tread(b, roof0, roof1, 14, 1.5, link);
  tread(b, chin, roof0, 7, 1.4, link);
  tread(b, foot0, roof0, 5, 1.4, link);
  tread(b, belt[0], belt[1], 5, 1.5, link);
  tread(b, v(15, 13.2, belt[0].z), v(roof0.x, 13.2, belt[0].z), 2, 1.5, link);

  // Planchas del morro y los costados: juntas y remaches.
  const face: Panel = [v(-13.6, -1.6, -45), v(13.6, -1.6, -45), v(22.4, 13, -24), v(-22.4, 13, -24)];
  for (const [area, paint] of [[[0.2, 0.4, 0.8, 0.9], hullDeep], [[0.208, 0.412, 0.792, 0.888], hull]] as const) patch(b, face, area, paint, paint === hull ? 0.22 : 0.12, true);
  for (const x of [-1, 1]) patch(b, face, x > 0 ? [0.8, 0.62, 0.97, 0.635] : [0.03, 0.62, 0.2, 0.635], hullDeep, 0.12, true);
  for (let i = 0; i < 7; i++) for (const w of [0.05, 0.95]) patch(b, face, [0.07 + i * 0.14, w - 0.012, 0.09 + i * 0.14, w + 0.012], metalDark, 0.24, true);
  mark(b, 'BUNKER', face, [0.5, 0.2], v(-1, 0, 0), 0.92, accent, [1]);
  const [fore, aft] = [[roof0, belt[0], belt[1], foot0], [belt[0], roof1, foot1, belt[1]]] as const;
  for (const plate of [fore, aft]) {
    rivets(b, plate, 6, 2, 0.08, metalDark, 0.6);
    patch(b, plate, [0.04, 0.4, 0.96, 0.42], hullDeep, 0.14);
    patch(b, plate, [0.44, 0.42, 0.455, 0.96], hullDeep, 0.14);
  }
  mark(b, '64', aft, [0.62, 0.42], v(0, 0, -1), 1.9, dark);

  // Rellanos de chapa antideslizante a los lados del cristal.
  const step: Panel = [v(14.6, 13, -21.6), v(20.4, 13, -21.6), v(20.4, 13, -2.6), v(14.6, 13, -2.6)], ledge: Panel = [v(9.4, 13, -21.6), v(14.6, 13, -21.6), v(14.6, 13, -18.6), v(9.4, 13, -18.6)];
  for (const plate of [step, ledge]) {
    patch(b, plate, [0, 0, 1, 1], hullDeep, 0.14);
    patch(b, plate, plate === step ? [0.1, 0.04, 0.9, 0.96] : [0, 0.12, 1, 0.8], 0x566b74, 0.24);
  }
  checks(b, step, [0.1, 0.04, 0.9, 0.96], 4, 12, 0x74909a, 0.34);

  // Cristal: parabrisas muy tendido, costados en triángulo y montante central.
  const [g0, g1, g2] = [v(13, 13.1, -18), v(8.8, 20, 5), v(12, 13.1, 5)];
  b.both(mid(g0), g0, g1, mid(g1), GLASS);
  b.both(g0, g2, g1, g1, shade(GLASS, 0.8));
  const pane: Panel = [mid(g0), g0, g1, mid(g1)];
  patch(b, pane, [0.08, 0.34, 0.6, 0.62], shade(GLASS, 1.3), 0.16);
  patch(b, pane, [0.62, 0.08, 0.92, 0.3], shade(GLASS, 1.18), 0.16);
  patch(b, pane, [0.14, 0.7, 0.8, 0.94], shade(GLASS, 0.66), 0.16);
  frame(b, [mid(g0), g0, g1], 0.7, dark);
  frame(b, [g0, g2], 0.6, dark);
  frame(b, [between(g0, g2, 0.45), between(g0, g1, 0.55), between(mid(g0), mid(g1), 0.55)], 0.4, 0x5a4a6c);

  // Joroba: ribete rojo, tapa acanalada y faldones con rejilla.
  const [h0, h1, h2, h3] = [v(9.4, 20.4, 5.2), v(9, 20.6, 19), v(14.4, 13, 24), v(12.8, 13, 5.2)];
  b.both(mid(h0), h0, h3, mid(h3), hullDeep);
  b.both(mid(h0), h0, h1, mid(h1), hullLight);
  b.both(h0, h3, h2, h1, tan);
  b.both(mid(h1), h1, h2, mid(h2), hullDeep);
  frame(b, [v(0, 20.2, 5), v(9.5, 20.2, 5), v(9.2, 19.8, 19)], 0.7, accent);
  const cap: Panel = [v(-9, 20.6, 6), v(9, 20.6, 6), v(8.6, 20.7, 18.6), v(-8.6, 20.7, 18.6)];
  seam(b, [mid(h0), h0, h1, mid(h1)], [0, 0.1, 0.86, 0.9], 0.3, hullDeep);
  for (let i = 0; i < 6; i++) patch(b, cap, [0.16, 0.2 + i * 0.11, 0.84, 0.25 + i * 0.11], tan, 0.2, true);
  const apron: Panel = [h0, h1, h2, h3];
  seam(b, apron, [0.12, 0.3, 0.88, 0.94], 0.3, hullDeep);
  for (let i = 0; i < 5; i++) patch(b, apron, [0.22 + i * 0.13, 0.48, 0.28 + i * 0.13, 0.82], hullDeep, 0.2);
  // Techo de detrás, con sus juntas.
  const rear: Panel = [v(-21, 13, 1.6), v(21, 13, 1.6), v(21, 13, 29), v(-21, 13, 29)];
  for (const area of [[0.02, 0.94, 0.98, 0.95], [0.86, 0.05, 0.866, 0.94], [0.134, 0.05, 0.14, 0.94]] as const) patch(b, rear, area, hullDeep, 0.14, true);
  for (let i = 0; i < 6; i++) for (const u of [0.04, 0.96]) patch(b, rear, [u - 0.008, 0.1 + i * 0.16, u + 0.008, 0.12 + i * 0.16], metalDark, 0.2, true);

  // Motor: bloque de hierro de cantos matados, más alto que el techo.
  const block = [[30, 20.6, 15.6, 1.6], [32, 21.8, 16.8, 1], [41, 21.8, 16.4, 1], [44, 19.6, 13.6, 2.4]].map(([z, w, top, bottom]) => [v(0, top, z), v(w - 4, top, z), v(w, top - 4, z), v(w, bottom + 3, z), v(w - 3, bottom, z), v(0, bottom, z)]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) b.both(block[i][k], block[i + 1][k], block[i + 1][k + 1], block[i][k + 1], shade(iron, [1.3, 1.1, 0.9, 0.66, 0.5][k] * (i === 1 ? 1 : 0.8)));
  for (const r of [block[0], block[3]]) {
    b.both(r[0], r[1], r[4], r[5], shade(iron, 0.6));
    b.both(r[1], r[2], r[3], r[4], shade(iron, 0.6));
  }
  const top: Panel = [block[1][0], block[2][0], block[2][1], block[1][1]], cheek: Panel = [block[1][2], block[2][2], block[2][3], block[1][3]];
  for (let i = 0; i < 26; i++) patch(b, top, [0.06 + ((i * 7) % 11) * 0.08, 0.03 + i * 0.036, 0.11 + ((i * 7) % 11) * 0.08, 0.05 + i * 0.036], i % 3 ? 0x5a5c64 : 0x25262b, 0.12);
  for (let i = 0; i < 7; i++) patch(b, cheek, [0.16 + i * 0.1, 0.24, 0.21 + i * 0.1, 0.8], i % 2 ? link : metal, 0.16);
  b.both(v(25, -2, 31), v(22, -2, 42), v(21, 2, 42), v(24.4, 2, 31), accent);
  b.both(v(0, -2, 42), v(22, -2, 42), v(21, 2, 42), v(0, 2, 42), shade(accent, 0.7));
  b.both(v(25, -2, 31), v(22, -2, 42), v(0, -2, 42), v(0, -2, 31), hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 4.6 + i * 2.2, 44.2, 10, 1, 0.8, dark);
  b.lamp(17.6, 11.4, 44, 2.4, 1.2, 0.8, 0xff3a2a);
  b.lamp(19.4, 4.6, -36.4, 2.6, 1, 0.7, 0xfff0c0);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BUNKER: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
