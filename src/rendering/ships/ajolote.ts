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
  { x: -8, y: 9.4, z: 36, radius: 4 },
  { x: 8, y: 9.4, z: 36, radius: 4 },
];

/** Cuerpo rosa sobre un disco verde agua. */
const PAINT: Paint = { hull: 0x2b9e98, hullDeep: 0x175d5e, hullLight: 0xd6f0ec, accent: 0xee2f62 };

/**
 * Ajolote: medio disco de borde redondo por delante, un cuerpo alto en medio con el parabrisas en la frente y un arco de alerón
 * que se levanta sobre los dos reactores.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.16), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.66);
  const rose = accent, blush = shade(accent, 1.16), wine = shade(accent, 0.66), chalk = shade(hullLight, 0.96);

  // Disco: del cuerpo al borde, y el canto vertical que lo rodea.
  const root = [v(0, 2.4, -38), v(7.6, 4, -32), v(9, 7.6, -14), v(9.4, 9, 4), v(9.4, 9.6, 14), v(9, 9, 34)];
  const rim = [v(0, 1.4, -39), v(14, 1.8, -34.6), v(26, 2.8, -20), v(31, 4.6, -1), v(30.4, 5.6, 11), v(25, 7.6, 34)];
  const crown = root.map((p, i) => { const m = between(p, rim[i], 0.5); m.y += i && i < 5 ? 1.8 : 0.8; return m; });
  const foot = rim.map((p) => v(p.x * 0.97, p.y - 4.2, p.z + (p.z < 0 ? 0.6 : 0))), keel = rim.map((p) => v(0, -2.8, p.z));
  // El último tramo se parte en tres para que la franja roja siga la curva por las tres caras.
  const cuts = rim.map((_, i) => [root[i], crown[i], rim[i], foot[i], keel[i]]), sternAt = (t: number): Vec3[] => cuts[4].map((p, k) => between(p, cuts[5][k], t));
  const hide = (i: number, k: number): number => (k === 3 ? low : k === 2 ? (i % 2 ? hullDeep : shade(hullDeep, 1.16)) : i === 3 ? hullDeep : k ? (i === 2 ? dusk : hull) : i % 2 ? lit : hull);
  skin(b, [...cuts.slice(0, 5), sternAt(0.42), sternAt(0.64), cuts[5]], (i, k) => (i === 5 && k < 3 ? (k === 2 ? wine : k ? rose : blush) : hide(Math.min(i, 4), k)));
  frame(b, rim, 0.44, chalk);
  frame(b, [root[3], crown[3], rim[3]], 0.4, chalk);
  frame(b, [root[4], crown[4], rim[4]], 0.4, chalk);
  for (let i = 0; i < 2; i++) grille(b, [rim[i], rim[i + 1], foot[i + 1], foot[i]], i ? [0.1, 0.26, 0.42, 0.78] : [0.5, 0.26, 0.92, 0.78], 6, 4);
  seam(b, [rim[2], rim[3], foot[3], foot[2]], [0.12, 0.2, 0.88, 0.8], 0.26, low);
  mark(b, '41', [rim[4], rim[5], foot[5], foot[4]], [0.2, 0.48], v(0, 0, -1), 0.8, hullLight);
  b.both(root[5], crown[5], rim[5], foot[5], hullDark);
  b.both(root[5], foot[5], keel[5], v(0, 9, 34), hullDark);

  // Cuerpo: frente con dorsal, parabrisas, techo abombado y grupa.
  const trunk = [
    [v(0, 4.4, -37.4), v(6.4, 4.2, -37), v(7.6, 1.6, -36.6)],
    [v(0, 6.6, -31), v(7.4, 6.2, -31), v(8.6, 2.4, -30)],
    [v(0, 13.4, -22), v(6.4, 12.4, -22), v(9.8, 6, -15)],
    [v(0, 16.8, -8), v(7.2, 15.2, -8), v(10.6, 7.8, -6)],
    [v(0, 17.6, 6), v(7.4, 16, 6), v(10.8, 9, 6)],
    [v(0, 14.6, 20), v(8.4, 13.4, 20), v(11.4, 9.2, 20)],
    [v(0, 12.8, 33), v(9.6, 11.8, 33), v(11.8, 9, 33)],
  ];
  skin(b, trunk, (i, k) => (i === 1 ? wine : k ? (i === 0 || i === 5 ? wine : i % 2 ? rose : shade(rose, 0.88)) : i === 3 ? blush : i > 3 ? rose : blush));
  b.both(trunk[0][0], trunk[0][1], trunk[0][2], v(0, 1, -36.6), wine);
  mark(b, '41', [v(-6, 6.2, -31.4), v(6, 6.2, -31.4), v(6, 4.4, -37), v(-6, 4.4, -37)], [0.5, 0.5], v(-1, 0, 0), 0.92, hullLight, [1]);
  frame(b, [trunk[0][0], trunk[0][1], trunk[1][1]], 0.4, chalk);

  // Parabrisas envolvente: frente malva y ventana lateral.
  const GLASS = 0x8a86a8, GLASS_SIDE = 0xa9a890, SOOT = 0x18181e;
  const sill = [v(0, 7, -31.4), v(7.6, 6.6, -31), v(10, 8.6, -14)], brow = [v(0, 13.6, -22.6), v(6.8, 12.6, -22), v(9.2, 12.6, -12.6)];
  b.both(sill[0], sill[1], brow[1], brow[0], GLASS);
  b.both(sill[1], sill[2], brow[2], brow[1], GLASS_SIDE);
  patch(b, [sill[0], sill[1], brow[1], brow[0]], [0.2, 0.1, 0.56, 0.9], shade(GLASS, 1.26), 0.12);
  patch(b, [sill[1], sill[2], brow[2], brow[1]], [0.3, 0.16, 0.62, 0.86], shade(GLASS_SIDE, 1.2), 0.12);
  frame(b, [sill[0], sill[1], sill[2], brow[2], brow[1], brow[0]], 0.56, SOOT);

  // Registros del techo, branquias, respiradero redondo y rejillas de la grupa.
  const roof: Panel = [trunk[3][0], trunk[4][0], trunk[4][1], trunk[3][1]], side: Panel = [trunk[3][1], trunk[4][1], trunk[4][2], trunk[3][2]];
  seam(b, roof, [0.1, 0.12, 0.9, 0.72], 0.26, wine);
  for (let i = 0; i < 4; i++) patch(b, side, [0.12 + i * 0.09, 0.24, 0.16 + i * 0.09, 0.7], dark, 0.2);
  vent(b, [trunk[4][1], trunk[5][1], trunk[5][2], trunk[4][2]], [0.62, 0.5], 1.5);
  const back: Panel = [trunk[5][0], trunk[6][0], trunk[6][1], trunk[5][1]];
  for (let i = 0; i < 5; i++) patch(b, back, [0.1 + i * 0.15, 0.18, 0.18 + i * 0.15, 0.78], dark, 0.2);
  frame(b, [trunk[3][1], trunk[4][1], trunk[5][1], trunk[6][1]], 0.34, chalk);
  b.both(trunk[6][0], trunk[6][1], trunk[6][2], v(0, 9, 33), hullDark);

  // Arco del alerón: dos patas inclinadas y la plancha de arriba, con franja roja.
  const leg: readonly [Vec3, Vec3, Vec3, Vec3] = [v(10.6, 11, 13), v(12, 20.6, 28), v(12.6, 22, 38), v(11.4, 10.8, 24)];
  const inner = leg.map((p) => v(p.x - 1.6, p.y, p.z)) as unknown as Panel;
  b.both(...leg, hull);
  b.both(...inner, hullDeep);
  for (let k = 0; k < 4; k++) b.both(leg[k], leg[(k + 1) % 4], inner[(k + 1) % 4], inner[k], k ? hullDeep : lit);
  patch(b, leg, [0.52, 0, 0.7, 1], rose, 0.18);
  const bridge: readonly [Vec3, Vec3, Vec3, Vec3] = [v(0, 21.6, 27.4), v(12, 20.8, 28), v(12.6, 22.2, 38), v(0, 23.2, 37.6)];
  b.plate(bridge, 1.5, lit, hullDeep, low);
  patch(b, bridge, [0, 0.24, 1, 0.5], rose, 0.18);
  for (let i = 0; i < 4; i++) patch(b, bridge, [0.06 + i * 0.14, 0.62, 0.11 + i * 0.14, 0.92], low, 0.2);
  frame(b, [bridge[0], bridge[1], bridge[2], bridge[3]], 0.4, chalk);
  b.lamp(11, 21, 38.4, 2.4, 0.8, 0.8, 0xff3a2a);
  b.boxes(0, 6, 34.6, 6, 5, 1, metalDark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const AJOLOTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
