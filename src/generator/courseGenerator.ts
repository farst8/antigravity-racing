import type { CircuitSpec } from '../track/circuitBuilder';
import { buildCircuit } from '../track/circuitBuilder';
import type { Track } from '../track/track';
import type { Features } from './blueprint';
import { drawBlueprint } from './blueprint';
import { baseOf, randomOf } from './courseCode';
import type { Verdict } from './inspector';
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
/**
 * Planos que se tiran por no tener sitio para las bandas de salto pedidas: después valen las que quepan. Buscarles sitio cuesta tanto como
 * todo lo demás junto, así que con ellas también se perdona antes que falte otra cosa: una por cada tantos planos.
 */
const LEAP_PATIENCE = 4, LEAP_LENIENCE = 5;
/** Cada tantos planos sin suerte, a la vuelta se le deja medir esa parte más. */
const STUCK = 250, STRETCH = 0.12;

/**
 * Construye la pista de un código. Dibuja planos al azar hasta que uno pasa la inspección, como el original, que repite la suya entera
 * cuando dos puntos quedan muy juntos o los tramos no casan (course.c, Course_GenerateRandomCourse). El azar sale del código: siempre
 * se descartan los mismos planos y siempre queda la misma pista.
 */
export function generate(code: string): Generated {
  // El dibujo sale de las ocho primeras letras, y lo que dicen las otras dos, aparte: con otros extras, la pista se parece.
  const traits = traitsOf(code), random = randomOf(baseOf(code), 'layout'), extra = randomOf(code, 'extras');
  let short = 0, sought = 0;
  for (let i = 0; i < ATTEMPTS; i++) {
    const lenient = Math.max(0, Math.ceil((i - PATIENCE) / LENIENCE)), plan = drawBlueprint(random, extra, traits, 1 + Math.floor(i / STUCK) * STRETCH, lenient);
    if (!plan) continue;
    if (plan.leapsWanted > 0) sought++;
    if (plan.missing > Math.max(lenient, Math.floor(sought / LEAP_LENIENCE))) continue;
    const { features, missing, leapsWanted } = plan;
    let { circuit } = plan, track = buildCircuit(circuit), verdict = inspect(track);
    // Con bandas, si algo no va se quita la que estorba y se vuelve a mirar: tirar el plano entero saldría mucho más caro.
    for (let bad = circuit.leaps && badLeaps(track, verdict); bad && bad.size > 0; bad = badLeaps(track, verdict)) {
      circuit = { ...circuit, leaps: circuit.leaps?.filter((_, k) => !bad.has(k)) };
      track = buildCircuit(circuit);
      verdict = inspect(track);
    }
    const leaps = circuit.leaps?.length ?? 0;
    if (!('kmh' in verdict) || (leaps < leapsWanted && short++ < LEAP_PATIENCE)) continue;
    return { code, traits, circuit, features: circuit.leaps ? { ...features, leaps } : features, missing, track, kmh: verdict.kmh, tries: i + 1 };
  }
  throw new Error(`No course for the code ${code}`);
}

/** Lo que puede haber de una banda al sitio en el que se pierde un piloto por su culpa. */
const LEAP_REACH = 9000;
/** Las bandas que sobran, por su orden: las de atajo desde las que, con todo ya puesto, no se llega a ningún sitio, y la que ha perdido a un piloto de pruebas. */
function badLeaps(track: Track, verdict: Verdict): ReadonlySet<number> {
  const { leaps } = track.zones, bad = new Set<number>();
  leaps.forEach(({ lateral, landing }, i) => { if (lateral !== 0 && !landing) bad.add(i); });
  if (bad.size > 0 || !('fault' in verdict) || verdict.fault !== 'lost') return bad;
  const past = leaps.map(({ start }) => track.wrap(verdict.s - start)), least = Math.min(LEAP_REACH, ...past);
  if (least < LEAP_REACH) bad.add(past.indexOf(least));
  return bad;
}
