import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { grille, slats } from './decals';
import { body, cell, ribs, slab } from './forms';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -13.4, y: -0.4, z: 41.4, radius: 2.6 },
  { x: 13.4, y: -0.4, z: 41.4, radius: 2.6 },
  { x: -7.8, y: -0.4, z: 41.4, radius: 2.4 },
  { x: 7.8, y: -0.4, z: 41.4, radius: 2.4 },
];

/** Blanco de porcelana con los motores violeta y una cuña roja en el costado. */
const PAINT: Paint = { hull: 0xeef0f4, hullDeep: 0x5a48a6, hullLight: 0x7f69ca, accent: 0xd8202a };

/**
 * Armiño: cápsula blanca que nace en una punta roma y crece hasta la popa, con un alerón delantero en flecha pegado al suelo.
 * A los lados, dos carcasas violeta en cuña con el frente de láminas, y debajo de ellas el bloque negro de los motores.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const soft = shade(hull, 0.86), cold = shade(hull, 0.72), coal = 0x23252c;

  const shell = body(b, [
    [-54, [0, -0.5], [2.2, -0.6], [2.4, -1], [2.2, -1.3], [0, -1.3]],
    [-46, [0, 2], [3.2, 1.8], [5, -0.8], [4.8, -1.3], [0, -1.3]],
    [-35.5, [0, 5.3], [4.4, 5.1], [7.4, -0.6], [7.3, -1.1], [0, -1.3]],
    [-30, [0, 6.9], [5.2, 6.7], [8.2, 0.4], [8.5, -1.8], [0, -2]],
    [-12, [0, 11.9], [5.8, 11.6], [10.7, 3], [11.7, -3.9], [0, -4]],
    [2.3, [0, 13], [5, 12.8], [11.6, 5], [11.8, -3.9], [0, -4]],
    [20, [0, 14.1], [4.4, 13.9], [11, 7], [11, -4], [0, -4]],
    [30.4, [0, 12.8], [3.9, 12.5], [10.4, 9], [8, -4], [0, -4]],
    [44, [0, 9.9], [2.9, 9.8], [5.8, 7, -2.4], [5, -4, -3.4], [0, -4, -3.4]],
  ], (i, k) => (k === 3 ? hullDark : k === 2 ? (i < 2 ? soft : i < 5 ? accent : hullDeep) : k === 0 ? (i % 2 ? hull : shade(hull, 0.95)) : i % 2 ? soft : shade(hull, 0.92)), cold, hullDeep);

  // Parabrisas: la plancha del techo y un triángulo que baja por cada costado.
  const roof = cell(shell, 3, 0), [f, r] = [shell[3][1], shell[4][1]], low = v(9.2, 5.8, -13.6), tail = v(8.9, 8.2, -5);
  const lift = (p: Vec3, k = 0.25): Vec3 => v(p.x + k, p.y + k, p.z);
  b.both(v(0, 7.3, -30), v(0, 12.3, -12), lift(r), lift(f), 0x2a3f86);
  b.both(v(0, 9.9, -20.5), v(0, 12.3, -12), lift(r), lift(between(f, r, 0.55)), 0x3a56a6);
  b.both(lift(f), lift(r), lift(tail), lift(low), 0x1c2a62);
  frame(b, [lift(f), lift(low), lift(tail), lift(r)], 0.6, coal);
  frame(b, [lift(f), lift(r)], 0.5, coal);
  b.beam(v(-5.4, 7, -30.2), v(5.4, 7, -30.2), 0.6, 0.6, coal, coal, false);
  b.beam(v(-6, 12.1, -12), v(6, 12.1, -12), 0.7, 0.7, coal, coal, false);
  patch(b, roof, [0.5, 0, 0.54, 1], coal, 0.5);

  // Juntas, trampillas y rótulos del lomo y los flancos.
  mark(b, '27', cell(shell, 1, 0), [0.62, 0], v(-1, 0, 0), 0.92, hullDeep, [1]);
  for (let i = 0; i < 4; i++) patch(b, cell(shell, 2, 1), [0.14 + i * 0.2, 0.2, 0.22 + i * 0.2, 0.7], hullDeep, 0.2);
  for (let i = 0; i < 3; i++) patch(b, cell(shell, 1, 1), [0.3 + i * 0.2, 0.3, 0.4 + i * 0.2, 0.8], hullLight, 0.2);
  seam(b, cell(shell, 4, 0), [0.14, 0.12, 0.88, 0.8], 0.26, cold);
  seam(b, cell(shell, 5, 0), [0.1, 0.12, 0.9, 0.8], 0.26, cold);
  mark(b, 'ERMINE', cell(shell, 5, 1), [0.42, 0.5], v(0, 0, -1), 1.05, hullDeep);
  patch(b, cell(shell, 6, 1), [0.2, 0.3, 0.7, 0.4], accent, 0.2);
  grille(b, cell(shell, 6, 0), [0.2, 0.08, 0.82, 0.7], 6, 3);
  for (const u of [0.2, 0.7]) patch(b, cell(shell, 4, 2), [u, 0.3, u + 0.04, 0.8], 0xffffff, 0.2);

  // Carcasas: frente inclinado con láminas, costado violeta en cuña y bloque negro acanalado debajo.
  const pod = ribs([
    [0, [11.8, -3.9, -11.7], [19.2, -3.9, -7], [19.4, -4, -7], [19.4, -4, -7], [11.8, -4, -11]],
    [0, [11.7, 5, 2.4], [20.5, 4.5, 5], [23.4, -0.6, 6], [25, -3.9, 7], [11.8, -4, 7]],
    [0, [10.7, 8.4, 25], [20.6, 8.4, 25], [22.8, 3.4, 25], [24.9, -3.9, 25], [10.6, -4, 25]],
    [0, [8.6, 9, 33], [20.6, 9, 33], [22.4, 3.4, 33], [24.6, -3.9, 33], [8, -4, 33]],
    [0, [6, 7.4, 41.4], [20.4, 9, 40.6], [22, 3.2, 38.9], [24.3, -3.9, 40.2], [5.4, -4, 40.2]],
  ]);
  skin(b, pod, (i, k) => (k === 3 ? hullDark : k === 2 ? (i ? coal : hullDeep) : k === 1 ? (i ? hullDeep : shade(hullDeep, 0.8)) : i === 0 ? hullDeep : i % 2 ? hullLight : shade(hullLight, 0.92)));
  slats(b, cell(pod, 0, 0), [0.18, 0.16, 0.92, 0.84], 5, false, 0x3c3270);
  for (let i = 1; i < 4; i++) {
    patch(b, cell(pod, i, 2), [0, 0, 1, 0.16], accent, 0.2);
    for (let j = 0; j < 5; j++) patch(b, cell(pod, i, 2), [j / 5 + 0.03, 0.24, j / 5 + 0.11, 0.96], 0x4a4d57, 0.2);
  }
  mark(b, '27', cell(pod, 1, 1), [0.42, 0.5], v(0, 0, -1), 1.35, hull);
  seam(b, cell(pod, 1, 0), [0.1, 0.12, 0.92, 0.88], 0.28, hullDeep);
  seam(b, cell(pod, 2, 0, 4, 1), [0.1, 0.12, 0.92, 0.88], 0.28, hullDeep);
  b.lamp(20.7, 9.3, 38.6, 0.7, 0.6, 1.4, 0xff3a2a);

  // Popa: faldón violeta entre los motores y la placa negra donde asoman las cuatro bocas.
  b.both(pod[4][0], pod[4][1], pod[4][2], v(6, 3.2, 40.4), hullDeep);
  b.both(v(5.4, 3.2, 40.3), pod[4][2], pod[4][3], pod[4][4], coal);
  for (let i = 0; i < 5; i++) b.boxes(0, -2.4 + i * 1.7, 41.4 + i * 0.12, 7.4, 0.8, 0.8, i % 2 ? metalDark : metal);

  // Alerón delantero: arranque violeta que baja del morro y puntas blancas en flecha.
  slab(b, [v(3, -0.9, -52), v(9.2, -2.7, -46), v(10.3, -2.7, -35.2), v(7, -0.9, -35.6)], v(0, -0.6, 0), [hullDeep, dark, hullLight]);
  const tip: Panel = [v(9.2, -2.6, -46.4), v(10.2, -2.6, -35.2), v(21.9, -2.6, -31), v(21.9, -2.6, -38.6)];
  slab(b, tip, v(0, -0.7, 0), [hull, cold, hullLight]);
  patch(b, tip, [0.06, 0.6, 0.94, 0.78], hullDeep, 0.18);
  patch(b, tip, [0.06, 0.84, 0.94, 0.9], hullLight, 0.18);
  b.lamp(21.9, -2.7, -37.6, 0.6, 0.6, 1.4, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ARMINO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
