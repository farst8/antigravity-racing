import { Vec3, clamp } from '../../math/vec3';
import { SIZE_FACTORS } from '../../shipyard/catalogue';
import { slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { bubble, intake, patch, rivets } from '../ships/parts';
import type { EnergyArc } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { seatOf } from './cockpits';
import type { Works } from './frame';
import { COAL, LIFT, metal, metalDark, white } from './frame';
import { LEGEND_EXTRAS } from './legends/extras';
import { WARPLANE_EXTRAS } from './warplanes/power';

/** Lo que se añade a una nave ya montada. Devuelve el arco eléctrico, si lo lleva. */
export const EXTRA_BUILDERS: ReadonlyArray<(works: Works) => EnergyArc | void> = [
  // Alas pequeñas delante.
  ({ b, frame, hues }) => {
    const z = frame.along(0.08), { x, y } = frame.flank(z);
    slab(b, [v(x - 1.4, y + 0.8, z - 2), v(x + 6.4, y + 2.2, z + 3), v(x + 6.4, y + 2.2, z + 5.4), v(x - 1.4, y + 0.8, z + 5)], v(0, -0.7, 0), [hues.second, hues.low, hues.trim]);
    slab(b, [v(x + 6.4, y + 1.2, z + 2.4), v(x + 6.4, y + 1.2, z + 6), v(x + 6.4, y + 4.4, z + 6.6), v(x + 6.4, y + 3.8, z + 4)], v(-0.5, 0, 0), [hues.trim, hues.deep, metalDark]);
  },
  // Tomas de aire en los costados.
  ({ b, frame, hues }) => {
    const z = frame.along(0.36), { x } = frame.flank(z), { top, side } = frame.station(z), y = side + (top - side) * 0.42, cx = Math.min(x + 0.6, 26);
    intake(b, cx, y, z, 3.6, 3.4, hues.second, 3);
    slab(b, [v(cx + 2.6, y + 2.4, z + 1), v(cx + 2.6, y + 2, z + 8), v(cx + 0.6, y + 1.2, z + 15), v(cx + 0.6, y - 1.4, z + 15), v(cx + 2.6, y - 2.4, z + 8), v(cx + 2.6, y - 2.4, z + 1)], v(-3.4, 0, 0), [hues.hull, hues.deep, hues.second]);
    const face: Panel = [v(cx + 2.6, y + 1.8, z + 1.6), v(cx + 2.6, y + 1.6, z + 7.6), v(cx + 2.6, y - 1.8, z + 7.6), v(cx + 2.6, y - 1.8, z + 1.6)];
    for (let i = 0; i < 4; i++) patch(b, face, [0.1 + i * 0.22, 0.14, 0.22 + i * 0.22, 0.86], COAL, LIFT.line);
  },
  // Patines.
  ({ b, frame, hues }) => {
    const x = frame.offset + frame.station(0).w * 0.72, low = Math.min(...frame.stations.map((s) => s.bottom)) - 3, from = frame.along(0.02), to = frame.along(0.94);
    b.beam(v(x, low, from), v(x, low, to), 1.7, 1, hues.second, hues.trim);
    b.beam(v(x, low, from), v(x, low + 2.4, from - 5), 1.6, 0.9, metal);
    for (const t of [0.2, 0.52, 0.84]) { const z = frame.along(t); b.beam(v(x, low, z), v(x - 1, frame.station(z).bottom + 1, z - 1.6), 1, 1.4, metalDark, metal); }
  },
  // Cañones de adorno.
  ({ b, frame, hues }) => {
    const z = frame.along(0.12), { x, y } = frame.flank(z), cx = x + 0.8;
    b.boxes(cx, y - 0.6, z + 4, 2.6, 2.6, 11, hues.second, hues.secondDeep);
    b.turned(cx, y - 0.6, [[z - 16, 0.35], [z - 15.8, 0.95], [z - 13, 0.95], [z - 12.8, 0.6], [z - 5, 0.6], [z - 4.8, 1.1], [z - 1, 1.2]], 7, (seg, face) => (seg === 1 ? COAL : seg === 3 ? (face % 2 ? metal : metalDark) : seg === 5 ? hues.trim : metalDark));
  },
  // Toma en el lomo, detrás del piloto.
  ({ b, frame, hues, plan }) => {
    const z = clamp(seatOf(frame, plan.hull, plan.seat) + 12, frame.along(0.4), frame.along(0.8)), y = frame.deck(0, z);
    intake(b, 0, y + 2.6, z, 4.4, 2.6, hues.trim, 2);
    slab(b, [v(3, y + 4.4, z + 1), v(2.6, y + 3.6, z + 8), v(1.2, frame.deck(1.2, z + 14) + 0.2, z + 14), v(1.6, frame.deck(1.6, z + 8) - 0.4, z + 8), v(3, y - 0.4, z + 1)], v(-1, 0, 0), [hues.second, hues.secondDeep, hues.trim]);
    b.quad(v(-3, y + 4.4, z + 1), v(3, y + 4.4, z + 1), v(2.6, y + 3.6, z + 8), v(-2.6, y + 3.6, z + 8), hues.second);
    b.quad(v(-2.6, y + 3.6, z + 8), v(2.6, y + 3.6, z + 8), v(1.2, frame.deck(1.2, z + 14) + 0.2, z + 14), v(-1.2, frame.deck(1.2, z + 14) + 0.2, z + 14), hues.secondDeep);
  },
  // Escapes a lo largo de los costados.
  ({ b, frame }) => {
    for (let i = 0; i < 3; i++) {
      const on = (t: number, out: number, up: number): Vec3 => { const z = frame.along(t), { top, side } = frame.station(z), p = frame.flank(z); return v(p.x + out, side + (top - side) * 0.3 + up - i * 0.5, z); };
      b.pipe([on(0.3 + i * 0.09, -2.4, 1.4), on(0.34 + i * 0.09, 0.6 + i * 0.5, 0.9 - i * 0.5), on(0.8, 0.9 + i * 0.5, 0.8 - i * 0.6), on(0.99, 1.4 + i * 0.5, 2.4 - i * 0.6)], 1, i % 2 ? metalDark : metal);
      const end = on(0.99, 1.4 + i * 0.5, 2.4 - i * 0.6);
      b.boxes(end.x, end.y, end.z + 0.4, 1.4, 1.4, 1.2, COAL);
    }
  },
  // Antenas y parabólica.
  ({ b, frame, hues }) => {
    const z = frame.along(0.72), x = Math.max(2.4, frame.station(z).w * 0.4) + frame.offset * 0.4, y = frame.deck(x, z);
    b.boxes(x, y + 0.4, z, 1.6, 1, 1.6, metalDark);
    b.pipe([v(x, y + 0.8, z), v(x + 0.6, y + 8, z + 2.4), v(x + 1.4, y + 13, z + 6)], 0.3, metal);
    b.lamp(x + 1.4, y + 13.2, z + 6.2, 0.6, 0.6, 0.6, hues.trim);
    const dish = frame.along(0.56), base = frame.deck(-x, dish);
    b.box(-x, base + 1, dish, 0.7, 2.4, 0.7, metalDark);
    b.turned(-x, base + 3.4, [[dish - 1.6, 2.4], [dish - 0.6, 1.6], [dish, 0.4]], 9, (_, face) => (face % 2 ? white : metal), false);
  },
  // Blindaje.
  ({ b, frame, hues }) => {
    for (const [from, to] of [[0.1, 0.36], [0.4, 0.66], [0.7, 0.94]] as const) {
      const on = (t: number, up: number, out: number): Vec3 => { const z = frame.along(t), { top, side, bottom } = frame.station(z), p = frame.flank(z); return v(p.x + out, up > 0 ? side + (top - side) * up : side - (bottom - side) * up, z); };
      const rim: Panel = [on(from, 0.6, -0.4), on(to, 0.6, -0.4), on(to, -0.7, 0.9), on(from, -0.7, 0.9)];
      slab(b, [rim[0], rim[1], rim[2], rim[3]], v(-0.9, 0, 0), [hues.second, COAL, metalDark]);
      rivets(b, rim, 4, 1, 0.12, metal, 0.8);
      patch(b, rim, [0.24, 0.3, 0.76, 0.7], hues.secondDeep, LIFT.line);
    }
  },
  // Dos postes entre los que salta un arco.
  ({ b, frame, hues, plan }) => {
    const z = frame.along(0.8), x = Math.max(4.4, frame.offset + frame.stern.w * 0.5) * (frame.twin ? 0.9 : 1), y = frame.deck(x, z), high = 6.4 * SIZE_FACTORS[plan.height];
    b.turned(x, y + 0.6, [[z - 1.7, 1.2], [z + 1.7, 1.2]], 8, () => metalDark);
    b.beam(v(x, y, z), v(x - 0.4, y + high - 1.4, z), 1.2, 1.2, COAL, metal);
    for (let i = 0; i < 3; i++) b.boxes(x - 0.1 * i, y + 1.4 + i * 1.3, z, 2.2, 0.5, 2.2, i % 2 ? hues.trim : hues.second);
    bubble(b, [x - 0.4, y + high - 1.4, z], [1.3, 1.6, 1.3], 8, 2, (row) => (row ? white : metal));
    return { x: x - 0.8, y: y + high - 0.6, z };
  },
  // Faros y tira de luz.
  ({ b, frame, hues }) => {
    const { w, top, side, z } = frame.front, x = frame.offset + w * 0.72, y = side + (top - side) * 0.5;
    b.boxes(x, y + 0.4, z - 0.6, 3, 2, 3.4, metalDark, hues.second);
    b.lamp(x, y + 0.4, z - 2.5, 2.4, 1.4, 0.4, 0xfff4d8);
    for (let i = 0; i < 7; i++) { const p = frame.flank(frame.along(0.14 + i * 0.12)); b.lamp(p.x + 0.1, p.y - 0.5, p.z, 0.6, 0.45, 3.4, i % 2 ? 0x5df2ff : 0x8af6ff); }
  },
  ...LEGEND_EXTRAS,
  ...WARPLANE_EXTRAS,
];
