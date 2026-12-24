import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -12, y: 3, z: 40, radius: 3.6 },
  { x: 12, y: 3, z: 40, radius: 3.6 },
  { x: 0, y: 23, z: 48, radius: 3.4 },
];

/** Verde esmeralda con el cuerpo dorado. */
const PAINT: Paint = { hull: 0x1c8a34, hullDeep: 0x0f4d1c, hullLight: 0x6fd486, accent: 0xf0a916 };
const GLASS = { front: 0x9a6a74, roof: 0xa886bc, side: 0xc0bcb0 } as const;
const BOLT = 0xc8202a;

/** Caparazón en planta: profundidad, semiancho del borde y altura junto al cuerpo. */
const SHELL: ReadonlyArray<readonly [z: number, w: number, top: number]> = [
  [-34, 9, 1.6], [-26, 17.6, 4.4], [-14, 24, 7], [0, 26.8, 8.6], [14, 26, 8.6], [27, 21.6, 7.4], [37, 14, 5.4],
];

/**
 * Escarabajo: caparazón verde en forma de lente y, encajado en él, un cuerpo dorado con la cabina en pico. A popa, sobre un
 * pilón, un cohete con morro de latón.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const lit = shade(hull, 1.24), dusk = shade(hull, 0.78), gold = shade(accent, 1.08), ochre = shade(accent, 0.74), bronze = shade(accent, 0.46);

  // Caparazón: tapa abombada, canto vertical y panza.
  const shell = SHELL.map(([z, w, top]) => [v(0, top + 1, z), v(w * 0.46, top, z), v(w * 0.86, top * 0.62, z), v(w, 0.8, z), v(w * 0.93, -3, z), v(w * 0.6, -4.4, z), v(0, -4.6, z)]);
  skin(b, shell, (i, k) => (k < 2 ? (i > 3 ? hull : k ? lit : hull) : k === 2 ? (i % 2 ? hull : dusk) : k === 3 ? (i === 2 ? dusk : hullDeep) : hullDark));
  for (const r of [shell[0], shell[6]]) {
    b.both(r[0], r[1], r[2], r[6], hullDeep);
    b.both(r[2], r[3], r[4], r[6], hullDeep);
  }
  // Juntas blancas gastadas, toma de láminas ocres y arcos blancos en la trasera.
  for (const i of [1, 2, 4]) frame(b, shell[i].slice(1, 5).map((p) => v(p.x * 1.004, p.y + 0.08, p.z)), 0.3, i === 1 ? hullLight : hullDeep);
  frame(b, shell.slice(1, 6).map((r) => v(r[3].x + 0.1, r[3].y + 0.1, r[3].z)), 0.3, hullLight);
  const vent: Panel = [shell[3][1], shell[4][1], shell[4][2], shell[3][2]];
  patch(b, vent, [0, 0, 0.34, 1], bronze, 0.2);
  for (let i = 0; i < 4; i++) patch(b, vent, [0.03 + i * 0.08, 0.04, 0.065 + i * 0.08, 0.96], ochre, 0.32);
  for (const [r0, r1] of [[0.66, 0.74], [0.8, 0.94]] as const) for (let i = 3; i < 6; i++) {
    const arc = (row: number, t: number): Vec3 => { const p = between(shell[row][1], shell[row][2], (t - 0.46) / 0.4); return v(p.x, p.y + 0.22, p.z); };
    const from = i === 3 ? 0.4 : 0, start = (t: number): Vec3 => between(arc(i, t), arc(i + 1, t), from);
    b.both(start(r0), arc(i + 1, r0), arc(i + 1, r1), start(r1), white);
  }
  const plate: Panel = [shell[2][1], shell[3][1], shell[3][2], shell[2][2]];
  seam(b, plate, [0.14, 0.2, 0.86, 0.84], 0.3, dusk);
  mark(b, '44', [shell[1][2], shell[2][2], shell[2][3], shell[1][3]], [0.52, 0.56], v(0, 0, -1), 1.3, white);

  // Cuerpo dorado: cuña que nace en la proa y se abre en dos hombros.
  const body = [
    [v(0, 2.4, -46), v(2.4, 2.2, -46), v(3.6, 0.4, -45), v(3, -2, -44)],
    [v(0, 5, -34), v(5, 4.4, -34), v(8.4, 1.6, -33), v(7, -2.8, -33)],
    [v(0, 11, -20), v(6, 10.4, -20), v(11, 3.6, -19), v(9, -3, -19)],
    [v(0, 15.4, -8), v(6.4, 14.8, -8), v(12.4, 6, -7), v(10, -3, -7)],
    [v(0, 16, 8), v(6.6, 15.2, 8), v(13.2, 7.6, 7), v(10.6, 4, 7)],
    [v(0, 12.4, 24), v(5.6, 11.8, 24), v(8.4, 7.6, 24), v(7, 5, 24)],
  ];
  skin(b, body, (i, k) => (k === 0 ? (i > 3 ? ochre : gold) : k === 1 ? (i === 0 ? ochre : i > 3 ? ochre : accent) : ochre));
  b.both(body[0][0], body[0][1], body[0][3], v(0, -2.2, -44), dark);
  b.both(body[0][1], body[0][2], body[0][3], body[0][3], dark);
  b.both(body[5][0], body[5][1], body[5][3], v(0, 5, 24), bronze);
  b.both(v(0, 4, -40), v(3.6, 3.4, -40), v(2.4, 2.3, -46.2), v(0, 2.6, -46.2), 0x23211f);
  const side: Panel = [body[3][1], body[4][1], body[4][2], body[3][2]], roof: Panel = [body[4][0], body[5][0], body[5][1], body[4][1]];
  seam(b, side, [0.06, 0.12, 0.5, 0.9], 0.24, ochre);
  for (let i = 0; i < 5; i++) patch(b, side, [0.84, 0.2 + i * 0.1, 0.92, 0.25 + i * 0.1], ochre, 0.2);
  // Rejilla del lomo: ranuras a lo largo.
  for (let i = 0; i < 5; i++) patch(b, roof, [0.12, 0.1 + i * 0.17, 0.72, 0.18 + i * 0.17], dark, 0.24);
  // Rayo propio: dos quiebros, en rojo sobre fondo negro.
  const bolt = (dx: number, color: number, grow: number, lift: number): void => {
    for (const [a, c, d, e] of [[[0.2, 0.28], [0.3, 0.28], [0.32, 0.58], [0.2, 0.58]], [[0.26, 0.5], [0.4, 0.5], [0.28, 0.92], [0.3, 0.62]]] as const) {
      const at = ([u, w]: readonly [number, number]): Vec3 => { const m = 0.3, p = between(between(side[0], side[1], m + (u - m) * grow + dx), between(side[3], side[2], m + (u - m) * grow + dx), 0.58 + (w - 0.58) * grow); return v(p.x + lift, p.y + lift * 0.5, p.z); };
      b.both(at(a), at(c), at(d), at(e), color);
    }
  };
  bolt(0, dark, 1.24, 0.2);
  bolt(0, BOLT, 0.94, 0.34);

  // Cabina en pico: parabrisas, techo y dos cristales por costado.
  const [g0, g1, g2, g3, s1, s2] = [v(2.6, 4.2, -40), v(4.6, 12.4, -28), v(5, 15.4, -17), v(6.2, 14.6, -9), v(6.6, 6, -29), v(8.8, 8.6, -13)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.4, p.z);
  b.both(mid(g0), g0, g1, mid(g1), GLASS.front);
  b.both(mid(g1), g1, g2, mid(g2), GLASS.roof);
  b.both(mid(g2), g2, g3, mid(g3), gold);
  b.both(g0, s1, g1, g1, shade(GLASS.front, 0.8));
  b.both(g1, s1, s2, g2, GLASS.side);
  b.both(g2, s2, g3, g3, accent);
  b.both(s1, v(7.6, 4, -28), v(10.4, 6, -12), s2, accent);
  b.both(g0, v(4.4, 3.8, -38), v(7.6, 4, -28), s1, ochre);
  b.both(between(mid(g0), mid(g1), 0.3), between(g0, g1, 0.4), between(g0, g1, 0.84), between(mid(g0), mid(g1), 0.8), shade(GLASS.front, 1.3));
  b.both(between(g1, g2, 0.2), between(s1, s2, 0.36), between(s1, s2, 0.62), between(g1, g2, 0.62), shade(GLASS.side, 0.7));
  frame(b, [mid(g0), g0, g1, g2, mid(g2)], 0.7, bronze);
  frame(b, [mid(g1), g1, s1], 0.6, bronze);
  frame(b, [g0, s1, s2, g2], 0.7, 0x2c2620);

  // Cohete sobre su pilón: tubo verde, morro de latón y tres aletas.
  const rocket: ReadonlyArray<readonly [number, number]> = [[20, 1.8], [18.6, 2.6], [22, 4.4], [25, 5], [25.6, 5.1], [27, 5.1], [27.6, 5], [45, 4.6], [47, 3.8]];
  b.turned(0, 23, rocket, 10, (seg, face) => (seg === 0 ? dark : seg === 1 ? gold : seg === 2 ? accent : seg === 4 ? BOLT : face === 0 || face === 9 ? hullLight : face < 3 || face > 6 ? lit : hullDeep), false);
  b.turned(0, 23, [[20, 1.8], [22, 0.05]], 10, () => dark, false);
  b.turned(0, 23, [[47, 3.8], [44, 3.2], [44, 0.05]], 10, () => dark, false);
  const fins: ReadonlyArray<readonly [Vec3, Vec3, Vec3, Vec3]> = [
    [v(0.5, 27, 36), v(0.5, 27, 46), v(0.2, 33.6, 49), v(0.2, 32.8, 46)], [v(0.7, 18.6, 26), v(0.7, 18.6, 44), v(1.4, 6, 38), v(1.4, 6, 27)],
  ];
  for (const f of fins) { b.both(...f, hullDeep); b.both(f[0], f[3], v(0, f[3].y, f[3].z - 0.6), v(0, f[0].y, f[0].z - 0.6), hull); }
  b.both(v(4, 21, 36), v(4, 20.6, 45), v(9.4, 17.4, 48), v(9, 18, 45), hullDeep);
  b.lamp(0, 28, 44, 0.8, 0.6, 1.4, 0xff3a2a);

  // Bloque de cola bajo el cohete y toberas.
  b.both(v(0, 11, 26), v(6, 10, 26), v(13, 6.8, 40), v(0, 7.6, 40), hull);
  b.both(v(6, 10, 26), v(8.6, 6.6, 26), v(15, 4, 40), v(13, 6.8, 40), dusk);
  b.both(v(0, 7.6, 40), v(13, 6.8, 40), v(15, 4, 40), v(0, -2, 38), hullDark);
  for (const { x, y, z, radius } of NOZZLES.slice(0, 2)) b.nozzle(x, y, z, radius * 0.9);
  for (let i = 0; i < 3; i++) b.boxes(0, 1.6 + i * 1.5, 39.6, 9, 0.7, 0.8, metalDark);
  return b.finish();
}

export const ESCARABAJO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
