import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -10.6, y: 3.8, z: 34, radius: 3.5 },
  { x: 10.6, y: 3.8, z: 34, radius: 3.5 },
];

/** Amarillo dorado, crema en los costados y un filete rojo y negro por todo el borde. */
const PAINT: Paint = { hull: 0xf5c11a, hullDeep: 0xcf8a10, hullLight: 0xfdeeae, accent: 0xdc2a1c };
const GLASS = { front: 0xc79a68, roof: 0x8d6a78, side: 0xc4c0a8 } as const;

/** Casco visto por cubierta, de las puntas de proa a la popa: borde, quiebro y arranque de la cabina. */
const HULL: ReadonlyArray<readonly [z: number, rimX: number, rimY: number, foldX: number, foldY: number, innerX: number, innerY: number]> = [
  [-47, 11.8, 2.2, 11.2, 2.4, 10.6, 2.3], [-37, 17.6, 3, 11.4, 5.2, 7.4, 4.6], [-23, 22.8, 3.6, 12.8, 8.2, 6.6, 8.2],
  [-8, 26.2, 3.9, 14, 9.8, 7.8, 10.6], [6, 27.6, 4, 14.2, 10.4, 8, 11.4], [18, 26.8, 4, 13.4, 10.2, 8, 11.2], [31, 21.6, 3.8, 11.4, 8.4, 7.6, 8.8],
];

/**
 * Carey: casco bajo y ancho en forma de almendra, con dos puntas a proa y una hendidura entre ellas por donde baja el cristal.
 * Cabina alargada en el centro, cubierta de ranuras detrás y un alerón de cajón a popa.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const pale = shade(hullLight, 0.97), warm = shade(hull, 1.12), under = shade(hullDeep, 0.8);

  // Cubierta en dos planos: costado crema y banda dorada junto a la cabina.
  const deck = HULL.map(([z, rx, ry, fx, fy, ix, iy]) => [v(ix, iy, z), v(fx, fy, z), v(rx, ry, z)]);
  skin(b, deck, (i, k) => (k === 0 ? (i === 0 ? hull : i > 3 ? hullDeep : hull) : i === 0 ? hull : i === 1 ? warm : i === 5 ? warm : pale));
  // Canto: filete rojo, junta negra y quilla dorada que asoma por debajo.
  skin(b, HULL.map(([z, x, y]) => [v(x, y, z), v(x + 0.5, y - 1.3, z), v(x + 0.5, y - 2.7, z), v(x + 1.1, y - 2.9, z), v(x + 0.9, y - 4.3, z), v(x - 3, y - 5.4, z), v(0, -2.2, z + (z < -30 ? 12 : 0))]),
    (_, k) => [accent, dark, dark, hullDeep, under, hullDark][k]);

  // Juntas articuladas que cruzan el costado.
  for (const row of [2, 4]) for (let i = 0; i < 9; i++) {
    const side: Panel = [deck[row][2], deck[row + 1][2], deck[row + 1][1], deck[row][1]];
    patch(b, side, [0.52, 0.02 + i * 0.108, 0.6, 0.1 + i * 0.108], i % 2 ? metalDark : dark, 0.22);
  }
  for (const [row, area] of [[1, [0.1, 0.12, 0.92, 0.9]], [5, [0.1, 0.12, 0.86, 0.88]]] as const) {
    seam(b, [deck[row][2], deck[row + 1][2], deck[row + 1][1], deck[row][1]], area, 0.22, shade(hull, 0.8));
  }

  // Hendidura de proa: rampa negra y, a los lados, rejillas verticales por dentro de cada punta.
  const [notch, ramp] = [v(5.6, 0.2, -35), v(6.6, 8.2, -23)];
  b.both(v(0, 0.2, -35), notch, ramp, v(0, 8.6, -23), dark);
  b.both(v(0, 0.2, -35), notch, v(5.6, -2, -33), v(0, -2, -33), hullDark);
  b.both(v(0, 3, -31), between(notch, ramp, 0.34), between(notch, ramp, 0.4), v(0, 3.5, -30.2), metalDark);
  const cheek: Panel = [v(10.6, -1.8, -46.6), v(6.4, -2, -33), v(7.4, 4.6, -37), v(10.6, 2.3, -47)];
  b.both(...cheek, hullDeep);
  b.both(v(7.4, 4.6, -37), v(6.4, -2, -33), notch, ramp, hullDeep);
  for (let i = 0; i < 8; i++) {
    const t = 0.1 + i * 0.105, wall = (u: number, w: number, lift: number) => {
      const p = onPanel(cheek, u, w); // La cara mira hacia el centro.
      return v(p.x - lift, p.y, p.z);
    };
    b.both(wall(t, 0.12, 0.2), wall(t + 0.055, 0.12, 0.2), wall(t + 0.055, 0.86, 0.2), wall(t, 0.86, 0.2), i % 2 ? dark : hull);
  }
  b.lamp(10.9, 1.4, -46.4, 0.9, 1.2, 1.4, 0xfff0c0);

  // Cabina: parabrisas, techo, costados y trasera, con marco fino de metal.
  const [f0, f1, r0, r1] = [v(6, 8.3, -23), v(3.9, 15.8, -10.6), v(4.1, 16.8, 4), v(6.4, 11.7, 11)], waist = v(7.3, 11, -3);
  const mid = (p: Vec3): Vec3 => v(0, p.y, p.z);
  b.both(mid(f0), f0, f1, mid(f1), GLASS.front);
  b.both(between(mid(f0), mid(f1), 0.62), between(f0, f1, 0.62), f1, mid(f1), shade(GLASS.front, 1.16));
  b.both(mid(f1), f1, r0, mid(r0), GLASS.roof);
  b.both(between(mid(f1), mid(r0), 0.3), between(f1, r0, 0.3), between(f1, r0, 0.52), between(mid(f1), mid(r0), 0.6), shade(GLASS.roof, 1.2));
  b.both(f0, waist, between(f1, r0, 0.5), f1, GLASS.side);
  b.both(waist, r1, r0, between(f1, r0, 0.5), shade(GLASS.side, 0.84));
  b.both(mid(r0), r0, r1, mid(r1), shade(GLASS.roof, 0.8));
  frame(b, [mid(f0), f0, waist, r1, mid(r1)], 0.7, metalDark);
  frame(b, [f0, f1, r0, r1], 0.6, metal);
  frame(b, [mid(f1), f1, waist], 0.6, metal);
  frame(b, [mid(r0), r0], 0.6, metal);

  // Cubierta de motor: dorada, con doce ranuras y ribete rojo.
  const bay: Panel = [v(-7.6, 11.6, 10), v(7.6, 11.6, 10), v(7.4, 9.2, 31), v(-7.4, 9.2, 31)];
  b.quad(...bay, hullDeep);
  b.both(v(7.6, 11.6, 10), v(7.4, 9.2, 31), v(7.7, 8.4, 31), v(8, 11, 10), accent);
  b.both(v(7.9, 11.5, 8), v(9.2, 11.2, 9), v(8.4, 8.9, 31), v(7.4, 9.2, 31), accent);
  for (let i = 0; i < 4; i++) for (const c of [0, 1, 2]) patch(b, bay, [0.16 + c * 0.25, 0.08 + i * 0.12, 0.34 + c * 0.25, 0.14 + i * 0.12], dark, 0.24, true);

  // Alerón de cajón: dos costados echados hacia atrás y una plancha ancha encima.
  const [p0, p1, p2, p3] = [v(9.4, 10.4, 12), v(10.4, 8, 29), v(12.2, 19.8, 32), v(11.4, 17.6, 17)];
  for (const [dx, paint] of [[0, hull], [-1.2, hullDeep]] as const) b.both(...([p0, p1, p2, p3].map((p) => v(p.x + dx, p.y, p.z)) as unknown as Panel), paint);
  b.both(p0, v(p0.x - 1.2, p0.y, p0.z), v(p3.x - 1.2, p3.y, p3.z), p3, warm);
  b.both(p1, v(p1.x - 1.2, p1.y, p1.z), v(p2.x - 1.2, p2.y, p2.z), p2, under);
  const board: Panel = [p0, p1, p2, p3];
  for (let i = 0; i < 6; i++) patch(b, board, [0.62, 0.26 + i * 0.09, 0.9, 0.3 + i * 0.09], under, 0.2);
  const [w0, w1] = [v(11.6, 18.4, 15.6), v(12.4, 20.8, 33)];
  b.both(mid(w0), w0, w1, mid(w1), hull);
  b.both(v(0, w0.y - 1.5, w0.z + 0.6), v(w0.x, w0.y - 1.5, w0.z + 0.6), v(w1.x, w1.y - 1.9, w1.z), v(0, w1.y - 1.9, w1.z), hullDeep);
  b.both(mid(w0), w0, v(w0.x, w0.y - 1.5, w0.z + 0.6), v(0, w0.y - 1.5, w0.z + 0.6), warm);
  b.both(mid(w1), w1, v(w1.x, w1.y - 1.9, w1.z), v(0, w1.y - 1.9, w1.z), accent);
  b.both(w0, w1, v(w1.x, w1.y - 1.9, w1.z), v(w0.x, w0.y - 1.5, w0.z + 0.6), hullLight);
  const top: Panel = [v(-11.6, 18.4, 15.6), v(11.6, 18.4, 15.6), v(12.4, 20.8, 33), v(-12.4, 20.8, 33)];
  seam(b, top, [0.06, 0.1, 0.94, 0.9], 0.24, hullDeep);
  b.lamp(11.4, 19.9, 33.2, 1.4, 0.7, 0.5, 0xff3a2a);

  // Popa: tapa oscura, dos toberas y la luz entre ellas.
  b.both(v(0, 8.8, 31), v(11.4, 8.4, 31), v(21.6, 3.8, 31), v(0, 3.8, 31), under);
  b.both(v(0, 3.8, 31), v(21.6, 3.8, 31), v(18.6, -1.6, 31), v(0, -2.2, 31), hullDark);
  for (let i = 0; i < 3; i++) b.boxes(0, 1.6 + i * 1.8, 31.3, 9, 0.8, 0.8, dark);
  b.boxes(18.2, 2.6, 31.2, 2.4, 1.8, 1, metalDark);
  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);

  // La plancha de proa está alabeada: el dorsal va algo despegado para que ninguna esquina se hunda.
  const bow = [deck[1][2], deck[2][2], deck[2][1], deck[1][1]].map((p) => v(p.x, p.y + 0.6, p.z)) as unknown as Panel;
  mark(b, '74', bow, [0.56, 0.5], v(0, 0, -1), 1.3, dark);
  return b.finish();
}

export const CAREY: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
