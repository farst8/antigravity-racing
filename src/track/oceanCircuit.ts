import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

const CYLINDER = -Math.PI * 2;
const HALF_PIPE = Math.PI * 0.94;

/** Paneles en espiral: quien los sigue da una vuelta entera al cilindro. */
const HELIX: readonly ZoneSpec[] = [0, 304, 608, -608, -304, 0].map((lateral, i) => ({ at: 0.398 + i * 0.021, length: 170, lateral, halfWidth: 60 }));

/**
 * Homenaje a Big Blue: carretera a ras de océano con su seña de identidad, un cilindro larguísimo por el que se corre
 * por fuera, y un medio tubo. El trazado es propio; del original solo se toman esas formas y la escala.
 */
export const OCEAN_CIRCUIT: CircuitSpec = {
  corners: [
    { x: 8530, z: 0, radius: 2350 },
    { x: 11480, z: 6000, radius: 2000 },
    { x: 6960, z: 9480, radius: 1750 },
    { x: 11660, z: 15310, radius: 2200 },
    { x: 1910, z: 17920, radius: 6100 },
    { x: -8350, z: 14620, radius: 2350 },
    { x: -9400, z: 7830, radius: 1850 },
    { x: -3830, z: 4870, radius: 1320 },
    { x: -9570, z: 2000, radius: 1320 },
    { x: -14960, z: 5390, radius: 1650 },
    { x: -17050, z: 0, radius: 2260 },
  ],
  startAt: 0.5,
  heights: [
    [0, 0], [0.055, 0], [0.105, 420], [0.15, 420], [0.2, 60], [0.25, 60], [0.3, 380], [0.345, 640], [0.4, 900], [0.455, 1350],
    [0.52, 800], [0.56, 420], [0.584, 420], [0.596, 640], [0.609, 390], [0.625, 380], [0.67, 40], [0.71, 40], [0.77, 260],
    [0.8, 520], [0.85, 300], [0.89, 0], [1, 0],
  ],
  halfWidths: [[0, 260], [0.355, 260], [0.39, 760], [0.51, 760], [0.545, 260], [0.64, 260], [0.67, 400], [0.755, 400], [0.78, 260], [1, 260]],
  bends: [[0, 0], [0.36, 0], [0.39, CYLINDER], [0.51, CYLINDER], [0.54, 0], [0.64, 0], [0.665, HALF_PIPE], [0.755, HALF_PIPE], [0.778, 0], [1, 0]],
  maxBank: 0.6,
  boostPads: [
    { at: 0.045, length: 170, lateral: 110, halfWidth: 60 },
    { at: 0.292, length: 170, lateral: -110, halfWidth: 60 },
    ...HELIX,
    { at: 0.572, length: 170, lateral: 0, halfWidth: 60 },
    { at: 0.71, length: 170, lateral: -190, halfWidth: 60 },
    { at: 0.835, length: 170, lateral: 100, halfWidth: 60 },
  ],
  pits: [
    { at: 0.915, length: 3600, lateral: 175, halfWidth: 75 },
    // Por debajo del cilindro, a los dos lados de donde se cierra: quien se atreve a bajar, recarga.
    { at: 0.436, length: 2700, lateral: 715, halfWidth: 45 },
    { at: 0.436, length: 2700, lateral: -715, halfWidth: 45 },
  ],
  open: [[0.156, 0.19], [0.578, 0.612]],
  clearance: 270,
};
