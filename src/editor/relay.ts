import { SECTIONS } from '../generator/blueprint';
import type { Random } from '../generator/courseCode';
import type { Span } from '../generator/lap';
import { runsOf } from '../generator/lap';
import type { Ground } from '../generator/supplies';
import { PAD, PIT, layPads, layStops, strips } from '../generator/supplies';
import type { Traits } from '../generator/traits';
import type { ZoneSpec } from '../track/circuitBuilder';
import type { Track } from '../track/track';
import { createFrame } from '../track/track';
import type { Compiled } from './compile';
import { extentOf } from './edit';
import type { Item, Sketch } from './sketch';
import { LIMITS, isRound } from './sketch';

const STEP = 100;
/** Lo que se deja libre alrededor de cada pieza y de cada banda de salto, y detrás del filo de una rampa, donde aún se vuela. */
const MARGIN = 400, FLIGHT = 3000;
/** Donde se decide lo deprisa que se corre una pista: radio medio de sus curvas. */
const FAST = 2600, SLOW = 1500;
/** Recta que se busca al final de la vuelta para la recarga, y lo que mide como poco. */
const LAST = 9000, SHORTEST = 1500;

/** La vuelta que se está editando, medida como las que salen solas (generator/lap.ts): curvas y sitios ocupados. */
class Ruler implements Ground {
  readonly total: number;
  private readonly radii: number[] = [];
  private readonly busy: Uint8Array;

  constructor({ route }: Compiled, track: Track, { pieces, items }: Sketch, solid: (piece: Sketch['pieces'][number]) => boolean) {
    this.total = route.total;
    const count = Math.floor(route.total / STEP) + 1, frame = createFrame();
    this.busy = new Uint8Array(count);
    for (let i = 0; i < count; i++) this.radii.push(1 / Math.max(1e-9, Math.abs(track.sample(track.fromPlan(Math.min(1, (i * STEP) / route.total)), frame).curvature)));
    for (const piece of pieces) if (solid(piece)) {
      const [behind, ahead] = extentOf(piece), at = route.distanceOf(piece);
      this.take(at - behind - MARGIN, at + ahead + (piece.kind === 'jump' ? FLIGHT : MARGIN));
    }
    for (const item of items) if (item.kind !== 'boost' && item.kind !== 'energy') { const at = route.distanceOf(item); this.take(at - MARGIN, at + item.length + MARGIN); }
  }

  radiusAt(d: number): number { return this.radii[Math.round(d / STEP)] ?? Infinity; }
  isFree(d: number): boolean { return this.busy[Math.round(d / STEP)] !== 1; }
  take(from: number, to: number): void { for (let i = Math.max(0, Math.ceil(from / STEP)); i <= to / STEP && i < this.busy.length; i++) this.busy[i] = 1; }
  runs(least: number, valid: (d: number) => boolean): Span[] { return runsOf(this.total, STEP, least, valid); }
  /** Lo deprisa que se corre: la mitad de sus curvas son más abiertas que esto. */
  get middling(): number { const bends = this.radii.filter((radius) => radius < 9000).sort((a, b) => a - b); return bends[Math.floor(bends.length / 2)] ?? Infinity; }
}

const itemOf = (kind: 'boost' | 'energy', { route }: Compiled, { at, length, lateral, halfWidth }: ZoneSpec): Item => ({ kind, ...route.spotAt(at * route.total), length: Math.max(LIMITS[kind][0], Math.min(LIMITS[kind][1], length)), lateral, half: halfWidth });

/** Vuelve a repartir los turbos por toda la vuelta, como el generador. Los que había se quitan. */
export function relayPads(sketch: Sketch, compiled: Compiled, track: Track, pads: Traits['pads'], chain: Traits['chain'], random: Random): void {
  const ruler = new Ruler(compiled, track, sketch, ({ kind }) => kind === 'jump' || kind === 'loop'), { total } = ruler, { middling } = ruler, speed = middling > FAST ? 'fast' : middling < SLOW ? 'twisty' : 'balanced';
  const rounds = sketch.pieces.filter(isRound).map((piece) => ({ from: compiled.route.distanceOf(piece), to: compiled.route.distanceOf(piece) + piece.length, half: SECTIONS[piece.kind].half }));
  const energy = sketch.items.filter(({ kind }) => kind === 'energy').map((item) => ({ ...item, from: compiled.route.distanceOf(item) }));
  const laid = layPads(random, { pads, chain, speed }, ruler, (d) => rounds.find(({ from, to }) => d > from && d < to)?.half ?? compiled.halfAt(d), STEP * 10, total - PIT.before - 1200, (d, lateral) =>
    energy.some(({ from, length, lateral: at, half }) => half < compiled.halfAt(d) * 0.8 && d + PAD.length > from && d < from + length && Math.abs(at - lateral) < half + PAD.halfWidth * 0.8));
  const others = sketch.items.filter(({ kind }) => kind !== 'boost');
  sketch.items = [...others, ...laid.slice(0, LIMITS.things[1] - others.length).map(({ d, lateral }) => itemOf('boost', compiled, { at: d / total, length: PAD.length, lateral, halfWidth: PAD.halfWidth }))];
}

/** Vuelve a repartir la energía: una zona al final de la vuelta y las demás por el camino. */
export function relayPits(sketch: Sketch, compiled: Compiled, track: Track, count: number, width: Traits['pitWidth'], random: Random): void {
  const ruler = new Ruler(compiled, track, sketch, ({ kind }) => kind !== 'tunnel'), { total } = ruler, zones: ZoneSpec[] = [];
  const add = (from: number, length: number, sides: readonly number[]): void => { zones.push(...strips(width, compiled.halfAt(from + length / 2), from / total, length, sides)); };
  // La del final, en el último trecho casi recto antes de la salida; si no lo hay, justo antes de ella.
  const runs = ruler.runs(SHORTEST, (d) => d > total - LAST && d < total - PIT.before && ruler.isFree(d) && ruler.radiusAt(d) > SLOW), last = runs[runs.length - 1] ?? [total - PIT.before - SHORTEST * 1.6, total - PIT.before], long = Math.min(PIT.longest, last[1] - last[0]);
  add(last[1] - long, long, [1, -1]);
  for (const { span: [from, to], side } of layStops(random, count - 1, ruler)) add(from, to - from, [side]);
  sketch.items = [...sketch.items.filter(({ kind }) => kind !== 'energy'), ...zones.map((zone) => itemOf('energy', compiled, zone))];
}

/** Zonas de recarga que hay: dos franjas a la misma altura son una. */
export function pitsOf({ items }: Sketch, { route }: Compiled): number {
  const spots = items.filter(({ kind }) => kind === 'energy').map((item) => ({ from: route.distanceOf(item), length: item.length })).sort((a, b) => a.from - b.from);
  return spots.filter(({ from }, i) => i === 0 || from >= spots[i - 1].from + spots[i - 1].length).length;
}
