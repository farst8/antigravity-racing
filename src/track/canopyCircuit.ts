import type { CircuitSpec, Corner, Profile, ZoneSpec } from './circuitBuilder';
import type { Double } from './mounds';
import { doubles, padsAfter, planLength } from './mounds';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

const CORNERS: readonly Corner[] = [
  { x: 9800, z: -8600, radius: 2700 },
  { x: 14200, z: 1200, radius: 2600 },
  { x: 7600, z: 5600, radius: 2100 },
  { x: 9200, z: 12800, radius: 2400 },
  { x: -3600, z: 13200, radius: 2700 },
  { x: -5600, z: 3300, radius: 2300 },
  { x: -13800, z: 2600, radius: 2500 },
  { x: -12400, z: -8800, radius: 2800 },
];
const LAP = planLength(CORNERS);

/** De la salida a la primera curva: tres dobles iguales, para coger el ritmo. */
const FIRST: readonly Double[] = [0, 1, 2].map((i) => ({ at: 2700 + i * 3150, run: 560, rise: 150, gap: 980, top: 110, back: 1200 }));
/** Cuesta abajo: se cae más lejos y más hondo cada vez. */
const DOWN: readonly Double[] = [0, 1].map((i) => ({ at: 16300 + i * 3050, run: 560, rise: 150, gap: 1250, between: 1, top: 110, back: 1150, drop: 280 }));
/** Cuesta arriba: cada montículo de caer queda por encima de la rampa. */
const UP: readonly Double[] = [0, 1, 2].map((i) => ({ at: 40500 + i * 2450, run: 560, rise: 190, gap: 850, top: 210, back: 850, drop: -90 }));
/** Dos seguidos con el hueco más largo: con lo justo de velocidad se cae en el de en medio. */
const LONG: readonly Double[] = [0, 1].map((i) => ({ at: 52000 + i * 3000, run: 620, rise: 190, gap: 1300, between: 2, top: 120, back: 1000 }));
/** El grande, por dentro del carguero partido. */
const WRECKED: readonly Double[] = [{ at: 61250, run: 780, rise: 260, gap: 1650, between: 2, top: 130, back: 1150 }];
/** Y los dos últimos, otra vez como los primeros. */
const LAST: readonly Double[] = [0, 1].map((i) => ({ at: 69000 + i * 3150, run: 560, rise: 160, gap: 1000, top: 110, back: 1200 }));
export const CANOPY_DOUBLES: readonly Double[] = [...FIRST, ...DOWN, ...UP, ...LONG, ...WRECKED, ...LAST];

/** Lo que las bajadas y subidas de los dobles acaban quitando: las alturas lo devuelven en la recta de meta. */
const LOST = CANOPY_DOUBLES.reduce((sum, { drop = 0 }) => sum + drop, 0);
const heights = (list: Profile): Profile => list.map(([at, y]) => [at / LAP, y]);

/**
 * Motocross por encima de la selva, de copa en copa: trece dobles en seis series. Con velocidad se vuela de la cresta de un montículo a la
 * espalda del otro sin tocar lo que hay en medio, y al pie de cada espalda espera el turbo que da la velocidad para el siguiente: quien
 * enlaza, cada vez va más deprisa; quien se queda corto cae en una subida y tiene que volver a coger el ritmo. Con el morro abajo se cae
 * antes, y con el morro arriba se estira el salto. Trazado propio.
 */
export const CANOPY_CIRCUIT: CircuitSpec = {
  corners: CORNERS,
  startAt: 0.32,
  heights: heights([[0, 900], [12600, 900], [15600, 1450], [32500, 1450], [39600, 1150], [47600, 1150], [51300, 1500], [60000, 1500], [64600, 1500], [68000, 1250], [75000, 1250], [82500, 900 + LOST], [LAP, 900 + LOST]]),
  jumps: doubles(LAP, CANOPY_DOUBLES),
  halfWidths: heights([[0, 340], [1400, 340], [2400, 430], [11800, 430], [15400, 380], [22500, 420], [26500, 350], [35500, 350], [39600, 430], [47500, 430], [51200, 380], [57500, 420], [60300, 360], [61300, 430], [65200, 430], [68200, 380], [75000, 420], [79000, 340], [LAP, 340]]),
  bends: [[0, 0], [1, 0]],
  maxBank: 0.42,
  byPlan: true,
  padsToScale: true,
  boostPads: [
    ...padsAfter(LAP, FIRST, () => 0), ...padsAfter(LAP, DOWN, (i) => (i ? -170 : 170)), ...padsAfter(LAP, UP, (i) => [0, 190, -190][i]), ...padsAfter(LAP, LONG, (i) => (i ? 0 : 180)), ...padsAfter(LAP, LAST, (i) => (i ? 180 : -180)),
    // Para llegar al grande con lo que pide.
    pad(59000 / LAP, 150), pad(59750 / LAP, 0), pad(60400 / LAP, 0),
    pad(28800 / LAP, 0), pad(49500 / LAP, 0), pad(66600 / LAP, 0), pad(81500 / LAP, 0),
  ],
  pits: [{ at: 32700 / LAP, length: 3500, lateral: -255, halfWidth: 80 }, { at: 78800 / LAP, length: 3900, lateral: 245, halfWidth: 80 }],
  open: [],
  clearance: 1500,
};
