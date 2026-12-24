import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, patch, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -18.6, y: 3, z: 39, radius: 3.8 },
  { x: 18.6, y: 3, z: 39, radius: 3.8 },
];

/** Morado apagado, casi negro en los huecos y lila en los filos. */
const PAINT: Paint = { hull: 0x685688, hullDeep: 0x3b2f55, hullLight: 0xa796c8, accent: 0xc77f62 };

/**
 * Nóctula: murciélago con las alas plegadas. Hocico corto con dos branquias, cabina de almendra tendida sobre el lomo, una
 * cresta larga echada hacia atrás y un lóbulo hinchado a cada lado que acaba en una garra.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metal, metalDark, dark } = PALETTE;
  const dusk = shade(hull, 0.78), night = shade(hullDeep, 0.72), bruise = shade(hull, 1.16);

  // Cuerpo: hocico, cuello y lomo.
  const body = [
    [v(0, 3.2, -47), v(2.6, 2.8, -47), v(3.8, 0.8, -46.4), v(2.8, -1.6, -46), v(0, -1.8, -46)],
    [v(0, 5.6, -39), v(4, 5, -39), v(7.2, 1.4, -38), v(5.2, -2.4, -38), v(0, -2.6, -38)],
    [v(0, 7.2, -30), v(4.8, 6.2, -30), v(7.4, 1.8, -29), v(6, -2.8, -29), v(0, -3, -29)],
    [v(0, 9.4, -18), v(7, 7.4, -18), v(10.4, 2.2, -18), v(8, -3.2, -18), v(0, -3.4, -18)],
    [v(0, 12.6, -2), v(8.4, 8.8, -2), v(12.4, 2.8, -2), v(9.4, -3.4, -2), v(0, -3.6, -2)],
    [v(0, 14.6, 12), v(6.8, 10.4, 12), v(11.4, 4, 12), v(8.6, -3.2, 12), v(0, -3.4, 12)],
    [v(0, 11.6, 28), v(4.2, 8.4, 28), v(8, 3.8, 28), v(6, -2, 28), v(0, -2.2, 28)],
    [v(0, 7, 37), v(2.6, 5.8, 37), v(4.8, 3.4, 37), v(3.6, 0, 37), v(0, -0.2, 37)],
  ];
  skin(b, body, (i, k) => (k === 3 ? night : k === 2 ? hullDeep : k === 0 ? (i === 0 ? dusk : i === 1 ? hull : i < 5 ? hull : dusk) : i < 3 ? dusk : i < 5 ? hull : hullDeep));
  b.both(...([body[7][0], body[7][1], body[7][3], body[7][4]] as Panel), hullDark);

  // Boca con rejilla que dobla la esquina, y branquias sobre el hocico.
  const lip: Panel = [v(0, -1.4, -47.1), v(2.9, -1.2, -46.7), v(2.8, 2.4, -47.2), v(0, 2.8, -47.5)];
  b.both(...([body[0][0], body[0][1], body[0][3], body[0][4]] as Panel), night);
  b.both(body[0][1], body[0][2], body[0][3], body[0][3], hullDeep);
  b.both(...lip, dark);
  for (let i = 0; i < 4; i++) b.boxes(1.4, -0.6 + i * 0.9, -47.5, 2.6, 0.36, 0.4, i % 2 ? metal : shade(metal, 1.3));
  const gill: Panel = [v(0.9, 4.1, -45), v(3.4, 3.7, -45), v(4, 6, -35), v(1.3, 6.7, -35)];
  patch(b, gill, [0, 0, 1, 1], hullLight, 0.24);
  patch(b, gill, [0.1, 0.05, 0.9, 0.95], dark, 0.34);
  for (let i = 0; i < 7; i++) patch(b, gill, [0.14, 0.1 + i * 0.12, 0.86, 0.15 + i * 0.12], metalDark, 0.44);

  // Capucha en forma de hoja que rodea la cabina y sube hasta la cresta.
  const hood = [v(0, 7.4, -33), v(6.6, 8.2, -16), v(8.4, 10, -2), v(4.6, 15, 12), v(0, 20, 21)];
  const spine = [v(0, 7.8, -33), v(0, 10, -16), v(0, 13.6, -2), v(0, 17, 12), v(0, 20, 21)];
  for (let i = 0; i < 4; i++) b.both(spine[i], hood[i], hood[i + 1], spine[i + 1], i % 2 ? hull : bruise);
  b.both(hood[2], v(9, 8.4, 0), v(6.4, 10.4, 16), hood[3], dusk);
  b.both(hood[3], v(6.4, 10.4, 16), hood[4], hood[4], hullDeep);
  frame(b, hood, 0.5, hullLight);

  // Cristal de almendra, con el reflejo naranja y una ceja del color del casco por detrás.
  const eye = [v(0, 8.9, -28), v(3.8, 9.6, -20), v(5.6, 11, -10), v(4.2, 13.4, -1), v(0, 16.2, 3)];
  const dome = [v(0, 9, -28), v(0, 12, -19.6), v(0, 15, -9.6), v(0, 16.6, -1.4), v(0, 16.4, 3)];
  [1.2, 0.95, 1.08, 0.8].forEach((k, i) => b.both(dome[i], eye[i], eye[i + 1], dome[i + 1], shade(accent, k)));
  b.both(between(dome[1], eye[1], 0.2), between(dome[1], eye[1], 0.7), between(dome[2], eye[2], 0.6), between(dome[2], eye[2], 0.1), 0xf0b89a);
  b.both(between(dome[2], eye[2], 0.4), between(dome[2], eye[2], 0.9), between(dome[3], eye[3], 0.8), between(dome[3], eye[3], 0.4), shade(accent, 0.62));
  frame(b, eye, 0.7, hullLight);
  b.both(v(0, 17.1, -5), v(3.4, 14.4, -5.4), v(5, 13.2, 0), v(0, 17.6, 4), hull);
  frame(b, [v(0, 17.2, -5), v(3.4, 14.5, -5.4), v(5, 13.3, 0)], 0.5, hullLight);

  // Cresta: nace tras la capucha y se dobla hacia atrás, con el filo de salida cóncavo.
  const lead = [v(0, 16, 4), v(0, 20.4, 22), v(0, 24.6, 47)], trail = [v(0, 10, 32), v(0, 13.6, 37), v(0, 24.6, 47)];
  const wide = [2.4, 1.3, 0.15];
  for (let i = 0; i < 2; i++) {
    const out = (p: Vec3, w: number): Vec3 => v(w, p.y - 0.4, p.z);
    b.both(lead[i], lead[i + 1], out(between(lead[i + 1], trail[i + 1], 0.4), wide[i + 1]), out(between(lead[i], trail[i], 0.4), wide[i]), i ? bruise : hull);
    b.both(out(between(lead[i], trail[i], 0.4), wide[i]), out(between(lead[i + 1], trail[i + 1], 0.4), wide[i + 1]), trail[i + 1], trail[i], i ? hull : dusk);
  }
  b.beam(lead[0], lead[1], 0.5, 0.5, hullLight, hullLight, false);
  b.beam(lead[1], lead[2], 0.5, 0.5, hullLight, hullLight, false);
  b.beam(trail[1], trail[2], 0.4, 0.4, hullLight, hullLight, false);
  b.lamp(0, 24.4, 46.6, 0.8, 0.8, 1.2, 0xff3a2a);

  // Lóbulos: punta afilada delante, arista por el lomo y vientre que se abre hacia fuera.
  const lobe = [
    [v(15, -1.4, -15), v(15, -1.4, -15), v(15, -1.4, -15), v(15, -1.4, -15), v(15, -1.4, -15)],
    [v(11.4, 1.6, -5), v(17, 4.6, -5), v(21.6, 0.8, -5), v(17.6, -3.4, -5), v(10, -3, -5)],
    [v(9.4, 5, 8), v(19.6, 9.4, 8), v(29, 1.4, 8), v(21, -5, 8), v(9, -3.6, 8)],
    [v(8, 6.2, 20), v(22, 11, 20), v(31, 2.2, 20), v(21, -4, 20), v(8, -3, 20)],
    [v(6.6, 5.4, 30), v(23, 8.6, 30), v(28.8, 3.4, 30), v(20, -2, 30), v(6.6, -1.4, 30)],
    [v(9.6, 4.6, 37), v(20.4, 6.8, 36), v(25, 3.6, 36), v(18.4, -0.4, 36), v(10, 0.4, 37)],
  ];
  skin(b, lobe, (i, k) => (k === 0 ? (i === 0 ? bruise : i < 3 ? hull : dusk) : k === 1 ? (i < 2 ? bruise : hull) : k === 2 ? hullDeep : night));
  b.both(lobe[5][0], lobe[5][1], lobe[5][2], lobe[5][3], hullDark);
  b.both(lobe[5][0], lobe[5][3], lobe[5][4], lobe[5][4], hullDark);
  frame(b, lobe.slice(0, 4).map((r) => v(r[1].x, r[1].y + 0.1, r[1].z)), 0.44, hullLight);
  // Costuras de la piel y rasguños.
  for (const i of [2, 3]) frame(b, lobe[i].slice(0, 3).map((p) => v(p.x, p.y + 0.12, p.z)), 0.24, night);
  const hide: Panel = [lobe[2][1], lobe[3][1], lobe[3][2], lobe[2][2]];
  for (const area of [[0.12, 0.3, 0.44, 0.33], [0.4, 0.5, 0.7, 0.52], [0.62, 0.2, 0.9, 0.22]] as const) patch(b, hide, area, hullLight, 0.16);
  const belly: Panel = [lobe[3][2], lobe[4][2], lobe[4][3], lobe[3][3]];
  for (let i = 0; i < 4; i++) patch(b, belly, [0.24 + i * 0.16, 0.14, 0.32 + i * 0.16, 0.5], dark, 0.2);

  // Garra: tres caras que salen de la arista y acaban en punta, alta y hacia atrás.
  const [g0, g1, g2, tip] = [v(21, 9.6, 12), v(30.6, 2.8, 21), v(23.4, 8, 32), v(31.4, 15.4, 45)];
  const waist = { a: between(g0, tip, 0.52), b: between(g1, tip, 0.5), c: between(g2, tip, 0.42) };
  waist.a.y -= 1.2; waist.c.y -= 0.8;
  b.both(g0, g1, waist.b, waist.a, bruise);
  b.both(waist.a, waist.b, tip, tip, hullLight);
  b.both(g0, waist.a, waist.c, g2, hull);
  b.both(waist.a, tip, waist.c, waist.c, bruise);
  b.both(g1, g2, waist.c, waist.b, hullDeep);
  b.both(waist.b, waist.c, tip, tip, dusk);
  frame(b, [g0, waist.a, tip], 0.36, hullLight);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const NOCTULA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
