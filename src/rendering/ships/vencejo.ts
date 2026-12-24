import type * as THREE from 'three';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Nozzle, Section, ShipDesign, Turn } from './shipBuilder';
import { ShipBuilder, outline, v } from './shipBuilder';

const NOZZLES: readonly Nozzle[] = [
  { x: -11, y: 9.4, z: 29.5, radius: 2.9 },
  { x: 11, y: 9.4, z: 29.5, radius: 2.9 },
  { x: -11, y: 0.4, z: 29.5, radius: 2.9 },
  { x: 11, y: 0.4, z: 29.5, radius: 2.9 },
];

/** Un ala del aspa: de la raíz a la punta, con su altura y sus bordes. */
interface Blade { readonly rootY: number; readonly tipY: number; readonly tipX: number; readonly tone: 0 | 1 }

/**
 * Vencejo, caza de carreras: morro de pico plano, cuatro alas en aspa con flecha hacia delante y cuatro
 * motores redondos, uno en la raíz de cada ala, rematadas por lanzas con luz.
 */
function build(livery: Paint): THREE.BufferGeometry {
  const b = new ShipBuilder();
  const { hull, hullDeep, hullLight, accent } = livery;
  const { hullDark, cockpit, cockpitDeep, cockpitLight, metal, metalDark, dark, white } = PALETTE;

  // Fuselaje: pico ancho y plano que se vuelve casi cuadrado en la cola.
  const body: Section[] = [
    { z: -47, outline: outline(2.6, 1.9, 1.2, 0.4, 0.5) },
    { z: -44, outline: outline(3.3, 2.7, 1.3, -0.3, 0.45) },
    { z: -34, outline: outline(3.7, 3.8, 1.6, -1, 0.4) },
    { z: -32.5, outline: outline(4, 4.2, 1.7, -1.2, 0.4) },
    { z: -20, outline: outline(4.8, 5.8, 2.1, -1.8, 0.36) },
    { z: -8, outline: outline(6, 7.4, 2.6, -2.4, 0.34) },
    { z: 4, outline: outline(7, 9, 3, -2.9, 0.34) },
    { z: 18, outline: outline(7.2, 9.4, 3.2, -2.9, 0.34) },
    { z: 26, outline: outline(6.4, 8.4, 3.4, -2, 0.34) },
    { z: 28, outline: outline(5.2, 7.2, 3.4, -1, 0.34) },
  ];
  b.loft(body, (seg, strip) => {
    if (seg === 0) return metalDark;
    if (seg === 2) return accent;
    if (strip === 0) return seg === 1 ? hullLight : seg < 5 ? hull : hullDark;
    if (strip === 1) return seg === 1 ? hullLight : seg === 4 ? hullLight : hull;
    if (strip === 2) return seg > 5 ? hullDeep : seg === 3 ? hullLight : hull;
    return strip === 3 ? metalDark : strip === 4 ? hullDark : dark;
  });
  b.both(v(0, 7.2, 28), v(0, -1, 28), v(3.6, -1, 28), v(5.2, 3.4, 28), dark);
  for (let i = 0; i < 4; i++) b.boxes(0, 0.6 + i * 1.7, 28.4, 7.4 - i * 0.7, 0.6, 0.7, metal);

  // Sensores del pico y canards.
  b.boxes(1.5, 1.2, -48, 0.5, 0.5, 3.6, metal);
  b.lamp(0, 1.2, -47.3, 1.4, 0.6, 0.6, accent);
  b.plate([v(3.8, 2.2, -37), v(3.8, 2.2, -30), v(10.6, 3.2, -27.6), v(10.6, 3.2, -30.6)], 0.6, hullLight, metal, hullDark);
  b.plate([v(10.6, 3.2, -30.6), v(10.6, 3.2, -27.6), v(12, 4.4, -26.6), v(12, 4.4, -29)], 0.6, accent, metal);

  // Cabina facetada, con montantes y asiento del copiloto automático detrás.
  const glass: Section[] = [
    { z: -21, outline: [[0, 5.6], [0.9, 5.6], [2, 5.2]] },
    { z: -15, outline: [[0, 9.4], [1.7, 9], [3.2, 6.6]] },
    { z: -14.4, outline: [[0, 9.8], [1.9, 9.4], [3.5, 6.8]] },
    { z: -8, outline: [[0, 11.4], [2.2, 10.9], [4, 7.6]] },
    { z: -7.2, outline: [[0, 11.8], [2.4, 11.3], [4.3, 7.8]] },
    { z: 1, outline: [[0, 11.7], [2.3, 11.2], [4.2, 8.6]] },
    { z: 9, outline: [[0, 10.6], [1.6, 10.3], [3, 9.2]] },
  ];
  b.loft(glass, (seg, strip) => {
    if (seg === 1 || seg === 3) return hullDark;
    if (seg === 5) return strip === 0 ? hull : hullDeep;
    return seg === 0 ? cockpitLight : strip === 0 ? cockpit : cockpitDeep;
  });
  // Cúpula de navegación, con visor encendido.
  b.turned(0, 0, [[6.6, 0.2], [7.4, 0.2]], 4, () => dark, false);
  const dome: ReadonlyArray<readonly [number, number]> = [[2.6, 10], [2.5, 11.4], [1.8, 12.6], [0.7, 13.2]];
  for (let k = 0; k < dome.length - 1; k++) {
    for (let i = 0; i < 10; i++) {
      const at = ([r, y]: readonly [number, number], n: number): ReturnType<typeof v> => v(Math.cos((n / 10) * Math.PI * 2) * r, y, 12.5 + Math.sin((n / 10) * Math.PI * 2) * r);
      b.quad(at(dome[k], i), at(dome[k + 1], i), at(dome[k + 1], i + 1), at(dome[k], i + 1), k === 0 ? (i % 3 ? metal : accent) : k === 1 ? hullLight : metal);
    }
  }
  b.lamp(0, 11.9, 10.2, 1.2, 0.5, 0.5, 0x7fe8ff);
  // Espinazo de tuberías y maquinaria.
  b.boxes(2.9, 9.4, 15, 0.8, 0.8, 18, metal, metal);
  b.greebles([0.2, 2.4], [16, 25], 9, 9, 21, [metalDark, metal, hullDark]);
  b.number('12', v(-2.1, 4.35, -30.4), v(0.78, 0, 0), v(0, -0.14, -0.9).scale(-1), hullDark);

  // Motores: cilindro con toma, collarín y anillos.
  const engine: readonly Turn[] = [[-7, 2.5], [-8.6, 3.3], [-8.2, 3.9], [-4, 4.2], [-3.4, 4.5], [0, 4.5], [0.6, 4.1], [12, 4.3], [12.6, 4.6], [16, 4.6], [16.6, 4], [24, 3.5], [27, 3.9]];
  for (const n of NOZZLES.filter((z) => z.x > 0)) {
    b.turned(n.x, n.y, engine, 12, (seg, face) => {
      if (seg < 2) return metal;
      if (seg === 4) return accent;
      if (seg === 8) return hullDark;
      if (seg > 9) return face % 2 ? metalDark : metal;
      return seg === 6 ? (face % 4 === 1 ? hullLight : hull) : face % 3 ? hullDeep : hullDark;
    });
    // Compresor hundido en la toma.
    b.turned(n.x, n.y, [[-6.6, 2.6], [-6.4, 1], [-8.2, 0.1]], 12, (seg, face) => (seg ? metal : face % 2 ? dark : metalDark));
    b.lamp(n.x, n.y, -6.2, 1.2, 1.2, 0.3, 0xffa04a);
  }

  // Alas en aspa: raíz junto al motor, punta adelantada.
  const blade = ({ rootY, tipY, tipX, tone }: Blade): void => {
    const at = (k: number, z: number, lift = 0): ReturnType<typeof v> => v(13.6 + (tipX - 13.6) * k, rootY + (tipY - rootY) * k + lift, z);
    const front = (k: number): number => 2 - 9 * k, back = (k: number): number => 23 - 13 * k;
    const cuts = [0, 0.16, 0.6, 0.72, 1], paint = tone ? [hullDark, hull, accent, hullLight] : [hullDark, hullDeep, accent, hullDark];
    for (let i = 0; i < 4; i++) {
      const [k0, k1] = [cuts[i], cuts[i + 1]];
      b.both(at(k0, front(k0) + 2, 0.6), at(k0, back(k0), 0.6), at(k1, back(k1), 0.6), at(k1, front(k1) + 2, 0.6), paint[i]);
      b.both(at(k0, front(k0) + 2, -0.6), at(k0, back(k0), -0.6), at(k1, back(k1), -0.6), at(k1, front(k1) + 2, -0.6), tone ? hullDark : paint[i]);
      b.both(at(k0, front(k0)), at(k0, front(k0) + 2, 0.6), at(k1, front(k1) + 2, 0.6), at(k1, front(k1)), metal);
      b.both(at(k0, front(k0)), at(k0, front(k0) + 2, -0.6), at(k1, front(k1) + 2, -0.6), at(k1, front(k1)), metalDark);
      b.both(at(k0, back(k0), 0.6), at(k0, back(k0), -0.6), at(k1, back(k1), -0.6), at(k1, back(k1), 0.6), i === 1 ? metal : dark);
    }
    // Alerón articulado, conductos y luz de borde.
    b.both(at(0.2, 17.6, 0.75), at(0.2, 18.2, 0.75), at(0.58, 13.6, 0.75), at(0.58, 13, 0.75), dark);
    b.beam(at(0.05, 8, 0.9), at(0.95, 0.5, 0.9), 0.7, 0.5, metalDark);
    b.beam(at(0.05, 10, 0.9), at(0.95, 2.5, 0.9), 0.4, 0.4, metal);
    // Lanza de la punta.
    const y = tipY;
    b.turned(tipX, y, [[-24, 0.35], [-23.6, 0.8], [-22, 0.8], [-21.6, 0.45], [-9, 0.5], [-8.4, 1.2], [2, 1.5], [11, 1.3], [13, 0.5]], 8, (seg) => (seg < 3 ? metal : seg === 3 ? metalDark : seg === 5 ? accent : seg === 6 ? hull : hullDark));
    b.lamp(tipX, y, -16, 1.15, 1.15, 5.5, tone ? 0xff5a3c : 0xffb347);
    b.lamp(tipX, y, 13.2, 1, 1, 0.6, tone ? 0xff2a2a : 0xffffff);
  };
  blade({ rootY: 11.4, tipY: 18.2, tipX: 28.5, tone: 1 });
  blade({ rootY: -0.8, tipY: -4.4, tipX: 25, tone: 0 });
  b.number('12', v(17.2, 13.5, 6), v(1.05, 0.48, -0.1), v(0, 0, 1.15), white);

  // Riostras entre los motores de cada lado.
  for (const z of [2, 20]) b.boxes(11, 5, z, 1.6, 5, 2.4, metalDark, metal);
  b.boxes(8, 5, 12, 3, 6.5, 13, hullDark, metalDark);
  b.greebles([6.9, 9.4], [4, 22], 8.2, 10, 5, [metalDark, metal, dark]);

  for (const n of NOZZLES) b.nozzle(n.x, n.y, n.z, n.radius);
  return b.finish();
}

/** Blanco de caza con franjas naranjas. */
const PAINT: Paint = { hull: 0xe9ecf2, hullDeep: 0x8d96ab, hullLight: 0x3a4156, accent: 0xff6a2b };

export const VENCEJO: ShipDesign = { nozzles: NOZZLES, paint: PAINT, build };
