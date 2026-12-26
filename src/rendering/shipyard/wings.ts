import type { Vec3 } from '../../math/vec3';
import { clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { slats } from '../ships/decals';
import type { Rib } from '../ships/forms';
import { body, slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { crescent, frame as edge, onCrescent, patch } from '../ships/parts';
import { v } from '../ships/shipBuilder';
import type { Bands, Mount, Tip } from './airfoil';
import { dressed, plate, wing } from './airfoil';
import type { Hues, Works } from './frame';
import { COAL, LIFT, REACH, cell, metal, metalDark } from './frame';

function bandsOf(hues: Hues, pattern: number): Bands {
  const { hull, lit, second, trim } = hues;
  switch (pattern) {
    case 1: return [[0.5, lit], [0.56, trim], [1, second]];
    case 2: return [[0.3, lit], [0.44, second], [0.85, hull], [1, trim]];
    case 3: return [[0.3, lit], [0.38, second], [0.46, hull], [0.54, second], [0.9, hull], [1, trim]];
    case 5: return [[0.2, hull], [0.36, second], [0.52, hull], [0.68, second], [0.84, hull], [1, trim]];
    case 7: case 9: case 10: case 15: case 16: case 17: case 19: return [[1, hull]];
    case 12: return [[0.6, lit], [0.64, second], [0.7, lit], [0.72, trim], [0.92, lit], [1, second]];
    case 13: return [[0.14, hull], [0.4, second], [0.5, hull], [0.56, trim], [0.66, hull], [0.92, second], [1, trim]];
    case 14: return [[0.2, hull], [0.4, lit], [0.6, hull], [0.8, lit], [1, second]];
    case 18: return [[0.16, second], [0.3, hull], [0.38, trim], [0.62, hull], [0.86, second], [1, hull]];
    case 11: return [[0.34, second], [0.7, hull], [1, metal]];
    default: return [[0.7, lit], [0.9, second], [1, trim]];
  }
}

/** Brazo del costado a lo que cuelga de él. */
const arm = ({ b, hues, root }: Mount, dz: number, to: Vec3, wide: number, tall: number): void => b.beam(root(dz), to, wide, tall, hues.second, hues.deep);

export const WINGS: ReadonlyArray<(m: Mount) => Tip | undefined> = [
  () => undefined,
  // Muñones: cortas, gruesas y cuadradas.
  (m) => wing(m, [m.root(-9), m.root(10)], [m.out(0.56, -5), m.out(0.56, 9)], 2.6),
  // Delta.
  (m) => wing(m, [m.root(-19), m.root(12)], [m.out(1, 5), m.out(1, 12)], 1.8),
  // En flecha.
  (m) => wing(m, [m.root(-8), m.root(7)], [m.out(1, 7), m.out(1, 15)], 1.8),
  // Derivas por fuera: dos placas altas al final de un ala corta.
  (m) => {
    const { b, hues, span } = m, tip = wing(m, [m.root(-10), m.root(9)], [m.out(1, -3), m.out(1, 9)], 2), { x, y, z } = m.out(1, 0), high = clamp(span * 0.95, 8, 13);
    plate(b, hues, [v(x + 1, y - 5, z - 4), v(x + 1, y - 5, z + 8), v(x + 1, y + 1, z + 13), v(x + 1, y + high, z + 17), v(x + 1, y + high, z + 9), v(x + 1, y + 1, z - 9)]);
    dressed(b, hues, [v(x + 1, y, z - 4), v(x + 1, y, z + 11), v(x + 1, y + high, z + 16.4), v(x + 1, y + high, z + 9.6)]);
    return { front: v(x, y + high, tip.front.z + 12), back: v(x, y + high, z + 17) };
  },
  // Ala recta con una placa en cada punta.
  (m) => {
    const { b, hues } = m, tip = wing(m, [m.root(-7), m.root(8)], [m.out(1, -5), m.out(1, 7)], 2), { x, y, z } = m.out(1, 0);
    plate(b, hues, [v(x + 0.9, y - 4.6, z - 7), v(x + 0.9, y - 4.6, z + 10), v(x + 0.9, y + 3.6, z + 12), v(x + 0.9, y + 3.6, z - 3), v(x + 0.9, y - 1, z - 12)]);
    dressed(b, hues, [v(x + 0.9, y - 4, z - 6), v(x + 0.9, y - 4, z + 9), v(x + 0.9, y + 3.4, z + 11), v(x + 0.9, y + 3.4, z - 3)]);
    return { front: v(x, y + 3.6, tip.front.z), back: v(x, y + 3.6, z + 11) };
  },
  // Flotadores: un cuerpo de caras planas a cada lado.
  (m) => {
    const { b, hues, z, out } = m, half = 3, { x: far, y } = out(1, 0), x = far - half;
    for (const dz of [-8, 6]) arm(m, dz, v(x, y, z + dz), 4, 1.8);
    const ring = (dz: number, k: number, high: number, low: number): Rib => [z + dz, [x - half * k, y + high * 0.6], [x - half * 0.3 * k, y + high], [x + half * 0.5 * k, y + high], [x + half * k, y + high * 0.2], [x + half * 0.7 * k, y - low], [x - half * k, y - low]];
    const rows = body(b, [ring(-28, 0.3, 0.4, 0.8), ring(-12, 1, 3.2, 2.6), ring(8, 1, 3.4, 2.8), ring(18, 0.8, 2.4, 2)], (i, k) => (k < 2 ? (i ? hues.lit : hues.second) : k === 2 ? (i ? hues.hull : hues.second) : k === 3 ? (i ? hues.deep : hues.secondDeep) : hues.low), hues.trim, COAL);
    slats(b, cell(rows, 1, 3), [0.5, 0.1, 0.9, 0.7], 4);
    edge(b, rows.map((row) => row[3]), 0.6, hues.trim);
    b.lamp(x, y + 0.4, z + 18.2, half * 1.2, 0.8, 0.4, 0xff5038);
    return { front: v(x, y + 2.6, z - 4), back: v(x, y + 2.8, z + 10) };
  },
  // Lanzas: dos puntas largas por los costados, hacia delante.
  (m) => {
    const { b, hues, z, out } = m, { x: far, y } = out(0.8, 0), x = far - 1.8;
    arm(m, -6, v(x, y, z - 6), 5, 1.8);
    arm(m, 6, v(x, y, z + 6), 4, 1.6);
    const rows = body(b, [[z - 46, [x, y - 0.6], [x + 0.3, y - 0.8], [x, y - 1], [x - 0.3, y - 0.8]], [z - 22, [x, y + 1.6], [x + 1.6, y + 0.2], [x, y - 1.6], [x - 1.6, y + 0.2]], [z + 4, [x, y + 2.4], [x + 2.4, y + 0.2], [x, y - 2.2], [x - 2.4, y + 0.2]], [z + 16, [x, y + 1.6], [x + 1.6, y + 0.2], [x, y - 1.4], [x - 1.6, y + 0.2]]].map(([dz, ...ring]) => [dz, ...ring, (ring as unknown as Rib[1][])[0]] as unknown as Rib),
      (i, k) => (i === 0 ? hues.trim : k === 0 || k === 3 ? (i === 1 ? hues.lit : hues.hull) : i === 1 ? hues.deep : hues.low), undefined, COAL);
    patch(b, cell(rows, 2, 0), [0.3, 0, 0.6, 1], hues.second, LIFT.line);
    b.lamp(x, y, z + 16.2, 1.6, 0.8, 0.4, 0xff5038);
    return { front: v(x, y + 1.8, z - 6), back: v(x, y + 2, z + 10) };
  },
  // Medias lunas.
  (m) => {
    const { b, hues, span, z, form } = m, { x, y } = form.flank(z), tilt = Math.atan2(m.out(1, 0).y - y, span) * 0.9, center = v(x - 3, y, z + 1);
    const spec = { center, radius: span + 3, stretch: Math.max(1.05, 20 / (span + 3)), width: span * 0.6, thick: 2.6, sweep: 1.3, tilt };
    crescent(b, spec, 8, hues.trim, (i) => (i < 2 || i > 5 ? hues.second : hues.lit), hues.low);
    for (const t of [-0.34, 0.28]) b.beam(v(x - 1.6, y, z + 1 + t * 16), onCrescent(spec, t, 0.9), 2.4, 1.4, hues.second, hues.deep);
    const lamp = onCrescent(spec, 0, 0.1, 1.2);
    b.lamp(lamp.x, lamp.y, lamp.z, 0.8, 0.7, 2.4, 0xff5038);
    return { front: onCrescent(spec, -0.1, 0.3), back: onCrescent(spec, 0.42, 0.3) };
  },
  // Quebradas: salen rectas y se doblan hacia abajo.
  (m) => {
    const { b, hues, span } = m, elbow = [m.out(0.5, -7, span * 0.08), m.out(0.5, 9, span * 0.08)] as const;
    wing({ ...m, emblem: 0 }, [m.root(-11), m.root(9)], [...elbow], 2);
    const tip = wing(m, [...elbow], [m.out(0.96, 1, -span * 0.62), m.out(0.96, 10, -span * 0.62)], 2);
    edge(b, [...elbow], 1.4, hues.trim);
    return tip;
  },
  // Faldones: una repisa a lo largo de todo el costado.
  (m) => {
    const { b, hues, span } = m, wide = Math.min(1, 8 / span), rim = [m.root(-17), m.out(wide * 0.8, -8, -1.4), m.out(wide, 2, -1.8), m.out(wide, 18, -1.8), m.root(20)];
    slab(b, rim, v(0, -3, 0), [hues.hull, hues.low, hues.second]);
    const top: Panel = [m.root(-8), m.root(17), m.out(wide * 0.94, 16, -1.7), m.out(wide * 0.86, -4, -1.5)];
    patch(b, top, [0.04, 0.5, 0.96, 0.72], hues.second, LIFT.line);
    slats(b, top, [0.5, 0.12, 0.92, 0.42], 6);
    const lip = m.out(wide, 6, -3.2);
    for (let i = 0; i < 3; i++) b.boxes(lip.x + 0.1, lip.y, lip.z - 5 + i * 6, 0.6, 1.4, 4, i % 2 ? metal : metalDark);
    b.lamp(m.out(wide, 0).x - 1, lip.y, m.out(0, 18).z + 0.3, 2, 0.9, 0.4, 0xff5038);
    return { front: m.out(wide * 0.94, 4, -1.7), back: m.out(wide * 0.94, 17, -1.7) };
  },
];

/** Cuánto se inclinan, de caídas a levantadas: alto que ganan por cada unidad que se alejan. */
const SLOPES = [-0.34, -0.16, 0.02, 0.2, 0.42] as const;
/** Lo que se adelantan o atrasan por cada puesto. */
const SHIFT = 5;
const SPAN = 13;

export function buildWings({ b, frame: form, hues, plan }: Works): Tip | undefined {
  const z = form.along(0.5) - (plan.wingPlace - 2) * SHIFT, slope = SLOPES[plan.wingTilt], edge0 = form.flank(z).x, span = Math.max(4, Math.min(SPAN * SIZE_FACTORS[plan.span], REACH - edge0));
  const root = (dz: number, dy = 0): Vec3 => { const p = form.flank(clamp(z + dz, form.tip.z, form.stern.z)); return v(p.x - 1.6, p.y + dy, z + dz); };
  const out = (reach: number, dz: number, dy = 0): Vec3 => v(edge0 + span * reach, form.flank(z).y + slope * span * reach + dy, z + dz);
  return WINGS[plan.wings]({ b, form, hues, pattern: plan.pattern, bands: bandsOf(hues, plan.pattern), emblem: plan.emblem, z, span, root, out });
}

