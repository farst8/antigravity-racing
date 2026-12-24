import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, drumNozzle, frame, mark, patch, rivets, seam, shade, skin, tongue } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.4, y: 3.4, z: 45, radius: 4.4 },
  { x: 8.4, y: 3.4, z: 45, radius: 4.4 },
];

/** Azul pálido en los costados, chapa gris remachada y piel de felino en el lomo. */
const PAINT: Paint = { hull: 0x6f8ad6, hullDeep: 0x43549c, hullLight: 0xa9bbf2, accent: 0xe2bd1e };
const PLATE = 0x6e6a6b, PLATE_DARK = 0x4a4748, RIVET = 0x2b2a2c;

/**
 * Ocelote: morro largo de chapa atornillada, lomo atigrado con la cabina incrustada, dos cajones laterales con la boca al frente
 * y un alerón de plancha en flecha sobre la popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const low = shade(hullDeep, 0.72), rust = shade(PLATE, 1.16);

  // Morro: plancha superior en flecha hasta el pelaje y costados verticales.
  const tip = v(0, 0.4, -52), tipSide = v(0.9, 0, -51.6);
  const deckBack = v(0, 4.2, -31), deckEdge = v(9.4, 4, -24), chin = v(11, -1.8, -22);
  const top: Panel = [tip, deckBack, deckEdge, tipSide], cheek: Panel = [tipSide, deckEdge, chin, v(1, -2, -51)];
  b.both(...top, PLATE);
  b.both(...cheek, PLATE_DARK);
  b.both(v(0, -2.2, -51), v(1, -2, -51), chin, v(0, -3, -22), low);
  b.both(tip, tipSide, v(1, -2, -51), v(0, -2.2, -51), rust);
  frame(b, [tip, tipSide, deckEdge, chin], 0.5, metal);
  frame(b, [deckBack, deckEdge], 0.5, metal);
  rivets(b, top, 9, 0, 0.12, RIVET, 0.5);
  rivets(b, cheek, 9, 1, 0.12, RIVET, 0.5);
  seam(b, cheek, [0.24, 0.16, 0.95, 0.86], 0.24, rust);

  // Costado azul: del morro a los cajones, con dorsal y respiradero.
  const flankTop = [deckEdge, v(11.4, 6, -8), v(12.6, 7.4, 4), v(13, 8.6, 22), v(12.4, 7.4, 37)];
  const flankLow = [chin, v(13.4, -2, -8), v(15.6, -2, 4), v(16, -1.8, 22), v(14, -1, 37)];
  for (let i = 0; i < 4; i++) {
    b.both(flankTop[i], flankTop[i + 1], flankLow[i + 1], flankLow[i], i % 2 ? hull : shade(hull, 1.08));
    b.both(flankLow[i], flankLow[i + 1], v(0, -3, flankLow[i + 1].z), v(0, -3, flankLow[i].z), low);
  }
  const side: Panel = [flankTop[0], flankTop[1], flankLow[1], flankLow[0]];
  for (let i = 0; i < 5; i++) patch(b, side, [0.08 + i * 0.055, 0.42, 0.11 + i * 0.055, 0.74], dark, 0.2);
  mark(b, '39', side, [0.72, 0.5], v(0, 0, -1), 1.15, 0xf4f4f8);

  // Lomo atigrado: dos aguas que rodean la cabina y siguen hasta la popa.
  const spine = [deckBack, v(0, 6, -15), v(0, 9.6, 2), v(0, 11, 12), v(0, 9.6, 30), v(0, 8, 37)];
  const pelt = [deckEdge, v(11, 5.6, -12), v(12.6, 7.4, 4), v(12.9, 8.2, 14), v(12.8, 8.2, 28), v(12.4, 7.4, 37)];
  for (let i = 0; i < 5; i++) b.both(spine[i], spine[i + 1], pelt[i + 1], pelt[i], i === 0 ? accent : i < 3 ? shade(accent, 0.94) : shade(accent, 0.86));
  const fur: Panel[] = [0, 1, 2, 3, 4].map((i) => [spine[i], spine[i + 1], pelt[i + 1], pelt[i]] as unknown as Panel);
  const stripes = (panel: Panel, list: ReadonlyArray<readonly [number, number, number, number, number]>): void => {
    for (const [u0, w0, u1, w1, wide] of list) tongue(b, panel, [u0, w0], [u1, w1], wide, 0x15130f, 0.2);
  };
  // Rayas en espiga: nacen del borde hacia la popa y apuntan al centro.
  stripes(fur[0], [[0.16, 0.97, 0.02, 0.08, 0.12], [0.36, 0.97, 0.16, 0.06, 0.13], [0.56, 0.97, 0.36, 0.04, 0.12], [0.76, 0.97, 0.56, 0.05, 0.13], [0.94, 0.97, 0.77, 0.04, 0.12], [0.97, 0.5, 0.9, 0.02, 0.1]]);
  stripes(fur[1], [[0.2, 0.97, 0.02, 0.62, 0.1], [0.46, 0.97, 0.2, 0.7, 0.1], [0.7, 0.97, 0.46, 0.76, 0.1], [0.94, 0.97, 0.7, 0.8, 0.1]]);
  stripes(fur[2], [[0.24, 0.97, 0.04, 0.62, 0.14], [0.6, 0.97, 0.34, 0.6, 0.14], [0.94, 0.97, 0.68, 0.58, 0.14]]);
  stripes(fur[3], [[0.1, 1, 0, 0.5, 0.1], [0.28, 0.97, 0.12, 0.46, 0.1], [0.46, 0.97, 0.3, 0.5, 0.1], [0.64, 0.97, 0.48, 0.44, 0.1], [0.82, 0.97, 0.66, 0.4, 0.1], [0.98, 0.97, 0.84, 0.3, 0.1]]);
  stripes(fur[4], [[0.3, 0.97, 0.04, 0.3, 0.14], [0.66, 0.97, 0.42, 0.2, 0.14], [0.98, 0.97, 0.76, 0.24, 0.14]]);
  // Branquias junto al morro.
  for (const w of [0.3, 0.58]) for (let k = 0; k < 2; k++) {
    patch(b, fur[0], [0.4 + k * 0.24, w, 0.58 + k * 0.24, w + 0.18], metalDark, 0.34);
    patch(b, fur[0], [0.43 + k * 0.24, w + 0.03, 0.55 + k * 0.24, w + 0.15], dark, 0.44);
  }

  // Cabina: punta afilada, cristal verde agua que se abre hasta los costados.
  const bow = v(0, 6.2, -14), corner = v(9.6, 7.2, 5), eave = v(6.6, 10.6, 5.4), ridge = v(0, 11.6, -1);
  const GLASS = 0x6fb3a6;
  b.both(bow, ridge, eave, corner, GLASS);
  b.both(between(bow, ridge, 0.3), between(bow, ridge, 0.86), between(corner, eave, 0.9), between(bow, corner, 0.42), shade(GLASS, 1.24));
  b.both(between(corner, eave, 0.1), between(corner, eave, 0.8), between(ridge, eave, 0.6), between(bow, eave, 0.66), shade(GLASS, 0.76));
  frame(b, [bow, corner, eave], 0.55, metal);

  // Plancha del techo, en flecha y atornillada.
  const roof: Panel = [ridge, v(0, 11.4, 24), v(6, 10.2, 27), v(6.9, 11, 7)];
  b.both(...roof, PLATE);
  b.both(roof[3], roof[2], v(6.4, 8.8, 27), v(7.2, 9.2, 8), PLATE_DARK);
  b.both(roof[1], roof[2], v(6.4, 8.8, 27), v(0, 9.6, 27), PLATE_DARK);
  frame(b, [roof[0], roof[3], roof[2], roof[1]], 0.5, metal);
  rivets(b, roof, 6, 2, 0.1, RIVET, 0.6);

  // Cajones laterales: tapa azul con cuatro celdas, chapa por fuera y boca con láminas.
  const inner = [v(15.4, 8.6, 1), v(16, 9.2, 18), v(13.6, 7.8, 38)], outer = [v(24.6, 7.4, 4), v(25.6, 7.8, 20), v(20.6, 6.6, 37)];
  const foot = [v(24.8, -1.6, 4), v(25.8, -1.4, 20), v(20.6, -0.6, 37)], heel = [v(15.4, -1.8, 1), v(16, -1.8, 18), v(13.6, -1, 38)];
  skin(b, [0, 1, 2].map((i) => [flankTop[i + 2], inner[i], outer[i], foot[i], heel[i]]), (_, k) => (k === 0 ? shade(hull, 0.8) : k === 1 ? hull : k === 2 ? PLATE : low));
  for (let i = 0; i < 2; i++) {
    const lid: Panel = [inner[i], inner[i + 1], outer[i + 1], outer[i]], wall: Panel = [outer[i], outer[i + 1], foot[i + 1], foot[i]];
    for (const u of [0.06, 0.54]) {
      patch(b, lid, [u, 0.12, u + 0.4, 0.88], hullDeep, 0.14);
      patch(b, lid, [u + 0.05, 0.2, u + 0.36, 0.84], hullLight, 0.2);
      patch(b, lid, [u + 0.05, 0.52, u + 0.36, 0.84], shade(hull, 1.1), 0.26);
    }
    rivets(b, wall, 6, 1, 0.1, RIVET, 0.6);
    seam(b, wall, [0.02, 0.05, 0.98, 0.95], 0.28, metalDark);
  }
  b.both(inner[0], outer[0], foot[0], heel[0], dark);
  for (let i = 0; i < 6; i++) {
    const t = 0.1 + i * 0.15, p = between(inner[0], heel[0], t), q = between(outer[0], foot[0], t);
    b.beam(v(p.x + 0.6, p.y, p.z - 0.3), v(q.x - 0.6, q.y, q.z - 0.3), 1, 0.45, i % 2 ? metalDark : shade(metalDark, 1.4));
  }
  frame(b, [heel[0], inner[0], outer[0], foot[0], heel[0]], 0.7, hullLight);
  b.both(inner[2], outer[2], foot[2], heel[2], hullDark);

  // Popa: pared oscura con tuberías y dos reactores.
  b.both(spine[5], pelt[5], v(14, -1, 37), v(0, -3, 37), hullDark);
  b.boxes(0, 2.4, 37.6, 6, 6, 1.4, metalDark, metal);
  for (let i = 0; i < 4; i++) b.boxes(0, 0.4 + i * 1.3, 38.4, 5, 0.5, 0.6, dark);
  b.pipe([v(3, 6, 37.4), v(7, 7.2, 38.4), v(13, 6, 37.4)], 0.9, metalDark);

  // Alerón: plancha en flecha sobre dos soportes azules.
  const wing: readonly [Vec3, Vec3, Vec3, Vec3] = [v(0, 14.2, 28), v(13.6, 15.8, 35), v(12.6, 17.4, 47), v(0, 15.6, 44)];
  b.plate(wing, 1, PLATE, PLATE_DARK, PLATE_DARK);
  rivets(b, wing, 7, 3, 0.07, RIVET, 0.6);
  frame(b, [wing[0], wing[1], wing[2], wing[3]], 0.44, metal);
  for (const x of [4.6]) {
    b.both(v(x, 9, 28), v(x + 1, 13.8, 32), v(x + 1, 14.6, 42), v(x, 8.2, 37), hull);
    b.both(v(x + 1.6, 9, 28), v(x + 2.2, 13.9, 32), v(x + 2.2, 14.8, 42), v(x + 1.6, 8.2, 37), hullDeep);
    b.both(v(x, 9, 28), v(x + 1.6, 9, 28), v(x + 2.2, 13.9, 32), v(x + 1, 13.8, 32), hullLight);
    b.both(v(x, 8.2, 37), v(x + 1.6, 8.2, 37), v(x + 2.2, 14.8, 42), v(x + 1, 14.6, 42), low);
  }
  b.lamp(12.6, 16.9, 47, 1.6, 0.7, 0.8, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) drumNozzle(b, x, y, z, radius);
  return b.finish();
}

export const OCELOTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
