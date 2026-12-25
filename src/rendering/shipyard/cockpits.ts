import { clamp, lerp } from '../../math/vec3';
import type { Rib } from '../ships/forms';
import { body, glazing, slab } from '../ships/forms';
import { bubble, frame as edge, patch, rivets, seam, shade } from '../ships/parts';
import { v } from '../ships/shipBuilder';
import type { Frame, Works } from './frame';
import { LIFT, cell, dark, metal, metalDark, white } from './frame';
import { HULLS } from './hulls';

/** Costilla de una cabina: dónde, alto sobre la cubierta y semiancho. */
type Hoop = readonly [z: number, high: number, wide: number];

interface Seat extends Works {
  /** Centro, y semiancho que cabe en la cubierta. */
  readonly z: number;
  readonly w: number;
  /** Cristal o carenado apoyado en la cubierta. */
  readonly glass: (hoops: readonly Hoop[], x?: number) => Rib[];
}

const SKULL = 9;
/** Piloto: casco, visera y hombros. */
function pilot({ b, hues }: Seat, x: number, y: number, z: number): void {
  b.boxes(x, y + 0.5, z + 0.5, 3.6, 1.6, 2, hues.trim, hues.trim);
  bubble(b, [x, y + 1.5, z], [1.5, 1.9, 1.6], SKULL, 3, (row, face) => (row === 0 && (face < 2 || face > SKULL - 3) ? 0x101420 : row === 2 ? hues.trim : white));
}

export const COCKPITS: ReadonlyArray<(seat: Seat) => void> = [
  // Burbuja.
  ({ b, hues, z, w, glass, frame }) => {
    const wide = Math.min(w, 5.2), rows = glazing(b, glass([[z - 6.6, 0.3, wide * 0.4], [z - 4.8, 2.9, wide * 0.8], [z - 1.4, 5, wide], [z + 2.4, 4.9, wide], [z + 5.4, 2.8, wide * 0.8], [z + 6.8, 0.3, wide * 0.4]]), { tint: hues.glass, frame: metalDark, size: 0.7 });
    edge(b, rows.map((row) => v(0, row[0].y + 0.1, row[0].z)), 0.35, metal);
    b.boxes(0, frame.deck(0, z + 8) + 0.6, z + 8.6, wide * 1.1, 1.6, 3, hues.second, hues.trim);
  },
  // Caza.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w, 4.8);
    const rows = glazing(b, glass([[z - 10, 0.2, wide * 0.42], [z - 5, 3.4, wide * 0.86], [z - 1, 4.8, wide], [z + 4, 4.5, wide], [z + 9, 2.8, wide * 0.8], [z + 15, 0.5, wide * 0.4]]), {
      tint: hues.glass, frame: hues.second, size: 0.7, posts: [1, 2, 3], opaque: (row, strip) => (row > 2 ? (strip === 0 ? hues.lit : hues.hull) : undefined),
    });
    seam(b, cell(rows, 3, 1), [0.1, 0.1, 0.9, 0.9], 0.24, hues.deep, LIFT.line);
  },
  // Visera.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.15, 7.4);
    const rows = glazing(b, glass([[z - 6, 0.4, wide * 0.72], [z - 3.6, 2.7, wide * 0.9], [z - 0.6, 3.4, wide], [z + 5, 3.2, wide * 0.94], [z + 11, 0.5, wide * 0.6]]), {
      tint: hues.glass, frame: hues.trim, size: 0.6, opaque: (row, strip) => (row > 1 ? (strip === 2 && row === 2 ? undefined : strip === 0 ? hues.lit : hues.hull) : undefined),
    });
    patch(b, cell(rows, 2, 0), [0.2, 0, 0.8, 0.6], hues.second, LIFT.line);
    edge(b, [rows[1][3], rows[1][2], rows[1][1], rows[1][0]], 0.5, metalDark);
  },
  // Descubierto.
  (seat) => {
    const { b, hues, z, w, frame } = seat, wide = Math.min(w, 4.6), y = frame.deck(0, z) + 0.1;
    slab(b, [v(0, y, z - 6), v(wide, y, z - 4), v(wide, y, z + 5), v(0, y, z + 6)], v(0, 0.35, 0), [dark, dark, metalDark]);
    edge(b, [v(0, y + 0.6, z - 6.2), v(wide, y + 0.6, z - 4), v(wide, y + 0.6, z + 5), v(0, y + 0.6, z + 6)], 0.9, hues.second);
    slab(b, [v(0, y + 0.4, z - 6.6), v(wide * 0.9, y + 0.4, z - 4.8), v(wide * 0.66, y + 3.4, z - 3), v(0, y + 3.6, z - 4.4)], v(0, 0.1, 0.4), [hues.glass, shade(hues.glass, 0.7), metal]);
    pilot(seat, 0, y + 0.8, z + 0.6);
    // Arco de seguridad y reposacabezas.
    b.boxes(0, y + 2.2, z + 4, 3.4, 3.6, 1.6, hues.trim);
    b.pipe([v(2.9, y, z + 5), v(2.6, y + 5.6, z + 5), v(0, y + 6.4, z + 5)], 0.6, metal);
    b.pipe([v(2.6, y + 5.4, z + 5), v(2.6, y + 0.4, z + 10)], 0.5, metalDark);
  },
  // Torreta.
  ({ b, hues, z, w, frame }) => {
    const wide = Math.min(w * 1.05, 6), y = frame.deck(0, z) - 0.6;
    const ring = (r: number, h: number, i: number): ReturnType<typeof v> => v(Math.sin(((i + 0.5) * Math.PI) / 4) * r, y + h, z - Math.cos(((i + 0.5) * Math.PI) / 4) * r * 1.1);
    for (let i = 0; i < 8; i++) {
      const side = (r0: number, h0: number, r1: number, h1: number, color: number): void => b.quad(ring(r0, h0, i), ring(r1, h1, i), ring(r1, h1, i + 1), ring(r0, h0, i + 1), color);
      side(wide, 0, wide, 1.8, i % 2 ? hues.second : hues.secondDeep);
      side(wide * 0.93, 1.8, wide * 0.74, 4.4, shade(hues.glass, i % 2 ? 0.8 : 1.1));
      side(wide * 0.76, 4.4, 0.1, 5.6, i % 2 ? metalDark : metal);
      b.beam(ring(wide * 0.95, 1.8, i), ring(wide * 0.76, 4.5, i), 0.6, 0.6, metalDark, metalDark, false);
    }
    b.boxes(0, y + 5.8, z, 1.6, 0.9, 1.6, hues.trim);
  },
  // Ranura.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.1, 7);
    const rows = body(b, glass([[z - 8, 0.2, wide * 0.8], [z - 5, 2.8, wide * 0.96], [z - 1, 4.4, wide], [z + 5, 4.2, wide], [z + 11, 0.3, wide * 0.7]]), (_, strip) => (strip === 0 ? hues.lit : strip === 1 ? hues.second : hues.secondDeep));
    patch(b, cell(rows, 1, 0), [0.1, 0, 0.5, 0.96], dark, LIFT.line);
    patch(b, cell(rows, 1, 0), [0.2, 0, 0.4, 0.9], shade(hues.glass, 1.2), LIFT.badge);
    patch(b, cell(rows, 1, 1), [0.3, 0.1, 0.8, 0.44], dark, LIFT.line);
    patch(b, cell(rows, 1, 1), [0.38, 0.16, 0.74, 0.38], shade(hues.glass, 1.2), LIFT.badge);
    for (const i of [2, 3]) rivets(b, cell(rows, i, 1), 4, 1, 0.12, metal, 0.6);
    b.boxes(0, rows[2][0].y + 0.4, z + 2, 3, 0.8, 3, metalDark, metal);
  },
  // Dos plazas.
  ({ b, hues, z, w, frame }) => {
    const x = Math.min(w * 0.62, 4.6), wide = Math.min(w * 0.46, 3), hoops: readonly Hoop[] = [[z - 4.8, 0.2, wide * 0.4], [z - 3, 2.6, wide * 0.86], [z, 3.8, wide], [z + 3, 3, wide * 0.9], [z + 5.4, 0.3, wide * 0.5]];
    // Cada burbuja es entera: el lado de dentro y el de fuera.
    for (const side of [1, -1]) {
      const rows = hoops.map(([hz, high, half]): Rib => {
        const deck = Math.min(frame.deck(x + side * half, hz), frame.deck(x, hz));
        return [hz, [x, deck + high], [x + side * half * 0.6, deck + high * 0.86], [x + side * half, deck - 0.3]];
      });
      glazing(b, rows, { tint: hues.glass, frame: metalDark, size: 0.5 });
    }
    b.boxes(0, frame.deck(0, z) + 0.7, z, 1.2, 1.6, 9, hues.second, hues.trim);
    b.boxes(x, frame.deck(x, z + 6) + 0.4, z + 6.4, wide * 1.6, 1.2, 2.4, hues.second, hues.trim);
  },
  // Cristal corrido.
  ({ b, hues, z, w, glass, frame }) => {
    const wide = Math.min(w, 4.6), end = Math.min(z + 25, frame.stern.z - 3), span = end - z;
    const rows = glazing(b, glass([[z - 7.4, 0.2, wide * 0.4], [z - 3, 3.6, wide * 0.92], [z + span * 0.16, 4.6, wide], [z + span * 0.38, 4.2, wide * 0.94], [z + span * 0.6, 3.2, wide * 0.8], [z + span * 0.8, 2, wide * 0.62], [end, 0.3, wide * 0.36]]), { tint: hues.glass, frame: hues.trim, size: 0.55, posts: [1, 2, 3, 4, 5] });
    edge(b, rows.map((row) => v(0, row[0].y + 0.1, row[0].z)), 0.4, hues.second);
  },
];

/** Dónde va la cabina: el sitio elegido, dentro de lo que deja el casco. */
export const seatOf = (form: Frame, hull: number, notch: number): number => {
  const [front, back] = HULLS[hull].seat;
  return form.along(lerp(back, front, notch / 4));
};

export function buildCockpit(works: Works): void {
  const { frame, plan } = works, z = seatOf(frame, plan.hull, plan.seat), own = frame.twin ? 6.4 : frame.station(z).w;
  const glass = (hoops: readonly Hoop[], x = 0): Rib[] => hoops.map(([hz, high, half]) => {
    const crown = frame.deck(x, hz), foot = Math.min(frame.deck(x + half, hz), crown);
    return [hz, [x, crown + high], [x + half * 0.56, crown + high * 0.88], [x + half * 0.92, lerp(foot, crown + high, 0.42)], [x + half, foot - 0.35]];
  });
  COCKPITS[plan.cockpit]({ ...works, z, w: clamp(own * 0.62, 3, 7.5), glass });
}
