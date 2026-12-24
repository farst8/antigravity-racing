import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from './parts';
import { between, darkNozzle, frame, mark, patch, seam, shade, skin } from './parts';
import type { Nozzle, ShipDesign } from './shipBuilder';
import { ShipBuilder, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -4.4, y: 4.4, z: 31, radius: 3.4 },
  { x: 4.4, y: 4.4, z: 31, radius: 3.4 },
];

/** Blanco mate con los filos de ataque y la panza en lila. */
const PAINT: Paint = { hull: 0xe9e8ee, hullDeep: 0x7f7fc6, hullLight: 0xffffff, accent: 0x8a641e };

/**
 * Lechuza: ala volante. Pico corto que cae, lomo abombado con una ranura en V por cabina y alas de murciélago, con el codo
 * adelantado y todo el borde de ataque en bisel.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder(), { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, dark, metalDark } = PALETTE;
  const cloud = shade(hull, 0.9), stitch = shade(hull, 0.68), night = shade(hullDeep, 0.66), mist = shade(hullDeep, 1.2);

  // Cubierta del pico: de la punta a la ranura, con una arista por el centro.
  const beak = v(0, -2, -28);
  const rim = [v(0, 2.8, -11), v(3.8, 4, -4), v(6.8, 6.2, 4), v(8, 8.2, 11)];
  const edge = [v(3.4, -0.4, -17), v(6.6, 1.8, -8), v(9, 4.6, 1), v(9.9, 7.2, 10)];
  const lip = [v(0, -3.4, -28.6), v(4.8, -2.8, -17), v(8.8, -1.8, -8), v(12.6, -0.2, 1.6)];
  b.both(beak, rim[0], edge[1], edge[0], cloud);
  for (let i = 0; i < 3; i++) b.both(rim[i], rim[i + 1], edge[Math.min(3, i + 2)], edge[i + 1], i === 1 ? hullLight : hull);
  b.both(beak, edge[0], lip[1], lip[0], hullDeep);
  b.both(edge[0], edge[1], lip[2], lip[1], hullDeep);
  b.both(edge[1], edge[2], lip[3], lip[2], mist);
  b.both(v(0.7, -0.6, -23.6), v(1.4, -0.6, -23.2), v(1.4, -0.3, -22.2), v(0.7, -0.3, -22.6), metalDark);
  frame(b, [between(beak, rim[0], 0.42), between(edge[0], edge[1], 0.4)], 0.3, stitch);

  // Lomo abombado: nace en el filo de la ranura y sube hasta una cresta en la popa.
  const brow = [v(0, 6.4, -4.8), v(3.3, 7.2, 0), v(6.1, 8.4, 6), v(8, 8.4, 11.4)];
  const dorsum = [v(0, 12, 9), v(4.3, 11.5, 11), v(7.4, 10.2, 14), v(9.3, 9, 17)];
  const tail = [v(0, 15.8, 27), v(3.8, 13.9, 26.6), v(7, 11.8, 26), v(9.6, 9.6, 25)];
  skin(b, [brow, dorsum, tail], (i, k) => (k === 0 ? hullLight : k === 1 ? hull : i ? cloud : hull));
  b.both(edge[3], rim[3], dorsum[3], v(9.8, 8.4, 17), hull);
  frame(b, [between(brow[2], dorsum[2], 0.7), between(dorsum[1], tail[1], 0.16), between(dorsum[0], tail[0], 0.24)].map((p) => v(p.x, p.y + 0.14, p.z)), 0.3, stitch);
  const hump: Panel = [dorsum[1], tail[1], tail[2], dorsum[2]];
  for (let i = 0; i < 4; i++) patch(b, hump, [0.4 + i * 0.12, 0.2, 0.46 + i * 0.12, 0.9], dark, 0.2);

  // Ranura en V: cristal ahumado, dorado abajo, con ceja.
  for (let i = 0; i < 3; i++) {
    const [p, q] = [between(rim[i], brow[i], 0.4), between(rim[i + 1], brow[i + 1], 0.4)];
    b.both(rim[i], rim[i + 1], q, p, i ? shade(accent, 0.8) : accent);
    b.both(p, q, brow[i + 1], brow[i], 0x1c1610);
  }
  frame(b, brow, 0.44, hullLight);
  frame(b, rim, 0.3, shade(accent, 0.5));

  // Alas: raíz, codo y punta. En cada corte, filo, quiebro del bisel, borde de salida y panza.
  const wing = [
    [v(12.6, 1.4, 1.8), v(9.9, 7.2, 10), v(9.6, 9.6, 25)],
    [v(17.4, 0.8, -5), v(16.8, 6, 4.4), v(16, 9.5, 23)],
    [v(34, 9, 17.4), v(32.4, 11.2, 20), v(30.4, 12.4, 27.4)],
  ];
  b.both(edge[2], edge[3], wing[0][0], lip[3], mist);
  for (let i = 0; i < 2; i++) {
    const [near, far] = [wing[i], wing[i + 1]];
    b.both(near[0], far[0], far[1], near[1], i ? hullDeep : shade(hullDeep, 0.86));
    b.both(near[1], far[1], far[2], near[2], i ? hullLight : cloud);
    const under = (row: typeof near): [typeof near[0], typeof near[0]] => [v(row[0].x, row[0].y - 1.7, row[0].z + 0.6), v(row[2].x, row[2].y - 1, row[2].z)];
    const [p, q] = [under(near), under(far)];
    b.both(near[0], far[0], q[0], p[0], night);
    b.both(p[0], q[0], q[1], p[1], shade(hullDeep, 0.8));
    b.both(near[2], far[2], q[1], p[1], metalDark);
  }
  b.both(wing[2][0], wing[2][1], wing[2][2], v(30.4, 11.4, 27.4), hullDeep);
  frame(b, [wing[0][1], wing[1][1], wing[2][1]], 0.34, hullLight);
  frame(b, [wing[1][1], wing[1][2]], 0.3, stitch);

  // Costuras de la piel, registros del bisel y dorsal en la cara de fuera.
  const plane: Panel = [wing[1][1], wing[2][1], wing[2][2], wing[1][2]], bevel: Panel = [wing[1][0], wing[2][0], wing[2][1], wing[1][1]];
  seam(b, plane, [0.05, 0.07, 0.94, 0.88], 0.3, stitch);
  for (const u of [0.18, 0.5, 0.78]) seam(b, bevel, [u, 0.46, u + 0.13, 0.98], 0.3, night);
  seam(b, [wing[0][1], wing[1][1], wing[1][2], wing[0][2]], [0.12, 0.44, 0.9, 0.94], 0.26, stitch);
  mark(b, '15', plane, [0.56, 0.48], v(1, 0, 0.1), 1.6, dark);
  b.lamp(32.6, 11.2, 22, 1, 0.8, 1.6, 0xff3a2a);

  // Panza y popa, con el hueco de los dos motores.
  const keel = [v(0, -3.6, -28), v(0, -4, -16), v(0, -3.8, -7), v(0, -3.4, 4), v(0, -1, 25)];
  for (let i = 0; i < 3; i++) b.both(keel[i], lip[i], lip[i + 1], keel[i + 1], night);
  b.both(keel[3], lip[3], v(9.6, 0.6, 25), keel[4], night);
  b.both(lip[3], v(12.6, -0.3, 2.4), v(9.6, 8.6, 25), v(9.6, 0.6, 25), night);
  b.both(tail[0], tail[1], v(3.2, 0, 25), keel[4], hullDark);
  b.both(tail[1], tail[2], v(6, 0.3, 25), v(3.2, 0, 25), hullDark);
  b.both(tail[2], tail[3], v(9.6, 0.6, 25), v(6, 0.3, 25), hullDark);
  frame(b, [tail[0], tail[1], tail[2], tail[3]], 0.7, hullDeep);
  b.boxes(0, 9.8, 26.2, 7, 1, 1, metalDark);
  for (let i = 0; i < 3; i++) b.boxes(0, 11.4 + i * 0.9, 26.4, 4 - i, 0.36, 0.8, i % 2 ? metalDark : dark);

  for (const { x, y, z, radius } of NOZZLES) darkNozzle(b, x, y, z, radius);
  return b.finish();
}

export const LECHUZA: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
