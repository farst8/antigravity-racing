import { Vec3, clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { blade, patch } from '../ships/parts';
import { v } from '../ships/shipBuilder';
import type { Works } from './frame';
import { COAL, LIFT, metal, metalDark } from './frame';
import type { Wings } from './wings';

interface Tail extends Works {
  readonly k: number;
  readonly wings: Wings;
  /** Popa del casco, y dónde se apoya algo en ella: altura de la cubierta en ese punto. */
  readonly z: number;
  readonly deck: (x: number, z: number) => number;
}

/** Deriva: dónde nace, cuánto sube, cuánto se abre hacia fuera y lo que mide de raíz y de punta. */
interface Fin { readonly x: number; readonly z: number; readonly high: number; readonly lean?: number; readonly root: number; readonly tip: number; readonly sweep: number; readonly thick?: number }

/** Placa con el canto de color, una franja en la punta y el timón marcado. Con `x` a cero va una sola. */
function fin({ b, hues, deck }: Tail, { x, z, high, lean = 0, root, tip, sweep, thick = 1.1 }: Fin): Panel {
  const foot = (dz: number): Vec3 => v(x, deck(x, z + dz) - 0.8, z + dz), head = (dz: number): Vec3 => v(x + lean * high, deck(x, z + root) + high, z + dz), single = x === 0 && lean === 0, off = single ? thick / 2 : 0;
  const face: Panel = [foot(0), foot(root), head(sweep + tip), head(sweep)], shifted = face.map((p) => v(p.x + off, p.y, p.z)) as unknown as Panel;
  slab(b, shifted, v(-thick, 0, 0), [hues.hull, single ? hues.hull : hues.deep, hues.trim], single);
  const paint = (area: readonly [number, number, number, number], color: number): void => {
    patch(b, shifted, area, color, LIFT.line);
    // Con una sola, `patch` ya pinta la otra cara; con dos, falta la de dentro.
    if (!single) patch(b, shifted, area, color, -thick - LIFT.line);
  };
  paint([0.02, 0.74, 0.98, 0.9], hues.second);
  paint([0.7, 0.14, 0.75, 0.7], COAL);
  paint([0.1, 0.2, 0.5, 0.26], hues.trim);
  return shifted;
}

export const FINS: ReadonlyArray<(tail: Tail) => void> = [
  () => undefined,
  // Una.
  (t) => {
    const { b, k, z } = t, face = fin(t, { x: 0, z: z - 17 * k, high: 13 * k, root: 16 * k, tip: 7 * k, sweep: 12 * k });
    b.lamp(0, face[2].y - 0.6, face[2].z + 0.3, 0.8, 0.9, 0.6, 0xff5038);
  },
  // Dos.
  (t) => {
    const { b, k, z, frame } = t, face = fin(t, { x: Math.max(3.6, frame.offset + frame.stern.w * 0.66), z: z - 15 * k, high: 10.5 * k, root: 14 * k, tip: 7 * k, sweep: 9 * k });
    b.lamp(face[2].x - 0.5, face[2].y - 0.8, face[2].z + 0.3, 0.8, 0.9, 0.6, 0xff5038);
  },
  // Dos inclinadas.
  (t) => { const { k, z, frame } = t; fin(t, { x: Math.max(3, frame.offset + frame.stern.w * 0.54), z: z - 15 * k, high: 9.5 * k, lean: 0.62, root: 14 * k, tip: 6.4 * k, sweep: 9.5 * k }); },
  // En T.
  (t) => {
    const { b, k, z, hues } = t, face = fin(t, { x: 0, z: z - 15 * k, high: 11.5 * k, root: 14 * k, tip: 8 * k, sweep: 9 * k, thick: 1.4 }), y = face[2].y;
    blade(b, { root: [v(0, y, face[3].z - 1), v(0, y, face[2].z)], tip: [v(11 * k, y + 0.5, face[3].z + 5 * k), v(11 * k, y + 0.5, face[2].z + 1.4 * k)], thick: [1.4, 0.6], bands: [[0.5, hues.lit], [0.6, hues.second], [1, hues.trim]], under: hues.low });
    b.lamp(0, y + 0.8, face[2].z - 1, 0.9, 0.6, 1.4, 0xff5038);
  },
  // En las puntas de las alas; sin alas, en los costados.
  (t) => {
    const { b, k, hues, wings, frame, z } = t, flank = frame.flank(z - 12), { front, back } = wings.tip ?? { front: flank, back: v(flank.x, flank.y, z - 1) };
    const mid = (front.z + back.z) / 2, half = Math.max(3.2, (back.z - front.z) / 2), x = front.x, y = front.y, high = 8.4 * k;
    slab(b, [v(x + 0.55, y - 3 * k, mid - half * 0.2), v(x + 0.55, y - 3 * k, mid + half), v(x + 0.55, y + high, mid + half + 4), v(x + 0.55, y + high, mid + half - 1), v(x + 0.55, y, mid - half - 1)], v(-1.1, 0, 0), [hues.hull, hues.deep, hues.trim]);
    const face: Panel = [v(x + 0.55, y, mid - half * 0.4), v(x + 0.55, y, mid + half), v(x + 0.55, y + high * 0.96, mid + half + 3.6), v(x + 0.55, y + high * 0.96, mid + half - 0.6)];
    for (const [from, to, color] of [[0.62, 0.72, hues.trim], [0.76, 0.98, hues.second]] as const) { patch(b, face, [0.03, from, 0.97, to], color, LIFT.line); patch(b, face, [0.03, from, 0.97, to], color, -1.1 - LIFT.line); }
  },
  // Aleta de tiburón.
  (t) => {
    const { b, k, z, hues, deck } = t, base = z - 20 * k, y = deck(0, base + 8) - 0.8, high = 12 * k, at = (u: number, h: number): Vec3 => v(0.8, y + h * high, base + u * 18 * k);
    slab(b, [at(0, 0), at(0.24, 0.42), at(0.54, 0.8), at(0.86, 1), at(0.98, 0.98), at(0.88, 0.62), at(0.84, 0.3), at(0.88, 0)], v(-1.6, 0, 0), [hues.hull, hues.hull, hues.trim], true);
    const face: Panel = [at(0.1, 0.02), at(0.84, 0.02), at(0.9, 0.9), at(0.72, 0.9)];
    patch(b, face, [0.02, 0.1, 0.98, 0.3], hues.second, LIFT.line);
    for (let i = 0; i < 3; i++) patch(b, face, [0.3 + i * 0.16, 0.4, 0.36 + i * 0.16, 0.72], COAL, LIFT.line);
  },
  // Alerón trasero.
  (t) => {
    const { b, k, z, hues, frame, deck } = t, wide = clamp((frame.offset + frame.stern.w) * 1.15 * k, 9, 21), y = deck(0, z - 5) + 8.4 * k, post = Math.min(wide * 0.55, frame.offset + frame.stern.w * 0.6), back = z + 1;
    for (const dz of [-8, -3]) b.beam(v(post, deck(post, z + dz) - 0.6, z + dz), v(post, y, z + dz + 3), 1, 1.8, metalDark, metal);
    for (const [dy, dz, color] of [[0, 0, hues.hull], [2.4, 4, hues.second]] as const) {
      blade(b, { root: [v(0, y + dy, back - 8 + dz), v(0, y + dy + 0.7, back - 1 + dz)], tip: [v(wide, y + dy, back - 7 + dz), v(wide, y + dy + 0.7, back - 1 + dz)], thick: [1.1, 0.9], bands: [[0.7, color], [0.78, hues.trim], [1, color]], under: hues.low });
    }
    slab(b, [v(wide + 0.5, y - 2, back - 9), v(wide + 0.5, y - 2, back + 3), v(wide + 0.5, y + 4.2, back + 5), v(wide + 0.5, y + 3.4, back - 6)], v(-0.8, 0, 0), [hues.trim, hues.deep, metalDark]);
  },
  // Colas de coche de los cincuenta.
  (t) => {
    const { b, k, z, hues, frame, deck } = t, x = Math.max(4, frame.offset + frame.stern.w * 0.72), high = 8 * k, from = z - 26 * k, foot = (dz: number): Vec3 => v(x + 0.7, deck(x, z + dz) - 1, z + dz), top = deck(x, z) + high;
    slab(b, [foot(from - z), foot(0), v(x + 1.6, top - high * 0.36, z + 6 * k), v(x + 1.8, top, z + 4 * k)], v(-1.6, 0, 0), [hues.hull, hues.deep, hues.trim]);
    const face: Panel = [foot(from - z + 8), foot(-1), v(x + 1.6, top - high * 0.5, z + 4 * k), v(x + 1.3, top - high * 0.42, z - 4 * k)];
    patch(b, face, [0.1, 0.36, 0.98, 0.56], hues.second, LIFT.line);
    for (const h of [0.5, 0.2]) {
      const y = deck(x, z) + high * h;
      b.turned(x + 0.6, y, [[z - 1, 0.9], [z + 1 + h * 9 * k, 1.3], [z + 2 + h * 9 * k, 1.3], [z + 2 + h * 9 * k, 0.05]], 8, () => metal);
      b.lamp(x + 0.6, y, z + 2.2 + h * 9 * k, 1.5, 1.5, 0.5, 0xff3020);
    }
  },
  // Cresta: tres hojas en fila.
  (t) => { const { k, z } = t; for (const [i, high] of [12, 9.4, 7].entries()) fin(t, { x: 0, z: z - (9 + i * 9) * k, high: high * k, root: 7.4 * k, tip: 2.6 * k, sweep: 7.6 * k, thick: 0.9 }); },
];

export function buildFins(works: Works, wings: Wings): void {
  const { frame, plan } = works;
  FINS[plan.fins]({ ...works, k: SIZE_FACTORS[plan.finSize], wings, z: frame.stern.z - 1, deck: (x, z) => frame.deck(x, z) });
}
