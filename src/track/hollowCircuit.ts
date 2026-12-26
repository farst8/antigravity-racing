import type { CircuitSpec, Corner, Profile, ZoneSpec } from './circuitBuilder';
import { planLength } from './mounds';

const CORNERS: readonly Corner[] = [
  // La primera galería: seis curvas anchas, una detrás de otra.
  { x: 7200, z: -7600, radius: 2500 },
  { x: 8300, z: -2300, radius: 2300 },
  { x: 14300, z: -300, radius: 2500 },
  { x: 13700, z: 6200, radius: 2500 },
  { x: 8300, z: 7800, radius: 2300 },
  { x: 7900, z: 13900, radius: 2500 },
  // El claro, y el tronco hueco que asoma al cenote.
  { x: -300, z: 14700, radius: 2500 },
  { x: -300, z: -1500, radius: 2300 },
  // La segunda, más honda.
  { x: -6800, z: -1200, radius: 2200 },
  { x: -7200, z: 5400, radius: 2200 },
  { x: -13200, z: 6400, radius: 2400 },
  { x: -13600, z: -6400, radius: 2700 },
];
const LAP = planLength(CORNERS);
const by = (list: Profile): Profile => list.map(([at, v]) => [at / LAP, v]);
const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at: at / LAP, length: 170, lateral, halfWidth });

/** Una galería de selva cerrada: dónde empieza y dónde acaba, en fracción de la vuelta, y de qué está hecho el techo. */
export interface Roofed { readonly from: number; readonly to: number; readonly weave: 'leaves' | 'roots' }
export const HOLLOW_ROOFS: readonly Roofed[] = [{ from: 4600 / LAP, to: 40700 / LAP, weave: 'leaves' }, { from: 56200 / LAP, to: 86200 / LAP, weave: 'roots' }];
/** El tronco hueco que asoma al cenote, por donde va cerrado del todo, y el filo desde el que se salta. */
export const HOLLOW_LOG = { from: 42500 / LAP, to: 47250 / LAP } as const;
const LIP = 49600;
const GAP = 2600;
const FALL = 850;
/** El centro del cenote, en fracción de la vuelta. */
export const CENOTE_AT = (LIP + GAP * 0.5) / LAP;

/**
 * Lo hondo de la selva, donde los árboles se han cerrado por encima de la pista. Media vuelta va por una galería de hojas, a oscuras, con
 * seis curvas enlazadas que se inclinan y cabecean, y las luciérnagas dibujando la trazada; se sale de golpe a un claro, se entra en un
 * tronco hueco que asoma a un cenote y de su boca se salta al otro lado, donde espera la segunda galería: raíces en vez de hojas, y una
 * calzada en forma de cuna en la que cada curva empuja hacia el turbo que hay en lo alto de la pared. El tubo y el hueco sin pista son los
 * del original (fzx_course.h, TRACK_SHAPE_PIPE y TRACK_SHAPE_AIR); el trazado es propio.
 */
export const HOLLOW_CIRCUIT: CircuitSpec = {
  corners: CORNERS,
  startAt: 0.42,
  // Lo que se cae en el salto se recupera al final.
  heights: by([
    [0, 1500], [4600, 1500], [7900, 1230], [11000, 1640], [13900, 1250], [16100, 1600], [18900, 1230], [21900, 1620], [25000, 1220], [28000, 1600], [30600, 1230], [33200, 1600], [35800, 1260], [38700, 1650],
    [42500, 2050], [47000, 2200], [52100, 2200], [56600, 2090], [59600, 1420], [62000, 1720], [64600, 1320], [67300, 1700], [69800, 1320], [72400, 1700], [75000, 1330], [78000, 1720], [81200, 1350], [86200, 1750], [93000, 1500 + FALL], [LAP, 1500 + FALL],
  ]),
  jumps: [{ at: LIP / LAP, run: 1100, rise: 270, fall: GAP, drop: FALL, hollow: true }],
  halfWidths: by([
    [0, 340], [4600, 350], [9300, 360], [11000, 430], [13900, 370], [16000, 420], [18800, 370], [22000, 430], [25000, 370], [28000, 430], [30600, 370], [33200, 420], [35800, 370], [38700, 420], [41000, 380],
    [42500, 840], [47300, 840], [48900, 300], [49900, 300], [51900, 600], [54200, 600], [57400, 470], [85000, 470], [87000, 400], [92000, 340], [LAP, 340],
  ]),
  bends: by([[0, 0], [41000, 0], [42500, Math.PI * 2], [47300, Math.PI * 2], [48700, 0], [56000, 0], [58000, 1.7], [84200, 1.7], [86400, 0], [LAP, 0]]),
  maxBank: 0.72,
  byPlan: true,
  padsToScale: true,
  boostPads: [
    pad(3000, 0),
    // Por la trazada que marcan las luciérnagas.
    pad(13300, -190), pad(17500, 180), pad(24000, -190), pad(29900, -190), pad(34900, 180), pad(40300, 0),
    // En el tronco, siguiendo la pared hacia donde empuja la curva, y el del salto.
    pad(43300, 0), pad(44500, 250), pad(45700, 250), pad(47400, 0), pad(48500, 0),
    pad(53600, 330), pad(53600, -330),
    // En la cuna, donde la velocidad sube a las naves por la pared de fuera.
    pad(57600, 0), pad(60900, -330), pad(63700, 0), pad(66500, -330), pad(72500, 330), pad(77400, 330), pad(81200, 0), pad(84400, 0),
  ],
  pits: [{ at: 91300 / LAP, length: 4000, lateral: 245, halfWidth: 80 }, { at: 54200 / LAP, length: 2100, lateral: 0, halfWidth: 90 }],
  open: [],
  clearance: 750,
};
