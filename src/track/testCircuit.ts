import type { CircuitSpec } from './circuitBuilder';

/** Pista de la Fase 1: rectas, curvas abiertas, una ese cerrada y dos lomas. */
export const TEST_CIRCUIT: CircuitSpec = {
  corners: [
    { x: 0, z: -9500, radius: 2600 },
    { x: 7200, z: -11800, radius: 2300 },
    { x: 11800, z: -6500, radius: 2500 },
    { x: 7000, z: -3600, radius: 1150 },
    { x: 11000, z: 1200, radius: 1500 },
    { x: 7600, z: 6200, radius: 2600 },
    { x: 0, z: 5200, radius: 2700 },
  ],
  startAt: 0.45,
  heights: [[0, 0], [0.12, 0], [0.27, 700], [0.42, 150], [0.55, 150], [0.67, 850], [0.82, 0], [1, 0]],
  halfWidths: [[0, 260], [1, 260]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0.5,
  boostPads: [],
  pits: [],
  open: [],
};
