import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, checks, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

/** Distancia de cada larguero al centro. */
const RAIL = 22.4;

const NOZZLES: readonly Nozzle[] = [
  { x: -RAIL, y: 1.4, z: 39, radius: 3.3 },
  { x: RAIL, y: 1.4, z: 39, radius: 3.3 },
];

/** Amarillo de taxi, con cuadros blancos y negros. */
const PAINT: Paint = { hull: 0xf2ba12, hullDeep: 0xbd8409, hullLight: 0xfbd85c, accent: 0xf7f7f2 };
const GLASS = 0x7478ae;

/**
 * Verbena: coche volador de los cincuenta. Capó ancho con parachoques, cúpula de cristal facetada con un disco en lo alto y dos
 * largueros de punta a punta, con rejilla delante y una aleta detrás ribeteada de cuadros.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { metal, metalDark, dark, hullDark } = PALETTE;
  const warm = shade(hull, 0.9), low = shade(hullDeep, 0.7), brass = 0x565246;

  // Carrocería: capó en tres paños que baja hacia el morro y maletero que se estrecha.
  const body = [
    [v(0, 3.4, -40), v(7.6, 3.2, -39), v(18.6, 2.6, -34), v(18.6, -2.6, -33), v(0, -3, -36)],
    [v(0, 6.6, -21), v(9.6, 6.6, -20), v(18.8, 5.4, -18), v(18.8, -3.2, -18), v(0, -3.6, -18)],
    [v(0, 7.6, 12), v(10, 7.4, 12), v(18.8, 6, 12), v(18.8, -3.4, 12), v(0, -3.8, 12)],
    [v(0, 8.4, 25), v(9, 7.2, 25), v(17.4, 5, 25), v(17.4, -2.8, 25), v(0, -3.2, 25)],
    [v(0, 5.4, 37), v(8, 4.8, 36), v(14, 3.4, 34), v(14, -1.4, 34), v(0, -1.8, 36)],
  ];
  skin(b, body, (i, k) => (k === 3 ? hullDark : k === 2 ? hullDeep : i === 0 ? (k === 0 ? hull : warm) : i > 2 ? (k === 0 ? hull : hullDeep) : hull));
  b.both(body[4][0], body[4][1], v(8, -1.6, 35), v(0, -1.8, 36), low);
  b.both(body[4][1], body[4][2], body[4][3], v(8, -1.6, 35), low);
  const bonnet: Panel = [body[0][1], body[1][1], body[1][2], body[0][2]];
  frame(b, [body[0][1], body[1][1]].map((p) => v(p.x, p.y + 0.06, p.z)), 0.3, hullDeep);
  for (let i = 0; i < 4; i++) patch(b, bonnet, [0.72 + i * 0.05, 0.5, 0.75 + i * 0.05, 0.74], low, 0.2);
  mark(b, '58', [v(-7.6, 3.5, -39.4), v(7.6, 3.5, -39.4), v(9.6, 6.9, -20.4), v(-9.6, 6.9, -20.4)], [0.5, 0.36], v(-1, 0, 0), 1.7, dark, [1]);

  // Frente: rejilla de malla en el centro, y parachoques gris en flecha.
  b.both(v(0, 3.4, -40), v(7.6, 3.2, -39), v(7.8, -0.4, -39.4), v(0, -0.6, -40.6), dark);
  b.both(v(7.6, 3.2, -39), v(18.6, 2.6, -34), v(18.6, -1, -34.6), v(7.8, -0.4, -39.4), hullDeep);
  for (let i = 0; i < 6; i++) b.beam(v(0, 0.2 + i * 0.52, -40.8), v(7.4, 0.3 + i * 0.5, -39.5), 0.2, 0.2, metalDark);
  const bumper = [v(0, -0.6, -45), v(7.6, -0.2, -41.4), v(18.8, 0.2, -36.6)];
  for (let i = 0; i < 2; i++) {
    const [p, q] = [bumper[i], bumper[i + 1]], down = (r: Vec3, d: number, back: number): Vec3 => v(r.x, r.y - d, r.z + back);
    b.both(p, q, down(q, 1.3, -0.9), down(p, 1.3, -0.9), metal);
    b.both(down(p, 1.3, -0.9), down(q, 1.3, -0.9), down(q, 3, 0.6), down(p, 3, 0.6), shade(metal, 0.7));
    b.both(p, q, down(q, 0, 3.4), down(p, 0, 4.4), shade(metal, 0.9));
    b.both(down(p, 3, 0.6), down(q, 3, 0.6), down(q, 3, 4), down(p, 3, 5), metalDark);
  }

  // Cúpula: seis paños altos, corona de cristal y disco amarillo.
  const base = [v(0, 6.8, -21.4), v(9.4, 6.8, -20), v(16, 6.4, -11.6), v(16.4, 6.6, 12), v(0, 8.6, 25)];
  const rim = [v(0, 13.6, -9.6), v(4.4, 13.5, -9), v(7, 13.3, -4.6), v(6.6, 13.1, 5.4), v(0, 13.4, 9.6)];
  [0.95, 1.12, 0.86, 1.02].forEach((k, i) => {
    b.both(base[i], base[i + 1], rim[i + 1], rim[i], shade(GLASS, k));
    b.both(between(base[i], base[i + 1], 0.1), between(base[i], base[i + 1], 0.42), between(rim[i], rim[i + 1], 0.36), between(rim[i], rim[i + 1], 0.12), shade(GLASS, k * 1.24));
    // Asientos y salpicadero, apenas insinuados.
    b.both(between(between(base[i], base[i + 1], 0.52), rim[i], 0.16), between(between(base[i], base[i + 1], 0.9), rim[i + 1], 0.16), between(between(base[i], base[i + 1], 0.88), rim[i + 1], 0.52), between(between(base[i], base[i + 1], 0.56), rim[i], 0.46), shade(GLASS, k * 0.68));
  });
  b.both(rim[0], rim[1], rim[2], v(0, 14.4, -2), shade(GLASS, 1.36));
  b.both(v(0, 14.4, -2), rim[2], rim[3], rim[4], shade(GLASS, 1.18));
  frame(b, base, 1.2, dark);
  frame(b, rim, 0.6, brass);
  for (const i of [1, 2, 3]) frame(b, [base[i], rim[i]], 0.6, brass);
  frame(b, [v(0.01, 8.6, 25), v(0.01, 13.4, 9.6)], 0.4, brass);
  const spot = (r: number, y: number, i: number): Vec3 => v(Math.sin((i / 10) * Math.PI * 2) * r, y, -1.4 - Math.cos((i / 10) * Math.PI * 2) * r);
  for (let i = 0; i < 10; i++) {
    b.quad(spot(4.2, 14.1, i), spot(4.2, 14.1, i + 1), spot(4.2, 15.8, i + 1), spot(4.2, 15.8, i), i % 2 ? dark : hullLight);
    b.quad(spot(4.2, 15.8, i), spot(4.2, 15.8, i + 1), spot(3.6, 16.3, i + 1), spot(3.6, 16.3, i), hullLight);
    if (i % 2) b.quad(spot(0, 16.3, 0), spot(3.6, 16.3, i - 1), spot(3.6, 16.3, i), spot(3.6, 16.3, i + 1), hull);
  }

  // Largueros: ochavados, con boca de rejilla, escalón y toma negra hacia la mitad.
  const ring = (z: number, w: number, top: number, bottom: number): Vec3[] => [
    v(RAIL - w * 0.5, top, z), v(RAIL + w * 0.5, top, z), v(RAIL + w, top - 2.4, z), v(RAIL + w, bottom + 2, z), v(RAIL + w * 0.5, bottom, z), v(RAIL - w, bottom, z), v(RAIL - w, top - 2, z), v(RAIL - w * 0.5, top, z),
  ];
  const paint = (_: number, k: number): number => [hullLight, hull, hullDeep, low, hullDark, hullDeep, warm][k];
  const front = [ring(-43, 4.4, 5.4, -4), ring(-27, 4.5, 6.4, -4)], back = [ring(-26.4, 4.1, 6, -3.8), ring(-10, 4.3, 7.2, -3.8), ring(24, 4.3, 7.4, -3.4), ring(37, 3.8, 5.6, -1.8)];
  skin(b, front, paint);
  skin(b, back, paint);
  const mouth = front[0];
  b.both(mouth[0], mouth[1], mouth[4], mouth[5], hullDeep);
  b.both(mouth[1], mouth[2], mouth[3], mouth[4], hullDeep);
  b.both(mouth[0], mouth[5], mouth[6], mouth[6], hullDeep);
  b.both(v(RAIL - 2.4, 4.4, -43.2), v(RAIL + 2, 4.4, -43.2), v(RAIL + 3.4, 2.4, -43.2), v(RAIL - 3.4, 2.4, -43.2), dark);
  b.both(v(RAIL - 3.4, 2.4, -43.2), v(RAIL + 3.4, 2.4, -43.2), v(RAIL + 2.6, -3, -43.2), v(RAIL - 3.4, -3, -43.2), dark);
  for (let i = 0; i < 6; i++) b.boxes(RAIL, -2.4 + i * 1.2, -43.4, 6, 0.4, 0.4, metalDark);
  b.both(back[3][0], back[3][1], back[3][4], back[3][5], hullDark);
  b.both(back[3][1], back[3][2], back[3][3], back[3][4], hullDark);
  frame(b, [v(RAIL, 6.45, -42), v(RAIL, 6.5, -27)].map((p, i) => v(p.x, p.y - (i ? 0 : 0.9), p.z)), 0.24, hullDeep);
  b.boxes(RAIL, 7, -8, 5.4, 2.6, 3.4, hull, hullLight);
  b.boxes(RAIL, 7, -6, 4.8, 2.2, 1, dark);

  // Cuadros por el canto de fuera, también en las barquillas traseras.
  const sill: Panel = [v(RAIL + 4.4, -2, -42), v(RAIL + 4.3, -1.8, -12), v(RAIL + 4.3, 0.2, -12), v(RAIL + 4.4, 0, -42)];
  patch(b, sill, [0, 0, 1, 1], dark, 0.12);
  checks(b, sill, [0, 0, 1, 1], 14, 2, accent, 0.24);
  const pod = [
    [v(26, 3.4, -4), v(29.4, 2.6, -4), v(30, -0.4, -4), v(29, -4, -4), v(25, -4.2, -4)],
    [v(26, 5, 8), v(30, 4, 8), v(31, 0.4, 8), v(29.8, -4, 8), v(25, -4.2, 8)],
    [v(26, 4.8, 28), v(29.6, 4, 28), v(30.6, 0.4, 28), v(29.4, -3.4, 28), v(25, -3.6, 28)],
    [v(26, 3.4, 35), v(28.4, 2.8, 35), v(29, 0.4, 35), v(28, -2, 35), v(25, -2.2, 35)],
  ];
  skin(b, pod, (i, k) => (k === 0 ? (i === 1 ? hullLight : hull) : k === 1 ? hull : k === 2 ? hullDeep : hullDark));
  b.both(pod[0][0], pod[0][1], pod[0][3], pod[0][4], dark);
  b.both(pod[0][1], pod[0][2], pod[0][3], pod[0][3], dark);
  b.both(pod[3][0], pod[3][1], pod[3][3], pod[3][4], hullDark);
  const line: Panel = [pod[1][2], pod[2][2], pod[2][3], pod[1][3]];
  patch(b, line, [0, 0.16, 1, 0.6], accent, 0.14);
  checks(b, line, [0, 0.16, 1, 0.6], 12, 2, dark, 0.24);
  seam(b, [pod[1][0], pod[2][0], pod[2][1], pod[1][1]], [0.08, 0.1, 0.9, 0.9], 0.3, hullDeep);

  // Aletas: cuchillas altas sobre el larguero, con los cuadros en el arranque y una caja de rejilla detrás.
  const fin: Panel = [v(RAIL + 3.4, 6.4, 3), v(RAIL + 3.6, 6.4, 27), v(RAIL + 5, 22.6, 45), v(RAIL + 4.9, 21.4, 41)];
  const thin = fin.map((p) => v(p.x - 1, p.y, p.z)) as unknown as Panel;
  b.both(...fin, hull);
  b.both(...thin, hullDeep);
  for (let i = 0; i < 4; i++) b.both(fin[i], thin[i], thin[(i + 1) % 4], fin[(i + 1) % 4], i === 3 ? hullLight : hullDeep);
  // El ribete sigue el borde de ataque.
  const trim: Panel = [between(fin[0], fin[1], 0.08), between(fin[0], fin[1], 0.24), between(fin[3], fin[2], 0.5), between(fin[3], fin[2], 0.1)];
  for (const plate of [trim, trim.map((p) => v(p.x - 1.3, p.y, p.z)) as unknown as Panel]) {
    b.both(...(plate.map((p) => v(p.x + 0.12, p.y, p.z)) as unknown as Panel), dark);
    for (let i = 0; i < 12; i++) {
      const [w0, w1, u0] = [i / 12, (i + 1) / 12, (i % 2) / 2], cell = (u: number, w: number): Vec3 => { const p = between(between(plate[0], plate[1], u), between(plate[3], plate[2], u), w); return v(p.x + (plate === trim ? 0.24 : -0.02), p.y, p.z); };
      b.both(cell(u0, w0), cell(u0 + 0.5, w0), cell(u0 + 0.5, w1), cell(u0, w1), accent);
    }
  }
  b.boxes(RAIL - 0.6, 9, 29, 5.6, 4.4, 10, hull, hullLight);
  for (let i = 0; i < 4; i++) b.boxes(RAIL - 0.6, 7.6 + i, 34.1, 4.6, 0.5, 0.4, dark);
  b.lamp(RAIL + 4.5, 22.6, 44.6, 0.9, 1, 1, 0xff3a2a);
  b.lamp(RAIL - 0.6, 11.8, 33.6, 4, 0.6, 0.8, 0xff3a2a);
  const boot: Panel = [body[3][0], body[4][0], body[4][1], body[3][1]];
  seam(b, boot, [0.12, 0.02, 0.9, 0.9], 0.3, hullDeep);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const VERBENA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
