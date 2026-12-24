import type { CircuitSpec } from './circuitBuilder';

/**
 * Homenaje a Red Canyon convertido en montaña rusa: tres cimas y tres fondos con casi cuatro mil unidades de desnivel, una
 * caída larga tras cada cima, una espiral que se cruza por debajo de sí misma y un looping en lo más hondo. Las cuestas tiran de
 * las naves: al pie de cada bajada se llega muy por encima de la velocidad que aguantan las curvas, y hay que derrapar con L o R,
 * o soltar gas. En las crestas, quien baja el morro sigue el asfalto y gana la bajada; quien no, vuela y cae a plomo en la subida
 * siguiente. El trazado es propio.
 */
export const CANYON_CIRCUIT: CircuitSpec = {
  corners: [
    // Horquilla al pie de la primera caída: se llega muy por encima de lo que aguanta el agarre.
    { x: 17659, z: 0, radius: 977 },
    { x: 17884, z: -1704, radius: 977 },
    // Subida en ese hasta la segunda cima.
    { x: 11121, z: -3516, radius: 1077 },
    { x: 16182, z: -10745, radius: 1147 },
    { x: 13374, z: -14092, radius: 1897 },
    // Espiral: tres cuartos de vuelta cuesta abajo que pasan por debajo de su propia entrada.
    { x: -2657, z: -14092, radius: 1047 },
    { x: -2657, z: -16192, radius: 1047 },
    { x: -557, z: -16192, radius: 1047 },
    // Looping en el fondo, tras la gran caída.
    { x: -557, z: -7633, loop: 1200, shift: -1000 },
    // Salida por el fondo y horquilla en plena subida, de vuelta a la meseta.
    { x: -1557, z: -1106, radius: 1047 },
    { x: -5863, z: -347, radius: 997 },
    { x: -5298, z: 1761, radius: 997 },
    // Última curva, ya arriba.
    { x: -458, z: 0, radius: 2597 },
  ],
  startAt: 0.131,
  // Los escalones de los saltos no se recuperan solos: por eso las alturas acaban por encima de donde empiezan.
  heights: [
    [0, 3700], [0.0422, 3700], [0.1288, 200], [0.1934, 200], [0.2478, 1500], [0.2675, 1500],
    [0.323, 3500], [0.3575, 3500], [0.4059, 1900], [0.4431, 3500], [0.4919, 1300], [0.5291, 3150],
    [0.5713, 3150], [0.6173, 2600], [0.6829, 450], [0.8203, 450], [0.8621, 1150], [0.8887, 2250],
    [0.9255, 2350], [0.9677, 4150], [0.9756, 4150], [1, 4150],
  ],
  halfWidths: [
    [0, 360], [0.1454, 360], [0.1621, 410], [0.3553, 400], [0.4026, 360], [0.5524, 360],
    [0.559, 410], [0.6073, 400], [0.6229, 350], [0.8169, 350], [0.8458, 400], [0.9255, 400],
    [0.9756, 360], [1, 360],
  ],
  bends: [[0, 0], [1, 0]],
  maxBank: 0.75,
  byPlan: true,
  pull: 0.11,
  jumps: [
    { at: 0.4437, run: 900, rise: 90, fall: 700, drop: 150 },
    { at: 0.5298, run: 900, rise: 110, fall: 700, drop: 150 },
    { at: 0.6217, run: 900, rise: 130, fall: 700, drop: 150 },
  ],
  padsToScale: true,
  boostPads: [
    { at: 0.1388, length: 170, lateral: 0, halfWidth: 70 },
    { at: 0.2034, length: 170, lateral: -160, halfWidth: 70 },
    { at: 0.2775, length: 170, lateral: 170, halfWidth: 70 },
    { at: 0.4114, length: 170, lateral: 0, halfWidth: 70 },
    { at: 0.4964, length: 170, lateral: -170, halfWidth: 70 },
    { at: 0.5973, length: 170, lateral: 190, halfWidth: 70 },
    { at: 0.6918, length: 170, lateral: 0, halfWidth: 70 },
    { at: 0.8654, length: 170, lateral: -150, halfWidth: 70 },
    { at: 0.9311, length: 170, lateral: 150, halfWidth: 70 },
  ],
  pits: [{ at: 0.0033, length: 3400, lateral: -255, halfWidth: 95 }],
  open: [],
  clearance: 520,
};
