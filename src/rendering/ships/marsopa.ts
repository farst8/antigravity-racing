import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6.4, y: 6.4, z: 43, radius: 4 },
  { x: 6.4, y: 6.4, z: 43, radius: 4 },
];

/** Celeste con franja crema por el lomo. */
const PAINT: Paint = { hull: 0x52b4dc, hullDeep: 0x24708e, hullLight: 0x9adcf4, accent: 0xf6eedc };
const GLASS = 0x86a886;

/** Joroba de popa vista de lado: profundidad, altura del lomo y semianchos arriba y abajo. */
const HUMP: ReadonlyArray<readonly [z: number, top: number, crest: number, waist: number]> = [
  [4, 17.6, 3.4, 9.6], [11, 21.8, 5.6, 12], [20, 23.4, 6.6, 13.6], [28, 21.2, 6.2, 13.4], [34, 16, 5.2, 12], [38, 9.6, 3.8, 9],
];

/**
 * Marsopa: un pico larguísimo de sección triangular que se abre en una popa redonda y alta. La cabina va tendida en la cuesta y
 * dos aletas crema, bajas y quebradas, cuelgan de los costados.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const lit = shade(hull, 1.12), dusk = shade(hull, 0.82), cream = shade(accent, 0.94), rust = 0xb48a52;

  // Pico: lomo crema estrecho, costados celestes inclinados y zócalo negro.
  const beam = [
    [v(0, 4.8, -44), v(1.7, 4.7, -44), v(4.6, -1.8, -48), v(4.4, -3.6, -47.4), v(0, -3.8, -47)],
    [v(0, 7.6, -26), v(2.3, 7.4, -26), v(5.8, -1.2, -26), v(5.4, -3.6, -26), v(0, -3.8, -26)],
    [v(0, 10, -8), v(3.4, 9.6, -8), v(7.6, -0.4, -8), v(7, -3.6, -8), v(0, -3.8, -8)],
    [v(0, 12, 6), v(5, 11.4, 6), v(10, 0.6, 6), v(9, -3.4, 6), v(0, -3.6, 6)],
  ];
  skin(b, beam, (i, k) => (k === 0 ? cream : k === 1 ? (i === 0 ? lit : hull) : dark));
  // Testera inclinada, con láminas.
  b.both(beam[0][0], beam[0][1], beam[0][2], v(0, -1.9, -48), 0x2a2d33);
  b.both(v(0, -1.9, -48), beam[0][2], beam[0][3], beam[0][4], dark);
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + i * 0.125, p = between(beam[0][1], beam[0][2], t);
    b.both(v(0, p.y, p.z - 0.16), v(p.x - 0.5, p.y, p.z - 0.16), v(p.x - 0.44, p.y - 0.42, p.z - 0.4), v(0, p.y - 0.42, p.z - 0.4), metalDark);
  }
  frame(b, [beam[0][1], beam[0][2]], 0.5, hullLight);
  // Doble línea ocre del lomo.
  for (const x of [0.7, 1.5]) frame(b, [v(x, 4.86, -44), v(x * 1.3, 7.62, -26), v(x * 1.6, 9.3, -12)], 0.24, rust);
  const flank: Panel = [beam[0][1], beam[2][1], beam[2][2], beam[0][2]];
  mark(b, 'PORPOISE', [beam[0][1], beam[1][1], beam[1][2], beam[0][2]], [0.72, 0.58], v(0, 0, -1), 0.84, white);
  for (let i = 0; i < 8; i++) patch(b, flank, [0.8 + i * 0.022, 0.42, 0.811 + i * 0.022, 0.64], dark, 0.44);
  b.lamp(4.6, -0.6, -46.6, 0.5, 0.7, 1, 0x3f62ff);

  // Cabina: cristal verdoso en cuesta, con marco crema.
  const [g0, g1, g2, g3] = [v(1.6, 8.7, -17), v(4.6, 9.4, -5), v(4.4, 17.6, 5), v(6.8, 11, 4)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.5, p.z);
  b.both(mid(g0), g0, between(g0, g2, 0.5), mid(between(g0, g2, 0.5)), GLASS);
  b.both(mid(between(g0, g2, 0.5)), between(g0, g2, 0.5), g2, mid(g2), shade(GLASS, 1.16));
  b.both(g0, g1, between(g0, g2, 0.5), between(g0, g2, 0.5), shade(GLASS, 0.8));
  b.both(g1, g3, g2, between(g0, g2, 0.5), shade(GLASS, 0.9));
  frame(b, [g0, g2], 0.7, accent);
  frame(b, [mid(g0), g0, g1, g3, g2, mid(g2)], 0.6, 0x3a3a34);
  b.both(v(1.4, 8.6, -18.4), v(4.4, 8.4, -9), v(8.4, 9.4, 4), v(6.9, 11, 4), accent);
  b.both(g1, v(4.6, 8.8, -8.4), v(8.4, 9.4, 4), g3, accent);

  // Cadera: ensancha los costados bajo la joroba, con una toma negra arriba.
  const hip = [
    [v(5.6, 7.4, -8), v(7.6, 3, -8), v(8, -2.6, -8), v(5, -3.8, -8)],
    [v(8, 9, 2), v(12.6, 4.6, 2), v(12.4, -2.6, 2), v(7, -4, 2)],
    [v(9, 9.6, 16), v(14.8, 5, 16), v(14, -2.6, 16), v(7, -4, 16)],
    [v(8, 8, 32), v(12.4, 4.6, 32), v(11.6, -1.4, 32), v(6, -2.8, 32)],
  ];
  skin(b, hip, (i, k) => (k === 0 ? (i === 1 ? lit : hull) : k === 1 ? dusk : hullDark));
  b.both(hip[3][0], hip[3][1], hip[3][2], hip[3][3], hullDark);
  const shelf: Panel = [hip[1][0], hip[2][0], hip[2][1], hip[1][1]];
  patch(b, shelf, [0.02, 0.1, 0.84, 0.42], dark, 0.24);
  for (let i = 0; i < 8; i++) patch(b, shelf, [0.05 + i * 0.1, 0.14, 0.09 + i * 0.1, 0.38], metalDark, 0.36);

  // Joroba redonda: franja crema en el lomo, celeste a los lados y panza oscura.
  const hump = HUMP.map(([z, top, crest, waist]) => [v(0, top, z), v(crest * 0.42, top - 0.2, z), v(crest, top - 1.6, z), v((crest + waist) * 0.56, top * 0.6 + 2, z), v(waist, 5.4, z), v(waist * 0.8, -1, z)]);
  skin(b, hump, (i, k) => (k === 0 ? accent : k === 1 ? lit : k === 2 ? (i > 3 ? dusk : hull) : k === 3 ? (i > 3 ? hullDeep : hull) : hullDark));
  const last = hump[hump.length - 1];
  b.both(last[0], last[2], last[4], v(0, 3, 38), hullDark);
  b.both(v(0, 3, 38), last[4], last[5], v(0, -1, 38), hullDark);
  frame(b, hump.map((r) => v(r[1].x, r[1].y + 0.06, r[1].z)), 0.26, rust);
  for (const i of [1, 3]) frame(b, hump[i].slice(1, 5), 0.3, hullDeep);
  mark(b, '52', [hump[1][3], hump[3][3], hump[3][4], hump[1][4]].map((p) => v(p.x + 0.7, p.y, p.z)) as unknown as Panel, [0.56, 0.1], v(0, 0, -1), 1.5, dark);
  const spot = between(hump[1][2], hump[2][3], 0.4);
  b.boxes(spot.x + 0.3, spot.y + 0.2, spot.z, 1.4, 2.6, 2.6, metalDark, hullDark);

  // Toma de aire sobre la cabina: labio celeste y boca negra que mira adelante.
  const scoop = { z0: 3, z1: 14, w: 5.4 };
  b.both(v(0, 23.6, scoop.z0 + 1), v(scoop.w * 0.8, 23, scoop.z0 + 1), v(scoop.w * 1.06, 21.6, scoop.z1), v(0, 23.2, scoop.z1), lit);
  b.both(v(scoop.w * 0.8, 23, scoop.z0 + 1), v(scoop.w, 17, scoop.z0), v(scoop.w * 1.3, 18, scoop.z1), v(scoop.w * 1.06, 21.6, scoop.z1), hull);
  b.both(v(0, 23.6, scoop.z0 + 1), v(scoop.w * 0.8, 23, scoop.z0 + 1), v(scoop.w, 17, scoop.z0), v(0, 17.4, scoop.z0), hullLight);
  b.both(v(0, 22.8, scoop.z0 + 0.6), v(scoop.w * 0.66, 22.2, scoop.z0 + 0.6), v(scoop.w * 0.84, 17.8, scoop.z0 - 0.3), v(0, 18, scoop.z0 - 0.3), dark);
  for (let i = 0; i < 3; i++) b.boxes(0, 19 + i * 1.2, scoop.z0 + i * 0.2 - 0.2, scoop.w * 1.5, 0.4, 0.5, metalDark);

  // Aletas: tramo casi plano y punta quebrada hacia abajo.
  const [w0, w1, w2, w3, t0, t1] = [v(12.8, 2.4, 9), v(23.6, 1.2, 14), v(23.4, 1, 24), v(12.4, 2, 27), v(28.4, -4.6, 26), v(27.6, -4.4, 30)];
  b.plate([w0, w1, w2, w3], 1.8, accent, shade(accent, 0.7), shade(accent, 0.5));
  b.plate([w1, t0, t1, w2], 1.2, cream, shade(accent, 0.7), shade(accent, 0.5));
  seam(b, [w0, w1, w2, w3], [0.1, 0.1, 0.92, 0.9], 0.3, hullLight);
  b.lamp(27.8, -3.6, 28.6, 0.6, 0.6, 1.6, 0x3f62ff);
  b.boxes(12.6, 0.4, 6.4, 2.4, 2.4, 6, metalDark, hullDark);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const MARSOPA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
