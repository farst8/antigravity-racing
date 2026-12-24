import type { CircuitSpec } from './circuitBuilder';

/**
 * La pista de Death Race: un cuadrado de esquinas redondeadas puesto de pie, que se corre por dentro sin parar de dar vueltas.
 * En cada una se pasa por el suelo, sube la primera pared, se cruza el techo boca abajo y se baja por la otra.
 *
 * Referencia: la de Death Race del original también es una pista corta, ancha y sin curvas de verdad (course.c, COURSE_DEATH_RACE):
 * lo que importa es la caza. Fracciones de la vuelta, con la salida en el suelo:
 *   suelo 0,89–0,05 · esquina · pared que sube 0,14–0,30 · esquina · techo 0,39–0,55 · esquina · pared que baja 0,64–0,80 · esquina
 */
export const BOX_CIRCUIT: CircuitSpec = {
  corners: { wide: 11600, tall: 11600, round: 2600 },
  // La parrilla, de 3.100 unidades, cabe entera en la recta.
  startAt: 0.7,
  heights: [[0, 0], [1, 0]],
  // Ancha para que quepa una pelea; en el techo se estrecha justo donde no hay muros.
  halfWidths: [[0, 440], [0.14, 440], [0.2, 420], [0.3, 440], [0.4, 440], [0.47, 360], [0.54, 440], [0.72, 420], [0.82, 460], [1, 440]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  // Un turbo a la entrada de cada lado, cada vez por un carril.
  boostPads: [
    { at: 0.03, length: 190, lateral: 210, halfWidth: 62 },
    { at: 0.155, length: 190, lateral: -190, halfWidth: 62 },
    { at: 0.402, length: 190, lateral: 0, halfWidth: 62 },
    { at: 0.655, length: 190, lateral: 190, halfWidth: 62 },
  ],
  pits: [
    // En el suelo, pegada al muro y lejos de los cajones de salida.
    { at: 0.905, length: 2600, lateral: -330, halfWidth: 100 },
    // En el techo, al filo del vacío.
    { at: 0.435, length: 3000, lateral: 245, halfWidth: 90 },
  ],
  // Sin muros: casi toda la pared que sube, el techo entero y la esquina por la que se empieza a bajar, y el final de la bajada.
  open: [[0.18, 0.285], [0.425, 0.56], [0.7, 0.775]],
  // Las calles quedan muy abajo: quien se cae del suelo todavía tiene caída.
  clearance: 1400,
};
