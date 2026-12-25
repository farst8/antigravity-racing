import * as exact from '../math/exact';
import { Vec3, clamp, lerp } from '../math/vec3';
import type { CircuitSpec, DrawnPoint, Profile, ZoneSpec } from './circuitBuilder';
import { profileAt } from './circuitBuilder';

/** El eje va en línea recta, de la horquilla de casa (x = 0) a la del otro extremo, a esta altura sobre el punto más bajo que tocaría la hélice. */
export const HELIX = { length: 31500, height: 2600, start: 3600 } as const;
/** Lo que se separa del eje cada ramal, a lo largo de él: juntos en el medio y abiertos en las dos puntas, para que se pueda dar la vuelta. */
const SPREAD: Profile = [[0, 1900], [0.17, 1900], [0.34, 940], [0.76, 940], [1, 1750]];
/** Vueltas que da el ramal de ida alrededor del eje: sale a un lado y llega al otro extremo por debajo. El de vuelta va siempre enfrente. */
const TURNS: Profile = [[0, 0.75], [0.17, 0.75], [1, 3]];
const STEP = 40;

/** Entre dos puntos del perfil se va a paso constante salvo en las puntas, que se suavizan: con el de siempre se retorcería a tirones. */
function turnsAt(f: number): number {
  const [[, from], [start], [, to]] = TURNS, t = clamp((f - start) / (1 - start), 0, 1), ease = 0.22, whole = 1 - ease;
  const x = t < ease ? (t * t) / (2 * ease) : t > 1 - ease ? whole - exact.square(1 - t) / (2 * ease) : t - ease / 2;
  return lerp(from, to, x / whole);
}

/** Un punto de un ramal. `side` es 0 en el de ida y medio giro en el de vuelta; `lean`, cuánto se aparta su techo de mirar al eje, en vueltas. */
function strand(f: number, side: number, lean: number): DrawnPoint {
  // Ángulo desde abajo: 0 es el fondo de la hélice, un cuarto un lado, medio la parte de arriba.
  const a = (turnsAt(f) + side) * Math.PI * 2, r = profileAt(SPREAD, f), b = a + lean * Math.PI * 2;
  return { x: f * HELIX.length, y: HELIX.height - exact.cos(a) * r, z: exact.sin(a) * r, up: new Vec3(0, exact.cos(b), -exact.sin(b)) };
}

/**
 * Por dónde mira el techo de cada ramal, en vueltas respecto al eje: 0 se corre por dentro, aplastado; 0.25 o -0.25, de canto, y la
 * misma vuelta es una curva a un lado; 0.5, por fuera, y es una cresta que no se acaba.
 */
const OUT: Profile = [[0, 0.25], [0.2, 0.25], [0.33, 0], [0.5, 0], [0.62, -0.25], [0.74, -0.25], [0.88, 0], [1, 0]];
const BACK: Profile = [[0, -0.25], [0.2, -0.25], [0.36, -0.5], [0.66, -0.5], [0.86, 0], [1, 0]];

function outline(): DrawnPoint[] {
  const out: DrawnPoint[] = [], steps = Math.round(HELIX.length / STEP), start = Math.round(HELIX.start / STEP);
  for (let i = start; i <= steps; i++) out.push(strand(i / steps, 0, profileAt(OUT, i / steps)));
  // Al fondo, medio looping: se sube por la pared y se vuelve por el ramal de arriba, boca abajo.
  const far = profileAt(SPREAD, 1), arc = Math.ceil((Math.PI * far) / STEP);
  for (let i = 1; i < arc; i++) {
    const a = (Math.PI * i) / arc, sin = exact.sin(a), cos = exact.cos(a);
    out.push({ x: HELIX.length + sin * far, y: HELIX.height - cos * far, z: 0, up: new Vec3(-sin, cos, 0) });
  }
  for (let i = steps; i >= 0; i--) out.push(strand(i / steps, 0.5, profileAt(BACK, i / steps)));
  // Y en casa, una horquilla llana.
  const home = profileAt(SPREAD, 0), bend = Math.ceil((Math.PI * home) / STEP), first = out[out.length - 1];
  for (let i = 1; i < bend; i++) {
    const a = (Math.PI * i) / bend;
    out.push({ x: -exact.sin(a) * home, y: first.y, z: exact.cos(a) * first.z, up: new Vec3(0, 1, 0) });
  }
  // La recta que queda hasta la salida: ahí forma la parrilla.
  for (let i = 0; i < start; i++) out.push(strand(i / steps, 0, profileAt(OUT, i / steps)));
  return out;
}

/** Arco de la sección: en canal por dentro de la hélice, y en lomo por fuera. */
const GUTTER = 1.4, RIDGE = -1.5;

const pad = (at: number, lateral: number): ZoneSpec => ({ at, length: 170, lateral, halfWidth: 60 });

/**
 * Dos ramales que se enroscan alrededor del mismo eje, como los de una cadena de ADN: por uno se va y por el otro se vuelve. El
 * trazado casi no tiene curvas dibujadas: la curva es siempre la de la hélice, y lo que cambia es de qué lado la toma la pista. Con el
 * techo hacia el eje la nave va aplastada contra el suelo; de canto, es una curva larga; y por fuera, una cresta sin fin y sin muros
 * de la que sale despedido quien pase de unos 1200 km/h con el morro alto. Mientras se corre se ve a los rivales boca abajo en el
 * otro ramal. La torsión como recurso viene de los trazados del original (course.c, Course_SplineGetBasis); la forma es propia.
 */
export const HELIX_CIRCUIT: CircuitSpec = {
  corners: { drawn: outline() },
  startAt: 0,
  heights: [[0, 0], [1, 0]],
  halfWidths: [
    [0, 330], [0.04, 300], [0.36, 300], [0.395, 400], [0.435, 400], [0.475, 300], [0.58, 300], [0.605, 420], [0.735, 420], [0.785, 300],
    [0.85, 330], [0.895, 480], [0.94, 480], [0.97, 330], [1, 330],
  ],
  // Por dentro, la sección se cierra en canal; por fuera, se dobla al revés, en lomo. En los dos casos la nave se agarra a ella también en el aire.
  bends: [
    [0, 0], [0.07, 0], [0.095, GUTTER], [0.165, GUTTER], [0.195, 0], [0.29, 0], [0.305, GUTTER], [0.345, GUTTER], [0.365, 0],
    [0.465, 0], [0.485, GUTTER], [0.53, GUTTER], [0.545, 0], [0.55, 0], [0.572, RIDGE], [0.75, RIDGE], [0.775, 0], [1, 0],
  ],
  maxBank: 0,
  padsToScale: true,
  boostPads: [
    pad(0.024, 0),
    // Por dentro: uno a cada lado, cruzando la pista de punta a punta mientras gira.
    pad(0.095, 170), pad(0.13, -170), pad(0.165, 170),
    // De canto: el primero, por fuera de la curva, donde sobra pista; el segundo, por dentro.
    pad(0.226, -170), pad(0.272, 170),
    // Para subir el medio looping con fuerza, y otro ya boca abajo.
    pad(0.378, 0), pad(0.448, -190),
    // La tentación: justo antes de empezar a correr por fuera. Dentro de la cresta, dos más para quien la lleve controlada.
    pad(0.566, 0), pad(0.638, 130), pad(0.7, -130),
    pad(0.79, 0), pad(0.858, -170),
  ],
  // Dos, y las dos con la nave aplastada: antes y después del medio looping, cada una pegada a un borde.
  pits: [{ at: 0.296, length: 4300, lateral: -205, halfWidth: 80 }, { at: 0.482, length: 4300, lateral: 205, halfWidth: 80 }],
  open: [[0.615, 0.722]],
  clearance: 700,
};
