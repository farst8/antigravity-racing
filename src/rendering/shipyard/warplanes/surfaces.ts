import type { Vec3 } from '../../../math/vec3';
import { slab } from '../../ships/forms';
import type { Panel } from '../../ships/parts';
import { faced, onPanel, patch, seam } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import type { Mount, Tail, Wings } from '../airfoil';
import { fin, wing } from '../airfoil';
import { lit } from '../fittings';
import { LIFT, REACH, metal, metalDark, white } from '../frame';

/** Alas y colas de los aviones de combate de los años ochenta. */

/** Las franjas de un ala que se hace en dos trozos: las que tocan entre esas dos fracciones de la envergadura. */
const stretch = (bands: Mount['bands'], from: number, to: number): Mount['bands'] =>
  bands.filter(([upTo], i) => upTo > from && (i === 0 || bands[i - 1][0] < to)).map(([upTo, color]) => [(Math.min(upTo, to) - from) / (to - from), color] as const);

export const WARPLANE_WINGS: ReadonlyArray<(m: Mount) => Wings> = [
  // De caza: finas, en trapecio, con el pliegue de los portaaviones y un raíl en la punta.
  (m) => {
    const { b, hues, root, out } = m, rail = Math.min(1.1, REACH - out(1, 0).x), tip = wing(m, [root(-9), root(9)], [out(1, -1.4), out(1, 7)], [1.7, 0.7]), top: Panel = faced([root(-9), root(9), out(1, 7), out(1, -1.4)]);
    patch(b, top, [0.03, 0.62, 0.97, 0.645], hues.deep, 0.62);
    patch(b, top, [0.14, 0.04, 0.17, 0.98], hues.deep, 0.85);
    // El raíl y su proyectil de adorno.
    const { x, y } = tip.front, z = (tip.front.z + tip.back.z) / 2, cx = x + Math.max(0.2, rail - 0.8);
    b.boxes(cx - 0.4, y, z + 0.6, 0.9, 1, 9, hues.second, hues.lit);
    b.turned(cx + 0.1, y, [[z - 11.4, 0.05], [z - 10, 0.5], [z - 8.6, 0.72], [z + 7.4, 0.72], [z + 8, 0.5], [z + 7.6, 0.05]], 8, (seg, face) => (seg < 2 ? hues.trim : seg === 2 ? (face % 2 ? white : 0xd6dae2) : metalDark));
    for (const [dz, high] of [[-7, 1.3], [5.4, 1.7]] as const) slab(b, [v(cx + 0.2, y + 0.4, z + dz), v(cx + 0.2, y + 0.4, z + dz + 2.4), v(cx + 0.2, y + 0.4 + high, z + dz + 2.6), v(cx + 0.2, y + 0.4 + high, z + dz + 1.6)], v(-0.2, 0, 0), [hues.second, hues.second, metal]);
    return { tip };
  },
  // Dentadas: borde de delante recto del morro a la punta, y el de detrás en zigzag.
  (m) => {
    const { b, hues, root, out } = m, notch = 0.4, lead = (reach: number): number => -21.5 + reach * 22.5, trail = (reach: number): number => lead(reach) + 9.5;
    const joint = [out(notch, lead(notch)), out(notch, trail(notch))] as const;
    wing({ ...m, bands: stretch(m.bands, 0, notch) }, [root(lead(0)), root(6)], joint, [2, 1.6], hues.second);
    const tip = wing({ ...m, emblem: 0, bands: stretch(m.bands, notch, 1) }, joint, [out(1, lead(1)), out(0.8, trail(0.8))], [1.6, 0.5], hues.second);
    // Frenos partidos en la punta, y una línea encendida a lo largo del borde.
    const outer: Panel = faced([...joint, out(0.8, trail(0.8)), out(1, lead(1))]);
    patch(b, outer, [0.3, 0.8, 0.95, 0.84], hues.deep, 0.75);
    lit(b, outer, [0.2, 0.06, 0.23, 0.8], hues.trim, 0.95);
    return { tip };
  },
  // En punta de flecha: planas y muy echadas hacia atrás.
  (m) => {
    const { b, hues, root, out } = m, tip = wing(m, [root(-16), root(8)], [out(1, 13), out(1, 19)], [1.7, 0.6], hues.second), top: Panel = faced([root(-16), root(8), out(1, 19), out(1, 13)]);
    seam(b, top, [0.3, 0.14, 0.66, 0.6], 0.26, hues.deep, 0.84);
    for (let i = 0; i < 4; i++) patch(b, top, [0.2 + (i % 2) * 0.03, 0.08 + i * 0.2, 0.23 + (i % 2) * 0.03, 0.28 + i * 0.2], hues.deep, 0.92);
    return { tip };
  },
];

/** Plano horizontal de cola: sale del costado y se echa hacia atrás. */
function stabiliser({ b, frame, k, z, hues }: Tail): void {
  const from = frame.flank(z - 5), x = from.x - 1.6, y = from.y - 1.2, reach = Math.min(REACH - x, 12.5 * k), rim: Vec3[] = [v(x, y, z - 10 * k), v(x + reach, y - 0.5, z + 1.4 * k), v(x + reach, y - 0.5, z + 6.4 * k), v(x, y, z + 3 * k)], top = faced([rim[0], rim[3], rim[2], rim[1]] as unknown as Panel);
  slab(b, rim, v(0, -0.8, 0), [hues.hull, hues.low, hues.second]);
  const flat = onPanel(top, 0.5, 0.5, 1).y > onPanel(top, 0.5, 0.5).y ? LIFT.line : -LIFT.line;
  patch(b, top, [0.04, 0.8, 0.96, 0.96], hues.second, flat);
  seam(b, top, [0.14, 0.14, 0.84, 0.7], 0.26, hues.deep, flat);
}

export const WARPLANE_FINS: ReadonlyArray<(tail: Tail) => void> = [
  // De caza: dos derivas inclinadas, adelantadas, y los planos de cola.
  (t) => {
    const { b, k, z, frame, hues } = t, x = Math.max(3, frame.offset + frame.stern.w * 0.62), face = fin(t, { x, z: z - 19 * k, high: 12.5 * k, lean: 0.34, root: 14.5 * k, tip: 6.4 * k, sweep: 10.5 * k, thick: 1 });
    lit(b, face, [0.24, 0.46, 0.62, 0.52], hues.trim, LIFT.badge);
    b.lamp(face[2].x - 0.4, face[2].y - 1, face[2].z + 0.2, 0.7, 0.9, 0.6, 0xff5038);
    stabiliser(t);
  },
  // En V: nacen juntas en el lomo y se abren.
  (t) => {
    const { b, k, z, frame } = t, x = Math.max(1.4, frame.offset), face = fin(t, { x, z: z - 13 * k, high: 9.6 * k, lean: 0.86, root: 12 * k, tip: 7 * k, sweep: 12 * k, thick: 0.9 });
    b.lamp(face[2].x - 0.4, face[2].y - 0.6, face[2].z + 0.2, 0.7, 0.7, 0.6, 0xff5038);
  },
];
