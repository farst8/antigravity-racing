import * as exact from '../math/exact';
import type { CircuitSpec, Corner, ZoneSpec } from './circuitBuilder';

const pad = (at: number, lateral: number, halfWidth = 66): ZoneSpec => ({ at, length: 170, lateral, halfWidth });

/** El árbol, en planta: su centro y los radios de la rampa que lo rodea, un sexto de vuelta cada uno y siempre a izquierdas. */
export const WORLDROOT = { x: 0, z: 0 } as const;
const COILS = [2900, 2850, 2800, 2750, 2700, 2700, 2700, 2700, 2700, 2700] as const;
const SIXTH = Math.PI / 3;
/** Los arcos van uno a continuación de otro, sin recta entre medias: con el radio justo, el redondeo de los números no los dejaría caber. */
const SNUG = 0.99999;

/** La rampa, arco a arco: entra por el este del árbol, hacia el norte. */
function coils(): { readonly corners: readonly Corner[]; readonly exit: { readonly x: number; readonly z: number } } {
  const corners: Corner[] = [];
  let x = 2900, z = 0, a = 0;
  // Rumbo: 0 es el norte (−z), y a izquierdas crece.
  for (const r of COILS) {
    const cut = r * exact.tan(SIXTH / 2);
    x -= exact.sin(a) * cut;
    z -= exact.cos(a) * cut;
    corners.push({ x, z, radius: r * SNUG });
    a += SIXTH;
    x -= exact.sin(a) * cut;
    z -= exact.cos(a) * cut;
  }
  return { corners, exit: { x, z } };
}
const climb = coils();

/** Tubo entero, y la canaleta de la rampa: algo menos de un cuarto. */
const TUBE = Math.PI * 2;
const GUTTER = 1.2;

/**
 * Un árbol tan grande que la pista le da vuelta y media para subir a la copa, tumbada hacia el tronco. Arriba da un rodeo entre las ramas,
 * entra en el tronco, que está hueco, y se tira por dentro de una de sus raíces: un tubo cuesta abajo que pasa entre dos vueltas de
 * la propia rampa y la escupe entre los helechos. Lo que se tarda en subir se baja en seis segundos. Trazado propio.
 */
export const WORLDROOT_CIRCUIT: CircuitSpec = {
  corners: [
    ...climb.corners,
    // Por la copa: media vuelta ancha hasta encarar el tronco.
    { x: 9000, z: climb.exit.z + (9000 - climb.exit.x) * exact.tan(Math.PI / 6), radius: 2300 },
    { x: 9000, z: 0, radius: 2300 },
    // La raíz sale al oeste. De ahí a la rampa, entre raíces, por ángulos.
    { x: -10200, z: 0, radius: 1900 },
    { x: -10200, z: 5800, radius: 1500 },
    { x: -4400, z: 5800, radius: 1500 },
    { x: -4400, z: 10600, radius: 1500 },
    { x: 2900, z: 10600, radius: 2200 },
  ],
  startAt: 0.3,
  // La rampa sube casi seguido; la raíz pasa por el este del árbol más alta que su segunda vuelta y por el oeste, entre la primera y la tercera.
  heights: [[0, 600], [0.07, 600], [0.38, 4700], [0.44, 5000], [0.52, 4700], [0.561, 4700], [0.746, 600], [0.8, 1000], [0.86, 600], [1, 600]],
  halfWidths: [[0, 330], [0.05, 330], [0.09, 430], [0.35, 430], [0.4, 330], [0.53, 330], [0.585, 700], [0.7, 700], [0.735, 330], [0.86, 380], [0.94, 340], [1, 330]],
  bends: [[0, 0], [0.05, 0], [0.09, GUTTER], [0.35, GUTTER], [0.385, 0], [0.548, 0], [0.59, TUBE], [0.695, TUBE], [0.728, 0], [1, 0]],
  maxBank: 0.5,
  // En la rampa, tumbada hacia el tronco; en el resto de curvas, un poco de ayuda arriba y ninguna abajo.
  banks: [[0, 0], [0.045, 0], [0.09, 0.75], [0.35, 0.75], [0.385, 0], [0.44, 0], [0.465, 0.3], [0.55, 0.3], [0.575, 0], [1, 0]],
  pull: 0.05,
  byPlan: true,
  padsToScale: true,
  boostPads: [
    pad(0.03, 0),
    // En la rampa, por fuera: arriba de la canaleta, donde solo sube quien va deprisa.
    pad(0.11, -230), pad(0.16, -250), pad(0.21, 0), pad(0.26, -250), pad(0.31, -230),
    pad(0.41, 0), pad(0.436, 0),
    // Por la raíz, en espiral.
    pad(0.59, 0), pad(0.61, 280), pad(0.63, 560), pad(0.65, -560), pad(0.67, -280), pad(0.69, 0),
    pad(0.765, 150), pad(0.82, -150), pad(0.885, 0), pad(0.985, -120),
  ],
  pits: [{ at: 0.395, length: 3400, lateral: -235, halfWidth: 80 }, { at: 0.905, length: 3400, lateral: 245, halfWidth: 80 }],
  open: [],
  clearance: 420,
};
