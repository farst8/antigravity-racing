import type { Corner, JumpSpec, ZoneSpec } from './circuitBuilder';
import { measureCorners } from './circuitBuilder';

/**
 * Doble de motocross: una rampa que lanza y, más allá, un montículo con la espalda larga y tendida donde caer. Quien lleva velocidad pasa
 * volando de una cresta a la otra; quien no, baja, sube la rampa de en medio y pierde el ritmo. Medidas en unidades; `at`, desde la salida.
 */
export interface Double {
  /** El filo de la rampa. */
  readonly at: number;
  readonly run: number;
  readonly rise: number;
  /** De filo a filo: lo que hay que saltar. */
  readonly gap: number;
  /** Montículos más bajos entre los dos, que se pasan por alto. */
  readonly between?: number;
  /** El de caer: cuánto sube, lo larga que es su espalda y cuánto más abajo acaba (o más arriba, si es negativo). */
  readonly top: number;
  readonly back: number;
  readonly drop?: number;
}

/** Bajada de la rampa y subida del montículo de caer. */
const BEHIND = 350;
const FACE = 350;
/** Los de en medio, respecto a la rampa. */
const LOWER = 0.5;
/** A qué parte de la espalda se apunta. */
const TOUCHDOWN = 0.28;

/** Lo que mide la vuelta en planta, y cómo pasar de unidades a fracción. */
export const planLength = (corners: readonly Corner[]): number => measureCorners(corners).reduce((sum, { arc, straight }) => sum + arc + straight, 0);

/** Las rampas de una serie de dobles, en fracción de vuelta. @param lap lo que mide la vuelta en planta */
export function doubles(lap: number, sets: readonly Double[]): JumpSpec[] {
  return sets.flatMap(({ at, run, rise, gap, between = 0, top, back, drop = 0 }): JumpSpec[] => {
    // Los de en medio se reparten el hueco que dejan la bajada de la rampa y la subida del último.
    const room = (gap - BEHIND - FACE) / Math.max(1, between), half = room / 2;
    return [
      { at: at / lap, run, rise, fall: BEHIND, drop: 0, aim: gap + back * TOUCHDOWN },
      ...Array.from({ length: between }, (_, i): JumpSpec => ({ at: (at + BEHIND + room * (i + 0.5)) / lap, run: half, rise: rise * LOWER, fall: half, drop: 0 })),
      { at: (at + gap) / lap, run: FACE, rise: top, fall: back, drop },
    ];
  });
}

/** Un turbo al pie de cada espalda, donde acaba quien ha caído bien. */
export const padsAfter = (lap: number, sets: readonly Double[], lateral: (i: number) => number, halfWidth = 66): ZoneSpec[] =>
  sets.map(({ at, gap, back }, i) => ({ at: (at + gap + back + 60) / lap, length: 170, lateral: lateral(i), halfWidth }));
