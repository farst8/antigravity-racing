import type { CircuitSpec, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 70): ZoneSpec => ({ at, length: 170, lateral, halfWidth });
const pair = (at: number, aside: number): ZoneSpec[] => [pad(at, aside), pad(at, -aside)];

/**
 * Homenaje a Port Town (High Jump): una primera sección estrecha y cuesta abajo, con una chicane de dos ángulos casi rectos y tres
 * horquillas, y una rampa de treinta grados en la que no caben más de tres naves en paralelo, con turbos de punta a punta. Se despega
 * a unos 1100 km/h y a 360 metros de altura: quien baja un poco el morro llega antes y más deprisa; quien no toca la palanca planea
 * varios segundos y pierde velocidad. Se cae en una explanada, camino de una curva a izquierdas enorme. Es la única con peralte, y está
 * medida para el límite de agarre: según la nave, se pasa entre 1250 y 1350 km/h sin derrapar. La subida que falta se hace en la vuelta,
 * mientras se recarga. Del original solo se toma la forma general; las medidas son propias.
 */
export const PORT_CIRCUIT: CircuitSpec = {
  corners: [
    // Chicane: izquierda y derecha, de 82 grados cada una.
    { x: -6600, z: -10700, radius: 750 },
    { x: -6950, z: -8200, radius: 750 },
    // Tres horquillas que van y vienen hasta el pie de la rampa.
    { x: -13000, z: -8200, radius: 1200 },
    { x: -13000, z: -5800, radius: 1200 },
    { x: -4600, z: -5800, radius: 1200 },
    { x: -4600, z: -3400, radius: 1200 },
    { x: -15600, z: -3400, radius: 1700 },
    { x: -15600, z: 0, radius: 1700 },
    // La gran curva: un solo arco en dos vértices.
    { x: 18700, z: 0, radius: 2650 },
    { x: 18700, z: -4720, radius: 2650 },
    // Vuelta larga hasta la recta de meta.
    { x: 4200, z: -10700, radius: 3400 },
  ],
  startAt: 0.36,
  // La primera sección baja por escalones hasta el pie de la rampa, sin pasar de diez grados. Lo que sube la rampa lo devuelve el salto.
  heights: [
    [0, 1100], [0.045, 1100], [0.099, 900], [0.141, 650], [0.181, 600], [0.205, 680], [0.243, 330], [0.282, 300], [0.312, 50], [0.34, 210], [0.367, 0],
    [0.82, 0], [0.88, 560], [0.902, 470], [0.965, 1100], [1, 1100],
  ],
  // Al filo se llega con sitio para tres naves tocándose (constants.ts, SHIP_CONTACT) y ni una más.
  halfWidths: [[0, 210], [0.4, 210], [0.43, 200], [0.466, 58], [0.538, 58], [0.58, 780], [0.8, 780], [0.83, 620], [0.915, 620], [0.96, 210], [1, 210]],
  bends: [[0, 0], [1, 0]],
  maxBank: 0,
  banks: [[0, 0], [0.705, 0], [0.74, 0.5], [0.805, 0.5], [0.84, 0], [1, 0]],
  byPlan: true,
  jumps: [{ at: 0.5363, run: 7800, rise: 3625, curve: 1500, crest: 2000, fall: 6500, drop: 0, soft: true }],
  padsToScale: true,
  boostPads: [
    // Por parejas mientras la rampa es ancha, y en fila de uno hasta el filo.
    ...pair(0.4245, 95), ...pair(0.4335, 88), pad(0.4425, 68, 64), pad(0.4425, -68, 64),
    ...Array.from({ length: 10 }, (_, i) => pad(0.4515 + i * 0.0081, 0, i < 1 ? 60 : 44)),
    // Explanada, y dos dentro de la curva para quien la lleve controlada.
    pad(0.628, 430), pad(0.628, 0), pad(0.628, -430), pad(0.66, 0), ...pair(0.66, 430), pad(0.69, 0), ...pair(0.69, 430), ...pair(0.714, 200),
    pad(0.76, 330), pad(0.79, 120),
  ],
  pits: [{ at: 0.848, length: 6400, lateral: 480, halfWidth: 110 }, { at: 0.848, length: 6400, lateral: -480, halfWidth: 110 }],
  open: [],
};
