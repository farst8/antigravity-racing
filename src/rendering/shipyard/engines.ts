import { clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { darkNozzle, drumNozzle, slot } from '../ships/parts';
import type { Nozzle, ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Hues, Works } from './frame';
import { COAL, dark, metal, metalDark } from './frame';

/** La popa de un casco, donde se montan los motores: todo contado desde su propio eje. */
export interface Bay {
  readonly b: ShipBuilder; readonly hues: Hues;
  readonly k: number;
  readonly z: number; readonly y: number;
  /** Semiancho y semialto de la popa. */
  readonly w: number; readonly h: number;
  /** Hay otro casco igual al lado, con sus propios motores. */
  readonly twin: boolean;
}

const jet = ({ b }: Bay, x: number, y: number, z: number, radius: number): Nozzle => {
  if (radius > 3) drumNozzle(b, x, y, z, radius);
  else darkNozzle(b, x, y, z, radius);
  return { x, y, z, radius };
};
/** Uno a cada lado del eje. */
const pair = (bay: Bay, x: number, y: number, z: number, radius: number): Nozzle[] => [-x, x].map((side) => jet(bay, side, y, z, radius));

/** Número de los que van fuera del casco. */
const NACELLES = 5, TRIPLE = 2;
/** Lo que va en la popa de cada casco. Los que van fuera de él devuelven una lista vacía: se montan en `buildPods`. */
export const ENGINES: ReadonlyArray<(bay: Bay) => Nozzle[]> = [
  // Uno.
  (bay) => { const { k, z, y, w, h } = bay; return [jet(bay, 0, y, z + 5 * k, clamp(Math.min(w * 0.6, h * 0.9), 2.6, 6.4) * k)]; },
  // Dos.
  (bay) => { const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.32, h * 0.66), 2, 4.8) * k; return twin ? [jet(bay, 0, y, z + 4 * k, radius * 1.4)] : pair(bay, Math.max(w * 0.46, radius * 1.3), y, z + 4 * k, radius); },
  // Tres, en triángulo.
  (bay) => {
    const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.26, h * 0.48), 1.9, 3.8) * k;
    if (twin) return [jet(bay, 0, y, z + 4 * k, radius * 1.3)];
    return [...pair(bay, Math.max(w * 0.5, radius * 1.6), y - h * 0.3, z + 3 * k, radius), jet(bay, 0, y + h * 0.42, z + 4 * k, radius)];
  },
  // Cuatro.
  (bay) => {
    const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.26, h * 0.4), 1.5, 3) * k, x = Math.max(w * 0.4, radius * 1.4), rise = Math.max(h * 0.44, radius * 1.3);
    return [rise, -rise].flatMap((dy) => (twin ? [jet(bay, 0, y + dy * 0.9, z + 3 * k, radius)] : pair(bay, x, y + dy, z + 3 * k, radius)));
  },
  // Ranura.
  ({ b, hues, k, z, y, w, h }) => {
    const radius = clamp(h * 0.34, 1.3, 2.6) * k, wide = clamp(w * 0.66, 3, 13);
    slot(b, 0, y, z + 4.4, wide, radius, hues.second);
    return [{ x: 0, y, z: z + 3, radius: radius * 0.9, wide }];
  },
  () => [],
  // Tambor: un cilindro de ocho caras, tan ancho como la popa.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, r = clamp(Math.max(w * 0.5, h * 0.96), 4, twin ? 5.4 : 9) * k, end = z + 9 * k;
    b.turned(0, y, [[z - 8, r * 0.9], [z - 1, r], [z - 0.8, r * 1.1], [z + 2 * k, r * 1.1], [z + 2.2 * k, r], [z + 6 * k, r * 0.94]], 8, (seg, face) => (seg === 2 ? hues.trim : seg > 2 ? (face % 2 ? COAL : metalDark) : face % 2 ? hues.second : hues.secondDeep), false);
    return [jet(bay, 0, y, end, r * 0.74)];
  },
  // Cuatro en fila.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.17, h * 0.46), 1.3, 2.7) * k, gap = Math.max(w * 0.4, radius * 2.8);
    b.boxes(0, y, z + 1.4, (twin ? 1 : 3) * gap + radius * 4, radius * 3.2, 3.4, hues.second, hues.trim);
    return (twin ? [0.5] : [0.5, 1.5]).flatMap((n) => pair(bay, gap * n, y, z + 4.4 * k, radius));
  },
];

/** Los motores que van fuera del casco: una góndola de ocho caras en cada costado. */
export function buildPods({ b, frame, hues, plan }: Works): Nozzle[] {
  if (plan.engines !== NACELLES) return [];
  const k = SIZE_FACTORS[plan.engineSize], z = frame.stern.z, r = 4.4 * k, { x: flank, y: side } = frame.flank(z - 8), x = Math.min(flank + r * 0.9, 33 - r * 1.1), y = side + 1;
  b.turned(x, y, [[z - 24 * k, r * 0.86], [z - 20 * k, r * 1.06], [z - 16 * k, r * 1.06], [z - 15.8 * k, r * 1.14], [z - 12 * k, r * 1.14], [z - 11.8 * k, r * 1.04], [z - 1, r], [z + 1, r * 0.84]], 8, (seg, face) => (seg < 2 ? (face % 2 ? hues.hull : hues.lit) : seg === 3 ? hues.trim : seg === 2 || seg === 4 ? COAL : seg === 5 ? (face % 2 ? hues.second : hues.secondDeep) : metalDark));
  // Boca: hueco oscuro con sus láminas.
  b.turned(x, y, [[z - 24 * k, r * 0.86], [z - 20 * k, r * 0.7], [z - 20 * k, 0.05]], 8, () => dark);
  for (const dy of [-0.4, 0, 0.4]) b.boxes(x, y + dy * r, z - 23 * k, r * 1.4, 0.5, 1, dy ? metalDark : metal);
  for (const dz of [-15, -5]) b.beam(v(frame.flank(z + dz * k).x - 2, side, z + dz * k), v(x - r * 0.6, y, z + dz * k), 4.4, 2, hues.second, hues.trim);
  return [-x, x].map((px) => { darkNozzle(b, px, y, z + 3 * k, r * 0.72); return { x: px, y, z: z + 3 * k, radius: r * 0.72 }; });
}

/** Los motores de la popa de un casco. */
export function buildEngines({ b, frame: { stern, twin }, hues, plan }: Works): Nozzle[] {
  const { z, w, top, side, bottom } = stern, high = (top + side) / 2;
  return ENGINES[plan.engines]({ b, hues, k: SIZE_FACTORS[plan.engineSize], z, y: (high + bottom) / 2 + 0.2, w, h: (high - bottom) / 2, twin });
}

/** Con tres motores y dos cascos, el tercero va en el puente. */
export function buildBridgeEngine({ b, frame, plan }: Works): Nozzle[] {
  if (plan.engines !== TRIPLE) return [];
  const last = frame.bridge[frame.bridge.length - 1], y = (last.top + last.bottom) / 2, radius = 2.4 * SIZE_FACTORS[plan.engineSize], z = last.z + 4;
  darkNozzle(b, 0, y, z, radius);
  return [{ x: 0, y, z, radius }];
}
