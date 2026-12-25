import type { Corner, Loop } from '../track/circuitBuilder';
import { measureCorners } from '../track/circuitBuilder';
import type { Layout, Use } from './layout';

/** Trozo de la vuelta, en unidades desde la salida. */
export interface Piece {
  readonly kind: 'straight' | 'arc' | 'loop';
  readonly from: number;
  readonly to: number;
  /** Radio de la curva; infinito en las rectas. */
  readonly radius: number;
  /** Para qué es, si es una recta. */
  readonly use: Use['kind'] | null;
  /** Vértice del que sale. */
  readonly corner: number;
}
export type Span = readonly [from: number, to: number];

const STEP = 100;

/** La vuelta desenrollada: qué hay a cada distancia de la salida y qué sitios quedan libres. */
export class Lap {
  readonly total: number;
  readonly pieces: readonly Piece[];
  private readonly taken: Span[] = [];
  /** Lo mismo, apuntado a cada paso de los que da `runs`: con vueltas largas y muchas cosas, es donde se va el tiempo. */
  private readonly busy: Uint8Array;

  constructor(readonly layout: Layout) {
    const { corners, uses, startAt } = layout, stretches = measureCorners(corners), closing = stretches[stretches.length - 1].straight, pieces: Piece[] = [];
    let at = closing * (1 - startAt);
    pieces.push({ kind: 'straight', from: 0, to: at, radius: Infinity, use: 'start', corner: corners.length - 1 });
    corners.forEach((c, i) => {
      const { arc, straight } = stretches[i], long = i === corners.length - 1 ? straight * startAt : straight;
      pieces.push({ kind: 'loop' in c ? 'loop' : 'arc', from: at, to: at + arc, radius: 'loop' in c ? Infinity : c.radius, use: null, corner: i });
      at += arc;
      pieces.push({ kind: 'straight', from: at, to: at + long, radius: Infinity, use: uses[i].kind, corner: i });
      at += long;
    });
    this.total = at;
    this.pieces = pieces;
    this.busy = new Uint8Array(Math.floor(at / STEP) + 1);
  }

  /** Radio de la curva que hay ahí. */
  radiusAt(d: number): number {
    const { pieces } = this;
    if (d < 0 || d >= this.total) return Infinity;
    let low = 0, high = pieces.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (d < pieces[middle].to) high = middle;
      else low = middle + 1;
    }
    return pieces[low].radius;
  }
  cornerOf({ corner }: Piece): Corner | Loop { return this.layout.corners[corner]; }

  /** Reserva un trozo: ahí ya no cabe otra cosa. */
  take(from: number, to: number): void {
    this.taken.push([from, to]);
    for (let i = Math.max(0, Math.ceil(from / STEP)); i <= to / STEP && i < this.busy.length; i++) this.busy[i] = 1;
  }
  isFree(d: number): boolean {
    if (d >= 0 && d % STEP === 0 && d / STEP < this.busy.length) return this.busy[d / STEP] === 0;
    return !this.taken.some(([from, to]) => d >= from && d <= to);
  }

  /** Los trozos seguidos, de `least` unidades o más, en los que se cumple una condición a cada paso. */
  runs(least: number, valid: (d: number) => boolean): Span[] { return runsOf(this.total, STEP, least, valid); }
}

/** Los trozos seguidos de una vuelta, de `least` unidades o más, en los que se cumple una condición a cada paso. */
export function runsOf(total: number, step: number, least: number, valid: (d: number) => boolean): Span[] {
  const out: Span[] = [];
  for (let d = 0, from = -1; d <= total; d += step) {
    const good = d + step <= total && valid(d);
    if (good && from < 0) from = d;
    if (!good && from >= 0) {
      if (d - step - from >= least) out.push([from, d - step]);
      from = -1;
    }
  }
  return out;
}
