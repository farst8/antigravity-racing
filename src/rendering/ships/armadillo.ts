import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -7, y: 2.6, z: 46, radius: 3.6 },
  { x: 7, y: 2.6, z: 46, radius: 3.6 },
];

/** Naranja teja, con las líneas en blanco hueso. */
const PAINT: Paint = { hull: 0xe07a34, hullDeep: 0xa84e1c, hullLight: 0xf3a566, accent: 0xf5f0e6 };
const GLASS = { front: 0x3d3b63, side: 0x7472b4 } as const;

/** Casco de almendra visto en planta: profundidad, semiancho y altura del lomo. */
const EGG: ReadonlyArray<readonly [z: number, w: number, top: number]> = [
  [-46, 4.6, 3.2], [-40, 10, 6.2], [-29, 16.6, 9.2], [-27, 17.6, 9.6], [-16, 22.2, 11.4], [-2, 25.6, 12.4], [12, 26, 12.4], [24, 24, 11.2], [35, 18, 9], [43, 12, 6.4],
];
const ring = ([z, w, top]: (typeof EGG)[number]): Vec3[] => [
  v(0, top, z), v(w * 0.4, top * 0.95, z), v(w * 0.78, top * 0.62 + 0.6, z), v(w, 2.4, z), v(w * 0.95, -1.6, z), v(w * 0.68, -3.6, z), v(0, -4, z),
];

/** Lomos en cuña: arranque y su altura, cresta y la suya. */
const HUMPS: ReadonlyArray<readonly [start: number, base: number, crest: number, top: number]> = [[-28, 9.2, -13, 21], [-11, 13, 6, 23.4], [8, 14.4, 21, 22.4], [23, 12.6, 35, 17.6]];

/**
 * Armadillo: casco de almendra, blindado con placas curvas, y cuatro lomos en cuña que se escalonan sobre el espinazo.
 * La cabina envuelve el morro por delante y por los lados del primer lomo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const warm = shade(hull, 1.1), rust = shade(hull, 0.84), low = shade(hullDeep, 0.8);

  const rings = EGG.map(ring);
  skin(b, rings, (i, k) => {
    if (i === 1 && k < 2) return GLASS.front;
    if (i === 3 && k === 1) return GLASS.side;
    if (k > 4) return hullDark;
    if (k === 4) return low;
    if (k === 3) return i > 7 ? hullDeep : rust;
    return i === 0 ? hull : i === 2 ? hull : i > 6 ? (k === 2 ? hullDeep : hull) : k === 1 ? warm : hull;
  });
  // Morro chato con el dorsal; popa tapada.
  const [bow, stern] = [rings[0], rings[rings.length - 1]];
  for (const [r, paint] of [[bow, hullDeep], [stern, hullDark]] as const) {
    b.both(r[0], r[1], r[2], r[6], paint);
    b.both(r[2], r[3], r[4], r[6], paint);
    b.both(r[4], r[5], r[6], r[6], paint);
  }
  mark(b, '30', [v(-4, 3.3, -46), v(4, 3.3, -46), v(6, 6.2, -40), v(-6, 6.2, -40)], [0.5, 0.42], v(-1, 0, 0), 0.92, accent, [1]);

  // Cristales: marco negro, montante blanco y naranja, y el brillo que cruza el parabrisas.
  frame(b, [rings[1][0], rings[1][1], rings[1][2], rings[2][2], rings[2][1], rings[2][0]], 0.7, dark);
  frame(b, [rings[3][1], rings[3][2], rings[4][2], rings[4][1]], 0.7, dark);
  const shield: Panel = [rings[1][0], rings[2][0], rings[2][1], rings[1][1]], side: Panel = [rings[1][1], rings[2][1], rings[2][2], rings[1][2]], porthole: Panel = [rings[3][1], rings[4][1], rings[4][2], rings[3][2]];
  skin(b, [[rings[1][1], rings[1][2]], [rings[2][1], rings[2][2]]].map((r) => r.map((p) => v(p.x, p.y + 0.06, p.z))), () => shade(GLASS.front, 1.4));
  patch(b, shield, [0.1, 0.1, 0.5, 0.86], shade(GLASS.front, 1.35), 0.2);
  patch(b, side, [0.4, 0.14, 0.86, 0.8], shade(GLASS.front, 2), 0.24);
  patch(b, porthole, [0.1, 0.1, 0.5, 0.9], shade(GLASS.side, 1.3), 0.2);
  patch(b, [rings[2][1], rings[3][1], rings[3][2], rings[2][2]], [0, 0.6, 1, 0.98], accent, 0.24);

  // Lomos: frente largo e inclinado con su trampilla, costados en triángulo y caída a pico por detrás.
  for (const [z0, y0, z1, top] of HUMPS) {
    const w = 5.4, back = z1 + 2.6;
    const [a, c, d] = [v(w, y0, z0), v(w, top, z1), v(w + 0.3, 9, back)], mid = (p: Vec3): Vec3 => v(0, p.y, p.z);
    b.both(mid(a), a, c, mid(c), hull);
    b.both(a, d, c, c, hullDeep);
    b.both(a, v(w + 0.3, 9, z0), d, d, hullDeep);
    b.both(mid(c), c, d, mid(d), rust);
    // Canto claro y rebaje del costado.
    frame(b, [a, c], 0.4, hullLight);
    frame(b, [mid(c), c], 0.4, hullLight);
    b.both(v(w + 0.14, y0 + (top - y0) * 0.42, z0 + (z1 - z0) * 0.62), v(w + 0.34, y0 + 1, z1 + 1), v(w + 0.24, y0 + (top - y0) * 0.72, z1 + 0.4), v(w + 0.14, y0 + (top - y0) * 0.7, z0 + (z1 - z0) * 0.86), low);
    const lid: Panel = [v(-w, y0, z0), v(w, y0, z0), v(w, top, z1), v(-w, top, z1)];
    for (const [area, paint] of [[[0.2, 0.62, 0.8, 0.92], low], [[0.23, 0.635, 0.77, 0.905], warm]] as const) patch(b, lid, area, paint, paint === low ? 0.16 : 0.26, true);
    b.lamp(1.6, y0 + (top - y0) * 0.86 + 0.5, z0 + (z1 - z0) * 0.86 - 0.3, 0.8, 0.4, 0.8, 0xff3a2a, false);
    for (const t of [0.04, 0.5]) for (const u of [0.08, 0.92]) patch(b, lid, [u - 0.03, t, u + 0.03, t + 0.03], dark, 0.2, true);
  }

  // Placas del costado: juntas, línea blanca interrumpida, remaches y dorsal.
  for (const i of [4, 5, 6, 7]) {
    frame(b, rings[i].slice(1, 5).map((p) => v(p.x * 1.004, p.y + 0.08, p.z)), 0.34, low);
    if (i > 6) continue;
    const upper: Panel = [rings[i][1], rings[i + 1][1], rings[i + 1][2], rings[i][2]], flank: Panel = [rings[i][2], rings[i + 1][2], rings[i + 1][3], rings[i][3]];
    patch(b, upper, [i === 4 ? 0.02 : 0.1, 0.62, 0.94, 0.96], accent, 0.24);
    seam(b, upper, [0.06, 0.08, 0.94, 0.5], 0.26, rust);
    if (i !== 5) seam(b, flank, [0.36, 0.26, 0.72, 0.8], 0.26, low);
    rivets(b, flank, 5, 0, 0.06, hullLight, 0.5);
  }
  frame(b, rings.slice(2, 9).map((r) => v(r[2].x, r[2].y + 0.1, r[2].z)), 0.3, low);
  mark(b, '30', [rings[5][2], rings[6][2], rings[6][3], rings[5][3]], [0.5, 0.54], v(0, 0, -1), 1.5, accent);
  // Rebaje oscuro en las aletas de popa y toma de aire bajo la cabina.
  const quarter: Panel = [rings[7][2], rings[8][2], rings[8][3], rings[7][3]];
  patch(b, quarter, [0.08, 0.1, 0.9, 0.9], low, 0.16);
  patch(b, quarter, [0.16, 0.2, 0.84, 0.36], hull, 0.26);
  const cheek: Panel = [rings[2][3], rings[4][3], rings[4][4], rings[2][4]];
  for (let i = 0; i < 4; i++) patch(b, cheek, [0.3 + i * 0.14, 0.2, 0.4 + i * 0.14, 0.8], hullDark, 0.3);
  b.lamp(between(stern[2], stern[3], 0.4).x, 4, 43.2, 2.6, 1.2, 0.6, 0xff3a2a);
  for (let i = 0; i < 3; i++) b.boxes(0, 0.4 + i * 1.8, 43.3, 4.6, 0.8, 0.8, metalDark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ARMADILLO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
