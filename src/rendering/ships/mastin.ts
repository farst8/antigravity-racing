import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { EngineBar, Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, outline, podOutline, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -10.5, y: 3.4, z: 31, radius: 6 },
  { x: 10.5, y: 3.4, z: 31, radius: 6 },
  { x: -23.5, y: 1.6, z: 26.5, radius: 2.2 },
  { x: 23.5, y: 1.6, z: 26.5, radius: 2.2 },
];

const BAR: EngineBar = { y: 12.6, z: 28, halfWidth: 17, halfHeight: 1.5 };

/**
 * Mastín, la pesada: casco ancho y chato, mandíbula doble en el morro, blindaje lateral en placas
 * y dos motores enormes. Se lee como un ariete incluso de lejos.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  const body: Section[] = [
    { z: -29, outline: outline(9.5, 3.4, 1.2, -1.8, 0.4) },
    { z: -20, outline: outline(12.5, 6.4, 2, -2.8, 0.4) },
    { z: -8, outline: outline(15.5, 9.2, 2.8, -3.6, 0.38) },
    { z: 6, outline: outline(17, 10.4, 3.2, -4, 0.36) },
    { z: 18, outline: outline(16.4, 10, 3.2, -3.6, 0.36) },
    { z: 25, outline: outline(14.5, 8.8, 3.2, -2.4, 0.36) },
  ];
  b.loft(body, (seg, strip) => {
    if (strip === 0) return seg === 0 ? accent : seg === 1 ? hull : hullDark;
    if (strip === 1) return seg === 3 ? hullLight : hull;
    if (strip === 2) return seg % 2 ? hullDeep : hull;
    return strip === 3 ? metalDark : strip === 4 ? hullDark : dark;
  });
  b.both(v(0, 8.8, 25), v(0, -2.4, 25), v(10, -2.4, 25), v(14.5, 3.2, 25), metalDark);

  // Morro: rejilla hundida entre dos quijadas que sobresalen.
  b.both(v(0, 3.4, -29), v(9.5, 1.8, -29), v(9.5, 0.4, -29), v(0, -1.8, -29), dark);
  for (let i = 0; i < 3; i++) b.boxes(2 + i * 2.6, 0.7, -29.4, 0.7, 3.6 - i * 0.6, 0.8, metal);
  const jaw: Section[] = [
    { z: -40, outline: podOutline(1.1, 2, -0.4) },
    { z: -35, outline: podOutline(2.5, 3.6, -1.6) },
    { z: -26, outline: podOutline(3.7, 5.2, -2.6) },
    { z: -13, outline: podOutline(3.9, 6.6, -3) },
    { z: -6, outline: podOutline(3, 6, -2.4) },
  ];
  b.pods(jaw, 13.5, (seg, strip) => (strip >= 3 ? hullDark : seg === 0 ? hullLight : seg === 2 ? hullDeep : strip === 0 ? accent : hull));

  // Cabina baja y ancha, metida entre los hombros del casco.
  const glass: Section[] = [
    { z: -15, outline: [[0, 7.2], [2, 7.2], [4.4, 6.6]] },
    { z: -8, outline: [[0, 11.6], [3.2, 11.2], [6, 8.6]] },
    { z: -1, outline: [[0, 12.8], [3.6, 12.3], [6.4, 9.6]] },
    { z: 0.4, outline: [[0, 13.3], [3.9, 12.8], [6.8, 9.9]] },
    { z: 9, outline: [[0, 12.4], [3.2, 12], [5.6, 10.2]] },
  ];
  b.loft(glass, (seg, strip) => (seg === 3 ? (strip === 0 ? hull : hullDeep) : seg === 2 ? hullDark : seg === 0 ? cockpitLight : strip === 0 ? cockpit : cockpitDeep));

  // Lomo: bloque de refrigeración con aletas y tapa.
  b.boxes(0, 11.4, 14, 9, 3.4, 9, hullDark, metalDark);
  for (let i = 0; i < 5; i++) b.boxes(0, 13.6, 10.4 + i * 1.8, 8, 1.2, 0.8, metal);
  b.boxes(8.6, 10.2, 8, 3.4, 0.9, 7, dark);

  // Blindaje: tres placas solapadas por costado sobre una góndola cuadrada.
  const flank: Section[] = [
    { z: -19, outline: podOutline(2.6, 3.4, -1.4) },
    { z: -11, outline: podOutline(5.2, 6.4, -3.2) },
    { z: 14, outline: podOutline(5.6, 7, -3.4) },
    { z: 24, outline: podOutline(4.2, 5.4, -2.2) },
  ];
  b.pods(flank, 22, (seg, strip) => (strip >= 3 ? hullDark : seg === 0 ? metal : strip === 0 ? hullDeep : hullDark));
  b.both(v(17.8, 4.4, 24), v(17.8, -1.4, 24), v(26.2, -1.4, 24), v(26.2, 4.4, 24), dark);
  for (let i = 0; i < 3; i++) {
    const z = -12 + i * 11.5, paint = i === 1 ? hullLight : hull;
    b.plate([v(17.4, 7.9 + i * 0.3, z), v(17.4, 8.3 + i * 0.3, z + 10.4), v(27.4, 6.1 + i * 0.3, z + 10.4), v(26.6, 5.7 + i * 0.3, z + 1.6)], 1.1, paint, metalDark);
    b.plate([v(28.2, 5.4 + i * 0.3, z + 1.8), v(28.4, 5.7 + i * 0.3, z + 10.2), v(28.4, -1.6, z + 9.4), v(28.2, -1.4, z + 2.8)], 0.01, i === 1 ? accent : hullDeep, metalDark);
    b.boxes(27.6, 2, z + 6, 0.9, 6.2, 7.6, i === 1 ? accent : hullDeep, metal);
  }
  b.boxes(22, 7.4, -13.6, 2.2, 0.6, 2.2, white);

  // Motores: dos cilindros que ocupan media trasera.
  const drum: Section[] = [
    { z: 8, outline: podOutline(5.4, 9.4, -2.6) },
    { z: 14, outline: podOutline(7.4, 11.2, -4.2) },
    { z: 23, outline: podOutline(7.6, 11.4, -4.4) },
    { z: 27, outline: podOutline(6.8, 10.4, -3.6) },
  ];
  b.pods(drum, 10.5, (seg, strip) => (strip >= 3 ? dark : seg === 1 ? (strip === 0 ? hullLight : hull) : seg === 0 ? hullDark : metal));

  // Alerón corto y grueso sobre dos pilares.
  b.both(v(12.6, 9.5, 17), v(12.6, 9.5, 24), v(14.4, 17, 29.5), v(14.4, 17, 24.5), hullDeep);
  b.both(v(11, 9.5, 17), v(11, 9.5, 24), v(12.8, 17, 29.5), v(12.8, 17, 24.5), hullDark);
  b.plate([v(0, 17.6, 22.5), v(0, 18.6, 31), v(15, 18.4, 31), v(15, 17.4, 22.5)], 1.3, hull, dark, hullDark);
  b.plate([v(15, 17.4, 22.5), v(15, 18.4, 31), v(21, 16.4, 32.5), v(20, 15.6, 25.5)], 1.3, accent, dark, hullDark);

  // Dorsal en el alerón, maquinaria del lomo, faros en las quijadas y luces de gálibo.
  b.number('21', v(-4, 17.85, 23.4), v(1.7, 0, 0), v(0, 0.2, 1.7), hullLight);
  b.greebles([9.6, 13.4], [4, 7.6], 10, 6, 52, [metal, metalDark, dark]);
  b.greebles([1, 6.4], [19, 24.4], 9.6, 8, 53, [metal, metalDark, hullDark]);
  b.lamp(13.5, 0.9, -39.8, 1.6, 1, 0.6, 0xfff0c8);
  b.lamp(11.2, 2.8, -29.2, 1.6, 0.9, 0.6, 0xffb347);
  for (let i = 0; i < 3; i++) b.lamp(28.3, 2, -6 + i * 11.5, 0.6, 0.9, 4.6, i === 1 ? 0xfff0c8 : 0xffa04a);
  b.lamp(20.6, 16.6, 32.2, 1.4, 0.7, 0.7, 0xff2a2a);
  // Barra antivuelco, tubos de escape altos y enganches.
  b.pipe([v(7, 10, 1), v(6.6, 14.4, 2.6), v(0, 15.4, 2.6)], 0.9, metal);
  b.lamp(3, 16.2, 2.4, 1.6, 0.8, 0.8, 0xfff0c8);
  b.pipe([v(16.6, 9.6, 6), v(17.6, 12, 9), v(17.8, 12.4, 17), v(18.4, 13.8, 21)], 1.5, metalDark);
  for (let i = 0; i < 4; i++) b.boxes(12, 7.9 + i * 0.55, -16 + i * 3.2, 4.4, 0.7, 1, metalDark);

  b.engineBar(BAR);
  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);
  return b.finish();
}

/** Negro con las aristas rojas. */
const PAINT: Paint = { hull: 0x343b52, hullDeep: 0x1c2133, hullLight: 0xc9d0e0, accent: 0xff3b3c };

export const MASTIN: ShipDesign = { nozzles: NOZZLES, bar: BAR, paint: PAINT, build };
