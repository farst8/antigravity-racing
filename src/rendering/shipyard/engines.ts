import { clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { darkNozzle, drumNozzle, slot } from '../ships/parts';
import type { Nozzle, ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Hues, Works } from './frame';
import { COAL, dark, metal, metalDark } from './frame';
import { LEGEND_ENGINES, buildBlock, buildPylons } from './legends/engines';
import { WARPLANE_ENGINES, buildBuried } from './warplanes/power';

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

/** Lo que va en la popa de cada casco. Los que van fuera de él devuelven una lista vacía: se montan en `buildPods`. */
export const ENGINES: ReadonlyArray<(bay: Bay) => Nozzle[]> = [
  // Uno.
  (bay) => { const { k, z, y, w, h } = bay; return [jet(bay, 0, y, z + 5 * k, clamp(Math.min(w * 0.72, h * 0.86), 2.4, 6) * k)]; },
  // Dos.
  (bay) => { const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.36, h * 0.6), 1.7, 4.4) * k; return twin ? [jet(bay, 0, y, z + 4 * k, radius * 1.3)] : pair(bay, Math.max(w * 0.5, radius * 1.3), y, z + 4 * k, radius); },
  // Tres.
  (bay) => {
    const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.36, h * 0.66), 1.9, 4.8) * k;
    if (twin) return [jet(bay, 0, y, z + 4 * k, radius)];
    return [...pair(bay, Math.max(w * 0.66, radius * 1.9), y - h * 0.16, z + 2.6 * k, radius * 0.62), jet(bay, 0, y + h * 0.1, z + 6 * k, radius)];
  },
  // Cuatro.
  (bay) => {
    const { k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.3, h * 0.4), 1.4, 3) * k, x = Math.max(w * 0.48, radius * 1.3), rise = Math.max(h * 0.44, radius * 1.25);
    return [rise, -rise].flatMap((dy) => (twin ? [jet(bay, 0, y + dy * 0.9, z + 3 * k, radius)] : pair(bay, x, y + dy, z + 3 * k, radius)));
  },
  // Ranura.
  ({ b, hues, k, z, y, w, h }) => {
    const radius = clamp(h * 0.36, 1.2, 2.6) * k, wide = clamp(w * 0.7, 2.6, 12);
    slot(b, 0, y, z + 4.4, wide, radius, hues.second);
    return [{ x: 0, y, z: z + 3, radius: radius * 0.9, wide }];
  },
  () => [],
  // Cohete.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, r = clamp(Math.max(w * 0.62, h * 0.94), 3.4, twin ? 4.8 : 8.4) * k, end = z + 11 * k;
    b.turned(0, y, [[z - 9, r * 0.5], [z - 7, r * 0.96], [z - 2, r], [z - 1.8, r * 1.1], [z, r * 1.1], [z + 0.2, r], [z + 5 * k, r], [z + 5.2 * k, r * 1.08], [z + 6.6 * k, r * 1.08], [z + 7 * k, r * 0.86]], 14, (seg, face) => (seg === 3 || seg === 7 ? hues.trim : seg === 8 ? COAL : seg === 5 ? (face % 2 ? hues.second : hues.secondDeep) : face % 2 ? hues.hull : hues.deep), false);
    for (const x of [r * 0.96]) b.pipe([v(x, y + r * 0.5, z - 6), v(x + 0.6, y + r * 0.4, z), v(x, y + r * 0.4, z + 5 * k)], 0.8, metal);
    return [jet(bay, 0, y, end, r * 0.74)];
  },
  // Uno encima de otro.
  (bay) => { const { k, z, y, w, h } = bay, radius = clamp(Math.min(w * 0.6, h * 0.56), 1.8, 4.2) * k, rise = Math.max(h * 0.5, radius * 1.2); return [jet(bay, 0, y - rise, z + 3 * k, radius), jet(bay, 0, y + rise, z + 5 * k, radius)]; },
  () => [],
  // Batería.
  (bay) => {
    const { b, hues, k, z, y, w, h, twin } = bay, radius = clamp(Math.min(w * 0.2, h * 0.5), 1.1, 2.6) * k, gap = Math.max(w * 0.44, radius * 2.7);
    b.boxes(0, y, z + 1.4, (twin ? 1 : 3) * gap + radius * 4, radius * 3.2, 3, hues.second, hues.trim);
    return (twin ? [0.5] : [0.5, 1.5]).flatMap((n) => pair(bay, gap * n, y, z + 4.4 * k, radius));
  },
  ...LEGEND_ENGINES,
  ...WARPLANE_ENGINES,
];

/** Los motores que van fuera del casco: góndolas en los costados o turbinas sobre la popa. */
export function buildPods(works: Works): Nozzle[] {
  const { b, frame, hues, plan } = works, k = SIZE_FACTORS[plan.engineSize], { stern } = frame;
  if (plan.engines === 11) return buildPylons(works, k);
  if (plan.engines === 13) return buildBlock(works, k);
  if (plan.engines === 15) return buildBuried(works, k);
  if (plan.engines === 5) {
    const z = stern.z, r = 3.3 * k, { x: flank, y: side } = frame.flank(z - 8), x = Math.min(flank + r * 1.5, 28.5 - r * 1.1), y = side + 0.6;
    b.turned(x, y, [[z - 21 * k, r * 0.8], [z - 20.4 * k, r * 1.06], [z - 12 * k, r * 1.12], [z - 11.6 * k, r * 1.22], [z - 9.6 * k, r * 1.22], [z - 9.2 * k, r * 1.12], [z - 1, r * 1.04], [z + 1, r * 0.9]], 12, (seg, face) => (seg === 0 ? metal : seg === 3 || seg === 5 ? COAL : seg === 4 ? hues.trim : seg === 6 ? (face % 3 ? hues.hull : hues.deep) : seg === 7 ? metalDark : face % 4 === 1 ? hues.second : hues.lit));
    // Boca: hueco oscuro con su cono.
    b.turned(x, y, [[z - 20.8 * k, r * 0.8], [z - 17 * k, r * 0.66], [z - 17 * k, 0.05]], 10, () => dark);
    b.turned(x, y, [[z - 22 * k, 0.1], [z - 18 * k, r * 0.4]], 8, (_, face) => (face % 2 ? metal : hues.trim));
    for (const dz of [-14, -5]) b.beam(v(frame.flank(z + dz * k).x - 2, side, z + dz * k), v(x - r * 0.6, y, z + dz * k), 3.4, 1.5, hues.second, hues.trim);
    return [-x, x].map((px) => { darkNozzle(b, px, y, z + 3 * k, r * 0.72); return { x: px, y, z: z + 3 * k, radius: r * 0.72 }; });
  }
  if (plan.engines !== 8) return [];
  const z = stern.z - 3, r = 3.5 * k, x = Math.max(r * 1.25, frame.offset * 0.62 + stern.w * 0.5), y = frame.deck(x, z) + r * 0.94;
  b.turned(x, y, [[z - 13 * k, r * 0.86], [z - 12.4 * k, r * 1.12], [z - 9 * k, r * 1.16], [z - 8.6 * k, r * 0.94], [z - 4.6 * k, r * 0.94], [z - 4.2 * k, r * 1.1], [z, r * 1.06], [z + 2 * k, r * 0.86]], 12, (seg, face) => (seg === 0 ? metal : seg === 1 ? (face % 3 === 0 ? hues.trim : hues.hull) : seg === 3 ? (face % 2 ? metal : COAL) : seg === 5 ? (face % 2 ? hues.second : hues.secondDeep) : seg === 6 ? metalDark : COAL));
  // Ventilador a la vista.
  b.turned(x, y, [[z - 12.8 * k, r * 0.86], [z - 11 * k, r * 0.84], [z - 11 * k, 0.05]], 10, () => dark);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, on = (angle: number, radius: number, dz: number) => v(x + Math.sin(angle) * radius, y + Math.cos(angle) * radius, z - 11.6 * k + dz);
    b.both(on(a, r * 0.2, 0), on(a + 0.1, r * 0.8, 0.3), on(a + 0.46, r * 0.8, -0.3), on(a + 0.8, r * 0.2, 0), i % 2 ? metal : metalDark);
  }
  b.turned(x, y, [[z - 13.4 * k, 0.08], [z - 11.4 * k, r * 0.3]], 7, () => hues.trim);
  for (const dz of [-9, -2]) b.boxes(x, y - r, z + dz * k, r * 0.9, r * 0.9, 2.4, metalDark);
  b.pipe([v(x - r, y - r * 0.4, z - 6 * k), v(x - r * 1.3, y - r * 0.9, z - 9 * k), v(Math.max(1, x - r * 1.5), frame.deck(x, z - 14 * k), z - 14 * k)], 0.7, hues.trim);
  return [-x, x].map((px) => { darkNozzle(b, px, y, z + 4 * k, r * 0.7); return { x: px, y, z: z + 4 * k, radius: r * 0.7 }; });
}

/** Los motores de la popa de un casco. */
export function buildEngines({ b, frame: { stern, twin }, hues, plan }: Works): Nozzle[] {
  const { z, w, top, bottom } = stern;
  return ENGINES[plan.engines]({ b, hues, k: SIZE_FACTORS[plan.engineSize], z, y: (top + bottom) / 2 + 0.2, w, h: (top - bottom) / 2, twin });
}

/** Con tres motores y dos cascos, el tercero va en el puente. */
export function buildBridgeEngine({ b, frame, plan }: Works): Nozzle[] {
  if (plan.engines !== 2) return [];
  const last = frame.bridge[frame.bridge.length - 1], y = (last.top + last.bottom) / 2, radius = 2.4 * SIZE_FACTORS[plan.engineSize], z = last.z + 4;
  darkNozzle(b, 0, y, z, radius);
  return [{ x: 0, y, z, radius }];
}
