import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, rivets, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -18.4, y: 2.6, z: 37, radius: 4 },
  { x: 18.4, y: 2.6, z: 37, radius: 4 },
];

/** Blanco de porcelana con los motores malva y una cuña roja en el costado. */
const PAINT: Paint = { hull: 0xeef0f4, hullDeep: 0x7d7fc6, hullLight: 0xa3a6e4, accent: 0xd8202a };
const GLASS = { front: 0x8f7f9c, side: 0x8e9094 } as const;

/** Contorno de un motor lateral a esa profundidad: canto de dentro, lomo, costado inclinado y bajos. */
const engine = (z: number, inner: number, outer: number, top: number, bottom: number): Vec3[] => [
  v(inner, top - 4.6, z), v(inner + 1.6, top, z), v(outer - 5.4, top - 0.6, z), v(outer, (top + bottom) / 2 + 0.8, z), v(outer - 3.8, bottom, z), v(inner, bottom, z),
];

/**
 * Armiño: cápsula blanca de morro chato, con un alerón delantero de puntas levantadas pegado a la proa y dos motores malva,
 * grandes y angulosos, a los costados. Cada motor abre delante una boca de láminas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const soft = shade(hull, 0.88), low = shade(hull, 0.7), night = shade(hullDeep, 0.62);

  // Cápsula: cuña baja hasta la cabina y, detrás, cuerpo alto de costados inclinados.
  const body = [
    [v(0, 1.4, -48), v(3.4, 1.2, -48), v(4, 0.2, -48), v(3.4, -1, -48), v(0, -1.1, -48)],
    [v(0, 4.8, -34), v(4.6, 4.6, -34), v(6.4, 1.6, -34), v(5.6, -2, -34), v(0, -2.2, -34)],
    [v(0, 7, -25), v(5.4, 6.6, -25), v(8, 2.6, -25), v(7, -2.8, -25), v(0, -3, -25)],
    [v(0, 14.2, -4), v(5, 13.8, -4), v(10.6, 6.4, -4), v(9.4, -3.8, -4), v(0, -4, -4)],
    [v(0, 15, 6), v(5.8, 14.6, 6), v(11.4, 7, 6), v(10, -4, 6), v(0, -4.2, 6)],
    [v(0, 13.8, 24), v(6.2, 13.4, 24), v(11, 6.8, 24), v(9.6, -3.4, 24), v(0, -3.6, 24)],
    [v(0, 12, 29), v(5.6, 11.6, 29), v(9.4, 6, 29), v(8.4, -2.4, 29), v(0, -2.6, 29)],
  ];
  skin(b, body, (i, k) => (k === 3 ? hullDark : k === 2 ? (i < 2 ? soft : low) : k === 0 ? hull : i === 5 ? soft : hull));
  b.both(...([body[0][0], body[0][1], body[0][3], body[0][4]] as Panel), soft);
  b.both(body[0][1], body[0][2], body[0][3], body[0][3], low);
  b.both(...([body[6][0], body[6][1], body[6][3], body[6][4]] as Panel), hullDark);
  b.both(body[6][1], body[6][2], body[6][3], body[6][3], low);

  // Cabina: parabrisas ancho que envuelve el lomo y se cierra en punta por los costados.
  const [g0, g1, g2] = [v(4.7, 7.6, -24.4), v(4.6, 14.8, -4), v(9.4, 8.9, -4.6)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.3, p.z);
  b.both(mid(g0), g0, g1, mid(g1), GLASS.front);
  b.both(between(mid(g0), mid(g1), 0.45), between(g0, g1, 0.62), between(g0, g1, 0.9), between(mid(g0), mid(g1), 0.72), shade(GLASS.front, 1.3));
  b.both(g0, g2, g1, g1, GLASS.side);
  b.both(between(g0, g2, 0.66), g2, between(g2, g1, 0.5), between(g0, g1, 0.68), shade(GLASS.side, 1.25));
  frame(b, [mid(g0), g0, g2, g1, mid(g1)], 1, 0x1d1c20);
  frame(b, [g0, g1], 0.5, 0x4a4550);
  const cowl: Panel = [v(-5.2, 5.6, -31), v(5.2, 5.6, -31), v(5.6, 6.9, -25.6), v(-5.6, 6.9, -25.6)];
  for (let i = 0; i < 9; i++) {
    b.boxes(i * 0.62 + 0.3, 7.4 - i * 0.02, -25.8, 0.26, 0.26, 0.26, low);
    b.boxes(5.6 + i * 0.5, 7 - i * 0.05, -23.6 + i * 2.3, 0.26, 0.26, 0.26, low);
  }

  // Marcas del morro, escotilla y tomas del costado.
  mark(b, '27', cowl, [0.5, 0.42], v(-1, 0, 0), 0.92, dark, [1]);
  const snout: Panel = [v(-4, 1.4, -47), v(4, 1.4, -47), v(4.6, 4.7, -34), v(-4.6, 4.7, -34)];
  for (const area of [[0.26, 0.3, 0.74, 0.31], [0.26, 0.69, 0.74, 0.7], [0.26, 0.3, 0.275, 0.7], [0.725, 0.3, 0.74, 0.7]] as const) patch(b, snout, area, metal, 0.24, true);
  const chin: Panel = [body[1][1], body[2][1], body[2][2], body[1][2]];
  for (let i = 0; i < 6; i++) patch(b, chin, [0.42 + i * 0.075, 0.3, 0.45 + i * 0.075, 0.72], hullDark, 0.18);
  const flank: Panel = [body[4][1], body[5][1], body[5][2], body[4][2]];
  mark(b, 'ERMINE', flank, [0.4, 0.5], v(0, 0, -1), 0.82, accent);
  const vent = onPanel(flank, 0.9, 0.46, 0.2);
  for (let i = 0; i < 4; i++) patch(b, flank, [0.84 + (i % 2) * 0.06, 0.32 + Math.floor(i / 2) * 0.14, 0.89 + (i % 2) * 0.06, 0.44 + Math.floor(i / 2) * 0.14], metalDark, 0.2);
  b.lamp(vent.x, vent.y - 1.4, vent.z + 1.6, 0.5, 0.5, 0.9, 0xff3a2a);
  seam(b, [v(0.4, 14.4, -1), v(4.8, 14, -1), v(5.4, 14.6, 5), v(0.4, 14.9, 5)], [0.05, 0.1, 0.95, 0.9], 0.24, soft);
  frame(b, [body[4][0], body[4][1], body[4][2]].map((p) => v(p.x, p.y + 0.04, p.z)), 0.26, low);

  // Cuña roja: nace en la proa y se abre bajo la boca del motor.
  const at = (p: Vec3, q: Vec3, t: number, out: number): Vec3 => { const m = between(p, q, t); return v(m.x + out, m.y, m.z); };
  b.both(at(body[1][3], body[2][3], 0.3, 0.3), at(body[2][2], body[2][3], 0.35, 0.4), at(body[3][2], body[3][3], 0.05, 0.4), at(body[3][3], body[3][2], 0, 0.4), accent);

  // Tobera central: cajón gris con ranuras.
  const box = [v(5.4, 14.6, 20), v(6, 12.6, 38), v(6.2, 4.6, 38), v(5.6, 4, 22)];
  b.both(mid(box[0]), box[0], box[1], mid(box[1]), metalDark);
  b.both(box[0], box[1], box[2], box[3], shade(metal, 0.78));
  b.both(mid(box[1]), box[1], box[2], v(0, 4.6, 38), hullDark);
  b.both(mid(box[2]), box[2], box[3], v(0, 4, 22), hullDark);
  const lid: Panel = [v(-5.4, 14.7, 20), v(5.4, 14.7, 20), v(6, 12.7, 38), v(-6, 12.7, 38)];
  for (let i = 0; i < 8; i++) patch(b, lid, [0.12 + i * 0.1, 0.36, 0.17 + i * 0.1, 0.86], dark, 0.34, true);
  frame(b, [mid(box[0]), box[0], box[1], mid(box[1])], 0.6, metal);
  for (let i = 0; i < 4; i++) b.boxes(0, 6 + i * 1.8, 38.2, 10, 0.8, 0.6, dark);
  b.lamp(0, 5.2, 38.5, 7, 0.5, 0.5, 0xff3a2a);

  // Motores: bloque anguloso que se abre hacia fuera, con la boca inclinada y labio malva.
  const pods = [engine(-12, 11, 21, 6.4, -4.4), engine(-9, 10.6, 24.2, 8.6, -5), engine(8, 10.8, 26.4, 10, -4.8), engine(24, 10.8, 25.4, 9.8, -3.8), engine(35, 11, 22.6, 6.6, -2)];
  skin(b, pods, (i, k) => (k === 0 ? night : k === 1 ? (i === 3 ? hullDeep : hullLight) : k === 2 ? (i === 0 ? hullDeep : i === 1 ? hullLight : hullDeep) : k === 3 ? night : hullDark));
  const mouth: Panel = [pods[0][0], pods[0][3], pods[0][4], pods[0][5]];
  b.both(pods[0][0], pods[0][1], pods[0][2], pods[0][3], hullDeep);
  b.both(...mouth, hullDeep);
  const slats: Panel = [v(12, 5.2, -13), v(19, 4.8, -13), v(18.4, -3.6, -13), v(12, -3.6, -13)];
  b.both(...slats, dark);
  frame(b, [...slats, slats[0]], 0.9, hullLight);
  for (let i = 0; i < 5; i++) {
    const [p, q] = [between(slats[0], slats[3], 0.12 + i * 0.18), between(slats[1], slats[2], 0.12 + i * 0.18)];
    b.both(p, q, v(q.x, q.y - 0.9, q.z - 0.9), v(p.x, p.y - 0.9, p.z - 0.9), i % 2 ? hullDark : metalDark);
  }
  const roof: Panel = [pods[1][1], pods[3][1], pods[3][2], pods[1][2]], slope: Panel = [pods[1][2], pods[3][2], pods[3][3], pods[1][3]];
  seam(b, [pods[3][1], pods[4][1], pods[4][2], pods[3][2]], [0.16, 0.14, 0.84, 0.86], 0.3, hullLight);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) patch(b, roof, [0.5 + i * 0.05 + r * 0.05, 0.18 + r * 0.19, 0.53 + i * 0.05 + r * 0.05, 0.28 + r * 0.19], night, 0.2);
  mark(b, '27', [pods[1][2], pods[2][2], pods[2][3], pods[1][3]], [0.56, 0.52], v(0, 0, -1), 1.5, dark);
  rivets(b, slope, 9, 0, 0.05, hullLight, 0.5);
  b.both(...([pods[4][0], pods[4][1], pods[4][2], pods[4][3]] as Panel), night);
  b.both(pods[4][0], pods[4][3], pods[4][4], pods[4][5], hullDark);

  // Alerón de proa: raíz malva plana y punta blanca doblada hacia arriba.
  const wing = { front: [v(3.2, 0.5, -47.4), v(9.6, -0.2, -44), v(20.4, 6.6, -37.4)], back: [v(5.6, 0.7, -35), v(10.4, 0, -33), v(21.4, 7.4, -30.6)] };
  for (const [i, top] of [hullLight, hull].entries()) {
    const [f0, f1, r0, r1] = [wing.front[i], wing.front[i + 1], wing.back[i], wing.back[i + 1]], drop = (p: Vec3): Vec3 => v(p.x + 0.2, p.y - 1.3, p.z + 0.2);
    b.both(f0, f1, r1, r0, top);
    b.both(drop(f0), drop(r0), drop(r1), drop(f1), i ? low : night);
    b.both(f0, drop(f0), drop(f1), f1, i ? hull : hullDeep);
    b.both(r0, r1, drop(r1), drop(r0), i ? low : night);
    if (i) b.both(f1, drop(f1), drop(r1), r1, metal);
  }
  const tip: Panel = [wing.front[1], wing.front[2], wing.back[2], wing.back[1]];
  seam(b, tip, [0.06, 0.08, 0.5, 0.92], 0.24, metal);
  seam(b, tip, [0.5, 0.08, 0.96, 0.56], 0.24, metal);
  b.lamp(21.2, 7.2, -34, 0.5, 0.6, 2, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const ARMINO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
