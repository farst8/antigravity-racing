import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Crescent, Panel } from './parts';
import { between, crescent, frame, mark, onCrescent, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.6, y: 6.4, z: 27, radius: 3.7 },
  { x: 4.6, y: 6.4, z: 27, radius: 3.7 },
];

/** Bloque rosa sobre base granate y hojas de acero. */
const PAINT: Paint = { hull: 0xc4507e, hullDeep: 0x9c1f28, hullLight: 0xe2e8f2, accent: 0xe0474c };

/** Las dos hoces: medias lunas de acero, tan largas como la nave, con el filo hacia fuera y más bajo que el lomo. */
const SICKLE: Crescent = { center: v(-3, 9.4, 1), radius: 36.6, stretch: 1.14, width: 9.4, thick: 3.4, sweep: 1.1, tilt: -0.24 };

/** Módulo de cristal: un cubo de cantos matados. */
const cube = (front: number, back: number, y: number): Section[] => {
  const ring = (w: number, h: number): Section['outline'] => [[0, y + h], [w - 1, y + h], [w, y + h - 1], [w, y - h + 1], [w - 1, y - h], [0, y - h]];
  return [{ z: front, outline: ring(1.02, 1.02) }, { z: front + 0.1, outline: ring(4.5, 3.8) }, { z: front + 1.3, outline: ring(5.4, 4.7) }, { z: back, outline: ring(5.4, 4.7) }];
};
/** Cristal de cada módulo: babor, centro y estribor. */
const GLASS = [0xd77f74, 0xb9b3c0, 0x74c492] as const;
const RIMS = [0xc4302c, 0x3a58b0, 0xd9a02c] as const;

/**
 * Mantis: un bloque compacto con tres módulos de cristal por cara y dos hoces enormes que lo flanquean de punta a punta,
 * sujetas por una paleta a cada lado.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const soft = shade(hull, 1.16), low = shade(hull, 0.72), night = shade(hullDeep, 0.6);

  // Base granate: el chasis donde van montados los módulos.
  const base = [
    [v(0, 6.4, -14), v(9, 6, -14), v(12, 2.4, -10), v(8.6, -2, -11), v(0, -2.4, -13)],
    [v(0, 7.6, -5), v(9.6, 7.2, -4), v(12.6, 2.8, -2), v(10, -3, -3), v(0, -3.4, -4)],
    [v(0, 7.6, 14), v(8.6, 7, 14), v(11, 2.8, 14), v(8.6, -2.6, 14), v(0, -3, 14)],
    [v(0, 6.6, 19), v(6.4, 6, 19), v(8, 2.8, 19), v(6.4, -1.4, 19), v(0, -1.8, 19)],
  ];
  skin(b, base, (i, k) => (k === 3 ? hullDark : k === 2 ? night : i ? hullDeep : shade(hullDeep, 0.8)));
  b.both(...([base[0][0], base[0][1], base[0][3], base[0][4]] as Panel), night);
  b.both(base[0][1], base[0][2], base[0][3], base[0][3], hullDeep);
  b.both(...([base[3][0], base[3][1], base[3][3], base[3][4]] as Panel), hullDark);

  // Bloque rosa: capó con la toma, tapa plana y costados altos con su dorsal.
  const block = [
    [v(0, 9.4, -9.5), v(5.4, 9.2, -9.5), v(7.4, 7.6, -8.8), v(8.8, 3.6, -8)],
    [v(0, 15.6, -1.4), v(4.6, 15.2, -1.4), v(7, 12.6, -1.8), v(9.8, 2.4, -3)],
    [v(0, 16.4, 3), v(5, 16, 3), v(7.4, 13.4, 2.4), v(10.4, 2, 1)],
    [v(0, 14.8, 15), v(5, 14.4, 15), v(7.2, 12, 14.8), v(9.8, 2.2, 14)],
    [v(0, 11, 19), v(3.8, 10.8, 19), v(5.6, 9, 18.8), v(7.4, 3, 18)],
  ];
  skin(b, block, (i, k) => (i === 0 ? (k === 0 ? hull : low) : i === 3 ? low : k === 0 ? soft : k === 1 ? (i === 1 ? soft : hull) : i === 1 ? low : hull));
  b.both(v(0, 11, 19), v(3.8, 10.8, 19), v(7.4, 3, 18), v(0, 3, 19), hullDark);
  const hood: Panel = [v(-5, 9.5, -9.4), v(5, 9.5, -9.4), v(4.5, 15.5, -1.5), v(-4.5, 15.5, -1.5)];
  patch(b, hood, [0.12, 0.5, 0.88, 0.94], dark, 0.2, true);
  for (let i = 0; i < 4; i++) patch(b, hood, [0.16, 0.55 + i * 0.1, 0.84, 0.59 + i * 0.1], metalDark, 0.34, true);
  const lid: Panel = [v(-5, 16.1, 3), v(5, 16.1, 3), v(5, 14.5, 15), v(-5, 14.5, 15)];
  patch(b, lid, [0.18, 0.2, 0.82, 0.8], shade(hull, 1.3), 0.14, true);
  seam(b, block[2].slice(0, 2).concat([block[3][1], block[3][0]]) as unknown as Panel, [0.02, 0.18, 0.66, 0.82], 0.26, low);
  // Cenefa dorada en el hombro y dorsal en el costado.
  const shoulder: Panel = [block[2][1], block[3][1], block[3][2], block[2][2]], flank: Panel = [block[2][2], block[3][2], block[3][3], block[2][3]];
  patch(b, shoulder, [0, 0.1, 1, 0.98], 0x3b2a1c);
  for (let i = 0; i < 9; i++) patch(b, shoulder, [0.03 + i * 0.108, i % 2 ? 0.18 : 0.52, 0.1 + i * 0.108, i % 2 ? 0.56 : 0.9], i % 3 ? 0xd9a02c : 0xb03028, 0.24);
  mark(b, '91', flank, [0.48, 0.34], v(0, 0, -1), 1.42, dark);
  for (let i = 0; i < 4; i++) patch(b, flank, [0.1 + i * 0.22, 0.88, 0.2 + i * 0.22, 1], low, 0.16);
  b.lamp(4.6, 14.9, 15.4, 0.7, 0.7, 0.6, 0xff3a2a);

  // Los tres módulos, con el del centro adelantado; por dentro se adivinan los asientos.
  GLASS.forEach((glass, i) => {
    const x = (i - 1) * 11, front = i === 1 ? -28.4 : -20, back = i === 1 ? -13 : -8.4, y = 4.8;
    b.loftAt(x, cube(front, back, y), (seg, strip) => (strip === 4 || (seg === 2 && strip === 3) ? RIMS[i] : seg === 1 ? shade(glass, 1.28) : seg === 0 ? glass : strip === 0 ? shade(glass, 1.2) : strip === 1 ? shade(glass, 1.4) : shade(glass, 0.86)));
    b.box(x, y, front, 1.8, 1.8, 0.3, glass);
    const face: Panel = [v(x - 4.4, y - 3.7, front), v(x + 4.4, y - 3.7, front), v(x + 4.4, y + 3.7, front), v(x - 4.4, y + 3.7, front)];
    const paint = (area: readonly [number, number, number, number], color: number): void => {
      const [u0, w0, u1, w1] = area, p = (u: number, w: number): Vec3 => { const q = onPanel(face, u, w); return v(q.x, q.y, front - 0.24); };
      b.quad(p(u0, w0), p(u1, w0), p(u1, w1), p(u0, w1), color);
    };
    paint([0, 0, 1, 0.14], RIMS[i]);
    for (let k = 0; k < 6; k++) paint([0.04 + k * 0.165, 0.03, 0.1 + k * 0.165, 0.11], k % 2 ? hullLight : dark);
    paint([0.34, 0.3, 0.72, 0.78], shade(glass, 0.66));
    for (let k = 0; k < 4; k++) paint([0.38, 0.36 + k * 0.1, 0.68, 0.4 + k * 0.1], shade(glass, 0.94));
    const roof: Panel = [v(x - 4.4, y + 4.7, front + 1.3), v(x + 4.4, y + 4.7, front + 1.3), v(x + 4.4, y + 4.7, back), v(x - 4.4, y + 4.7, back)];
    patch(b, roof, [0.06, 0.1, 0.42, 0.34], shade(glass, 1.6), 0.16, true);
    patch(b, roof, [0.2, 0.52, 0.8, 0.86], shade(glass, 0.72), 0.16, true);
  });

  // Hoces: cara de arriba clara, filo pulido y la junta negra que las cruza.
  crescent(b, SICKLE, 12, hullLight, (i) => (i === 5 || i === 6 ? hullLight : shade(hullLight, i % 2 ? 0.9 : 0.96)), metalDark);
  const line = (out: number, lift: number): Vec3 => onCrescent(SICKLE, 0.02, out, lift);
  b.both(line(0.02, 0.3), line(0.3, 1.9), v(line(0.3, 1.9).x, line(0.3, 1.9).y, 2.8), v(line(0.02, 0.3).x, line(0.02, 0.3).y, 2.8), dark);
  b.both(line(0.3, 1.9), line(1, 1.3), v(line(1, 1.3).x, line(1, 1.3).y, 2.8), v(line(0.3, 1.9).x, line(0.3, 1.9).y, 2.8), dark);

  // Paletas de unión: hexágonos rojos con ranuras en los cantos.
  const near = onCrescent(SICKLE, 0, 0.86), y1 = near.y + 0.5;
  const arm: Vec3[] = [v(9, 5.4, -5), v(13, 5.2, -9), v(near.x - 4, y1 + 1.4, -8), v(near.x + 1.4, y1, -3.4), v(near.x + 1.4, y1, 6.4), v(near.x - 4, y1 + 1.4, 11), v(13, 5.2, 12), v(9, 5.4, 8)];
  const drop = (p: Vec3): Vec3 => v(p.x, p.y - 1.9, p.z);
  b.both(arm[0], arm[1], arm[6], arm[7], shade(accent, 0.8));
  b.both(arm[1], arm[2], arm[5], arm[6], accent);
  b.both(arm[2], arm[3], arm[4], arm[5], shade(accent, 1.14));
  for (let i = 0; i < 7; i++) b.both(arm[i], drop(arm[i]), drop(arm[i + 1]), arm[i + 1], hullDeep);
  b.both(drop(arm[7]), drop(arm[6]), drop(arm[1]), drop(arm[0]), night);
  b.both(drop(arm[6]), drop(arm[5]), drop(arm[2]), drop(arm[1]), night);
  b.both(between(arm[0], arm[7], 0.46), between(arm[2], arm[5], 0.49), between(arm[2], arm[5], 0.55), between(arm[0], arm[7], 0.54), dark);
  const paddle: Panel = [arm[1], arm[2], arm[5], arm[6]];
  for (const w of [0.04, 0.88]) for (let i = 0; i < 5; i++) patch(b, paddle, [0.2 + i * 0.15, w, 0.26 + i * 0.15, w + 0.08], night, 0.2);
  frame(b, [arm[0], between(arm[2], arm[5], 0.52)], 0.3, night);

  // Reactores: dos tambores negros moleteados.
  for (const { x, y, z, radius } of NOZZLES) {
    if (x > 0) b.turned(x, y, [[z - 9, radius], [z - 8, radius * 1.3], [z - 5.4, radius * 1.3], [z - 4.8, radius * 1.06], [z - 4, radius * 1.22], [z - 0.8, radius * 1.22], [z, radius], [z - 2.4, radius * 0.8], [z - 2.4, 0.05]], 10,
      (seg, face) => (seg > 5 ? dark : seg === 2 || seg === 3 ? dark : face % 2 ? 0x3a3d47 : 0x24262e));
  }
  return b.finish();
}

export const MANTIS: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
