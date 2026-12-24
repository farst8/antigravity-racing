import type { CircuitSpec } from './circuitBuilder';

/**
 * Homenaje al ocho de Mute City: dos lóbulos que se cruzan a distinta altura, un looping al volver del grande y un
 * salto en la recta de meta. Del original solo se toma la forma general; las medidas son propias.
 */
export const EIGHT_CIRCUIT: CircuitSpec = {
  corners: [
    // Lóbulo pequeño: horquilla rápida a la derecha y vuelta por arriba.
    { x: -8900, z: 1120, radius: 1800 },
    { x: -8900, z: -3100, radius: 1800 },
    { x: 900, z: -6300, radius: 2100 },
    // Bajada por debajo de la recta y lóbulo grande a la izquierda.
    { x: -900, z: 7600, radius: 3300 },
    { x: 6200, z: 10900, radius: 4200 },
    { x: 14200, z: 7900, radius: 2900 },
    { x: 14300, z: 0, radius: 2500 },
    { x: 9600, z: 0, loop: 1700, shift: 1120 },
  ],
  startAt: 0.66,
  heights: [[0, 880], [0.09, 880], [0.2, 1400], [0.236, 1400], [0.3, 120], [0.42, 0], [0.5, 420], [0.55, 80], [0.6, 80], [0.68, 1500], [1, 1500]],
  // Ancha como la original: hay sitio para varias trazadas, y más todavía en las curvas y en el lóbulo grande.
  halfWidths: [[0, 420], [0.03, 480], [0.23, 500], [0.3, 580], [0.6, 580], [0.69, 440], [0.88, 430], [1, 420]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0.55,
  jumps: [{ at: 0.906, run: 1300, rise: 175, fall: 950, drop: 620 }],
  padsToScale: true,
  boostPads: [
    { at: 0.042, length: 170, lateral: -190, halfWidth: 70 },
    { at: 0.243, length: 170, lateral: 0, halfWidth: 70 },
    // En el lóbulo grande, uno por dentro y otro por fuera: hay que elegir trazada.
    { at: 0.402, length: 170, lateral: 270, halfWidth: 70 },
    { at: 0.402, length: 170, lateral: -270, halfWidth: 70 },
    { at: 0.51, length: 170, lateral: -60, halfWidth: 70 },
    { at: 0.592, length: 170, lateral: 240, halfWidth: 70 },
    // Antes del looping y en lo más alto, boca abajo.
    { at: 0.701, length: 170, lateral: 0, halfWidth: 70 },
    { at: 0.803, length: 170, lateral: -170, halfWidth: 70 },
    // Para salir más lejos en el salto.
    { at: 0.884, length: 170, lateral: 170, halfWidth: 70 },
  ],
  pits: [{ at: 0.142, length: 4200, lateral: -340, halfWidth: 100 }],
  open: [],
};
