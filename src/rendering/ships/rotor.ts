import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { ribs } from './forms';
import type { Panel } from './parts';
import { bubbleGlass, faced, frame, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -10.6, y: 6.6, z: 25.2, radius: 1.9 },
  { x: 10.6, y: 6.6, z: 25.2, radius: 1.9 },
  { x: -4, y: 6.8, z: 27, radius: 1.9 },
  { x: 4, y: 6.8, z: 27, radius: 1.9 },
];

/** Azul acero, gris de taller y naranja de obra. */
const PAINT: Paint = { hull: 0x3d82ae, hullDeep: 0x285a80, hullLight: 0x5fb0d8, accent: 0xf0922e };

/** Punto del anillo: radio, altura y grados desde el morro hacia estribor. */
const polar = (r: number, y: number, degrees: number): Vec3 => {
  const a = (degrees * Math.PI) / 180;
  return v(Math.sin(a) * r, y, -Math.cos(a) * r);
};
type Ring = readonly [r: number, y: number];
const STEP = 7.5;

/** Faldón del disco: por delante se retira para dejar sitio a la luz del morro, entre dos esquinas que asoman. */
const reach = (degrees: number): number => (degrees < 15 ? 23.4 : degrees < 20 ? 25.9 : degrees < 27 ? 25.3 : 24.9);

/**
 * Rotor Disc, n.º 48, según la lámina del usuario: anillo azul con cuatro bloques grises, rejillas radiales, un pozo de inducción
 * encendido en el centro, un guardabarros a cada lado, cuatro toberas sobre la popa y la burbuja del piloto montada a babor.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, white } = PALETTE;
  const steel = 0x7b808c, iron = 0x5a5f6b, coal = 0x25272f, gold = 0xc98a3a;
  /** Corona entre dos anillos, por medio lado; `color` recibe el grado en que empieza cada gajo. */
  const crown = (outer: (d: number) => Ring, inner: (d: number) => Ring, color: (d: number) => number | undefined, from = 0, to = 180, step = STEP): void => {
    for (let d = from; d < to - 0.01; d += step) {
      const paint = color(d), e = d + step * 0.999;
      if (paint !== undefined) b.both(polar(...outer(d), d), polar(...outer(e), d + step), polar(...inner(e), d + step), polar(...inner(d), d), paint);
    }
  };
  const flat = (r: number, y: number) => (): Ring => [r, y];

  // Anillo, del filo al pozo.
  const orange = (d: number): boolean => d === 37.5 || d === 127.5;
  crown((d) => [reach(d), 1.9], (d) => [reach(d), 4.1], (d) => (d < 15 ? coal : d < 45 ? 0x1a1c23 : coal));
  crown((d) => [reach(d), 4.1], flat(18.6, 6.8), (d) => (orange(d) ? accent : d % 15 ? hull : shade(hull, 1.05)));
  crown(flat(18.6, 6.8), flat(18.1, 7.2), () => steel);
  crown(flat(18.1, 6.8), flat(13.5, 9.2), () => 0x16181f);
  crown(flat(13.5, 9.6), flat(13, 9.9), () => steel);
  crown(flat(13, 9.9), flat(10.5, 10.4), (d) => (d % 15 ? hullLight : shade(hullLight, 0.94)));
  crown(flat(10.5, 10.4), flat(9.9, 9.8), () => hull);
  // Rejilla: láminas radiales con un canto levantado.
  for (let d = 16; d < 166; d += 3) {
    if (d > 74 && d < 106) continue;
    b.both(polar(18.1, 7, d), polar(18.1, 7.4, d + 1.7), polar(13.5, 9.8, d + 1.9), polar(13.5, 9.4, d), d % 2 ? steel : iron);
  }
  // Panza: cono hasta la bandeja del centro.
  crown(flat(17, -0.4), (d) => [reach(d), 1.9], (d) => (orange(d) ? shade(accent, 0.8) : hullDeep));
  crown(flat(9.4, -2.3), flat(17, -0.4), () => iron);
  crown(flat(6.6, -2.3), flat(9.4, -2.3), () => metalDark);

  // Pozo de inducción: paredes de metal, dos aros al rojo y cuatro abrazaderas.
  crown(flat(9.9, 9.8), flat(9.2, 8.4), () => metalDark);
  crown(flat(9.2, 8.4), flat(8.3, 4.6), () => 0x8f7f86);
  crown(flat(8.3, 4.6), flat(7.4, 1.4), () => 0x6d646e);
  crown(flat(7.4, 1.4), flat(6.6, -2.3), () => coal);
  for (const [r, y] of [[8.75, 7.4], [8.1, 4.4]] as const) for (let d = 9; d < 171; d += 9) {
    if (d === 81 || d === 90) continue;
    const e = d + 9, halo = [polar(r + 0.14, y + 0.75, d), polar(r + 0.14, y + 0.75, e), polar(r - 0.16, y - 0.75, e), polar(r - 0.16, y - 0.75, d)] as const;
    b.glow(...halo, 0xff7a1e);
    b.glow(polar(r, y + 0.35, d), polar(r, y + 0.35, e), polar(r - 0.24, y - 0.35, e), polar(r - 0.24, y - 0.35, d), 0xffe6b4);
  }
  for (const d of [0, 82.5, 172.5]) {
    const ends = d === 0 ? [0, 7.5] : d === 82.5 ? [82.5, 97.5] : [172.5, 180];
    const arch = ([[10.6, 10.8], [9.6, 10.6], [8.5, 8.6], [7.6, 4.6], [6.6, 1], [6.4, -2]] as const).map(([r, y]) => ends.map((e) => polar(r, y, e)));
    for (let i = 0; i < arch.length - 1; i++) b.both(arch[i][0], arch[i][1], arch[i + 1][1], arch[i + 1][0], i % 2 ? metal : steel);
  }

  /** Bloque gris que cabalga sobre el anillo, entre dos grados, con sus paredes. */
  const block = (from: number, to: number, line: readonly Ring[], tone: (i: number) => number, drop = 1.4): Vec3[][] => {
    const mid = (from + to) / 2, cuts = to - from > 16 ? [from, mid, to] : [from, to], rows = line.map(([r, y]) => cuts.map((d) => polar(r, y, d)));
    const down = (p: Vec3): Vec3 => v(p.x, p.y - drop, p.z);
    for (let i = 0; i < rows.length - 1; i++) {
      for (let k = 0; k < cuts.length - 1; k++) b.both(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k], tone(i));
      const last = cuts.length - 1;
      if (from > 0) b.both(rows[i][0], rows[i + 1][0], down(rows[i + 1][0]), down(rows[i][0]), iron);
      if (to < 180) b.both(rows[i + 1][last], rows[i][last], down(rows[i][last]), down(rows[i + 1][last]), iron);
    }
    for (let k = 0; k < cuts.length - 1; k++) b.both(rows[0][k + 1], rows[0][k], down(rows[0][k]), down(rows[0][k + 1]), iron);
    return rows;
  };
  const face = (rows: Vec3[][], i: number, k = 0): Panel => faced([rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]]);

  // Morro: bloque, labio naranja y ranura de luz.
  const bow = block(0, 16, [[23.6, 5.2], [22.4, 5.8], [18.4, 7.5], [13.2, 10.5], [10.8, 10.9]], (i) => (i === 0 ? accent : steel));
  for (let i = 0; i < 3; i++) patch(b, face(bow, 1), [0, 0.3 + i * 0.2, 0.42, 0.42 + i * 0.2], coal, 0.12);
  seam(b, face(bow, 2), [0, 0.06, 0.62, 0.9], 0.18, iron);
  patch(b, face(bow, 2), [0.22, 0.64, 0.42, 0.82], accent, 0.14);
  for (const [r, y0, y1, tone] of [[23.7, 5.2, 4.2, accent], [23.5, 1.9, 0.9, accent]] as const) crown(flat(r, y1), flat(r - 0.05, y0), () => tone, 0, 15, 5);
  crown(flat(23.6, 1.9), flat(23.6, 4.2), () => 0x9aa0ae, 0, 15, 5);
  for (let d = 0; d < 12; d += 4) {
    b.glow(polar(23.75, 2.3, d), polar(23.75, 2.3, d + 4), polar(23.75, 3.8, d + 4), polar(23.75, 3.8, d), 0xff9a3c);
    b.glow(polar(23.85, 2.75, d), polar(23.85, 2.75, d + 4), polar(23.85, 3.35, d + 4), polar(23.85, 3.35, d), 0xfff2d6);
  }
  b.both(polar(23.4, 1.9, 15), polar(23.4, 5, 15), polar(25.9, 4.1, 15), polar(25.9, 1.9, 15), hullDeep);
  // Faros del filo: ranura larga y testigo corto.
  for (const [from, to, y] of [[19, 34, 0.55], [38.5, 44, 0.45], [129, 134, 0.45]] as const) for (let d = from; d < to - 0.1; d += 5) {
    const e = Math.min(to, d + 5), r = 25.5;
    b.glow(polar(r, 3 - y, d), polar(r, 3 - y, e), polar(r, 3 + y, e), polar(r, 3 + y, d), 0xffb060);
  }
  for (let d = 53; d < 126; d += 5) b.both(polar(25.05, 2.2, d), polar(25.05, 2.2, d + 1.8), polar(25.05, 3.8, d + 1.8), polar(25.05, 3.8, d), iron);

  // Popa: bloque con franjas de obra y trampilla.
  const stern = block(164, 180, [[24.6, 4.9], [18.4, 7.5], [13.2, 10.5], [10.8, 10.9]], () => steel);
  for (let i = 0; i < 5; i++) patch(b, face(stern, 1), [0.06, 0.08 + i * 0.18, 0.24, 0.18 + i * 0.18], accent, 0.14);
  seam(b, face(stern, 1), [0.42, 0.42, 1, 0.94], 0.18, iron);
  patch(b, face(stern, 1), [0.5, 0.1, 1, 0.18], coal, 0.12);
  patch(b, face(stern, 1), [0.5, 0.24, 1, 0.32], coal, 0.12);

  // Costados: brazo que sostiene el guardabarros.
  const arm = block(77, 103, [[28.4, 5.2], [25.4, 5.9], [18.4, 7.6], [13.2, 10.5], [10.8, 10.9]], (i) => (i === 2 ? steel : i === 1 ? 0x868b97 : steel), 1.6);
  for (const [k, u] of [[0, 0.46], [0, 0.82], [1, 0.18]] as const) patch(b, face(arm, 1, k), [u, 0.12, u + 0.13, 0.72], accent, 0.14);
  for (const k of [0, 1]) seam(b, face(arm, 1, k), k ? [0, 0.04, 0.7, 0.92] : [0.3, 0.04, 1, 0.92], 0.18, iron, 0.12);
  crown(flat(24.6, 0.4), flat(28.4, 1), () => iron, 78, 102, 8);
  crown(flat(28.4, 1), flat(28.4, 5.2), () => coal, 78, 102, 8);
  const guard: readonly Ring[] = [[29.2, 6.9], [30.5, 5.4], [30.5, 1.2], [29.2, -0.2], [28.4, 0.2], [29.4, 1.6], [29.4, 5], [28.4, 6.4], [29.2, 6.9]];
  const from = 67, wide = 46 / 6;
  for (let i = 0; i < 6; i++) for (let k = 0; k < guard.length - 1; k++) {
    const d = from + i * wide, e = d + wide, tone = k === 0 ? hullLight : k === 1 ? hull : k === 2 ? hullDeep : iron;
    b.both(polar(...guard[k + 1], d), polar(...guard[k + 1], e), polar(...guard[k], e), polar(...guard[k], d), tone);
  }
  for (const [d, turn] of [[from, 1], [from + 46, -1]] as const) for (const [p, q, r, s] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]] as const) {
    const [e, f, g, h] = [p, q, r, s].map((k) => polar(...guard[k], d));
    if (turn > 0) b.both(e, f, g, h, hullDeep);
    else b.both(h, g, f, e, hullDeep);
  }
  const plank: Panel = [polar(30.55, 5.2, 97.6), polar(30.55, 5.2, 82.4), polar(30.55, 1.4, 82.4), polar(30.55, 1.4, 97.6)];
  for (const [u, long] of [[0.16, 0.3], [0.54, 0.1], [0.72, 0.1]] as const) {
    const at = (s: number, w: number): Vec3 => onPanel(plank, u + s * long + (1 - w) * 0.1, w, 0.36);
    b.both(at(0, 0.22), at(0, 0.8), at(1, 0.8), at(1, 0.22), accent);
  }

  // Dorsal, nombre y marcas de peligro sobre el aro azul.
  const plate = (d: number, half: number): Panel => faced([polar(24.9, 4.1, d - half), polar(24.9, 4.1, d + half), polar(18.6, 6.8, d + half), polar(18.6, 6.8, d - half)]);
  const ahead = (d: number): Vec3 => v(-Math.cos((d * Math.PI) / 180), 0, -Math.sin((d * Math.PI) / 180));
  mark(b, '48', plate(60, 7.5), [0.5, 0.42], ahead(60), 1.06, white, [1, -1], 0.34);
  mark(b, 'ROTOR', plate(116, 9), [0.5, 0.46], ahead(116), 0.74, white, [1, -1], 0.4);
  for (let i = 0; i < 5; i++) {
    const d = 17.6 + i * 3.9, low = (r: number): number => 4.1 + ((24.9 - r) / 6.3) * 2.7 + 0.16;
    b.both(polar(24.4, low(24.4), d), polar(24.4, low(24.4), d + 1.9), polar(22, low(22), d + 3.6), polar(22, low(22), d + 1.7), accent);
  }
  patch(b, plate(142, 3.5), [0.1, 0.3, 0.9, 0.8], accent, 0.18);

  // Toberas: barril, zuncho dorado y punta estriada.
  for (const { x, y, z, radius: r } of NOZZLES.filter((n) => n.x > 0)) {
    b.turned(x, y, [[z - 7.4, 1.1], [z - 6.6, r * 0.98], [z - 3.4, r * 1.32], [z - 2.6, r * 1.34], [z, r * 1.02], [z - 1.8, r * 0.76], [z - 1.8, 0.05]], 12,
      (seg, f) => (seg > 3 ? dark : seg === 3 ? (f % 2 ? 0x4b4f59 : 0x646974) : seg === 2 ? gold : f % 2 ? steel : 0x6c717c));
    b.boxes(x, y - 1.6, z - 4.6, 2.2, 1.6, 4.4, iron);
  }

  // Burbuja del piloto, a babor. Va en su propio montaje porque no tiene pareja.
  const cab = new ShipBuilder();
  const pod = ribs([
    [-11.7, [0, 7], [0.8, 6.9], [1.2, 6.4], [1.4, 5]],
    [-10.2, [0, 9.7], [1.7, 9.2], [2.7, 7.9], [3.3, 5]],
    [-8.2, [0, 12], [2.2, 11.3], [3.5, 9.1], [4.1, 5]],
    [-5.8, [0, 13.7], [2.4, 12.9], [3.8, 10.1], [4.5, 5.6]],
    [-2.4, [0, 14.4], [2.4, 13.6], [3.8, 10.8], [4.6, 6]],
    [0, [0, 13.8], [2.2, 13.1], [3.6, 10.8], [4.4, 6.6]],
    [2.8, [0, 12], [1.6, 11.5], [2.7, 10.1], [3.4, 7]],
    [4.6, [0, 9.8], [0.5, 9.7], [0.8, 9.4], [1, 8]],
  ]);
  for (let i = 0; i < pod.length - 1; i++) for (let k = 0; k < 3; k++) {
    const glassy = i > 0 && i < 5 && k < 2;
    cab.both(pod[i][k], pod[i + 1][k], pod[i + 1][k + 1], pod[i][k + 1], glassy ? bubbleGlass(k ? 0 : 1, i + k) : k === 2 ? steel : i > 4 ? 0x8d929e : steel);
  }
  for (const i of [1, 2, 5]) frame(cab, pod[i].slice(0, 3), 0.5, metalDark);
  frame(cab, pod.slice(1, 6).map((row) => row[2]), 0.6, metalDark);
  b.graft(cab, -14.2);

  // Patines con luz fría.
  for (const z of [-12.6, 12.6]) {
    b.boxes(12.6, -1.4, z, 6.4, 1.6, 6.4, iron, steel);
    b.lamp(12.6, -2.6, z, 4.6, 0.8, 4.6, 0x7fe0ff);
  }
  slats(b, faced([v(0, -2.35, 9), v(0, -2.35, 6.6), v(3, -2.35, 6.6), v(3, -2.35, 9)]), [0, 0.1, 1, 0.9], 3);
  return b.finish();
}

export const ROTOR: ShipDesign = { nozzles: NOZZLES, paint: PAINT, flame: 0xffa24a, build };
