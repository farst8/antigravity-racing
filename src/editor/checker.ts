import type { Fault, Verdict } from '../generator/inspector';
import { flawsOfShape } from '../generator/inspector';
import type { Track } from '../track/track';

/** Algo que está mal, y dónde. Si es grave, no se puede correr. */
export interface Warning { readonly s: number; readonly text: string; readonly grave: boolean }

const TEXTS: Readonly<Record<Fault, string>> = {
  tight: 'This corner is too tight for its width',
  steep: 'This slope is very steep',
  crossed: 'Two stretches run into each other here',
  lost: 'The test pilots do not make it past here',
};
/** Dos fallos iguales más cerca que esto son el mismo. */
const SAME = 2500;
/** Aquí se deja hacer más que a las pistas que salen solas: cuestas como las de Scarlet Canyon (canyonCircuit.ts) y tramos casi pegados. */
const RIGOUR = { steepest: 0.62, aside: 90 } as const;

/** Lo que se ve mal en el plano, un aviso por sitio, en medio de donde pasa. Es rápido: vale para cada cambio. */
export function lookOver(track: Track): Warning[] {
  const spans: Array<{ readonly fault: Fault; from: number; to: number }> = [];
  for (const { fault, s } of flawsOfShape(track, RIGOUR)) {
    const span = spans.find((one) => one.fault === fault && s - one.to < SAME);
    if (span) span.to = s;
    else spans.push({ fault, from: s, to: s });
  }
  // Lo que da la vuelta por la salida es un solo sitio.
  for (const last of [...spans]) {
    const first = spans.find((one) => one !== last && one.fault === last.fault && one.from + track.length - last.to < SAME);
    if (!first) continue;
    last.to = first.to + track.length;
    spans.splice(spans.indexOf(first), 1);
  }
  return spans.map(({ fault, from, to }) => ({ s: track.wrap((from + to) / 2), text: TEXTS[fault], grave: false }));
}

/** El aviso de dónde se queda un piloto de pruebas, si alguno no llega. */
export const warningOf = (verdict: Verdict): Warning | null => ('kmh' in verdict ? null : { s: verdict.s, text: TEXTS[verdict.fault], grave: true });
