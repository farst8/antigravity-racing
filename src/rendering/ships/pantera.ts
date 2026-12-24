import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { bolt, slats } from './decals';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -7.4, y: 7.4, z: 45, radius: 5 },
  { x: 7.4, y: 7.4, z: 45, radius: 5 },
];

/** Azul casi negro con cuatro rayos amarillos. */
const PAINT: Paint = { hull: 0x1c3452, hullDeep: 0x0c1828, hullLight: 0xdfe6ee, accent: 0xf2ea12 };

/**
 * Pantera: cuatro garras en las esquinas. Dos planchas anchas a proa, dos motores bajos a popa, la cabina tostada en el centro
 * y dos orejas altas que cierran el lomo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.3), dusk = shade(hull, 0.76), low = shade(hullDeep, 0.76), wear = shade(hullLight, 0.76);

  // Capó central con dorsal y una toma hundida.
  const hood = [
    [v(0, 3, -44), v(8, 2.4, -43.6), v(8.6, -2.6, -43), v(0, -2.8, -43)],
    [v(0, 7.6, -26), v(8, 7, -26), v(9, -3, -26), v(0, -3.2, -26)],
    [v(0, 11.2, -8), v(8.6, 10.6, -8), v(10, -3, -8), v(0, -3.4, -8)],
  ];
  skin(b, hood, (i, k) => (k === 2 ? low : k ? dusk : i ? hull : lit));
  b.both(hood[0][0], hood[0][1], hood[0][2], hood[0][3], hullDeep);
  mark(b, '42', [v(-7.8, 5.6, -33), v(7.8, 5.6, -33), v(7.8, 3.1, -43), v(-7.8, 3.1, -43)], [0.5, 0.5], v(-1, 0, 0), 1.75, hullLight, [1]);
  const lid: Panel = [hood[1][0], hood[2][0], hood[2][1], hood[1][1]];
  patch(b, lid, [0.06, 0, 0.62, 0.56], shade(hull, 0.5), 0.16);
  patch(b, lid, [0.4, 0, 0.62, 0.52], dark, 0.22);
  frame(b, hood.map((r) => r[1]), 0.4, wear);

  // Garras de proa: planchas que nacen junto al morro y se abren hacia atrás.
  const claw = [v(8, 2.6, -43.4), v(23, 1.8, -30), v(29.6, 5, -13), v(24.6, 6.6, -9.4), v(9, 9.6, -10)] as const;
  b.both(claw[0], claw[1], claw[2], claw[3], hull);
  b.both(claw[0], claw[3], claw[4], claw[4], shade(hull, 1.12));
  const sole = claw.map((p) => v(p.x * 0.97, -2.8, p.z + 0.4));
  b.both(claw[0], claw[1], sole[1], sole[0], dusk);
  b.both(claw[1], claw[2], sole[2], sole[1], dusk);
  b.both(claw[2], claw[3], sole[3], sole[2], hullDeep);
  b.both(claw[3], claw[4], sole[4], sole[3], hullDeep);
  b.both(sole[0], sole[1], sole[2], sole[3], low);
  b.both(sole[0], sole[3], sole[4], sole[4], low);
  frame(b, [claw[0], claw[1], claw[2], claw[3], claw[4]], 0.44, wear);
  bolt(b, [claw[0], claw[4], claw[3], claw[0]], [0.06, 0.62], [0.95, 0.6], 8, 0.34, 0.1, accent);

  // Hueco entre garras: largueros de metal.
  for (const x of [13.6, 19]) b.beam(v(x, 3, -10), v(x - 0.6, 3.4, 10), 3.4, 3.6, metalDark, metal);
  b.beam(v(12, 6.6, -9), v(12, 7.4, 8), 2, 1.2, metal, 0xd6dce6);

  // Cabina: cristal tostado, ancho y casi plano.
  const GLASS = 0xb08a80, SOOT = 0x10161e;
  const sill = [v(8.4, 11.2, -8), v(10.4, 13.6, 10)], eave = [v(7.2, 12, -8), v(7.8, 17.4, 9)], ridge = [v(0, 12.8, -8.4), v(0, 18.4, 8)];
  b.both(ridge[0], ridge[1], eave[1], eave[0], GLASS);
  b.both(eave[0], eave[1], sill[1], sill[0], shade(GLASS, 0.72));
  const pane: Panel = [ridge[0], ridge[1], eave[1], eave[0]];
  patch(b, pane, [0.2, 0.1, 0.5, 0.9], shade(GLASS, 1.22), 0.12);
  patch(b, pane, [0.62, 0.2, 0.9, 0.6], shade(GLASS, 0.76), 0.12);
  frame(b, [ridge[0], eave[0], sill[0], sill[1], eave[1], ridge[1]], 0.5, SOOT);
  b.both(hood[2][1], sill[0], sill[1], v(11, 3, 10), dusk);
  b.both(hood[2][1], v(11, 3, 10), v(11, -3, 10), hood[2][2], hullDeep);

  // Lomo: cubierta con toma y rejilla, faldones y panza.
  const back = [
    [v(0, 19, 8), v(7.4, 18, 8), v(12.4, 8, 9), v(12, -3, 9), v(0, -3.4, 9)],
    [v(0, 20, 22), v(8, 18.8, 22), v(13.4, 8.4, 22), v(12, -2.8, 22), v(0, -3.2, 22)],
    [v(0, 17.6, 40), v(8, 16.4, 40), v(13, 7.6, 40), v(11, -1.6, 40), v(0, -2, 40)],
  ];
  skin(b, back, (i, k) => (k === 3 ? low : k === 2 ? hullDeep : k ? dusk : i ? hull : lit));
  const deck: Panel = [back[0][0], back[1][0], back[1][1], back[0][1]], stern: Panel = [back[1][0], back[2][0], back[2][1], back[1][1]];
  slats(b, deck, [0.1, 0, 0.22, 0.62], 2, false, metalDark);
  seam(b, deck, [0.3, 0.1, 0.96, 0.86], 0.26, hullDeep);
  slats(b, stern, [0.2, 0, 0.66, 0.66], 5, false, 0x2a3a4c);
  frame(b, back.map((r) => r[1]), 0.36, wear);

  // Orejas: cuñas que suben hacia la popa entre el lomo y los motores.
  const ear = { low: v(9.4, 14, 13), high: v(15.6, 23.6, 43), foot: v(16.4, 6.6, 13), heel: v(17.6, 7, 42), inner: v(9, 15.6, 41) };
  b.both(ear.low, ear.high, ear.heel, ear.foot, hull);
  b.both(ear.low, ear.inner, ear.high, ear.high, dusk);
  b.both(ear.high, ear.inner, v(12.6, 6.6, 42), ear.heel, hullDeep);
  frame(b, [ear.low, ear.high, ear.heel], 0.44, wear);
  b.lamp(15.4, 22.6, 43.4, 1, 1.6, 0.6, 0xff3a2a);

  // Garras de popa: motores bajos con boca de láminas y otro rayo en la tapa.
  const paw = [
    [v(12.6, 7.4, 9), v(28.6, 5.4, 6), v(29.4, -2.8, 6), v(12.6, -3, 9)],
    [v(12.8, 8.4, 30), v(28.4, 6.2, 26), v(29, -2.2, 26), v(12.6, -2.4, 30)],
    [v(12.6, 7, 42), v(22, 5.6, 40), v(22.4, -1.2, 40), v(12.4, -1.4, 42)],
  ];
  skin(b, paw, (i, k) => (k === 2 ? low : k ? (i ? hullDeep : dusk) : i ? dusk : hull));
  b.both(...(paw[0] as unknown as Panel), dark);
  slats(b, paw[0] as unknown as Panel, [0.06, 0.08, 0.96, 0.92], 6, true, 0x3c4450);
  b.both(...(paw[2] as unknown as Panel), hullDark);
  frame(b, [paw[0][0], paw[0][1], paw[1][1], paw[2][1]], 0.44, wear);
  frame(b, [paw[0][1], paw[0][2]], 0.44, wear);
  bolt(b, [paw[0][0], paw[1][0], paw[1][1], paw[0][1]], [0.04, 0.66], [0.94, 0.56], 5, 0.2, 0.08, accent);

  // Popa.
  b.both(back[2][0], back[2][1], back[2][3], back[2][4], hullDark);
  b.both(back[2][1], back[2][2], back[2][3], back[2][3], hullDark);
  b.boxes(0, 7.4, 40.8, 3, 10, 1.4, metalDark);
  for (let i = 0; i < 3; i++) b.boxes(0, 13 + i * 1.3, 40.6, 9 - i * 1.6, 0.5, 0.8, i % 2 ? metalDark : dark);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const PANTERA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
