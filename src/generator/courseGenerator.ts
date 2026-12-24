import type { CircuitSpec } from '../track/circuitBuilder';
import { buildCircuit } from '../track/circuitBuilder';
import type { Track } from '../track/track';
import type { Features } from './blueprint';
import { drawBlueprint } from './blueprint';
import { randomOf } from './courseCode';
import { inspect } from './inspector';
import type { Traits } from './traits';
import { traitsOf } from './traits';

/** Una pista generada, ya comprobada. */
export interface Generated {
  readonly code: string;
  readonly traits: Traits;
  readonly features: Features;
  readonly circuit: CircuitSpec;
  readonly track: Track;
  /** Velocidad media de una vuelta bien dada, en km/h. */
  readonly kmh: number;
  /** Lo pedido que no ha cabido: casi siempre, nada. */
  readonly missing: number;
  /** Planos que ha hecho falta dibujar. */
  readonly tries: number;
}

/** Más planos de los que hace falta probar nunca: casi siempre basta con unos pocos. */
const ATTEMPTS = 6000;
/** Planos en los que se exige todo lo pedido. A partir de ahí, por cada tantos más se perdona que falte una cosa. */
const PATIENCE = 500;
const LENIENCE = 120;
/** Cada tantos planos sin suerte, a la vuelta se le deja medir esa parte más. */
const STUCK = 250, STRETCH = 0.12;

/**
 * Construye la pista de un código. Dibuja planos al azar hasta que uno pasa la inspección, como el original, que repite la suya entera
 * cuando dos puntos quedan muy juntos o los tramos no casan (course.c, Course_GenerateRandomCourse). El azar sale del código: siempre
 * se descartan los mismos planos y siempre queda la misma pista.
 */
export function generate(code: string): Generated {
  const traits = traitsOf(code), random = randomOf(code, 'layout');
  for (let i = 0; i < ATTEMPTS; i++) {
    const plan = drawBlueprint(random, traits, 1 + Math.floor(i / STUCK) * STRETCH);
    if (!plan || plan.missing > Math.max(0, Math.ceil((i - PATIENCE) / LENIENCE))) continue;
    const track = buildCircuit(plan.circuit), verdict = inspect(track);
    if ('kmh' in verdict) return { code, traits, ...plan, track, kmh: verdict.kmh, tries: i + 1 };
  }
  throw new Error(`No course for the code ${code}`);
}
