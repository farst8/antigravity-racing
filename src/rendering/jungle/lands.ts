import type { JungleLand, Stand } from './land';
import type { StoneTone } from './masonry';

/** Piedra del templo, caliente aún del sol, y la de la presa, lavada por la lluvia. */
const SUNSET_STONE: StoneTone = { stone: 0xa88a66, dark: 0x5c4a3a, moss: 0x4c5426, glow: 0xffa23c };
const STORM_STONE: StoneTone = { stone: 0xa8b4be, dark: 0x5c6872, moss: 0x47705c, glow: 0x8fe0ff };

/** Lo que hay en cualquier selva: de los árboles gigantes a las matas del borde. */
const WOODS: readonly Stand[] = [
  { species: 'giant', spacing: 1500, fill: 0.62, near: 420, far: 5200, scale: [0.72, 1.25] },
  { species: 'broad', spacing: 560, fill: 0.5, near: 130, far: 4300, scale: [0.7, 1.7] },
  { species: 'palm', spacing: 520, fill: 0.34, near: 90, far: 1900, scale: [0.7, 1.35] },
  { species: 'fern', spacing: 300, fill: 0.62, near: 70, far: 1150, scale: [0.7, 1.5] },
  { species: 'bush', spacing: 380, fill: 0.5, near: 80, far: 1700, scale: [0.6, 1.5] },
  { species: 'boulder', spacing: 900, fill: 0.4, near: 160, far: 2600, scale: [0.5, 1.7] },
];
const FROM = { giant: 0, broad: 1, palm: 2, fern: 3, bush: 4, boulder: 5 } as const;
const stand = (species: keyof typeof FROM, change: Partial<Stand> = {}): Stand => ({ ...WOODS[FROM[species]], ...change });

/** Las copas: el suelo que se ve es el techo de la selva, justo por debajo de la calzada, y solo los gigantes asoman por encima. */
export const CANOPY_LAND: JungleLand = {
  seed: 4101, drop: 430, relief: 190, slopes: { from: 700, steep: 0.75, top: 520 },
  soil: { mud: 0x1c2416, moss: 0x26361a, grass: 0x34481e, rock: 0x3c4a24, rockLight: 0x55602e },
  foliage: { shade: 0x1f3818, light: 0x9caa42, other: 0xd08a30, bark: 0x4a3524, barkLight: 0x8a6a48, glow: 0xffc05a, glowOther: 0xff7a4a },
  flora: [
    { species: 'giant', spacing: 1700, fill: 0.5, near: 460, far: 5200, scale: [0.42, 0.8] },
    { species: 'dome', spacing: 430, fill: 0.95, near: 0, far: 5200, scale: [0.72, 1.2] },
    { species: 'bush', spacing: 220, fill: 0.8, near: 40, far: 760, scale: [0.6, 1.25] },
  ],
  stilts: 'wood',
  flights: [[0.02, 0.29], [0.47, 0.7], [0.72, 0.9]],
  litter: { spans: [[0.2, 0.26], [0.63, 0.69]], colors: [0xe0a030, 0xc8602a, 0x9aa83a] },
  fireflies: { count: 0, colors: [] },
  birds: { flocks: 9, color: 0x3a1c1c },
};

/** El relieve a mano, con los escalones del río, está en monuments/waterfalls.ts. */
export const FALLS_LAND: JungleLand = {
  seed: 4202, drop: 250, relief: 170, slopes: { from: 320, steep: 1.1, top: 1300 },
  soil: { mud: 0x26302c, moss: 0x1f3a2c, grass: 0x2f5636, rock: 0x3e4a54, rockLight: 0x6c7c88 },
  foliage: { shade: 0x12302c, light: 0x4a8c5c, other: 0x2f7c8a, bark: 0x3a3a38, barkLight: 0x6e7470, glow: 0x9fe8ff, glowOther: 0xd8f4ff },
  flora: [...WOODS],
  stilts: 'wood',
  flights: [[0.2, 0.36], [0.7, 0.77]],
  litter: { spans: [[0.03, 0.08], [0.8, 0.86]], colors: [0x5f9c5a, 0x3f7c6a, 0x9ab86a] },
  fireflies: { count: 600, colors: [0xbfeaff, 0x8fd0ff] },
  birds: { flocks: 4, color: 0x8fb4c4 },
};

export const ROOT_LAND: JungleLand = {
  seed: 4303, drop: 280, relief: 200, slopes: { from: 420, steep: 0.9, top: 700 },
  soil: { mud: 0x1c2630, moss: 0x1a3438, grass: 0x24504c, rock: 0x34344c, rockLight: 0x5a5a7c },
  foliage: { shade: 0x122c34, light: 0x2f8a78, other: 0x6a4ca8, bark: 0x3a3040, barkLight: 0x7a6a86, glow: 0x4dffd2, glowOther: 0xc07aff },
  flora: [stand('giant', { fill: 0.4 }), stand('broad'), { species: 'mushroom', spacing: 620, fill: 0.34, near: 80, far: 2200, scale: [0.7, 1.9] }, stand('palm', { fill: 0.16 }), stand('fern'), stand('bush', { fill: 0.4 }), stand('boulder', { fill: 0.25 })],
  stilts: 'wood',
  litter: { spans: [[0.02, 0.055], [0.87, 0.93]], colors: [0x4dc8b0, 0x8a5ad0, 0x3f8c7a] },
  fireflies: { count: 1500, colors: [0x4dffd2, 0xc07aff, 0x9affc0] },
  birds: { flocks: 3, color: 0x4dc8b0 },
};

export const TEMPLE_LAND: JungleLand = {
  seed: 4404, drop: 230, relief: 130, slopes: { from: 460, steep: 0.8, top: 620 },
  soil: { mud: 0x33281e, moss: 0x343a1e, grass: 0x4a4c22, rock: 0x5a4a3c, rockLight: 0x8a7458 },
  foliage: { shade: 0x222c18, light: 0x74782e, other: 0xa8502a, bark: 0x4a3426, barkLight: 0x86664a, glow: 0xffa23c, glowOther: 0xff5a3c },
  flora: [stand('giant', { fill: 0.45, near: 620 }), stand('broad'), stand('palm', { fill: 0.55 }), stand('fern'), stand('bush'), stand('boulder')],
  stilts: 'stone', ruins: SUNSET_STONE,
  litter: { spans: [[0.74, 0.8], [0.955, 0.995]], colors: [0xd07a2c, 0xa8482a, 0x8c8a3a] },
  fireflies: { count: 520, colors: [0xffb04a, 0xffd88a] },
  birds: { flocks: 6, color: 0x2c1614 },
};

export const HOLLOW_LAND: JungleLand = {
  seed: 4505, drop: 210, relief: 150, slopes: { from: 260, steep: 1, top: 900 },
  soil: { mud: 0x1e2618, moss: 0x20361c, grass: 0x335222, rock: 0x323a2c, rockLight: 0x565f44 },
  foliage: { shade: 0x122a16, light: 0x4c8a34, other: 0x2f6e5a, bark: 0x33291e, barkLight: 0x6c5a42, glow: 0xc6ff4d, glowOther: 0x4dffb0 },
  flora: [stand('giant', { spacing: 1150, fill: 0.85, near: 260 }), stand('broad', { fill: 0.42 }), { species: 'mushroom', spacing: 470, fill: 0.42, near: 70, far: 2100, scale: [0.6, 2.1] }, stand('fern', { fill: 0.85 }), stand('bush'), stand('boulder', { fill: 0.3 })],
  stilts: 'wood',
  litter: { spans: [[0.32, 0.4], [0.45, 0.52], [0.83, 0.9]], colors: [0x8aa83a, 0x6a7c2c, 0xb08a3a] },
  fireflies: { count: 2600, colors: [0xc6ff4d, 0xe8ff9a, 0x7dffb0] },
  birds: { flocks: 0, color: 0 },
};

export const FLUME_LAND: JungleLand = {
  seed: 4606, drop: 260, relief: 190, slopes: { from: 300, steep: 1.25, top: 1500 },
  soil: { mud: 0x2a2f34, moss: 0x24383a, grass: 0x345048, rock: 0x434c5a, rockLight: 0x6e7a8c },
  foliage: { shade: 0x162c2c, light: 0x4a7a62, other: 0x4a5c8a, bark: 0x34343a, barkLight: 0x666a72, glow: 0x8fa8ff, glowOther: 0x9fe8ff },
  flora: [stand('giant', { fill: 0.5 }), stand('broad'), stand('palm', { fill: 0.45 }), stand('fern'), stand('bush'), stand('boulder', { fill: 0.6 })],
  stilts: 'stone', ruins: STORM_STONE,
  litter: { spans: [[0.71, 0.77], [0.9, 0.96]], colors: [0x5a8c6a, 0x8a9c5a, 0x4a6c7a] },
  fireflies: { count: 0, colors: [] },
  birds: { flocks: 4, color: 0x9aa8b8 },
};
