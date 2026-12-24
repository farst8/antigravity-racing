import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.4, y: 6, z: 32.6, radius: 3.6 },
  { x: 8.4, y: 6, z: 32.6, radius: 3.6 },
];

/** Rojo vivo con los paños interiores en rosa. */
const PAINT: Paint = { hull: 0xc91f2f, hullDeep: 0x7d0f1c, hullLight: 0xe98390, accent: 0xf4b01e };
const GLASS = 0xa58878;

/**
 * Guacamaya: ave de combate. Fuselaje corto de pico chato, dos alas grandes que suben y se quiebran hacia atrás, y sobre los
 * dos bloques de motor, dos aletas rectas y otro par de alas pequeñas a modo de cola.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark, white } = PALETTE;
  const warm = shade(hull, 1.12), blood = shade(hull, 0.72), night = shade(hullDeep, 0.66);

  // Fuselaje: pico rosa y cuerpo rojo.
  const body = [
    [v(0, 2.2, -39), v(1.8, 2, -39), v(3, 0.6, -38.6), v(2.4, -1.4, -38), v(0, -1.6, -38)],
    [v(0, 5.4, -27), v(3.2, 5, -27), v(5.4, 1.6, -26), v(4.4, -2.4, -26), v(0, -2.8, -26)],
    [v(0, 8, -16), v(4.4, 7.4, -16), v(7, 2.4, -15), v(6, -3, -15), v(0, -3.4, -15)],
    [v(0, 9.4, -4), v(5, 8.6, -4), v(8, 3, -4), v(7, -3.4, -4), v(0, -3.8, -4)],
    [v(0, 9, 12), v(5, 8, 12), v(8, 3, 12), v(7, -3, 12), v(0, -3.4, 12)],
    [v(0, 7, 28), v(3.6, 6.2, 28), v(5, 3, 28), v(4.4, -1.4, 28), v(0, -1.8, 28)],
  ];
  skin(b, body, (i, k) => (k === 3 ? hullDark : i === 0 ? (k === 0 ? hullLight : k === 1 ? shade(hullLight, 0.92) : blood) : i === 1 && k < 2 ? (k ? shade(hullLight, 0.8) : hullLight) : k === 2 ? hullDeep : k === 0 ? hull : i === 2 ? blood : hull));
  b.both(...([body[0][0], body[0][1], body[0][3], body[0][4]] as Panel), shade(hullLight, 0.66));
  b.both(body[0][1], body[0][2], body[0][3], body[0][3], shade(hullLight, 0.6));
  b.both(...([body[5][0], body[5][1], body[5][3], body[5][4]] as Panel), hullDark);
  const beak: Panel = [v(-1.8, 2.1, -39), v(1.8, 2.1, -39), v(3.2, 5.1, -27), v(-3.2, 5.1, -27)];
  patch(b, beak, [0.2, 0.08, 0.8, 0.94], shade(hullLight, 0.84), 0.2, true);
  // Quilla en cuña con un triángulo amarillo a cada lado.
  b.both(v(4.6, 1, -28), v(9.4, -1.6, -13), v(7, 3.4, -13), v(5.2, 2.2, -26), hullDeep);
  b.both(v(4.6, 1, -28), v(9.4, -1.6, -13), v(6, -3, -14), v(4.2, -2.2, -27), night);
  const barb = [v(5.7, 2.5, -25), v(8.5, 0.6, -14.8), v(7.6, 3.2, -14.8)];
  for (let i = 0; i < 3; i++) b.beam(barb[i], barb[(i + 1) % 3], 0.44, 0.44, accent);

  // Cabina: parabrisas en pico con marco gris y dos cristales planos.
  const [c0, c1, c2, c3] = [v(1.7, 5.4, -28), v(3, 11, -16), v(3.4, 13, -4), v(3, 12.4, 0)], [s1, s2] = [v(4.7, 7.4, -17), v(5.2, 8.8, -4)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.4, p.z);
  b.both(mid(c0), c0, c1, mid(c1), GLASS);
  b.both(c0, s1, c1, c1, shade(GLASS, 0.82));
  b.both(mid(c1), c1, c2, mid(c2), shade(GLASS, 0.86));
  b.both(c1, s1, s2, c2, shade(GLASS, 0.7));
  b.both(between(mid(c0), mid(c1), 0.3), between(c0, c1, 0.4), between(c0, c1, 0.86), between(mid(c0), mid(c1), 0.8), shade(GLASS, 1.26));
  b.both(between(mid(c1), mid(c2), 0.2), between(c1, c2, 0.24), between(c1, c2, 0.5), between(mid(c1), mid(c2), 0.56), shade(GLASS, 1.2));
  frame(b, [mid(c0), c0, s1, s2], 0.9, metalDark);
  frame(b, [mid(c1), c1, s1], 0.8, 0x3c3f49);
  frame(b, [c0, c1, c2], 0.4, metal);
  b.both(v(0, 5.3, -31), v(2, 4.7, -31), c0, mid(c0), 0x4c505c);
  // Nuca: joroba roja con una pluma en relieve.
  b.both(mid(c2), c2, c3, mid(c3), hullDeep);
  b.both(mid(c3), c3, v(2.6, 11, 12), v(0, 11.4, 12), warm);
  b.both(c3, v(5.4, 8.8, 0), v(5, 8, 13), v(2.6, 11, 12), hull);
  b.both(v(0, 11.4, 12), v(2.6, 11, 12), v(5, 8, 13), v(0, 7.6, 16), blood);
  b.both(v(0, 14, 1), v(1.1, 13, 1.4), v(0.6, 12, 9), v(0, 12.4, 9.6), hullLight);

  // Hombreras: cajas alargadas junto a la cabina, con rejilla.
  b.both(v(5.4, 8.6, -14), v(8.6, 6.2, -13), v(9.4, 6.6, 2), v(5.6, 9.6, 2), hull);
  b.both(v(8.6, 6.2, -13), v(9, 0.6, -12), v(9.8, 0.6, 2), v(9.4, 6.6, 2), blood);
  b.both(v(5.4, 8.6, -14), v(8.6, 6.2, -13), v(9, 0.6, -12), v(5.6, 1, -14), dark);
  const crate: Panel = [v(8.6, 6.2, -13), v(9.4, 6.6, 2), v(9.8, 0.6, 2), v(9, 0.6, -12)];
  for (let i = 0; i < 6; i++) patch(b, crate, [0.12 + i * 0.07, 0.14, 0.155 + i * 0.07, 0.52], dark, 0.2);

  // Alas delanteras: el paño de dentro sube hasta el quiebro y el de fuera cae hacia atrás como una pluma.
  const [root, elbow, corner, tip, notch, heel, rump] = [v(8.6, 1.4, -13), v(20, 5.4, -16), v(32, 11.8, -10), v(33.4, 14.6, 16), v(22.4, 8.4, 5), v(24.6, 10, 16.4), v(12, 3.4, 12)];
  const span = (p: Vec3, q: Vec3, t: number, up = 0): Vec3 => { const m = between(p, q, t); return v(m.x, m.y + up, m.z); };
  b.plate([root, elbow, notch, rump], 2, hull, hullDeep, night);
  b.plate([elbow, corner, tip, notch], 2, hull, hullDeep, night);
  b.plate([notch, span(notch, tip, 0.98), tip, heel], 1.6, hullLight, blood, night);
  // Paños rosas en la mitad trasera, con su costura, y canto de ataque más claro.
  const inner: Panel = [span(root, rump, 0.5, 0.2), span(elbow, notch, 0.5, 0.2), span(elbow, notch, 0.97, 0.2), span(root, rump, 0.97, 0.2)];
  b.both(...inner, hullLight);
  seam(b, inner, [0.06, 0.12, 0.94, 0.9], 0.3, shade(hullLight, 0.7));
  const outer: Panel = [span(elbow, notch, 0.6, 0.2), span(corner, tip, 0.42, 0.2), span(corner, tip, 0.96, 0.2), v(notch.x, notch.y + 0.2, notch.z - 0.3)];
  b.both(...outer, hullLight);
  seam(b, outer, [0.06, 0.1, 0.9, 0.86], 0.3, shade(hullLight, 0.7));
  frame(b, [root, elbow, corner].map((p) => v(p.x, p.y - 0.2, p.z)), 0.8, warm);
  frame(b, [corner, tip], 0.8, warm);
  b.lamp(33.2, 15, 14.8, 0.7, 0.7, 1.4, 0xff3a2a);

  // Bloques de motor: rampa negra delante, caja roja y dorsal en el costado.
  const pod = [
    [v(5.2, 6, -4), v(10.6, 5.4, -4), v(11, 2, -4), v(5, 1, -4)],
    [v(5, 13.6, 9), v(10.8, 13, 9), v(12, 6, 8), v(5, 1, 8)],
    [v(4.8, 14, 24), v(10.6, 13.4, 24), v(12, 6.4, 24), v(5, 1.4, 24)],
    [v(5, 11.4, 31), v(10, 10.8, 31), v(11, 6, 31), v(5.4, 2.4, 31)],
  ];
  skin(b, pod, (i, k) => (i === 0 ? (k === 0 ? 0x23262f : k === 1 ? hullDeep : night) : k === 0 ? (i === 1 ? hull : blood) : k === 1 ? (i === 2 ? hullDeep : blood) : night));
  for (let i = 0; i < 3; i++) b.both(pod[i][0], pod[i + 1][0], pod[i + 1][3], pod[i][3], hullDeep);
  b.both(...(pod[3] as unknown as Panel), hullDark);
  const ramp: Panel = [pod[0][0], pod[0][1], pod[1][1], pod[1][0]];
  patch(b, ramp, [0.1, 0.06, 0.62, 0.94], 0x3a3f4a, 0.16);
  patch(b, ramp, [0.66, 0.06, 0.94, 0.94], 0x565a4c, 0.16);
  const deck: Panel = [pod[1][0], pod[2][0], pod[2][1], pod[1][1]], wall: Panel = [pod[1][1], pod[2][1], pod[2][2], pod[1][2]];
  seam(b, deck, [0.66, 0.16, 0.92, 0.84], 0.28, hullDeep);
  mark(b, '19', wall, [0.52, 0.44], v(0, 0, -1), 1.24, white);

  // Aletas rectas sobre los bloques, encajadas en una ranura.
  patch(b, deck, [0.12, 0.34, 0.6, 0.72], dark, 0.2);
  const [f0, f1, f2, f3] = [v(8.6, 13, 11), v(8.6, 13.2, 18), v(9.8, 23.4, 27), v(9.8, 22.2, 24)];
  for (const [dx, paint] of [[0, hullLight], [-1, hull]] as const) b.both(...([f0, f1, f2, f3].map((p) => v(p.x + dx, p.y, p.z)) as unknown as Panel), paint);
  for (const [p, q, paint] of [[f0, f3, warm], [f3, f2, warm], [f1, f2, blood]] as const) b.both(p, q, v(q.x - 1, q.y, q.z), v(p.x - 1, p.y, p.z), paint);
  frame(b, [f0, f3, f2], 0.6, hull);

  // Alas de cola, pequeñas y levantadas.
  const tail: Panel = [v(11.6, 6.6, 9), v(22.4, 12.6, 21), v(22, 12.8, 26.4), v(11.4, 6.4, 23)];
  b.plate(tail, 1.4, hull, hullDeep, night);
  patch(b, tail, [0.2, 0.2, 0.92, 0.84], hullLight, 0.2);
  seam(b, tail, [0.28, 0.32, 0.84, 0.74], 0.26, shade(hullLight, 0.7));
  b.lamp(22.2, 13.2, 25, 0.6, 0.6, 1.2, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const GUACAMAYA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
