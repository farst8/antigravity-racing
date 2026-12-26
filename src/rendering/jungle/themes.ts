import type { Theme } from '../palette';

/** Lo común a las seis: asfalto oscuro, sin ciudad ni letreros, y la bruma que sube del suelo. */
const JUNGLE = { place: 'jungle', buildings: [], roofLights: [], litWindows: 0 } as const;

/** Por encima de las copas a la hora dorada: el sol de frente en la salida y la bruma encendida entre los árboles. */
export const CANOPY_DUSK: Theme = {
  ...JUNGLE,
  dusk: {
    sun: [0.95, 0.15, -0.28], glow: 0xffc36a,
    sky: {
      sunward: [0xffb45a, 0xf79a58, 0xd58a70, 0x7f8a94, 0x3a5f7a], away: [0x8c7a72, 0xa8887c, 0x93899a, 0x5c7490, 0x2f506e], zenith: 0x16304e,
      clouds: { lit: [0xe0a890, 0xffd48c], shade: [0x7a6a78, 0xb87a5c] }, sun: [0xff9a3c, 0xffd488, 0xfff4d0], buttes: 0x23382c,
    },
  },
  skyTop: 0x16304e, skyHorizon: 0xd09a6a, ground: 0x0e2024, groundLine: 0xd09a5c,
  road: 0x33353a, mosaic: [0x7c6a2c, 0x3f6a4c], slab: 0x3e3a30, pillar: 0x4a3a2a,
  spill: 0.4, sun: 0xffc484, smog: { warm: 0xb07c48, cold: 0x6c7452 }, smogHeight: 3300,
  keyLight: 2.7, ambient: 1.75, ambientTop: 0xa6b4b0, ambientGround: 0x6c7038, haze: 0x9a8468, air: [4200, 18000],
};

/** Noche de luna sobre el río: azul frío, espuma de plata y la selva en sombra. */
export const FALLS_NIGHT: Theme = {
  ...JUNGLE, stars: true,
  skyTop: 0x02050f, skyHorizon: 0x1b3f56, ground: 0x04141c, groundLine: 0x6fb4c8,
  road: 0x28323c, mosaic: [0x1f6e80, 0x35568a], slab: 0x2b343a, pillar: 0x2a3238,
  spill: 0.44, sun: 0xdcecff, smog: { warm: 0x24505c, cold: 0x1c4a66 },
  keyLight: 2, ambient: 1.9, ambientTop: 0x9cc6ea, ambientGround: 0x2f6456, haze: 0x173846, tunnel: [0x0c5a8a, 0x3fc8ff, 0xc8f4ff, 0x1a7a9a],
};

/** Alrededor del árbol del mundo: noche violeta, y luz verde agua que sale de la propia selva. */
export const ROOT_NIGHT: Theme = {
  ...JUNGLE, stars: true, air: [6000, 21000],
  skyTop: 0x060312, skyHorizon: 0x2c2452, ground: 0x050c16, groundLine: 0x3fe0c4,
  road: 0x2a2c3a, mosaic: [0x1f7a72, 0x5a3c8a], timber: { dark: 0x3a2848, light: 0x86609a, glow: 0x4dffd2 }, slab: 0x2b2c38, pillar: 0x2a2a34,
  spill: 0.46, sun: 0xd4d8ff, smog: { warm: 0x3c2466, cold: 0x0f5a5a },
  keyLight: 1.7, ambient: 2, ambientTop: 0xa49ce8, ambientGround: 0x1f8a7a, haze: 0x201c40,
};

/** El templo con las últimas brasas del día: cielo rojo, piedra caliente y humo de antorchas. */
export const TEMPLE_DUSK: Theme = {
  ...JUNGLE,
  dusk: {
    sun: [0.16, 0.12, -0.98], glow: 0xf2703a,
    sky: {
      sunward: [0xff7a34, 0xe2542e, 0xa83a38, 0x5e2a44, 0x2c1a38], away: [0x4e2c3c, 0x5a2e42, 0x4a2844, 0x2e1e3c, 0x1c1630], zenith: 0x100c22,
      clouds: { lit: [0x8c4450, 0xff9a54], shade: [0x382236, 0x7a2c34] }, sun: [0xff5a20, 0xff9a50, 0xffdc9c], buttes: 0x1a1418,
    },
  },
  skyTop: 0x100c22, skyHorizon: 0x8c3a30, ground: 0x140c10, groundLine: 0xe0703c,
  road: 0x35302f, mosaic: [0x8a4a1e, 0x4c5a3a], slab: 0x4a4238, pillar: 0x544a3c,
  spill: 0.44, sun: 0xffa468, smog: { warm: 0x7a3a22, cold: 0x3c3428 },
  keyLight: 2.4, ambient: 1.75, ambientTop: 0x9c8494, ambientGround: 0x8c6034, haze: 0x54303a, air: [5200, 19000],
};

/** Lo hondo del bosque: casi negro y verde, con la bruma pegada al suelo y la luz de las setas. */
export const HOLLOW_NIGHT: Theme = {
  ...JUNGLE, stars: true, air: [3600, 15500],
  skyTop: 0x010603, skyHorizon: 0x12301e, ground: 0x030c08, groundLine: 0x6ac04a,
  road: 0x28302c, mosaic: [0x4a6e1e, 0x1f5c4a], timber: { dark: 0x4a2e1a, light: 0xa87844, glow: 0xb8ff4a }, slab: 0x2a302a, pillar: 0x2c2c22,
  spill: 0.46, sun: 0xd6f0c4, smog: { warm: 0x3c5a1c, cold: 0x14523c },
  keyLight: 1.5, ambient: 1.95, ambientTop: 0x8cc49a, ambientGround: 0x5a8a2c, haze: 0x0f2a1c,
};

/** El torrente, en plena tormenta: cielo de plomo, roca mojada y rayos. */
export const FLUME_STORM: Theme = {
  ...JUNGLE, storm: true, air: [4200, 17000],
  skyTop: 0x0a0f18, skyHorizon: 0x3c4a5c, ground: 0x0a1216, groundLine: 0x7a98a8,
  road: 0x2b3038, mosaic: [0x35588a, 0x5a4a80], slab: 0x333a40, pillar: 0x363c40,
  spill: 0.46, sun: 0xd4def0, smog: { warm: 0x46566c, cold: 0x355a5c },
  keyLight: 1.8, ambient: 1.9, ambientTop: 0xa4b6d4, ambientGround: 0x40625a, haze: 0x2a3644,
};
