import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import type { Panel } from './parts';
import { between, blend, drumNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6.6, y: 8.4, z: 48, radius: 4.4 },
  { x: 6.6, y: 8.4, z: 48, radius: 4.4 },
];

/** Rojo vivo que se quema en naranja y amarillo hacia el pico. */
const PAINT: Paint = { hull: 0xc20d12, hullDeep: 0x5e060a, hullLight: 0xf4dedc, accent: 0xc8b414 };

/**
 * Gallo: deportivo largo y bajo. Morro ancho en cuña, un parabrisas enorme que ocupa toda la manga, toma de aire en el techo y
 * dos aletas afiladas en las esquinas de popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.24), dusk = shade(hull, 0.76), low = shade(hullDeep, 0.6), wear = shade(hullLight, 0.86);

  // Casco: capó, hombro, costado y panza. De proa a popa el amarillo pasa a naranja y a rojo.
  const body = [
    [v(0, 1, -47), v(8, 0.8, -46), v(12.6, -0.2, -43), v(11.6, -2.8, -42), v(0, -3, -44)],
    [v(0, 3.4, -40), v(8.6, 3.2, -39.4), v(17.4, 1.2, -36), v(16.6, -3, -36), v(0, -3.2, -38)],
    [v(0, 5.8, -31), v(9.6, 5.6, -30.6), v(20.6, 2.6, -28), v(19.6, -3.2, -28), v(0, -3.4, -30)],
    [v(0, 8.4, -21), v(11.4, 8, -20), v(22.6, 4, -18), v(21.4, -3.4, -18), v(0, -3.6, -20)],
    [v(0, 10, -8), v(15, 9.6, -6), v(23.4, 5, -4), v(22, -3.4, -4), v(0, -3.6, -4)],
    [v(0, 13, 12), v(16, 11.4, 12), v(23.4, 5.6, 12), v(22, -3, 12), v(0, -3.4, 12)],
    [v(0, 14, 30), v(15.6, 12, 30), v(21.8, 6.4, 30), v(20.4, -2.2, 30), v(0, -2.8, 30)],
    [v(0, 12.4, 43), v(13.6, 11, 43), v(18.4, 6.6, 42), v(17, -1, 42), v(0, -1.6, 43)],
  ];
  const heat = [1, 0.86, 0.5, 0.16, 0, 0, 0];
  skin(b, body, (i, k) => (k === 3 ? low : blend(k === 0 ? (i % 2 ? lit : hull) : k === 1 ? (i % 2 ? hull : shade(hull, 1.12)) : dusk, k === 2 ? shade(accent, 0.72) : accent, heat[i])));
  const hood: Panel = [v(-8, 5, -33), v(8, 5, -33), v(7.4, 2, -44), v(-7.4, 2, -44)];
  mark(b, '55', hood, [0.5, 0.46], v(-1, 0, 0), 1.6, hullLight, [1]);
  frame(b, body.slice(0, 5).map((r) => r[1]), 0.26, blend(hullDeep, accent, 0.3));
  frame(b, body.map((r) => r[2]), 0.4, wear);
  // Faros, toma hundida del capó y juntas del costado.
  const lamp: Panel = [body[0][0], body[0][1], body[0][3], body[0][4]];
  b.both(...lamp, shade(accent, 0.44));
  b.both(body[0][1], body[0][2], body[0][3], body[0][3], shade(accent, 0.4));
  patch(b, lamp, [0.46, 0.2, 0.96, 0.66], 0xf6f2dc, 0.2);
  const bonnet: Panel = [body[2][0], body[3][0], body[3][1], body[2][1]];
  patch(b, bonnet, [0.1, 0, 0.84, 0.5], blend(hullDeep, accent, 0.2), 0.16);
  patch(b, bonnet, [0.52, 0, 0.84, 0.46], dark, 0.22);
  frame(b, [body[4][1], body[4][2], body[4][3]], 0.26, hullDeep);
  mark(b, '55', [body[4][2], body[6][2], body[6][3], body[4][3]], [0.42, 0.46], v(0, 0, -1), 1.35, hullLight);
  patch(b, [body[4][2], body[7][2], body[7][3], body[4][3]], [0, 0.8, 1, 0.86], hullDeep, 0.2);

  // Parabrisas: plancha ancha y casi plana con las esquinas de atrás más abiertas.
  const GLASS = 0xb08a92, SOOT = 0x140c10;
  const base = [v(0, 9.4, -19), v(11.6, 9, -18), v(17, 10.6, 2)], top = [v(0, 17.4, 0), v(10.4, 16.8, 0.6), v(16.6, 13, 4)];
  b.both(base[0], base[1], top[1], top[0], GLASS);
  b.both(base[1], base[2], top[2], top[1], shade(GLASS, 0.78));
  const screen: Panel = [base[0], base[1], top[1], top[0]];
  patch(b, screen, [0.3, 0.1, 0.72, 0.9], shade(GLASS, 1.2), 0.12);
  patch(b, screen, [0, 0.5, 0.3, 0.86], shade(GLASS, 0.7), 0.12);
  frame(b, [base[0], base[1], base[2], top[2], top[1], top[0]], 0.5, SOOT);

  // Techo y cubierta de popa, con dos filas de branquias.
  const roof = [
    [v(0, 17.8, 1), v(10.6, 17, 1), v(15.6, 12.6, 4)],
    [v(0, 18.4, 14), v(10.4, 17.4, 14), v(15.4, 12.2, 14)],
    [v(0, 16.6, 26), v(10, 15.8, 26), v(14.8, 12.6, 26)],
    [v(0, 14, 43), v(9.4, 13.2, 43), v(13.4, 11.2, 43)],
  ];
  skin(b, roof, (i, k) => (k ? dusk : i % 2 ? hull : lit));
  frame(b, roof.map((r) => r[1]), 0.3, wear);
  const stern: Panel = [roof[2][0], roof[3][0], roof[3][1], roof[2][1]];
  for (let i = 0; i < 9; i++) patch(b, stern, [0.06 + i * 0.1, 0.14, 0.11 + i * 0.1, 0.86], dark, 0.22);
  // Toma del techo: gota con la boca delante y la cola que se afila.
  const scoop = [
    [v(0, 22.6, 4), v(3.6, 22, 4), v(5.6, 17.6, 3)],
    [v(0, 23, 12), v(4, 22, 12), v(6.4, 17.6, 12)],
    [v(0, 17, 28), v(1.4, 16.6, 28), v(3, 15.8, 28)],
  ];
  skin(b, scoop, (i, k) => (k ? (i ? hull : dusk) : lit));
  const mouth: Panel = [scoop[0][0], scoop[0][1], scoop[0][2], v(0, 17.8, 3)];
  b.both(...mouth, dark);
  slats(b, mouth, [0, 0.12, 0.9, 0.9], 5, true, 0x474a52);
  frame(b, [scoop[0][0], scoop[0][1], scoop[0][2]], 0.4, wear);
  seam(b, [roof[0][0], roof[1][0], roof[1][1], roof[0][1]], [0.2, 0.62, 0.86, 0.94], 0.26, hullDeep);

  // Cajas con el nombre a cada lado, con su boca.
  const box = [[v(14.6, 14, 6), v(19.6, 12.8, 6), v(21.6, 7, 6)], [v(14.6, 14.6, 25), v(19.4, 13.6, 25), v(21.2, 8, 25)]];
  skin(b, box, (_, k) => (k ? shade(hull, 1.5) : lit));
  const door: Panel = [box[0][1], box[1][1], box[1][2], box[0][2]];
  mark(b, 'ROOSTER', door, [0.52, 0.5], v(0, 0, -1), 0.74, hullLight);
  for (const row of box) b.both(row[0], row[1], row[2], v(14.6, 8, row[2].z), row === box[0] ? dark : hullDeep);
  for (let i = 0; i < 4; i++) b.beam(v(14.8, 13 - i * 1.4, 5.7), v(19.9 + i * 0.4, 11.8 - i * 1.3, 5.7), 0.6, 0.4, i % 2 ? metalDark : shade(metalDark, 1.4));
  frame(b, [box[0][2], box[0][1], box[1][1], box[1][2]], 0.36, wear);

  // Aletas en las esquinas de popa.
  const fin: Panel = [v(17.6, 10.6, 22), v(22.6, 18.6, 49), v(20.6, 11, 46), v(18.4, 7.6, 41)];
  b.both(...fin, lit);
  b.both(...(fin.map((p) => v(p.x - 0.9, p.y, p.z)) as unknown as Panel), dusk);
  frame(b, [fin[0], fin[1], fin[2]], 0.44, wear);
  b.lamp(21, 13.4, 47.4, 0.8, 2, 0.6, 0xff3a2a);

  // Popa.
  b.both(roof[3][0], roof[3][1], v(12, 0, 43), v(0, -1.6, 43), hullDark);
  b.both(roof[3][1], roof[3][2], body[7][3], v(12, 0, 43), hullDark);
  b.both(body[7][1], body[7][2], body[7][3], body[7][3], hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 3 + i * 2.6, 43.6, 3.4, 1.2, 0.8, i % 2 ? metalDark : dark);
  frame(b, [between(roof[3][0], roof[3][1], 0), roof[3][1], roof[3][2]], 0.4, wear);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GALLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
