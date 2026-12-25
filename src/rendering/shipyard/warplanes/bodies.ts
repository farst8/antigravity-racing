import type { Vec3 } from '../../../math/vec3';
import { clamp, lerp } from '../../../math/vec3';
import { grille, slats, vent } from '../../ships/decals';
import type { Rib } from '../../ships/forms';
import { body, glazing, slab } from '../../ships/forms';
import type { Panel } from '../../ships/parts';
import { frame as edge, patch, seam, shade } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import type { Seat } from '../cockpits';
import { lit } from '../fittings';
import type { Ring, Station } from '../frame';
import { LIFT, cell, dark, metal, metalDark } from '../frame';
import type { HullForm } from '../hulls';
import type { Nose } from '../noses';

/**
 * Cascos, morros y cabinas de los aviones de combate de los años ochenta: el caza de dos motores, el ala volante y el furtivo de caras
 * planas. Son versiones nuestras, llevadas a las medidas y a la pintura de las naves del juego.
 */

const between = ({ top, side }: Station, t: number): number => side + (top - side) * t;
const under = ({ side, bottom }: Station, t: number): number => side + (bottom - side) * t;

/** Fuselaje de caza: ovalado donde es estrecho y, donde se ensancha con los motores, un lomo sobre dos hombros planos. */
const strike: Ring = (s) => {
  const broad = clamp((s.w - 7.6) / 2.2, 0, 1), at = (narrow: number, wide: number): number => lerp(narrow, wide, broad);
  return [[0, s.top], [s.w * at(0.36, 0.18), between(s, at(0.95, 0.94))], [s.w * at(0.8, 0.42), between(s, at(0.58, 0.32))], [s.w, between(s, at(0, 0.06))], [s.w * at(0.94, 0.97), under(s, at(0.4, 0.6))], [s.w * at(0.62, 0.78), s.bottom], [0, s.bottom]];
};
/** Ala volante: una curva continua de punta a punta, sin costado. */
const blended: Ring = (s) => [[0, s.top], [s.w * 0.26, between(s, 0.94)], [s.w * 0.6, between(s, 0.52)], [s.w, between(s, 0.04)], [s.w, under(s, 0.08)], [s.w * 0.56, under(s, 0.84)], [0, s.bottom]];

export const WARPLANE_HULLS: readonly HullForm[] = [
  { // Caza de dos motores.
    ring: strike, seat: [0.1, 0.44], side: 3, tops: [0, 1, 2],
    stations: [[-13, 5.2, 6.6, 2.6, -2.2], [-5, 6.4, 8.4, 3, -3], [2.4, 7, 9.6, 3.4, -3.4], [3.2, 12.4, 9.7, 4, -3.8], [13, 12.8, 9.2, 4, -3.8], [22, 11.8, 7.8, 3.6, -3.4], [29, 9.8, 6.4, 3.2, -2.6]],
    dress: (b, rows, hues) => {
      const neck = rows[2], mouth = rows[3], [wide, high, low, z] = [mouth[3].x, mouth[3].y, mouth[5].y, mouth[0].z], inner = neck[3].x;
      // Tomas de aire: un conducto de labio inclinado delante de cada motor, separado del fuselaje.
      const lip = z - 5, face: Panel = [v(inner + 0.3, high - 0.2, z - 0.5), v(wide - 0.2, high - 0.2, z - 0.5), v(wide * 0.86, low + 0.2, z - 0.5), v(inner + 0.3, low + 0.2, z - 0.5)];
      b.both(...face, 0x0c0e14);
      slab(b, [v(wide + 0.3, high, lip), v(wide + 0.3, high, z + 0.4), v(wide + 0.1, low + 1.4, z + 0.4), v(wide + 0.1, low + 1.4, lip + 3.4)], v(-0.7, 0, 0), [hues.hull, dark, metal]);
      slab(b, [v(wide + 0.1, low + 1.4, lip + 3.4), v(wide + 0.1, low + 1.4, z + 0.4), v(wide * 0.8, low, z + 0.4), v(wide * 0.8, low, lip + 4)], v(-0.4, 0.6, 0), [hues.deep, dark, metal]);
      slab(b, [v(wide * 0.8, low, lip + 4), v(wide * 0.8, low, z + 0.4), v(inner + 0.6, low, z + 0.4), v(inner + 0.6, low, lip + 4)], v(0, 0.6, 0), [hues.low, dark, metal]);
      slab(b, [v(inner + 1.2, high - 0.4, lip - 1.4), v(inner + 1.2, high - 0.4, z), v(inner + 1.2, low + 0.4, z), v(inner + 1.2, low + 0.4, lip + 2.6)], v(-0.5, 0, 0), [dark, hues.deep, hues.trim]);
      // Hombros: una lámina que nace junto a la cabina, se abre y acaba en la raíz del ala.
      const [front, waist] = [rows[0][3], rows[1][3]], shelf = high + 0.5, root = z + 11;
      const plan = [v(front.x - 0.4, shelf - 0.7, front.z + 0.5), v(waist.x + 2.6, shelf - 0.3, waist.z + 0.4), v(wide + 0.9, shelf, z - 0.6), v(wide + 1.5, shelf, root), v(inner - 1.6, shelf, root), v(waist.x - 1.4, shelf - 0.3, waist.z + 1)];
      slab(b, plan, v(0, -0.7, 0), [hues.lit, hues.low, hues.second]);
      const deck: Panel = [v(waist.x + 1, shelf, waist.z + 3), v(inner + 0.8, shelf, root - 1), v(wide + 0.8, shelf, root - 1), v(wide - 0.6, shelf, z - 1)];
      seam(b, deck, [0.3, 0.12, 0.92, 0.88], 0.28, hues.deep, LIFT.line);
      slab(b, [v(wide - 1.2, shelf - 0.1, z + 1), v(wide - 1.2, shelf - 0.1, z + 8), v(wide - 1.2, shelf + 1.9, z + 7.2), v(wide - 1.2, shelf + 1.9, z + 3.4)], v(-0.35, 0, 0), [hues.second, hues.secondDeep, hues.trim]);
      // Lomo: freno de aire, junta y rejillas de purga.
      for (const i of [3, 4]) seam(b, cell(rows, i, 0), [0.08, 0, 0.92, 0.86], 0.28, hues.deep, LIFT.line);
      for (const i of [3, 4, 5]) seam(b, cell(rows, i, 2), [0.1, 0.1, 0.9, 0.86], 0.26, hues.deep, LIFT.line);
      slats(b, cell(rows, 4, 1), [0.3, 0.2, 0.7, 0.8], 5);
      vent(b, cell(rows, 5, 2), [0.42, 0.46], 1.5);
      // Bandas de luz para volar en formación, y compuertas del costado.
      lit(b, cell(rows, 0, 3), [0.3, 0.1, 0.96, 0.34], hues.trim, LIFT.badge);
      lit(b, cell(rows, 4, 3), [0.3, 0.12, 0.7, 0.22], hues.trim, LIFT.badge);
      seam(b, cell(rows, 3, 3), [0.12, 0.14, 0.94, 0.86], 0.26, hues.deep, LIFT.line);
      patch(b, cell(rows, 5, 3), [0.2, 0.2, 0.9, 0.8], metalDark, LIFT.line);
      edge(b, rows.slice(3).map((row) => row[3]), 0.5, hues.second);
    },
  },
  { // Ala volante.
    ring: blended, seat: [0.16, 0.5], side: 2, tops: [0, 1, 2],
    stations: [[-13, 4.4, 3.7, 1.8, -0.5], [-8.4, 8.6, 5.4, 1.9, -1.3], [-2, 9.4, 6.5, 2, -1.8], [5, 9.4, 6.5, 2, -2], [12, 8.8, 5.9, 2, -1.8], [18, 7.4, 4.8, 2, -1.3], [26, 4, 3.4, 2, -0.3]],
    dress: (b, rows, hues, form) => {
      const span = rows[3][3].x, x = span * 0.7, z = rows[2][0].z, tail = rows[4][0].z, deck = (at: number, dz: number): number => form.deck(at, dz);
      // Jorobas de los motores: boca de labio dentado delante y caída suave detrás.
      const hump = (dz: number, half: number, rise: number): Rib => { const y = deck(x, dz); return [dz, [x - half, y - 0.6 + (deck(x - half, dz) - y) * 0.8], [x - half * 0.62, y + rise], [x + half * 0.62, y + rise * 0.86], [x + half, y - 0.8 + (deck(x + half, dz) - y) * 0.9]]; };
      const pod = body(b, [hump(z + 2, 3.3, 1.9), hump(z + 6, 3.5, 2.3), hump(z + 11, 3.3, 2), hump(tail, 2.8, 0.8)], (i, k) => (k === 1 ? (i % 2 ? hues.lit : hues.hull) : k === 0 ? hues.deep : hues.hull));
      const mouth: Panel = [v(pod[0][1].x, pod[0][1].y, z + 2.2), v(pod[0][2].x, pod[0][2].y, z + 2.2), v(pod[0][3].x, pod[0][3].y, z + 2.2), v(pod[0][0].x, pod[0][0].y, z + 2.2)];
      b.both(...mouth, 0x0a0c12);
      const [l, r] = [pod[0][1], pod[0][2]], teeth = 4;
      for (let i = 0; i < teeth; i++) {
        const at = (t: number, dz: number, dy = 0): Vec3 => v(lerp(l.x, r.x, t), lerp(l.y, r.y, t) + dy, l.z + dz), [t0, t1] = [i / teeth, (i + 1) / teeth];
        slab(b, [at(t0, 0.2), at((t0 + t1) / 2, -2, -0.3), at(t1, 0.2)], v(0, -0.5, 0), [hues.second, dark, metalDark]);
      }
      seam(b, cell(pod, 1, 1), [0.1, 0.12, 0.9, 0.88], 0.26, hues.deep, LIFT.line);
      seam(b, cell(pod, 2, 1), [0.1, 0.12, 0.8, 0.88], 0.26, hues.deep, LIFT.line);
      // Juntas en zigzag de lado a lado, y compuertas en el lomo.
      for (const i of [2, 3, 4]) for (const k of [0, 1, 2]) for (let n = 0; n < 3; n++) patch(b, cell(rows, i, k), [0.02 + (n % 2) * 0.05, n / 3, 0.07 + (n % 2) * 0.05, (n + 1) / 3], hues.deep, LIFT.line);
      seam(b, cell(rows, 3, 0), [0.24, 0, 0.9, 0.7], 0.26, hues.deep, LIFT.line);
      edge(b, rows.slice(0, 4).map((row) => row[3]), 0.55, hues.second);
      edge(b, rows.slice(4).map((row) => row[3]), 0.45, hues.low);
    },
  },
];

export const WARPLANE_NOSES: readonly Nose[] = [
  // Cono de radar, con su sonda.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[31, 0.03, 0.03, -h * 0.34], [28, 0.17, 0.19, -h * 0.32], [22, 0.42, 0.44, -h * 0.26], [14, 0.68, 0.7, -h * 0.17], [6, 0.89, 0.91, -h * 0.06]], metal, (row, strip) => (row < 3 ? (strip === 0 ? shade(hues.second, 1.12) : strip < 4 ? hues.second : hues.secondDeep) : undefined));
    edge(b, rows[3].slice(0, 6), 0.4, metalDark);
    const tip = y - h * 0.34;
    b.beam(v(0, tip, z - 30 * k), v(0, tip, z - 37 * k), 0.32, 0.32, metal, metal, false);
    // Cañón en el lomo, y sondas y antenas a los lados.
    for (let i = 0; i < 3; i++) patch(b, cell(rows, 4, 0), [0.16 + i * 0.22, 0, 0.3 + i * 0.22, 0.4], dark, LIFT.line);
    seam(b, cell(rows, 3, 2), [0.24, 0.12, 0.92, 0.86], 0.24, hues.deep, LIFT.line);
    seam(b, cell(rows, 4, 2), [0.1, 0.12, 0.86, 0.86], 0.24, hues.deep, LIFT.line);
    b.beam(v(w * 0.72, y - h * 0.3, z - 11 * k), v(w * 0.72 + 1.4, y - h * 0.4, z - 12.4 * k), 0.4, 0.3, metalDark);
    return rows;
  },
  // Pirámide: dos pasos rectos y una punta.
  ({ b, hues, k, z, y, h, taper }) => {
    const rows = taper([[28, 0.03, 0.04, -h * 0.42], [13, 0.54, 0.5, -h * 0.26]], hues.deep);
    edge(b, rows.map((row) => row[3]), 0.42, hues.second);
    edge(b, rows.map((row) => row[1]), 0.3, hues.low);
    for (const i of [0, 1]) for (let n = 0; n < 3; n++) patch(b, cell(rows, i, 1), [0.9 - (n % 2) * 0.05, 0.1 + n * 0.26, 0.93 - (n % 2) * 0.05, 0.36 + n * 0.26], hues.low, LIFT.line);
    // Cuatro sondas en la punta, como agujas.
    for (const [x, dy, long] of [[0.9, 0, 5], [2.6, -0.2, 4]] as const) b.beam(v(x, y - h * 0.42 + dy, z - (28 - x * 3) * k), v(x, y - h * 0.42 + dy, z - (28 - x * 3 + long) * k), 0.26, 0.26, metal);
    return rows;
  },
  // Chato: una cuña corta que sigue el borde de delante.
  ({ b, hues, h, taper }) => {
    const rows = taper([[5.4, 0.06, 0.1, -h * 0.36], [2.6, 0.58, 0.56, -h * 0.16]], hues.second);
    edge(b, rows.map((row) => row[3]), 0.5, hues.second);
    return rows;
  },
];

export const WARPLANE_COCKPITS: ReadonlyArray<(seat: Seat) => void> = [
  // Gota de cristal, con un solo arco y el lomo que sigue detrás.
  ({ b, hues, z, w, glass, frame }) => {
    const wide = Math.min(w, 4.2), rows = glazing(b, glass([[z - 11, 0.1, wide * 0.36], [z - 8.4, 1.9, wide * 0.7], [z - 4.6, 4, wide * 0.94], [z - 0.4, 4.9, wide], [z + 4, 4.7, wide * 0.98], [z + 8, 3.7, wide * 0.86], [z + 14, 1.9, wide * 0.6], [z + 21, 0.2, wide * 0.34]]), {
      tint: hues.glass, frame: hues.deep, size: 0.6, posts: [2, 5], opaque: (row, strip) => (row > 4 ? (strip === 0 ? hues.lit : hues.hull) : undefined),
    });
    // Reflejo largo a un lado del cristal, y antenas en el lomo.
    patch(b, cell(rows, 2, 1), [0.1, 0.12, 0.9, 0.34], shade(hues.glass, 1.7), LIFT.line);
    patch(b, cell(rows, 3, 1), [0, 0.12, 0.7, 0.3], shade(hues.glass, 1.7), LIFT.line);
    seam(b, cell(rows, 5, 1), [0.1, 0.1, 0.9, 0.9], 0.24, hues.deep, LIFT.line);
    const y = frame.deck(0, z + 15) + 1.4;
    slab(b, [v(0.2, y, z + 13), v(0.2, y, z + 16), v(0.2, y + 1.9, z + 16.4), v(0.2, y + 1.9, z + 15)], v(-0.4, 0, 0), [hues.second, hues.second, hues.trim], true);
  },
  // Caras planas: techo macizo, cristales dorados y marcos en diente de sierra.
  ({ b, hues, z, w, frame }) => {
    const wide = Math.min(w, 5), deck = (x: number, dz: number): number => frame.deck(x, z + dz), rib = (dz: number, high: number, top: number, foot: number): Rib => [z + dz, [0, deck(0, dz) + high], [top, deck(0, dz) + high * 0.97], [foot, Math.min(deck(foot, dz), deck(0, dz)) - 0.3]];
    const rows = glazing(b, [rib(-10, 0.1, wide * 0.3, wide * 0.52), rib(-3, 5.2, wide * 0.4, wide), rib(4, 5.8, wide * 0.42, wide * 1.04), rib(15, 0.2, wide * 0.3, wide * 0.6)], {
      tint: hues.glass, frame: hues.deep, size: 0.9, posts: [0, 1, 2], opaque: (row, strip) => (row === 2 ? (strip ? hues.deep : hues.hull) : row === 1 && strip === 0 ? hues.lit : undefined),
    });
    edge(b, rows.map((row) => row[1]), 0.8, hues.deep);
    for (const n of [0.3, 0.62]) edge(b, [v(lerp(rows[1][1].x, rows[1][2].x, 0.04), lerp(rows[1][1].y, rows[1][2].y, 0.04), lerp(rows[1][1].z, rows[2][1].z, n)), v(lerp(rows[1][1].x, rows[1][2].x, 1), rows[1][2].y, lerp(rows[1][2].z, rows[2][2].z, n + 0.12))], 0.6, hues.deep);
    b.boxes(0, rows[2][0].y + 0.3, z + 3.4, 0.9, 0.7, 2.4, hues.second, hues.trim);
  },
  // Puente de mando: cuatro cristales anchos que dan la vuelta al frente.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w, 5.4), rows = glazing(b, glass([[z - 7, 0.1, wide * 0.62], [z - 4.8, 1.3, wide * 0.86], [z - 1.2, 3, wide], [z + 4, 3.2, wide], [z + 11, 2, wide * 0.8], [z + 18, 0.2, wide * 0.44]]), {
      tint: hues.glass, frame: hues.deep, size: 0.5, opaque: (row, strip) => (row === 1 && strip < 2 ? undefined : row === 2 && strip === 1 ? undefined : strip === 0 ? hues.lit : strip === 1 ? hues.hull : hues.deep),
    });
    for (const i of [1, 2]) edge(b, rows[i].slice(0, 3), 0.6, hues.deep);
    edge(b, [v(0, rows[1][0].y, rows[1][0].z), v(0, rows[2][0].y, rows[2][0].z)], 0.7, hues.deep);
    edge(b, [rows[1][1], rows[2][1], rows[3][1]], 0.6, hues.deep);
    edge(b, [rows[1][2], rows[2][2], rows[3][2]], 0.6, hues.deep);
    edge(b, rows[3].slice(0, 3), 0.5, hues.deep);
    for (const k of [0, 1]) seam(b, cell(rows, 3, k), [0.12, 0.12, 0.88, 0.88], 0.26, hues.deep, LIFT.line);
    grille(b, cell(rows, 4, 0), [0.1, 0.1, 0.5, 0.7], 3, 3);
  },
];
