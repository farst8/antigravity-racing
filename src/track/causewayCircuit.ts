import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

/**
 * Un viaducto sobre el mar al que un temporal le ha arrancado cinco vanos: donde faltaba pista, falta de verdad, y hay que pasar
 * volando. Los huecos van creciendo; el cuarto se toma desde un trozo suelto, sin tiempo para rehacerse, y el quinto, desde lo alto de la torre,
 * cae más de mil unidades hasta la carretera de abajo. Los huecos vienen del original (fzx_course.h, TRACK_SHAPE_AIR); el trazado y
 * las medidas son propios.
 */
export const CAUSEWAY_CIRCUIT: CircuitSpec = {
  corners: [
    { x: 9500, z: -9500, radius: 2100 },
    { x: 13500, z: -1500, radius: 2600 },
    // Quiebro sin peralte y sin muros.
    { x: 8200, z: 3600, radius: 1120 },
    { x: 11200, z: 8200, radius: 1120 },
    { x: 5200, z: 12800, radius: 2400 },
    // El puente largo, y la subida a la torre.
    { x: -13500, z: 9800, radius: 2300 },
    { x: -11800, z: -9500, radius: 2700 },
  ],
  startAt: 0.4,
  // Cada salto deja la pista más abajo: lo perdido se recupera subiendo a la torre y en la última recta.
  heights: [[0, 700], [0.7, 700], [0.79, 1700], [0.93, 1700], [1, 2600]],
  jumps: [
    { at: 0.07, run: 1100, rise: 170, fall: 1300, drop: 120, hollow: true },
    { at: 0.175, run: 1200, rise: 220, fall: 1700, drop: 180, hollow: true },
    { at: 0.515, run: 1200, rise: 220, fall: 1800, drop: 150, hollow: true },
    { at: 0.575, run: 1200, rise: 240, fall: 2100, drop: 250, hollow: true },
    { at: 0.808, run: 1800, rise: 300, fall: 3200, drop: 1200, hollow: true },
  ],
  // Se despega estrecho y se cae ancho.
  halfWidths: [
    [0, 320], [0.045, 320], [0.066, 280], [0.088, 460], [0.12, 400], [0.15, 330], [0.172, 280], [0.2, 520], [0.25, 420], [0.29, 390], [0.385, 390], [0.41, 330],
    [0.47, 340], [0.51, 280], [0.536, 440], [0.56, 400], [0.571, 300], [0.6, 560], [0.68, 480], [0.73, 340], [0.8, 260], [0.845, 720], [0.92, 620], [0.96, 320], [1, 320],
  ],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  banks: [[0, 0], [0.205, 0], [0.225, -0.4], [0.25, -0.4], [0.27, 0], [0.645, 0], [0.665, -0.45], [0.69, -0.45], [0.71, 0], [0.86, 0], [0.88, -0.35], [0.91, -0.35], [0.93, 0], [1, 0]],
  padsToScale: true,
  boostPads: [
    // Uno antes de cada hueco.
    pad(0.044, 0), pad(0.153, 0), pad(0.488, 0),
    // En el trozo suelto, a un lado: para cogerlo hay que haber caído bien.
    pad(0.546, -190),
    pad(0.112, 180), pad(0.275, -150), pad(0.345, 0), pad(0.63, 260), pad(0.63, -260), pad(0.745, 150), pad(0.776, 0), pad(0.862, 420), pad(0.955, 0),
  ],
  // Una con la mar de cara, otra subiendo a la torre y una más, corta, en el trozo suelto.
  pits: [{ at: 0.4, length: 3900, lateral: 230, halfWidth: 80 }, { at: 0.541, length: 1500, lateral: 270, halfWidth: 90 }, { at: 0.703, length: 3600, lateral: -240, halfWidth: 80 }],
  open: [[0.298, 0.336], [0.359, 0.394], [0.532, 0.566]],
  clearance: 380,
};
