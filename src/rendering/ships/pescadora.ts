import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats, vent } from './decals';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -6, y: 4.4, z: 49, radius: 4.4 },
  { x: 6, y: 4.4, z: 49, radius: 4.4 },
];

/** Verde petróleo con el lomo amarillo. */
const PAINT: Paint = { hull: 0x2d5553, hullDeep: 0x183436, hullLight: 0xdfe8e4, accent: 0xf2bf12 };

/**
 * Águila pescadora: reactor de caza con aguja en el morro, boca pintada, dos estribos planos, un motor cuadrado a cada lado y
 * tres derivas iguales en la cola.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.24), dusk = shade(hull, 0.8), low = shade(hullDeep, 0.7), wear = shade(hullLight, 0.72), RED = 0xd8202e;

  // Fuselaje redondo: siete puntos por lado, de arriba abajo.
  const ring = (z: number, y: number, r: number): Vec3[] => Array.from({ length: 7 }, (_, k) => v(Math.sin((k * Math.PI) / 6) * r, y + Math.cos((k * Math.PI) / 6) * r, z));
  const tube = [ring(-50, 1.2, 0.5), ring(-44, 1.6, 2.2), ring(-38, 2, 3.6), ring(-28, 2.6, 5), ring(-14, 3.6, 6.2), ring(2, 5, 7.2), ring(14, 5.8, 7.4), ring(22, 6, 7.2)];
  skin(b, tube, (i, k) => {
    if (i < 2) return shade(0x6d6252, [1.5, 0.8, 1.7, 1, 0.7, 0.6][k]);
    if (i > 4 && k < 4) return shade(accent, [1.06, 1, 0.94, 0.84][k]);
    return k > 3 ? hullDeep : shade(hull, [1.2, 1.12, 1, 0.9][k]);
  });
  b.beam(v(0, 1.2, -56), v(0, 1.2, -50), 0.36, 0.36, metal, metal, false);
  frame(b, tube[2].slice(0, 5), 0.3, wear);
  // El amarillo acaba en dos puntas junto a las derivas.
  const cuff = tube[7];
  b.both(cuff[1], cuff[2], v(7.4, 8.6, 38), v(7.2, 9, 38), accent);
  b.both(cuff[2], cuff[3], v(7.6, 8.2, 38), v(7.4, 8.6, 38), shade(accent, 0.86));
  b.both(cuff[0], cuff[1], cuff[4], v(0, 2, 22), dark);

  // Boca y ojo pintados en el morro.
  const cheek: Panel = [tube[2][3], tube[3][3], tube[3][4], tube[2][4]], brow: Panel = [tube[2][2], tube[3][2], tube[3][3], tube[2][3]];
  patch(b, cheek, [0.02, 0.1, 0.94, 0.7], 0x7a0f18, 0.16);
  for (let i = 0; i < 6; i++) {
    const u = 0.04 + i * 0.15, tooth = (w: number, tipW: number): void => b.both(onPanel(cheek, u, w, 0.26), onPanel(cheek, u + 0.13, w, 0.26), onPanel(cheek, u + 0.065, tipW, 0.26), onPanel(cheek, u, w, 0.26), hullLight);
    tooth(0.1, 0.34);
    tooth(0.7, 0.46);
  }
  patch(b, brow, [0.24, 0.46, 0.46, 0.78], hullLight, 0.18);
  patch(b, brow, [0.32, 0.54, 0.42, 0.72], 0x2f8fb0, 0.24);
  b.both(onPanel(brow, 0.2, 0.44, 0.2), onPanel(brow, 0.56, 0.2, 0.2), onPanel(brow, 0.5, 0.42, 0.2), onPanel(brow, 0.24, 0.52, 0.2), RED);

  // Cabina de burbuja con dos aros.
  const GLASS = 0x9a8f96, STEEL = 0xa9aca8;
  const bubble = (z: number, y: number, w: number, h: number): Vec3[] => [v(0, y + h, z), v(w * 0.56, y + h * 0.84, z), v(w * 0.92, y + h * 0.4, z), v(w, y, z)];
  const glass = [bubble(-28, 6.6, 1.4, 0.8), bubble(-20, 7.2, 3.8, 4.4), bubble(-19, 7.3, 4, 4.6), bubble(-6, 8.6, 5, 6.2), bubble(4, 10, 4.6, 5), bubble(5, 10.2, 4.4, 4.7), bubble(12, 12, 1, 1.4)];
  skin(b, glass, (i, k) => (i === 1 || i === 4 ? STEEL : i === 5 ? shade(0x33424c, k ? 0.8 : 1.1) : shade(GLASS, [0.8, 1.16, 0.9][k])));
  frame(b, glass.map((r) => r[3]), 0.4, STEEL);
  // Muescas de victorias: tres filas de rombos.
  const tally: Panel = [tube[5][2], tube[6][2], tube[6][3], tube[5][3]];
  for (let row = 0; row < 3; row++) for (let i = 0; i < (row === 2 ? 3 : 6); i++) {
    const [u, w] = [0.1 + i * 0.09, 0.2 + row * 0.24];
    b.both(onPanel(tally, u - 0.03, w, 0.2), onPanel(tally, u, w - 0.09, 0.2), onPanel(tally, u + 0.03, w, 0.2), onPanel(tally, u, w + 0.09, 0.2), 0xe8401c);
  }
  vent(b, [tube[6][2], tube[7][2], tube[7][3], tube[6][3]], [0.5, 0.4], 1.3);

  // Estribos planos a los lados del fuselaje.
  const strake = [v(5.6, 4.6, -19), v(14.6, 4, -11), v(14.8, 6.6, 12), v(6.6, 6.6, 12)] as const;
  b.plate(strake, 5.6, hull, hullDeep, low);
  frame(b, [strake[0], strake[1], strake[2]], 0.4, wear);
  seam(b, strake, [0.3, 0.3, 0.92, 0.94], 0.26, hullDeep);
  const wedge: Panel = [v(14.7, 3.2, -8), v(14.9, 3.6, 8), v(14.9, -0.8, 8), v(14.7, -0.6, -8)];
  b.both(onPanel(wedge, 0.1, 0.92, 0.3), onPanel(wedge, 0.94, 0.86, 0.3), onPanel(wedge, 0.9, 0.12, 0.3), onPanel(wedge, 0.8, 0.12, 0.3), RED);
  b.both(onPanel(wedge, 0.34, 0.76, 0.4), onPanel(wedge, 0.78, 0.72, 0.4), onPanel(wedge, 0.77, 0.36, 0.4), onPanel(wedge, 0.72, 0.36, 0.4), hullDeep);

  // Motores laterales: boca de láminas, costado con dorsal y cubierta hasta el fuselaje.
  const pod = [
    [v(6.6, 7, 11), v(14.6, 7.2, 10), v(23.4, 6.2, 14), v(23.6, -2.4, 14), v(14, -2.6, 10)],
    [v(6.8, 8.6, 28), v(15, 9.4, 28), v(24.6, 8, 26), v(24.6, -2, 26), v(14, -2.4, 28)],
    [v(6, 8.8, 46), v(14, 9, 46), v(19.4, 8, 45), v(19.4, 0, 45), v(12, -0.6, 46)],
  ];
  skin(b, pod, (i, k) => (k === 3 ? low : k === 2 ? (i ? hullDeep : dusk) : k === 1 ? (i ? hull : lit) : i ? dusk : hull));
  const mouth: Panel = [pod[0][1], pod[0][2], pod[0][3], pod[0][4]];
  b.both(...mouth, dark);
  slats(b, mouth, [0.06, 0.08, 0.94, 0.92], 7, true, 0x444a50);
  frame(b, [pod[0][1], pod[0][2], pod[0][3], pod[0][4], pod[0][1]], 0.5, wear);
  frame(b, [pod[0][2], pod[1][2], pod[2][2]], 0.4, wear);
  frame(b, pod.map((r) => r[1]), 0.36, wear);
  mark(b, '61', [pod[0][2], pod[1][2], pod[1][3], pod[0][3]], [0.46, 0.5], v(0, 0, -1), 1.45, hullLight);
  b.both(v(0, 7, 22), v(6.8, 8.4, 22), pod[2][0], v(0, 8.4, 46), hullDeep);
  b.both(v(0, 2, 12), v(14, -2.6, 10), pod[2][4], v(0, -1, 46), low);

  // Tres derivas: punta amarilla y dientes en el borde de salida.
  for (const x of [0, 10.8]) {
    const base = x ? 8.8 : 8.2, fin: Panel = [v(x + 0.6, base, 24), v(x + 0.4, base + 12, 40), v(x + 0.4, base + 12.8, 49), v(x + 0.6, base, 45)];
    const far = fin.map((p) => v(p.x - (x ? 1.2 : 0), p.y, p.z)) as unknown as Panel;
    b.both(...fin, hull);
    if (x) b.both(...far, dusk);
    b.both(fin[0], fin[1], v(x, fin[1].y, 39.4), v(x, base, 22), lit);
    if (x) b.both(far[0], far[1], v(x, fin[1].y, 39.4), v(x, base, 22), lit);
    for (const [panel, side] of x ? [[fin, 1], [far, -1]] as const : [[fin, 1]] as const) {
      patch(b, panel, [0.88, 0, 1, 1], accent, 0.16 * side);
      patch(b, panel, [0.1, 0.52, 0.84, 0.56], hullDeep, 0.16 * side);
      for (let i = 0; i < 3; i++) {
        const u = 0.24 + i * 0.2;
        b.both(onPanel(panel, u, 1, 0.2 * side), onPanel(panel, u + 0.18, 1, 0.2 * side), onPanel(panel, u + 0.1, 0.72, 0.2 * side), onPanel(panel, u, 1, 0.2 * side), accent);
      }
    }
    b.both(fin[1], fin[2], v(x, fin[2].y + 0.8, 48.6), v(x, fin[1].y + 0.8, 40), shade(accent, 1.1));
    b.boxes(x, base + 0.2, 34, 2.2, 1, 23, hullDeep, dusk);
  }
  b.lamp(10.8, 21.8, 49, 0.8, 0.8, 0.8, 0xff3a2a);

  // Popa.
  b.both(v(0, 8.4, 46), pod[2][0], v(6, -0.8, 46), v(0, -1, 46), hullDark);
  b.both(pod[2][0], pod[2][1], pod[2][4], v(6, -0.8, 46), hullDark);
  b.both(pod[2][1], pod[2][2], pod[2][3], pod[2][4], hullDark);
  b.boxes(15.6, 4.6, 46.2, 4.6, 4.6, 0.8, metalDark);
  frame(b, [between(pod[2][1], pod[2][4], 0.2), between(pod[2][2], pod[2][3], 0.2)], 0.4, wear);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const PESCADORA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
