import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11.4, y: 6, z: 46, radius: 4.2 },
  { x: 11.4, y: 6, z: 46, radius: 4.2 },
  { x: 0, y: 7.4, z: 47, radius: 4.2 },
];

/** Azul de tiburón, con verde agua junto a la cabina y los dientes en rojo. */
const PAINT: Paint = { hull: 0x5a7fc0, hullDeep: 0x2e4678, hullLight: 0x8fb0e4, accent: 0xb3202c };
const TEAL = 0x5fb3b4, GLASS = 0xb0567e;

/**
 * Tintorera: escualo de dos cabezas. Dos cuñas afiladas con dentadura abrazan una cabina enorme de cristal tallado; detrás,
 * lomo ancho de planchas, dos pares de aletas y tres reactores negros en fila.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const lit = shade(hull, 1.12), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.76), sea = shade(TEAL, 0.72);

  // Cabezas: cuña de tres caras, con la arista por arriba y la boca abierta por debajo de la punta.
  const head = [
    [v(9.6, -1, -48), v(9.6, -0.9, -48), v(9.6, -1, -48), v(9.6, -1.4, -48), v(9.6, -1.4, -48)],
    [v(5.4, 1.4, -32), v(9.4, 4.4, -32), v(14.6, 0.4, -32), v(12.6, -3, -32), v(6.4, -3, -32)],
    [v(3.4, 3.6, -20), v(8.8, 7.6, -20), v(18, 1.2, -20), v(15, -4, -20), v(5.4, -4, -20)],
    [v(4, 4, -9), v(9, 8, -9), v(16.4, 2, -9), v(14.6, -4, -9), v(5, -4, -9)],
  ];
  skin(b, head, (i, k) => (k === 0 ? (i === 0 ? hull : dusk) : k === 1 ? (i === 0 ? lit : i === 1 ? hullLight : hull) : k === 2 ? (i === 0 ? hullDeep : dusk) : hullDark));
  for (let i = 0; i < 3; i++) b.both(head[i][0], head[i + 1][0], head[i + 1][4], head[i][4], hullDeep);
  const brow: Panel = [head[1][1], head[2][1], head[2][2], head[1][2]], jaw: Panel = [head[0][2], head[1][2], head[1][3], head[0][3]];
  seam(b, brow, [0.02, 0.12, 0.96, 0.84], 0.34, shade(hullLight, 1.1));
  patch(b, jaw, [0.18, 0.1, 0.86, 0.96], accent, 0.16);
  for (let i = 0; i < 6; i++) for (const w of [0.12, 0.72]) patch(b, jaw, [0.22 + i * 0.105, w, 0.28 + i * 0.105, w + 0.22], white, 0.26);
  const gill: Panel = [head[2][2], head[3][2], head[3][3], head[2][3]];
  for (let i = 0; i < 6; i++) patch(b, gill, [0.1 + i * 0.13, 0.3, 0.16 + i * 0.13, 0.76], dark, 0.2);

  // Entre las cabezas, frente negro acanalado con un collar verde agua.
  b.both(v(0, -3, -31), v(3.4, -3, -31), v(3.6, 4.4, -25), v(0, 4.6, -25), dark);
  for (let i = 0; i < 7; i++) b.both(v(0, -2.6 + i, -31 + i * 0.86), v(3.1, -2.6 + i, -31 + i * 0.86), v(3.1, -2.1 + i, -30.7 + i * 0.86), v(0, -2.1 + i, -30.7 + i * 0.86), metalDark);
  b.both(v(3.4, -3, -31), v(5.4, -3.6, -26), v(6, 3.4, -20), v(3.6, 4.4, -25), TEAL);
  b.both(v(3.6, 4.4, -25), v(6, 3.4, -20), v(8.6, 7.8, -14), v(4.4, 6.4, -23), shade(TEAL, 1.14));

  // Cabina: gema de cristal granate, más ancha en el centro, con reborde verde agua.
  const ring = [v(0, 4.8, -25), v(4.2, 5.8, -24), v(8.4, 7.8, -15), v(8.8, 9, -4), v(5, 9.6, 3), v(0, 9.8, 4)];
  const crown = [v(0, 9.6, -20), v(3.4, 10.4, -18.6), v(5, 12.8, -12), v(5, 13.8, -5), v(2.8, 12.4, 0), v(0, 12.6, 0.6)];
  for (let i = 0; i < 5; i++) b.both(ring[i], ring[i + 1], crown[i + 1], crown[i], shade(GLASS, [0.8, 1.16, 0.92, 1.1, 0.8][i]));
  b.both(crown[0], crown[1], crown[2], v(0, 13.4, -12), shade(GLASS, 1.3));
  b.both(v(0, 13.4, -12), crown[2], crown[3], v(0, 14.4, -5), shade(GLASS, 1.12));
  b.both(v(0, 14.4, -5), crown[3], crown[4], crown[5], shade(GLASS, 0.94));
  b.both(between(crown[1], crown[2], 0.2), between(crown[1], crown[2], 0.8), v(1.4, 13, -12), v(1, 10.8, -17.6), shade(GLASS, 1.7));
  frame(b, ring, 0.8, dark);

  // Lomo: escalón tras la cabina, tapa plana y costados inclinados con el rótulo y el dorsal.
  const back = [
    [v(0, 9, 5), v(9, 9.6, 2), v(14.4, 8, -8), v(18, 1.6, -8), v(16, -4, -8), v(0, -4.2, -8)],
    [v(0, 12.8, 8), v(9.6, 12.4, 6), v(15, 9.4, 4), v(19, 2, 4), v(16.6, -4, 4), v(0, -4.4, 4)],
    [v(0, 14, 14), v(9.8, 13, 14), v(15.6, 10, 14), v(19.4, 2, 14), v(17, -4, 14), v(0, -4.4, 14)],
    [v(0, 13.4, 34), v(9.4, 12.4, 34), v(15.4, 9.6, 34), v(18.6, 2, 34), v(16, -3, 34), v(0, -3.4, 34)],
  ];
  skin(b, back, (i, k) => (k === 4 ? hullDark : k === 3 ? low : k === 2 ? (i === 0 ? dusk : hull) : k === 1 ? (i ? lit : hull) : i === 0 ? dark : i === 1 ? dusk : hull));
  b.both(v(9, 9.6, 2), v(8.8, 8.6, -4), v(9.4, 7.6, -14), v(14.4, 8, -8), TEAL);
  b.both(back[3][0], back[3][1], back[3][4], back[3][5], hullDark);
  b.both(back[3][1], back[3][2], back[3][3], back[3][4], hullDark);
  const roof: Panel = [back[2][0], back[3][0], back[3][1], back[2][1]], flank: Panel = [back[2][2], back[3][2], back[3][3], back[2][3]], shoulder: Panel = [back[2][1], back[3][1], back[3][2], back[2][2]];
  for (const area of [[0, 0.44, 1, 0.47], [0.5, 0, 0.52, 1], [0.12, 0.6, 0.4, 0.64], [0.38, 0.2, 0.41, 0.64]] as const) patch(b, roof, area, hullDeep, 0.16);
  patch(b, shoulder, [0.48, 0, 0.5, 1], hullDeep, 0.16);
  for (let i = 0; i < 5; i++) patch(b, shoulder, [0.8, 0.1 + i * 0.16, 0.94, 0.18 + i * 0.16], dark, 0.2);
  mark(b, '88', flank, [0.66, 0.46], v(0, 0, -1), 1.5, dark);
  mark(b, 'BLUESHARK', [back[0][2], back[2][2], back[2][3], back[0][3]], [0.52, 0.3], v(0, 0, -1), 0.62, accent);

  // Alas laterales: planchas en delta que salen de detrás de las cabezas.
  const wing: Panel = [v(16, 2.4, -14), v(17.6, 2.8, -10), v(27.6, 0.6, 13), v(15, 2.2, 14)];
  b.plate(wing, 4.4, hull, hullDeep, hullDark);
  seam(b, [v(17, 2.6, -8), v(26, 1, 11.4), v(16, 2.4, 12), v(16.4, 2.6, -6)], [0.1, 0.14, 0.9, 0.86], 0.34, hullLight);
  b.boxes(16.4, -0.6, -12.6, 1.6, 2.2, 1.6, dark);

  // Aletas: un par pequeño junto a la cabina y otro alto a popa, abiertas y con el canto de atrás verde agua.
  const fin = (base: Vec3, length: number, lean: number, rise: number, sweep: number): void => {
    const [p, q, r, s] = [base, v(base.x, base.y - 0.4, base.z + length), v(base.x + lean, base.y + rise, base.z + sweep + length * 0.5), v(base.x + lean, base.y + rise, base.z + sweep)];
    const inner = (m: Vec3, w: number): Vec3 => v(m.x - w, m.y + w * 0.4, m.z);
    b.both(p, between(p, q, 0.68), between(s, r, 0.5), s, hull);
    b.both(between(p, q, 0.68), q, r, between(s, r, 0.5), TEAL);
    b.both(inner(p, 1.4), inner(between(p, q, 0.68), 1.4), inner(between(s, r, 0.5), 0.5), inner(s, 0.5), dusk);
    b.both(inner(between(p, q, 0.68), 1.4), inner(q, 1.4), inner(r, 0.5), inner(between(s, r, 0.5), 0.5), sea);
    b.both(p, inner(p, 1.4), inner(s, 0.5), s, hullLight);
    b.both(s, inner(s, 0.5), inner(r, 0.5), r, hullLight);
    b.both(q, inner(q, 1.4), inner(r, 0.5), r, hullDeep);
  };
  fin(v(14, 8.4, -10), 9, 7, 6.6, 8);
  fin(v(12.6, 11.4, 14), 16, 10.6, 13.6, 15);
  b.lamp(23, 25.2, 33, 0.7, 0.7, 2.4, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const TINTORERA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
