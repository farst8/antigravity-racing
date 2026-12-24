import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Seis ranuras a lo largo del borde de salida. */
const NOZZLES: readonly Nozzle[] = [
  { x: -18.6, y: 3.4, z: 29, radius: 0.8, wide: 2.7 },
  { x: 18.6, y: 3.4, z: 29, radius: 0.8, wide: 2.7 },
  { x: -11.8, y: 3, z: 28, radius: 1, wide: 2.8 },
  { x: 11.8, y: 3, z: 28, radius: 1, wide: 2.8 },
  { x: -5, y: 2.8, z: 27, radius: 1.2, wide: 2.8 },
  { x: 5, y: 2.8, z: 27, radius: 1.2, wide: 2.8 },
];

/** Costilla del ala: posición a lo ancho, borde de ataque y de salida, y alturas. */
interface Rib { readonly x: number; readonly front: number; readonly back: number; readonly mid: number; readonly top: number; readonly low: number }

const RIBS: readonly Rib[] = [
  { x: 0, front: -35, back: 25.5, mid: 2.4, top: 8.6, low: -3 },
  { x: 4, front: -33.5, back: 25.5, mid: 2.4, top: 7.8, low: -2.9 },
  { x: 8.4, front: -25, back: 26.5, mid: 2.6, top: 6.6, low: -2.2 },
  { x: 14, front: -14, back: 27.5, mid: 3, top: 6, low: -0.6 },
  { x: 18, front: -7, back: 28.2, mid: 3.4, top: 6, low: 0.7 },
  { x: 20.4, front: -3, back: 28.5, mid: 3.6, top: 6, low: 1.4 },
  { x: 25, front: 6, back: 31, mid: 5.4, top: 7.2, low: 4 },
  { x: 29, front: 17, back: 35, mid: 8.6, top: 9.6, low: 7.8 },
  { x: 31, front: 28, back: 39, mid: 12, top: 12.5, low: 11.6 },
];
/** Perfil del ala: fracción de cuerda y de espesor. */
const PROFILE: ReadonlyArray<readonly [number, number]> = [[0, 0], [0.06, 0.45], [0.2, 0.88], [0.42, 1], [0.68, 0.78], [0.9, 0.42], [1, 0.26]];

/**
 * Manta, ala volante: una sola superficie ancha y curva, con cuernos de raya, puntas levantadas, branquias
 * luminosas y seis escapes en ranura. Muy estable y muy plana.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  const skin = (rib: Rib, [chord, thick]: readonly [number, number], upper: boolean): Vec3 =>
    v(rib.x, rib.mid + ((upper ? rib.top : rib.low) - rib.mid) * thick, rib.front + (rib.back - rib.front) * chord);
  const surface = (x: number, chord: number, lift = 0): Vec3 => {
    const i = Math.max(1, RIBS.findIndex((r) => r.x >= x)), a = RIBS[i - 1], c = RIBS[i], t = (x - a.x) / (c.x - a.x);
    const j = Math.max(1, PROFILE.findIndex(([k]) => k >= chord)), p = PROFILE[j - 1], q = PROFILE[j], u = (chord - p[0]) / (q[0] - p[0]);
    const at = (rib: Rib): Vec3 => skin(rib, [chord, p[1] + (q[1] - p[1]) * u], true);
    const out = at(a), other = at(c);
    return v(x, out.y + (other.y - out.y) * t + lift, out.z + (other.z - out.z) * t);
  };
  for (let i = 0; i < RIBS.length - 1; i++) {
    for (let k = 0; k < PROFILE.length - 1; k++) {
      // Lomo claro, una franja a lo largo de cada ala, borde de salida oscuro y puntas de color.
      const paint = k === 0 ? (i > 0 && i < 6 ? hullDark : metalDark) : i === 0 ? (k < 3 ? hullLight : hullDark) : i === 4 ? accent : i === 5 ? hullLight : i === 7 ? accent : k > 3 ? hullDeep : hull;
      b.both(skin(RIBS[i], PROFILE[k], true), skin(RIBS[i], PROFILE[k + 1], true), skin(RIBS[i + 1], PROFILE[k + 1], true), skin(RIBS[i + 1], PROFILE[k], true), paint);
      b.both(skin(RIBS[i], PROFILE[k], false), skin(RIBS[i], PROFILE[k + 1], false), skin(RIBS[i + 1], PROFILE[k + 1], false), skin(RIBS[i + 1], PROFILE[k], false), i > 5 ? hullLight : hullDark);
    }
    const last = PROFILE[PROFILE.length - 1];
    b.both(skin(RIBS[i], last, true), skin(RIBS[i], last, false), skin(RIBS[i + 1], last, false), skin(RIBS[i + 1], last, true), dark);
  }

  // Cuernos: dos aletas que se curvan hacia delante y flanquean la boca.
  const horn: ReadonlyArray<readonly [number, number, number, number]> = [[6, 2.6, -26, 2.6], [7.2, 2.4, -34, 2.2], [7, 1.8, -40, 1.6], [5.6, 0.8, -45, 0.6]];
  for (let i = 0; i < horn.length - 1; i++) {
    const [x0, y0, z0, r0] = horn[i], [x1, y1, z1, r1] = horn[i + 1];
    const at = (x: number, y: number, z: number, r: number, k: number): Vec3 => v(x + [0, r * 0.5, 0, -r * 0.5][k], y + [r, 0, -r, 0][k], z);
    for (let k = 0; k < 4; k++) b.both(at(x0, y0, z0, r0, k), at(x1, y1, z1, r1, k), at(x1, y1, z1, r1, (k + 1) % 4), at(x0, y0, z0, r0, (k + 1) % 4), i === 2 ? accent : k === 0 || k === 3 ? hullLight : hull);
  }
  b.boxes(0, 0.6, -33.6, 6.6, 1.6, 2, dark);
  for (let i = 0; i < 4; i++) b.boxes(0.8 + i * 0.8, 0.6, -34.7, 0.25, 1.6, 0.5, metal);
  // Ojos.
  b.glow(surface(4.6, 0.09, 0.25), surface(4.8, 0.15, 0.25), surface(7.4, 0.13, 0.25), surface(7.2, 0.08, 0.25), 0xd9f6ff);

  // Cabina en gota, muy tendida.
  const glass: Section[] = [
    { z: -24, outline: [[0, 6.4], [0.8, 6.3], [1.9, 5.7]] },
    { z: -17, outline: [[0, 9.8], [2, 9.3], [3.7, 7.2]] },
    { z: -10, outline: [[0, 11], [2.3, 10.4], [4.1, 7.9]] },
    { z: -9.2, outline: [[0, 11.4], [2.5, 10.8], [4.4, 8]] },
    { z: -2, outline: [[0, 11.2], [2.2, 10.6], [3.9, 8.1]] },
    { z: 12, outline: [[0, 9.4], [0.9, 9.2], [1.8, 8]] },
  ];
  b.loft(glass, (seg, strip) => (seg === 2 ? hullDark : seg === 4 ? (strip === 0 ? accent : hullDark) : seg === 0 ? cockpitLight : strip === 0 ? cockpit : cockpitDeep));

  // Branquias: cinco cortes por lado con luz dentro.
  for (let i = 0; i < 5; i++) {
    const c0 = 0.36 + i * 0.05, x0 = 8.6 - i * 0.25, x1 = 13.6 - i * 0.7;
    b.both(surface(x0, c0, 0.2), surface(x0, c0 + 0.03, 0.2), surface(x1, c0 + 0.05, 0.2), surface(x1, c0 + 0.02, 0.2), dark);
    b.glow(surface(x0 + 0.4, c0 + 0.012, 0.3), surface(x0 + 0.4, c0 + 0.022, 0.3), surface(x1 - 0.4, c0 + 0.04, 0.3), surface(x1 - 0.4, c0 + 0.03, 0.3), 0x6fe9ff);
  }
  // Filo de luz en la punta y luces de posición.
  b.glow(surface(25.2, 0.03, 0.2), surface(25.2, 0.07, 0.2), surface(30.4, 0.12, 0.2), surface(30.4, 0.04, 0.2), 0xff7a3c);
  b.lamp(31, 12.2, 39, 0.8, 0.8, 0.8, 0xff2a2a);
  b.number('33', surface(12.4, 0.62, 0.35), v(1, 0, 0), v(0, -0.13, 1.25), white);

  // Espina dorsal con aletas y carcasas de las ranuras.
  for (let i = 0; i < 6; i++) b.boxes(0, 9.2 - i * 0.55, 13 + i * 2, 1 + (i % 2), 1.6, 1.1, i % 2 ? metal : metalDark);
  b.greebles([2.2, 6.4], [13, 21], 6.2, 12, 31, [metalDark, metal, hullDark]);
  for (const { x, y, z, radius, wide = 1 } of NOZZLES.filter((n) => n.x > 0)) {
    b.boxes(x, y + radius + 0.55, z - 3, wide * 2 + 1.2, 0.9, 7, metalDark, metal);
    b.boxes(x, y - radius - 0.55, z - 3, wide * 2 + 1.2, 0.9, 7, metalDark);
    b.boxes(x + wide + 0.4, y, z - 3, 0.7, radius * 2, 7, metal);
    b.boxes(x - wide - 0.4, y, z - 3, 0.7, radius * 2, 7, metal);
    b.boxes(x, y, z - 4, wide * 2, radius * 2, 0.6, dark);
    for (const k of [-0.33, 0.33]) b.boxes(x + k * wide * 2, y, z - 2, 0.35, radius * 2, 4, metalDark);
  }
  // Aguijón.
  b.turned(0, 4, [[20, 1.8], [27, 1.4], [28, 1.8], [29, 1.2], [38, 0.7], [48, 0.2]], 8, (seg) => (seg === 1 || seg === 2 ? accent : seg === 4 ? metal : hullDark), false);
  b.lamp(0, 4, 40, 1.2, 1.2, 0.8, 0xff2a2a);
  b.both(v(0.2, 5.4, 20), v(0.2, 5, 27), v(0.2, 11, 33), v(0.2, 11, 29.5), hull);
  return b.finish();
}

/** Violeta de aguas hondas. */
const PAINT: Paint = { hull: 0x8a4fd8, hullDeep: 0x53298f, hullLight: 0xf3e9ff, accent: 0xff7ab8 };

export const MANTA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
