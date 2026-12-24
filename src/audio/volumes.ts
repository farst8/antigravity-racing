import { clamp } from '../math/vec3';

/** Mandos de volumen, en el orden en que salen en el menú. */
export const CHANNELS = ['general', 'music', 'effects', 'engine', 'voices'] as const;
export type Channel = (typeof CHANNELS)[number];
/** Posición de cada mando, de 0 a 1. */
export type Volumes = Record<Channel, number>;

export const CHANNEL_NAMES: Record<Channel, string> = {
  general: 'Master', music: 'Music', effects: 'Effects', engine: 'Engines', voices: 'Voices',
};

/** La mezcla de fábrica. Lo que no está al máximo deja sitio para subirlo por encima de ella. */
export const DEFAULT_VOLUMES: Readonly<Volumes> = { general: 1, music: 0.7, effects: 0.7, engine: 0.7, voices: 1 };
const STEP = 0.1;

/** Ganancia de un mando respecto a la mezcla de fábrica. Crece al cuadrado porque así se percibe como un cambio regular. */
export const volumeGain = (volumes: Readonly<Volumes>, channel: Channel): number => (volumes[channel] / DEFAULT_VOLUMES[channel]) ** 2;

/** @param direction -1 baja un punto y 1 lo sube */
export const nudge = (level: number, direction: number): number => clamp(Math.round((level + direction * STEP) * 10) / 10, 0, 1);

/** Volúmenes guardados; lo que falte o no se entienda queda como de fábrica. */
export function readVolumes(saved: unknown): Volumes {
  const known: Partial<Record<Channel, unknown>> = typeof saved === 'object' && saved !== null ? saved : {};
  const volumes = { ...DEFAULT_VOLUMES };
  for (const channel of CHANNELS) {
    const level = known[channel];
    if (typeof level === 'number' && Number.isFinite(level)) volumes[channel] = clamp(level, 0, 1);
  }
  return volumes;
}
