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

/**
 * La vuelta, en partes del eje y de la horquilla del fondo a casa. Hasta `EYE` baja en espiral desde lo alto, boca abajo, dando solo medio giro, y
 * entra derecha en el hueco de la hélice; por él va hasta `EXIT`, con los rivales de la ida girando alrededor, y de ahí se aparta hasta la recta de casa, que empieza en `HOME`.
 */
const EYE = 0.63, EXIT = 0.33, HOME = 0.09;
/** De dónde a dónde del eje se corre por dentro de la hélice. */
export const EYE_SPAN = [HELIX.length * 0.31, HELIX.length * 0.76] as const;
/** Dentro del hueco serpentea lo justo: quien conozca la línea lo cruza casi recto. Ondas enteras, lo que se aparta del eje y lo que se inclina hacia dentro. */
const SWAY = { waves: 2, reach: 170, lean: 0.03 } as const;
/** Lo que se tumba en la curva abierta con la que se separa del eje, en vueltas. */
const SWEEP_LEAN = 0.045;

/** Paso de 0 a 1 sin tirones ni al empezar ni al acabar. */
const ease = (t: number): number => { const u = clamp(t, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };

/** Un punto de un ramal, a `turns` vueltas y a `r` del eje; `lean`, cuánto se aparta su techo de mirar al eje, en vueltas. */
function strand(f: number, turns: number, r: number, lean: number): DrawnPoint {
  // Ángulo desde abajo: 0 es el fondo de la hélice, un cuarto un lado, medio la parte de arriba.
  const a = turns * Math.PI * 2, b = a + lean * Math.PI * 2;
  return { x: f * HELIX.length, y: HELIX.height - exact.cos(a) * r, z: exact.sin(a) * r, up: new Vec3(0, exact.cos(b), -exact.sin(b)) };
}

/** Por dónde mira el techo del ramal de ida, en vueltas respecto al eje: 0 se corre por dentro, aplastado; 0.25 o -0.25, de canto, y la misma vuelta es una curva a un lado. */
const OUT: Profile = [[0, 0.25], [0.2, 0.25], [0.33, 0], [0.5, 0], [0.62, -0.25], [0.74, -0.25], [0.88, 0], [1, 0]];

const going = (f: number): DrawnPoint => strand(f, turnsAt(f), profileAt(SPREAD, f), profileAt(OUT, f));
function returning(f: number): DrawnPoint {
  if (f >= EYE) { const t = ease((1 - f) / (1 - EYE)); return strand(f, TURNS[2][1] + 0.5 * (1 - t), profileAt(SPREAD, 1) * (1 - t), 0); }
  const x = f * HELIX.length, y = HELIX.height, turn = Math.PI * 2;
  if (f >= EXIT) {
    // Las ondas entran y salen poco a poco, para que las dos puntas empalmen con lo recto.
    const t = (EYE - f) / (EYE - EXIT), wave = exact.sin(t * SWAY.waves * turn) * ease(t * 5) * ease((1 - t) * 5), lean = -wave * SWAY.lean * turn;
    return { x, y, z: wave * SWAY.reach, up: new Vec3(0, exact.cos(lean), exact.sin(lean)) };
  }
  const t = clamp((EXIT - f) / (EXIT - HOME), 0, 1), lean = exact.sin(t * turn) * SWEEP_LEAN * turn;
  return { x, y, z: ease(t) * profileAt(SPREAD, 0), up: new Vec3(0, exact.cos(lean), exact.sin(lean)) };
}

function outline(): DrawnPoint[] {
  const out: DrawnPoint[] = [], steps = Math.round(HELIX.length / STEP), start = Math.round(HELIX.start / STEP);
  for (let i = start; i <= steps; i++) out.push(going(i / steps));
  // Al fondo, medio looping: se sube por la pared y se vuelve por el ramal de arriba, boca abajo.
  const far = profileAt(SPREAD, 1), arc = Math.ceil((Math.PI * far) / STEP);
  for (let i = 1; i < arc; i++) {
    const a = (Math.PI * i) / arc, sin = exact.sin(a), cos = exact.cos(a);
    out.push({ x: HELIX.length + sin * far, y: HELIX.height - cos * far, z: 0, up: new Vec3(-sin, cos, 0) });
  }
  for (let i = steps; i >= 0; i--) out.push(returning(i / steps));
  // Y en casa, una horquilla llana.
  const home = profileAt(SPREAD, 0), bend = Math.ceil((Math.PI * home) / STEP), first = out[out.length - 1];
  for (let i = 1; i < bend; i++) {
    const a = (Math.PI * i) / bend;
    out.push({ x: -exact.sin(a) * home, y: first.y, z: exact.cos(a) * first.z, up: new Vec3(0, 1, 0) });
  }
  // La recta que queda hasta la salida: ahí forma la parrilla.
  for (let i = 0; i < start; i++) out.push(going(i / steps));
  return out;
}

/** Arco de la sección, en canal hondo: la nave se agarra a él también en el aire. */
const GUTTER = 1.4;

const pad = (at: number, lateral: number): ZoneSpec => ({ at, length: 170, lateral, halfWidth: 60 });

/**
 * Un ramal que se enrosca alrededor de un eje, como los de una cadena de ADN, y una vuelta que pasa por dentro. La ida casi no tiene curvas
 * dibujadas: la curva es siempre la de la hélice, y lo que cambia es de qué lado la toma la pista, aplastado contra el suelo o de canto. Medio
 * looping al fondo, medio giro para ponerse derecho, y a casa por el hueco de la hélice, a toda velocidad y con los rivales de la ida dando
 * vueltas alrededor. La torsión como recurso viene de los trazados del original (course.c, Course_SplineGetBasis); la forma es propia.
 */
export const HELIX_CIRCUIT: CircuitSpec = {
  corners: { drawn: outline() },
  startAt: 0,
  heights: [[0, 0], [1, 0]],
  halfWidths: [
    [0, 330], [0.041, 300], [0.373, 300], [0.409, 400], [0.451, 400], [0.492, 310], [0.76, 310], [0.79, 330],
    [0.845, 330], [0.891, 480], [0.938, 480], [0.969, 330], [1, 330],
  ],
  bends: [
    [0, 0], [0.073, 0], [0.098, GUTTER], [0.171, GUTTER], [0.202, 0], [0.3, 0], [0.316, GUTTER], [0.358, GUTTER], [0.378, 0], [1, 0],
  ],
  maxBank: 0,
  padsToScale: true,
  boostPads: [
    pad(0.025, 0),
    // Por dentro: uno a cada lado, cruzando la pista de punta a punta mientras gira.
    pad(0.098, 170), pad(0.135, -170), pad(0.171, 170),
    // De canto: el primero, por fuera de la curva, donde sobra pista; el segundo, por dentro.
    pad(0.234, -170), pad(0.282, 170),
    // Para subir el medio looping con fuerza, y otro ya boca abajo.
    pad(0.392, 0), pad(0.464, -190),
    // En el hueco, los cuatro sobre la línea recta que cruza las ondas: quien la clave los coge todos.
    pad(0.647, -120), pad(0.672, 130), pad(0.702, -130), pad(0.731, 120),
    // Y el último, por fuera antes de la horquilla.
    pad(0.853, -170),
  ],
  // Dos: una por la hélice y otra mientras se da el medio giro, cada una pegada a un borde.
  pits: [{ at: 0.307, length: 4300, lateral: -205, halfWidth: 80 }, { at: 0.51, length: 4300, lateral: 205, halfWidth: 80 }],
  open: [],
  clearance: 700,
};
