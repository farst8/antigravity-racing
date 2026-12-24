import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -9, y: 5.6, z: 42, radius: 4.8 },
  { x: 9, y: 5.6, z: 42, radius: 4.8 },
];

/** Azul celeste con la proa y el lomo en añil. */
const PAINT: Paint = { hull: 0x4a86cc, hullDeep: 0x2a34a8, hullLight: 0xe2eaf6, accent: 0x9a86a4 };

/**
 * Narval: casco panzudo de barco con el morro cortado a cincel, una cabina tendida sobre la proa, el lomo en caja y dos derivas
 * finas que se abren hacia atrás como colmillos.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.18), dusk = shade(hull, 0.8), indigo = hullDeep, low = shade(hullDeep, 0.5), wear = shade(hullLight, 0.86);

  // Casco: techo, hombro, costado curvo y panza. Las dos primeras franjas de proa van en añil.
  const body = [
    [v(5, 7.6, -40.4), v(5.4, 7.2, -40), v(6, 2, -43), v(5.6, -2.6, -45), v(0, -2.8, -46)],
    [v(5.6, 10.4, -32), v(9.6, 7.8, -32), v(14.4, 3, -33), v(14, -3, -33), v(0, -3.4, -34)],
    [v(6.4, 14, -20), v(13.4, 10.4, -21), v(21.4, 4.6, -22), v(20.4, -3.6, -22), v(0, -4, -22)],
    [v(8, 16, -6), v(16.4, 12.4, -6), v(25.6, 5.6, -6), v(24, -3.6, -6), v(0, -4, -6)],
    [v(8.8, 15.8, 12), v(17.6, 12.8, 12), v(26.6, 6, 12), v(25, -3, 12), v(0, -3.6, 12)],
    [v(9, 14, 30), v(16.8, 11.6, 28), v(24.8, 5.8, 26), v(23.6, -2, 26), v(0, -2.8, 28)],
  ];
  skin(b, body, (i, k) => (k === 3 ? low : i === 0 ? (k === 0 ? hull : indigo) : i === 1 ? (k === 0 ? lit : indigo) : k === 0 ? lit : k === 1 ? (i % 2 ? hull : lit) : i === 4 ? dusk : shade(hull, 0.9)));
  // Banda de añil en diagonal, detrás de otra celeste.
  const bow: Panel = [body[1][1], body[2][1], body[2][2], body[1][2]], cheek: Panel = [body[2][1], body[3][1], body[3][2], body[2][2]];
  b.both(between(bow[0], bow[1], 0.34), between(bow[0], bow[1], 0.72), bow[2], between(bow[3], bow[2], 0.5), hull);
  b.both(cheek[0], between(cheek[0], cheek[1], 0.16), between(cheek[3], cheek[2], 0.5), cheek[3], indigo);
  frame(b, body.map((r) => r[2]), 0.4, wear);
  frame(b, body.slice(1).map((r) => r[1]), 0.3, dusk);
  frame(b, [body[3][0], body[3][1], body[3][2]], 0.3, dusk);
  frame(b, [body[4][0], body[4][1], body[4][2]], 0.3, dusk);
  // Hueco alargado en el costado.
  const flank: Panel = [body[3][1], body[5][1], body[5][2], body[3][2]];
  patch(b, flank, [0.3, 0.5, 0.86, 0.86], dusk, 0.5);
  patch(b, flank, [0.62, 0.54, 0.84, 0.82], shade(hull, 0.42), 0.6);
  patch(b, flank, [0.79, 0.54, 0.84, 0.82], dark, 0.7);

  // Cincel del morro.
  const chisel: Panel = [v(0, 7.8, -40.6), v(5, 7.6, -40.4), v(5.6, -2.6, -45), v(0, -2.8, -46)];
  b.both(...chisel, dusk);
  mark(b, '18', [v(-5, 7.6, -40.5), v(5, 7.6, -40.5), v(5.6, -2.6, -45.4), v(-5.6, -2.6, -45.4)], [0.5, 0.62], v(-1, 0, 0), 0.95, hullLight, [1]);
  for (const u of [0.24, 0.62]) patch(b, chisel, [u, 0.04, u + 0.16, 0.2], shade(hull, 0.44), 0.2);
  frame(b, [chisel[1], chisel[2]], 0.4, wear);

  // Cabina: tres cristales por lado.
  const GLASS = accent, SOOT = 0x3a2028;
  const sill = [v(4.8, 8, -40), v(6.4, 13, -22), v(7, 15.4, -11)], eave = [v(3.4, 9, -40), v(4.4, 17.4, -23), v(5, 20.4, -11)], ridge = [v(0, 9.2, -40.2), v(0, 18.2, -23), v(0, 21.4, -11)];
  for (let i = 0; i < 2; i++) {
    b.both(ridge[i], ridge[i + 1], eave[i + 1], eave[i], shade(GLASS, i ? 1.02 : 1.24));
    b.both(eave[i], eave[i + 1], sill[i + 1], sill[i], shade(i ? 0xb4ac98 : GLASS, i ? 1 : 0.8));
  }
  patch(b, [ridge[0], ridge[1], eave[1], eave[0]], [0.5, 0.1, 0.86, 0.9], shade(GLASS, 0.72), 0.12);
  frame(b, [ridge[0], eave[0], sill[0], sill[1], sill[2]], 0.44, SOOT);

  // Lomo en caja: toma de aire, dorsal, respiradero redondo y malla.
  const box = [
    [v(0, 23, -11), v(5.4, 21.8, -11), v(8.4, 15.4, -9)],
    [v(0, 23.6, 6), v(6.4, 21.8, 6), v(9.4, 15.8, 6)],
    [v(0, 21.4, 21), v(6.6, 19.4, 21), v(9.6, 15, 21)],
    [v(0, 17.6, 33), v(6.2, 16, 33), v(9, 13.6, 31)],
  ];
  skin(b, box, (i, k) => (k ? (i === 1 ? shade(indigo, 0.86) : indigo) : shade(indigo, i === 1 ? 1.3 : 1.16)));
  const mouth: Panel = [v(0, 23, -11.2), v(5.4, 21.8, -11.2), v(7, 16, -10.8), v(0, 21, -11.2)];
  b.both(...mouth, dark);
  for (let i = 0; i < 4; i++) b.beam(v(0, 22.2 - i * 0.5, -11.6), v(5.8 + i * 0.3, 20.6 - i * 1.3, -11.5), 0.5, 0.34, i % 2 ? metalDark : shade(metalDark, 1.4));
  mark(b, '18', [box[0][1], box[1][1], box[1][2], box[0][2]], [0.38, 0.5], v(0, 0, -1), 1.2, hullLight);
  vent(b, [box[1][1], box[2][1], box[2][2], box[1][2]], [0.34, 0.44], 1.3);
  slats(b, [box[2][0], box[3][0], box[3][1], box[2][1]], [0.1, 0.2, 0.66, 0.84], 6);
  frame(b, box.map((r) => r[1]), 0.34, wear);
  frame(b, [box[1][0], box[1][1], box[1][2]], 0.26, low);
  seam(b, [box[3][2], body[5][0], body[5][1], v(17.4, 12.2, 20)], [0.2, 0.2, 0.8, 0.8], 0.3, dusk);
  b.both(body[4][0], box[2][2], box[3][2], body[5][0], hull);

  // Derivas en V, con lamas en el borde de salida.
  const fin: Panel = [v(14.6, 11.6, 21), v(28.4, 25, 40), v(29.6, 25.6, 47), v(15.4, 11, 31)], back = fin.map((p, k) => v(p.x + 0.8 - (k % 3 ? 0.5 : 0), p.y - 0.8 + (k % 3 ? 0.5 : 0), p.z)) as unknown as Panel;
  b.both(...fin, shade(indigo, 1.24));
  b.both(...back, indigo);
  for (let k = 0; k < 4; k++) b.both(fin[k], fin[(k + 1) % 4], back[(k + 1) % 4], back[k], shade(indigo, 0.7));
  for (let i = 0; i < 7; i++) patch(b, fin, [0.16 + i * 0.1, 0.6, 0.21 + i * 0.1, 0.94], low, i ? 0.16 : 0.18);
  b.boxes(15, 11.4, 26, 2.4, 2, 9, metalDark, dark);
  b.lamp(29.2, 25.4, 46.8, 0.9, 0.9, 0.9, 0xff3a2a);

  // Popa.
  b.both(box[3][0], box[3][1], v(8, -1, 31), v(0, -2.4, 32), hullDark);
  b.both(box[3][1], box[3][2], body[5][0], v(8, -1, 31), hullDark);
  b.both(body[5][0], body[5][1], body[5][3], body[5][4], hullDark);
  b.both(body[5][1], body[5][2], body[5][3], body[5][3], hullDark);
  b.boxes(0, 6.4, 33, 5, 9, 2, metalDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 3.4 + i * 2, 34.2, 4, 0.9, 0.7, i % 2 ? dark : shade(metalDark, 1.3));

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const NARVAL: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
