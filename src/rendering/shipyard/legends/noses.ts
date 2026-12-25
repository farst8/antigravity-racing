import type { Vec3 } from '../../../math/vec3';
import { slab } from '../../ships/forms';
import { frame as edge, patch, rivets, seam, shade } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import { BRASS, CHROME, COPPER, LAMPLIGHT, disc, glowing } from '../fittings';
import { COAL, LIFT, cell, dark, metal, metalDark, white } from '../frame';
import type { Nose } from '../noses';

/** Morros que recuerdan a vehículos de leyenda. Van detrás de los de carreras, en el orden del catálogo. */
export const LEGEND_NOSES: readonly Nose[] = [
  // Rejilla cromada con dos faros redondos.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[8, 0.98, 0.78, -0.2, 1.8], [4, 1.05, 0.96, 0, 0.6]], COAL), front = z - 8 * k, half = w * 0.5;
    // Boca ancha: marco, barras y la barra del medio.
    const rim = [v(0, y + h * 0.56, front - 1), v(half * 0.8, y + h * 0.5, front - 0.8), v(half, y, front - 0.4), v(half * 0.8, y - h * 0.5, front - 0.8), v(0, y - h * 0.56, front - 1)];
    slab(b, [v(0, y + h * 0.5, front - 0.4), v(half * 0.78, y + h * 0.44, front - 0.3), v(half * 0.94, y, front), v(half * 0.78, y - h * 0.44, front - 0.3), v(0, y - h * 0.5, front - 0.4)], v(0, 0, 1), [dark, dark, COAL]);
    edge(b, rim, 0.9, CHROME);
    for (let i = 0; i < 6; i++) { const x = (half * 0.92 * (i + 0.5)) / 6, tall = h * 0.94 * Math.sqrt(1 - (x / half) ** 2 * 0.6); b.boxes(x, y, front - 0.8, 0.34, tall, 0.6, CHROME); }
    b.boxes(0, y, front - 1.1, half * 1.8, 0.5, 0.5, CHROME);
    // Faros: copa cromada y cristal encendido.
    const r = Math.min(h * 0.5, w * 0.26, 2.6), hx = w * 0.8, hy = y + h * 0.26;
    b.turned(hx, hy, [[front + 6, r * 0.5], [front + 2, r * 1.1], [front - 0.6, r * 1.2], [front - 1.2, r * 1.2], [front - 1, r * 0.94]], 12, (seg) => (seg > 1 ? CHROME : hues.hull));
    glowing(b, hx, hy, [[front - 1.05, r * 0.96], [front - 1.7, r * 0.6], [front - 1.9, 0.05]], 12, LAMPLIGHT);
    // Parachoques con sus dos topes.
    const low = y - h * 0.86;
    b.pipe([v(0, low, front - 2.4), v(w * 0.8, low, front - 1.8), v(w * 1.16, low + 0.2, front + 2.4)], 1.5, CHROME);
    b.turned(w * 0.42, low + 0.3, [[front - 4.4, 0.1], [front - 3.6, 0.9], [front - 1.6, 1.2]], 8, () => CHROME);
    // Adorno del capó: un ala.
    slab(b, [v(0.25, y + h * 0.86, front + 1), v(0.25, y + h + 1.8, front + 5), v(0.25, y + h * 0.98, front + 6)], v(-0.5, 0, 0), [CHROME, CHROME, metal], true);
    return rows;
  },
  // Bala: el morro de los trenes más rápidos.
  ({ b, hues, y, h, w, taper }) => {
    const rows = taper([[31, 0.08, 0.05, -2.6, 0.8], [27, 0.44, 0.24, -2.4, 2.4], [19, 0.76, 0.5, -1.7, 1.4], [9, 0.95, 0.84, -0.5]], hues.hull);
    // Parabrisas negro que se funde con el lomo, faros rasgados y la franja.
    for (const kk of [0, 1]) patch(b, cell(rows, 3, kk), [0.2, 0, 0.86, kk ? 0.8 : 1], 0x10131b, LIFT.line);
    patch(b, cell(rows, 3, 0), [0.24, 0, 0.8, 0.9], shade(hues.glass, 0.7), LIFT.badge);
    for (const i of [1, 2, 3]) patch(b, cell(rows, i, 3), [0, 0.3, 1, 0.62], hues.trim, LIFT.line);
    const lamp = rows[1][2];
    b.lamp(lamp.x + 0.1, lamp.y + 0.1, lamp.z + 1.4, 0.8, 0.7, 3.2, LAMPLIGHT);
    seam(b, cell(rows, 0, 1), [0.3, 0.1, 0.92, 0.9], 0.2, hues.deep, LIFT.line);
    b.boxes(0, y - h * 0.9, rows[2][5].z, w * 0.9, 0.8, 9, metalDark);
    return rows;
  },
  // Boca de tiburón.
  ({ b, hues, taper }) => {
    const rows = taper([[24, 0.24, 0.3, -0.6], [16, 0.62, 0.64, -0.3], [8, 0.9, 0.9]], hues.trim), red = 0xa3121c;
    // La boca cruza las dos planchas del costado bajo, con los dientes por arriba y por abajo.
    for (let i = 0; i < 3; i++) {
      const panel = cell(rows, i, 4), from = i === 0 ? 0.35 : 0, to = i === 2 ? 0.7 : 1;
      patch(b, panel, [from, 0.02, to, 0.92], red, LIFT.pattern);
      const teeth = i === 0 ? 3 : 5;
      for (let n = 0; n < teeth; n++) {
        const u0 = from + ((to - from) * n) / teeth, u1 = from + ((to - from) * (n + 1)) / teeth, m = (u0 + u1) / 2;
        const p = (u: number, t: number): Vec3 => { const [a, q, c, d] = panel, near = v(a.x + (q.x - a.x) * u, a.y + (q.y - a.y) * u, a.z + (q.z - a.z) * u), far = v(d.x + (c.x - d.x) * u, d.y + (c.y - d.y) * u, d.z + (c.z - d.z) * u); return v(near.x + (far.x - near.x) * t + 0.26, near.y + (far.y - near.y) * t - 0.2, near.z + (far.z - near.z) * t); };
        b.both(p(u0, 0.02), p(m, 0.42), p(m, 0.42), p(u1, 0.02), white);
        b.both(p(u0, 0.92), p(u1, 0.92), p(m, 0.58), p(m, 0.58), white);
      }
      patch(b, cell(rows, i, 3), [from, 0.86, to, 1], COAL, LIFT.line);
    }
    // Ojo, con mala idea.
    disc(b, cell(rows, 1, 2), [0.6, 0.6], 1.5, white, LIFT.line);
    disc(b, cell(rows, 1, 2), [0.52, 0.64], 0.75, dark, LIFT.badge);
    patch(b, cell(rows, 1, 2), [0.38, 0.28, 0.86, 0.38], dark, LIFT.badge + 0.1);
    for (const n of [0, 1, 2]) patch(b, cell(rows, 2, 3), [0.3 + n * 0.2, 0.1, 0.36 + n * 0.2, 0.7], dark, LIFT.line);
    return rows;
  },
  // Aguja caída, con su visera.
  ({ b, hues, z, k, y, taper }) => {
    const rows = taper([[33, 0.04, 0.04, -5.4], [25, 0.24, 0.26, -3.6], [15, 0.52, 0.56, -1.5], [6, 0.84, 0.88, -0.2]]);
    for (const n of [0, 1]) patch(b, cell(rows, 2, n), [0.3, 0.08, 0.94, 0.92], 0x10131b, LIFT.line);
    patch(b, cell(rows, 2, 0), [0.36, 0.14, 0.56, 0.86], shade(hues.glass, 0.9), LIFT.badge);
    patch(b, cell(rows, 2, 0), [0.64, 0.14, 0.88, 0.86], shade(hues.glass, 0.7), LIFT.badge);
    edge(b, [rows[2][2], rows[2][1], rows[2][0]], 0.36, hues.deep);
    b.beam(v(0, y - 5.4, z - 33 * k), v(0, y - 6, z - 37 * k), 0.3, 0.3, metal, metal, false);
    return rows;
  },
  // Plato deflector encendido.
  ({ b, hues, k, z, y, w, h, taper }) => {
    const rows = taper([[6, 0.86, 0.88], [2, 1, 1]], hues.low), front = z - 6 * k, r = Math.min(Math.max(w * 0.76, h * 0.9), 9);
    b.turned(0, y, [[front + 1, r * 0.96], [front - 1.4, r * 1.06], [front - 2.4, r * 1.02], [front - 1, r * 0.72]], 16, (seg, face) => (seg === 2 ? (face % 2 ? COPPER : BRASS) : seg === 1 ? hues.trim : hues.second), false);
    glowing(b, 0, y, [[front - 1.1, r * 0.72], [front - 0.4, r * 0.4], [front - 0.3, 0.05]], 16, (seg, face) => (seg ? 0xc8f4ff : face % 2 ? 0x4aa8ff : 0x62b8ff));
    // Antena del centro y radios.
    b.turned(0, y, [[front - 4.6 * k, 0.1], [front - 2.6 * k, 0.5], [front - 0.4, 0.8]], 7, (seg) => (seg ? metal : hues.trim), false);
    for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * Math.PI * 2; b.beam(v(Math.sin(a) * r * 0.1, y + Math.cos(a) * r * 0.1, front - 1.6), v(Math.sin(a) * r * 0.86, y + Math.cos(a) * r * 0.86, front - 1.9), 0.4, 0.4, metalDark, metal, false); }
    rivets(b, cell(rows, 0, 1), 4, 1, 0.14, metal, 0.6);
    return rows;
  },
];
