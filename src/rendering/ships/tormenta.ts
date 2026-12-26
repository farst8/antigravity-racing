import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Rib } from './forms';
import { body, cell, glazing, patchThrough, ribs, slab } from './forms';
import type { Panel } from './parts';
import { bentSkin, faced, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6.4, y: 4.6, z: 34.2, radius: 2.7 },
  { x: 6.4, y: 4.6, z: 34.2, radius: 2.7 },
];

/** Azul marino, filo plateado y franja turquesa. */
const PAINT: Paint = { hull: 0x3f5a8e, hullDeep: 0x273f6e, hullLight: 0xc9cfd9, accent: 0x37b0d2 };

/** Anillo de una góndola con centro en (6.4, 4.6), de arriba hacia fuera. `lean` adelanta la parte de abajo. */
const ring = (z: number, r: number, lean = 0, sides = 10): Rib => [z, ...Array.from({ length: sides + 1 }, (_, i): [number, number, number] => {
  const a = ((i % sides) / sides) * Math.PI * 2;
  return [6.4 + Math.sin(a) * r, 4.6 + Math.cos(a) * r * 0.96, -lean * Math.min(1, 1 - Math.cos(a))];
})];

/**
 * Storm Manta, n.º 34, según la lámina del usuario: ala de raya con dos brazos que se adelantan al morro, filo plateado y
 * turquesa, cabina en gota entre los dos y un reactor a cada lado, con su boca en labio y su aleta abierta hacia fuera.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, white } = PALETTE;
  const low = shade(hullDeep, 0.72), pale = shade(hull, 1.14), steel = shade(hullLight, 0.78);

  // Ala y brazo: lomo, arranque de la franja, arranque del filo, filo, panza y pared de dentro.
  const wing = ribs([
    [-34, [4.7, 1.3], [4.75, 1.3], [4.8, 1.28], [4.85, 1.25], [4.9, 1.15], [4.85, 1], [4.8, 0.9], [4.7, 0.9], [4.7, 1.3]],
    [-31.4, [4.7, 2.3], [4.9, 2.35], [5.1, 2.3], [5.5, 2.1], [7, 1.4], [6.8, 0.9], [5.6, 0.4], [4.7, 0.4], [4.7, 2.3]],
    [-26.7, [4.7, 3.4], [5.3, 3.5], [5.9, 3.4], [6.9, 2.9], [8.9, 1.9], [8.6, 1.2], [7, 0], [4.7, -0.1], [4.7, 3.4]],
    [-19.6, [4.7, 4.4], [5.8, 4.5], [7, 4.3], [8.3, 3.8], [10.4, 2.6], [10, 1.7], [8.4, -0.4], [4.7, -0.5], [4.7, 4.4]],
    [-8.8, [4.7, 5.1], [6.8, 5.2], [8.3, 5], [9.7, 4.5], [12, 3.3], [11.6, 2.4], [9.6, -0.7], [4.7, -0.8], [4.7, 5.1]],
    [-0.8, [4.7, 5.4], [8, 5.5], [10.2, 5.3], [11.7, 4.9], [14.4, 3.8], [13.9, 3], [11.4, 0], [4.7, -0.9], [4.7, 5.4]],
    [6.7, [4.7, 5.6], [10.4, 5.5], [14.4, 4.9], [16.4, 4.55], [19.5, 3.7], [18.8, 3], [15.4, 1.4], [4.7, -0.9], [4.7, 5.6]],
    [13.5, [4.7, 5.6], [13.6, 5.02, -1], [24.4, 3.4, 4.2], [24.4, 3.35, 2.1], [24.4, 3], [24.3, 2.6, 0.6], [19.4, 1.9], [4.7, -0.8], [4.7, 5.6]],
    [22, [4.7, 5.4], [14.4, 4.9, -2.3], [19.5, 4.13, -0.7], [24.4, 3.4, 0.9], [24.4, 3, 0.9], [24.3, 2.7, 0.9], [19, 2.6], [4.7, -0.4], [4.7, 5.4]],
    [27, [4.7, 4.6], [14.4, 4.2, -3.3], [19.5, 3.5, -1.8], [24.4, 2.8, -0.1], [24.4, 2.6, -0.1], [24.3, 2.5, -0.1], [14.4, 3.6, -3.3], [4.7, 0], [4.7, 4.6]],
  ]);
  const tone = (i: number, k: number): number => (k === 0 ? hull : k < 3 ? (i === 8 || (k === 2 && i < 7) ? accent : hull) : k === 3 ? (i < 7 ? hullLight : hull) : k === 4 ? (i < 7 ? steel : hullDeep) : k < 7 ? low : hullDeep);
  // El lomo va a trozos, que ahí se tuerce y lleva pintura encima; el filo y la panza, no.
  bentSkin(b, wing.map((row) => row.slice(0, 3)), tone);
  skin(b, wing.map((row) => row.slice(2)), (i, k) => tone(i, k + 2));
  const [, , , mid, waist, elbow, , span, hinge, tail] = wing;
  b.both(tail[0], tail[7], tail[6], tail[1], hullDeep);
  b.both(tail[1], tail[6], tail[5], tail[3], hullDeep);
  // Boca negra del brazo, en la pared que mira al morro.
  const inlet: Panel = faced([v(4.68, 2.7, -27.6), v(4.68, 3.7, -19.4), v(4.68, 0.4, -19.4), v(4.68, 0.4, -27.6)]);
  b.both(inlet[0], inlet[3], inlet[2], inlet[1], dark);
  // Dos ventanas con lamas en el lomo de cada brazo.
  const boom: Panel = faced([v(4.9, 4.55, -18.6), v(4.9, 5.2, -8.6), v(8, 5.15, -8.6), v(8, 4.45, -18.6)]);
  for (const u of [0.42, 0.6]) {
    patch(b, boom, [u, 0.12, u + 0.15, 0.92], 0x16233f, 0.34);
    patch(b, boom, [u + 0.02, 0.18, u + 0.08, 0.86], shade(hullDeep, 1.25), 0.42);
  }
  for (const [u, w, long] of [[0.82, 0.16, 0.5], [0.86, 0.3, 0.4], [0.9, 0.2, 0.56]] as const) patch(b, boom, [u, w, u + 0.024, w + long], white, 0.36);
  // Tomas menudas del filo y juntas del ala.
  patch(b, cell(wing, 2, 3), [0.18, 0.5, 0.6, 0.86], 0x3a4660, 0.2);
  for (const [row, k, k2] of [[mid, 0, 4], [waist, 1, 4], [elbow, 1, 4]] as const) b.pipe(row.slice(k, k2 + 1), 0.16, 0x1b2a4c);
  // Dorsal, con su sombra, sobre el plano del ala; y juntas del alerón.
  const plane: Panel = faced([v(13.6, 5.02, 9), v(13.6, 5.02, 21), v(24, 3.46, 21), v(24, 3.46, 9)]);
  mark(b, '34', plane, [0.6, 0.45], v(0, 0, -1), 1.42, 0x18264a, [1, -1], 0.16);
  mark(b, '34', plane, [0.585, 0.425], v(0, 0, -1), 1.42, white, [1, -1], 0.26);
  b.pipe(hinge.slice(1, 4), 0.2, 0x1b2a4c);
  b.pipe([span[1], hinge[1], tail[1]], 0.16, 0x1b2a4c);

  // Punta caída del ala, que se afila hacia popa.
  const tip = [
    [span[4], span[2], hinge[3], tail[3], tail[4], v(24.4, 1.9, 20)],
    [v(26.3, 1.8, 16.8), v(26.2, 2.2, 19.6), v(26.1, 2.1, 24.4), v(26, 1.8, 28.4), v(26, 1.6, 28.4), v(26.2, 1.1, 22)],
    [v(27.5, 0.9, 21), v(27.4, 1.2, 23), v(27.3, 1.1, 27), v(27.2, 0.9, 30.2), v(27.2, 0.75, 30.2), v(27.4, 0.5, 26)],
    [v(27.9, 0.4, 26), v(27.9, 0.5, 27.4), v(27.9, 0.45, 29.6), v(27.95, 0.35, 31.8), v(27.95, 0.3, 31.8), v(27.9, 0.2, 29)],
  ];
  for (let i = 0; i < tip.length - 1; i++) for (let k = 0; k < 6; k++) {
    const n = (k + 1) % 6;
    b.both(tip[i][n], tip[i + 1][n], tip[i + 1][k], tip[i][k], k === 0 ? pale : k < 3 ? hull : low);
  }
  b.pipe([span[4], tip[1][0], tip[2][0], tip[3][0]], 0.34, accent);

  // Fuselaje del centro, morro plateado y costilla turquesa que lo une a los brazos.
  body(b, [
    [-25.8, [0, 3.1], [1, 3], [1.6, 2.1], [1.1, 1.1], [0, 1]],
    [-21.8, [0, 4.6], [1.7, 4.3], [2.6, 2.6], [1.9, 0.4], [0, 0.2]],
    [-18.4, [0, 5.7], [2.2, 5.3], [3.3, 3.4], [2.6, -0.1], [0, -0.3]],
    [-12, [0, 6.5], [3, 6.1], [4.6, 4.7], [4.8, -0.4], [0, -0.9]],
    [-1, [0, 6.8], [3.6, 6.4], [5, 5.3], [5, -0.6], [0, -1.2]],
    [12, [0, 6.6], [3.4, 6.3], [5, 5.3], [5, -0.6], [0, -1.2]],
    [25, [0, 5.6], [2.9, 5.3], [4.8, 4.2], [4.8, 0.1], [0, -0.2]],
  ], (i, k) => (i === 0 ? (k < 1 ? hullLight : k === 1 ? steel : metalDark) : k === 0 ? pale : k === 1 ? hull : k === 2 ? hullDeep : low), hullLight, dark);
  b.both(v(0, 5.16, -21.2), v(0, 5.5, -19.3), v(0.95, 5.42, -19.3), v(0, 5.16, -21.2), white);
  slab(b, [v(2.4, 3.3, -20.4), v(4.8, 3.6, -18.6), v(4.8, 4, -13.8), v(3, 4.4, -13.8)], v(0, -1.6, 0), [accent, low, shade(accent, 0.6)]);
  // Cola: bloque corto entre los reactores.
  body(b, [
    [25, [0, 5.4], [2.6, 5.1], [3.1, 3.6], [2.6, 0.8], [0, 0.6]],
    [28.6, [0, 4.8], [2.3, 4.5], [2.6, 3.4], [2.1, 1.4], [0, 1.2]],
  ], (_, k) => (k ? hullDeep : hull), undefined, metalDark);
  b.lamp(0, 3, 28.7, 3, 0.5, 0.3, 0xff3a2a);

  // Cabina en gota, con la ventana trasera aparte.
  const glass = glazing(b, [
    [-18.6, [0, 5.8], [0.9, 5.7], [1.4, 5.3]],
    [-14.4, [0, 8.1], [1.6, 7.6], [2.8, 5.8]],
    [-9.4, [0, 9.8], [2.1, 9.1], [3.4, 6.1]],
    [-6.6, [0, 10.4], [2.2, 9.7], [3.5, 6.3]],
    [-5.6, [0, 10.5], [2.2, 9.8], [3.5, 6.4]],
    [-1.8, [0, 10.6], [1.8, 10.1], [2.7, 8.4]],
  ], { tint: 0x5fe0dc, frame: 0x1f3158, size: 0.6, opaque: (i) => (i === 3 ? 0x1f3158 : undefined) });
  // Lomo: arropa la cabina y se afila hasta desaparecer entre los reactores.
  skin(b, [
    [glass[4][2], v(3.7, 6.3, -5.6), v(4.4, 5.5, -5.6)],
    [glass[5][2], v(3.6, 7, -1.8), v(4.5, 5.6, -1.8)],
  ], (_, k) => (k ? hullDeep : hull));
  const spine = body(b, [
    [-1.8, [0, 10.7], [1.8, 10.2], [2.8, 8.6], [4.5, 5.5]],
    [4, [0, 10.4], [1.7, 9.9], [2.9, 8.1], [4.2, 5.5]],
    [12, [0, 9.2], [1.2, 8.8], [2.1, 7.3], [3.1, 5.6]],
    [22, [0, 6.2], [0.2, 6.1], [0.3, 6], [0.4, 5.6]],
  ], (_, k) => (k === 0 ? pale : k === 1 ? hull : shade(hullDeep, 1.1)));
  seam(b, cell(spine, 0, 0), [0.1, 0, 0.94, 0.98], 0.16, 0x1b2a4c);
  mark(b, 'MANTA', cell(spine, 0, 2), [0.62, 0.4], v(0, 0, -1), 0.3, white, [1, -1], 0.2);

  // Reactores: labio plateado muy adelantado, faja turquesa, cuerpo y campana.
  const pod = body(b, [
    ring(12.4, 2.4), ring(6.9, 3.25, 5.6), ring(6.2, 3.95, 7), ring(8.6, 4.1), ring(11, 4.1), ring(20, 4.1), ring(29.6, 3.6), ring(31, 3.4),
  ], (i, k) => (i === 0 ? dark : i < 3 ? (k === 0 || k === 9 ? hullLight : steel) : i === 3 ? accent : i === 6 ? metal : k === 0 || k === 9 ? pale : k < 2 || k > 7 ? hull : low), dark);
  for (let i = 0; i < 4; i++) patch(b, cell(pod, 4, 1), [0.14 + i * 0.09, 0.1, 0.19 + i * 0.09, 0.9], 0x16233f, 0.16);
  mark(b, 'STORM', cell(pod, 5, 2), [0.3, 0.3], v(0, 0, -1), 0.42, white, [1, -1], 0.2);
  b.pipe(pod[5].slice(0, 5), 0.18, 0x1b2a4c);
  b.turned(6.4, 4.6, [[31, 2.9], [31.4, 3.05], [34.2, 2.6], [32.4, 2.1], [32.4, 0.05]], 12, (seg, face) => (seg > 1 ? dark : face % 2 ? metalDark : 0x747d92));

  // Aletas: nacen en el lomo del reactor y se abren.
  const fin: Panel = [v(6.7, 8.1, 13.6), v(6.7, 8.1, 25), v(8.7, 13.4, 28), v(8.7, 13.4, 22)];
  slab(b, fin, v(-0.7, 0.1, 0), [hull, shade(hull, 0.9), shade(hull, 1.3)]);
  patchThrough(b, fin, [0.72, 0.3, 0.94, 0.88], accent, 0.7);

  // Patines de sustentación: una luz fría a cada lado de la panza.
  slab(b, [v(5.6, -0.6, -8), v(10.4, -0.4, -7), v(10.4, 0, 8), v(5.6, -0.6, 10)], v(0, -1.5, 0), [low, low, shade(accent, 0.55)]);
  b.lamp(8, -1.5, -7.6, 3.4, 0.8, 0.5, 0x8ff4ff);
  b.lamp(8, -2.2, 0, 2.6, 0.3, 11, 0x5fe4ff);
  return b.finish();
}

export const TORMENTA: ShipDesign = { nozzles: NOZZLES, flame: 0x63e6ff, paint: PAINT, build };
