import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number): ZoneSpec => ({ at, length: 170, lateral, halfWidth: 60 });

/**
 * Homenaje a Mute City 3: dos orillas unidas por horquillas, con quiebros en zeta que se pueden saltar. Cada banda de
 * salto está en el carril de dentro, antes del quiebro: por el asfalto se frena dos veces y por el aire no, pero hay que
 * llegar con velocidad y puntería, porque debajo no hay nada. Del original solo se toma la forma general; las medidas son propias.
 */
export const LEAP_CIRCUIT: CircuitSpec = {
  corners: [
    // Cabecera del oeste.
    { x: -15500, z: 6300, radius: 1700 },
    { x: -16300, z: 900, radius: 1700 },
    // Orilla de ida, hacia el este: una ese suave y dos quiebros que vuelven sobre sus pasos, el segundo más ancho.
    { x: -12600, z: -1200, radius: 2000 },
    { x: -10400, z: 200, radius: 1700 },
    { x: -6400, z: -1300, radius: 490 },
    { x: -8000, z: -2450, radius: 490 },
    { x: -1200, z: -4650, radius: 540 },
    { x: -3400, z: -5950, radius: 540 },
    // Bajada larga, codo y cabecera del este.
    { x: 1300, z: -7700, radius: 2000 },
    { x: 7000, z: 900, radius: 1400 },
    { x: 11800, z: -1500, radius: 2400 },
    { x: 17600, z: 4600, radius: 1050 },
    { x: 15100, z: 5900, radius: 1700 },
    // Orilla de vuelta, con el último quiebro justo antes de la recta de meta.
    { x: 10600, z: 1700, radius: 1900 },
    { x: 1700, z: 4100, radius: 500 },
    { x: 2600, z: 2050, radius: 500 },
  ],
  startAt: 0.3,
  heights: [
    [0, 500], [0.12, 500], [0.2, 420], [0.29, 1000], [0.315, 1000], [0.35, 880], [0.4, 880], [0.45, 740], [0.487, 1150],
    [0.565, 260], [0.66, 60], [0.74, 460], [0.83, 700], [0.92, 700], [0.95, 560], [1, 500],
  ],
  // Más ancha donde se cae: quien llega por el aire lo hace cruzado.
  halfWidths: [
    [0, 290], [0.335, 290], [0.345, 370], [0.362, 370], [0.375, 290], [0.425, 290], [0.438, 370], [0.456, 370], [0.47, 290],
    [0.935, 290], [0.945, 370], [0.965, 370], [0.98, 290], [1, 290],
  ],
  bends: [[0, 0], [1, 0]],
  maxBank: 0.5,
  leaps: [
    // Dos de lado a lado, para todos: se cae antes y con más control si se baja el morro.
    { at: 0.055, lateral: 0, halfWidth: 270 },
    // El primer quiebro se salta con turbo o apurando la velocidad; el segundo es más ancho.
    { at: 0.3035, lateral: 150, halfWidth: 120, to: [0.3513, 40] },
    { at: 0.388, lateral: 150, halfWidth: 120, to: [0.4445, -10] },
    { at: 0.503, lateral: 0, halfWidth: 270 },
    { at: 0.908, lateral: -160, halfWidth: 110, to: [0.9493, 20] },
  ],
  padsToScale: true,
  boostPads: [
    pad(0.03, 0),
    // Uno antes de cada atajo largo, en el carril de su banda. El último es corto: con turbo se pasa de largo.
    pad(0.293, 130), pad(0.377, 130),
    pad(0.605, 0), pad(0.79, -120), pad(0.976, 130),
  ],
  // En el lado contrario al último atajo: o se recarga o se salta.
  pits: [{ at: 0.842, length: 4300, lateral: 190, halfWidth: 78 }],
  open: [],
  // Muy por encima de las calles: los saltos cruzan un abismo.
  clearance: 1900,
};
