import * as exact from '../math/exact';
import type { CircuitSpec, Corner, GroundSpec, ZoneSpec } from './circuitBuilder';

/** Dedo: centro de su base, inclinación respecto a la vertical, largo, separación de sus dos carriles y radio de la horquilla. */
export interface Finger { readonly x: number; readonly z: number; readonly lean: number; readonly length: number; readonly half: number }

/** Radio de la horquilla que une cada dedo con el siguiente. */
const VALLEY = 830;

/** Vértices de un dedo: sube por la izquierda, rodea la yema y baja por la derecha. En planta, arriba es −z. */
function outline({ x, z, lean, length, half }: Finger, first: number, last: number): Corner[] {
  const a = (lean * Math.PI) / 180, up = [exact.sin(a), -exact.cos(a)], across = [exact.cos(a), exact.sin(a)];
  const at = (side: number, along: number, radius: number): Corner => ({ x: x + across[0] * side * half + up[0] * along, z: z + across[1] * side * half + up[1] * along, radius });
  return [at(-1, 0, first), at(-1, length, half * 0.99), at(1, length, half * 0.99), at(1, 0, last)];
}

export const HAND_FINGERS: readonly Finger[] = [
  { x: -5750, z: 1050, lean: -13, length: 4300, half: 940 },
  { x: -1950, z: 250, lean: -4, length: 5900, half: 990 },
  { x: 1830, z: 0, lean: 3, length: 6900, half: 1020 },
  { x: 5560, z: 500, lean: 11, length: 6000, half: 1000 },
];
export const HAND_THUMB: Finger = { x: 7300, z: 4300, lean: 52, length: 5900, half: 1100 };

const [little, ring, middle, index] = HAND_FINGERS;

const pad = (at: number, lateral: number): ZoneSpec => ({ at, length: 170, lateral, halfWidth: 70 });
const ice = (at: number, length: number, lateral: number, halfWidth: number): GroundSpec => ({ kind: 'ice', at, length, lateral, halfWidth });
const mud = (at: number, length: number, lateral: number, halfWidth: number): GroundSpec => ({ kind: 'mud', at, length, lateral, halfWidth });

/**
 * Homenaje a Big Hand: el contorno de una mano abierta. Cada dedo es una recta de ida, una horquilla en la yema y otra de vuelta,
 * con otra horquilla entre dedo y dedo, y ni un peralte. En cinco de las nueve, y en la muñeca, no hay muros: a todo gas y sin
 * L o R se sale volando. Es la pista de los suelos difíciles: hielo en el anular, el corazón, el índice y el pulgar, y barro en el
 * meñique, el corazón y el pulgar. Del original solo se toma la silueta; las medidas, los tramos sin muros y el reparto de los
 * suelos son propios.
 */
export const HAND_CIRCUIT: CircuitSpec = {
  corners: [
    ...outline(little, 3600, VALLEY), ...outline(ring, VALLEY, VALLEY), ...outline(middle, VALLEY, VALLEY), ...outline(index, VALLEY, 0).slice(0, 3),
    ...outline(HAND_THUMB, 1000, 2600),
    { x: 4700, z: 11300, radius: 1300 },
    { x: -4900, z: 11300, radius: 1300 },
    { x: -6900, z: 7600, radius: 2600 },
  ],
  startAt: 0.56,
  // Llana de principio a fin: ni cuestas, ni peraltes, ni saltos. En las horquillas solo cuenta el agarre.
  heights: [[0, 0], [1, 0]],
  // Mucho sitio en todas partes, y más en las horquillas y en la muñeca, donde no hay muros.
  halfWidths: [
    [0, 390], [0.06, 390], [0.075, 430], [0.094, 430], [0.106, 380], [0.2, 380], [0.211, 440], [0.224, 440], [0.238, 380], [0.356, 380],
    [0.37, 440], [0.386, 440], [0.4, 390], [0.518, 390], [0.531, 440], [0.545, 440], [0.56, 390], [0.656, 390], [0.672, 470], [0.69, 470],
    [0.71, 390], [0.8, 390], [0.832, 460], [0.912, 460], [0.94, 390], [1, 390],
  ],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  tight: true,
  padsToScale: true,
  boostPads: [
    pad(0.012, 0), pad(0.044, -230),
    // Entre las manchas de hielo y de barro, en el carril limpio.
    pad(0.1115, -270), pad(0.165, 220), pad(0.188, -220), pad(0.246, 0), pad(0.313, 0), pad(0.4005, -170),
    pad(0.485, 0), pad(0.557, 230), pad(0.72, -60), pad(0.77, -200), pad(0.8445, 210), pad(0.8965, -210),
  ],
  pits: [{ at: 0.934, length: 3700, lateral: 285, halfWidth: 100 }],
  grounds: [
    // Meñique, de vuelta: una lengua de barro en medio. Por fuera se rodea sin apuros; por dentro hay premio, pero menos sitio.
    mud(0.104, 1500, 20, 150),
    // Anular: hielo a un lado y luego al otro; de vuelta, una lengua en medio.
    ice(0.161, 1300, -170, 210), ice(0.18, 1300, 170, 210), ice(0.252, 1500, 0, 170),
    // Corazón: una placa de lado a lado. Hay que entrar ya enderezado. De vuelta, hielo a un lado y barro al otro.
    ice(0.3185, 2300, 0, 380), ice(0.4085, 1300, 200, 180), mud(0.4275, 1100, -250, 130),
    // Índice: solo queda limpia una vereda en el centro.
    ice(0.4895, 2100, 260, 130), ice(0.4895, 2100, -260, 130), ice(0.566, 2200, 0, 390),
    // Pulgar: charcos de barro alternos y, por fuera de la yema, hielo para quien se abra demasiado.
    ice(0.667, 1900, 340, 130), mud(0.705, 700, -200, 190), mud(0.7175, 700, 215, 175), mud(0.73, 700, -200, 190),
  ],
  // Sin muros, a los dos lados: la yema del anular y la horquilla que le sigue, la del índice y la suya, la del pulgar y la muñeca.
  // Las otras cuatro horquillas los conservan: la primera, porque llegan treinta naves juntas; la del corazón, porque se entra desde el hielo.
  open: [[0.194, 0.235], [0.2695, 0.307], [0.514, 0.555], [0.603, 0.637], [0.655, 0.698], [0.834, 0.9105]],
  clearance: 560,
};
