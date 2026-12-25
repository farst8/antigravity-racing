import { clamp } from '../../../math/vec3';
import { slab } from '../../ships/forms';
import type { EnergyArc } from '../../ships/shipBuilder';
import { v } from '../../ships/shipBuilder';
import { seatOf } from '../cockpits';
import { CHROME, axle } from '../fittings';
import type { Works } from '../frame';
import { COAL, dark, metal, metalDark, white } from '../frame';

/** Hueco de la cubierta por delante de la cabina, y por detrás. */
const ahead = ({ frame, plan }: Works, room: number): number => clamp(seatOf(frame, plan.hull, plan.seat) - room, frame.front.z + 1.5, frame.stern.z);
const behind = ({ frame, plan }: Works, room: number): number => clamp(seatOf(frame, plan.hull, plan.seat) + room, frame.along(0.4), frame.along(0.86));

/** Extras que recuerdan a vehículos de leyenda. Van detrás de los de carreras, en el orden del catálogo. */
export const LEGEND_EXTRAS: ReadonlyArray<(works: Works) => EnergyArc | void> = [
  // Compresor que asoma por el capó.
  (works) => {
    const { b, frame, hues } = works, z = ahead(works, 13), y = frame.deck(0, z);
    b.box(0, y + 1.2, z + 0.4, 4.4, 2.8, 6.6, metalDark, metal);
    b.box(0, y + 3.2, z + 0.2, 5.4, 1.6, 6, CHROME, CHROME);
    for (let i = 0; i < 3; i++) b.box(0, y + 3.2, z - 1.6 + i * 1.8, 5.6, 1.8, 0.4, metalDark, metalDark);
    slab(b, [v(0, y + 7, z - 3.2), v(3.2, y + 6.8, z - 3), v(3, y + 6.2, z + 3.6), v(0, y + 6.4, z + 4)], v(0, -2.2, 0), [hues.trim, COAL, hues.second]);
    // Tres bocas con sus mariposas.
    for (const x of [0, 1.9]) b.boxes(x, y + 5.8, z - 3.3, 1.5, 1.4, 0.5, dark, metal);
    axle(b, 1.4, y + 2, z - 3.4, [[0, 1.2], [0.8, 1.2], [0.9, 0.05]], 9, CHROME);
    b.boxes(3.1, y + 1.6, z + 0.4, 1.2, 1.4, 5, hues.second, CHROME);
  },
  // Sirena: roja a un lado y azul al otro, en su arco.
  (works) => {
    const { b, frame } = works, z = behind(works, 9.4), x = clamp(frame.station(z).w * 0.6, 3.4, 6.4), y = Math.max(frame.deck(0, z), frame.deck(x, z)) + 6.6;
    b.pipe([v(x, frame.deck(x, z) - 0.4, z + 1), v(x * 0.94, y - 0.9, z), v(0, y - 0.7, z)], 0.7, metalDark);
    b.box(0, y - 0.2, z, x * 2.1, 0.6, 2.4, COAL, metalDark);
    for (const [side, color, glare] of [[1, 0x2f6bff, 0x9cc2ff], [-1, 0xff2a2a, 0xffa090]] as const) {
      b.lamp(side * x * 0.62, y + 0.8, z, x * 0.74, 1.4, 1.9, color, false);
      b.lamp(side * x * 0.62, y + 1.65, z, x * 0.4, 0.3, 1, glare, false);
    }
    b.box(0, y + 0.8, z, x * 0.42, 1.2, 1.8, white, metal);
  },
  // Neón bajo la panza. Lo que alumbra la pista, en rendering/shipEffects.ts.
  ({ b, frame, hues }) => {
    for (let i = 0; i < 6; i++) { const z = frame.along(0.06 + i * 0.16), { w, bottom } = frame.station(z), next = frame.station(z + 6.4); b.beam(v(frame.offset + w * 0.8, bottom - 0.3, z), v(frame.offset + next.w * 0.8, next.bottom - 0.3, z + 6.4), 0.7, 0.6, hues.trim, hues.trim, true, b.light); }
    const { front, stern } = frame;
    b.lamp(frame.offset, front.bottom - 0.3, front.z + 0.2, front.w * 1.5, 0.6, 0.6, hues.trim);
    b.lamp(frame.offset, stern.bottom - 0.3, stern.z - 0.2, stern.w * 1.5, 0.6, 0.6, hues.trim);
  },
];
