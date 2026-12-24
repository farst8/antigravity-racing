import { STEPS_PER_SECOND } from '../physics/constants';
import type { Rules } from '../physics/rules';

/** Nombre con que se guarda una marca según las físicas con que se hizo: las nuestras llevan el de siempre, y nunca se mezclan. */
export const keyUnder = (key: string, { id }: Rules): string => (id === 'own' ? key : `${key}.${id}`);

/** Mejor marca guardada en el navegador, en pasos de simulación; 0 si aún no hay. */
export class BestTime {
  steps: number;

  constructor(private readonly key: string) {
    try { this.steps = Number(localStorage.getItem(key)) || 0; } catch { this.steps = 0; }
  }

  /** @returns verdadero si mejora lo que había */
  offer(steps: number): boolean {
    if (this.steps > 0 && steps >= this.steps) return false;
    this.steps = steps;
    try { localStorage.setItem(this.key, String(steps)); } catch { /* Sin almacenamiento, el récord dura la sesión. */ }
    return true;
  }
}

/** La vuelta más rápida de una serie, o 0 si no hay ninguna. */
export const fastest = (laps: readonly number[]): number => (laps.length > 0 ? Math.min(...laps) : 0);

/** Una marca, que puede no existir todavía. */
export function formatMark(steps: number): string { return steps > 0 ? formatTime(steps) : '--:--.--'; }

/** Diferencia con otra marca: con menos si se va por delante. */
export function formatGap(steps: number): string {
  const hundredths = Math.round((steps / STEPS_PER_SECOND) * 100);
  return `${hundredths < 0 ? '−' : '+'}${(Math.abs(hundredths) / 100).toFixed(2)}`;
}

export function formatTime(steps: number): string {
  const seconds = steps / STEPS_PER_SECOND;
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(2).padStart(5, '0')}`;
}
