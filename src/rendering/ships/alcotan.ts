import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { EngineBar, Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, outline, podOutline, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -20.5, y: 2.2, z: 29.5, radius: 3.7 },
  { x: 20.5, y: 2.2, z: 29.5, radius: 3.7 },
  { x: 0, y: 3.6, z: 27.5, radius: 2.5 },
];

const BAR: EngineBar = { y: 6.8, z: 28.5, halfWidth: 14.5, halfHeight: 1.5 };

/**
 * Alcotán, la equilibrada: fuselaje en cuña, dos góndolas adelantadas unidas por alas, toma de aire,
 * alerón trasero y tres toberas.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, metal, metalDark, dark, white } = PALETTE;

  // Fuselaje.
  const body: Section[] = [
    { z: -38, outline: outline(0.8, 0.6, 0.2, -0.2) },
    { z: -32, outline: outline(3.2, 2.4, 0.8, -1) },
    { z: -21, outline: outline(5.8, 4.8, 1.4, -2) },
    { z: -10, outline: outline(8.2, 6.6, 2, -2.8) },
    { z: 2, outline: outline(9.6, 7.6, 2.4, -3.2) },
    { z: 13, outline: outline(9.2, 8.2, 2.8, -3) },
    { z: 22, outline: outline(7, 7.6, 3, -1.6) },
    { z: 25, outline: outline(5.4, 6.6, 3.2, -0.4) },
  ];
  b.loft(body, (seg, strip) => {
    if (strip === 0) return seg < 3 ? hullLight : hullDark;
    if (strip === 1) return seg === 1 ? accent : hull;
    if (strip === 2) return seg === 3 ? hullLight : seg > 4 ? hullDeep : hull;
    if (strip === 3) return metalDark;
    return strip === 4 ? hullDark : dark;
  });
  // Tapa trasera.
  b.both(v(0, 6.6, 25), v(0, -0.4, 25), v(3.8, -0.4, 25), v(5.4, 3.2, 25), metalDark);

  // Cabina con marco: cristal facetado, arco central y carenado posterior.
  const glass: Section[] = [
    { z: -17, outline: [[0, 5.5], [0.5, 5.5], [1.6, 5.1]] },
    { z: -11, outline: [[0, 9], [1.8, 8.6], [3.4, 6.2]] },
    { z: -5, outline: [[0, 10.8], [2.3, 10.2], [4.2, 6.9]] },
    { z: -3.8, outline: [[0, 11.2], [2.6, 10.6], [4.6, 7]] },
    { z: 2.5, outline: [[0, 10.9], [2.4, 10.4], [4.4, 7.3]] },
    { z: 13, outline: [[0, 9.2], [1.2, 9], [2.4, 8]] },
  ];
  b.loft(glass, (seg, strip) => {
    if (seg === 2) return hullDark;
    if (seg === 4) return strip === 0 ? accent : hullDeep;
    return seg === 0 ? PALETTE.cockpitLight : strip === 0 ? cockpit : PALETTE.cockpitDeep;
  });
  // Nervio y toma de aire dorsal.
  b.boxes(0, 10.2, 11, 3.4, 2.6, 9, hullDeep, hull);
  b.boxes(0, 10.3, 6.4, 2.6, 1.9, 0.6, dark);
  // Rejillas de ventilación a ambos lados del lomo.
  for (let i = 0; i < 4; i++) b.boxes(4.6, 7.5 - i * 0.05, 9 + i * 2.6, 3, 0.7, 1.2, dark);
  // Tomas laterales junto a la cabina.
  b.both(v(7, 6, -7), v(10.6, 5.4, -4), v(10.6, 1.8, -4), v(7, 1.6, -7), dark);
  b.both(v(7, 6, -7), v(7.4, 6.6, 6), v(11, 5.6, 6), v(10.6, 5.4, -4), hullLight);
  b.both(v(10.6, 5.4, -4), v(11, 5.6, 6), v(10.6, 1.6, 6), v(10.6, 1.8, -4), hullDeep);

  // Alas: cara superior con franja, canto de ataque y cara inferior.
  const wing = (x0: number, x1: number, color: number): void => {
    const y = (x: number): number => 3.6 - (x - 8) * 0.12;
    const front = (x: number): number => -9 + (x - 8) * 0.35, back = (x: number): number => 19 + (x - 8) * 0.25;
    b.both(v(x0, y(x0) + 0.9, front(x0) + 2.5), v(x0, y(x0) + 0.9, back(x0)), v(x1, y(x1) + 0.9, back(x1)), v(x1, y(x1) + 0.9, front(x1) + 2.5), color);
    b.both(v(x0, y(x0), front(x0)), v(x0, y(x0) + 0.9, front(x0) + 2.5), v(x1, y(x1) + 0.9, front(x1) + 2.5), v(x1, y(x1), front(x1)), metal);
    b.both(v(x0, y(x0) - 1, front(x0) + 2), v(x1, y(x1) - 1, front(x1) + 2), v(x1, y(x1) - 1, back(x1)), v(x0, y(x0) - 1, back(x0)), hullDark);
    b.both(v(x0, y(x0) + 0.9, back(x0)), v(x0, y(x0) - 1, back(x0)), v(x1, y(x1) - 1, back(x1)), v(x1, y(x1) + 0.9, back(x1)), dark);
  };
  wing(8, 11.5, hullDark);
  wing(11.5, 12.6, accent);
  wing(12.6, 17, hullLight);
  // Líneas de panel y trampillas del ala.
  b.boxes(14.6, 4.2, 5, 3.2, 0.3, 0.45, hullDark);
  b.boxes(14.6, 4.2, 12, 3.2, 0.3, 0.45, hullDark);
  b.boxes(14.4, 4.3, 8.5, 2, 0.4, 3, metal);

  // Góndolas.
  const pod: Section[] = [
    { z: -27, outline: podOutline(0.5, 2, 1.2) },
    { z: -20, outline: podOutline(2.4, 3.8, -0.2) },
    { z: -10, outline: podOutline(4.1, 5.8, -1.6) },
    { z: -8.5, outline: podOutline(4.6, 6.4, -2) },
    { z: 4, outline: podOutline(5.1, 7.4, -2.6) },
    { z: 6, outline: podOutline(5.1, 7.4, -2.6) },
    { z: 17, outline: podOutline(4.9, 7, -2.4) },
    { z: 25, outline: podOutline(4.4, 6.2, -1.6) },
  ];
  const podColor = (seg: number, strip: number): number => {
    if (strip >= 3) return seg < 2 ? hullDark : dark;
    if (seg === 0) return hullLight;
    if (seg === 2 || seg === 4) return seg === 2 ? metalDark : accent;
    if (seg === 6) return metal;
    if (strip === 2) return seg === 3 ? hullDeep : hullDark;
    return strip === 0 && seg === 3 ? hullLight : hull;
  };
  b.pods(pod, 20.5, podColor);
  b.both(v(16.1, 5, 25), v(16.1, -1, 25), v(24.9, -1, 25), v(24.9, 5, 25), dark);
  // Aletas de refrigeración, luces de posición y estribos exteriores.
  for (let i = 0; i < 5; i++) b.boxes(20.5, 7.4, 8.5 + i * 1.8, 5, 0.9, 0.8, metalDark);
  b.boxes(25.8, 2, -2, 0.6, 1.4, 5, accent);
  b.boxes(25.6, 1.4, 11, 1.4, 2.4, 10, hullDark, metal);
  b.boxes(20.5, 7.9, -4, 1.6, 0.5, 4.5, white);

  // Derivas inclinadas y alerón trasero que las une.
  const fin = (z: number, y: number, x: number): ReturnType<typeof v> => v(x, y, z);
  b.both(fin(10, 6.6, 21.4), fin(25, 6.6, 21.4), fin(32, 17.6, 24.4), fin(25, 17.6, 24.4), hull);
  b.both(fin(10, 6.6, 20.4), fin(25, 17.6, 23.6), fin(32, 17.6, 23.6), fin(25, 6.6, 20.4), hullDeep);
  b.both(fin(25, 17.6, 24.5), fin(32, 17.6, 24.5), fin(29.8, 14.2, 23.6), fin(22, 14.2, 23.6), accent);
  b.both(fin(25, 6.6, 21.4), fin(25, 6.6, 20.4), fin(32, 17.6, 23.6), fin(32, 17.6, 24.4), dark);
  const spoiler = (x0: number, x1: number, color: number): void => {
    const y = (x: number): number => 13 + x * 0.09;
    b.both(v(x0, y(x0) + 0.8, 23), v(x0, y(x0) + 1.6, 30), v(x1, y(x1) + 1.6, 30), v(x1, y(x1) + 0.8, 23), color);
    b.both(v(x0, y(x0), 23), v(x1, y(x1), 23), v(x1, y(x1) + 0.6, 30), v(x0, y(x0) + 0.6, 30), hullDark);
    b.both(v(x0, y(x0) + 1.6, 30), v(x0, y(x0) + 0.6, 30), v(x1, y(x1) + 0.6, 30), v(x1, y(x1) + 1.6, 30), dark);
  };
  spoiler(0, 6, hullLight);
  spoiler(6, 8, accent);
  spoiler(8, 22.6, hull);
  // Soportes del alerón y bloque motor central.
  b.both(v(4.4, 6.6, 18), v(4.4, 6.6, 23.5), v(5, 13.6, 28.5), v(5, 13.4, 24.5), metalDark);
  b.boxes(0, 3.4, 24.5, 8, 5.4, 3, metalDark, metal);
  b.boxes(6.4, 3.4, 23.5, 1.6, 1.6, 6, metal);

  // Dorsal en el alerón, maquinaria entre el fuselaje y las góndolas, y luces.
  b.number('05', v(10.4, 15.25, 23.4), v(1.15, 0.104, 0), v(0, 0.114, 1.4), white);
  b.greebles([8.4, 11.2], [-1, 16], 4.4, 11, 51, [metal, metalDark, hullDark, dark]);
  b.boxes(3.2, 8.4, 19, 1, 0.9, 9, metal);
  b.lamp(20.5, 1.8, -27, 1.2, 0.8, 0.8, 0xdff4ff);
  b.lamp(25.9, 2, -2, 0.7, 0.8, 4.4, accent);
  b.lamp(24.4, 17.9, 30.4, 0.8, 0.7, 2.4, 0xff2a2a);
  b.lamp(5.7, 1.3, -21.5, 0.5, 0.6, 5, 0x7fe8ff);
  b.lamp(0, 10.9, 14.8, 1.8, 0.7, 0.6, 0xffb347);
  // Cañones de aire del morro y sondas.
  b.beam(v(3, 0.6, -33), v(3.4, 0.6, -41), 0.5, 0.5, metal);
  b.turned(16.4, 2.4, [[-13, 0.5], [-12, 1.1], [-7, 1.2], [-6, 0.7]], 8, (seg) => (seg === 1 ? metal : metalDark));

  b.engineBar(BAR);
  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);

  return b.finish();
}

/** Rojo de carreras. */
const PAINT: Paint = { hull: PALETTE.hull, hullDeep: PALETTE.hullDeep, hullLight: PALETTE.hullLight, accent: PALETTE.accent };

export const ALCOTAN: ShipDesign = { nozzles: NOZZLES, bar: BAR, paint: PAINT, build };
