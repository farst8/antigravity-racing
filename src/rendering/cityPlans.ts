import type { LaneCount } from './cityLife';

/** Megaestructuras piramidales, visibles desde media pista: posición, base, cima y altura. */
export interface Arcology { readonly x: number; readonly z: number; readonly base: number; readonly top: number; readonly height: number }

/** Isla artificial rectangular, con el centro en `x`, `z`. */
export interface Island { readonly x: number; readonly z: number; readonly w: number; readonly d: number }

/** Qué se construye y dónde. El reparto fino sale de un generador con semilla. */
export interface CitySpec {
  readonly buildings: number;
  /** Intentos de rellenar huecos con manzanas bajas. */
  readonly infill: number;
  readonly stacks: number;
  readonly lanes: LaneCount;
  readonly arcologies: readonly Arcology[];
  /** Puntos de la vuelta, de 0 a 1, con un holograma al lado. */
  readonly holograms: readonly number[];
  readonly airship: { readonly x: number; readonly z: number; readonly radius: number };
  /** Solo se construye sobre ellas; sin islas, todo es tierra firme. */
  readonly islands?: readonly Island[];
  /** Las azoteas quedan a la altura de la pista, por muy alta que vaya, y las calles se pierden al fondo. */
  readonly rooftops?: boolean;
}

export const METRO_CITY: CitySpec = {
  buildings: 620, infill: 520, stacks: 7, lanes: { low: 7, high: 5 },
  arcologies: [
    { x: -900, z: -18800, base: 6600, top: 1700, height: 5200 },
    { x: 28400, z: 5200, base: 5600, top: 1800, height: 4600 },
    { x: 9200, z: 19800, base: 6200, top: 1500, height: 5000 },
  ],
  holograms: [0.06, 0.2, 0.33, 0.43, 0.68, 0.84],
  airship: { x: 3600, z: -3800, radius: 4300 },
};

/** Barrio viejo alrededor del ocho: más bajo y apretado, con las torres altas lejos del looping para que se vea entero. */
export const DISTRICT_CITY: CitySpec = {
  buildings: 520, infill: 760, stacks: 5, lanes: { low: 7, high: 6 },
  arcologies: [
    { x: 24500, z: -8500, base: 6200, top: 1600, height: 5000 },
    { x: -14500, z: 11500, base: 6600, top: 1700, height: 5400 },
    { x: 6500, z: -15500, base: 5600, top: 1500, height: 4700 },
  ],
  holograms: [0.05, 0.15, 0.36, 0.47, 0.63, 0.98],
  airship: { x: 7400, z: 5200, radius: 2600 },
};

/** Lo que asoma de la metrópoli por encima de las nubes: racimos de rascacielos dentro y fuera del óvalo. */
export const CLOUD_CITY: CitySpec = {
  buildings: 330, infill: 0, stacks: 0, lanes: { low: 0, high: 7 },
  arcologies: [
    { x: 2000, z: -21500, base: 6400, top: 1700, height: 5400 },
    { x: 33000, z: 9000, base: 5600, top: 1600, height: 4900 },
    { x: -31000, z: 13500, base: 6000, top: 1500, height: 5200 },
  ],
  holograms: [0.985, 0.06, 0.94],
  airship: { x: 9300, z: 0, radius: 2700 },
  islands: [
    { x: -8600, z: 0, w: 8200, d: 7000 }, { x: 8800, z: 0, w: 7600, d: 7000 },
    { x: 0, z: -13300, w: 24000, d: 7600 }, { x: -1000, z: 13600, w: 26000, d: 8000 },
    { x: 25500, z: -1000, w: 8000, d: 13000 }, { x: -25500, z: 0, w: 8000, d: 13000 },
  ],
};

/** Un bosque de rascacielos visto desde las azoteas: la pista salta de una orilla a otra sobre el vacío. */
export const ABYSS_CITY: CitySpec = {
  buildings: 700, infill: 260, stacks: 4, lanes: { low: 9, high: 5, lift: 780 }, rooftops: true,
  arcologies: [
    { x: 1500, z: -18600, base: 7000, top: 1900, height: 7200 },
    { x: 28500, z: -4500, base: 6000, top: 1700, height: 6400 },
    { x: -27500, z: 9500, base: 6600, top: 1800, height: 6900 },
    { x: 6000, z: 17500, base: 6200, top: 1600, height: 6500 },
  ],
  holograms: [0.02, 0.14, 0.245, 0.55, 0.63, 0.78],
  airship: { x: 4200, z: -1800, radius: 3300 },
};

/** Ciudad flotante repartida en islas alrededor de Marea Azul. */
export const OCEAN_CITY: CitySpec = {
  buildings: 300, infill: 2600, stacks: 4, lanes: { low: 0, high: 8 },
  arcologies: [
    { x: -2500, z: -12800, base: 5600, top: 1500, height: 4800 },
    { x: 26000, z: -6200, base: 5000, top: 1500, height: 4200 },
    { x: -25000, z: 25500, base: 5400, top: 1500, height: 4600 },
  ],
  holograms: [0.05, 0.215, 0.33, 0.57, 0.63, 0.86],
  airship: { x: 1400, z: 7600, radius: 4600 },
  islands: [
    { x: -3500, z: -4400, w: 10400, d: 4000 },
    { x: 1400, z: 7600, w: 6600, d: 5200 },
    { x: 19600, z: 9000, w: 6000, d: 9400 },
    { x: 3500, z: 24700, w: 9400, d: 4400 },
    { x: -21400, z: 11200, w: 5400, d: 5800 },
  ],
};

/** Las dos torres que sujetan las paredes de la pista de Death Race. */
export const ARENA_TOWERS: readonly Arcology[] = [
  { x: 8700, z: 0, base: 4000, top: 1700, height: 9600 },
  { x: -8700, z: 0, base: 4000, top: 1700, height: 9600 },
];

/** La metrópoli alrededor del cuadrado de Death Race: densa, porque en media vuelta se ve desde arriba. */
export const ARENA_CITY: CitySpec = {
  buildings: 760, infill: 900, stacks: 5, lanes: { low: 9, high: 6 },
  arcologies: [
    ...ARENA_TOWERS,
    { x: 5200, z: -15800, base: 6400, top: 1700, height: 5600 },
    { x: -12500, z: 13800, base: 6000, top: 1600, height: 5200 },
    { x: 15500, z: 12500, base: 5600, top: 1500, height: 4700 },
  ],
  holograms: [0.985, 0.03],
  airship: { x: 0, z: 0, radius: 3700 },
};

/** La ciudad que vive del puerto espacial, en islas alrededor de Catapult Bay: baja junto a la pista y con las torres lejos. */
export const PORT_CITY: CitySpec = {
  buildings: 230, infill: 1500, stacks: 4, lanes: { low: 0, high: 7 },
  arcologies: [
    { x: -8800, z: -19100, base: 5600, top: 1500, height: 4700 },
    { x: 27800, z: -13500, base: 5400, top: 1500, height: 4600 },
    { x: 15500, z: 15500, base: 6000, top: 1600, height: 5000 },
  ],
  holograms: [0.03, 0.2, 0.355, 0.9],
  airship: { x: -9000, z: -14600, radius: 2900 },
  islands: [
    { x: -3500, z: -14600, w: 17500, d: 5000 },
    { x: -21500, z: -4500, w: 6500, d: 11500 },
    { x: 25200, z: -4200, w: 5600, d: 10500 },
    { x: 1500, z: 9400, w: 21000, d: 3600 },
    { x: -100, z: -6550, w: 6800, d: 1500 },
  ],
};

/** Explanadas del puerto, sin edificios: el foso de lanzamiento de la gran curva, el complejo del centro y el muelle de carga. */
export const PORT_YARDS = {
  pad: { x: 16050, z: -2660, w: 2300, d: 2300 },
  complex: { x: 4300, z: -3150, w: 14200, d: 3300 },
  quay: { x: -8300, z: 3300, w: 13400, d: 3600 },
  silo: { x: 27600, z: 5600, w: 3000, d: 3000 },
} as const satisfies Record<string, Island>;
