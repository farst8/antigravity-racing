import { clamp } from '../../../math/vec3';
import { darkNozzle } from '../../ships/parts';
import { slab } from '../../ships/forms';
import type { Nozzle } from '../../ships/shipBuilder';
import { v } from '../../ships/shipBuilder';
import type { Bay } from '../engines';
import { CHROME, glowing } from '../fittings';
import type { Works } from '../frame';
import { COAL, REACH, dark, metal, metalDark, white } from '../frame';

/** Motores que recuerdan a vehículos de leyenda: los que van en la popa de cada casco, y los que se montan aparte. */

/** Campana de cohete, con sus nervios. */
function bell({ b }: Pick<Bay, 'b'>, x: number, y: number, z: number, r: number, long: number): Nozzle {
  b.turned(x, y, [[z - long, r * 0.42], [z - long * 0.72, r * 0.36], [z - long * 0.4, r * 0.72], [z, r * 1.06], [z - long * 0.1, r * 0.9], [z - long * 0.6, r * 0.3], [z - long * 0.6, 0.05]], 10, (seg, face) => (seg > 3 ? dark : seg === 3 ? 0x6a5a50 : face % 2 ? 0x8d8078 : 0x5c524e), false);
  return { x, y, z, radius: r * 0.9 };
}

/** Los de la popa: van detrás de los de carreras, en el orden del catálogo. Los que se montan aparte dan aquí una lista vacía. */
export const LEGEND_ENGINES: ReadonlyArray<(bay: Bay) => Nozzle[]> = [
  // Cohete lunar: tambor ajedrezado y cuatro campanas.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, r = clamp(Math.max(w * 0.7, h * 0.98), 3.4, twin ? 4.6 : 9) * k, end = z + 6.4 * k;
    b.turned(0, y, [[z - 8, r * 0.7], [z - 4, r], [z + 1.4 * k, r], [z + 1.6 * k, r * 1.06], [z + 4.4 * k, r * 1.06], [z + 4.6 * k, r * 0.9], [z + 4 * k, 0.05]], 12, (seg, face) => (seg === 1 ? (Math.floor(face / 3) % 2 ? COAL : white) : seg === 3 ? (Math.floor(face / 3) % 2 ? white : COAL) : seg > 4 ? metalDark : seg === 0 ? hues.trim : metal), false);
    const each = r * 0.42, off = r * 0.5;
    const spots = twin ? [[0, off], [0, -off]] as const : [[-off, off], [off, off], [-off, -off], [off, -off]] as const;
    return spots.map(([x, dy]) => bell(bay, x, y + dy, end + 4 * k, each * 1.04, 7 * k));
  },
  () => [],
  // Fuera borda.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, x = twin ? 0 : Math.max(2.6 * k, w * 0.52), top = y + h, low = y - h * 0.5 - 1.6 * k, back = z + 4.6 * k;
    for (const side of twin ? [0] : [-x, x]) {
      // Capota, columna y torpedo con su aleta.
      const half = 2.1 * k, cowl = (grow: number, high: number, base: number): ReadonlyArray<readonly [number, number]> => [[0, high], [half * 0.7 * grow, high - 0.3], [half * grow, high - 1.6 * k], [half * 0.94 * grow, base], [0, base]];
      b.loftAt(side, [{ z: back - 4.4 * k, outline: cowl(0.6, top + 2.2 * k, top - 1) }, { z: back - 3.4 * k, outline: cowl(0.96, top + 3.8 * k, top - 1.4 * k) }, { z: back + 1.6 * k, outline: cowl(1, top + 3.9 * k, top - 1.6 * k) }, { z: back + 3 * k, outline: cowl(0.7, top + 2.4 * k, top - 0.8 * k) }], (seg, strip) => (strip === 2 ? hues.second : strip === 0 ? hues.lit : seg === 1 ? hues.hull : hues.deep));
      b.box(side, top + 1.2 * k, back + 3.1 * k, half * 1.2, 2.4 * k, 0.4, COAL);
      b.box(side, (top + low) / 2, back - 0.6 * k, 1.5 * k, top - low, 3.4 * k, metalDark, metal);
      b.box(side, y + h * 0.4, z + 0.8, 3 * k, 2 * k, 2.4, metal, metalDark);
      b.turned(side, low, [[back - 4.4 * k, 0.1], [back - 3 * k, 1.2 * k], [back + 1.4 * k, 1.4 * k]], 9, (_, face) => (face % 2 ? metal : metalDark), false);
      b.box(side, low - 1.7 * k, back - 0.4 * k, 0.5, 2 * k, 2.6 * k, metalDark);
      darkNozzle(b, side, low, back + 3.4 * k, 1.5 * k);
    }
    return (twin ? [0] : [-x, x]).map((side) => ({ x: side, y: low, z: back + 3.4 * k, radius: 1.5 * k }));
  },
  () => [],
];

/** Dos tubos de luz sobre sus pilones. */
export function buildPylons({ b, frame, hues }: Works, k: number): Nozzle[] {
  const { stern, offset } = frame, z = stern.z, r = 2.5 * k, x = Math.min(Math.max(8, offset + stern.w * 0.86) + 2.4 * k, REACH - r * 1.3), y = frame.deck(Math.min(x, offset + stern.w * 0.9), z - 8) + 7 * k, foot = Math.min(x - 2, offset + stern.w * 0.62);
  b.turned(x, y, [[z - 24 * k, r * 0.94], [z - 22 * k, r * 1.08], [z - 6 * k, r], [z + 3 * k, r * 0.8], [z + 6 * k, r * 0.66]], 10, (seg, face) => (seg === 0 ? hues.trim : seg === 3 ? metalDark : face % 5 === 0 ? hues.second : face % 2 ? hues.hull : hues.lit));
  // Proa encendida del tubo, y la banda de luz por el lado de dentro.
  glowing(b, x, y, [[z - 24 * k, r * 0.92], [z - 25.4 * k, r * 0.72], [z - 26.2 * k, r * 0.3], [z - 26.3 * k, 0.05]], 10, (seg, face) => (seg === 0 ? 0xff5a3c : face % 2 ? 0xff8a50 : 0xffb070));
  for (let i = 0; i < 6; i++) b.lamp(x - r * 0.96, y + 0.2, z - (19.4 - i * 3) * k, 0.7, r * 0.5, 2.4 * k, i % 2 ? 0x59b8ff : 0x7ccaff);
  b.lamp(x + r * 1.04, y - 0.2, z - 12 * k, 0.4, 0.4, 14 * k, 0x59b8ff);
  slab(b, [v(foot, frame.deck(foot, z - 14 * k) - 0.6, z - 14 * k), v(foot, frame.deck(foot, z - 5 * k) - 0.6, z - 5 * k), v(x - r * 0.4, y - r * 0.5, z - 1 * k), v(x - r * 0.4, y - r * 0.5, z - 8 * k)], v(-0.9, -0.4, 0), [hues.hull, hues.deep, hues.trim]);
  return [-x, x].map((px) => { darkNozzle(b, px, y, z + 7 * k, r * 0.7); return { x: px, y, z: z + 7 * k, radius: r * 0.7 }; });
}

/** Ocho cilindros en uve sobre la popa, sin capó. */
export function buildBlock({ b, frame, hues }: Works, k: number): Nozzle[] {
  const { stern, offset } = frame, z = stern.z - 9 * k, y = Math.max(frame.deck(0, z), frame.deck(0, z + 5 * k)) + 0.6, long = 11 * k;
  b.box(0, y + 1.4 * k, z, 6 * k, 3.4 * k, long, metalDark, metal);
  // Dos bancadas inclinadas con sus tapas cromadas.
  for (const n of [0, 1, 2, 3]) b.beam(v(2.4 * k, y + 2.6 * k, z - (3.9 - n * 2.6) * k), v(4.4 * k, y + 4.9 * k, z - (3.9 - n * 2.6) * k), 1.9 * k, 2 * k, metal, metal);
  b.beam(v(4.6 * k, y + 5.2 * k, z - 5.2 * k), v(4.6 * k, y + 5.2 * k, z + 5.2 * k), 2.5 * k, 1.5 * k, hues.trim, CHROME);
  // Compresor con sus bocas, y la correa delante.
  b.box(0, y + 5.4 * k, z + 0.4, 4 * k, 3 * k, 7.6 * k, CHROME, metal);
  for (let i = 0; i < 4; i++) b.box(0, y + 5.4 * k, z - (3 - i * 2) * k, 4.2 * k, 3.2 * k, 0.5, metalDark, metalDark);
  b.box(0, y + 7.8 * k, z - 0.4, 4.4 * k, 2 * k, 5.4 * k, hues.second, hues.trim);
  for (const dz of [-1.6, 0.2, 2]) b.box(0, y + 7.9 * k, z + dz * k - 0.4, 3.6 * k, 1.6 * k, 1.1 * k, dark, dark);
  b.box(0, y + 7.8 * k, z - 3.3 * k, 3.6 * k, 1.3 * k, 0.4, dark);
  for (const [cy, r] of [[5.4, 1.5], [1.4, 2]] as const) b.turned(0, y + cy * k, [[z - long * 0.5 - 0.2, r * k], [z - long * 0.5 - 1.2, r * k], [z - long * 0.5 - 1.3, 0.05]], 10, (seg) => (seg ? CHROME : COAL), false);
  b.boxes(1.6 * k, y + 3.4 * k, z - long * 0.5 - 0.7, 0.4, 4.2 * k, 0.8, COAL);
  // Un colector por cilindro, que se juntan en un escape a cada lado.
  const x = Math.min(Math.max(7 * k, offset + stern.w * 0.72), 21), end = stern.z + 5 * k, exhaust = y + 1.8 * k;
  for (let i = 0; i < 4; i++) b.pipe([v(4.8 * k, y + 3.8 * k, z - (3.9 - i * 2.6) * k), v(x * 0.94, y + 3.6 * k, z - (3 - i * 2.6) * k), v(x, exhaust, z + (0.4 + i * 1.9) * k)], 1.1 * k, i % 2 ? CHROME : metal);
  b.turned(x, exhaust, [[z - 1, 0.9 * k], [z + 3, 1.7 * k], [end - 4 * k, 1.8 * k]], 9, (_, face) => (face % 2 ? CHROME : metal));
  return [-x, x].map((px) => { darkNozzle(b, px, exhaust, end, 1.7 * k); return { x: px, y: exhaust, z: end, radius: 1.7 * k }; });
}
