import { glazing } from '../../ships/forms';
import { frame as edge, patch } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import type { Seat } from '../cockpits';
import { CHROME, GOLD, WINDOW, upright } from '../fittings';
import { COAL, LIFT, cell, dark, hullDark, metal, metalDark, white } from '../frame';

/** Cabinas que recuerdan a vehículos de leyenda. Van detrás de las de carreras, en el orden del catálogo. */
export const LEGEND_COCKPITS: ReadonlyArray<(seat: Seat) => void> = [
  // Techo de coche, con sus cromados.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.16, 7.6);
    const rows = glazing(b, glass([[z - 8.6, 0.2, wide * 0.86], [z - 4.4, 5, wide * 0.94], [z - 1, 5.8, wide], [z + 4.4, 5.6, wide], [z + 9, 4, wide * 0.94], [z + 13.4, 0.3, wide * 0.8]]), {
      tint: hues.glass, frame: CHROME, size: 0.55, posts: [1, 3], opaque: (row, strip) => (row > 0 && row < 4 && strip < 1 ? hues.second : row > 0 && row < 4 && strip === 1 ? hues.secondDeep : undefined),
    });
    edge(b, rows.slice(1, 5).map((row) => row[1]), 0.36, CHROME);
    b.beam(rows[2][2], rows[2][3], 0.6, 0.6, CHROME);
    // Asientos que se adivinan, y la luneta con sus persianas.
    for (let i = 0; i < 4; i++) patch(b, cell(rows, 4, 0), [0.12 + i * 0.22, 0.04, 0.22 + i * 0.22, 0.96], dark, LIFT.line);
  },
  // Cápsula espacial.
  ({ b, hues, z, w, frame }) => {
    const r = Math.min(w * 1.02, 6), y = frame.deck(0, z);
    upright(b, 0, y - 0.6, z, [[0, r * 1.02], [1, r * 1.1], [1.7, r * 1.04], [r * 1.26, r * 0.42], [r * 1.42, r * 0.36], [r * 1.62, r * 0.2], [r * 1.64, 0.05]], 14, (seg, face) => (seg < 1 ? hullDark : seg === 1 ? GOLD : seg === 2 ? (face % 7 === 0 ? hues.trim : face % 2 ? white : 0xdcdfe6) : seg === 3 ? hues.second : metal));
    // Ventanas triangulares y toberas de maniobra.
    for (const a of [-0.42, 0.42]) {
      const at = (up: number, turn: number, out = 0.3) => { const t = (up - 1.7) / (r * 1.26 - 1.7), radius = r * (1.04 + (0.42 - 1.04) * t) + out; return v(Math.sin(a + turn) * radius, y - 0.6 + up, z - Math.cos(a + turn) * radius); };
      b.quad(at(r * 0.5, -0.2, 0.36), at(r * 0.5, 0.2, 0.36), at(r * 0.86, 0.13, 0.36), at(r * 0.86, -0.13, 0.36), COAL);
      b.light.quad(at(r * 0.55, -0.14, 0.5), at(r * 0.55, 0.14, 0.5), at(r * 0.8, 0.09, 0.5), at(r * 0.8, -0.09, 0.5), WINDOW);
    }
    for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * Math.PI * 2; b.box(Math.sin(a) * r * 0.92, y + r * 0.34, z + Math.cos(a) * r * 0.92, 1.1, 1.1, 1.1, metalDark, metal); }
    b.pipe([v(0, y + r, z), v(0, y + r * 1.02 + 3.4, z)], 0.4, metal, false);
    b.lamp(0, y + r + 3.6, z, 0.7, 0.7, 0.7, 0xff5038);
  },
];
