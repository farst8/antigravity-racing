import type { CircuitSpec, Corner, Profile, ZoneSpec } from './circuitBuilder';
import { planLength } from './mounds';

const CORNERS: readonly Corner[] = [
  // Río abajo, con un salto en cada recta.
  { x: 10500, z: -14500, radius: 2300 },
  { x: 10500, z: 0, radius: 1500 },
  { x: 0, z: 0, radius: 1500 },
  // Media vuelta a ras del lago, y a la cueva de detrás del agua.
  { x: 0, z: 12600, radius: 2700 },
  { x: -5700, z: 12600, radius: 2700 },
  // Arriba otra vez, por lo alto de la selva.
  { x: -5700, z: -7700, radius: 2000 },
  { x: -11300, z: -7700, radius: 2000 },
  { x: -11300, z: -14500, radius: 2400 },
];
const LAP = planLength(CORNERS);
const by = (list: Profile): Profile => list.map(([at, v]) => [at / LAP, v]);
const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at: at / LAP, length: 170, lateral, halfWidth });

/** Lo que se baja en cada salto y por el despeñadero, y lo que sube el géiser. */
const FIRST = 700;
const SECOND = 1000;
const DIVE = 2680;
const GEYSER = 2650;
/** Lo perdido al acabar la vuelta: las alturas lo devuelven. */
const LOST = FIRST + SECOND + DIVE - GEYSER;
/** Dónde se cruza la cortina de agua, y dónde se sale por la boca del géiser, en fracción de la vuelta en planta. */
export const FALLS_CAVE = [57420 / LAP, 62500 / LAP] as const;

/**
 * Un río que cae por tres escalones, y la pista con él. Los dos primeros se saltan; el tercero, la catarata grande, se baja por su cara:
 * la calzada se despeña con el agua a los dos lados y acaba a ras del lago, a toda velocidad. Esa velocidad es la que hace falta para
 * volver: se da media vuelta, se cruza la cortina de agua y, por dentro de la roca, una rampa dispara las naves por la boca de un géiser
 * hasta lo alto de la selva. Trazado propio.
 */
export const FALLS_CIRCUIT: CircuitSpec = {
  corners: CORNERS,
  startAt: 0.42,
  heights: by([[0, 4900], [42600, 4900], [45600, 5210], [52800, 5210], [55600, 4900], [66000, 4900], [71500, 5350], [78500, 6050], [88000, 4900 + LOST], [LAP, 4900 + LOST]]),
  jumps: [
    { at: 19445 / LAP, run: 1500, rise: 180, fall: 2900, drop: FIRST, soft: true },
    { at: 28958 / LAP, run: 1500, rise: 190, fall: 3200, drop: SECOND, soft: true },
    // Rampa arriba por dentro de la roca: lo que se sube ya no se baja.
    { at: 63226 / LAP, run: 5000, rise: 2900, fall: 600, drop: -GEYSER, curve: 1600 },
  ],
  // El borde es tan ancho que hasta unos 1.050 km/h se baja pegado a la pared; más deprisa se vuela, y hay que apuntar abajo.
  plunges: [{ at: 38100 / LAP, drop: DIVE, brow: 3200, foot: 1900, angle: 1.05 }],
  halfWidths: by([
    [0, 340], [9000, 340], [11500, 400], [16500, 350], [19300, 300], [21900, 540], [24000, 460], [26500, 380], [28800, 300], [31600, 560], [33800, 460], [38000, 400], [40500, 420], [43300, 620], [49500, 620], [52500, 520], [53500, 520],
    [56800, 400], [62000, 370], [63300, 350], [65800, 640], [68000, 600], [70500, 430], [80500, 400], [84500, 340], [LAP, 340],
  ]),
  bends: [[0, 0], [1, 0]],
  maxBank: 0.55,
  bankLimits: by([[0, 0.55], [42500, 0.55], [45500, 0.8], [53000, 0.8], [55500, 0.55], [LAP, 0.55]]),
  pull: 0.09,
  byPlan: true,
  padsToScale: true,
  boostPads: [
    pad(4300, 0), pad(8900, 170), pad(17600, 0), pad(22700, 200), pad(27200, 0), pad(30800, -220), pad(36300, 0),
    // Por la cara de la catarata, uno tras otro; y la curva del lago, ancha, por si se llega volando.
    pad(40900, 0), pad(41600, 0), pad(42300, 0),
    pad(47000, -260), pad(51700, -260), pad(56500, 0), pad(58600, 0), pad(60700, 0),
    pad(67300, 230), pad(73200, 0), pad(78300, 0), pad(83600, 0),
  ],
  pits: [{ at: 66600 / LAP, length: 3000, lateral: -330, halfWidth: 85 }, { at: 85200 / LAP, length: 3700, lateral: -240, halfWidth: 80 }],
  open: [],
  tunnels: [FALLS_CAVE],
  clearance: 170,
};
