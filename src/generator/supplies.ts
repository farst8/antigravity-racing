import type { ZoneSpec } from '../track/circuitBuilder';
import type { Random } from './courseCode';
import { between, chance, pick } from './courseCode';
import type { Span } from './lap';
import type { Speed, Traits } from './traits';

/** Lo que se recoge por el camino cuando se pide de otra manera que la de siempre (blueprint.ts): turbos y energía. */

export const PAD = { length: 170, halfWidth: 70, edge: 75 } as const;
export const PIT = { halfWidth: 92, edge: 10, before: 900, longest: 4200, /** Lo que se corre, más o menos, de una recarga a la siguiente. */ every: 50000 } as const;

/** Lo que hay que saber de una vuelta para repartir cosas por ella: la de una pista que sale sola (lap.ts) o la de una que se edita. */
export interface Ground {
  readonly total: number;
  radiusAt(d: number): number;
  isFree(d: number): boolean;
  take(from: number, to: number): void;
  runs(least: number, valid: (d: number) => boolean): Span[];
}

type Amount = Exclude<Traits['pads'], 'none'>;
/** Lo que se corre, de media, de un turbo al siguiente. La cantidad normal depende de lo deprisa que se corra. */
const EVERY: Readonly<Record<Exclude<Amount, 'normal'>, number>> = { few: 15000, many: 2700, tons: 1500 }, USUAL_EVERY: Readonly<Record<Speed, number>> = { fast: 4200, balanced: 7100, twisty: 8000 };
/** Curva más cerrada delante de la que se ponen, y hasta dónde se mira: con muchos hay que ponerlos también en las curvas. */
const ROUND: Readonly<Record<Amount, readonly [radius: number, sight: number]>> = { few: [2400, 2200], normal: [1900, 1700], many: [1500, 1100], tons: [1250, 700] };
/** Los que van en cada tira, y lo que hay de uno a otro. El impulso dura unas 4500 unidades (constants.ts, BOOST_STEPS): da tiempo a llegar. */
const CHAIN: Readonly<Record<Amount, readonly [number, number]>> = { few: [2, 3], normal: [3, 4], many: [4, 6], tons: [6, 9] };
/**
 * Si con eso no salen ni la mitad de los pedidos, se admiten curvas más cerradas y se mira menos lejos, hasta que salgan: en una vuelta
 * muy revirada no hay dónde escoger.
 */
const LOOSER = [1, 0.7, 0.45] as const, ENOUGH = 0.6;
const LINK: Readonly<Record<'easy' | 'hard' | 'tight', readonly [number, number]>> = { easy: [1500, 2100], hard: [1700, 2500], tight: [1000, 1400] };
/** De una tira a la siguiente, como poco. */
const BREAK = 2400;
/** En fila, cada uno se aparta del anterior esto como mucho, respecto al sitio que hay. */
const DRIFT = 0.12;
const STEP = 200;

export interface Wishes { readonly pads: Traits['pads']; readonly chain: Traits['chain']; readonly speed: Speed }
interface Pickup { readonly d: number; readonly lateral: number }

/**
 * Turbos sueltos de una vuelta. En tiras, que se cogen de una vez: fáciles, en fila; difíciles, de un borde al otro, y hay que cruzar
 * la calzada sin perder velocidad para enlazarlos. Mezclados, cada uno cae donde quiera, como siempre.
 * @param halfAt semiancho de la calzada en cada sitio
 * @param taken si en ese sitio y ese carril ya hay algo
 */
export function layPads(random: Random, wishes: Wishes, lap: Ground, halfAt: (d: number) => number, from: number, to: number, taken: (d: number, lateral: number) => boolean): Pickup[] {
  const { pads } = wishes;
  if (pads === 'none') return [];
  const [round, sight] = ROUND[pads], every = pads === 'normal' ? USUAL_EVERY[wishes.speed] : EVERY[pads];
  let best: Pickup[] = [], room = 0;
  for (let d = from; d < to; d += STEP) if (lap.isFree(d)) room += STEP;
  for (const looser of LOOSER) {
    const calm = (d: number): boolean => { for (let k = 0; k <= sight * looser; k += STEP) if (lap.radiusAt(d + k) < round * looser) return false; return true; };
    const laid = layStrips(random, pads, wishes.chain, every, from, to, (d) => lap.isFree(d) && calm(d), halfAt, taken);
    if (laid.length > best.length) best = laid;
    if (best.length >= (room / every) * ENOUGH) break;
  }
  return best;
}

/** Reparte los turbos por los sitios que valen. @param every lo que se corre, de media, de uno al siguiente */
function layStrips(random: Random, amount: Amount, chain: Traits['chain'], every: number, from: number, to: number, valid: (d: number) => boolean, halfAt: (d: number) => number, taken: (d: number, lateral: number) => boolean): Pickup[] {
  const out: Pickup[] = [];
  let left = 0, lane = 0, side = 1, count = 0;
  for (let d = between(random, 1500, Math.max(2200, Math.min(5000, every))); d < to;) {
    if (d < from || !valid(d)) { d += STEP; continue; }
    if (left === 0) {
      count = left = chain === 'mixed' ? 1 : Math.round(between(random, ...CHAIN[amount]));
      lane = pick(random, chain === 'hard' ? [-1, 1] : [-1, 0, 1]) * (chain === 'hard' ? 1 : 0.75);
      side = Math.sign(lane) || 1;
    }
    const lateral = Math.max(0, halfAt(d) - PAD.halfWidth - PAD.edge) * lane;
    if (!taken(d, lateral)) out.push({ d, lateral });
    left--;
    if (left > 0) {
      if (chain === 'hard') lane = side = -side;
      else lane = Math.max(-1, Math.min(1, lane + between(random, -DRIFT, DRIFT)));
      d += between(random, ...LINK[amount === 'tons' ? 'tight' : chain === 'hard' ? 'hard' : 'easy']);
    } else {
      // Tras una tira, lo que falte para que salga la media pedida.
      const spent = out.length > 0 && count > 1 ? d - out[Math.max(0, out.length - count)].d : 0;
      d += chain === 'mixed' ? every * between(random, 0.7, 1.3) : Math.max(amount === 'tons' ? LINK.tight[1] * 1.3 : BREAK, every * count - spent);
    }
  }
  return out;
}

const WIDTHS: Readonly<Record<Exclude<Traits['pitWidth'], 'full'>, number>> = { narrow: 52, normal: PIT.halfWidth, wide: 150 };
/** En una pista estrecha las anchas miden menos: por en medio se tiene que poder pasar sin recargar. */
const BETWEEN = 35;
/** Una zona por el camino: lo que mide y la curva más cerrada en la que cabe; si no hay sitio, se conforma con menos. */
const STOPS = [{ length: [2600, 3800], round: 2400 }, { length: [2000, 2800], round: 1700 }, { length: [1500, 2100], round: 1200 }] as const;

/** Las franjas de recarga de un tramo de la vuelta: una a cada lado, solo una, o de lado a lado. */
export function strips(width: Traits['pitWidth'], half: number, at: number, length: number, sides: readonly number[]): ZoneSpec[] {
  if (width === 'full') return [{ at, length, lateral: 0, halfWidth: half - PIT.edge }];
  const halfWidth = width === 'wide' ? Math.min(WIDTHS.wide, half / 2 - BETWEEN) : WIDTHS[width];
  return sides.map((side) => ({ at, length, lateral: side * (half - halfWidth - PIT.edge), halfWidth }));
}

/** Zonas de recarga por el camino, repartidas por igual. @returns los tramos que ocupan, y el lado de cada una */
export function layStops(random: Random, count: number, lap: Ground): Array<{ readonly span: Span; readonly side: number }> {
  const out: Array<{ readonly span: Span; readonly side: number }> = [];
  for (let i = 1; i <= count; i++) {
    const near = (lap.total * i) / (count + 1), reach = (lap.total / (count + 1)) * 0.42;
    for (const { length: [least, most], round } of STOPS) {
      const runs = lap.runs(least, (d) => Math.abs(d - near) < reach && lap.isFree(d) && lap.radiusAt(d) >= round);
      if (runs.length === 0) continue;
      const [from, to] = pick(random, runs), length = Math.min(to - from, between(random, least, most)), at = from + (to - from - length) * random();
      out.push({ span: [at, at + length], side: chance(random, 0.5) ? 1 : -1 });
      lap.take(at - 200, at + length + 200);
      break;
    }
  }
  return out;
}
