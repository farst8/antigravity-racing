import type { CircuitSpec } from './circuitBuilder';

const TUBE = Math.PI * 2;

/**
 * Homenaje a las pistas urbanas de Mute City: ciudad elevada al anochecer, recta de salida
 * larga con recarga junto a meta y curvas rápidas enlazadas. El trazado es propio; del
 * original solo se toman la escala (~77 000 unidades por vuelta) y el semiancho (260).
 */
export const METRO_CIRCUIT: CircuitSpec = {
  corners: [
    { x: 0, z: -10178, radius: 2450 },
    { x: 6726, z: -12213, radius: 2150 },
    { x: 10266, z: -7257, radius: 1900 },
    { x: 5841, z: -3806, radius: 1150 },
    { x: 9735, z: 531, radius: 1800 },
    { x: 16107, z: -2124, radius: 2350 },
    { x: 19028, z: 4071, radius: 2350 },
    { x: 13275, z: 9735, radius: 2700 },
    { x: 7257, z: 6549, radius: 1700 },
    { x: 4071, z: 11151, radius: 1700 },
    { x: 0, z: 9912, radius: 1700 },
  ],
  startAt: 0.42,
  heights: [
    [0, 0], [0.1, 0], [0.17, 900], [0.25, 900], [0.285, 430], [0.298, 640], [0.311, 400], [0.34, 200], [0.44, 700], [0.49, 1300],
    [0.6, 250], [0.638, 250], [0.657, 560], [0.678, 250], [0.755, 760], [0.769, 640], [0.782, 850], [0.795, 610],
    [0.828, 330], [0.841, 540], [0.854, 300], [0.9, 0], [1, 0],
  ],
  halfWidths: [[0, 260], [0.465, 260], [0.505, 760], [0.6, 760], [0.64, 260], [1, 260]],
  bends: [[0, 0], [0.47, 0], [0.51, TUBE], [0.595, TUBE], [0.635, 0], [1, 0]],
  maxBank: 0.55,
  boostPads: [
    { at: 0.075, length: 170, lateral: 110, halfWidth: 60 },
    { at: 0.235, length: 170, lateral: -120, halfWidth: 60 },
    { at: 0.448, length: 170, lateral: 0, halfWidth: 60 },
    { at: 0.535, length: 170, lateral: 330, halfWidth: 70 },
    { at: 0.565, length: 170, lateral: -330, halfWidth: 70 },
    { at: 0.752, length: 170, lateral: 90, halfWidth: 60 },
  ],
  pits: [{ at: 0.93, length: 4200, lateral: -175, halfWidth: 75 }],
  open: [[0.183, 0.222], [0.702, 0.752]],
};
