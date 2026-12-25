import type { Vec3 } from '../../../math/vec3';
import { grille, slats, vent } from '../../ships/decals';
import { slab } from '../../ships/forms';
import { checks, frame as edge, patch, rivets, seam, shade } from '../../ships/parts';
import { v } from '../../ships/shipBuilder';
import { BRASS, CHROME, GOLD, RUBBER, WINDOW, disc, hoop, lit, porthole, wire } from '../fittings';
import type { Ring, Station } from '../frame';
import { COAL, LIFT, cell, dark, metal, metalDark, round, white } from '../frame';
import type { HullForm } from '../hulls';

/** Cascos que recuerdan a vehículos de leyenda. Van detrás de los de carreras, en el orden del catálogo. */

const between = ({ top, side }: Station, t: number): number => side + (top - side) * t;
const under = ({ side, bottom }: Station, t: number): number => side + (bottom - side) * t;

/** Platillo: dos platos unidos por el canto. */
const plate: Ring = (s) => [[0, s.top], [s.w * 0.36, between(s, 0.9)], [s.w * 0.72, between(s, 0.42)], [s.w, between(s, 0.08)], [s.w, under(s, 0.16)], [s.w * 0.58, under(s, 0.84)], [0, s.bottom]];
/** Vagón: costado a plomo y techo redondo. */
const coach: Ring = (s) => [[0, s.top], [s.w * 0.52, between(s, 0.95)], [s.w * 0.87, between(s, 0.72)], [s.w, between(s, 0.34)], [s.w, under(s, 0.36)], [s.w * 0.86, s.bottom], [0, s.bottom]];
/** Coche antiguo: capó alto y estrecho entre dos aletas redondas. */
const fender: Ring = (s) => [[0, s.top], [s.w * 0.34, between(s, 0.92)], [s.w * 0.46, between(s, 0.4)], [s.w * 0.76, between(s, 0.52)], [s.w, between(s, 0.02)], [s.w * 0.95, s.bottom], [0, s.bottom]];
/** Transbordador: lomo redondo sobre panza plana, con el canto bajo. */
const orbiter: Ring = (s) => [[0, s.top], [s.w * 0.46, between(s, 0.93)], [s.w * 0.82, between(s, 0.66)], [s.w * 0.94, between(s, 0.2)], [s.w, under(s, 0.3)], [s.w * 0.86, s.bottom], [0, s.bottom]];
/** Caras planas: ninguna mira hacia donde viene la anterior. */
const facet: Ring = (s) => [[0, s.top], [s.w * 0.1, s.top], [s.w * 0.52, between(s, 0.46)], [s.w, s.side], [s.w * 0.96, under(s, 0.2)], [s.w * 0.6, s.bottom], [0, s.bottom]];

export const LEGEND_HULLS: readonly HullForm[] = [
  { // Platillo: el contorno es un círculo.
    ring: plate, seat: [0.34, 0.6], side: 1, tops: [0, 1, 2],
    stations: [[-13, 8.4, 5, 2, -1.2], [-8, 14.6, 6.4, 2, -2], [0, 19, 8.2, 2, -3], [8, 20.6, 9, 2, -3.4], [16, 19, 8.2, 2, -3], [24, 14.6, 6.4, 2, -2], [29, 8.6, 5, 2, -1.2]],
    dress: (b, rows, hues) => {
      edge(b, rows.map((row) => row[3]), 0.9, metal);
      // Luces por todo el canto, y paneles que se abren desde el centro.
      for (let i = 0; i < rows.length - 1; i++) {
        for (const u of [0.25, 0.75]) lit(b, cell(rows, i, 3), [u - 0.12, 0.2, u + 0.12, 0.8], (i * 2 + (u > 0.5 ? 1 : 0)) % 2 ? 0x8dffb0 : 0xfff0a0);
        seam(b, cell(rows, i, 1), [0.04, 0.06, 0.96, 0.94], 0.26, hues.deep, LIFT.line);
        seam(b, cell(rows, i, 2), [0.04, 0.06, 0.96, 0.94], 0.26, i % 2 ? hues.trim : hues.low, LIFT.line);
      }
      for (const i of [2, 3]) disc(b, cell(rows, i, 4), [0.5, 0.5], 2.4, 0x9dffc4, LIFT.line, b.light);
    },
  },
  { // Zepelín.
    ring: round, seat: [0.2, 0.7], side: 2, tops: [0, 1],
    stations: [[-13, 8, 10.6, 4, -2], [-6, 12, 14, 4, -4.8], [3, 14, 15.6, 4, -6], [12, 13.6, 15.2, 4, -5.8], [21, 10.6, 12.8, 4, -3.6], [29, 6, 9, 4, -0.6]],
    dress: (b, rows, hues, form) => {
      // Cuadernas bajo la tela, y larguerillos.
      for (let i = 1; i < rows.length - 1; i++) hoop(b, rows[i], 0.36, hues.deep, 6);
      for (const k of [1, 2, 3, 4]) edge(b, rows.map((row) => row[k]), 0.3, k % 2 ? hues.deep : hues.low);
      // Góndola con las ventanas encendidas.
      const at = form.along(0.36), { bottom } = form.station(at), y = bottom - 0.9;
      b.pods([{ z: at - 8, outline: [[0, y + 1.6], [0.4, y + 1.4], [0.4, y - 0.4], [0, y - 0.6]] }, { z: at - 5, outline: [[0, y + 1.6], [2.8, y + 1.6], [2.4, y - 1.4], [0, y - 1.4]] }, { z: at + 6, outline: [[0, y + 1.6], [2.8, y + 1.6], [2.4, y - 1.4], [0, y - 1.4]] }, { z: at + 9, outline: [[0, y + 1.6], [0.4, y + 1.4], [0.4, y + 0.2], [0, y]] }], 0.01, (_, strip) => (strip === 1 ? hues.second : strip === 2 ? COAL : hues.trim));
      for (let i = 0; i < 4; i++) b.lamp(2.66, y + 0.3, at - 3.4 + i * 2.6, 0.3, 1.1, 1.7, WINDOW);
      for (const dz of [-4, 5]) wire(b, v(2.2, y + 1.4, at + dz), v(6, bottom + 2.2, at + dz * 1.8), metal);
    },
  },
  { // Tren aerodinámico.
    ring: coach, seat: [0.02, 0.4], side: 3, tops: [0, 1, 2],
    stations: [[-13, 9.6, 9.8, 2.2, -4], [-8, 10.8, 11.6, 2.4, -4.8], [2, 11, 12, 2.4, -5], [12, 11, 12, 2.4, -5], [22, 11, 12, 2.4, -5], [29, 10.6, 11.2, 2.4, -4.6]],
    dress: (b, rows, hues) => {
      for (let i = 1; i < rows.length - 1; i++) {
        const side = cell(rows, i, 2);
        // Ventanillas seguidas, con su marco.
        patch(b, side, [0.03, 0.16, 0.97, 0.92], COAL, LIFT.line);
        for (let n = 0; n < 3; n++) lit(b, side, [0.08 + n * 0.3, 0.28, 0.3 + n * 0.3, 0.8], n === 1 && i === 2 ? 0x6b5030 : WINDOW);
        slats(b, cell(rows, i, 5), [0.1, 0.1, 0.9, 0.7], 5);
      }
      // Puerta, y aire acondicionado en el techo.
      seam(b, cell(rows, 1, 3), [0.12, 0.06, 0.42, 0.98], 0.3, metalDark, LIFT.badge);
      for (const i of [2, 3]) b.boxes(0, rows[i][0].y + 0.4, rows[i][0].z + 4, 8, 1, 5.4, metalDark, metal);
      for (const row of rows.slice(1, -1)) hoop(b, row, 0.34, hues.low);
      edge(b, rows.map((row) => row[4]), 0.5, hues.trim);
    },
  },
  { // Submarino.
    ring: round, seat: [0.16, 0.56], side: 2, tops: [0, 1],
    stations: [[-13, 8.6, 9.6, 2.4, -4.4], [-6, 10.6, 11.4, 2.4, -6], [5, 11.2, 12, 2.4, -6.4], [15, 10.8, 11.6, 2.4, -6], [23, 8.8, 10, 2.4, -4.6], [29, 6, 7.6, 2.4, -2.4]],
    dress: (b, rows, hues) => {
      for (let i = 0; i < 4; i++) {
        // Por encima del dorsal, y uno grande a proa.
        porthole(b, cell(rows, i, 1), [0.5, 0.56], 1.5, BRASS, 0x8fe9ff);
        rivets(b, cell(rows, i, 1), 7, 1, 0.07, BRASS, 0.55);
        rivets(b, cell(rows, i, 3), 7, 1, 0.07, metalDark, 0.55);
      }
      porthole(b, cell(rows, 0, 2), [0.5, 0.5], 2.2, BRASS, 0x8fe9ff);
      for (const row of rows.slice(1, -1)) hoop(b, row, 0.5, hues.low, 6);
      // Quilla dentada y lomo de sierra, como en los grabados.
      for (let i = 0; i < 6; i++) slab(b, [v(0.35, rows[2][0].y - 0.5, rows[2][0].z - 9 + i * 3.6), v(0.35, rows[2][0].y + 1.9, rows[2][0].z - 6.4 + i * 3.6), v(0.35, rows[2][0].y - 0.5, rows[2][0].z - 5.8 + i * 3.6)], v(-0.7, 0, 0), [BRASS, BRASS, GOLD], true);
      // Timones de profundidad a proa.
      const [, , , flank] = rows[1];
      slab(b, [v(flank.x - 1, flank.y, flank.z - 3), v(flank.x + 5.4, flank.y - 0.6, flank.z - 0.4), v(flank.x + 5.4, flank.y - 0.6, flank.z + 2.6), v(flank.x - 1, flank.y, flank.z + 4)], v(0, -0.8, 0), [hues.second, hues.low, BRASS]);
      edge(b, rows.map((row) => v(0, row[6].y - 0.4, row[6].z)), 1.2, hues.deep);
    },
  },
  { // Coche de los años treinta.
    ring: fender, seat: [0.3, 0.58], side: 4, tops: [0, 2],
    stations: [[-13, 11.6, 8.4, 0.6, -3.6], [-7, 14.4, 9.6, 1.8, -4], [2, 12.6, 10, -0.6, -4], [11, 12.2, 10, -1.2, -4], [20, 14.8, 9.4, 1.6, -4], [29, 12, 6.6, 0.2, -3.2]],
    dress: (b, rows, hues) => {
      // Rejilla del capó y molduras cromadas.
      for (const i of [0, 1]) slats(b, cell(rows, i, 1), [0.16, 0.16, 0.88, 0.8], 6, false, CHROME);
      edge(b, rows.map((row) => v(0, row[0].y + 0.1, row[0].z)), 0.45, CHROME);
      edge(b, rows.map((row) => row[4]), 0.5, CHROME);
      // Estribo entre las dos aletas.
      const [from, to] = [rows[2][5], rows[4][5]];
      b.beam(v(from.x + 1.2, from.y + 0.7, from.z - 2), v(to.x - 1, to.y + 0.7, to.z - 3), 3.2, 0.9, RUBBER, CHROME);
      for (const i of [0, 3]) seam(b, cell(rows, i, 3), [0.12, 0.12, 0.88, 0.88], 0.26, hues.deep, LIFT.line);
      for (const i of [2]) { seam(b, cell(rows, i, 4), [0.1, 0.06, 0.9, 0.94], 0.24, hues.low, LIFT.line); patch(b, cell(rows, i, 4), [0.7, 0.3, 0.84, 0.4], CHROME, LIFT.badge); }
    },
  },
  { // Transbordador espacial.
    ring: orbiter, seat: [0.04, 0.3], side: 2, tops: [0, 1],
    stations: [[-13, 8.4, 9, 1, -3.4], [-7, 10.6, 11.4, 1, -4], [3, 11.4, 12, 1, -4.2], [14, 11.6, 12, 1, -4.2], [23, 12.2, 12.4, 1, -4.2], [29, 12, 11.8, 1, -4]],
    dress: (b, rows, hues, form) => {
      // Losetas negras abajo y alrededor del morro.
      for (let i = 0; i < rows.length - 1; i++) for (const k of [3, 4]) {
        patch(b, cell(rows, i, k), [0.01, k === 3 ? 0.36 : 0.02, 0.99, 0.98], 0x24272f, LIFT.pattern);
        checks(b, cell(rows, i, k), [0.02, k === 3 ? 0.4 : 0.06, 0.98, 0.94], 6, 3, 0x343842, LIFT.line);
      }
      // Bodega: dos puertas con sus bisagras.
      for (const i of [1, 2]) { seam(b, cell(rows, i, 0), [0.02, 0.06, 0.98, 1], 0.3, metalDark, LIFT.line); seam(b, cell(rows, i, 1), [0.02, 0, 0.98, 0.9], 0.3, metalDark, LIFT.line); for (const u of [0.2, 0.5, 0.8]) patch(b, cell(rows, i, 1), [u, 0.84, u + 0.08, 1], metal, LIFT.badge); }
      // Bultos de maniobra a los lados de la cola.
      const z = form.along(0.88), x = 6.4, y = form.deck(x, z);
      b.turned(x, y + 0.6, [[z - 9, 0.3], [z - 6, 2.2], [z, 2.9], [z + 4.6, 2.8], [z + 6, 1.7], [z + 5.4, 0.1]], 9, (seg, face) => (seg > 3 ? dark : seg === 0 ? metal : face % 2 ? white : hues.lit));
      // Arranque del ala, desde la mitad.
      const f = (t: number): Vec3 => form.flank(form.along(t));
      slab(b, [v(f(0.24).x - 0.6, f(0.24).y - 1.6, f(0.24).z), v(f(0.62).x + 2.6, f(0.62).y - 1.6, f(0.62).z), v(f(0.94).x + 3.4, f(0.94).y - 1.6, f(0.94).z), v(f(0.94).x - 1, f(0.94).y - 1.6, f(0.94).z)], v(0, -1.1, 0), [hues.hull, 0x24272f, 0x343842]);
    },
  },
  { // Furtivo.
    ring: facet, seat: [0.06, 0.46], side: 1, tops: [0, 1, 2],
    stations: [[-13, 11, 5.8, 0.8, -1.2], [-3, 14.6, 10.6, 1, -1.9], [8, 14, 9.2, 1, -2.1], [18.5, 11, 7.4, 1.1, -1.9], [29, 7.4, 5.3, 1.2, -1.1]],
    dress: (b, rows, hues) => {
      // Juntas en dientes de sierra, y las bocas tapadas con rejilla.
      for (let i = 0; i < rows.length - 1; i++) for (const k of [1, 2]) {
        const panel = cell(rows, i, k);
        for (let n = 0; n < 4; n++) patch(b, panel, [0.04, 0.06 + n * 0.24, 0.1 + (n % 2) * 0.05, 0.18 + n * 0.24], hues.low, LIFT.line);
      }
      grille(b, cell(rows, 1, 1), [0.3, 0.3, 0.72, 0.7], 7, 4);
      edge(b, rows.map((row) => row[3]), 0.36, shade(hues.low, 0.8));
      edge(b, rows.map((row) => row[1]), 0.36, hues.low);
      vent(b, cell(rows, 2, 2), [0.5, 0.4], 1.6);
      lit(b, cell(rows, 1, 2), [0.2, 0.5, 0.8, 0.56], hues.trim);
    },
  },
];
