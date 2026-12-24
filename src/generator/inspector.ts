import type { MachineStats } from '../physics/machine';
import { BALANCED, computeStats } from '../physics/machine';
import { KMH_PER_UNIT } from '../physics/constants';
import { Vehicle } from '../physics/vehicle';
import { Autopilot } from '../track/autopilot';
import { CornerLimits } from '../track/cornerLimits';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';

/** Por qué no vale una pista. */
export type Fault = 'tight' | 'steep' | 'crossed' | 'lost';

const STEP = 200;
/** Radio de la curva más cerrada, y lo que puede medir el semiancho respecto a él: el borde de dentro no se dobla sobre sí mismo. */
const TIGHTEST = 860;
const FOLD = 0.55;
/** Cuesta más empinada, como seno del ángulo. */
const STEEPEST = 0.46;
/** Entre dos tramos de la pista: hueco a los lados, o por encima si se cruzan. Ahí caben los muros, los pilares y quien pase volando. */
const ASIDE = 230;
const OVERHEAD = 700;
/**
 * Pilotos de pruebas: el primero va de turbo en turbo, como un buen jugador, y los demás se los saltan y van cada uno por un lado, con
 * una nave de las que más aceleran y otra de las que más corren. Llevan siempre la nave equilibrada: si cambiasen sus datos, cambiaría
 * la pista de cada código.
 */
const TESTERS = [{ lane: 0, engine: 0.5, chases: true }, { lane: 0, engine: 0.5 }, { lane: 0.6, engine: 0 }, { lane: -0.6, engine: 1 }] as const;
/** Con qué margen sobre el límite de cada curva va el que busca los turbos, y a qué distancia los ve. */
const DARING = 1.12;
const PAD_SIGHT = 2600;
/** Pasos que se pierden al arrancar desde parado. */
const STANDING_START = 110;
/** Pasos que se le dan a cada uno por vuelta: a menos de 330 km/h de media algo va mal. */
const SLOWEST = 330 / KMH_PER_UNIT;
/** Pasos que se dan antes de dejar que siga otro. */
const BREATH = 60;

/** Un fallo y a qué distancia de la salida está. */
export interface Flaw { readonly fault: Fault; readonly s: number }

/** Con cuánto rigor se mira: lo empinada que se admite una cuesta y el hueco entre dos tramos. */
export interface Rigour { readonly steepest: number; readonly aside: number }

/** Comprueba la pista sobre el plano: curvas, cuestas y que ningún tramo se meta en otro. Va dando los fallos según los encuentra. */
export function* flawsOfShape(track: Track, { steepest, aside }: Rigour = { steepest: STEEPEST, aside: ASIDE }): Generator<Flaw> {
  const f = createFrame(), count = Math.floor(track.length / STEP), spots: Array<{ readonly s: number; readonly x: number; readonly y: number; readonly z: number; readonly half: number; readonly loop: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const s = i * STEP, { pos: { x, y, z }, basis: { forward }, curvature, halfWidth, bend } = track.sample(s, f), loop = track.isLoop(s);
    // Un tubo o un cilindro son redondos: de lado ocupan su radio, no lo que mide el arco.
    const half = halfWidth / (1 + (Math.abs(bend) / 2) * 0.9);
    spots.push({ s, x, y, z, half, loop });
    if (loop) continue;
    if (Math.abs(curvature) > 1 / TIGHTEST || Math.abs(curvature) * half > FOLD) yield { fault: 'tight', s };
    if (Math.abs(forward.y) > steepest && !track.zones.jumps.some(({ start, end }) => track.wrap(s - start + 300) < end - start + 600)) yield { fault: 'steep', s };
  }
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
    const a = spots[i], b = spots[j], gap = Math.min(b.s - a.s, track.length - b.s + a.s);
    if (gap < 1800 || (a.loop && b.loop)) continue;
    const near = a.half + b.half + aside, dx = a.x - b.x, dz = a.z - b.z;
    if (dx * dx + dz * dz < near * near && Math.abs(a.y - b.y) < OVERHEAD) {
      yield { fault: 'crossed', s: a.s };
      break;
    }
  }
}

/** Carril del turbo más cercano que se tiene por delante, si hay alguno a la vista. */
function padLane(track: Track, s: number): number | null {
  let lane: number | null = null, nearest = PAD_SIGHT;
  for (const { start, length, lateral } of track.zones.boostPads) {
    const away = track.wrap(start + length - s);
    if (away < nearest) { nearest = away; lane = lateral; }
  }
  return lane;
}

/** Da una vuelta con el piloto automático, a trozos. @returns pasos que ha tardado, o dónde se ha perdido por el camino */
function* testLap(track: Track, stats: MachineStats, corners: CornerLimits, lane: number, chases: boolean): Generator<undefined, { readonly steps: number } | { readonly lost: number }> {
  const v = new Vehicle(track, stats), pilot = new Autopilot(track), most = track.length / SLOWEST;
  v.reset(0);
  let before = 0;
  for (let steps = 1; steps < most; steps++) {
    const wanted = (chases && !track.isOpen(v.s) ? padLane(track, v.s) : null) ?? lane * v.surface.halfWidth;
    const input = pilot.drive(v, wanted, corners.at(v.s) * KMH_PER_UNIT * (chases ? DARING : 1));
    if (chases && v.airborne) input.pitch = -1;
    v.step(input);
    v.energy = 100;
    if (v.status !== 'racing') return { lost: before };
    if (v.s < before - track.length / 2) return { steps };
    before = v.s;
    if (steps % BREATH === 0) yield;
  }
  return { lost: before };
}

/** @returns la velocidad media de una vuelta bien dada, en km/h, o el primer fallo por el que no vale la pista */
export function inspect(track: Track): Flaw | { readonly kmh: number } {
  const [flaw] = flawsOfShape(track);
  return flaw ?? testDrive(track);
}

/** Lo que dicen los pilotos de pruebas: la velocidad media de una vuelta bien dada, en km/h, o dónde se queda el que no llega. */
export type Verdict = Flaw | { readonly kmh: number };

/** Manda a los pilotos de pruebas a dar una vuelta, sin mirar antes el plano. Va por partes, para quien no pueda esperar a que acaben. */
export function* driving(track: Track): Generator<undefined, Verdict> {
  const corners = new CornerLimits(track);
  let best = 0;
  for (const tester of TESTERS) {
    const { lane, engine } = tester, lap = yield* testLap(track, computeStats(BALANCED, engine), corners, lane, 'chases' in tester);
    if ('lost' in lap) return { fault: 'lost', s: lap.lost };
    best = Math.max(best, (track.length / (lap.steps - STANDING_START)) * KMH_PER_UNIT);
  }
  return { kmh: best };
}
/** Lo mismo, de una vez. */
export function testDrive(track: Track): Verdict {
  const drive = driving(track);
  for (;;) {
    const { done, value } = drive.next();
    if (done) return value;
  }
}
