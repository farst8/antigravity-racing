import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, onPanel, patch, rivets, seam, shade } from './parts';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [{ x: 0, y: 13.6, z: 34, radius: 5 }];

/** Mostaza con los fondos en bronce y cristal malva. */
const PAINT: Paint = { hull: 0xdcb71e, hullDeep: 0xb06f18, hullLight: 0xf2dc78, accent: 0xc23a22 };
const GLASS = [0xe9c8ee, 0xcb9bd6, 0xa877bc] as const;

/** Cresta de los cuernos, de la cabina a la punta. */
const CREST: readonly Vec3[] = [v(9, 9.4, -20), v(11.4, 10.8, -10), v(14.2, 12.6, 0), v(17.4, 15.4, 10), v(20.6, 19.8, 19), v(23.4, 25.6, 27), v(26, 33, 34.5)];
/** Pie por dentro, en el canal junto al cuerpo, y pie por fuera, sobre el casco lateral. */
const INNER: readonly Vec3[] = [v(8.2, 8, -20), v(8.6, 6.4, -10), v(9.2, 6.2, 0), v(11.6, 7.4, 10), v(18, 11, 20), v(23.8, 15.4, 29), v(25.8, 32.6, 34.8)];
const OUTER: readonly Vec3[] = [v(9.6, 9, -20), v(12.8, 9.6, -10), v(16, 10.2, 0), v(19.4, 10.8, 10), v(22.2, 12, 20), v(24.6, 15.4, 29.2), v(26.2, 32.6, 34.8)];

/**
 * Íbice: la cabina ocupa todo el morro y detrás se abren dos cascos laterales de plancha remachada. Entre cada casco y el
 * cuerpo corre un canal de costillas cuyo borde crece hacia atrás hasta acabar en un cuerno. El reactor va en alto, a popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark, white } = PALETTE;
  const side = shade(hull, 0.88), low = shade(hull, 0.72), brown = shade(hullDeep, 0.72);

  // Quijada bajo la cabina.
  b.loft([
    { z: -45, outline: [[0, 3.6], [2, 3.6], [2.8, 2.6], [2, 1], [0, 1]] },
    { z: -40, outline: [[0, 4.4], [3.6, 4.4], [5, 3.4], [3.6, -0.2], [0, -0.2]] },
    { z: -30, outline: [[0, 5], [5.6, 5], [7, 4], [5.4, -1.6], [0, -1.6]] },
    { z: -18, outline: [[0, 6], [6.6, 6], [8, 4.4], [6.4, -2], [0, -2]] },
  ], (seg, strip) => (strip === 3 ? hullDark : strip === 2 ? (seg === 0 ? hullDeep : side) : strip === 1 ? hullLight : dark));
  b.both(v(0, 3.6, -45), v(2, 3.6, -45), v(2.8, 2.6, -45), v(0, 1, -45), hullDeep);
  b.both(v(0, 1, -45), v(0, 2.6, -45), v(2.8, 2.6, -45), v(2, 1, -45), hullDeep);

  // Cabina: techo en dos planos, costados y un marco negro en cruz.
  const [tip, brow, top] = [v(2.4, 4, -44.6), v(4, 11, -31), v(3.8, 15, -18.6)];
  const [chin, sill, heel] = [v(3, 3.6, -44.2), v(7, 5.6, -30), v(7.4, 7.8, -18.6)];
  const mid = (p: Vec3): Vec3 => v(0, p.y + 0.3, p.z);
  b.both(mid(tip), tip, between(tip, brow, 0.55), between(mid(tip), mid(brow), 0.55), GLASS[1]);
  b.both(between(mid(tip), mid(brow), 0.55), between(tip, brow, 0.55), brow, mid(brow), GLASS[0]);
  b.both(mid(brow), brow, between(brow, top, 0.5), between(mid(brow), mid(top), 0.5), GLASS[0]);
  b.both(between(mid(brow), mid(top), 0.5), between(brow, top, 0.5), top, mid(top), GLASS[1]);
  b.both(tip, chin, sill, brow, GLASS[2]);
  b.both(brow, sill, heel, top, GLASS[1]);
  b.both(between(brow, top, 0.5), between(sill, heel, 0.3), between(sill, heel, 0.62), between(brow, top, 0.85), GLASS[0]);
  frame(b, [tip, brow, top], 0.75, dark);
  frame(b, [tip, chin, sill, heel, top], 0.95, dark);
  frame(b, [mid(tip), tip], 0.95, dark);
  frame(b, [mid(brow), brow, sill], 0.75, dark);
  frame(b, [mid(top), top], 1, dark);

  // Cuerpo central: lomo que sube y tres ranuras inclinadas en cada costado.
  const spine: Section[] = [
    { z: -18.4, outline: [[0, 15], [4, 14.8], [8, 7.4], [8.2, 4], [6.4, -2], [0, -2]] },
    { z: -2, outline: [[0, 16.4], [4.8, 16.2], [9, 7], [9.2, 4], [7, -2.4], [0, -2.4]] },
    { z: 14, outline: [[0, 17], [5.2, 16.8], [10, 7.4], [9.6, 4], [7, -2], [0, -2]] },
    { z: 26, outline: [[0, 15.6], [4.6, 15.4], [8.4, 8], [8, 4.4], [6, 0], [0, 0]] },
  ];
  b.loft(spine, (seg, strip) => (strip === 0 ? hull : strip === 1 ? (seg === 0 ? hull : side) : strip === 2 ? low : hullDark));
  b.both(v(0, 15.6, 26), v(4.6, 15.4, 26), v(8.4, 8, 26), v(0, 8, 26), hullDeep);
  b.both(v(0, 8, 26), v(8.4, 8, 26), v(6, 0, 26), v(0, 0, 26), brown);
  for (let i = 0; i < 3; i++) b.boxes(0, 2 + i * 2, 26.4, 9, 0.9, 0.8, dark);
  const cheek: Panel = [v(8, 7.4, -18.4), v(9, 7, -2), v(4.8, 16.2, -2), v(4, 14.8, -18.4)];
  for (let i = 0; i < 3; i++) {
    const u = 0.2 + i * 0.17;
    b.both(onPanel(cheek, u, 0.3, 0.15), onPanel(cheek, u + 0.06, 0.3, 0.15), onPanel(cheek, u + 0.16, 0.86, 0.15), onPanel(cheek, u + 0.1, 0.86, 0.15), low);
    b.both(onPanel(cheek, u + 0.06, 0.3, 0.15), onPanel(cheek, u + 0.075, 0.3, 0.15), onPanel(cheek, u + 0.175, 0.86, 0.15), onPanel(cheek, u + 0.16, 0.86, 0.15), hullLight);
  }

  // Torre del reactor: cuña con la rejilla delante, redondel de ventilación y tobera negra en alto.
  const tower: Section[] = [
    { z: 1, outline: [[0, 16], [4.6, 16], [6.2, 14.6], [6.6, 12]] }, { z: 5, outline: [[0, 21.4], [4, 21.4], [6.6, 17.4], [7.2, 12]] },
    { z: 22, outline: [[0, 20.6], [4, 20.6], [6.6, 17], [7, 10]] }, { z: 28.6, outline: [[0, 18.2], [3.4, 18.2], [5.4, 15.4], [5.6, 9.6]] },
  ];
  b.loft(tower, (seg, strip) => (strip === 0 ? (seg === 0 ? dark : seg === 2 ? side : hull) : strip === 1 ? (seg === 0 ? hullDark : hull) : side));
  b.both(v(0, 18.2, 28.6), v(3.4, 18.2, 28.6), v(5.4, 15.4, 28.6), v(0, 9.6, 28.6), hullDeep);
  for (let i = 0; i < 4; i++) b.boxes(0, 16.8 + i * 1.15, 1.2 + i * 0.86, 8.2, 0.35, 0.7, metal);
  frame(b, [v(0, 16, 0.8), v(4.7, 16, 0.8), v(4.1, 21.5, 4.8), v(0, 21.5, 4.8)], 0.8, hullLight);
  const flank: Panel = [v(7.2, 12, 5), v(7, 10, 22), v(6.6, 17, 22), v(6.6, 17.4, 5)];
  seam(b, flank, [0.06, 0.1, 0.94, 0.92], 0.24, low);
  for (const [du, dw] of [[0, 0.16], [0.045, 0.3], [0, 0.44]] as const) patch(b, flank, [0.2 - du, 0.3 + dw, 0.32 + du, 0.4 + dw], hullDark, 0.22);
  const roof: Panel = [v(-4, 21.4, 5), v(4, 21.4, 5), v(4, 20.6, 22), v(-4, 20.6, 22)];
  seam(b, roof, [0.16, 0.08, 0.84, 0.42], 0.22, low);
  b.lamp(0, 21.6, 9, 0.8, 0.4, 0.8, 0xff3a2a);
  darkNozzle(b, 0, 13.6, 34, 5);

  // Cascos laterales: plancha de arriba, frente de bronce con las luces, costado y popa.
  const [a0, a1, a2, a3] = [v(9.4, 9, -20), v(24, 6.4, -21), v(28.4, 8.4, 6), v(18, 11, 6)];
  const [d1, d2] = [v(22.6, -1.6, -19), v(26.4, -0.6, 6)];
  const [e2, e3, f2] = [v(25.2, 12.2, 27), v(23, 12, 23), v(23.6, 4.6, 27)];
  const deck: Panel = [a0, a1, a2, a3], flankFront: Panel = [a1, d1, d2, a2], flankRear: Panel = [a2, d2, f2, e2];
  b.both(...deck, hull);
  b.both(a3, a2, e2, e3, side);
  b.both(...flankFront, side);
  b.both(...flankRear, low);
  b.both(e3, e2, f2, v(14, 5, 24), brown);
  b.both(v(8.4, -1.6, -19), d1, d2, v(8.4, -2, 6), hullDark);
  b.both(v(8.4, -2, 6), d2, f2, v(10, 2, 25), hullDark);
  seam(b, deck, [0.16, 0.12, 0.86, 0.86], 0.3, low);
  seam(b, deck, [0.02, 0.02, 0.98, 0.98], 0.22, hullLight);
  rivets(b, deck, 7, 6, 0.08, hullDark, 0.75);
  seam(b, flankFront, [0.16, 0.08, 0.86, 0.9], 0.3, low);
  rivets(b, flankFront, 3, 8, 0.07, hullDark, 0.7);
  for (let i = 0; i < 7; i++) patch(b, flankRear, [0.2, 0.42 + i * 0.07, 0.62, 0.455 + i * 0.07], dark);

  // Frente: cuña que se adelanta por abajo, con dos bocas de luz.
  const [g0, g1] = [v(9.6, 3.4, -28), v(22.4, 1.8, -27)];
  const face: Panel = [a0, a1, g1, g0];
  b.both(...face, hullDeep);
  b.both(g0, g1, v(21.6, -1.2, -25), v(9.4, -0.8, -26), brown);
  b.both(v(9.4, -0.8, -26), v(21.6, -1.2, -25), d1, v(8.4, -1.6, -19), hullDark);
  b.both(a1, g1, v(21.6, -1.2, -25), d1, low);
  b.both(a0, g0, v(9.4, -0.8, -26), v(8.2, 0, -19), brown);
  seam(b, face, [0.1, 0.14, 0.92, 0.72], 0.28, brown);
  rivets(b, face, 5, 2, 0.06, hullDark, 0.6);
  const lip: Panel = [g0, g1, v(21.6, -1.2, -25), v(9.4, -0.8, -26)];
  patch(b, lip, [0.4, 0.2, 0.9, 0.8], dark, 0.2);
  patch(b, lip, [0.08, 0.2, 0.26, 0.8], dark, 0.2);
  const at = (u0: number, u1: number, color: number): void => b.glow(onPanel(lip, u0, 0.34, 0.4), onPanel(lip, u1, 0.34, 0.4), onPanel(lip, u1, 0.66, 0.4), onPanel(lip, u0, 0.66, 0.4), color);
  at(0.72, 0.86, 0xfff0c4);
  at(0.12, 0.22, 0xffb060);

  // Cuernos: canal de costillas por dentro, lomo liso por fuera y el filo oscuro entre los dos.
  for (let i = 0; i < CREST.length - 1; i++) {
    for (let k = 0; k < 3; k++) {
      const [t0, t1] = [k / 3, (k + 1) / 3], [c0, c1] = [between(CREST[i], CREST[i + 1], t0), between(CREST[i], CREST[i + 1], t1)];
      const [n0, n1] = [between(INNER[i], INNER[i + 1], t0), between(INNER[i], INNER[i + 1], t1)];
      b.both(n0, c0, c1, n1, k % 2 ? shade(hullDeep, 0.86) : hullDeep);
      if (i < 4) b.both(between(n0, c0, 0.04), between(n0, c0, 0.96), between(between(n0, n1, 0.14), between(c0, c1, 0.14), 0.96), between(between(n0, n1, 0.14), between(c0, c1, 0.14), 0.04), brown);
    }
    b.both(CREST[i], OUTER[i], OUTER[i + 1], CREST[i + 1], i > 3 ? hullDeep : shade(hullDeep, 1.12));
    if (i < 4) b.both(INNER[i], INNER[i + 1], v(7.6, Math.min(6, INNER[i + 1].y), INNER[i + 1].z), v(7.6, Math.min(6, INNER[i].y), INNER[i].z), brown);
  }
  frame(b, CREST, 0.6, hullDark);
  // Cierre del canal, canto de atrás en curva y luz en la punta.
  b.both(INNER[4], v(7.6, 6, 20), v(7.6, 0, 22), v(16, 3, 22), brown);
  b.both(INNER[5], INNER[6], OUTER[6], OUTER[5], brown);
  b.both(INNER[4], INNER[5], OUTER[5], OUTER[4], brown);
  b.lamp(CREST[6].x, CREST[6].y, CREST[6].z, 0.7, 0.9, 0.7, 0xff3a2a);
  // Dorsal en la cara de fuera del cuerno derecho.
  b.number('85', v(24, 22, 24.6), v(-0.2, -0.34, -0.66), v(0.24, -0.84, 0.3), white);
  b.pipe([v(7.2, 5.4, 16), v(12, 6, 20), v(16, 6.4, 24)], 1.2, metalDark);
  b.boxes(0, 14.2, 27.6, 7, 0.8, 1, accent);
  return b.finish();
}

export const IBICE: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
