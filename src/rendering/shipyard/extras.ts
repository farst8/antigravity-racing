import { Vec3, clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { bubble, intake, patch } from '../ships/parts';
import type { EnergyArc } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { seatOf } from './cockpits';
import type { Works } from './frame';
import { COAL, LIFT, metal, metalDark, white } from './frame';

/** Lo que se añade a una nave ya montada, en el orden del catálogo. Devuelve el arco eléctrico, si lo lleva. */
export const EXTRA_BUILDERS: ReadonlyArray<(works: Works) => EnergyArc | void> = [
  // Alas pequeñas a los lados de la proa.
  ({ b, frame, hues }) => {
    const z = frame.joint.z - 14, { w, side } = frame.station(z), x = frame.offset + w, y = side + 0.4;
    slab(b, [v(x - 1.6, y, z - 3), v(x + 6.6, y + 1.4, z + 4), v(x + 6.6, y + 1.4, z + 8), v(x - 1, y, z + 8)], v(0, -1, 0), [hues.second, hues.low, hues.trim]);
  },
  // Tomas de aire en los costados.
  ({ b, frame, hues }) => {
    const z = frame.along(0.3), { x } = frame.flank(z), { top, side } = frame.station(z), y = side + (top - side) * 0.3, cx = Math.min(x + 0.8, 28);
    intake(b, cx, y, z, 4, 4, hues.second, 3);
    slab(b, [v(cx + 2.8, y + 2.8, z + 1), v(cx + 2.8, y + 2.2, z + 10), v(cx + 0.6, y + 1, z + 18), v(cx + 0.6, y - 1.8, z + 18), v(cx + 2.8, y - 2.8, z + 10), v(cx + 2.8, y - 2.8, z + 1)], v(-4, 0, 0), [hues.hull, hues.deep, hues.second]);
  },
  // Toma en el lomo, detrás del piloto.
  ({ b, frame, hues, plan }) => {
    const z = clamp(seatOf(frame, plan.seat) + 15, frame.along(0.16), frame.along(0.6)), y = frame.deck(0, z), deck = (x: number, dz: number): number => frame.deck(x, z + dz);
    intake(b, 0, y + 2.8, z, 5.4, 3, hues.trim, 2);
    b.both(v(3.4, y - 0.4, z + 1), v(3, deck(3, 12) - 0.4, z + 12), v(3, y + 3.4, z + 10), v(3.4, y + 4.8, z + 1), hues.secondDeep);
    b.quad(v(-3.4, y + 4.8, z + 1), v(3.4, y + 4.8, z + 1), v(3, y + 3.4, z + 10), v(-3, y + 3.4, z + 10), hues.second);
    b.quad(v(-3, y + 3.4, z + 10), v(3, y + 3.4, z + 10), v(3, deck(3, 18) - 0.2, z + 18), v(-3, deck(3, 18) - 0.2, z + 18), hues.secondDeep);
  },
  // Patines.
  ({ b, frame, hues }) => {
    const x = frame.offset + frame.station(0).w * 0.7, low = frame.station(0).bottom - 2.6, from = frame.joint.z - 6, to = frame.along(0.94);
    b.beam(v(x, low, from), v(x, low, to), 2, 1.2, hues.second, hues.trim);
    b.beam(v(x, low, from), v(x, low + 2.4, from - 5), 2, 1.1, metal);
    for (const t of [0.12, 0.8]) { const z = frame.along(t); b.beam(v(x, low, z), v(x - 1, frame.station(z).bottom + 1, z - 1.6), 1.4, 2.4, metalDark, metal); }
  },
  // Escapes a lo largo de los costados.
  ({ b, frame }) => {
    for (let i = 0; i < 2; i++) {
      const on = (t: number, out: number, up: number): Vec3 => { const z = frame.along(t), { top, side } = frame.station(z), p = frame.flank(z); return v(p.x + out, side + (top - side) * 0.3 + up - i, z); };
      const end = on(1.02, 1.4 + i, 2 - i);
      b.pipe([on(0.3 + i * 0.14, -2.6, 1.6), on(0.38 + i * 0.14, 0.6 + i, 0.8 - i), on(0.84, 0.9 + i, 0.8 - i), end], 1.5, i ? metalDark : metal);
      b.boxes(end.x, end.y, end.z + 0.4, 2, 2, 1.4, COAL);
    }
  },
  // Dos postes entre los que salta un arco.
  ({ b, frame, hues, plan }) => {
    const z = frame.along(0.8), x = Math.max(4.8, frame.offset + frame.stern.w * 0.5) * (frame.twin ? 0.9 : 1), y = frame.deck(x, z), high = 6.8 * SIZE_FACTORS[plan.height];
    b.boxes(x, y + 0.6, z, 3, 1.6, 4, metalDark);
    b.beam(v(x, y, z), v(x - 0.4, y + high - 1.4, z), 1.6, 1.6, COAL, metal);
    for (let i = 0; i < 2; i++) b.boxes(x - 0.1 * i, y + 2.2 + i * 1.6, z, 2.6, 0.7, 2.6, i % 2 ? hues.trim : hues.second);
    bubble(b, [x - 0.4, y + high - 1.4, z], [1.5, 1.7, 1.5], 6, 2, (row) => (row ? white : metal));
    return { x: x - 0.8, y: y + high - 0.6, z };
  },
  // Faros y tira de luz.
  ({ b, frame, hues }) => {
    const z = Math.max(frame.tip.z + 6, frame.joint.z - 25), { w, side, top } = frame.station(z), x = frame.offset + w * 0.88, y = side + (top - side) * 0.24 + 0.4;
    b.boxes(x, y, z, 2.6, 1.8, 4.6, hues.second, metalDark);
    b.lamp(x, y, z - 2.5, 1.9, 1.2, 0.4, 0xfff4d8);
    for (let i = 0; i < 6; i++) { const p = frame.flank(frame.along(0.08 + i * 0.16)); b.lamp(p.x + 0.1, p.y - 0.8, p.z, 0.6, 0.6, 4.4, i % 2 ? 0x5df2ff : 0x8af6ff); }
  },
  // Tubos de neón por debajo.
  ({ b, frame, hues }) => {
    const x = frame.offset + frame.station(0).keel * 0.9, y = frame.station(0).bottom - 0.4;
    b.lamp(x, y, frame.along(0.5), 0.8, 0.6, (frame.stern.z - frame.joint.z) * 0.86, hues.trim);
    const strip: Panel = [v(x + 1, y + 0.8, frame.along(0.1)), v(x + 1, y + 0.8, frame.along(0.9)), v(x + 1, y - 0.2, frame.along(0.9)), v(x + 1, y - 0.2, frame.along(0.1))];
    patch(b, strip, [0, 0, 1, 1], COAL, LIFT.line);
  },
];
/** Número del extra que alumbra la pista por debajo. */
export const UNDERGLOW = 7;
