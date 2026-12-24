import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8, y: 4, z: 38, radius: 4.4 },
  { x: 8, y: 4, z: 38, radius: 4.4 },
];

/** Rojo con anillos negros y el alerón rematado en naranja. */
const PAINT: Paint = { hull: 0xd0301c, hullDeep: 0x7e160e, hullLight: 0xf4dcd4, accent: 0xff8a1e };
const COAL = 0x191a1e, GLASS = 0xb59ac8, GLASS_SIDE = 0x9aa08c;

/** Bandas alternas entre dos cortes de una pieza, con un filo claro en cada junta. */
function bands(b: ShipBuilder, from: readonly Vec3[], to: readonly Vec3[], n: number, colors: readonly number[], rim: number): void {
  const row = (t: number): Vec3[] => from.map((p, i) => between(p, to[i], t));
  for (let i = 0; i < n; i++) {
    const near = row(i / n), far = row((i + 1) / n);
    skin(b, [near, far], (_, k) => (i % 2 ? shade(COAL, k ? 1 : 1.7) : shade(colors[k], 1)));
    if (i) frame(b, near.slice(0, 3), 0.34, rim);
  }
}

/**
 * Coralillo: morro afilado con la cabina pegada, dos colmillos anillados por delante de las alas, el mismo anillado en el lomo
 * y un alerón ancho en flecha sobre la popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.14), dusk = shade(hull, 0.78), low = shade(hullDeep, 0.7);

  // Morro y costados de la cabina: arista superior, canto y panza.
  const bow = [
    [v(0, 1.6, -48), v(1.8, 1.4, -48), v(2.4, -1.4, -47.6), v(0, -1.8, -47.6)],
    [v(0, 5.6, -36), v(3.8, 5, -36), v(5.6, -1.8, -35), v(0, -2.4, -35)],
    [v(0, 6.6, -24), v(6.4, 6, -24), v(8, -2.2, -23), v(0, -3, -23)],
    [v(0, 7.4, -10), v(9, 7, -10), v(10.6, -2.4, -9), v(0, -3.2, -9)],
    [v(0, 8, 8), v(10, 7.6, 8), v(12, -2.2, 8), v(0, -3, 8)],
  ];
  skin(b, bow, (i, k) => (k === 0 ? (i ? hull : lit) : k === 1 ? (i === 0 ? hull : i === 2 ? dusk : shade(hull, 0.9)) : low));
  b.both(bow[0][0], bow[0][1], bow[0][2], bow[0][3], hullDeep);
  frame(b, [bow[0][1], bow[1][1], bow[2][1], bow[3][1]], 0.36, hullLight);
  const nose: Panel = [v(-3.4, 4.6, -37), v(3.4, 4.6, -37), v(1.9, 1.7, -47), v(-1.9, 1.7, -47)];
  mark(b, '17', nose, [0.5, 0.44], v(-1, 0, 0), 0.95, hullLight, [1]);
  const jaw: Panel = [bow[2][1], bow[3][1], bow[3][2], bow[2][2]];
  seam(b, jaw, [0.12, 0.16, 0.86, 0.7], 0.24, hullDeep);

  // Cabina: dos aguas de cristal malva y paredes que se abren hacia la popa.
  const sill = [v(3.2, 5.2, -35.6), v(9.4, 7.2, -10)], eave = [v(1.2, 6, -35.8), v(6, 12.6, -11)], crown = [v(0, 6.2, -35.9), v(0, 13.6, -11)];
  b.both(crown[0], crown[1], eave[1], eave[0], GLASS);
  b.both(eave[0], eave[1], sill[1], sill[0], GLASS_SIDE);
  const glass: Panel = [crown[0], crown[1], eave[1], eave[0]], pane: Panel = [eave[0], eave[1], sill[1], sill[0]];
  patch(b, glass, [0.34, 0.1, 0.62, 0.9], shade(GLASS, 1.2), 0.12);
  patch(b, pane, [0.6, 0.16, 0.92, 0.5], shade(GLASS_SIDE, 1.24), 0.12);
  patch(b, pane, [0.36, 0.5, 0.86, 0.86], shade(GLASS_SIDE, 0.72), 0.12);
  frame(b, [eave[0], eave[1], sill[1], sill[0]], 0.56, COAL);
  frame(b, [crown[1], eave[1]], 0.56, COAL);

  // Lomo anillado hasta las tomas de aire, con un rombo naranja.
  const spineAt = (z: number, y: number, w: number): Vec3[] => [v(0, y, z), v(w, y - 1, z), v(w + 3.4, 7.6, z)];
  bands(b, spineAt(-10.6, 13.7, 6), spineAt(10, 14.2, 6), 7, [lit, hull], hullLight);
  b.both(v(0, 14.1, -9.4), v(1.9, 13.8, -6.2), v(0, 14.3, -3), v(0, 14.3, -3), accent);

  // Alas: hombro alto, canto más ancho a media eslora y popa recogida.
  const deck = [
    [v(9.4, 7.4, -8), v(13.6, 7, -8), v(19.4, 1.8, -8), v(15.6, -2.4, -8), v(9, -2.8, -8)],
    [v(9.6, 8.2, 6), v(18, 7.6, 6), v(26, 2.2, 8), v(21, -2.6, 8), v(9, -3, 8)],
    [v(9.6, 8.8, 18), v(19, 8.4, 19), v(24.4, 2.6, 20), v(20, -2.2, 20), v(9, -2.8, 20)],
    [v(9, 8.2, 34), v(16.4, 7.8, 33), v(20.6, 3, 33), v(17, -1.2, 33), v(9, -2, 33)],
  ];
  skin(b, deck, (i, k) => (k === 0 ? (i === 1 ? lit : hull) : k === 1 ? (i === 0 ? hull : i === 1 ? hull : lit) : k === 2 ? (i === 0 ? hullDeep : dusk) : low));
  frame(b, deck.map((r) => r[1]), 0.36, hullLight);
  frame(b, deck.map((r) => r[2]), 0.4, hullLight);
  const quarter: Panel = [deck[2][1], deck[3][1], deck[3][2], deck[2][2]], shelf: Panel = [deck[0][0], deck[1][0], deck[1][1], deck[0][1]];
  const mid: Panel = [deck[1][1], deck[2][1], deck[2][2], deck[1][2]];
  mark(b, '17', quarter, [0.46, 0.5], v(0, 0, -1), 1.3, hullLight);
  seam(b, mid, [0.16, 0.14, 0.84, 0.8], 0.26, hullDeep);
  seam(b, shelf, [0.18, 0.2, 0.86, 0.84], 0.26, hullDeep);
  b.both(deck[3][0], deck[3][1], deck[3][2], deck[3][3], hullDark);
  b.both(deck[3][0], deck[3][3], deck[3][4], v(9, 2, 33), hullDark);

  // Colmillos: cuatro caras que salen de las alas y se afilan, con anillos negros.
  const fangRoot = [v(9.4, 6, -8), v(13.6, 7, -8), v(19.4, 1.8, -8), v(15.6, -2.4, -8), v(9.8, -1.6, -8)];
  const fangTip = v(11.4, -0.8, -38), stub = fangRoot.map((p) => between(p, fangTip, 0.9));
  bands(b, fangRoot, stub, 8, [dusk, lit, hull, low, hullDeep], hullLight);
  for (let k = 0; k < 4; k++) b.both(stub[k], fangTip, fangTip, stub[k + 1], hullLight);

  // Grupa: dos tomas junto al lomo, faldones hacia los lados y otra toma baja en cada ala.
  const rump = [
    [v(0, 14.2, 10), v(3, 14.4, 9), v(9, 13.2, 9), v(10.6, 8.2, 8)],
    [v(0, 14.6, 20), v(3.4, 14.4, 20), v(9.4, 12.4, 20), v(15, 8.4, 20)],
    [v(0, 11.4, 35), v(3.6, 11.2, 35), v(8.8, 10, 35), v(13.4, 7.9, 34)],
  ];
  skin(b, rump, (i, k) => (k === 0 ? dusk : k === 1 ? (i ? hull : lit) : i ? dusk : hull));
  const mouth = (x0: number, x1: number, y0: number, y1: number, z: number): void => {
    b.boxes((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0, y1 - y0, 0.6, dark);
    for (let i = 0; i < 4; i++) b.boxes((x0 + x1) / 2, y0 + ((i + 0.7) * (y1 - y0)) / 4.4, z - 0.4, x1 - x0, 0.42, 0.6, i % 2 ? metalDark : shade(metalDark, 1.3));
    frame(b, [v(x0, y0, z - 0.4), v(x0, y1, z - 0.4), v(x1, y1, z - 0.4), v(x1, y0, z - 0.4)], 0.5, hullLight);
  };
  mouth(3.6, 9, 8.4, 13.4, 8.4);
  const flap: Panel = [rump[0][2], rump[1][2], rump[1][3], rump[0][3]];
  vent(b, flap, [0.6, 0.5], 1.4);
  const box = [[v(12.6, 11, 11), v(17.4, 10.6, 11), v(18.4, 7.8, 11)], [v(12.4, 10.4, 22), v(16.8, 9.8, 22), v(18, 8.2, 22)], [v(12, 8.6, 32), v(15.6, 8.2, 32), v(16.4, 7.9, 32)]];
  skin(b, box, (i, k) => (k ? dusk : i ? hull : lit));
  mouth(13, 17.6, 7.8, 10.6, 10.8);
  frame(b, [box[0][0], box[1][0], box[2][0]], 0.3, hullLight);

  // Popa.
  b.both(rump[2][0], rump[2][2], v(9, -1.6, 34), v(0, -2.4, 34), hullDark);
  b.both(rump[2][2], rump[2][3], v(13.4, 0, 34), v(9, -1.6, 34), hullDark);
  for (let i = 0; i < 4; i++) b.boxes(0, 1 + i * 2, 35, 5, 1, 0.8, i % 2 ? metalDark : dark);

  // Alerón: dos soportes con triángulo naranja y plancha en flecha con las puntas dobladas hacia arriba.
  b.both(v(3.2, 11.4, 20), v(4.6, 17.6, 33), v(4.6, 17.8, 41), v(3.2, 11, 34), hull);
  b.both(v(4.6, 11.2, 20), v(5.6, 17.6, 33), v(5.6, 17.8, 41), v(4.6, 10.8, 34), dusk);
  b.both(v(3.2, 11.4, 20), v(4.6, 11.2, 20), v(5.6, 17.6, 33), v(4.6, 17.6, 33), accent);
  b.both(v(3, 12, 24), v(4.2, 16.4, 33), v(4.2, 16.4, 37), v(3, 12, 33), accent);
  b.both(v(5, 12, 24), v(5.8, 16.4, 33), v(5.8, 16.4, 37), v(5, 12, 33), accent);
  const foil = [v(0, 17.4, 29), v(14.6, 17.6, 34), v(14.6, 18, 45), v(0, 18, 42)] as const;
  b.plate(foil, 0.9, hull, hullDeep, low);
  seam(b, foil, [0.08, 0.14, 0.5, 0.84], 0.26, hullDeep);
  const wingtip = [foil[1], v(20.4, 18.6, 37), v(20.4, 19.4, 46.4), foil[2]] as const;
  b.plate(wingtip, 0.8, hull, hullLight, hullDeep);
  patch(b, wingtip, [0, 0.16, 1, 0.38], accent, 0.2);
  patch(b, wingtip, [0, 0.52, 1, 0.74], accent, 0.2);
  patch(b, foil, [0.76, 0.16, 1, 0.38], accent, 0.2);
  patch(b, foil, [0.76, 0.52, 1, 0.74], accent, 0.2);
  frame(b, [foil[0], foil[1], wingtip[1], wingtip[2]], 0.4, hullLight);
  b.lamp(20.2, 19, 46.6, 1.4, 0.7, 0.8, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const CORALILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
