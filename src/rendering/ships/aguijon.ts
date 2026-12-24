import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Nozzle, Section, ShipDesign } from './shipBuilder';
import { ShipBuilder, outline, v } from './shipBuilder';

const JET: Nozzle = { x: 0, y: 6.4, z: 37, radius: 7.2 };

/**
 * Aguijón, dragster de plusmarca: una aguja larguísima, la cabina casi sentada sobre un único reactor y tres
 * derivas. Todo lo que no es motor es para sujetarlo.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  // Aguja.
  const body: Section[] = [
    { z: -60, outline: outline(0.4, 1.2, 0.8, 0.4) },
    { z: -48, outline: outline(1.5, 2.2, 1, -0.2, 0.35) },
    { z: -46, outline: outline(1.8, 2.5, 1.1, -0.3, 0.35) },
    { z: -32, outline: outline(2.7, 3.6, 1.6, -0.9, 0.35) },
    { z: -14, outline: outline(3.8, 5.4, 2.2, -1.6, 0.35) },
    { z: -4, outline: outline(5, 7, 2.8, -2, 0.35) },
    { z: 6, outline: outline(6.4, 8.6, 3.4, -2.2, 0.35) },
    { z: 14, outline: outline(7.4, 9.6, 4, -1.8, 0.35) },
  ];
  b.loft(body, (seg, strip) => {
    if (seg === 0) return strip < 3 ? hullLight : metal;
    if (seg === 1) return accent;
    if (strip === 0) return seg === 3 ? hullLight : hull;
    if (strip === 1) return seg === 3 ? hullLight : hull;
    if (strip === 2) return seg % 2 ? hullDeep : hull;
    return strip === 3 ? metalDark : hullDark;
  });
  b.number('07', v(-1.35, 3.8, -29.4), v(0.5, 0, 0), v(0, 0.115, 1.12), hullDark);
  // Costuras y sujeciones de la aguja, y sonda del morro.
  for (const z of [-40, -26, -20]) b.boxes(0, 3.05 + (z + 40) * 0.08, z, 3.2, 0.5, 0.9, metalDark, metal);
  b.beam(v(0, 0.8, -60), v(0, 0.8, -68), 0.4, 0.4, metal, metal, false);
  b.lamp(0, 0.8, -68, 0.7, 0.7, 0.7, 0xff2a2a);

  // Eje delantero con patines de sustentación.
  b.beam(v(1.6, 1.2, -44), v(10, 0.2, -41), 1.6, 0.8, metal);
  b.beam(v(1.8, 1.2, -39), v(10, 0.2, -40), 0.9, 0.6, metalDark);
  b.turned(10.6, 0, [[-48, 0.3], [-45, 1.5], [-38, 1.9], [-33, 1.2], [-31, 0.3]], 8, (seg, face) => (seg === 1 ? hull : seg === 0 ? accent : face % 2 ? hullDark : hullDeep), true, 0.9);
  b.lamp(10.6, -1.6, -40, 1.6, 0.4, 7, 0x6fe9ff);
  b.both(v(10.6, 1.4, -42), v(10.6, 1.4, -34), v(11.6, 6.4, -31), v(11.6, 6.4, -34.6), hullLight);

  // Cabina retrasada: cristal pequeño, jaula antivuelco y reposacabezas.
  const glass: Section[] = [
    { z: -13, outline: [[0, 5.6], [0.8, 5.6], [2, 5]] },
    { z: -7, outline: [[0, 10], [1.7, 9.5], [3.4, 6.6]] },
    { z: -1, outline: [[0, 11.8], [2.1, 11.2], [4, 7.8]] },
    { z: 0, outline: [[0, 12.4], [2.4, 11.8], [4.4, 8]] },
    { z: 8, outline: [[0, 13.4], [2.4, 12.8], [4.8, 9.6]] },
  ];
  b.loft(glass, (seg, strip) => (seg === 2 ? hullDark : seg === 3 ? (strip === 0 ? hullLight : hull) : seg === 0 ? cockpitLight : strip === 0 ? cockpit : cockpitDeep));
  b.pipe([v(3.6, 8, -5), v(3, 12.6, -2), v(2.4, 14.4, 5), v(2.4, 14.4, 12)], 0.7, metal);

  // Reactor: tomas laterales, cuerpo, postcombustión y pétalos.
  const { y } = JET;
  b.turned(0, y, [[4, 8.2], [1.6, 9.4], [2.4, 10.4], [7, 10.8], [7.6, 11.2], [10.6, 11.2], [11.2, 10.6], [22, 10.4], [22.6, 11], [25, 11], [25.6, 9.8], [33, 9]], 18, (seg, face) => {
    if (seg < 2) return metal;
    if (seg === 4) return accent;
    if (seg === 6) return face % 6 === 1 ? hullLight : face % 6 === 4 ? hullDeep : hull;
    if (seg === 8) return hullDark;
    if (seg > 9) return face % 2 ? metal : metalDark;
    return metalDark;
  }, false);
  b.turned(0, y, [[4.4, 8.4], [4.6, 5.4]], 18, (_, face) => (face % 2 ? dark : metalDark), false);
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    b.box(c * 8.9, y + s * 8.9, 35, 1.7, 1.7, 5.4, i % 2 ? hullDark : metalDark, metal);
  }
  b.turned(0, y, [[29.4, 9.75], [30.4, 9.6]], 18, () => 0xff8a3c, false);
  // Costillas, conductos de combustible y bombas sobre el reactor.
  for (let i = 0; i < 7; i++) {
    const a = 0.45 + (i / 6) * (Math.PI - 0.9), c = Math.cos(a), s = Math.sin(a);
    b.beam(v(c * 11, y + s * 11, 9), v(c * 10.8, y + s * 10.8, 26), i % 2 ? 0.7 : 1.3, i % 2 ? 0.7 : 1, i % 2 ? metal : hullDark, i % 2 ? metal : metalDark, false);
  }
  b.pipe([v(4, 12.6, 6), v(6, 15.8, 10), v(6.4, 16, 16), v(5.4, 16.2, 23)], 1.1, accent);
  b.boxes(3.4, y + 11, 15, 3.4, 1.8, 5, metalDark, metal);
  b.greebles([1.6, 5], [12.6, 17.4], y + 11.9, 6, 61, [metal, hullDark, dark]);

  // Tres derivas: una vertical y dos caídas, con pesas de equilibrio en las puntas.
  const fin = (x: number): void => {
    b.both(v(x, y + 10, 12), v(x, y + 10, 30), v(x, 28, 41), v(x, 28, 34), x > 0 ? hull : hullDeep);
  };
  fin(0.5);
  b.both(v(0, y + 10, 12), v(0.5, y + 10, 12), v(0.5, 28, 34), v(0, 28, 34), metal);
  b.both(v(0, y + 10, 30), v(0.5, y + 10, 30), v(0.5, 28, 41), v(0, 28, 41), dark);
  b.both(v(0.6, 24.6, 30), v(0.6, 24.6, 38.8), v(0.6, 28, 41), v(0.6, 28, 34), accent);
  b.turned(0, 28.4, [[29, 0.2], [32, 1], [40, 1], [43, 0.4]], 8, (seg) => (seg === 1 ? hullLight : metal), false);
  b.lamp(0, 28.4, 43, 0.8, 0.8, 0.8, 0xff2a2a);
  b.plate([v(9.6, 5.4, 6), v(9.6, 5.4, 27), v(18, 3.2, 32), v(18, 3.2, 20)], 1, hull, metal, hullDark);
  b.plate([v(18, 3.2, 20), v(18, 3.2, 32), v(26, 1.2, 36.5), v(26, 1.2, 31)], 0.8, hullLight, metal, hullDark);
  b.both(v(10.4, 5.4, 22), v(10.4, 5.4, 23), v(24.4, 1.8, 34.4), v(24.4, 1.8, 33.8), hullDark);
  b.both(v(26, -2.4, 27), v(26, -2.4, 40), v(26.4, 6.4, 41), v(26.4, 6.4, 33), accent);
  b.both(v(26.5, 0.4, 30), v(26.5, 0.4, 39), v(26.6, 3.4, 40), v(26.6, 3.4, 32), hullDark);
  b.lamp(26.3, 6.6, 37, 0.7, 0.5, 6, 0xff5a3c);
  b.number('07', v(11.6, 5.35, 13), v(1.2, -0.31, 0), v(0, 0, 1.7), white);

  b.nozzle(JET.x, JET.y, JET.z, JET.radius);
  return b.finish();
}

/** Acero con avisos amarillos. */
const PAINT: Paint = { hull: 0xb4bfce, hullDeep: 0x3b4552, hullLight: 0xf4f7fb, accent: 0xffd21e };

export const AGUIJON: ShipDesign = { nozzles: [JET], paint: PAINT, build };
