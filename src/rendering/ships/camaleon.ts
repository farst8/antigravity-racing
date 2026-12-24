import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { blotches, slats } from './decals';
import type { Panel } from './parts';
import { drumNozzle, frame, mark, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8, y: 5.4, z: 47, radius: 4.8 },
  { x: 8, y: 5.4, z: 47, radius: 4.8 },
];

/** Camuflaje de bosque; el bloque motor y las aletas, en verde botella. */
const PAINT: Paint = { hull: 0x7d8540, hullDeep: 0x10463c, hullLight: 0xe8ead8, accent: 0x5a3c1e };

/**
 * Camaleón: blindado bajo y muy ancho, con la rejilla del radiador por morro, una cabina de invernadero y, detrás, el bloque
 * motor entre dos aletas rematadas por una barra.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const bottle = hullDeep, bottleLit = shade(hullDeep, 1.5), moss = shade(hull, 0.52), sand = shade(hull, 1.26), low = shade(hull, 0.34);
  const CAMO = [moss, accent, sand, moss, shade(accent, 1.2)];

  // Casco: cubierta, hombro, borda y panza.
  const body = [
    [v(5.6, 7, -30), v(8, 5.8, -31.4), v(17.6, -1, -36), v(18.4, -3.4, -36), v(0, -3.4, -40)],
    [v(8.4, 10, -14), v(15.6, 9, -16), v(27, 1.4, -20), v(28, -3.6, -20), v(0, -3.8, -20)],
    [v(8.8, 11.2, 6), v(19, 10.4, 4), v(28.6, 3, 2), v(29.4, -3.4, 2), v(0, -3.8, 2)],
    [v(8.8, 11.2, 26), v(18.6, 10, 26), v(27, 3.8, 26), v(27.4, -2.8, 26), v(0, -3.4, 26)],
    [v(8, 9.4, 43), v(15, 8, 43), v(19.6, 3.6, 42), v(20, -1.6, 42), v(0, -2.4, 43)],
  ];
  skin(b, body, (i, k) => (k === 3 ? low : k === 2 ? shade(hull, 0.72) : k === 1 ? (i === 1 ? shade(hull, 1.08) : hull) : shade(hull, i % 2 ? 1.06 : 0.94)));
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
    if (k === 2 && i === 0) continue;
    blotches(b, [body[i][k], body[i + 1][k], body[i + 1][k + 1], body[i][k + 1]], k === 1 ? 6 : k ? 5 : 3, 71 + i * 13 + k * 101, k === 1 ? 4 : 2.8, CAMO);
  }
  frame(b, body.map((r) => r[2]), 0.44, sand);
  frame(b, [body[1][1], body[1][2], body[1][3]], 0.4, moss);
  // Escotillas de proa con marco.
  const bow: Panel = [body[0][1], body[1][1], body[1][2], body[0][2]], mid: Panel = [body[1][1], body[2][1], body[2][2], body[1][2]];
  seam(b, bow, [0.1, 0.12, 0.92, 0.88], 0.6, moss);
  seam(b, mid, [0.06, 0.12, 0.62, 0.88], 0.6, moss);
  seam(b, bow, [0.14, 0.2, 0.88, 0.8], 0.3, sand);
  mark(b, '95', [body[2][1], body[3][1], body[3][2], body[2][2]], [0.62, 0.5], v(0, 0, -1), 1.6, hullLight);

  // Morro: rejilla inclinada entre montantes de verde botella.
  const face: Panel = [v(0, 7.6, -30), v(5.8, 7.2, -30), v(8.8, -2.6, -44), v(0, -2.6, -45)];
  b.both(...face, bottle);
  slats(b, face, [0, 0.1, 0.84, 0.9], 3, false, 0x8b9094);
  frame(b, [face[1], face[2]], 1, bottleLit);
  b.both(face[1], body[0][1], v(9.6, -3.2, -43.4), face[2], bottle);
  b.both(body[0][1], body[0][2], v(9.6, -3.2, -43.4), v(9.6, -3.2, -43.4), shade(hull, 0.82));
  b.both(body[0][2], body[0][3], v(9.6, -3.4, -43.4), v(9.6, -3.2, -43.4), low);
  b.both(face[3], face[2], v(9.6, -3.4, -43.4), body[0][4], low);
  b.both(v(9.6, -3.4, -43.4), body[0][3], body[0][4], body[0][4], low);
  blotches(b, [body[0][1], body[0][2], v(9.6, -3.2, -43.4), v(9.2, 0, -39)], 3, 977, 2.4, CAMO);

  // Cabina de invernadero: marco remachado y cristal malva.
  const GLASS = 0xa886b0, STEEL = 0x8d9490;
  const sill = [v(5.6, 7.8, -29.6), v(8.6, 11.2, -8), v(8.8, 12, 7)], eave = [v(4.6, 14.8, -19), v(5.2, 16, -6), v(5.2, 15.8, 6)], crown = [v(0, 8, -30), v(0, 15.4, -19.4), v(0, 16.6, -6), v(0, 16.4, 6)];
  b.both(crown[0], sill[0], eave[0], crown[1], shade(GLASS, 0.84));
  b.both(crown[1], eave[0], eave[1], crown[2], shade(GLASS, 1.12));
  b.both(crown[2], eave[1], eave[2], crown[3], GLASS);
  b.both(sill[0], sill[1], eave[1], eave[0], shade(GLASS, 0.94));
  b.both(sill[1], sill[2], eave[2], eave[1], shade(GLASS, 0.78));
  patch(b, [sill[0], sill[1], eave[1], eave[0]], [0.4, 0.2, 0.86, 0.7], shade(GLASS, 0.72), 0.12);
  patch(b, [crown[1], eave[0], eave[1], crown[2]], [0.1, 0.2, 0.84, 0.5], shade(GLASS, 1.3), 0.12);
  frame(b, [crown[0], sill[0], sill[1], sill[2], eave[2], crown[3]], 0.6, STEEL);
  frame(b, [sill[0], eave[0], eave[1], eave[2]], 0.5, STEEL);
  frame(b, [crown[1], eave[0]], 0.5, STEEL);

  // Bloque motor con dos filas de branquias.
  const block = [[v(0, 17.6, 7), v(5.6, 17.4, 7), v(8.6, 11, 7)], [v(0, 18.4, 26), v(6.2, 18, 26), v(8.8, 11, 26)], [v(0, 17, 44), v(5.8, 16.6, 44), v(8, 9, 44)]];
  skin(b, block, (i, k) => (k ? bottle : i ? shade(bottle, 1.2) : bottleLit));
  b.both(block[0][0], block[0][1], block[0][2], v(0, 11, 7), shade(bottle, 0.6));
  const lid: Panel = [block[1][0], block[2][0], block[2][1], block[1][1]];
  for (let i = 0; i < 7; i++) patch(b, lid, [0.12 + i * 0.11, 0.18, 0.18 + i * 0.11, 0.84], dark, 0.22);
  frame(b, block.map((r) => r[1]), 0.4, bottleLit);
  for (const z of [16, 30]) frame(b, [v(0, 18.3, z), v(6.1, 18, z), v(8.8, 11.2, z)], 0.36, shade(bottle, 0.6));

  // Aletas: dos paños que suben desde el bloque hasta una barra en punta.
  for (const [z, deep] of [[10, 9.6], [21.4, 13]] as const) {
    const fin = [v(8, 12.6, z), v(18.4, 18.8, z - 3), v(18.8, 18.4, z - 3 + deep), v(8, 12.4, z + deep)] as const;
    b.plate(fin, 0.7, bottleLit, bottle, shade(bottle, 0.7));
    seam(b, fin, [0.14, 0.14, 0.86, 0.86], 0.3, bottle);
  }
  b.beam(v(18.8, 19.2, 0), v(19.4, 18.4, 38), 1.3, 1.3, bottle, bottleLit);
  b.beam(v(18.7, 19.3, -5), v(18.8, 19.2, 0), 0.6, 0.6, metalDark);
  b.beam(v(19.4, 18.4, 38), v(19.5, 18.3, 42), 0.6, 0.6, metalDark);
  b.lamp(19.5, 18.3, 42.4, 0.9, 0.9, 0.7, 0xff3a2a);
  b.beam(v(12, 11.6, -4), v(12, 21.4, 0), 0.4, 0.4, metal, metal, false);

  // Popa.
  b.both(block[2][0], block[2][1], block[2][2], v(0, 9, 44), hullDark);
  b.both(v(0, 9.6, 43), body[4][0], body[4][3], body[4][4], hullDark);
  b.both(body[4][0], body[4][1], body[4][2], body[4][3], hullDark);
  const gate: Panel = [v(0, 16, 44.4), v(5, 15.6, 44.4), v(6.4, 10, 44.4), v(0, 10, 44.4)];
  rivets(b, gate, 4, 1, 0.12, metalDark, 0.6);
  b.boxes(0, 4, 43.8, 4, 8, 1, metalDark);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CAMALEON: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
