import { Vec3 } from '../../../math/vec3';
import { slab } from '../../ships/forms';
import type { Panel } from '../../ships/parts';
import { blade, frame as edge, patch } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import type { Tail } from '../airfoil';
import { LIFT } from '../frame';

/** Colas que recuerdan a vehículos de leyenda. Van detrás de las de carreras, en el orden del catálogo. */
export const LEGEND_FINS: ReadonlyArray<(tail: Tail) => void> = [
  // Aletas de cohete de tebeo.
  ({ b, k, z, hues, frame }) => {
    const { top, bottom, w } = frame.stern, middle = (top + bottom) / 2, h = (top - bottom) / 2;
    // Cada una es la misma curva, girada alrededor del eje: arriba, y a los lados algo caídas.
    const fin = (angle: number, core: number, single: boolean): void => {
      const [s, c] = [Math.sin(angle), Math.cos(angle)], at = (out: number, dz: number, off = 0): Vec3 => v(s * (core + out) + c * off, middle + c * (core + out) - s * off, z + dz), t = 0.6;
      const rim = (off: number): Vec3[] => [at(-1.6, -17 * k, off), at(4.6 * k, -10 * k, off), at(8.4 * k, -2 * k, off), at(9.4 * k, 6 * k, off), at(8.6 * k, 9 * k, off), at(6 * k, 3 * k, off), at(-1.4, -2 * k, off)];
      const [near, far] = [rim(t), rim(-t)], face = (p: readonly [Vec3, Vec3, Vec3, Vec3], color: number): void => (single ? b.quad(...p, color) : b.both(...p, color));
      for (const [side, color] of [[near, hues.hull], [far, hues.deep]] as const) {
        face([side[0], side[1], side[5], side[6]], color);
        face([side[1], side[2], side[3], side[5]], hues.trim);
        face([side[3], side[4], side[5], side[5]], hues.trim);
      }
      for (let i = 0; i < 7; i++) { const j = (i + 1) % 7; face([near[i], far[i], far[j], near[j]], hues.second); }
      const end = at(8.9 * k, 8.4 * k);
      b.lamp(end.x, end.y, end.z, 1, 1, 1.6, 0xff5038, !single);
    };
    fin(0, h * 0.8, true);
    fin((112 * Math.PI) / 180, frame.offset + w * 0.7, false);
  },
  // Cola en cruz de dirigible.
  ({ b, k, z, hues, frame, deck }) => {
    const { top, bottom, side } = frame.stern, x = frame.offset + frame.stern.w;
    for (const [from, up, low] of [[top - 0.6, 1, 12 * k], [bottom + 0.6, -1, 4.4 * k]] as const) {
      const base = up > 0 ? deck(0, z - 14 * k) - 0.6 : from;
      slab(b, [v(0.5, base, z - 15 * k), v(0.5, from + up * low * 0.72, z - 7 * k), v(0.5, from + up * low, z - 3 * k), v(0.5, from + up * low, z + 1.6 * k), v(0.5, from, z)], v(-1, 0, 0), [hues.hull, hues.hull, hues.deep], true);
      // Timón a rayas.
      for (let i = 0; i < 4; i++) slab(b, [v(0.5, from + up * low * (i / 4), z + 1.7 * k), v(0.5, from + up * low * (i / 4), z + 5.4 * k), v(0.5, from + up * low * ((i + 1) / 4), z + 5.2 * k), v(0.5, from + up * low * ((i + 1) / 4), z + 1.7 * k)], v(-1, 0, 0), i % 2 ? [hues.trim, hues.trim, hues.trim] : [hues.second, hues.second, hues.second], true);
    }
    blade(b, { root: [v(x - 2.4, side, z - 14 * k), v(x - 1, side, z + 1.4 * k)], tip: [v(x + 9 * k, side, z - 3.6 * k), v(x + 9 * k, side, z + 1.4 * k)], thick: [1.2, 0.8], bands: [[0.5, hues.lit], [1, hues.hull]], under: hues.low });
    const flap: Panel = [v(x - 0.6, side, z + 1.8 * k), v(x + 9 * k, side, z + 1.8 * k), v(x + 9 * k, side, z + 5.4 * k), v(x - 0.6, side, z + 5.4 * k)];
    slab(b, flap, v(0, -0.7, 0), [hues.second, hues.secondDeep, hues.trim]);
    for (const u of [0.1, 0.55]) patch(b, flap, [u, 0, u + 0.22, 1], hues.trim, LIFT.line);
    b.lamp(0, top + 12.2 * k, z + 3, 0.8, 0.8, 1, 0xff5038);
  },
  // Cola en cajón: dos derivas y un plano entre ellas.
  ({ b, k, z, hues, frame, deck }) => {
    const x = Math.max(7, frame.offset + frame.stern.w * 0.86), y = deck(x, z - 6) + 5.6 * k, back = z + 4 * k;
    b.beam(v(x, deck(x, z - 12 * k) - 1, z - 14 * k), v(x, y - 1, back - 4), 2.2, 2, hues.hull, hues.lit);
    const rim = [v(x + 0.5, y - 5 * k, back - 4 * k), v(x + 0.5, y - 5.6 * k, back), v(x + 0.5, y + 1, back + 2.4 * k), v(x + 0.5, y + 6 * k, back + 1), v(x + 0.5, y + 6.4 * k, back - 3.4 * k), v(x + 0.5, y + 1, back - 7 * k)];
    slab(b, rim, v(-1, 0, 0), [hues.hull, hues.deep, hues.trim]);
    const face: Panel = [v(x + 0.5, y + 5.4 * k, back - 3 * k), v(x + 0.5, y + 5.4 * k, back + 0.6), v(x + 0.5, y - 4.6 * k, back - 0.4), v(x + 0.5, y - 4.6 * k, back - 3.4 * k)];
    for (const [from, to, color] of [[0.02, 0.22, hues.second], [0.3, 0.38, hues.trim]] as const) for (const side of [LIFT.line, -1 - LIFT.line]) patch(b, face, [0.04, from, 0.96, to], color, side);
    blade(b, { root: [v(0, y + 0.6, back - 5.4 * k), v(0, y + 0.6, back + 0.6)], tip: [v(x, y + 0.6, back - 5.4 * k), v(x, y + 0.6, back + 0.6)], thick: [1.1, 1.1], bands: [[0.4, hues.lit], [0.5, hues.second], [1, hues.lit]], under: hues.low });
    edge(b, [v(0, y + 0.8, back + 0.8), v(x, y + 0.8, back + 0.8)], 0.5, hues.trim);
    b.lamp(x, y + 6.6 * k, back - 1, 0.9, 0.8, 1.4, 0xff5038);
  },
];
