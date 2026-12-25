import { Vec3 } from '../../../math/vec3';
import { blade, faced, horn } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import { stamp } from '../emblems';
import { WOOD, WOOD_DARK, wire } from '../fittings';
import { metal, metalDark, white } from '../frame';
import type { Mount, Tip, Wings } from '../airfoil';

/** Alas que recuerdan a vehículos de leyenda. Van detrás de las de carreras, en el orden del catálogo. */

/** Corte del ala: a qué distancia de la raíz (1 es la punta), y sus bordes de delante y de detrás, contados desde su centro. */
type Cut = readonly [reach: number, front: number, back: number];

/** Ala de contorno curvo, hecha de tramos rectos. */
function planform(m: Mount, cuts: readonly Cut[], [thick, thin]: readonly [number, number], dy = 0): Tip {
  const { b, hues, bands, out, root } = m, at = (reach: number, dz: number): Vec3 => (reach <= 0 ? root(dz, dy) : out(reach, dz, dy)), deep = (reach: number): number => thick + (thin - thick) * reach;
  for (let i = 0; i < cuts.length - 1; i++) {
    const [r0, f0, b0] = cuts[i], [r1, f1, b1] = cuts[i + 1], color = (bands.find(([upTo]) => upTo >= (r0 + r1) / 2) ?? bands[bands.length - 1])[1];
    blade(b, { root: [at(r0, f0), at(r0, b0)], tip: [at(r1, f1), at(r1, b1)], thick: [deep(r0), deep(r1)], bands: [[1, color]], under: hues.low, edge: metal });
  }
  // El emblema, donde el ala aún es ancha.
  const middle = cuts.findIndex(([r]) => r >= 0.4), [r0, f0, b0] = cuts[middle], [r1, f1, b1] = cuts[middle + 1], plane = faced([at(r0, f0), at(r0, b0), at(r1, b1), at(r1, f1)]);
  if (m.emblem > 0) stamp(b, m.emblem, plane, [0.55, 0.3], v(1, 0, 0), Math.min(3, m.span * 0.16, (b0 - f0) * 0.2), deep(r0) / 2 + 0.2);
  const [reach, front, back] = cuts[cuts.length - 1], tip = { front: at(reach, front), back: at(reach, back) }, lamp = new Vec3().lerpVectors(tip.front, tip.back, 0.4);
  b.lamp(lamp.x, lamp.y, lamp.z, 0.8, 0.7, 1.6, 0xff5038);
  return tip;
}

/** Pisos de un biplano o un triplano: cada uno, a su altura y con su envergadura. El más alto cruza por encima del casco. */
function decks({ b, form, hues, bands, z, span, slope, emblem }: Mount, floors: ReadonlyArray<readonly [dy: number, wide: number, chord: number]>): Tip {
  const flank = form.flank(z), crown = form.deck(0, z), tips: Tip[] = [], reach = flank.x + span;
  for (const [dy, wide, chord] of floors) {
    const top = dy > 4, y = top ? Math.max(crown + 2.6, flank.y + dy) : flank.y + dy, from = top ? 0 : flank.x - 1.4, to = Math.max(from + 3, reach * wide), rise = slope * 0.5 * (to - from), stagger = -dy * 0.34;
    const root = [v(from, y, z - chord + stagger), v(from, y, z + chord + stagger)] as const, tip = [v(to, y + rise, z - chord * 0.86 + stagger), v(to, y + rise, z + chord * 0.9 + stagger)] as const;
    blade(b, { root, tip, thick: [1.3, 0.9], bands, under: hues.low, edge: hues.trim });
    b.boxes(to, y + rise, (tip[0].z + tip[1].z) / 2, 0.8, 0.8, chord * 1.5, hues.trim);
    if (emblem > 0 && top) stamp(b, emblem, faced([root[0], root[1], tip[1], tip[0]]), [0.52, 0.64], v(1, 0, 0), chord * 0.56, 0.8);
    tips.push({ front: tip[0], back: tip[1] });
  }
  // Montantes entre pisos, y tirantes en cruz.
  for (let i = 0; i < tips.length - 1; i++) for (const t of [0.84]) {
    const on = (n: number, back: boolean, share: number): Vec3 => { const { front, back: rear } = tips[n], p = back ? rear : front, x = Math.max(flank.x + 0.6, p.x * share); return v(x, p.y - slope * 0.5 * (p.x - x), p.z + (back ? -1.6 : 1.8)); };
    for (const back of [false, true]) b.beam(on(i, back, t), on(i + 1, back, t), 0.6, 1, WOOD_DARK, WOOD);
    wire(b, on(i, false, t), on(i + 1, true, 0.5), metal);
    wire(b, on(i + 1, false, t), on(i, true, 0.5), metal);
  }
  const last = floors.length - 1, y = Math.max(crown + 2.6, flank.y + floors[last][0]);
  for (const dz of [-3, 2.4]) b.beam(v(Math.min(3, flank.x * 0.5), form.deck(Math.min(3, flank.x * 0.5), z + dz) - 0.4, z + dz), v(2.4, y, z + dz - floors[last][0] * 0.34), 0.6, 1, WOOD_DARK, WOOD);
  const lamp = tips[last];
  b.lamp(lamp.front.x + 0.5, lamp.front.y, (lamp.front.z + lamp.back.z) / 2, 0.6, 0.8, 1.2, 0xff5038);
  return tips[last];
}

export const LEGEND_WINGS: ReadonlyArray<(m: Mount) => Wings> = [
  // Biplano.
  (m) => ({ tip: decks(m, [[-1.4, 0.9, 5.4], [8, 1, 5.8]]) }),
  // Triplano.
  (m) => ({ tip: decks(m, [[-2.6, 0.78, 4], [3, 0.86, 4], [9.4, 0.94, 4.4]]) }),
  // Elipse.
  (m) => {
    const cuts = [0, 0.2, 0.4, 0.58, 0.74, 0.87, 0.96, 1].map((r): Cut => { const half = 8.6 * Math.sqrt(Math.max(0.012, 1 - r * r)); return [r, -half * 0.86 + r * 2.4, half * 1.14 + r * 1.4]; });
    const tip = planform(m, cuts, [2, 0.5]), { b, out } = m;
    // Cañones en el borde, y el radiador debajo.
    for (const r of [0.34, 0.46]) { const p = out(r, -6.4); b.turned(p.x, p.y, [[p.z - 4.6, 0.3], [p.z, 0.4], [p.z + 1.4, 0.5]], 6, () => metalDark); }
    const p = out(0.26, 1, -1.4);
    b.boxes(p.x, p.y, p.z, 3.4, 1.4, 6, metalDark, metal);
    return { tip };
  },
  // Ojiva supersónica: una sola curva de proa a popa.
  (m) => ({ tip: planform(m, [[0, -25, 12], [0.12, -15.4, 12.2], [0.28, -8.4, 12.4], [0.5, -2.4, 12.6], [0.74, 3, 12.7], [0.92, 7.4, 12.8], [1, 10, 13]], [1.6, 0.4], -0.6) }),
  // Murciélago: tela entre varillas.
  (m) => {
    const { b, hues, root, out } = m, wrist = out(0.42, -9, 3.6), shoulder = root(-4, 0.6), heel = root(12, 0.2);
    const tips = [out(1, -3.6, -0.6), out(0.92, 7.4, -1), out(0.62, 13.4, -0.6), heel] as const;
    for (let i = 0; i < tips.length - 1; i++) {
      // Entre dos varillas, la tela se recoge hacia la muñeca.
      const scallop = new Vec3().lerpVectors(tips[i], tips[i + 1], 0.5).lerpVectors(new Vec3().lerpVectors(tips[i], tips[i + 1], 0.5), wrist, 0.3);
      b.both(wrist, tips[i], scallop, tips[i + 1], i % 2 ? hues.second : hues.secondDeep);
    }
    b.both(shoulder, wrist, wrist, heel, hues.secondDeep);
    b.beam(shoulder, wrist, 1.6, 1.3, hues.hull, hues.lit);
    for (const tip of tips.slice(0, 3)) horn(b, [[wrist.x, wrist.y, wrist.z, 0.8, 0.7], [(wrist.x + tip.x) / 2, (wrist.y + tip.y) / 2 + 0.7, (wrist.z + tip.z) / 2, 0.55, 0.55], [tip.x, tip.y, tip.z, 0.2, 0.2]], 5, (_, face) => (face % 2 ? hues.hull : hues.deep));
    horn(b, [[wrist.x, wrist.y, wrist.z, 0.8, 0.7], [wrist.x + 0.4, wrist.y + 0.9, wrist.z - 2.6, 0.6, 0.5], [wrist.x - 0.4, wrist.y + 0.3, wrist.z - 4.6, 0.1, 0.1]], 5, () => white);
    return { tip: { front: tips[0], back: tips[1] } };
  },
];
