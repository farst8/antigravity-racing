import type { OriginalLayout, Shape, SkyName, Venue } from '../../original/courseData';
import type { Theme } from '../palette';

/**
 * Aspecto fiel al original para las pistas del cartucho: los colores de cada sitio, de su cielo y de su calzada, tomados a ojo de cómo se ven
 * en él. Los dibujos, los edificios y las formas son nuestros (surfaces.ts, rails.ts, horizon.ts, ground.ts...).
 */
export interface ClassicLook {
  readonly layout: OriginalLayout;
  /** El número de la pista, desde cero: de él depende lo que se ve en el horizonte. */
  readonly number: number;
}

export interface ClassicSky {
  /** Del horizonte al cenit, a las alturas de RAMP_DEGREES. El primero es también el de la bruma. */
  readonly ramp: readonly [number, number, number, number, number, number, number, number];
  readonly sun: readonly [number, number, number];
  readonly sunColor: number;
  /** Color de la bruma por el lado del sol. */
  readonly glow: number;
  /** Nubes: encendidas, en sombra y cuánto cielo tapan. */
  readonly clouds: { readonly lit: number; readonly shade: number; readonly cover: number } | null;
  /** Tinte de lo que hay en el horizonte (background.c, sSkybox*: los tres últimos números). */
  readonly far: number;
  readonly night: boolean;
  readonly light: { readonly key: number; readonly ambient: number; readonly top: number; readonly ground: number };
}

/** Alturas sobre el horizonte de los colores de un cielo, en grados. */
export const RAMP_DEGREES = [0, 5, 10.5, 17, 25, 35, 48, 68] as const;

export const CLASSIC_SKIES: Readonly<Record<SkyName, ClassicSky>> = {
  purple: {
    ramp: [0xfcc0fd, 0xe6a4e6, 0xcd8bcd, 0xac6ab4, 0x94529c, 0x7b3183, 0x5a186a, 0x410052], sun: [0.62, 0.42, -0.66], sunColor: 0xfff0f6, glow: 0xffdcf0,
    clouds: { lit: 0xffe4fb, shade: 0xb277bd, cover: 0.5 }, far: 0xc882f0, night: false, light: { key: 1.7, ambient: 2, top: 0xf6e6ff, ground: 0xb08ab8 },
  },
  turquoise: {
    ramp: [0x9bf7f5, 0x83dede, 0x6ac5c5, 0x5aacac, 0x419494, 0x297b7b, 0x10626a, 0x004a52], sun: [-0.5, 0.5, -0.7], sunColor: 0xf4fff8, glow: 0xd2ffe6,
    clouds: { lit: 0xe6fff6, shade: 0x63b2b2, cover: 0.5 }, far: 0x9bf7f5, night: false, light: { key: 1.6, ambient: 2, top: 0xe2fffa, ground: 0x88b8b0 },
  },
  desert: {
    ramp: [0xe0ead2, 0xd5debd, 0xc5cdac, 0xb4b49c, 0xa4a483, 0x949473, 0x838362, 0x73734a], sun: [0.7, 0.55, -0.46], sunColor: 0xfff6da, glow: 0xfff4d2,
    clouds: { lit: 0xfbfbe8, shade: 0xb0ae90, cover: 0.42 }, far: 0xe1bea0, night: false, light: { key: 1.9, ambient: 1.9, top: 0xfffbe8, ground: 0xc8a870 },
  },
  blue: {
    ramp: [0x97c2da, 0x396aa4, 0x293983, 0x20206a, 0x18185a, 0x181052, 0x101031, 0x000020], sun: [-0.56, 0.3, -0.78], sunColor: 0xe8f6ff, glow: 0xd2ffe6,
    clouds: { lit: 0xc4e6f4, shade: 0x31457f, cover: 0.44 }, far: 0x97c2da, night: false, light: { key: 1.5, ambient: 1.9, top: 0xcfe0ff, ground: 0x6f8fb4 },
  },
  night: {
    ramp: [0x0b1030, 0x070a24, 0x04061a, 0x020315, 0x000011, 0x000010, 0x00000c, 0x000008], sun: [0.4, 0.5, -0.76], sunColor: 0xdfe8ff, glow: 0x101a3e,
    clouds: null, far: 0x7d9bb9, night: true, light: { key: 1.25, ambient: 1.7, top: 0xc8d6ff, ground: 0x5a6490 },
  },
  orange: {
    ramp: [0xffe090, 0xffcd83, 0xffb473, 0xf69c5a, 0xe67b29, 0xcd6210, 0x9c4a08, 0x733108], sun: [-0.66, 0.34, -0.66], sunColor: 0xfff0cc, glow: 0xfff6c8,
    clouds: { lit: 0xfff6d8, shade: 0xe08a48, cover: 0.5 }, far: 0xffe0cc, night: false, light: { key: 1.8, ambient: 1.9, top: 0xfff0d8, ground: 0xb08458 },
  },
  sunset: {
    ramp: [0xf5a263, 0xa8543e, 0x702c30, 0x4a1831, 0x310841, 0x20004a, 0x180052, 0x180052], sun: [0.86, 0.085, -0.5], sunColor: 0xffc890, glow: 0xffc070,
    clouds: { lit: 0xff9a5c, shade: 0x4e1a44, cover: 0.52 }, far: 0xc06a4c, night: false, light: { key: 1.7, ambient: 1.8, top: 0xe4c0ea, ground: 0xc07850 },
  },
  skyBlue: {
    ramp: [0xfaffff, 0xdeeeff, 0xbdd5ff, 0x9cbdff, 0x7ba4ff, 0x5a8bf6, 0x4173f6, 0x2062f6], sun: [0.46, 0.62, -0.64], sunColor: 0xfffdf0, glow: 0xffffff,
    clouds: { lit: 0xffffff, shade: 0xa9c2ea, cover: 0.46 }, far: 0xb4c8b4, night: false, light: { key: 1.9, ambient: 1.9, top: 0xf2f8ff, ground: 0x9ab0c0 },
  },
};

/** Dibujo menudo del asfalto (surfaces.ts). */
export type Grain = 'concrete' | 'streaks' | 'grit' | 'sheet' | 'snow' | 'marble';
/** Lo que se repite sobre el asfalto a lo largo de la pista, además del dibujo menudo. */
export type Pattern = 'bars' | 'zigzag' | 'centre' | 'rainbow';
/** Bordillo de cada clase de pista (rails.ts). */
export type RailStyle = 'greenLamps' | 'pinkLamps' | 'clamps' | 'lattice' | 'gold' | 'greenCircuit' | 'amberCircuit' | 'moss' | 'bone' | 'magentaTubes' | 'cyanTubes' | 'tiles' | 'beam' | 'maze' | 'glass' | 'ember' | 'collars' | 'nodes';

export interface Pavement {
  /** Color del centro al borde. */
  readonly tones: readonly [number, number, number, number];
  readonly grain: Grain;
  readonly rail: RailStyle;
  readonly pattern?: Pattern;
  /** Luz que derraman las lámparas del borde. */
  readonly lamp?: number;
}

export interface ClassicVenue {
  /** Losetas de la parrilla y ajedrezado de la meta. */
  readonly grid: number;
  readonly check: readonly [number, number];
  /** Los cinco asfaltos corrientes, del 2 al 6 en el original, y el de la carretera de muros altos. */
  readonly roads: readonly [Pavement, Pavement, Pavement, Pavement, Pavement];
  readonly walled: Pavement;
  /** Canto de los tramos sin bordes: el filo y el costado. */
  readonly brink: readonly [number, number];
  /** Lo de debajo de la pista. */
  readonly belly: number;
}

const road = (tones: Pavement['tones'], grain: Grain, rail: RailStyle, more: Partial<Pavement> = {}): Pavement => ({ tones, grain, rail, ...more });

export const CLASSIC_VENUES: Readonly<Record<Venue, ClassicVenue>> = {
  mute: {
    grid: 0x5c5076, check: [0xd8f03c, 0x06120c], brink: [0x7fb4b2, 0x123c3a], belly: 0x2c3a3c,
    roads: [
      road([0x3c4f4a, 0x42554f, 0x445852, 0x384a46], 'concrete', 'greenLamps'), road([0x21382f, 0x253c34, 0x283e36, 0x1d332c], 'concrete', 'greenLamps'),
      road([0x061410, 0x081814, 0x0a1b16, 0x05120e], 'concrete', 'greenLamps'), road([0x34493f, 0x3a5148, 0x3f564d, 0x32473e], 'concrete', 'pinkLamps'),
      road([0x061410, 0x081814, 0x0a1b16, 0x05120e], 'concrete', 'pinkLamps'),
    ],
    walled: road([0x20332f, 0x293c38, 0x22362f, 0x1f322c], 'concrete', 'greenLamps'),
  },
  port: {
    grid: 0x9c5408, check: [0x18e018, 0x000000], brink: [0x7da6a6, 0x0e2a33], belly: 0x33463f,
    roads: [
      road([0x647a71, 0x5e746c, 0x586e67, 0x5a7068], 'concrete', 'clamps'), road([0x4a6259, 0x465d56, 0x425752, 0x445b56], 'concrete', 'clamps'),
      road([0x5d7269, 0x5c7067, 0x526a66, 0x4e635e], 'sheet', 'clamps'), road([0x142a26, 0x112520, 0x0e2220, 0x102624], 'concrete', 'clamps'),
      road([0x162a26, 0x122a29, 0x0f302e, 0x104640], 'concrete', 'clamps', { lamp: 0x1c8f7c }),
    ],
    walled: road([0x4a6259, 0x415850, 0x43574f, 0x3e5650], 'concrete', 'clamps'),
  },
  blue: {
    grid: 0x3a5a94, check: [0xffbd00, 0x003929], brink: [0xaeb4d8, 0x24243c], belly: 0x27405e,
    roads: [
      road([0x1c5486, 0x1f588a, 0x2c6088, 0x4c6c80], 'streaks', 'lattice'), road([0x18467a, 0x194879, 0x214d76, 0x3e5a72], 'streaks', 'lattice'),
      road([0x00407e, 0x00497e, 0x045e86, 0x0c7a8c], 'streaks', 'lattice', { lamp: 0x24b8d8 }), road([0x8a8a8a, 0x8a8a8a, 0x8a8a8a, 0x8a8a8a], 'streaks', 'gold', { pattern: 'rainbow' }),
      road([0x5c8e74, 0x5e8478, 0x6a7a86, 0x5c7290], 'marble', 'gold'),
    ],
    walled: road([0x1c5084, 0x265a80, 0x4c6474, 0x4c6474], 'streaks', 'lattice'),
  },
  sand: {
    grid: 0x4a5f18, check: [0xb8a0ee, 0x30106a], brink: [0xb8ae48, 0x4c4305], belly: 0x3e3a1c,
    roads: [
      road([0x2c4a30, 0x314e2e, 0x40582c, 0x5e6426], 'grit', 'greenCircuit'), road([0x1c4024, 0x244524, 0x3c5426, 0x5a631e], 'grit', 'greenCircuit'),
      road([0x585858, 0x56585a, 0x575757, 0x5a565e], 'sheet', 'greenCircuit'), road([0x667044, 0x747440, 0x747440, 0x8a7a2e], 'grit', 'amberCircuit'),
      road([0x565e32, 0x62642a, 0x5e6432, 0x72661e], 'grit', 'amberCircuit'),
    ],
    walled: road([0x1c4026, 0x2e4a26, 0x545c1c, 0x545c1c], 'grit', 'greenCircuit'),
  },
  forest: {
    grid: 0x0e6450, check: [0x78f0f4, 0x3c2830], brink: [0x9a8a44, 0x2a2006], belly: 0x2c3a30,
    roads: [
      road([0x365648, 0x37594a, 0x376038, 0x316a32], 'grit', 'moss'), road([0x2b4c3c, 0x2e5040, 0x2f5a30, 0x346832], 'grit', 'moss'),
      road([0x364f54, 0x2c4650, 0x304e3c, 0x336830], 'grit', 'moss'), road([0x445e57, 0x425c54, 0x425c54, 0x475f57], 'grit', 'bone'),
      road([0x34504a, 0x324e48, 0x324e48, 0x36524a], 'grit', 'bone'),
    ],
    walled: road([0x34504a, 0x33504a, 0x364e4a, 0x364e4a], 'grit', 'bone'),
  },
  white: {
    grid: 0x4456a0, check: [0xe0b0ff, 0x320440], brink: [0x74a878, 0x1c3e44], belly: 0x3a3560,
    roads: [
      road([0x54487e, 0x645684, 0x604e80, 0x503f7e], 'streaks', 'magentaTubes'), road([0x3e3264, 0x4c3c68, 0x46366a, 0x3a2e64], 'streaks', 'magentaTubes'),
      road([0x0a6e7e, 0x127c84, 0x1a8882, 0x0a6c86], 'streaks', 'cyanTubes'), road([0x5c70c0, 0x5266b4, 0x6274c4, 0x506cbc], 'snow', 'tiles'),
      road([0x344a9a, 0x2c4290, 0x3c4e9c, 0x2a478c], 'snow', 'tiles'),
    ],
    walled: road([0x3e3264, 0x483a66, 0x382c60, 0x382c60], 'streaks', 'magentaTubes'),
  },
  sector: {
    grid: 0x10685a, check: [0x10d080, 0x000814], brink: [0xc88a08, 0x4a2c02], belly: 0x353c48,
    roads: [
      road([0x6a88aa, 0x54708e, 0x3e566e, 0x2c4054], 'sheet', 'gold'), road([0x5078aa, 0x365480, 0x1c3452, 0x081c30], 'sheet', 'gold'),
      road([0x6480a2, 0x4e6884, 0x3c526c, 0x2c3e52], 'sheet', 'gold', { pattern: 'zigzag' }), road([0x5c6c64, 0x64786c, 0x40504e, 0x4c6260], 'sheet', 'beam', { pattern: 'centre', lamp: 0x4a8c78 }),
      road([0x566058, 0x646c60, 0x3e4444, 0x262c28], 'sheet', 'beam', { pattern: 'centre' }),
    ],
    walled: road([0x4e74a2, 0x264066, 0x081e30, 0x081e30], 'sheet', 'gold'),
  },
  canyon: {
    grid: 0x6c3860, check: [0xc4fcfc, 0x000000], brink: [0x4a78a8, 0x18222e], belly: 0x3c3038,
    roads: [
      road([0xb47088, 0x986270, 0x96606e, 0x90586a], 'grit', 'maze'), road([0x96506a, 0x7a4854, 0x744450, 0x683c46], 'grit', 'maze'),
      road([0xa45a72, 0x7a4a58, 0x7a4854, 0x744652], 'grit', 'maze'), road([0x94505a, 0x9a585e, 0x9a6470, 0x8e4852], 'grit', 'glass'),
      road([0x803e42, 0x86464c, 0x885460, 0x7a3440], 'grit', 'glass'),
    ],
    walled: road([0xb47088, 0x8a5f68, 0x926270, 0x926270], 'grit', 'maze'),
  },
  fire: {
    grid: 0x7c2830, check: [0xf4fffa, 0x0c4a3e], brink: [0x7c5450, 0x451410], belly: 0x33302f,
    roads: [
      road([0xa22a10, 0x702424, 0x43304a, 0x30385a], 'grit', 'ember'), road([0xa22a10, 0x66201e, 0x302a34, 0x20283c], 'grit', 'ember'),
      road([0x66766e, 0x516060, 0x2e3a48, 0x2b3545], 'concrete', 'ember'), road([0x1c2848, 0x222e4e, 0x202a4a, 0x2a3454], 'grit', 'ember'),
      road([0x182036, 0x1c263a, 0x1a2238, 0x1e283c], 'grit', 'ember'),
    ],
    walled: road([0x98280e, 0x3c222c, 0x2c3448, 0x2c3448], 'grit', 'ember'),
  },
  silence: {
    grid: 0x3f7c72, check: [0xffb400, 0x001810], brink: [0x7c2020, 0x2a0f0f], belly: 0x3a4650,
    roads: [
      road([0x4a8e7e, 0x428678, 0x4e9082, 0x428676], 'marble', 'collars'), road([0x347a72, 0x30726c, 0x387a74, 0x2e766c], 'marble', 'collars'),
      road([0x3a6e70, 0x3c7060, 0x3a6c58, 0x3c6250], 'marble', 'nodes', { pattern: 'bars', lamp: 0x6c8c74 }), road([0x246872, 0x237064, 0x226c6a, 0x1c5c54], 'marble', 'nodes', { lamp: 0x4c8c70 }),
      road([0x1c546c, 0x1c5a60, 0x1a5664, 0x174a54], 'marble', 'nodes', { lamp: 0x3c7c64 }),
    ],
    walled: road([0x347874, 0x347672, 0x30746c, 0x30746c], 'marble', 'collars'),
  },
};

/** Las carreteras de muros altos que valen para cualquier sitio, además de la suya (course.c, D_800CF608). */
const WALLED: readonly Pavement[] = [road([0x2e4858, 0x2c4654, 0x2e4856, 0x2a4450], 'marble', 'tiles'), road([0x3e5e44, 0x3c5a40, 0x446246, 0x26402c], 'streaks', 'maze')];

/** Túneles: el suelo, la bóveda de fondo, la que se enciende, su luz y el casco por fuera, claro arriba y oscuro abajo. */
export interface Vault { readonly floor: Pavement['tones']; readonly wall: number; readonly frame: number; readonly light: number; readonly shell: readonly [number, number] }
export const TUNNELS: readonly Vault[] = [
  { floor: [0x38300c, 0x342a08, 0x2c2404, 0x40300c], wall: 0x120c04, frame: 0x8a5a10, light: 0xffa020, shell: [0xd8efd3, 0x3d5938] },
  { floor: [0x080e58, 0x060c56, 0x050a4c, 0x141a62], wall: 0x0a0c1e, frame: 0x7a5cb8, light: 0xcaa4ff, shell: [0xd8efd3, 0x3f5c3b] },
  { floor: [0x06240a, 0x052008, 0x041a06, 0x0a3410], wall: 0x040f04, frame: 0x1a7a20, light: 0x58ff60, shell: [0xebeec9, 0x4b4e28] },
  { floor: [0x7c320c, 0x6a2a0a, 0x4a180a, 0x68240c], wall: 0x2a0a04, frame: 0xb04c12, light: 0xffc850, shell: [0xebeec9, 0x47481e] },
];

/** Tubos: del fondo, por donde se corre, al techo; las costillas que lo recorren, su luz y el casco. */
export interface Pipe { readonly tones: readonly [number, number, number, number, number]; readonly line: number; readonly light: number; readonly shell: readonly [number, number] }
export const PIPES: readonly Pipe[] = [
  { tones: [0x42707a, 0x35696f, 0x22504c, 0x12204a, 0x120a10], line: 0xc8ff4a, light: 0x9affd0, shell: [0xc3c4c0, 0x2d253b] },
  { tones: [0xc41c04, 0x8c0602, 0x3c0100, 0x6a0200, 0x0c0000], line: 0xffb020, light: 0xff3020, shell: [0xececfb, 0x393952] },
  { tones: [0x5c7a84, 0xb6c8d0, 0x7e9eaa, 0x143044, 0x0c1024], line: 0x9fdcff, light: 0x8fc0ff, shell: [0x9bcaf5, 0x010f41] },
  { tones: [0x6e5a30, 0x5a504e, 0x46403e, 0x2a2628, 0x1c1c1c], line: 0xffc010, light: 0xffd860, shell: [0x9bcaf5, 0x010f41] },
];

/** Cilindros, por fuera: de lo alto, por donde se corre, a la panza. */
export const CYLINDERS: readonly Pipe[] = [
  { tones: [0xa2b6b8, 0x8c9896, 0x5c625e, 0x363a3a, 0x313232], line: 0x2c3a40, light: 0xd8f4ff, shell: [0x8c9694, 0x313131] },
  { tones: [0xe2e6d6, 0xb7c1aa, 0x8c9680, 0x5a634d, 0x363e28], line: 0x4a5040, light: 0xf0ffd8, shell: [0xb7c1aa, 0x363e28] },
  { tones: [0xd0cee4, 0xa5a4c0, 0x5a5270, 0x4e4963, 0x18162a], line: 0x31243c, light: 0xff2418, shell: [0xb9b8d1, 0x222036] },
  { tones: [0xc4d6ee, 0x8fb1da, 0x4a7298, 0x0a2e30, 0x002544], line: 0x061418, light: 0x60ff30, shell: [0x8fb1da, 0x001a37] },
];

/** Medios tubos: del fondo al filo. */
export const HALF_PIPES: readonly Pipe[] = [
  { tones: [0xa8c3b7, 0x9cb4aa, 0x7c9086, 0x566658, 0x4a594f], line: 0xd8f4ec, light: 0xb8e8ff, shell: [0x8898a0, 0x1c241e] },
  { tones: [0x9eb99e, 0x90ae90, 0x72886e, 0x4a5c42, 0x3f4f37], line: 0xc8e890, light: 0xb8e8ff, shell: [0x8898a0, 0x1c241e] },
  { tones: [0x343a4e, 0x303c48, 0x14421d, 0x0a482f, 0x13511a], line: 0x20a030, light: 0x20c8a0, shell: [0x3a5a44, 0x101b10] },
  { tones: [0x9c9eb5, 0x9698b0, 0x7e8096, 0x565c68, 0x474c56], line: 0x82849c, light: 0xb8e8ff, shell: [0x8898a0, 0x1c241e] },
];

/** El asfalto llano de un tramo. */
export function pavementOf(venue: Venue, shape: Shape, finish: number): Pavement {
  const { roads, walled } = CLASSIC_VENUES[venue];
  if (shape === 'walled') return [walled, ...WALLED][finish] ?? walled;
  // En la parrilla y la meta, el primero: las losetas y los cuadros se pintan encima.
  return (shape === 'road' ? roads[Math.max(0, finish - 2)] : roads[0]) ?? roads[0];
}

/** El tema que usan las piezas comunes del dibujado. */
export function classicTheme({ layout: { venue, sky } }: ClassicLook): Theme {
  const { ramp, sun, sunColor, glow, light, night } = CLASSIC_SKIES[sky], { belly, roads: [{ tones }] } = CLASSIC_VENUES[venue];
  return {
    place: 'classic', skyTop: ramp[5], skyHorizon: ramp[0], haze: ramp[0], dusk: { sun, glow }, air: night ? [5000, 19000] : [5600, 20500],
    ground: 0, groundLine: 0, road: tones[0], mosaic: [tones[1], tones[2]], slab: belly, pillar: belly, buildings: [], roofLights: [], litWindows: 0, spill: 0,
    sun: sunColor, smog: null, keyLight: light.key, ambient: light.ambient, ambientTop: light.top, ambientGround: light.ground,
  };
}
