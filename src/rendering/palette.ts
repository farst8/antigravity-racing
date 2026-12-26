import type { WoodTone } from './jungle/woodRoad';

/** Colores comunes: borde izquierdo amarillo y derecho cian en todas las pistas. */
export const PALETTE = {
  roadDash: 0xe9edf5,
  edgeLeft: 0xffc61a,
  edgeRight: 0x19d3e6,
  arrow: 0xff4d3d,
  white: 0xffffff,
  barrier: 0x3d4460,
  barrierTop: 0x7b84a3,
  glass: 0x7fc8ff,
  dark: 0x12151f,
  boostPad: 0xffc400,
  boostPadArrow: 0xfff3c4,
  pit: 0xff5fa8,
  pitStripe: 0xffc2de,
  hull: 0xe02a28,
  hullDeep: 0xa8161f,
  hullLight: 0xf4f0e8,
  hullDark: 0x2b3145,
  accent: 0xffb81c,
  metal: 0x9aa3b8,
  metalDark: 0x555d74,
  cockpit: 0x2fb4e0,
  cockpitLight: 0x9fe8ff,
  cockpitDeep: 0x14618f,
  flame: 0xffa726,
} as const;

/** Colores de un atardecer que no es el violeta de siempre. Los cielos van del horizonte hacia arriba, a 3, 9, 18, 32 y 52 grados. */
export interface DuskSky {
  readonly sunward: readonly [number, number, number, number, number];
  readonly away: readonly [number, number, number, number, number];
  readonly zenith: number;
  /** Nubes: encendidas y en sombra, del lado contrario y del lado del sol. */
  readonly clouds: { readonly lit: readonly [number, number]; readonly shade: readonly [number, number] };
  /** El sol: resplandor ancho, resplandor de cerca y disco. */
  readonly sun: readonly [number, number, number];
  readonly buttes: number;
}

export interface Theme {
  /** Lo que rodea la pista. */
  readonly place: 'desert' | 'city' | 'district' | 'ocean' | 'clouds' | 'canyon' | 'abyss' | 'glacier' | 'arena' | 'port' | 'jungle' | 'classic';
  readonly skyTop: number;
  readonly skyHorizon: number;
  /** Suelo y sus líneas; en el océano, el agua y sus crestas. */
  readonly ground: number;
  readonly groundLine: number;
  readonly road: number;
  /** Las dos pinturas del mosaico que cubre el asfalto: lo que se ve correr bajo la nave. */
  readonly mosaic: readonly [number, number];
  /** Los tubos y cilindros son troncos: se corre por la madera. */
  readonly timber?: WoodTone;
  readonly slab: number;
  readonly pillar: number;
  readonly buildings: readonly number[];
  /** Proporción de ventanas encendidas, de 0 a 1. */
  readonly litWindows: number;
  /** Intensidad de las luces de la pista sobre el asfalto, de 0 a 1. */
  readonly spill: number;
  /** Luz directa y luz ambiente, desde arriba y rebotada del suelo. */
  readonly keyLight: number;
  readonly ambient: number;
  readonly ambientTop: number;
  readonly ambientGround: number;
  /** Bruma del horizonte: funde la ciudad lejana. */
  readonly haze: number;
  readonly sun: number;
  /** Niebla nocturna iluminada por las calles, según el barrio; de día no hay. */
  readonly smog: { readonly warm: number; readonly cold: number } | null;
  /** Hasta dónde sube esa niebla, si no es lo normal. */
  readonly smogHeight?: number;
  /** Desde dónde y hasta dónde funde la bruma, si no es lo normal. */
  readonly air?: readonly [number, number];
  /** Atardecer: dónde queda el sol y el color de la bruma a su alrededor. `haze` es la del lado contrario. */
  readonly dusk?: { readonly sun: readonly [number, number, number]; readonly glow: number; readonly sky?: DuskSky };
  /** Fondo de un cañón por el que no corre agua. */
  readonly floor?: 'lava' | 'sand';
  /** Noche despejada: estrellas en vez de nubes alumbradas desde abajo. */
  readonly stars?: boolean;
  /** Temporal: rayos en el horizonte. */
  readonly storm?: boolean;
  /** Los cuatro colores por los que pasan los túneles de luz, si no son los de siempre. */
  readonly tunnel?: readonly [number, number, number, number];
  /** Tinte de la roca del cañón, si no es la roja de siempre. */
  readonly rock?: readonly [number, number, number];
  /** Y el de lo alto de las mesetas, si no es el mismo. */
  readonly soil?: readonly [number, number, number];
  /** Pista con polvo: solo lo levantan las naves al pasar y al aterrizar, todas o todas menos la del jugador. */
  readonly dust?: 'everyone' | 'rivals';
  /** Remate luminoso de los edificios; sin él no se dibuja. */
  readonly roofLights: readonly number[];
}

export const DESERT_DAY: Theme = {
  place: 'desert',
  skyTop: 0x1d6f8f, skyHorizon: 0xf6e3bd, ground: 0xd9b985, groundLine: 0xc29c66,
  road: 0x454c63, mosaic: [0x6b7488, 0x8a7a66], slab: 0x8d93a8, pillar: 0x9aa0b3,
  buildings: [0xe07a4f, 0xf2efe6, 0x3e8e9c, 0xb8503c, 0xf0c987], roofLights: [],
  litWindows: 0.03, spill: 0.25, sun: 0xfff6dc, smog: null,
  keyLight: 1.9, ambient: 1.7, ambientTop: 0xffffff, ambientGround: 0xb9a58a, haze: 0xf6e3bd,
};

/** Metrópoli de noche cerrada: hormigón casi negro, luz de sodio y neón entre la bruma. */
export const CITY_NIGHT: Theme = {
  place: 'city',
  skyTop: 0x010409, skyHorizon: 0x0d1c26, ground: 0x07090c, groundLine: 0xc8742c,
  road: 0x2a2f3a, mosaic: [0x2f5f6e, 0x6a4630], slab: 0x262c37, pillar: 0x232933,
  buildings: [0x39414e, 0x2f3a44, 0x443c3a, 0x2b3038, 0x3a3f42, 0x4a4238],
  litWindows: 0.3, spill: 0.44, sun: 0xcfdcd8, smog: { warm: 0x4a2a14, cold: 0x103a42 },
  keyLight: 1.25, ambient: 1.6, ambientTop: 0x8fb4c4, ambientGround: 0x6a4a34, haze: 0x0a161e,
  roofLights: [0xffa23c, 0x43d9e8, 0xff3f8e],
};

/** Barrio viejo de la misma metrópoli: niebla roja de los rótulos, hormigón azulado y neón rosa por todas partes. */
export const DISTRICT_NIGHT: Theme = {
  place: 'district',
  skyTop: 0x050209, skyHorizon: 0x2a0f22, ground: 0x0a070c, groundLine: 0xd8305a,
  road: 0x2c2a38, mosaic: [0x6b2f58, 0x34408c], slab: 0x2b2735, pillar: 0x282330,
  buildings: [0x3a3a50, 0x2f3148, 0x4a3844, 0x2b2a3c, 0x40404e, 0x4c3a3a],
  litWindows: 0.36, spill: 0.46, sun: 0xe4d0dc, smog: { warm: 0x561426, cold: 0x2a1650 },
  keyLight: 1.2, ambient: 1.65, ambientTop: 0xa890c8, ambientGround: 0x7a3448, haze: 0x1c0a1a,
  roofLights: [0xff3f8e, 0xff5a3c, 0x43d9e8, 0xffc23c],
};

/** Océano de noche: agua azul petróleo, luna fría y ciudades flotantes que se reflejan. */
export const OCEAN_NIGHT: Theme = {
  place: 'ocean',
  skyTop: 0x01050f, skyHorizon: 0x123048, ground: 0x030b12, groundLine: 0x226a7e,
  road: 0x27313f, mosaic: [0x1f6f78, 0x2d5488], slab: 0x25303d, pillar: 0x222c38,
  buildings: [0x3a4656, 0x2d3b4a, 0x43474e, 0x26313e, 0x37434a, 0x4a4742],
  litWindows: 0.36, spill: 0.44, sun: 0xd2e2f0, smog: { warm: 0x1a3048, cold: 0x0f4658 },
  keyLight: 1.4, ambient: 1.6, ambientTop: 0x86b0d4, ambientGround: 0x20505e, haze: 0x0c2436,
  roofLights: [0x43d9e8, 0x6f9dff, 0xffa23c],
};

/** Por encima de las nubes: cielo limpio de estrellas, luna de plata y la ciudad como un resplandor allá abajo. */
export const CLOUD_NIGHT: Theme = {
  place: 'clouds',
  skyTop: 0x01020a, skyHorizon: 0x1a1c3a, ground: 0x0b0d1e, groundLine: 0x8f9cc8,
  road: 0x2a2c3c, mosaic: [0x2c62a4, 0x5a3c98], slab: 0x282b3b, pillar: 0x232636,
  buildings: [0x3c4056, 0x2f3346, 0x46444e, 0x292d3e, 0x3a3a4c, 0x4a464c],
  litWindows: 0.34, spill: 0.44, sun: 0xdfe4ff, smog: { warm: 0x2c1c3c, cold: 0x1a2348 },
  keyLight: 1.6, ambient: 1.6, ambientTop: 0x9aa4dc, ambientGround: 0x5a4a78, haze: 0x12142c,
  roofLights: [0x9a6bff, 0x43d9e8, 0xffb35c],
};

/**
 * Gran cañón al atardecer: el sol se pone justo detrás de la primera caída, lo alto de las paredes arde en naranja y el
 * fondo ya está en sombra violeta, con los focos recién encendidos.
 */
export const CANYON_DUSK: Theme = {
  place: 'canyon', dust: 'everyone',
  dusk: { sun: [0.98, 0.135, -0.2], glow: 0xf7a35c },
  skyTop: 0x1a1c4c, skyHorizon: 0xb0607a, ground: 0x150f1c, groundLine: 0xb06a50,
  road: 0x3a3036, mosaic: [0x9a4c26, 0x7a5f56], slab: 0x4a3634, pillar: 0x5a3428,
  buildings: [], roofLights: [],
  litWindows: 0, spill: 0.4, sun: 0xffb478, smog: { warm: 0x94523f, cold: 0x6a3f5c },
  keyLight: 2.6, ambient: 1.9, ambientTop: 0xa493d8, ambientGround: 0xb8684a, haze: 0x8a5a7c,
};

/** El mismo cañón en mitad del desierto, una hora antes: todo es arena dorada bajo un cielo de cobre. */
export const SAND_DUSK: Theme = {
  ...CANYON_DUSK, dusk: { sun: [0.94, 0.3, -0.16], glow: 0xffd07a },
  skyTop: 0x3a3a5c, skyHorizon: 0xd09a62, ground: 0x2a2014, groundLine: 0xd8a860,
  rock: [1.12, 1.42, 1.3],
  road: 0x3a3634, mosaic: [0x9a7a3a, 0x7c6c58], slab: 0x574838, pillar: 0x6a5236,
  sun: 0xffd9a0, smog: { warm: 0xa87a48, cold: 0x7a6858 }, ambientTop: 0xb8ac9c, ambientGround: 0xc89a5c, haze: 0xa87e58,
};

/** Y tras una erupción: cielo de ceniza, roca negra y un resplandor de lava en el horizonte. */
export const EMBER_NIGHT: Theme = {
  ...CANYON_DUSK, dusk: { sun: [0.97, 0.1, 0.22], glow: 0xff5a1e },
  skyTop: 0x0c0508, skyHorizon: 0x6a1c0c, ground: 0x180503, groundLine: 0xff5a1e,
  rock: [0.5, 0.42, 0.5],
  road: 0x322a2c, mosaic: [0xa83a14, 0x5c4a4a], slab: 0x3c2a28, pillar: 0x46241c,
  sun: 0xff7a3c, smog: { warm: 0x8a2a10, cold: 0x3c1416 }, keyLight: 2.2, ambient: 1.6, ambientTop: 0x9a6a6c, ambientGround: 0xc84a1c, haze: 0x4a1a12,
};

/** Las azoteas de la metrópoli, con las calles perdidas en el fondo: bruma de ámbar y verde musgo encendida desde abajo. */
export const ABYSS_NIGHT: Theme = {
  place: 'abyss',
  skyTop: 0x020605, skyHorizon: 0x1c2a18, ground: 0x0b0a05, groundLine: 0xe09a3a,
  road: 0x2a302e, mosaic: [0x37595c, 0x755524], slab: 0x262d2a, pillar: 0x232a27,
  buildings: [0x38443f, 0x2c3833, 0x46413a, 0x28302e, 0x3b433c, 0x4b4538],
  litWindows: 0.36, spill: 0.44, sun: 0xdbe6cf, smog: { warm: 0x7a4a14, cold: 0x2f5a2a },
  keyLight: 1.25, ambient: 1.6, ambientTop: 0x98bca8, ambientGround: 0x8a6632, haze: 0x0e1a12,
  roofLights: [0xffb03c, 0x59e07a, 0xf0ecc0, 0x43d9e8],
};

/** Más arriba todavía, donde el cielo ya es casi negro: nubes de acero y una luna muy blanca. */
export const HUSH_NIGHT: Theme = {
  ...CLOUD_NIGHT,
  skyTop: 0x000308, skyHorizon: 0x10303c, ground: 0x050d14, groundLine: 0x4a7486,
  mosaic: [0x2c7a8c, 0x3c5a78], smog: { warm: 0x14303c, cold: 0x123a4c }, ambientTop: 0x8cc0d8, ambientGround: 0x3c6478, haze: 0x0c222c,
};

/** Llanura helada bajo la aurora: hielo azul negro, nieve violeta y la luz ámbar de las obras junto al coloso caído. */
export const GLACIER_NIGHT: Theme = {
  place: 'glacier',
  skyTop: 0x01040c, skyHorizon: 0x0f3a44, ground: 0x0a1c2a, groundLine: 0x7fd8e8,
  road: 0x2a323e, mosaic: [0x2f6f82, 0x4a4f86], slab: 0x2a3340, pillar: 0x27303c,
  buildings: [], roofLights: [],
  litWindows: 0.2, spill: 0.42, sun: 0xd6f0ea, smog: { warm: 0x1c4a4e, cold: 0x16405a },
  keyLight: 1.5, ambient: 1.75, ambientTop: 0x8fd0c8, ambientGround: 0x5a6ea8, haze: 0x103440,
};

/**
 * Death Race: un cuadrado de pie en medio de la metrópoli, con el cielo de color sangre y un reactor en el centro que lo alumbra
 * todo desde dentro. El aire es más limpio que en las calles: del suelo al techo hay más de un kilómetro.
 */
export const ARENA_NIGHT: Theme = {
  place: 'arena', air: [8500, 19500],
  skyTop: 0x1a060a, skyHorizon: 0x3c120c, ground: 0x0b0606, groundLine: 0xff5a2c,
  road: 0x2c2a30, mosaic: [0x7a2620, 0x4c4658], slab: 0x2a2428, pillar: 0x272126,
  buildings: [0x433c42, 0x352f36, 0x4a3632, 0x2c282e, 0x453a38, 0x3a3a44],
  litWindows: 0.36, spill: 0.46, sun: 0xffc0a0, smog: { warm: 0x7a1c0c, cold: 0x3c0c1c },
  keyLight: 1.5, ambient: 1.55, ambientTop: 0xb08a9c, ambientGround: 0x8a4636, haze: 0x220a0a,
  roofLights: [0xff3b24, 0xff8a2c, 0xffd9b0, 0x43d9e8],
};

/**
 * Puerto espacial de noche: cielo añil con un hilo de cobre en el horizonte, focos blancos sobre los cohetes y amarillo de obra
 * en las estructuras. El planeta de los anillos asoma sobre la gran curva.
 */
export const PORT_NIGHT: Theme = {
  place: 'port', air: [6500, 21000],
  skyTop: 0x04051a, skyHorizon: 0x4e2d20, ground: 0x060914, groundLine: 0x8a6a4a,
  road: 0x2b2d38, mosaic: [0x66502c, 0x33456e], slab: 0x2a2c36, pillar: 0x272a35,
  buildings: [0x3d4152, 0x30344a, 0x4a4440, 0x2a2d3c, 0x44443f, 0x383c4c],
  litWindows: 0.3, spill: 0.44, sun: 0xf2d8bc, smog: { warm: 0x5a2f14, cold: 0x1c2452 },
  keyLight: 1.45, ambient: 1.65, ambientTop: 0x98a2d8, ambientGround: 0x7a5638, haze: 0x2c1f24,
  roofLights: [0xffc42c, 0xe6ecff, 0xff6a24],
};

/** Mar de arena a media tarde: roca de miel, sol de oro y un cielo que arriba ya es turquesa. */
export const DUNE_DUSK: Theme = {
  ...SAND_DUSK, floor: 'sand',
  dusk: {
    sun: [0.94, 0.3, -0.16], glow: 0xffcf78,
    sky: {
      sunward: [0xffc460, 0xf2aa58, 0xcf9a6c, 0x7f9a94, 0x2f6a76], away: [0xa58a6c, 0xb09674, 0x94988a, 0x54828a, 0x265a6c], zenith: 0x123e54,
      clouds: { lit: [0xe0b48c, 0xffdc9c], shade: [0x77706a, 0xb08058] }, sun: [0xffa040, 0xffd890, 0xfff6d8], buttes: 0x4a3220,
    },
  },
  ground: 0x4a2c12, groundLine: 0xf0b45c, rock: [0.98, 1.84, 2.5], soil: [1.7, 1.62, 1.15], sun: 0xffe9c4, ambientTop: 0xb4c4c4, haze: 0xa8865c,
};

/** El cráter en plena erupción: ceniza que tapa el cielo, roca negra y toda la luz saliendo de la lava. */
export const CALDERA_NIGHT: Theme = {
  ...EMBER_NIGHT, floor: 'lava',
  dusk: {
    sun: [0.97, 0.1, 0.22], glow: 0xd8481a,
    sky: {
      sunward: [0xe04a18, 0xa02c14, 0x5c1a14, 0x2a0f12, 0x140910], away: [0x3e1512, 0x301012, 0x220d11, 0x170a0f, 0x0f070c], zenith: 0x08050a,
      clouds: { lit: [0x5e2620, 0xc8441c], shade: [0x140a0e, 0x300f10] }, sun: [0xff3a10, 0xff7a30, 0xffa452], buttes: 0x0e0608,
    },
  },
  ground: 0x0c0403, groundLine: 0xff4a10, rock: [0.3, 0.27, 0.36], haze: 0x33100d, smog: { warm: 0x6a1c0a, cold: 0x3c1416 }, tunnel: [0xb3200a, 0xff5a10, 0xffa42a, 0x7a1220],
};

/**
 * El barrio de los servidores: hormigón casi negro lleno de pilotos verdes, calles trazadas como las pistas de cobre de una placa y
 * algo de ámbar en las alarmas.
 */
export const MAINFRAME_NIGHT: Theme = {
  place: 'city',
  skyTop: 0x010504, skyHorizon: 0x082018, ground: 0x040a08, groundLine: 0x1fc07a,
  road: 0x262e2e, mosaic: [0x1f6e52, 0x2a5068], slab: 0x222b2a, pillar: 0x1f2827,
  buildings: [0x2f3a3a, 0x26312f, 0x36403c, 0x20292a, 0x2e3838, 0x3a4038],
  litWindows: 0.34, spill: 0.46, sun: 0xcfe6dc, smog: { warm: 0x123c26, cold: 0x0c3a44 },
  keyLight: 1.25, ambient: 1.6, ambientTop: 0x86c0b0, ambientGround: 0x2f6a4e, haze: 0x06160f, tunnel: [0x0c8a4a, 0x2ee6a0, 0x14a8c8, 0x0a5a6a],
  roofLights: [0x3dffa0, 0x43d9e8, 0xffb03c],
};

/** La doble hélice: tan arriba que solo quedan estrellas y un mar de nubes frío, para que el color lo pongan los dos ramales. */
export const HELIX_NIGHT: Theme = {
  ...CLOUD_NIGHT,
  skyTop: 0x000207, skyHorizon: 0x0c2438, ground: 0x040a14, groundLine: 0x3f6c96,
  road: 0x272c3a, mosaic: [0x1f6a86, 0x7a2c62], smog: { warm: 0x2a1030, cold: 0x0e2c48 }, ambientTop: 0x92b8e4, ambientGround: 0x5a3c68, haze: 0x0a1a2a,
  roofLights: [0x3de0ff, 0xff4fa8, 0xe6ecff],
};

/** Mar gruesa bajo un temporal que se aleja: agua de plomo, cielo verdoso y las balizas de obra del viaducto roto. */
export const STORM_NIGHT: Theme = {
  ...OCEAN_NIGHT,
  skyTop: 0x0b1518, skyHorizon: 0x3c5658, ground: 0x081214, groundLine: 0x4a7a78,
  road: 0x2b3236, mosaic: [0x3a6a60, 0x7a5428], slab: 0x2a3033, pillar: 0x282e31,
  buildings: [0x3c4648, 0x303a3c, 0x46443e, 0x282f32, 0x3a4240, 0x4a4438],
  sun: 0xd6e2dc, smog: { warm: 0x6e6a4a, cold: 0x35686c }, ambientTop: 0xa2bec0, ambientGround: 0x46625c, haze: 0x233a3c,
  roofLights: [0xffa23c, 0xff4a32, 0xbfe8e4], storm: true,
};

/** Colores de un casco. */
export interface Paint { readonly hull: number; readonly hullDeep: number; readonly hullLight: number; readonly accent: number }
export interface Livery extends Paint { readonly name: string }
/** Pinturas que valen para cualquier nave, además de la suya de fábrica. */
export const LIVERIES: readonly Livery[] = [
  { name: 'Red', hull: PALETTE.hull, hullDeep: PALETTE.hullDeep, hullLight: PALETTE.hullLight, accent: PALETTE.accent },
  { name: 'Blue', hull: 0x2f6fe0, hullDeep: 0x1c3f96, hullLight: 0xe8eefc, accent: 0x5df2ff },
  { name: 'Green', hull: 0x2fae5f, hullDeep: 0x176b3c, hullLight: 0xf0f4e4, accent: 0xffe14a },
  { name: 'Violet', hull: 0x8a4fd8, hullDeep: 0x53298f, hullLight: 0xf3e9ff, accent: 0xff7ab8 },
  { name: 'White', hull: 0xf0f2f6, hullDeep: 0x8d96ab, hullLight: 0x3a4156, accent: 0xff6a2b },
  { name: 'Yellow', hull: 0xf2b41c, hullDeep: 0xa8720c, hullLight: 0x2b3145, accent: 0xe02a28 },
  { name: 'Teal', hull: 0x17b3b0, hullDeep: 0x0c6b72, hullLight: 0xf4f0e8, accent: 0xff8a3c },
  { name: 'Black', hull: 0x343b52, hullDeep: 0x1c2133, hullLight: 0xc9d0e0, accent: 0xff3b5c },
];
