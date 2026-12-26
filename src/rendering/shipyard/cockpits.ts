import { clamp } from '../../math/vec3';
import type { Rib } from '../ships/forms';
import { body, glazing } from '../ships/forms';
import { frame as edge, patch, shade } from '../ships/parts';
import { v } from '../ships/shipBuilder';
import type { Frame, Works } from './frame';
import { COAL, LIFT, cell, dark, metal, metalDark } from './frame';

/**
 * Las cabinas. Todas van sobre la cuesta de la proa, donde se juntan los dos bloques, y son cuatro o cinco planchas de cristal con un
 * marco oscuro y grueso, como en las naves del original: lo que cambia es el perfil.
 */

/** Costilla de una cabina: dónde, alto sobre la cubierta y semiancho. */
type Hoop = readonly [z: number, high: number, wide: number];
export interface Seat extends Works {
  /** Centro, y semiancho que cabe en la cubierta. */
  readonly z: number;
  readonly w: number;
  /** Cristal o carenado apoyado en la cubierta. */
  readonly glass: (hoops: readonly Hoop[], x?: number) => Rib[];
}

export const COCKPITS: ReadonlyArray<(seat: Seat) => void> = [
  // Hoja: larga y estrecha, con el pico hacia delante.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w, 6.2);
    glazing(b, glass([[z - 14, 0.1, wide * 0.24], [z - 4, 3.8, wide * 0.86], [z + 3, 5, wide], [z + 14, 0.8, wide * 0.7]]), {
      tint: hues.glass, frame: COAL, size: 0.8, posts: [1, 2], opaque: (row, strip) => (row > 1 ? (strip === 0 ? hues.second : hues.secondDeep) : undefined),
    });
  },
  // Corrida: parabrisas corto y una caída larga hasta el lomo.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.08, 7.2);
    const rows = glazing(b, glass([[z - 9, 0.1, wide * 0.6], [z - 3, 4.2, wide * 0.92], [z + 2, 5, wide], [z + 20, 0.8, wide * 0.72]]), {
      tint: hues.glass, frame: COAL, size: 0.8, posts: [1, 2], opaque: (row, strip) => (row > 1 ? (strip === 0 ? hues.lit : hues.hull) : undefined),
    });
    patch(b, cell(rows, 2, 0), [0, 0, 0.92, 0.5], hues.second, LIFT.line);
  },
  // Visera: baja y muy ancha.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.45, 10.4);
    glazing(b, glass([[z - 8, 0.2, wide * 0.78], [z - 2.4, 3.6, wide * 0.94], [z + 3, 4, wide], [z + 12, 0.6, wide * 0.8]]), {
      tint: hues.glass, frame: metalDark, size: 0.7, posts: [1], opaque: (row, strip) => (row > 1 || (row === 1 && strip === 0) ? (strip === 0 ? hues.lit : hues.second) : undefined),
    });
  },
  // Caja: recta por todos lados.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w, 6.4);
    const rows = glazing(b, glass([[z - 8, 0.2, wide * 0.86], [z - 3.6, 4.8, wide * 0.94], [z + 5, 5.4, wide], [z + 10, 0.4, wide * 0.9]]), { tint: hues.glass, frame: hues.second, size: 0.9, posts: [1, 2], opaque: (row) => (row > 1 ? hues.low : undefined) });
    patch(b, cell(rows, 1, 0), [0.3, 0, 1, 1], hues.lit, LIFT.line);
  },
  // Burbuja: de seis caras, sola en mitad de la cubierta.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.06, 6.8);
    glazing(b, glass([[z - 8, 0.1, wide * 0.5], [z - 4, 4, wide * 0.9], [z + 1, 5.4, wide], [z + 5, 4, wide * 0.9], [z + 8.6, 0.2, wide * 0.5]]), { tint: hues.glass, frame: COAL, size: 0.8, posts: [2] });
  },
  // Ranura: chapa, y una rendija para mirar.
  ({ b, hues, z, w, glass }) => {
    const wide = Math.min(w * 1.12, 7.4);
    const rows = body(b, glass([[z - 9, 0.2, wide * 0.8], [z - 3, 4.4, wide * 0.94], [z + 6, 4.6, wide], [z + 13, 0.4, wide * 0.8]]), (row, strip) => (strip === 0 ? (row === 1 ? hues.hull : hues.lit) : row === 1 ? hues.second : hues.deep));
    patch(b, cell(rows, 0, 0), [0.5, 0, 0.96, 0.96], COAL, LIFT.line);
    patch(b, cell(rows, 0, 0), [0.6, 0, 0.88, 0.9], shade(hues.glass, 1.3), LIFT.badge);
    patch(b, cell(rows, 0, 1), [0.56, 0.04, 0.98, 0.5], COAL, LIFT.line);
    patch(b, cell(rows, 1, 1), [0, 0.04, 0.5, 0.5], COAL, LIFT.line);
    patch(b, cell(rows, 1, 1), [0.06, 0.12, 0.42, 0.42], shade(hues.glass, 1.2), LIFT.badge);
  },
  // Dos plazas, una a cada lado.
  ({ b, hues, z, w, frame }) => {
    const x = clamp(w * 0.84, 3.8, 6), wide = x * 0.74, hoops: readonly Hoop[] = [[z - 7, 0.1, wide * 0.4], [z - 2, 3.6, wide * 0.92], [z + 3, 3.8, wide], [z + 9, 0.4, wide * 0.66]];
    // Cada una es entera: el lado de dentro y el de fuera.
    for (const side of [1, -1]) {
      glazing(b, hoops.map(([hz, high, half]): Rib => { const deck = frame.deck(x, hz), foot = Math.min(frame.deck(x + side * half, hz), deck); return [hz, [x, deck + high], [x + side * half * 0.5, deck + high * 0.88], [x + side * half, foot - 0.4]]; }),
        { tint: hues.glass, frame: COAL, size: 0.6, posts: [1, 2], opaque: (row) => (row > 1 ? hues.second : undefined) });
    }
  },
  // Lomo: el cristal sigue en una quilla hasta la popa.
  ({ b, hues, z, w, glass, frame }) => {
    const wide = Math.min(w * 0.94, 5.8), end = Math.max(z + 12, frame.stern.z - 4), middle = z + (end - z) * 0.36;
    const rows = glazing(b, glass([[z - 11, 0.1, wide * 0.4], [z - 3, 4.2, wide * 0.92], [z + 3, 5, wide], [middle, 4, wide * 0.6], [end, 2.4, wide * 0.4]]), {
      tint: hues.glass, frame: COAL, size: 0.7, posts: [1, 2], opaque: (row, strip) => (row > 1 ? (strip === 0 ? hues.trim : hues.second) : undefined),
    });
    const last = rows[4];
    b.both(last[0], v(0, last[2].y, last[2].z), last[2], last[1], dark);
    edge(b, [rows[3][0], rows[4][0]], 0.5, metal);
  },
];

/** Lo que crecen todas a lo largo y a lo alto: en las naves del original la cabina es una cuarta parte de la nave. */
const LONG = 1.2, TALL = 1.14;
/** Dónde va la cabina: hacia la proa o hacia la popa de su sitio normal. */
export const seatOf = (form: Frame, notch: number): number => form.joint.z - 6 - (notch - 2) * 3.4;

export function buildCockpit(works: Works): void {
  const { frame, plan } = works, z = seatOf(frame, plan.seat), own = frame.twin ? 9 : frame.station(z).w;
  const glass = (hoops: readonly Hoop[], x = 0): Rib[] => hoops.map(([at, rise, half], i) => {
    // La cola de una larga se queda donde acaba la nave.
    const hz = i === hoops.length - 1 ? Math.min(z + (at - z) * LONG, Math.max(at, frame.stern.z - 4)) : z + (at - z) * LONG, high = rise * TALL, crown = frame.deck(x, hz), foot = Math.min(frame.deck(x + half, hz), crown);
    return [hz, [x, crown + high], [x + half * 0.5, crown + high * 0.9], [x + half, foot - 0.4]];
  });
  COCKPITS[plan.cockpit]({ ...works, z, w: clamp(own * 0.54, 4, 8), glass });
}
