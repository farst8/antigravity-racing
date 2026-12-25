import { clamp } from '../math/vec3';
import { LEAP_PAD_LENGTH } from '../physics/constants';
import type { CircuitSpec, LeapSpec } from '../track/circuitBuilder';
import { buildCircuit } from '../track/circuitBuilder';
import type { Sighting } from '../track/leapAim';
import { aimLeap, sightings } from '../track/leapAim';
import type { LeapPad, Track } from '../track/track';
import type { Random } from './courseCode';
import { flawsOfShape } from './inspector';
import type { Lap, Span } from './lap';
import type { Shape, Size, Traits } from './traits';

/** Bandas de salto, según la cantidad pedida y la longitud de la vuelta. */
const BANDS: Readonly<Record<Exclude<Traits['bands'], 'none'>, Readonly<Record<Size, number>>>> = {
  some: { sprint: 1, short: 2, medium: 3, long: 4, marathon: 6 }, lots: { sprint: 2, short: 4, medium: 6, long: 9, marathon: 13 },
};
/**
 * Las que van de lado a lado, para todos: una de cada tantas, si hay varias, y nunca más de esa parte. Las demás son atajos y dejan
 * sitio para rodearlas. Donde apenas hay curvas que cortar valen todas de lado a lado.
 */
const ONE_WIDE_IN = 4, MOST_WIDE = 0.34;
const FEW_CORNERS: readonly Shape[] = ['oval', 'straights'];
/** Lo que ocupa de la calzada la de un atajo, respecto al semiancho, y lo que mide como poco y como mucho. */
const SHARE = 0.42, HALF = [80, 170] as const, EDGE = 18;
/** Trecho que se deja libre antes de la banda, para colocarse, y curva más cerrada en la que se pone: la de un atajo y la de lado a lado. */
const BEFORE = 800, OPEN = 2600, STRAIGHT = 4000;
/** Lo que se reserva detrás, donde aún se vuela sobre la misma pista, y alrededor del sitio en el que se cae. */
const AFTER = 1500, AROUND = 900;
/** Recta que pide la de lado a lado: lo que se vuela a fondo con el morro abajo, y algo más. */
const WIDE_ROOM = 3600;
/** Entre una banda y la siguiente. */
const APART = 2600;
const STEP = 200;
/** Dos sitios seguidos de los que se llega al mismo tramo son el mismo atajo. */
const SAME = 500;
/** Sitios de cada atajo desde los que se prueba. */
const TRIES = 3;
/** Calzada de más donde se cae: quien llega por el aire lo hace cruzado (leapCircuit.ts). */
const WIDER = 80;
/** A partir de esta velocidad hace falta un turbo delante. */
const FAST = 800, PAD_BEFORE = 1050;

/** Una banda posible: dónde iría, en unidades de planta desde la salida, y lo que parece ahorrar. */
interface Spot { readonly d: number; readonly pad: LeapPad; readonly found: readonly Sighting[] }
/** Un atajo del dibujo: los sitios seguidos desde los que se llega al mismo tramo, el mejor delante. */
type Cut = readonly Spot[];

export interface Bands {
  readonly leaps: readonly LeapSpec[];
  /** Turbos que las acompañan: distancia y carril. */
  readonly pads: ReadonlyArray<readonly [d: number, lateral: number]>;
  /** Donde se cae, la calzada se abre. */
  readonly wide: ReadonlyArray<{ readonly from: number; readonly to: number; readonly value: number; readonly ease: number }>;
  /** Los tramos de las que van de lado a lado: ahí no cabe nada más en la calzada, pero sí se le pueden quitar los muros. */
  readonly flats: readonly Span[];
  readonly wanted: number;
}

/** Distancia en planta de un punto de la pista: al revés que Track.fromPlan. */
function toPlan(track: Track, s: number, total: number): number {
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (track.fromPlan(middle) < s) low = middle;
    else high = middle;
  }
  return low * total;
}

/** Los atajos que parece admitir el dibujo. Volarlos cuesta, así que se deja para cuando hagan falta. */
function cutsOf(track: Track, lap: Lap, half: number, from: number, to: number): Cut[] {
  const wide = clamp(half * SHARE, ...HALF), out: Spot[][] = [];
  for (const side of [1, -1]) {
    let last = -Infinity;
    for (let d = from; d <= to; d += STEP) {
      let clear = true;
      for (let back = -BEFORE; back <= STEP && clear; back += STEP) clear = lap.isFree(d + back) && lap.radiusAt(d + back) >= OPEN;
      if (!clear) continue;
      const pad = { start: track.fromPlan(d / lap.total), length: LEAP_PAD_LENGTH, lateral: side * (half - wide - EDGE), halfWidth: wide, landing: null }, found = sightings(track, pad);
      if (found.length === 0) continue;
      if (d - last > SAME) out.push([]);
      out[out.length - 1].push({ d, pad, found });
      last = d;
    }
  }
  return out.map((cut) => cut.sort((a, b) => b.found[0].score - a.found[0].score || a.d - b.d));
}

/**
 * Pone bandas de salto en una vuelta ya dibujada, con sus alturas. Casi todas van en el carril de dentro, antes de una curva, donde
 * volando se llega a un tramo de más adelante: hay que probarlo en la pista de verdad, así que se construye una sin nada encima.
 * @param from,to tramo de la vuelta en el que pueden ir
 * @returns nada si el dibujo no vale, con bandas o sin ellas
 */
export function layBands(random: Random, amount: Exclude<Traits['bands'], 'none'>, { size, shape }: Traits, lap: Lap, circuit: CircuitSpec, half: number, from: number, to: number): Bands | null {
  const { total } = lap, wanted = BANDS[amount][size], leaps: LeapSpec[] = [], pads: Array<readonly [number, number]> = [], wide: Array<{ from: number; to: number; value: number; ease: number }> = [], spots: number[] = [], flats: Span[] = [];
  const track = buildCircuit(circuit);
  // Antes de volar por él se mira lo que se mirará al final (inspector.ts): la mayoría de los planos no pasan de aquí.
  if (!flawsOfShape(track).next().done) return null;
  const cuts = cutsOf(track, lap, half, from, to).map((cut) => ({ cut, luck: random() })).sort((a, b) => a.luck - b.luck);
  const far = (d: number): boolean => spots.every((spot) => Math.abs(spot - d) > APART);
  /** Se vuela desde los mejores sitios de cada atajo hasta que en uno sale bien. */
  const shortcut = (): boolean => {
    for (let next = cuts.shift(); next; next = cuts.shift()) {
      const tried: number[] = [];
      for (const { d, pad, found } of next.cut) {
        // Lo que se haya puesto mientras tanto puede haberle quitado el sitio.
        if (tried.length >= TRIES || tried.some((one) => Math.abs(one - d) < SAME) || !far(d) || !lap.isFree(d) || !lap.isFree(d - STEP)) continue;
        tried.push(d);
        const landing = aimLeap(track, pad, found), down = landing ? toPlan(track, landing.s, total) : 0;
        if (!landing || !lap.isFree(down) || down > to + 2500) continue;
        leaps.push({ at: d / total, lateral: pad.lateral, halfWidth: pad.halfWidth, to: 'find' });
        if ((landing.kmh ?? 0) >= FAST) pads.push([d - PAD_BEFORE, pad.lateral * 0.9]);
        wide.push({ from: down - AROUND, to: down + AROUND, value: half + WIDER, ease: 500 });
        lap.take(d - BEFORE - 200, d + AFTER);
        lap.take(down - AROUND, down + AROUND);
        spots.push(d);
        return true;
      }
    }
    return false;
  };
  const across = (): boolean => {
    const runs = lap.runs(BEFORE + WIDE_ROOM, (d) => d >= from - BEFORE && d <= to && lap.isFree(d) && lap.radiusAt(d) >= STRAIGHT);
    if (runs.length === 0) return false;
    const [start, end] = runs[Math.floor(random() * runs.length)], d = start + BEFORE + Math.floor((random() * (end - start - BEFORE - WIDE_ROOM)) / STEP) * STEP;
    leaps.push({ at: d / total, lateral: 0, halfWidth: half - EDGE });
    lap.take(d - 600, d + WIDE_ROOM);
    flats.push([d - 600, d + WIDE_ROOM]);
    spots.push(d);
    return true;
  };
  const most = FEW_CORNERS.includes(shape) ? wanted : Math.ceil(wanted * MOST_WIDE);
  let wides = 0;
  for (let i = 1; i <= wanted; i++) {
    if (i % ONE_WIDE_IN !== 0 && shortcut()) continue;
    if (wides < most && across()) wides++;
    else if (!shortcut()) break;
  }
  return { leaps: leaps.sort((a, b) => a.at - b.at), pads, wide, flats, wanted };
}
