import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -26, y: 3, z: 47, radius: 3.2 },
  { x: 26, y: 3, z: 47, radius: 3.2 },
  { x: 0, y: 8.6, z: 43, radius: 4.4 },
];

/** Verde botella con galones amarillos. */
const PAINT: Paint = { hull: 0x406f1a, hullDeep: 0x284a11, hullLight: 0x6a9440, accent: 0xf4ae1c };
const GLASS = 0xb08a88;

/** Brazo de sección rectangular con los cantos matados: profundidad, semiancho, techo y suelo. */
type Station = readonly [z: number, w: number, top: number, bottom: number];
const boxRing = (x: number, [z, w, top, bottom]: Station): Vec3[] => [
  v(x - w * 0.62, top, z), v(x + w * 0.62, top, z), v(x + w, top - 1.6, z), v(x + w, bottom + 1, z), v(x + w * 0.7, bottom, z), v(x - w * 0.7, bottom, z), v(x - w, bottom + 1, z), v(x - w, top - 1.6, z), v(x - w * 0.62, top, z),
];

/**
 * Bogavante: cabina inclinada entre dos pinzas cortas y, a los lados, dos brazos largos con la punta por delante. Las cuatro
 * puntas acaban en rejilla negra y llevan doble galón amarillo. Detrás se alza un bloque alto de motores.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark, white } = PALETTE;
  const lit = shade(hull, 1.16), low = shade(hullDeep, 0.72);

  /** Un brazo entero: piel, boca de rejilla y galones. */
  const arm = (x: number, stations: readonly Station[], bands: ReadonlyArray<readonly [number, number]>): void => {
    const rows = stations.map((s) => boxRing(x, s));
    skin(b, rows, (_, k) => [lit, hull, hull, hullDeep, hullDark, hullDeep, hullDeep, hull][k]);
    const [z, w, top, bottom] = stations[0];
    b.both(v(x - w, bottom + 0.4, z), v(x + w, bottom + 0.4, z), v(x + w * 0.62, top, z), v(x - w * 0.62, top, z), hullDeep);
    b.both(v(x - w * 0.74, bottom + 0.9, z - 0.12), v(x + w * 0.74, bottom + 0.9, z - 0.12), v(x + w * 0.56, top - 0.8, z - 0.12), v(x - w * 0.56, top - 0.8, z - 0.12), dark);
    for (let i = 0; i < 4; i++) {
      const y = bottom + 1.3 + (i * (top - bottom - 2.4)) / 4;
      b.both(v(x - w * 0.6, y, z - 0.26), v(x + w * 0.6, y, z - 0.26), v(x + w * 0.6, y + 0.4, z - 0.26), v(x - w * 0.6, y + 0.4, z - 0.26), metalDark);
    }
    for (const [z0, z1] of bands) {
      const at = (depth: number): Vec3[] => {
        const i = Math.max(0, stations.findIndex((_, n) => n < stations.length - 1 && depth <= stations[n + 1][0])), t = (depth - stations[i][0]) / (stations[i + 1][0] - stations[i][0]);
        return rows[i].map((p, k) => { const q = between(p, rows[i + 1][k], t); return v(x + (q.x - x) * 1.035, q.y + (k < 3 || k > 6 ? 0.12 : -0.08), q.z); });
      };
      skin(b, [at(z0), at(z1)], (_, k) => (k === 0 || k === 1 || k === 7 ? accent : shade(accent, 0.8)));
    }
  };

  // Pinzas de proa, que se funden con el casco bajo la cabina.
  arm(6.6, [[-46, 2.7, 3.2, -2.4], [-34, 3.4, 4.6, -3], [-22, 4, 5.8, -3.4]], [[-43.4, -41.2], [-39, -36.8]]);
  const cheek: Panel = [v(9.2, 4.2, -34), v(10, 5, -23), v(10.2, 1, -23), v(9.4, 0.6, -34)];
  for (let i = 0; i < 4; i++) patch(b, cheek, [0.16, 0.06 + i * 0.24, 0.9, 0.16 + i * 0.24], low, 0.7);

  // Casco: faldones en cuña, cabina y lomo plano hasta el bloque trasero.
  const body = [
    [v(3.4, 5.2, -24), v(10.2, 5.4, -24), v(10.8, 1.6, -24), v(8.6, -3.2, -24), v(0, -3.4, -24)],
    [v(5.2, 15.8, -1), v(11.8, 6.6, -1), v(12.6, 2, -1), v(10, -3.6, -1), v(0, -3.8, -1)],
    [v(5.8, 17.2, 14), v(12, 7.4, 14), v(12.8, 2.2, 14), v(10.4, -3.6, 14), v(0, -3.8, 14)],
    [v(7.4, 13, 40), v(9.4, 7, 40), v(9.8, 2, 40), v(8, -2.4, 40), v(0, -2.6, 40)],
  ];
  skin(b, body, (i, k) => (k === 0 ? (i === 0 ? lit : i === 1 ? hull : hullDeep) : k === 1 ? (i ? hullDeep : hull) : k === 2 ? low : hullDark));
  b.both(v(0, 5, -24), body[0][0], body[0][2], v(0, -3.4, -24), low);
  // Rampa oscura delante del cristal.
  b.both(v(0, 0.6, -31), v(3.3, 0.6, -31), v(3.5, 4.6, -24), v(0, 4.6, -24), 0x2e2b28);
  const [g0, g1, g2, g3] = [v(3.5, 5, -24), v(5.2, 16, -1), v(6.6, 10.2, -9), v(6.4, 6.6, -20)], mid = (p: Vec3): Vec3 => v(0, p.y + 0.3, p.z);
  b.both(mid(g0), g0, g1, mid(g1), GLASS);
  b.both(between(mid(g0), mid(g1), 0.5), between(g0, g1, 0.5), between(g0, g1, 0.92), between(mid(g0), mid(g1), 0.92), shade(GLASS, 1.2));
  b.both(between(mid(g0), mid(g1), 0.62), between(v(0, 5, -24), between(g0, g1, 0.62), 0.6), between(v(0, 8, -14), g1, 0.62), between(mid(g0), mid(g1), 0.86), shade(GLASS, 0.72));
  b.both(g0, g3, g2, g1, shade(GLASS, 0.86));
  frame(b, [mid(g0), g0, g3, g2, g1, mid(g1)], 0.7, dark);
  b.both(v(0, 16.3, -1), v(5.2, 15.8, -1), v(5.8, 17.2, 14), v(0, 17.6, 14), hull);
  // Juntas quebradas del lomo, como planchas encajadas.
  const spine: Panel = [v(-5.2, 15.9, -1), v(5.2, 15.9, -1), v(5.8, 17.4, 14), v(-5.8, 17.4, 14)];
  for (const area of [[0, 0.42, 0.34, 0.45], [0.32, 0.42, 0.35, 0.66], [0.34, 0.63, 0.7, 0.66], [0.68, 0.44, 0.71, 0.66], [0.7, 0.44, 1, 0.47]] as const) patch(b, spine, area, low, 0.34, true);
  const skirt: Panel = [body[1][0], body[2][0], body[2][1], body[1][1]];
  seam(b, skirt, [0.1, 0.1, 0.9, 0.92], 0.28, low);

  // Bloque de motores: alto, con rejilla en la tapa y dorsal en el costado.
  const [t0, t1, t2] = [v(6, 23, 18), v(6.6, 21.6, 38), v(7, 9, 42)], [f0, f1, f2] = [v(8.4, 8, 14.6), v(9.6, 7.4, 39), v(8.8, 5, 42)];
  b.both(v(0, 17.4, 13.4), v(5.8, 17, 13.4), t0, v(0, 23.4, 18), lit);
  b.both(v(0, 23.4, 18), t0, t1, v(0, 22, 38), hull);
  b.both(v(5.8, 17, 13.4), f0, t0, t0, hullDeep);
  b.both(t0, t1, f1, f0, hullDeep);
  b.both(v(0, 22, 38), t1, t2, v(0, 9, 42), low);
  b.both(t1, t2, f2, f1, hullDark);
  b.both(v(0, 9, 42), t2, f2, v(0, 0, 41), hullDark);
  const lid: Panel = [v(-6, 23.3, 18), v(6, 23.3, 18), v(6.6, 21.9, 38), v(-6.6, 21.9, 38)];
  for (let i = 0; i < 7; i++) patch(b, lid, [0.18 + i * 0.095, 0.3, 0.225 + i * 0.095, 0.72], dark, 0.36, true);
  frame(b, [v(0, 23.4, 18), t0, t1, v(0, 22, 38)], 0.4, hullLight);
  mark(b, '77', [t0, t1, f1, f0], [0.52, 0.42], v(0, 0, -1), 1.7, white);
  const back: Panel = [v(-6.4, 21.4, 38.2), v(6.4, 21.4, 38.2), v(6.9, 9.4, 41.9), v(-6.9, 9.4, 41.9)];
  patch(b, back, [0.05, 0.06, 0.95, 0.4], hull, 0.16, true);
  for (let i = 0; i < 4; i++) patch(b, back, [0.16, 0.13 + i * 0.065, 0.84, 0.16 + i * 0.065], dark, 0.26, true);
  b.lamp(4.6, 20.4, 38.8, 1.8, 0.8, 0.6, 0xff3a2a);

  // Hombros: planchas que caen hasta los brazos, rematadas por una banda amarilla quebrada.
  const wing = [v(11.6, 6.8, -4), v(9.6, 7.6, 34), v(19.6, 4.6, 34), v(18.4, 4.2, 6)] as const;
  b.both(...wing, hull);
  b.both(...(wing.map((p) => v(p.x, p.y - 4.4, p.z)) as unknown as Panel), hullDark);
  b.both(wing[0], wing[3], v(wing[3].x, -0.2, wing[3].z), v(wing[0].x, 2.4, wing[0].z), hullDeep);
  b.both(wing[1], wing[2], v(wing[2].x, 0.2, wing[2].z), v(wing[1].x, 3.2, wing[1].z), low);
  const [q0, q1, q2] = [v(18.4, 4.2, 6), v(23.6, 3, 10), v(23.6, 5.4, 34)];
  b.both(q0, q1, q2, wing[2], accent);
  b.both(q0, q1, v(23.6, -0.6, 10), v(18.4, -0.2, 6), shade(accent, 0.8));
  b.both(v(20.8, 3.9, 19.6), v(23.7, 4, 19.2), v(23.7, 4.1, 20), v(20.8, 4, 20.4), dark);
  seam(b, wing as Panel, [0.5, 0.2, 0.92, 0.72], 0.28, low);
  patch(b, wing as Panel, [0.12, 0.2, 0.3, 0.6], hullDeep, 0.18);

  // Brazos: la mitad trasera, algo más alta, va aparte tras una junta negra.
  arm(26, [[-15, 2.9, 4, -2], [-4, 3.7, 5.4, -2.6], [21, 4.4, 7.2, -3]], [[-12.4, -10], [-7.6, -5.2]]);
  arm(26, [[21.8, 4.4, 8.4, -3], [38, 4.6, 9.6, -2.8], [45, 3.6, 7, -1.2]], []);
  b.boxes(26, 2.4, 21.4, 7.4, 8.4, 1.2, dark);
  b.both(v(23.8, 7, 45), v(28.2, 7, 45), v(29.4, -0.4, 45), v(22.6, -0.4, 45), hullDark);
  const outer: Panel = [v(30.4, 6.8, 22), v(30.6, 8, 38), v(30.6, -1.8, 38), v(30.4, -2, 22)];
  for (let i = 0; i < 4; i++) patch(b, outer, [0.16, 0.36 + i * 0.13, 0.86, 0.41 + i * 0.13], low, 0.2);
  for (let i = 0; i < 4; i++) patch(b, outer, [0.6 + i * 0.07, 0.06, 0.64 + i * 0.07, 0.26], dark, 0.24);
  const flank: Panel = [v(29.8, 3.8, -4), v(30.4, 5.6, 21), v(30.4, -2, 21), v(29.8, -1.6, -4)];
  patch(b, flank, [0.6, 0.2, 0.82, 0.66], low, 0.2);
  patch(b, flank, [0.64, 0.28, 0.82, 0.6], dark, 0.28);
  b.lamp(26, 9.4, 40, 4, 0.6, 1, 0xff3a2a);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const BOGAVANTE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
