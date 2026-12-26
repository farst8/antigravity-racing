import type * as THREE from 'three';
import { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { slats } from './decals';
import { machinery } from './forms';
import type { Panel } from './parts';
import { bent, bentSkin, faced, frame, mark, onPanel, patch, seam, shade } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -8.6, y: 9, z: 36.2, radius: 2.5 },
  { x: 8.6, y: 9, z: 36.2, radius: 2.5 },
  { x: -8.6, y: 2.2, z: 36.2, radius: 2.3 },
  { x: 8.6, y: 2.2, z: 36.2, radius: 2.3 },
];

/** Grafito, facetas gris claro y amarillo de advertencia. */
const PAINT: Paint = { hull: 0x4a4d55, hullDeep: 0x31343b, hullLight: 0xb2b6bf, accent: 0xecd22a };

/**
 * Prism Matrix, n.º 52, según la lámina del usuario: una cuña tallada en planos, sin una sola curva. Cabina de cristales rectos en
 * lo alto, hombreras escalonadas con sus tomas, cuatro toberas cuadradas y franjas de advertencia en las aristas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { dark, white } = PALETTE;
  const coal = shade(hullDeep, 0.72), slate = shade(hull, 0.84), ash = shade(hullLight, 0.86), post = 0x23252b, sun = shade(accent, 0.86);

  /** Faceta de tres a cinco lados y su simétrica, orientada sola hacia fuera. Devuelve su plancha, para pintar encima. */
  const facet = (color: number, ...rim: Vec3[]): Panel => {
    const middle = rim.reduce((sum, p) => sum.addScaled(p, 1 / rim.length), new Vec3());
    const normal = new Vec3().crossVectors(new Vec3().subVectors(rim[1], rim[0]), new Vec3().subVectors(rim[2], rim[0]));
    const loop = normal.dot(v(middle.x, middle.y - 3, 0)) > 0 ? rim : [...rim].reverse();
    const panel = bent([rim[0], rim[1], rim[2], rim[3] ?? rim[2]]);
    if (rim.length === 4) bentSkin(b, loop === rim ? [[rim[0], rim[3]], [rim[1], rim[2]]] : [[rim[1], rim[2]], [rim[0], rim[3]]], () => color);
    else for (let k = 1; k < loop.length - 1; k += 2) b.both(loop[0], loop[k], loop[k + 1], loop[Math.min(k + 2, loop.length - 1)], color);
    return panel;
  };
  /** Franja sobre una plancha: cuatro puntos en sus coordenadas. */
  const band = (panel: Panel, color: number, ...rim: ReadonlyArray<readonly [number, number]>): void => {
    // Lo negro va un pelo por encima de lo amarillo.
    const [p, q, r, s] = rim.map(([u, w]) => onPanel(panel, u, w, color === dark ? 0.24 : 0.14));
    b.both(p, q, r, s, color);
  };

  // Vértices del costado derecho: proa, cabina, hombro y hombrera.
  const nose = v(3.5, 1.4, -36), chin = v(8.5, 2.3, -29.2), wide = v(16.2, 3.4, -16.6), waist = v(16.2, 4.33, 3.1);
  const sill = v(3.5, 7.9, -20.9), crease = v(10.8, 6.4, -18), knee = v(9.9, 8, -6.6), hip = v(10.3, 8.4, 7.5), nape = v(7.2, 9.6, 10.8);
  const jamb = v(7.2, 8.8, -6), latch = v(7.4, 9.2, 0.2), brow = v(3.4, 14.4, -6.6), crown = v(3.4, 15, 4.7), peak = v(3.6, 15.2, 7.6), tailTop = v(2.4, 12.4, 31.2);
  const corner = v(20.3, 4.8, 9.8), heel = v(20.3, 4.8, 25.8), deck = v(14.5, 9.4, 13.8), stern = v(14.6, 9.4, 31.2), root = v(4.2, 10, 31.2), hock = v(15.6, 4.8, 31.2);
  const axis = (p: Vec3): Vec3 => v(0, p.y, p.z);

  // Morro: cubierta, dos facetas hasta el filo y la gris clara que sube a la cabina.
  const bow = facet(hull, axis(nose), axis(sill), sill, nose);
  patch(b, bow, [0.8, 0, 1, 1], ash);
  patch(b, bow, [0.88, 0, 0.93, 0.44], coal, 0.2);
  band(bow, accent, [0.42, 0.7], [0.8, 0.84], [0.98, 1], [0.5, 1]);
  const cheek = facet(slate, nose, sill, chin);
  band(cheek, accent, [0.5, 0], [0.98, 0], [0.86, 0.26], [0.62, 0.24]);
  facet(slate, chin, sill, crease);
  const jaw = facet(hullDeep, chin, wide, crease);
  band(jaw, accent, [0.1, 0.12], [0.66, 0.12], [0.86, 0.42], [0.34, 0.5]);
  band(jaw, ash, [0.72, 0.1], [0.98, 0.04], [0.98, 0.6], [0.92, 0.46]);
  const plate = facet(hullLight, sill, jamb, knee, crease);
  band(plate, accent, [0, 0.01], [0.86, 0.02], [0.8, 0.3], [0.02, 0.2]);
  band(plate, accent, [0.88, 0.02], [0.93, 0.02], [0.87, 0.3], [0.82, 0.3]);
  band(plate, coal, [0.26, 0.6], [0.44, 0.56], [0.42, 0.72], [0.24, 0.78]);
  const shard = facet(ash, crease, knee, wide);
  band(shard, shade(hullLight, 0.66), [0.16, 0.14], [0.76, 0.14], [0.62, 0.56], [0.2, 0.62]);
  // Costado del dorsal, con sus marcas de peligro junto al filo.
  const flank = facet(hullDeep, knee, hip, waist, wide);
  mark(b, '52', flank, [0.46, 0.42], v(0, 0, -1), 1.36, shade(white, 0.86), [1, -1], 0.2);
  for (let i = 0; i < 6; i++) { const u = 0.34 + i * 0.1; band(flank, accent, [u, 0.82], [u + 0.05, 0.82], [u + 0.085 + (i === 5 ? 0.04 : 0), 0.98], [u + 0.035, 0.98]); }
  facet(slate, jamb, latch, nape, hip, knee);

  // Cabina: tres cristales planos por lado y el techo, entre montantes gruesos.
  const pane = (tone: number, ...rim: Vec3[]): Panel => facet(shade(0x7fa6b8, tone), ...rim);
  const screen = pane(1.08, axis(sill), axis(brow), brow, sill), roof = pane(1.24, axis(brow), axis(crown), crown, brow);
  const upper = pane(0.78, brow, crown, latch, jamb);
  band(pane(0.66, sill, brow, jamb), 0x8fb0be, [0.62, 0.16], [0.74, 0.16], [0.72, 0.6], [0.56, 0.6]);
  for (const panel of [screen, roof]) band(panel, 0xbfd6e0, [0.3, 0], [0.44, 0], [0.62, 0.96], [0.48, 0.96]);
  
  band(upper, 0x9fbfcc, [0.3, 0.1], [0.44, 0.1], [0.6, 0.9], [0.46, 0.9]);
  frame(b, [sill, brow, crown, latch, jamb, sill], 1.2, post);
  frame(b, [brow, jamb], 1.2, post);
  for (const p of [sill, brow, crown]) b.beam(axis(p), p, 1.1, 0.9, post);

  // Lomo: visera clara, espina con ribetes amarillos y costado con lamas.
  facet(hullLight, axis(crown), axis(peak), peak, crown);
  const spine = facet(slate, axis(peak), axis(tailTop), tailTop, peak);
  band(spine, accent, [0.02, 0.76], [0.6, 0.66], [0.66, 1], [0.02, 1]);
  seam(b, spine, [0.3, 0.02, 0.5, 0.42], 0.2, dark);
  seam(b, spine, [0.74, 0.02, 0.94, 0.7], 0.2, dark);
  const side = facet(hullDeep, crown, peak, nape, latch);
  for (const w of [0.06, 0.38, 0.7]) band(side, accent, [0.04, w], [0.72, w], [0.72, w + 0.18], [0.04, w + 0.18]);
  const slope = facet(hullDeep, peak, tailTop, root, nape);
  band(slope, accent, [0.18, 0.02], [0.52, 0.02], [0.46, 0.34], [0.26, 0.4]);
  band(slope, sun, [0.02, 0.02], [0.18, 0.02], [0.2, 0.16], [0.04, 0.14]);

  // Hombrera: toma con lamas, cuña clara, cubierta y costado con el nombre.
  const gill = facet(slate, hip, nape, deck, waist);
  slats(b, gill, [0.1, 0.1, 0.92, 0.62], 6, false, 0x4c5058);
  band(facet(ash, waist, deck, corner), shade(hullLight, 0.68), [0.24, 0.16], [0.74, 0.16], [0.68, 0.68], [0.3, 0.68]);
  facet(hull, nape, root, stern, deck);
  const panel = facet(hullDeep, deck, stern, heel, corner);
  mark(b, 'PRISM', panel, [0.36, 0.4], v(0, 0, -1), 0.62, shade(white, 0.8), [1, -1], 0.2);
  band(panel, hullLight, [0.06, 0.66], [0.24, 0.66], [0.34, 0.97], [0.12, 0.97]);
  band(panel, accent, [0.32, 0.66], [0.46, 0.66], [0.58, 0.97], [0.42, 0.97]);
  band(panel, accent, [0.82, 0.03], [0.94, 0.03], [0.72, 0.97], [0.58, 0.97]);
  facet(slate, stern, hock, heel);

  // Faldones hasta la panza, tomas bajas y fondo.
  const low = -1.4, hem = [v(2.8, -0.5, -34), v(8, low, -27.4), v(15.2, low, -15.4), v(15.2, low, 3.6), v(19.2, low, 10.2), v(19.2, low, 25.8), v(15, low, 31.2)], rim = [nose, chin, wide, waist, corner, heel, hock];
  for (let i = 0; i < rim.length - 1; i++) {
    const wall = facet(i === 3 ? slate : coal, rim[i], rim[i + 1], hem[i + 1], hem[i]);
    if (i === 3) slats(b, wall, [0.16, 0.16, 0.92, 0.84], 4, true, 0x4c5058);
    else if (i === 2 || i === 4) seam(b, wall, [0.1, 0.2, 0.62, 0.86], 0.2, dark);
  }
  b.quad(v(-3.5, 1.4, -36), v(3.5, 1.4, -36), v(2.8, -0.5, -34), v(-2.8, -0.5, -34), coal);
  for (let i = 0; i < hem.length - 1; i++) b.both(v(0, hem[i].y, hem[i].z), hem[i], hem[i + 1], v(0, hem[i + 1].y, hem[i + 1].z), coal);

  // Popa: pared de mecánica con las cuatro toberas cuadradas.
  const rear = [v(0, low, 31.2), v(15, low, 31.2), hock, stern, root, tailTop, v(0, 12.4, 31.2)];
  for (let k = 1; k < rear.length - 1; k++) b.both(rear[0], rear[k], rear[k + 1], rear[k + 1], 0x24262c);
  machinery(b, faced([v(0, 5.4, 31.3), v(0, 11.6, 31.3), v(3.6, 10, 31.3), v(3.6, 5.4, 31.3)].reverse() as unknown as Panel), 3, 4);
  b.lamp(0, 8, 31.8, 3.4, 0.7, 0.4, 0xff3a2a);
  /** Tubo cuadrado achaflanado entre varias secciones: medio ancho y medio alto en cada profundidad. */
  const duct = (y: number, parts: ReadonlyArray<readonly [z: number, w: number, h: number]>, tone: (i: number, k: number) => number): void => {
    const loop = ([z, w, h]: readonly [number, number, number]): Vec3[] =>
      ([[-0.7, 1], [0.7, 1], [1, 0.6], [1, -0.6], [0.7, -1], [-0.7, -1], [-1, -0.6], [-1, 0.6], [-0.7, 1]] as const).map(([x, t]) => v(8.6 + x * w, y + t * h, z));
    for (let i = 0; i < parts.length - 1; i++) {
      const [p, q] = [loop(parts[i]), loop(parts[i + 1])];
      for (let k = 0; k < 8; k++) b.both(p[k], q[k], q[k + 1], p[k + 1], tone(i, k));
    }
  };
  for (const { x, y } of NOZZLES) {
    if (x > 0) duct(y, [[30, 3.5, 3], [33.6, 3.5, 3], [33.6, 3, 2.6], [36.2, 3, 2.6], [36.2, 2.5, 2.1], [34, 2.2, 1.8], [34, 0.05, 0.05]], (i, k) => (i > 3 ? dark : i === 1 || i === 3 ? 0x3a3d45 : k % 2 ? 0x5b5f69 : 0x72777f));
  }

  // Barquillas de arriba: cuña con lamas, caja y faja de advertencia.
  const [x0, x1] = [4.9, 12.3], ramp: Panel = [v(x1 - 1.2, 9.6, 16.8), v(x1 - 1.6, 12.5, 20.4), v(x0 + 1.2, 12.5, 20.4), v(x0 + 0.8, 10, 16.8)];
  facet(hull, ...ramp);
  slats(b, ramp, [0.1, 0.14, 0.86, 0.86], 5, false, 0x4c5058);
  const lid = facet(shade(hull, 1.08), v(x1 - 1.6, 12.5, 20.4), v(x1 - 1.6, 12.6, 31.2), v(x0 + 1.2, 12.6, 31.2), v(x0 + 1.2, 12.5, 20.4));
  seam(b, lid, [0.12, 0.12, 0.72, 0.88], 0.2, hullDeep);
  const outer: Panel = [v(x1 - 1.6, 12.5, 20.4), v(x1 - 1.6, 12.6, 31.2), v(x1, 9.2, 31.2), v(x1, 9.2, 19)], inner: Panel = [v(x0 + 1.2, 12.5, 20.4), v(x0 + 1.2, 12.6, 31.2), v(x0, 9.2, 31.2), v(x0, 9.2, 19)];
  for (const [wall, turn] of [[outer, false], [inner, true]] as const) {
    const [p, q, r, s] = wall;
    if (turn) b.both(s, r, q, p, slate);
    else b.both(p, q, r, s, slate);
  }
  b.both(v(x1 - 1.2, 9.6, 16.8), v(x1 - 1.6, 12.5, 20.4), v(x1, 9.2, 19), v(x1, 9.2, 19), slate);
  b.both(v(x0, 9.2, 19), v(x0 + 1.2, 12.5, 20.4), v(x0 + 0.8, 10, 16.8), v(x0 + 0.8, 10, 16.8), slate);
  for (const strap of [lid, outer]) {
    patch(b, strap, [0.78, 0, 1, 1], accent, 0.16);
    for (let i = 0; i < 4; i++) band(strap, dark, [0.8, 0.02 + i * 0.26], [0.98, 0.14 + i * 0.26], [0.98, Math.min(1, 0.25 + i * 0.26)], [0.8, 0.13 + i * 0.26]);
  }
  // Patines.
  for (const z of [-14.8, 19.3]) b.boxes(12, -2.2, z, 7.6, 1.6, 9.6, 0x3a3d45, 0x50545e);
  return b.finish();
}

export const PRISMA: ShipDesign = { nozzles: NOZZLES, flame: 0xffd94a, paint: PAINT, build };
