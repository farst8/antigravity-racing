import type * as THREE from 'three';
import type { Vec3 } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, onPanel, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -27, y: 3.4, z: 41, radius: 3.8 },
  { x: 27, y: 3.4, z: 41, radius: 3.8 },
  { x: 0, y: 5.6, z: 42, radius: 5 },
];

/** Verde lima con las membranas en naranja. */
const PAINT: Paint = { hull: 0xc4cc16, hullDeep: 0x76800c, hullLight: 0xf2f4c0, accent: 0xf08c22 };

/**
 * Víbora: el cuerpo es un aro que rodea la cabina, se cruza sobre sí mismo detrás de ella y se abre en dos colas levantadas.
 * Dos membranas naranjas llevan un cohete a cada lado.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, metalDark, dark } = PALETTE;
  const lit = shade(hull, 1.18), dusk = shade(hull, 0.78), olive = hullDeep, low = shade(hullDeep, 0.62), ember = shade(accent, 0.7);

  // Una anilla del cuerpo: cara interior, arista, cara exterior y panza.
  const coil = [
    [v(0, 1, -51), v(0, 1, -51), v(0, 1, -51), v(0, -0.6, -50)],
    [v(2.6, 4.6, -40), v(5.4, 4.4, -41), v(8.4, 0.8, -41), v(4, -2.4, -40)],
    [v(5.2, 7.2, -30), v(8.6, 6.6, -30), v(12, 1.4, -30), v(6, -3, -30)],
    [v(6.4, 9.6, -18), v(10, 8.8, -18), v(13.2, 2, -18), v(7, -3.4, -18)],
    [v(5.4, 11.2, -6), v(9, 10.6, -6), v(12, 3, -6), v(6.6, -3.4, -6)],
    [v(3, 12, 5), v(6.8, 12.2, 5), v(10.4, 5, 5), v(5.6, -3, 5)],
    [v(2.2, 12.2, 15), v(6.2, 13.8, 15), v(9.8, 7.4, 15), v(5, -2.4, 15)],
    [v(3.2, 11, 25), v(7.6, 16, 26), v(10.8, 9.6, 26), v(5.6, -1.6, 25)],
    [v(5.4, 10.2, 35), v(10, 18.8, 37), v(13, 12, 37), v(6.4, 0, 35)],
    [v(7.6, 10.6, 44), v(12.8, 21.8, 48), v(15.4, 14.6, 47), v(7.8, 2.6, 43)],
  ];
  skin(b, coil, (i, k) => (k === 2 ? (i % 2 ? low : olive) : k === 0 ? (i > 4 ? (i % 2 ? olive : dusk) : lit) : i % 2 ? hull : lit));
  // Escamas: líneas en espiral y muescas negras sobre la arista.
  for (let i = 4; i < 9; i++) {
    const [p, q] = [coil[i], coil[i + 1]];
    for (const t of [0.12, 0.62]) frame(b, [between(p[1], q[1], t), between(p[2], q[2], t + 0.3)], 0.26, olive);
    patch(b, [p[1], q[1], q[2], p[2]], [0.34, 0.06, 0.52, 0.26], dark, 0.24);
  }
  for (const i of [1, 2, 3]) frame(b, [coil[i][0], coil[i][1], coil[i][2]], 0.24, olive);
  const jaw: Panel = [coil[4][1], coil[5][1], coil[5][2], coil[4][2]];
  for (let i = 0; i < 4; i++) patch(b, jaw, [0.1 + i * 0.12, 0.46, 0.16 + i * 0.12, 0.72], dark, 0.24);
  b.both(coil[9][0], coil[9][1], coil[9][2], coil[9][3], hullDark);

  // Cabina: lágrima malva hundida en la anilla.
  const GLASS = 0x8d6cae;
  const seat = [v(0, 5.4, -40), v(3, 5.6, -37), v(5.6, 7.8, -28), v(6.6, 10, -17), v(5.4, 11.6, -7), v(0, 12.4, -4)];
  const crown = [v(0, 5.6, -40), v(0, 8.4, -36), v(0, 12.4, -27), v(0, 14.6, -16), v(0, 14, -7), v(0, 12.6, -4)];
  for (let i = 0; i < 5; i++) {
    const waist = [between(crown[i], seat[i], 0.55), between(crown[i + 1], seat[i + 1], 0.55)].map((p, k) => v(p.x, p.y + ((i + k) % 5 ? 1 : 0), p.z));
    b.both(crown[i], crown[i + 1], waist[1], waist[0], shade(GLASS, [0.86, 1.2, 1.06, 1.34, 0.9][i]));
    b.both(waist[0], waist[1], seat[i + 1], seat[i], shade(GLASS, [0.76, 0.9, 1.1, 0.8, 0.7][i]));
  }
  frame(b, seat, 0.56, 0x1a1420);
  // Membrana naranja entre las dos colas.
  b.both(v(0, 12.6, -4), coil[4][0], coil[5][0], v(0, 11.8, 5), accent);
  b.both(v(0, 11.8, 5), coil[5][0], coil[6][0], v(0, 11, 15), ember);
  b.both(v(0, 11, 15), coil[6][0], coil[7][0], v(0, 9, 26), ember);
  b.both(v(0, 9, 26), coil[7][0], coil[8][0], v(0, 8.4, 36), shade(ember, 0.8));

  // Alas: membranas cóncavas de la cadera a los cohetes, con el canto oscuro.
  const web = [
    [v(8.8, 6, -8), v(10.4, 8, 14), v(10, 9.4, 33)],
    [v(15, 4.4, 1), v(16.4, 6.6, 18), v(16.4, 7.6, 32)],
    [v(23, 3.4, 5), v(23, 5.6, 20), v(23, 6.2, 32)],
  ];
  for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) {
    const q: Panel = [web[i][k], web[i][k + 1], web[i + 1][k + 1], web[i + 1][k]], under = q.map((p) => v(p.x, p.y - 1.4, p.z)) as unknown as Panel;
    b.both(...q, i ? shade(accent, 1.12) : k ? accent : shade(accent, 0.92));
    b.both(...under, shade(ember, 0.7));
    if (k) b.both(q[1], q[2], under[2], under[1], ember);
    else b.both(q[0], q[3], under[3], under[0], 0x20180e);
  }
  seam(b, [web[0][1], web[0][2], web[1][2], web[1][1]], [0.46, 0.2, 0.92, 0.8], 0.28, ember);

  // Cohetes: ojiva, cuerpo con dorsal y dos aletas.
  const AXIS = { x: 27, y: 3.4, n: 8 };
  b.turned(AXIS.x, AXIS.y, [[-27, 0.4], [-25.4, 1.1], [-12, 4.6], [-10.6, 5], [30, 5], [34, 4.2]], AXIS.n, (seg, face) => (seg === 0 ? ember : seg === 2 || seg === 4 ? olive : [lit, hull, dusk, olive, low, olive, dusk, hull][face]));
  const at = (face: number, z: number): Vec3 => { const a = (face / AXIS.n) * Math.PI * 2; return v(AXIS.x + Math.sin(a) * 5, AXIS.y + Math.cos(a) * 5, z); };
  const rib: Panel = [at(1, -10), at(1, 30), at(2, 30), at(2, -10)], roof: Panel = [at(0, -10), at(0, 30), at(1, 30), at(1, -10)];
  mark(b, '28', rib, [0.66, 0.5], v(0, 0, -1), 0.9, dark);
  seam(b, roof, [0.1, 0.16, 0.5, 0.84], 0.26, olive);
  b.both(onPanel(roof, 0.62, 0.5, 0.2), onPanel(roof, 0.7, 0.2, 0.2), onPanel(roof, 0.78, 0.5, 0.2), onPanel(roof, 0.7, 0.8, 0.2), hullLight);
  const fin = (p: Vec3, q: Vec3, r: Vec3, s: Vec3): void => {
    b.both(p, q, r, s, accent);
    b.both(v(p.x - 0.8, p.y, p.z), v(q.x - 0.4, q.y, q.z), v(r.x - 0.4, r.y, r.z), v(s.x - 0.8, s.y, s.z), ember);
    frame(b, [p, q, r], 0.5, ember);
  };
  fin(v(28, 8, 16), v(31, 15.4, 32), v(31, 15, 38), v(28, 7.6, 32));
  b.lamp(30.8, 15, 38.2, 0.8, 0.8, 0.8, 0xff3a2a);
  b.boxes(24, 3.6, 12, 2, 2.4, 30, ember);

  // Popa del cuerpo.
  b.both(v(0, 9, 34), coil[8][0], coil[8][3], v(0, 0, 34), hullDark);
  b.both(v(0, -2.8, -40), coil[1][3], coil[4][3], v(0, -3.6, -6), low);
  b.both(v(0, -3.6, -6), coil[4][3], coil[8][3], v(0, 0, 35), low);
  b.boxes(0, 5.6, 35.4, 9, 7, 2, metalDark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const VIBORA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
