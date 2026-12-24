import { clamp } from '../math/vec3';
import type { Pilot } from './settings';

/**
 * Motor de cada nave en cada pista. El original guarda uno por pista y nave, y lo recupera al abrir los ajustes que salen antes
 * de cada carrera (fzx_save.h, CharacterSave; machine.c, MachineSettings_Init). Aquí, además, cada jugador tiene los suyos.
 */
type Tuning = Readonly<Record<string, number>>;
type Saved = Record<string, readonly Tuning[]>;

const KEY = 'motores';
/** Pistas que se recuerdan: las generadas no se acaban nunca. */
const MOST = 150;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function read(): Saved {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return isRecord(saved) ? Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, Tuning[]] => Array.isArray(entry[1]) && entry[1].every(isRecord))) : {};
  } catch { return {}; }
}

/** Pone a cada jugador el motor con el que corrió en esta pista con esa nave. Si aún no lo ha hecho, sigue con el último que usó. */
export function recallEngines(course: string, pilots: readonly Pilot[]): void {
  const tuned = read()[course];
  pilots.forEach(({ ship, engines }, i) => {
    const engine = tuned?.[i]?.[ship];
    if (typeof engine === 'number' && Number.isFinite(engine)) engines[ship] = clamp(engine, 0, 1);
  });
}

/** Guarda los motores con los que se va a correr en esta pista. Si ya hay demasiadas, se olvida la que lleve más tiempo sin correrse. */
export function keepEngines(course: string, pilots: readonly Pilot[]): void {
  const { [course]: tuned = [], ...rest } = read();
  const next = Array.from({ length: Math.max(tuned.length, pilots.length) }, (_, i): Tuning => ({ ...tuned[i], ...(pilots[i] ? { [pilots[i].ship]: pilots[i].engines[pilots[i].ship] } : {}) }));
  const others = Object.entries(rest).slice(-(MOST - 1));
  try { localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(others), [course]: next })); } catch { /* Sin almacenamiento, el motor sigue siendo el último que se usó. */ }
}
