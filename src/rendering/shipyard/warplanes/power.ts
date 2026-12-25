import type { Vec3 } from '../../../math/vec3';
import { clamp } from '../../../math/vec3';
import { slab } from '../../ships/forms';
import type { EnergyArc, Nozzle, Section } from '../../ships/shipBuilder';
import { v } from '../../ships/shipBuilder';
import type { Bay } from '../engines';
import type { Works } from '../frame';
import { COAL, dark, metal, metalDark, white } from '../frame';

/** Motores y añadidos de los aviones de combate de los años ochenta. */

/** Acero quemado de los pétalos, que alterna. */
const [SCORCHED, BURNT, BLUED] = [0x7d7470, 0x57504f, 0x5b6276];

/** Tobera de poscombustión: aro, pétalos que se cierran hacia atrás y el fondo oscuro. */
function petals({ b }: Bay, x: number, y: number, z: number, r: number): Nozzle {
  b.turned(x, y, [[z - r * 2.6, r * 1.02], [z - r * 2.4, r * 1.2], [z - r * 1.5, r * 1.24], [z - r * 1.4, r * 1.14], [z - r * 0.5, r * 1.12], [z, r * 0.92], [z - r * 0.1, r * 0.82], [z - r * 1.3, r * 0.7], [z - r * 1.3, 0.05]], 14,
    (seg, face) => (seg < 2 ? (face % 7 === 0 ? COAL : metalDark) : seg === 2 ? metal : seg < 5 ? (face % 2 ? SCORCHED : seg === 3 ? BLUED : BURNT) : seg === 5 ? metal : seg === 6 ? (face % 2 ? 0x2a2628 : 0x1a181c) : dark), false);
  return { x, y, z: z - r * 0.3, radius: r * 0.86 };
}

export const WARPLANE_ENGINES: ReadonlyArray<(bay: Bay) => Nozzle[]> = [
  // Dos toberas de pétalos.
  (bay) => {
    const { k, z, y, w, h, twin } = bay, r = clamp(Math.min(w * 0.4, h * 0.8), 2.1, 3.9) * k, end = z + r * 1.9;
    return (twin ? [0] : [-1, 1]).map((side) => petals(bay, side * Math.max(w * 0.46, r * 1.26), y, end, r));
  },
  // Enterrados en el lomo: se montan aparte.
  () => [],
  // Rendija: el casco se aplasta hasta quedar en una ranura larga, con su labio de losetas.
  ({ b, hues, k, z, y, w, h }) => {
    const half = clamp(w * 0.94, 5, 15), lip = z + 5.4 * k, gap = 0.9 * k, box = (at: number, wide: number, high: number): Section => ({ z: at, outline: [[0, y + high], [wide * 0.86, y + high], [wide, y], [wide * 0.86, y - high], [0, y - high]] });
    b.loft([box(z - 2, w * 0.97, h * 0.9), box(z + 1, w * 0.96, h * 0.78), box(lip, half, gap + 0.6)], (seg, strip) => (strip === 0 ? (seg ? hues.hull : hues.lit) : strip === 1 ? hues.deep : hues.low));
    b.both(v(0, y + gap, lip - 0.4), v(half * 0.88, y + gap, lip - 0.4), v(half * 0.88, y - gap, lip - 0.4), v(0, y - gap, lip - 0.4), dark);
    const edge = half * 0.86, tiles = Math.max(3, Math.round(edge / 2.4));
    slab(b, [v(0, y + gap + 0.6, lip - 0.8), v(edge, y + gap + 0.6, lip - 0.8), v(edge, y + gap + 0.6, lip + 0.5), v(0, y + gap + 0.6, lip + 0.5)], v(0, -0.6, 0), [hues.second, dark, metalDark]);
    for (let i = 0; i < tiles; i++) {
      const [x0, x1] = [(edge * i) / tiles, (edge * (i + 1)) / tiles];
      b.boxes(x1 - 0.2, y, lip - 0.6, 0.3, gap * 2, 1.6, metalDark);
      slab(b, [v(x0, y - gap, lip - 1), v(x1 - 0.12, y - gap, lip - 1), v(x1 - 0.12, y - gap - 0.4, lip + 3 * k), v(x0, y - gap - 0.4, lip + 3 * k)], v(0, -0.5, 0), [i % 2 ? SCORCHED : BURNT, COAL, metalDark]);
    }
    return [{ x: 0, y, z: lip + 0.4, radius: 0.85 * k, wide: edge * 0.94 }];
  },
];

/** Dos salidas planas sobre la cubierta, con la chapa de detrás tostada: desde abajo no se ven. */
export function buildBuried({ b, frame, hues }: Works, k: number): Nozzle[] {
  const { stern } = frame, mouth = stern.z - 9.4, x = Math.max(4.4 * k, frame.offset || frame.station(mouth).w * 0.74), half = 3.2 * k, deck = (dx: number, z: number): number => frame.deck(x + dx, z), y = deck(0, mouth) + 1.05 * k;
  const section = (z: number, wide: number, high: number): ReadonlyArray<readonly [number, number]> => { const base = deck(0, z); return [[0, base + high], [wide * 0.82, base + high * 0.92], [wide, base - 1.2]]; };
  for (const side of [x, -x]) b.loftAt(side, [{ z: mouth - 14 * k, outline: section(mouth - 14 * k, half * 0.7, 0.1) }, { z: mouth - 7 * k, outline: section(mouth - 7 * k, half * 1.1, 2.1 * k) }, { z: mouth - 1, outline: section(mouth - 1, half * 1.14, 2.1 * k) }, { z: mouth, outline: section(mouth, half * 1.1, 1.9 * k) }], (seg, strip) => (seg === 2 ? metalDark : strip === 0 ? (seg ? hues.hull : hues.lit) : hues.deep));
  b.boxes(x, y - 0.1, mouth - 0.5, half * 2.04, 1.7 * k, 0.9, dark);
  for (let i = -2; i <= 2; i++) b.boxes(x + (i * half) / 2.7, y - 0.1, mouth - 0.1, 0.32, 1.6 * k, 1.4, metalDark);
  // Chapa tostada detrás de la salida: tres tonos, de más a menos quemada, hasta el borde.
  const reach = stern.z - mouth - 0.6;
  [BURNT, SCORCHED, metalDark].forEach((color, i) => {
    // Se estrecha hacia el eje, como la cola de un ala volante.
    const side = (step: number, out: number): Vec3 => { const t = step / 3, z = mouth + 0.1 + reach * t, dx = out * half * (1 - t * 0.44) - x * t * 0.24; return v(x + dx, deck(dx, z) + 0.3, z); };
    slab(b, [side(i, -1), side(i, 1), side(i + 1, 1), side(i + 1, -1)], v(0, -0.6, 0), [color, dark, COAL]);
  });
  return [-x, x].map((px) => ({ x: px, y, z: mouth + 0.6, radius: 1.1 * k, wide: half * 0.9 }));
}

export const WARPLANE_EXTRAS: ReadonlyArray<(works: Works) => EnergyArc | void> = [
  // Dos proyectiles a cada lado, pegados a la quilla del casco.
  ({ b, frame, hues }) => {
    const z = frame.along(0.58), { bottom, side } = frame.station(z), edge = frame.flank(z).x, y = side + (bottom - side) * 0.8;
    b.beam(v(edge - 3, y + 0.8, z), v(edge + 3.4, y - 0.6, z), 5, 0.8, metalDark, hues.deep);
    for (const [x, dy, dz] of [[edge + 0.2, -1.6, -1], [edge + 3.4, -1.5, 2]] as const) {
      b.turned(x, y + dy, [[z + dz - 13, 0.05], [z + dz - 11.4, 0.62], [z + dz - 9.6, 0.92], [z + dz + 8.6, 0.92], [z + dz + 9.4, 0.66], [z + dz + 9, 0.05]], 8, (seg, face) => (seg < 2 ? hues.trim : seg === 2 ? (face % 2 ? white : 0xd6dae2) : metalDark));
      b.turned(x, y + dy, [[z + dz - 5.4, 0.98], [z + dz - 4.6, 0.98]], 8, () => hues.second);
      for (const turn of [-1, 1]) b.beam(v(x + turn * 0.6, y + dy, z + dz + 6.6), v(x + turn * 1.9, y + dy + 1.3, z + dz + 8.4), 0.26, 2.2, metalDark, hues.second);
    }
  },
];
