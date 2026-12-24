import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { EngineBar, Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, outline, podOutline, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -23.5, y: 6.4, z: 24.5, radius: 2 },
  { x: 23.5, y: 6.4, z: 24.5, radius: 2 },
  { x: 0, y: 3, z: 29.5, radius: 4.4 },
];

const BAR: EngineBar = { y: 8.6, z: 27.5, halfWidth: 9, halfHeight: 1.1 };

/**
 * Libélula, la ligera: fuselaje de aguja y dos pares de alas finas, uno en flecha hacia delante y
 * otro hacia atrás, con un motor central y dos pequeños en las puntas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  const body: Section[] = [
    { z: -44, outline: outline(0.5, 1.4, 1, 0.6) },
    { z: -34, outline: outline(1.9, 2.8, 1.4, 0) },
    { z: -20, outline: outline(3.6, 5, 2, -1) },
    { z: -8, outline: outline(5, 6.8, 2.6, -1.6) },
    { z: 6, outline: outline(5.6, 8, 3, -2) },
    { z: 17, outline: outline(5.9, 8.2, 3.2, -2) },
    { z: 26, outline: outline(5, 7, 3.2, -0.8) },
  ];
  b.loft(body, (seg, strip) => {
    if (strip === 0) return seg === 0 ? accent : seg < 3 ? hullLight : hullDark;
    if (strip === 1) return seg === 1 ? accent : hull;
    if (strip === 2) return seg > 3 ? hullDeep : hull;
    return strip === 3 ? metalDark : strip === 4 ? hullDark : dark;
  });
  b.both(v(0, 7, 26), v(0, -0.8, 26), v(3.5, -0.8, 26), v(5, 3.2, 26), metalDark);

  // Burbuja larga y estrecha.
  const glass: Section[] = [
    { z: -22, outline: [[0, 5.2], [0.4, 5.2], [1.4, 4.8]] },
    { z: -14, outline: [[0, 8.6], [1.5, 8.2], [2.8, 6]] },
    { z: -6, outline: [[0, 10.4], [1.9, 9.9], [3.4, 7]] },
    { z: 2, outline: [[0, 10.6], [1.9, 10.1], [3.4, 7.6]] },
    { z: 14, outline: [[0, 9.4], [1, 9.2], [2, 8.2]] },
  ];
  b.loft(glass, (seg, strip) => (seg === 3 ? (strip === 0 ? accent : hullDeep) : seg === 0 ? cockpitLight : strip === 0 ? cockpit : cockpitDeep));
  b.boxes(0, 10.2, -1, 4.2, 0.8, 1, hullDark);
  // Anillos de refuerzo del abdomen.
  for (let i = 0; i < 4; i++) b.boxes(0, 8.5 - i * 0.12, 10 + i * 3.6, 5.6, 1, 1.1, i % 2 ? metal : hullLight);
  b.both(v(4.6, 5.6, -11), v(7.4, 5, -7), v(7.4, 1.4, -7), v(4.6, 1, -11), dark);
  b.both(v(4.6, 5.6, -11), v(5.6, 6, 5), v(7.6, 4.8, 3), v(7.4, 5, -7), hullLight);
  b.both(v(7.4, 5, -7), v(7.6, 4.8, 3), v(7.6, 1.4, 3), v(7.4, 1.4, -7), hullDeep);

  // Alas delanteras: finas, en flecha invertida, con punta de color y borde metálico.
  b.plate([v(5, 5.2, -3), v(5, 5.4, 6), v(15.5, 6.8, -5.5), v(15.5, 6.8, -11.5)], 0.7, hull, metal, hullDark);
  b.plate([v(15.5, 6.8, -11.5), v(15.5, 6.8, -5.5), v(25.5, 8.4, -16), v(25.5, 8.4, -19)], 0.7, hullLight, metal, hullDark);
  b.plate([v(25.5, 8.4, -19), v(25.5, 8.4, -16), v(27.4, 10.8, -18.5), v(27.4, 10.8, -20.5)], 0.7, accent, metal);
  // Nervios, como en el ala de un insecto.
  b.both(v(6, 5.75, 1), v(6, 5.75, 1.7), v(24.5, 8.65, -17), v(24.5, 8.65, -17.6), hullDark);

  // Alas traseras: más anchas, hacia atrás, y rematadas por un motor pequeño.
  b.plate([v(5.4, 4.6, 7), v(5.4, 4.6, 21), v(14.5, 5.2, 24), v(14.5, 5.2, 13.5)], 0.8, hull, metal, hullDark);
  b.plate([v(14.5, 5.2, 13.5), v(14.5, 5.2, 24), v(22, 6, 25.5), v(22, 6, 18)], 0.8, hullLight, metal, hullDark);
  b.both(v(6, 4.95, 14), v(6, 4.95, 14.9), v(21.6, 6.35, 22.4), v(21.6, 6.35, 21.6), hullDark);
  b.both(v(9, 5.1, 9.5), v(9, 5.1, 21.5), v(10.4, 5.2, 22), v(10.4, 5.2, 10.4), accent);
  const tip: Section[] = [
    { z: 5, outline: podOutline(0.3, 6.6, 6.2) },
    { z: 12, outline: podOutline(1.7, 8, 4.8) },
    { z: 20, outline: podOutline(2.4, 8.7, 4.1) },
    { z: 23, outline: podOutline(2.2, 8.5, 4.3) },
  ];
  b.pods(tip, 23.5, (seg, strip) => (strip >= 3 ? hullDark : seg === 0 ? accent : seg === 2 ? metal : strip === 0 ? hullLight : hull));
  b.boxes(23.5, 9, 14, 0.8, 0.5, 3, white);

  // Cola en V sobre el motor central.
  b.both(v(2.6, 7.6, 14), v(2.6, 7.2, 26), v(11, 19, 34), v(11, 19, 28.5), hull);
  b.both(v(2, 7.6, 14), v(2, 7.2, 26), v(10.4, 19, 34), v(10.4, 19, 28.5), hullDeep);
  b.both(v(11, 19, 28.5), v(11, 19, 34), v(8.9, 16, 31.9), v(8.9, 16, 24.9), accent);
  b.both(v(2.6, 7.2, 26), v(2, 7.2, 26), v(10.4, 19, 34), v(11, 19, 34), dark);
  b.boxes(0, 3, 25.8, 10.5, 9, 2.4, metalDark, metal);

  // Abdomen luminoso, dorsal, luces de punta y varillas.
  for (let i = 0; i < 3; i++) b.lamp(0, 8.5 - i * 0.12, 11.8 + i * 3.6, 4.6, 0.8, 1.3, 0xa8ff6a);
  b.number('63', v(8.6, 5.72, -5.6), v(0.86, 0.13, -0.7), v(0, 0, 1.05), hullDark);
  b.lamp(27.4, 11.1, -19.4, 0.6, 0.6, 2, 0xa8ff6a);
  b.lamp(11, 19.2, 32.6, 0.6, 0.6, 2.6, 0xff2a2a);
  b.lamp(3.2, 2, -21.4, 0.6, 0.6, 2.4, 0xdff4ff);
  b.pipe([v(5.2, 7, 8), v(8.4, 6.6, 12), v(16, 6.4, 17), v(21.4, 7.2, 19)], 0.6, metal);
  b.greebles([5.8, 8.6], [10, 19], 5, 8, 54, [metal, metalDark, dark]);
  b.turned(9.4, 4.4, [[-9.6, 0.4], [-8, 1], [2, 1.2], [6, 0.6]], 8, (seg, face) => (seg === 1 ? (face % 2 ? metal : metalDark) : hullDark));
  b.beam(v(1, 1, -40), v(3.4, 0.6, -46), 0.3, 0.3, metal);

  b.engineBar(BAR);
  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);
  return b.finish();
}

/** Turquesa irisado. */
const PAINT: Paint = { hull: 0x17b3b0, hullDeep: 0x0c6b72, hullLight: 0xf4f0e8, accent: 0xff8a3c };

export const LIBELULA: ShipDesign = { nozzles: NOZZLES, bar: BAR, paint: PAINT, build };
