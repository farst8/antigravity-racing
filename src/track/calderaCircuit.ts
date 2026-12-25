import * as exact from '../math/exact';
import type { CircuitSpec, Corner, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

/** Por dónde se entra al cráter, ya lanzado hacia el sur, y los radios de la espiral: cada uno dura un sexto de vuelta y siempre a derechas. */
const ENTRY = { x: 4400, z: -1200 } as const;
const COILS = [4300, 4300, 4200, 4000, 3700, 3400, 3100, 2850, 2650] as const;
const SIXTH = Math.PI / 3;
/** Los arcos van uno a continuación de otro, sin recta entre medias: con el radio justo, el redondeo de los números no los dejaría caber. */
const SNUG = 0.99999;

/** La espiral, arco a arco, y la línea por la que se sale de ella: ya de cara al norte. */
function coils(): { readonly corners: readonly Corner[]; readonly exit: { readonly x: number; readonly z: number } } {
  const corners: Corner[] = [];
  let { x, z } = ENTRY, a = 0;
  // Rumbo: 0 es el sur (+z), y a derechas crece.
  for (const r of COILS) {
    const cut = r * exact.tan(SIXTH / 2);
    x -= exact.sin(a) * cut;
    z += exact.cos(a) * cut;
    corners.push({ x, z, radius: r * SNUG });
    a += SIXTH;
    x -= exact.sin(a) * cut;
    z += exact.cos(a) * cut;
  }
  return { corners, exit: { x, z } };
}
const spiral = coils();

/** Arco de la sección dentro del cráter: algo más de un cuarto de tubo. */
const CHANNEL = 2.1;

/**
 * El cráter de un volcán: vuelta y media en espiral hacia el fondo, por un canal como el de un trineo, con la cuesta tirando de la nave y los
 * arcos cada vez más cerrados. Arriba de la pared están los turbos y abajo, la energía. Del fondo se sale por un túnel de lava que pasa por
 * debajo de la propia espiral, y por fuera se vuelve a subir en zigzag, en curvas llanas y una con el peralte al revés. Trazado propio.
 */
export const CALDERA_CIRCUIT: CircuitSpec = {
  corners: [
    ...spiral.corners,
    // Por fuera, subida en zigzag hasta el borde: curvas de verdad, sin una sola inclinación que ayude.
    { x: spiral.exit.x, z: -7300, radius: 1500 },
    { x: -8400, z: -4300, radius: 1300 },
    { x: -9200, z: -8800, radius: 1200 },
    { x: -14300, z: -7200, radius: 1500 },
    { x: -13300, z: -12000, radius: 1900 },
    { x: ENTRY.x, z: -10000, radius: 2300 },
  ],
  startAt: 0.56,
  heights: [[0, 3700], [0.012, 3700], [0.1, 2650], [0.25, 1750], [0.42, 450], [0.53, 450], [0.62, 1250], [0.7, 1900], [0.76, 2700], [0.86, 2900], [0.93, 3700], [1, 3700]],
  halfWidths: [[0, 340], [0.02, 340], [0.07, 540], [0.4, 540], [0.45, 300], [0.53, 300], [0.56, 380], [0.75, 380], [0.8, 340], [1, 340]],
  // Dentro del cráter la calzada es un canal, como el de un trineo: cuanto más deprisa, más arriba de la pared.
  bends: [[0, 0], [0.02, 0], [0.07, CHANNEL], [0.4, CHANNEL], [0.45, 0], [1, 0]],
  maxBank: 0,
  banks: [[0, 0], [0.02, 0], [0.07, -1.1], [0.41, -1.1], [0.45, 0], [0.655, 0], [0.67, 0.2], [0.69, 0.2], [0.705, 0], [1, 0]],
  pull: 0.09,
  padsToScale: true,
  boostPads: [
    // Pared arriba, y uno de cada tres en el fondo del canal para quien baje a cruzar.
    pad(0.085, 260), pad(0.125, 300), pad(0.165, 0), pad(0.205, 300), pad(0.245, 320), pad(0.285, 0), pad(0.325, 320), pad(0.365, 300), pad(0.405, 60),
    // En el túnel, y luego uno por recta.
    pad(0.478, 100), pad(0.508, -100), pad(0.6, 0), pad(0.715, -170), pad(0.765, 170), pad(0.868, 0), pad(0.95, 150),
  ],
  pits: [{ at: 0.18, length: 4200, lateral: -330, halfWidth: 100 }, { at: 0.785, length: 4200, lateral: -245, halfWidth: 80 }],
  open: [],
  tunnels: [[0.462, 0.535]],
  clearance: 520,
};
