import type { Vec3 } from '../../math/vec3';
import { clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { slats } from '../ships/decals';
import { slab } from '../ships/forms';
import { patch } from '../ships/parts';
import { v } from '../ships/shipBuilder';
import type { Tail, Tip } from './airfoil';
import { dressed, fin, plate } from './airfoil';
import type { Works } from './frame';
import { COAL, LIFT, metalDark } from './frame';

/** Lo ancha que es la popa, contando los dos cascos si los hay. */
const beam = ({ frame: { offset, stern } }: Tail): number => offset + stern.w;

export const FINS: ReadonlyArray<(tail: Tail) => void> = [
  () => undefined,
  // Una.
  (t) => {
    const { b, k, z } = t, face = fin(t, { x: 0, z: z - 20 * k, high: 12 * k, root: 18 * k, tip: 9 * k, sweep: 11 * k, thick: 2 });
    b.lamp(0, face[2].y - 0.6, face[2].z + 0.3, 0.8, 0.9, 0.6, 0xff5038);
  },
  // Dos.
  (t) => {
    const { b, k, z } = t, face = fin(t, { x: beam(t) * 0.6, z: z - 17 * k, high: 10 * k, root: 16 * k, tip: 8 * k, sweep: 9 * k });
    b.lamp(face[2].x - 0.6, face[2].y - 0.8, face[2].z + 0.3, 0.8, 0.9, 0.6, 0xff5038);
  },
  // Dos inclinadas hacia fuera.
  (t) => { const { k, z } = t; fin(t, { x: beam(t) * 0.5, z: z - 18 * k, high: 9.4 * k, lean: 0.6, root: 17 * k, tip: 7.4 * k, sweep: 11 * k }); },
  // Arco: dos patas y un travesaño.
  (t) => {
    const { b, k, z, hues, deck } = t, foot = clamp(beam(t) * 0.72, 7, 20), head = foot * 0.62, y = deck(0, z - 6) + 9 * k, base = deck(foot, z - 8) - 0.8, from = z - 13 * k, to = z - 1;
    slab(b, [v(foot, base, from), v(foot, base, to), v(head, y, to + 3 * k), v(head, y, from + 5 * k)], v(-2.2, 0, 0), [hues.hull, hues.deep, hues.trim]);
    slab(b, [v(0, y + 0.8, from + 5 * k), v(head + 0.2, y, from + 5 * k), v(head + 0.2, y, to + 3 * k), v(0, y + 0.8, to + 3 * k)], v(0, -1.8, 0), [hues.second, hues.low, hues.trim]);
    b.lamp(head * 0.4, y - 0.6, to + 3 * k + 0.2, head * 0.6, 0.8, 0.4, 0xff5038);
  },
  // Alerón.
  (t) => {
    const { b, k, z, hues, deck } = t, wide = clamp(beam(t) * 1.02 * k, 10, 24), y = deck(0, z - 5) + 7.4 * k, post = beam(t) * 0.42;
    slab(b, [v(post, deck(post, z - 11) - 0.8, z - 11), v(post, deck(post, z - 2) - 0.8, z - 2), v(post, y - 0.4, z + 3), v(post, y - 0.4, z - 5)], v(-1.4, 0, 0), [hues.deep, hues.deep, metalDark]);
    slab(b, [v(0, y + 0.2, z - 7), v(wide, y + 0.2, z - 5), v(wide, y + 1.6, z + 5), v(0, y + 1.6, z + 5)], v(0, -1.4, 0), [hues.hull, hues.low, hues.trim]);
    patch(b, [v(0, y + 0.2, z - 7), v(0, y + 1.6, z + 5), v(wide, y + 1.6, z + 5), v(wide, y + 0.2, z - 5)], [0.5, 0, 0.8, 0.94], hues.second, LIFT.line);
    plate(b, { ...hues, hull: hues.trim }, [v(wide + 0.8, y - 3, z - 6), v(wide + 0.8, y - 3, z + 5), v(wide + 0.8, y + 3.4, z + 7), v(wide + 0.8, y + 3.4, z - 2)], 1.2);
  },
  // En T.
  (t) => {
    const { b, k, z, hues } = t, face = fin(t, { x: 0, z: z - 18 * k, high: 10.4 * k, root: 17 * k, tip: 10 * k, sweep: 9 * k, thick: 2 }), y = face[2].y, wide = 12 * k, [front, back] = [face[3].z - 1, face[2].z];
    slab(b, [v(0, y + 1.2, front), v(wide, y + 1.2, front + 5 * k), v(wide, y + 1.2, back + 2 * k), v(0, y + 1.2, back)], v(0, -1.6, 0), [hues.lit, hues.low, hues.trim]);
    patch(b, [v(0, y + 1.2, front), v(0, y + 1.2, back), v(wide, y + 1.2, back + 2 * k), v(wide, y + 1.2, front + 5 * k)], [0, 0.62, 1, 0.84], hues.second, LIFT.line);
    b.lamp(0, y + 1.6, back - 1, 0.9, 0.6, 1.4, 0xff5038);
  },
  // Tres: la de en medio, más alta.
  (t) => {
    const { k, z } = t;
    fin(t, { x: 0, z: z - 21 * k, high: 11 * k, root: 18 * k, tip: 8 * k, sweep: 11 * k, thick: 2 });
    fin(t, { x: beam(t) * 0.66, z: z - 13 * k, high: 6.4 * k, lean: 0.2, root: 12.6 * k, tip: 6 * k, sweep: 7 * k });
  },
  // Torre: un bloque sobre la popa, abierto por delante.
  (t) => {
    const { b, k, z, hues, deck } = t, half = 5.4 * k, front = z - 19 * k, y = deck(0, z - 4) + 7.6 * k, low = (dz: number): number => deck(half, dz) - 0.8;
    const face = [v(half, low(front), front), v(half, low(z), z), v(half * 0.7, y - 1.4, z + 3 * k), v(half * 0.74, y, front + 5 * k)] as const, mirror = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);
    b.both(...face, hues.hull);
    b.quad(mirror(face[3]), face[3], face[2], mirror(face[2]), hues.lit);
    b.quad(mirror(face[0]), face[0], face[3], mirror(face[3]), COAL);
    b.quad(mirror(face[1]), mirror(face[2]), face[2], face[1], COAL);
    patch(b, [...face], [0.1, 0.5, 0.9, 0.8], hues.second, LIFT.line);
    slats(b, [v(0, face[3].y, face[3].z), v(0, face[0].y, face[0].z), face[0], face[3]], [0.12, 0, 0.9, 0.84], 4);
    b.lamp(0, y - 3, z + 3 * k + 0.3, half, 1, 0.4, 0xff3a2a);
  },
  // En las puntas de las alas; sin alas, en los costados.
  (t) => {
    const { b, k, hues, tip, frame, z } = t, flank = frame.flank(z - 12), { front, back } = tip ?? { front: flank, back: v(flank.x, flank.y, z - 1) };
    const mid = (front.z + back.z) / 2, half = Math.max(5, (back.z - front.z) / 2), x = front.x + 0.8, y = front.y, high = 8 * k;
    plate(b, hues, [v(x, y - 1, mid - half * 1.2), v(x, y - 1, mid + half), v(x, y + high, mid + half + 5), v(x, y + high, mid + half - 3)]);
    dressed(b, hues, [v(x, y, mid - half * 0.7), v(x, y, mid + half), v(x, y + high * 0.98, mid + half + 4.8), v(x, y + high * 0.98, mid + half - 2.6)]);
  },
];

export function buildFins(works: Works, tip: Tip | undefined): void {
  const { frame, plan } = works;
  FINS[plan.fins]({ ...works, k: SIZE_FACTORS[plan.finSize], tip, z: frame.stern.z - 1, deck: (x, z) => frame.deck(x, z) });
}
