import type { CircuitSpec, Corner, Profile, ZoneSpec } from './circuitBuilder';
import { planLength } from './mounds';

/** El centro de la presa es el origen del mapa: su coronación es un arco de este radio, y la pista que corre por su cara, uno algo menor. */
export const DAM_CREST = 4300;
export const DAM_WALL = 3650;

const CORNERS: readonly Corner[] = [
  // Por lo alto de la presa, de estribo a estribo, a derechas.
  { x: -2739, z: -4300, radius: DAM_CREST },
  { x: 2740, z: -4300, radius: DAM_CREST },
  // El aliviadero cae hacia el sur, y al pie se da la vuelta por el fondo del valle.
  { x: 7627, z: 6182, radius: 2600 },
  { x: 6095, z: 8588, radius: 2600 },
  { x: -3650, z: 8588, radius: 2600 },
  // La cara de la presa.
  { x: -3650, z: -2478, radius: DAM_WALL },
  { x: 955, z: -4307, radius: DAM_WALL },
  { x: 4355, z: -703, radius: DAM_WALL },
  // La garganta, por debajo del puente, y la tubería que vuelve arriba.
  { x: -1400, z: 11639, radius: 1900 },
  { x: 1870, z: 13527, radius: 2000 },
  { x: 1075, z: 16492, radius: 2000 },
  { x: -12435, z: 16492, radius: 2400 },
].map((c) => ({ ...c, radius: c.radius * 0.999 }));
const LAP = planLength(CORNERS);
const by = (list: Profile): Profile => list.map(([at, v]) => [at / LAP, v]);
const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at: at / LAP, length: 170, lateral, halfWidth });

/** En fracción de la vuelta: por dónde se corre encima de la presa, por dónde cae el aliviadero, el arco por el que se va pegado a la cara y la tubería. */
export const DAM = { crest: [8500 / LAP, 18250 / LAP], chute: [18900 / LAP, 25600 / LAP], arc: [46668 / LAP, 59724 / LAP], pipe: [79900 / LAP, 86100 / LAP] } as const;

/** Un tubo cerrado, y el canal del aliviadero. */
const PIPE = Math.PI * 2;
const CHANNEL = 1.5;
/** Lo que se tumba la calzada contra la presa: casi un cuarto de vuelta. */
const ON_THE_WALL = -1.36;

/**
 * Una presa gigante en pleno monzón, y la pista usándola entera: se corre por la coronación, con el embalse a un lado y el abismo al otro; se
 * cae por el aliviadero, que es una rampa de trescientos metros; se da la vuelta por el valle y se vuelve contra la presa para correr por su
 * cara, de canto, subiendo y bajando como en una ola mientras las bocas de piedra echan el agua por encima. Después, una garganta de tres
 * curvas y, para volver arriba, la vieja tubería de la central. La pared y el tubo son los del original (fzx_course.h, TRACK_SHAPE_ROAD
 * con todo su peralte y TRACK_SHAPE_PIPE); el trazado es propio.
 */
export const FLUME_CIRCUIT: CircuitSpec = {
  corners: CORNERS,
  startAt: 0.483,
  heights: by([
    [0, 4000], [18500, 4000], [23900, 1150], [29500, 1100], [35500, 1320], [41000, 1150], [45800, 1000], [49400, 1950], [52900, 1050], [56300, 1900], [60200, 850], [65500, 350], [72000, 350],
    [78500, 620], [90500, 3850], [93500, 4000], [LAP, 4000],
  ]),
  halfWidths: by([
    [0, 340], [7500, 340], [9500, 380], [17500, 380], [19700, 600], [25000, 600], [27200, 430], [37000, 410], [43500, 410], [47200, 500], [58800, 500], [62000, 390], [69000, 390], [71000, 430], [75500, 430],
    [78300, 390], [80100, 800], [86000, 800], [88000, 370], [92000, 340], [LAP, 340],
  ]),
  bends: by([[0, 0], [18300, 0], [19700, CHANNEL], [25000, CHANNEL], [26600, 0], [78300, 0], [80100, PIPE], [86000, PIPE], [87800, 0], [LAP, 0]]),
  maxBank: 0,
  banks: by([
    [0, 0], [7800, 0], [9700, -0.3], [16800, -0.3], [18400, 0], [25000, 0], [26800, -0.68], [29800, -0.68], [31800, 0], [35800, 0], [37400, -0.6], [40000, -0.6], [42000, -0.2], [43800, -0.2], [47000, ON_THE_WALL], [58900, ON_THE_WALL], [62200, 0],
    [68200, 0], [69800, 0.78], [71300, 0.78], [73200, -0.88], [76600, -0.88], [78600, 0], [86000, 0], [88000, -0.5], [89600, -0.5], [91600, 0], [LAP, 0],
  ]),
  pull: 0.07,
  byPlan: true,
  padsToScale: true,
  boostPads: [
    pad(4300, 0), pad(10300, 190), pad(13900, -190), pad(17600, 0),
    // En el aliviadero no hacen falta: empuja la cuesta. Al pie, uno por cada lado del canal.
    pad(25300, 260), pad(25300, -260), pad(33700, 180), pad(41800, 0), pad(45200, 0),
    // En la cara, por dentro de cada ola: abajo cuando se dobla en lo alto, y arriba cuando se dobla en lo hondo.
    pad(49400, -270), pad(52900, 270), pad(56300, -270), pad(59900, 0),
    pad(64000, -150), pad(67600, 0), pad(70600, 210), pad(74900, -210),
    pad(79900, 0), pad(81300, 280), pad(82700, 0), pad(84100, -280), pad(85500, 0), pad(92300, 0),
  ],
  pits: [{ at: 94000 / LAP, length: 3700, lateral: 245, halfWidth: 80 }, { at: 31300 / LAP, length: 3600, lateral: -300, halfWidth: 80 }],
  open: [],
  clearance: 420,
};
