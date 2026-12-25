import { Vec3, clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { fang } from '../ships/decals';
import { slab } from '../ships/forms';
import type { Blade, HornPoint, Panel } from '../ships/parts';
import { blade, checks, crescent, horn, onBlade, onCrescent, patch, seam } from '../ships/parts';
import type { RotorGlow, ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Frame, Hues, Works } from './frame';
import { COAL, LIFT, dark, hullDark, metal, metalDark } from './frame';

/** Punta de un ala: el borde de delante y el de detrás. Ahí van las luces de posición y las derivas de punta de ala. */
export interface Tip { readonly front: Vec3; readonly back: Vec3 }
export interface Wings { readonly tip?: Tip; readonly rotors?: RotorGlow }

interface Mount {
  readonly b: ShipBuilder; readonly form: Frame; readonly hues: Hues; readonly pattern: number;
  /** Centro de la raíz a lo largo de la nave, y la envergadura de cada ala. */
  readonly z: number; readonly span: number;
  /** Altura de un punto según lo que se aleja del casco: las alas suben o bajan. */
  readonly slope: number;
  /** Raíz en el costado, `dz` por detrás del centro, y punto a esa distancia de ella (1 es la punta). */
  readonly root: (dz: number, dy?: number) => Vec3;
  readonly out: (reach: number, dz: number, dy?: number) => Vec3;
}

/** Lo más que puede sobresalir una nave por cada lado: más allá ya no se parecería a la caja con la que choca. */
export const REACH = 28.5;

/** Franjas de color de un ala, de la raíz a la punta, según el dibujo elegido. */
function bands({ hues, pattern }: Mount): Blade['bands'] {
  const { hull, lit, second, trim } = hues;
  switch (pattern) {
    case 1: return [[0.5, lit], [0.54, trim], [1, second]];
    case 2: return [[0.3, lit], [0.42, second], [0.85, hull], [1, trim]];
    case 3: return [[0.3, lit], [0.38, second], [0.46, hull], [0.54, second], [0.9, hull], [1, trim]];
    case 5: return [[0.2, hull], [0.36, second], [0.52, hull], [0.68, second], [0.84, hull], [1, trim]];
    case 9: case 10: case 7: return [[1, hull]];
    case 11: return [[0.34, second], [0.7, hull], [1, metal]];
    default: return [[0.12, hues.deep], [0.72, lit], [0.8, second], [1, trim]];
  }
}

/** Dibujo del casco que sigue por el ala. */
function motif({ b, hues, pattern }: Mount, spec: Blade): void {
  const top: Panel = [onBlade(spec, 0.1, 0.18), onBlade(spec, 0.1, 0.96), onBlade(spec, 0.96, 0.96), onBlade(spec, 0.96, 0.18)], lift = spec.thick[0] / 2 + LIFT.pattern;
  if (pattern === 9) checks(b, top, [0.04, 0.4, 0.96, 1], 5, 5, hues.second, lift);
  if (pattern === 10) for (let i = 0; i < 6; i++) {
    const u = 0.14 + (i % 3) * 0.32, w = 0.2 + Math.floor(i / 3) * 0.42;
    patch(b, top, [u, w, u + 0.22, w + 0.24], [hues.second, hues.trim, hues.deep][i % 3], lift);
  }
  if (pattern === 7) for (let i = 0; i < 4; i++) fang(b, top, [0.96, 0.12 + i * 0.26], [0.3, 0.2 + i * 0.26], 0.16, hues.second, lift);
}

/** Ala de perfil fino con su alerón, su junta y su luz de posición. */
function wing(m: Mount, root: Blade['root'], tip: Blade['tip'], thick: Blade['thick'] = [1.9, 0.6]): Tip {
  const { b, hues } = m, spec: Blade = { root, tip, thick, bands: bands(m), under: hues.low, edge: metal };
  blade(b, spec);
  motif(m, spec);
  // Alerón: una línea oscura por delante del borde de salida, y sus dos cortes.
  const top: Panel = [onBlade(spec, 0.14, 0.2, thick[0] * 0.42), onBlade(spec, 0.14, 0.95, thick[0] * 0.26), onBlade(spec, 0.9, 0.95, thick[1] * 0.3), onBlade(spec, 0.9, 0.2, thick[1] * 0.5)];
  patch(b, top, [0.7, 0.16, 0.735, 0.9], dark, LIFT.line);
  for (const w of [0.16, 0.88]) patch(b, top, [0.7, w, 0.99, w + 0.03], dark, LIFT.line);
  seam(b, top, [0.08, 0.06, 0.6, 0.5], 0.22, hues.deep, LIFT.line);
  const [front, back] = tip, lamp = new Vec3().lerpVectors(front, back, 0.35);
  b.lamp(lamp.x + 0.15, lamp.y, lamp.z, 0.7, 0.7, 1.8, 0xff5038);
  return { front, back };
}

export const WINGS: ReadonlyArray<(m: Mount) => Wings> = [
  () => ({}),
  // Delta.
  (m) => ({ tip: wing(m, [m.root(-12), m.root(11)], [m.out(1, 6), m.out(1, 11)], [2.2, 0.6]) }),
  // En flecha.
  (m) => ({ tip: wing(m, [m.root(-6), m.root(7)], [m.out(1, 9), m.out(1, 14.5)]) }),
  // Rectas, con placa en la punta.
  (m) => {
    const { b, hues } = m, tip = wing(m, [m.root(-6), m.root(7)], [m.out(1, -4.4), m.out(1, 6.4)], [2, 1.2]), { x, y } = tip.front;
    slab(b, [v(x + 0.5, y - 1.8, tip.front.z - 1.6), v(x + 0.5, y - 1.8, tip.back.z + 1.6), v(x + 0.5, y + 2.6, tip.back.z + 1.6), v(x + 0.5, y + 1.8, tip.front.z)], v(-0.7, 0, 0), [hues.trim, hues.deep, metalDark]);
    return { tip };
  },
  // En flecha invertida.
  (m) => ({ tip: wing(m, [m.root(-2), m.root(12)], [m.out(1, -13), m.out(1, -6.6)]) }),
  // Gaviota: suben hasta la mitad y luego bajan.
  (m) => {
    const { b, hues, span } = m, elbow = [m.out(0.45, -5, span * 0.3), m.out(0.45, 7.4, span * 0.3)] as const;
    wing(m, [m.root(-8), m.root(8)], [...elbow], [2, 1.5]);
    const tip = wing(m, [...elbow], [m.out(1, 2, -span * 0.12), m.out(1, 8, -span * 0.12)], [1.5, 0.6]);
    b.beam(new Vec3().copy(elbow[0]).addScaled(v(0, 0, 1), -1.2), new Vec3().copy(elbow[1]).addScaled(v(0, 0, 1), 1), 1.8, 1.8, hues.second, hues.trim);
    return { tip };
  },
  // En cruz.
  (m) => {
    const { b, hues, span, root } = m, fold = Math.min(0.5, 9 / span);
    const pair = [1, -1].map((side) => {
      const tip: Blade['tip'] = [m.out(1, 0, side * span * fold), m.out(1, 7, side * span * fold)], spec: Blade = { root: [root(-7, side * 0.9), root(7, side * 0.9)], tip, thick: [1.3, 0.8], bands: bands(m), under: hues.low, edge: metal };
      blade(b, spec);
      const { x, y } = tip[0];
      b.turned(x, y, [[-12 + tip[0].z, 0.3], [-11 + tip[0].z, 0.55], [tip[0].z - 1, 0.6], [tip[0].z - 1, 1.2], [tip[1].z + 1, 1.2], [tip[1].z + 2.4, 0.5]], 6, (seg, face) => (seg < 2 ? metal : seg === 3 ? (face % 2 ? hues.second : hues.secondDeep) : metalDark));
      b.lamp(x, y, tip[1].z + 2.6, 0.7, 0.7, 0.5, 0xff5038);
      return { front: tip[0], back: tip[1] };
    });
    return { tip: pair[0] };
  },
  // Medias lunas.
  (m) => {
    const { b, hues, span, z, form, slope } = m, x = form.flank(z).x, tilt = slope * 0.8, center = v(x - 3, form.flank(z).y, z + 1);
    const spec = { center, radius: span + 3, stretch: Math.max(1.05, 17 / (span + 3)), width: span * 0.52, thick: 2, sweep: 1.25, tilt };
    crescent(b, spec, 12, metal, (i) => (i < 2 || i > 9 ? hues.trim : i % 2 ? hues.hull : hues.lit), hues.low);
    for (const t of [-0.36, 0.3]) b.beam(v(x - 1.6, center.y, z + 1 + t * 14), onCrescent(spec, t, 0.9), 1.8, 1.2, hues.second, hues.trim);
    const outer = onCrescent(spec, 0, 0.1, 1.1);
    b.lamp(outer.x, outer.y, outer.z, 0.8, 0.7, 2.4, 0xff5038);
    return { tip: { front: onCrescent(spec, -0.1, 0.3), back: onCrescent(spec, 0.42, 0.3) } };
  },
  // Flotadores.
  (m) => {
    const { b, hues, z, root, out } = m, { x, y } = out(1, 0), pod = Math.min(3.1, REACH - x + 2.4), cx = x - pod;
    for (const dz of [-6, 6]) {
      b.beam(root(dz * 0.7), v(cx, y, z + dz), 2, 1.4, metalDark, metal);
      b.beam(root(dz * 0.7, 1.6), v(cx, y + 1.2, z + dz), 0.8, 0.8, hues.trim);
    }
    const hull = (half: number, high: number): ReadonlyArray<readonly [number, number]> => [[0, y + high], [half * 0.6, y + high], [half, y + high * 0.3], [half, y - high * 0.4], [half * 0.5, y - high], [0, y - high]];
    b.pods([{ z: z - 19, outline: hull(0.3, 0.3) }, { z: z - 13, outline: hull(pod * 0.7, 1.7) }, { z: z - 6, outline: hull(pod, 2.6) }, { z: z + 8, outline: hull(pod, 2.8) }, { z: z + 13, outline: hull(pod * 0.86, 2.2) }], cx,
      (seg, strip) => (seg === 0 ? hues.trim : strip > 2 ? hullDark : seg === 2 ? (strip === 0 ? hues.lit : hues.hull) : seg === 1 ? hues.second : metalDark));
    b.boxes(cx, y, z + 13, pod * 1.5, 3.4, 0.6, COAL);
    b.lamp(cx, y + 0.4, z + 13.4, pod, 0.8, 0.4, 0xff5038);
    seam(b, [v(cx + pod, y + 0.8, z - 5), v(cx + pod, y + 0.8, z + 7), v(cx + pod, y - 1, z + 7), v(cx + pod, y - 1, z - 5)], [0, 0, 1, 1], 0.25, hues.deep, LIFT.line);
    return { tip: { front: v(cx, y + 2.4, z - 4), back: v(cx, y + 2.6, z + 9) } };
  },
  // Placas verticales en el extremo de un brazo.
  (m) => {
    const { b, hues, z, root, out, span } = m, { x, y } = out(1, 0), high = clamp(span * 0.62, 6, 11);
    b.beam(root(-1), v(x - 0.6, y, z - 1), 3, 1.8, hues.hull, hues.lit);
    b.beam(root(4), v(x - 0.6, y, z + 4), 1.4, 1.2, metalDark, metal);
    const rim = [v(x, y + high, z - 6), v(x, y + high, z + 9), v(x, y + high * 0.2, z + 14), v(x, y - high * 0.62, z + 9), v(x, y - high * 0.62, z - 4), v(x, y, z - 14)];
    slab(b, rim, v(-1.2, 0, 0), [hues.hull, hues.deep, hues.trim]);
    const face: Panel = [v(x, y + high * 0.9, z - 5), v(x, y + high * 0.9, z + 8), v(x, y - high * 0.5, z + 8), v(x, y - high * 0.5, z - 4)];
    seam(b, face, [0.04, 0.04, 0.96, 0.96], 0.3, hues.second, LIFT.line);
    for (let i = 0; i < 3; i++) patch(b, face, [0.14 + i * 0.27, 0.12, 0.32 + i * 0.27, 0.88], i % 2 ? hues.second : COAL, LIFT.line);
    b.lamp(x - 0.4, y, z + 13.8, 0.8, 1.4, 0.8, 0xff5038);
    return { tip: { front: v(x - 0.6, y + high, z - 5), back: v(x - 0.6, y + high, z + 8) } };
  },
  // Rotores: dos anillos de luz.
  (m) => {
    const { b, hues, z, root, slope, out, form } = m, radius = clamp(m.span * 0.44, 4.6, 7.6), ring = radius * 1.4, tilt = slope * 0.8 + 0.12, cos = Math.cos(tilt), sin = Math.sin(tilt);
    const x = clamp(out(1, 0).x - ring, form.flank(z).x + ring * 0.8, REACH - ring), y = out(0.5, 0).y + 1, n = 16;
    const on = (a: number, r: number, h: number): Vec3 => { const across = Math.cos(a) * r; return v(x + across * cos - h * sin, y + across * sin + h * cos, z + Math.sin(a) * r); };
    const rim: ReadonlyArray<readonly [number, number]> = [[radius * 1.1, 1.3], [radius * 1.28, 1.7], [ring, 0.6], [ring, -0.7], [radius * 1.12, -1.3]];
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      rim.forEach(([r0, h0], k) => {
        const [r1, h1] = rim[(k + 1) % rim.length];
        b.both(on(a0, r0, h0), on(a1, r0, h0), on(a1, r1, h1), on(a0, r1, h1), k === 4 ? dark : k === 0 ? metal : k === 1 ? (i % 4 === 0 ? hues.trim : i % 4 === 1 ? hues.second : hues.hull) : hues.deep);
      });
      b.glow(on(a0, radius * 1.09, 0.6), on(a1, radius * 1.09, 0.6), on(a1, radius * 1.09, -0.6), on(a0, radius * 1.09, -0.6), 0x7fdcff);
    }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.both(on(a, 1.2, 0.5), on(a + 0.12, radius * 1.05, 0.3), on(a + 0.36, radius * 1.05, -0.4), on(a + 0.75, 1.2, -0.4), i % 2 ? metalDark : hullDark); }
    b.both(on(0, 1.5, 0.7), on(Math.PI / 2, 1.5, 0.7), on(Math.PI, 1.5, 0.7), on(-Math.PI / 2, 1.5, 0.7), metal);
    for (const side of [-0.6, 0.6]) b.beam(root(side * 6), on(Math.PI - side, radius * 1.25, 0), 1.8, 1.8, hues.second, hues.trim);
    return { rotors: { x, y, z, radius, tilt }, tip: { front: on(-0.35, ring, 0.6), back: on(0.5, ring, 0.6) } };
  },
  // Garras: brazos que se adelantan.
  (m) => {
    const { b, hues, root, out } = m, path = (points: ReadonlyArray<readonly [number, number, number, number, number]>): HornPoint[] => points.map(([reach, dz, dy, w, h]) => { const p = reach > 0 ? out(reach, dz, dy) : root(dz, dy); return [p.x, p.y, p.z, w, h]; });
    const arm = path([[0, 8, 0, 3.4, 2], [0.5, 4, 0.8, 3.2, 1.8], [0.9, -3, 0.6, 2.8, 1.6], [0.96, -13, -0.2, 2, 1.3], [0.78, -22, -1.2, 1.1, 0.8], [0.6, -28, -1.8, 0.1, 0.1]]);
    horn(b, arm, 6, (seg, face) => (seg === 4 ? metal : seg === 3 ? hues.trim : seg === 1 ? (face % 2 ? hues.second : hues.secondDeep) : face % 2 ? hues.hull : hues.lit));
    const tail = path([[0.62, 5, 0.6, 2.2, 1.4], [0.96, 10, 1.4, 1.6, 1], [1, 17, 2.4, 0.1, 0.1]]);
    horn(b, tail, 5, (seg, face) => (seg ? hues.trim : face % 2 ? hues.deep : hues.hull));
    return { tip: { front: out(0.86, 2, 1.6), back: out(0.98, 12, 1.8) } };
  },
];

/** Cuánto se inclinan, de caídas a levantadas: alto que ganan por cada unidad que se alejan. */
const SLOPES = [-0.3, -0.14, 0.02, 0.2, 0.4] as const;
/** Lo que se adelantan o atrasan por cada puesto. */
const SHIFT = 4.4;
const SPAN = 14;

export function buildWings({ b, frame: form, hues, plan }: Works): Wings {
  const z = form.along(0.6) - (plan.wingPlace - 2) * SHIFT, slope = SLOPES[plan.wingTilt], edge = form.flank(z).x, span = clamp(SPAN * SIZE_FACTORS[plan.span], 5, REACH - edge);
  const root = (dz: number, dy = 0): Vec3 => { const p = form.flank(clamp(z + dz, form.front.z, form.stern.z)); return v(p.x - 1.4, p.y + dy, z + dz); };
  const out = (reach: number, dz: number, dy = 0): Vec3 => v(edge + span * reach, form.flank(z).y + slope * span * reach + dy, z + dz);
  return WINGS[plan.wings]({ b, form, hues, pattern: plan.pattern, z, span, slope, root, out });
}
