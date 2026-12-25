import type { Vec3 } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { body, slab } from '../ships/forms';
import { frame as edge, horn, intake, patch, rivets, seam, shade } from '../ships/parts';
import type { Rib } from '../ships/forms';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Frame, Hues, Works } from './frame';
import { COAL, LIFT, cell, dark, metal, metalDark, white } from './frame';
import { LEGEND_NOSES } from './legends/noses';
import { WARPLANE_NOSES } from './warplanes/bodies';

/**
 * Un paso del morro: cuánto se adelanta desde el casco, cuánto queda de su ancho y de su alto, y a qué altura va el centro, contada
 * desde la del casco. `bow` retrasa los costados y deja la punta redonda.
 */
type Step = readonly [ahead: number, wide: number, tall: number, rise?: number, bow?: number];

interface Snout {
  readonly b: ShipBuilder; readonly form: Frame; readonly hues: Hues;
  /** Tamaño, y centro y mitades de la sección en la que se une al casco. */
  readonly k: number; readonly z: number; readonly y: number; readonly w: number; readonly h: number;
  /** Prolonga la piel del casco hacia proa y devuelve sus filas, de la punta al casco. `coat` cambia el color de las planchas que quiera. */
  readonly taper: (steps: readonly Step[], tip?: number, coat?: (row: number, strip: number) => number | undefined) => Vec3[][];
}

/** Dibuja el morro. @returns las filas de su piel, para que siga por ellas el dibujo del casco; nada si no tiene */
export type Nose = (s: Snout) => Vec3[][] | null;

/** Púa que sale del casco: caja que se afila, una a cada lado. */
function prong({ b, hues, z, y }: Snout, x: number, w: number, h: number, length: number, color: number, inward = 0): void {
  b.pods([
    { z: z + 7, outline: [[0, y + h], [w, y + h * 0.5], [w, y - h * 0.6], [0, y - h]] },
    { z: z - length * 0.35, outline: [[0, y + h * 0.9], [w * 0.9, y + h * 0.45], [w * 0.9, y - h * 0.5], [0, y - h * 0.85]] },
    { z: z - length * 0.8, outline: [[-inward * 0.6, y + h * 0.5], [w * 0.5 - inward * 0.6, y + h * 0.2], [w * 0.5 - inward * 0.6, y - h * 0.3], [-inward * 0.6, y - h * 0.5]] },
    { z: z - length, outline: [[-inward, y + 0.2], [0.3 - inward, y], [0.3 - inward, y], [-inward, y - 0.2]] },
  ], x, (seg, strip) => (seg === 1 ? (strip === 1 ? hues.trim : color) : seg === 2 ? (strip === 2 ? COAL : metal) : strip === 0 ? shade(color, 1.1) : strip === 1 ? color : hues.low));
}

export const NOSES: readonly Nose[] = [
  // Aguja.
  ({ b, hues, z, y, k, taper }) => {
    const rows = taper([[27, 0.05, 0.05, -0.8], [17, 0.36, 0.4, -0.4], [7, 0.78, 0.82]]);
    edge(b, rows[1].slice(0, 5), 0.4, hues.trim);
    b.beam(v(0, y - 0.8, z - 27 * k), v(0, y - 0.8, z - 32 * k), 0.35, 0.35, metal, metal, false);
    return rows;
  },
  // Cuña.
  ({ b, hues, w, taper }) => {
    const rows = taper([[18, 0.92, 0.07, -1.6], [9, 0.98, 0.55, -0.6]]);
    edge(b, rows[0].slice(0, 4), 0.7, metal);
    for (const i of [0, 1]) seam(b, cell(rows, i, 1), [0.1, 0.1, 0.9, 0.9], 0.26, hues.deep, LIFT.line);
    b.lamp(w * 0.66, rows[1][2].y + 0.2, rows[1][2].z - 1.4, w * 0.28, 0.5, 0.6, 0xfff0c8);
    return rows;
  },
  // Pico de pato.
  ({ b, hues, taper }) => {
    const rows = taper([[20, 0.5, 0.12, -1.4, 1.5], [17.4, 1.05, 0.26, -1.2, 3.4], [10, 1.24, 0.5, -0.8, 1.6], [4, 1.08, 0.8]]);
    edge(b, rows.map((row) => row[3]), 0.7, hues.trim);
    patch(b, cell(rows, 1, 1), [0.24, 0.3, 0.5, 0.7], dark, LIFT.line);
    seam(b, cell(rows, 2, 1), [0.1, 0.1, 0.9, 0.9], 0.26, hues.deep, LIFT.line);
    return rows;
  },
  // Ariete: placa remachada con dos amortiguadores.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[6, 0.86, 0.8], [2.5, 0.96, 0.96]], hues.low), front = z - 10 * k, wide = Math.min(w * 1.22, 17), high = h * 1.02;
    for (const x of [w * 0.4]) b.beam(v(x, y, z - 5 * k), v(x, y, front + 1), 2.6, 2.6, metalDark, metal);
    slab(b, [v(0, y + high, front + 1.4), v(wide * 0.8, y + high * 0.9, front + 2.2), v(wide, y + high * 0.2, front + 3.4), v(wide * 0.86, y - high, front + 2), v(0, y - high * 1.1, front)], v(0, 0, 1.8), [hues.second, hues.secondDeep, metalDark]);
    const plate = [v(0.4, y - high, front - 0.05), v(wide * 0.82, y - high * 0.9, front + 1.6), v(wide * 0.76, y + high * 0.8, front + 2), v(0.4, y + high * 0.9, front + 1.2)] as const;
    rivets(b, plate, 5, 2, 0.1, metal, 0.9);
    for (let i = 0; i < 3; i++) patch(b, plate, [0.12 + i * 0.28, 0.2, 0.26 + i * 0.28, 0.8], i % 2 ? hues.trim : COAL, LIFT.line);
    b.lamp(wide * 0.9, y + high * 0.45, front + 1.8, 1.6, 1.2, 0.8, 0xfff0c8);
    return rows;
  },
  // Horquilla.
  (s) => {
    const { b, hues, k, y, w, h, z, taper } = s, rows = taper([[5, 0.7, 0.62], [2, 0.94, 0.92]], hues.low);
    prong(s, Math.max(3.4, w * 0.72), Math.max(1.6, w * 0.24), h * 0.62, 27 * k, hues.hull, 0.8);
    intake(b, 0, y, z - 5.4 * k, w * 0.62, h * 0.9, metalDark, 2);
    return rows;
  },
  // Colmillos.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[13, 0.42, 0.34, -0.6], [7, 0.86, 0.72, 0]]), x = w * 0.62, low = y - h * 0.5;
    horn(b, [[x, low, z - 3, 2, 1.8], [x + 1, low - 1.2, z - 11 * k, 1.8, 1.6], [x + 0.6, low - 2.4, z - 18 * k, 1.2, 1.1], [x - 1, low - 3.6, z - 24 * k, 0.1, 0.1]], 6, (seg, face) => (seg === 0 ? metalDark : face % 2 ? white : 0xd8d4c4));
    b.lamp(w * 0.52, y + h * 0.42, z - 8.6 * k, 1.8, 0.9, 1, hues.trim);
    patch(b, cell(rows, 0, 1), [0.3, 0.2, 0.7, 0.8], dark, LIFT.line);
    return rows;
  },
  // Pez martillo.
  ({ b, hues, k, z, y, w, taper }) => {
    const rows = taper([[17, 0.52, 0.34, -0.4], [8, 0.6, 0.6]]), front = z - 17 * k, reach = Math.max(12, w * 1.7) * (0.6 + 0.4 * k);
    slab(b, [v(0, y + 0.8, front - 5), v(reach * 0.7, y + 0.6, front - 4), v(reach, y, front), v(reach, y, front + 4), v(0, y + 0.8, front + 4)], v(0, -2, 0), [hues.second, hues.low, hues.trim]);
    b.turned(reach, y - 0.8, [[front - 3.4, 0.2], [front - 2.8, 1.8], [front + 3.6, 2], [front + 5, 0.9]], 8, (seg, face) => (seg === 0 ? metal : seg === 2 ? COAL : face % 2 ? hues.hull : hues.lit));
    b.lamp(reach, y - 0.8, front - 3.5, 1.4, 1.4, 0.4, 0xffe9b0);
    for (let i = 0; i < 4; i++) b.boxes(reach * (0.24 + i * 0.16), y + 1, front - 0.6, 0.5, 0.5, 6, i % 2 ? hues.trim : metalDark);
    return rows;
  },
  // Toma de aire.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[10, 0.98, 1], [4, 1.02, 1.03]], COAL), front = z - 10 * k;
    edge(b, rows[0], 1.3, metal);
    for (let i = 1; i < 5; i++) b.boxes(0, y - h + (h * 2 * i) / 5, front - 0.2, w * 1.7, 0.4, 1.6, metalDark);
    b.turned(0, y, [[front - 3.4, 0.1], [front - 1, h * 0.3], [front + 0.4, h * 0.42]], 8, (seg, face) => (seg ? hues.trim : face % 2 ? metal : metalDark), false);
    return rows;
  },
  // Broca.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[4, 0.84, 0.86]], hues.low), r = Math.min(w * 0.86, h * 1.15), n = 7;
    b.turned(0, y, Array.from({ length: n * 2 + 1 }, (_, i) => {
      const t = i / (n * 2);
      return [z - 3 * k - (1 - t) * 24 * k, Math.max(0.08, r * t ** 0.85) + (i % 2 && i > 1 ? 0.5 : 0)] as const;
    }), 10, (seg, face) => ((seg + face) % 5 === 0 ? hues.trim : seg % 2 ? metalDark : metal), false);
    return rows;
  },
  // Pico ganchudo.
  ({ b, hues, k, z, y, h, taper }) => {
    const rows = taper([[23, 0.05, 0.06, -4.6], [19, 0.22, 0.3, -2.4], [12, 0.52, 0.62, -0.6], [5, 0.84, 0.9]]);
    edge(b, rows.map((row) => v(0, row[0].y + 0.1, row[0].z)), 0.8, hues.trim);
    patch(b, cell(rows, 2, 1), [0.3, 0.2, 0.62, 0.7], dark, LIFT.line);
    b.lamp(0, y - h * 0.4, z - 16 * k, 1, 0.6, 1.4, 0xffb040);
    return rows;
  },
  // Tridente.
  (s) => {
    const { b, hues, k, z, y, w, h, taper } = s, rows = taper([[27, 0.05, 0.05, -0.6], [15, 0.34, 0.42, -0.2], [6, 0.66, 0.8]]);
    prong(s, w * 0.9 + 1.4, Math.max(1.3, w * 0.18), h * 0.5, 17 * k, hues.second, 0.4);
    b.lamp(0, y - 0.4, z - 27.2 * k, 0.6, 0.6, 0.6, hues.trim);
    return rows;
  },
  // Fórmula: morro fino y alerón delantero.
  ({ b, hues, k, z, y, w, taper }) => {
    const rows = taper([[25, 0.2, 0.12, -1], [14, 0.42, 0.4, 0], [6, 0.74, 0.8]]), front = z - 23 * k, reach = Math.max(12, w * 1.6) * (0.6 + 0.4 * k), low = y - 3.4;
    slab(b, [v(0, low + 0.4, front - 5), v(reach, low, front - 1.6), v(reach, low, front + 3), v(0, low + 0.4, front + 2)], v(0, -0.6, 0), [hues.second, hues.low, hues.trim]);
    slab(b, [v(reach * 0.34, low + 1.6, front + 1), v(reach, low + 1.5, front + 2.4), v(reach, low + 1.9, front + 5), v(reach * 0.34, low + 2, front + 4)], v(0, -0.4, 0), [hues.trim, hues.low, metalDark]);
    slab(b, [v(reach, low - 1, front - 2.4), v(reach, low - 1, front + 5.4), v(reach, low + 2.8, front + 5.4), v(reach, low + 2.2, front)], v(-0.5, 0, 0), [hues.hull, hues.deep, metalDark]);
    for (const x of [1]) b.beam(v(x, y - 1, front + 1), v(x + 0.4, low, front), 0.6, 1.6, metalDark);
    return rows;
  },
  ...LEGEND_NOSES,
  ...WARPLANE_NOSES,
];

/** @param color el de cada plancha del morro, contando desde la punta */
export function buildNose({ b, frame: form, hues, plan }: Works, color: (row: number, strip: number) => number): Vec3[][] | null {
  const { front } = form, k = SIZE_FACTORS[plan.noseSize] * 1.12, y = (front.top + front.bottom) / 2, joint = form.ring(front);
  const taper: Snout['taper'] = (steps, tip = hues.trim, coat) => {
    const ribs = steps.map(([ahead, wide, tall, rise = 0, bow = 0]): Rib => [front.z - ahead * k, ...joint.map(([px, py]) => [px * wide, y + rise + (py - y) * tall, bow * (px / front.w) ** 2] as const)]);
    return body(b, [...ribs, [front.z, ...joint]], (row, strip) => coat?.(row, strip) ?? color(row, strip), tip);
  };
  return NOSES[plan.nose]({ b, form, hues, k, z: front.z, y, w: front.w, h: (front.top - front.bottom) / 2, taper });
}
