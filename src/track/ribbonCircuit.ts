import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

/** Carriles de los paneles: izquierda, centro y derecha. */
const LANES = { I: 275, C: 0, D: -275 } as const;
const pad = (at: number, lane: keyof typeof LANES): ZoneSpec => ({ at, length: 190, lateral: LANES[lane], halfWidth: 62 });

/**
 * Homenaje a Silence: un óvalo perfecto y ancho que da una vuelta completa sobre sí mismo, como una cinta retorcida.
 * Al llegar a cada extremo la pista ya está de canto, así que las dos curvas se toman rectas: en la primera se corre
 * por dentro, con la nave aplastada contra el suelo, y en la segunda por fuera, donde la pista se aparta y quien pasa
 * de unos 1030 km/h sin bajar el morro sale por la tangente. El trazado y la secuencia de paneles son propios.
 */
export const RIBBON_CIRCUIT: CircuitSpec = {
  corners: { half: 18500, side: 7570 },
  startAt: 0,
  heights: [[0, 0], [1, 0]],
  halfWidths: [[0, 400], [1, 400]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  roll: [[0, 0], [0.04, 0], [0.165, 0.25], [0.335, 0.25], [0.665, 0.75], [0.835, 0.75], [0.955, 1], [1, 1]],
  // Cada panel dura 100 pasos, justo lo que se tarda en llegar al siguiente: quien se sabe la secuencia no deja de acelerar.
  padsToScale: true,
  boostPads: [
    pad(0.036, 'C'), pad(0.084, 'I'), pad(0.132, 'I'),
    // Curva interior: se ve venir, porque la pista se levanta por delante.
    pad(0.184, 'D'), pad(0.236, 'C'), pad(0.29, 'I'), pad(0.342, 'D'),
    // Túnel: se abre a la izquierda y va cambiando de lado.
    pad(0.394, 'I'), pad(0.446, 'D'), pad(0.498, 'C'), pad(0.55, 'I'), pad(0.602, 'D'),
    // El del centro lanza contra la cresta; el siguiente queda escondido detrás.
    pad(0.656, 'C'), pad(0.812, 'D'),
    pad(0.862, 'I'), pad(0.91, 'C'), pad(0.956, 'D'),
  ],
  // Larga y ancha: a la velocidad a la que se corre aquí, una normal se pasa en un segundo. Cabe entera entre paneles.
  pits: [{ at: 0.876, length: 8600, lateral: 262, halfWidth: 128 }],
  open: [],
  tunnels: [[0.375, 0.6]],
  // Justo por debajo de los aros: en los tramos de canto las nubes son una pared que pasa al lado de la pista.
  clearance: 1080,
};
