import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, rivets, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8, y: 7, z: 47, radius: 4.8 },
  { x: 8, y: 7, z: 47, radius: 4.8 },
];

/** Carbón mate, con el rojo solo en las juntas y en las bocas. */
const PAINT: Paint = { hull: 0x3a3b40, hullDeep: 0x1a1b1f, hullLight: 0xdcdde2, accent: 0xa01c1c };

/**
 * Cuervo: dos picos de acero al final de dos vigas negras, un pasillo de chapa rugosa entre ellas, la cabina verde alta y atrás
 * con dos aletas cortas, y dos módulos anchos a popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.3), dusk = shade(hull, 0.7), pitch = hullDeep, wear = shade(hullLight, 0.76), GRIT = 0x5a5b60, GRIT_LIT = 0x8b8c92, STEEL = 0x8a90a4;

  /** Chapa rugosa: motas claras y oscuras repartidas siempre igual. */
  const grit = (panel: Panel, n: number, m: number, seed: number): void => {
    let s = seed;
    const next = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      const u = (i + 0.1 + next() * 0.5) / n, w = (k + 0.1 + next() * 0.5) / m;
      patch(b, panel, [u, w, u + 0.4 / n, w + 0.34 / m], next() > 0.5 ? GRIT_LIT : 0x2c2d31, 0.16);
    }
  };

  // Vigas: tapa plana, chaflán gastado y costado, con el pico de acero delante.
  const beam = (z: number, k: number): Vec3[] => [v(7 + k, 6.4 + k, z), v(15 + k * 0.6, 6.6 + k, z), v(18.6 + k * 0.4, 2.6 + k * 0.5, z), v(17.4 + k * 0.4, -2.6, z), v(8 + k, -2.6, z)];
  const rail = [beam(-33, 0), beam(-12, 0.8), beam(10, 1.6)];
  skin(b, rail, (i, k) => (k === 3 ? pitch : k === 0 ? (i ? hull : lit) : k === 1 ? (i ? shade(hull, 0.86) : hull) : 0x4c4a48));
  for (let i = 0; i < 2; i++) b.both(rail[i][0], rail[i + 1][0], rail[i + 1][4], rail[i][4], dusk);
  frame(b, rail.map((r) => r[1]), 0.44, wear);
  frame(b, rail.map((r) => r[2]), 0.36, metalDark);
  const beak = v(12.6, -1, -53), collar = beam(-33.4, 0);
  for (let k = 0; k < 4; k++) b.both(collar[k], collar[k + 1], beak, beak, shade(STEEL, [1.3, 1.02, 0.8, 0.5][k]));
  b.both(collar[4], collar[0], beak, beak, shade(STEEL, 0.7));
  for (const t of [0.34, 0.68]) frame(b, [between(collar[0], collar[1], t), beak], 0.2, shade(STEEL, 0.6));
  b.both(between(collar[2], beak, 0.1), between(collar[2], beak, 0.7), between(collar[3], beak, 0.7), between(collar[3], beak, 0.1), 0x8a5a4a);
  frame(b, [...rail[0], rail[0][0]], 0.6, accent);

  // Pasillo central de chapa rugosa.
  const aisle: Panel = [v(0, 2.8, -36), v(0, 5.6, 4), v(8, 5.6, 4), v(7.2, 2.8, -36)];
  b.both(...aisle, GRIT);
  grit(aisle, 12, 3, 77);
  b.both(aisle[0], aisle[3], v(7.4, -2.4, -35), v(0, -2.4, -35), pitch);
  b.both(v(0, -2.4, -35), v(8, -2.6, -33), v(9.6, -2.6, 10), v(0, -3, 10), dark);
  for (const z of [-28, -19]) frame(b, [v(0, 3 + (z + 36) * 0.07, z), v(7.4, 3 + (z + 36) * 0.07, z)], 0.24, dark);

  // Cabina verde, adelantada sobre el pasillo y con cerco rojo.
  const GLASS = 0x74a878;
  const sill = [v(3, 9, -19), v(8.6, 11, -3), v(6.4, 17, 9)], brow = [v(1.6, 9.8, -19), v(5, 17.6, -3), v(4.2, 20.8, 9)], ridge = [v(0, 10, -19.2), v(0, 18.6, -3), v(0, 21.6, 9)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], brow[i + 1], brow[i], shade(GLASS, i ? 0.96 : 1.2));
    b.both(brow[i], brow[i + 1], sill[i + 1], sill[i], shade(GLASS, i ? 0.82 : 1.04));
  }
  patch(b, [ridge[0], ridge[1], brow[1], brow[0]], [0.42, 0, 0.8, 0.9], shade(GLASS, 1.4), 0.12);
  patch(b, [brow[0], brow[1], sill[1], sill[0]], [0.3, 0.2, 0.7, 0.8], shade(GLASS, 0.74), 0.12);
  frame(b, [ridge[0], sill[0], sill[1], sill[2], brow[2], ridge[2]], 0.7, accent);
  b.both(v(0, 9.2, -19), sill[0], v(4, 4.8, -8), v(0, 4.8, -8), pitch);
  b.both(sill[0], sill[1], v(9.4, 5.6, 2), v(4, 4.8, -8), dusk);
  slats(b, [v(4.6, 6.4, -7), v(9, 9.6, -2), v(9.4, 5.8, 0), v(4.6, 5, -7)], [0.3, 0.1, 1, 0.94], 4, true, accent);

  // Lomo: tejado que baja hacia la popa, con el dorsal en el faldón.
  const back = [
    [v(0, 21.8, 9), v(4.6, 21, 9), v(11, 8.4, 2)],
    [v(0, 22.4, 18), v(5.4, 21.4, 18), v(12, 9.4, 16)],
    [v(0, 18.6, 43), v(5.4, 17.4, 43), v(10.2, 8.44, 43)],
  ];
  skin(b, back, (i, k) => (k ? (i ? hull : dusk) : i ? hull : lit));
  frame(b, back.map((r) => r[1]), 0.36, wear);
  frame(b, back[1], 0.3, metalDark);
  mark(b, '93', [back[1][1], back[2][1], back[2][2], back[1][2]], [0.26, 0.27], v(0, 0, -1), 0.98, hullLight);
  for (let i = 0; i < 5; i++) patch(b, [back[1][0], back[2][0], back[2][1], back[1][1]], [0.3 + i * 0.12, 0.1, 0.36 + i * 0.12, 0.84], dark, 0.2);
  // Aletas cortas a los lados del lomo.
  const fin = [v(8.4, 14.6, 14), v(20.4, 17.6, 24), v(20.4, 17.6, 34), v(8.4, 13.4, 36)] as const;
  b.plate(fin, 1.2, hull, pitch, dusk);
  frame(b, [fin[0], fin[1], fin[2]], 0.4, wear);
  frame(b, [between(fin[0], fin[3], 0.5), between(fin[1], fin[2], 0.5)], 0.26, pitch);
  b.lamp(20.2, 17, 34.4, 1.4, 0.7, 0.6, 0xff3a2a);

  // Módulos de popa: boca roja, tapa y costado de chapa rugosa entre marcos lisos.
  const mod = [
    [v(9.6, 7.4, 9), v(20, 8, 9), v(28, 1.4, 12), v(25.4, -3, 13), v(10, -3, 9)],
    [v(10.6, 9.6, 24), v(20.6, 10, 24), v(29, 3, 25), v(26, -2.8, 25), v(10, -3, 24)],
    [v(10.6, 9, 43), v(19, 9.2, 43), v(26, 3.6, 42), v(23.6, -1.6, 42), v(10, -2, 43)],
  ];
  skin(b, mod, (_, k) => [hull, hull, dusk, pitch][k]);
  const mouth: Panel = [mod[0][0], mod[0][1], mod[0][3], mod[0][4]];
  b.both(...mouth, dark);
  b.both(mod[0][1], mod[0][2], mod[0][3], mod[0][3], dark);
  slats(b, mouth, [0.5, 0.06, 0.98, 0.94], 5, true, accent);
  for (let i = 0; i < 4; i++) b.beam(v(20.6 + i * 0.6, 5.8 - i * 2, 9.4 + i * 0.6), v(26.2 - i * 0.2, 1.6 - i * 1.3, 11.6), 0.5, 0.5, accent);
  frame(b, [mod[0][0], mod[0][1], mod[0][2], mod[0][3]], 0.5, wear);
  for (let i = 0; i < 2; i++) {
    const lid: Panel = [mod[i][0], mod[i + 1][0], mod[i + 1][1], mod[i][1]], wall: Panel = [mod[i][1], mod[i + 1][1], mod[i + 1][2], mod[i][2]];
    for (const [panel, tone, seed] of [[lid, GRIT, 11 + i], [wall, 0x74757b, 31 + i]] as const) {
      const area = [onPanel(panel, 0.06, 0.14, 0.1), onPanel(panel, 0.94, 0.14, 0.1), onPanel(panel, 0.94, 0.88, 0.1), onPanel(panel, 0.06, 0.88, 0.1)] as unknown as Panel;
      b.both(...area, tone);
      grit(area, 6, 4, seed * 97);
      rivets(b, panel, 4, 0, 0.08, GRIT_LIT, 0.5);
    }
  }
  frame(b, mod.map((r) => r[1]), 0.4, wear);
  frame(b, mod.map((r) => r[2]), 0.44, wear);

  // Popa.
  b.both(back[2][0], back[2][1], v(9, -1.6, 43), v(0, -2, 43), hullDark);
  b.both(back[2][1], back[2][2], mod[2][4], v(9, -1.6, 43), hullDark);
  b.both(mod[2][0], mod[2][1], mod[2][3], mod[2][4], hullDark);
  b.both(mod[2][1], mod[2][2], mod[2][3], mod[2][3], hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 11.4 + i * 1.5, 43.6, 8 - i * 1.4, 0.6, 0.8, i % 2 ? accent : dark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CUERVO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
