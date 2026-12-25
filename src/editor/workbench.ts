import { Vec3, clamp } from '../math/vec3';
import type { Verdict } from '../generator/inspector';
import { driving } from '../generator/inspector';
import type { Traits } from '../generator/traits';
import { seededRandom } from '../math/random';
import type { LeapPad, Track } from '../track/track';
import { createFrame } from '../track/track';
import { buildCircuit } from '../track/circuitBuilder';
import type { Warning } from './checker';
import { lookOver, warningOf } from './checker';
import type { Compiled } from './compile';
import { compile } from './compile';
import { addChicane, addCorner, addPiece, findShortcut, newItem, removeCorner, tidy } from './edit';
import { pitsOf, relayPads, relayPits } from './relay';
import type { ItemKind, PieceKind, Sketch, Spot } from './sketch';
import { LIMITS } from './sketch';

/** Lo que se puede coger y mover, por clases. */
export type Layer = 'corners' | 'heights' | 'widths' | 'pieces' | 'items';

/** Un punto de la calzada, para dibujarla y para saber dónde se señala. */
export interface Mark {
  /** Distancia a la salida: en planta, como la cuenta Route, y sobre la pista. */
  readonly d: number;
  readonly s: number;
  readonly pos: Vec3;
  readonly left: Vec3;
  readonly halfWidth: number;
  readonly bend: number;
}
const MARKS = 640;

/** Lo que se avanza antes de buscar el siguiente atajo. */
const STRIDE = 600;

/** Pasos que se pueden deshacer. */
const MEMORY = 120;
/** Dos cambios seguidos de lo mismo, con menos de estos ms entre ellos, se deshacen de una vez. */
const SAME_MOVE = 900;
/** Calma que se espera, en ms, para mandar a los pilotos de pruebas. */
const REST = 450;
/** Lo que se les deja correr en cada fotograma, en ms: dan la vuelta poco a poco, sin que se note. */
const PILOT_TIME = 5;

/**
 * La mesa del editor: la pista que se está haciendo, lo que hay cogido, lo que se ha ido cambiando y lo que se ve mal. No dibuja nada ni
 * sabe de botones: eso es de hud/editorScreen.ts.
 */
export class Workbench {
  sketch: Sketch;
  compiled!: Compiled;
  track!: Track;
  marks: readonly Mark[] = [];
  warnings: readonly Warning[] = [];
  /** Media de una vuelta bien dada, en km/h; nulo si no se ha probado todavía o si los pilotos no llegan. */
  kmh: number | null = null;
  layer: Layer = 'corners';
  /** Lo que hay cogido de cada clase, por su sitio en la lista; -1 si no hay nada. */
  private readonly held: Record<Layer, number> = { corners: 0, heights: 0, widths: 0, pieces: 0, items: 0 };
  /** Por dónde se está trabajando, como distancia a la salida. */
  private at = 0;
  private past: string[] = [];
  private future: string[] = [];
  private lastMove = { label: '', time: -Infinity };
  /** Lo que tardó en rehacerse la última vez, y cuándo fue. */
  private built = { cost: 0, time: -Infinity };
  private stale = false;
  private tested = false;
  /** Los atajos de las bandas están puestos a ojo: probarlos en vuelo cuesta más que rehacer la pista, y mientras se mueve algo no hace falta. */
  private rough = false;
  /** Los pilotos de pruebas, si están dando la vuelta. */
  private pilots: Generator<undefined, Verdict> | null = null;
  /** La última pista que se pudo construir, por si un cambio da una que no se puede. */
  private sound = '';

  constructor(sketch: Sketch) {
    this.sketch = structuredClone(sketch);
    this.rebuild();
    this.hold('corners', this.order('corners')[0]);
  }

  // Lo que hay cogido.

  /** Todo lo de una clase. */
  list(layer: Layer): readonly Spot[] { return layer === 'corners' ? this.sketch.corners.map((_, corner) => ({ corner, along: 0 })) : this.sketch[layer]; }
  placeOf(layer: Layer, index: number): number { return this.compiled.route.distanceOf(this.list(layer)[index]); }
  /** Por el orden en el que se pasa por ellos. */
  order(layer: Layer): readonly number[] {
    const places = this.list(layer).map((_, i) => this.placeOf(layer, i));
    return places.map((_, i) => i).sort((a, b) => places[a] - places[b] || a - b);
  }
  get index(): number { return Math.min(this.held[this.layer], this.list(this.layer).length - 1); }
  /** Punto de la pista en el que está lo que hay cogido. */
  get place(): number { return this.index >= 0 ? this.placeOf(this.layer, this.index) : this.at; }

  hold(layer: Layer, index: number): void {
    this.layer = layer;
    this.held[layer] = index;
    this.at = this.place;
  }
  /** Coge lo más cercano de una clase al sitio en el que se estaba. */
  turnTo(layer: Layer, near = this.at): void {
    const { route } = this.compiled;
    let best = -1, least = Infinity;
    this.list(layer).forEach((_, i) => {
      const gap = route.wrap(this.placeOf(layer, i) - near), away = Math.min(gap, route.total - gap);
      if (away < least) { best = i; least = away; }
    });
    this.layer = layer;
    this.held[layer] = best;
    this.at = near;
  }
  /** Coge lo siguiente, o lo anterior. */
  step(direction: number): void {
    const order = this.order(this.layer);
    if (order.length > 0) this.hold(this.layer, order[(order.indexOf(this.index) + direction + order.length) % order.length]);
  }

  // Cambios.

  /** Hace un cambio que luego se puede deshacer. @param label lo que se cambia: los seguidos con el mismo se cuentan como uno; vacío si va siempre por su cuenta */
  edit(label: string, change: (sketch: Sketch) => void, now = performance.now()): void {
    const before = JSON.stringify(this.sketch);
    change(this.sketch);
    tidy(this.sketch);
    if (JSON.stringify(this.sketch) === before) return;
    if (label === '' || label !== this.lastMove.label || now - this.lastMove.time > SAME_MOVE) this.past = [...this.past, before].slice(-MEMORY);
    this.lastMove = { label, time: now };
    this.future = [];
    this.touch();
  }
  /** Se ha soltado lo que se movía: lo próximo se deshace aparte. */
  settle(): void { this.lastMove = { label: '', time: -Infinity }; }

  get undoable(): number { return this.past.length; }
  get redoable(): number { return this.future.length; }
  undo(): boolean { return this.travel(this.past, this.future); }
  redo(): boolean { return this.travel(this.future, this.past); }
  private travel(from: string[], to: string[]): boolean {
    const saved = from.pop();
    if (saved === undefined) return false;
    to.push(JSON.stringify(this.sketch));
    this.sketch = JSON.parse(saved) as Sketch;
    this.settle();
    this.rebuild();
    return true;
  }

  /** Añade algo de la clase con la que se está. @param d dónde; sin decirlo, después de lo que hay cogido */
  add(kind: PieceKind | ItemKind | null = null, d?: number): void {
    const { layer, compiled, track } = this, { route } = compiled, near = d ?? this.place;
    // El cambio de sitio de lo que ya había va dentro del mismo paso, para deshacerlo todo junto.
    this.edit('', (sketch) => {
      if (layer === 'corners') {
        const at = d ?? this.middleOf(this.index), { pos } = track.sample(track.fromPlan(route.wrap(at) / route.total), createFrame());
        this.held.corners = addCorner(sketch, route.spotAt(at), pos);
      } else if (layer === 'pieces') this.held.pieces = addPiece(sketch, compiled, track, kind as PieceKind, d ?? near + 600);
      else if (layer === 'items') {
        const item = newItem(kind as ItemKind, route.spotAt(d ?? near + 600));
        if (kind === 'leap') {
          // Donde sirva de atajo, si lo hay cerca; si se ha dicho dónde, ahí mismo, y en el lado que sirva.
          const cut = findShortcut(compiled, track, d ?? near + 600, d === undefined ? undefined : 0);
          if (cut) Object.assign(item, route.spotAt(cut.d), { lateral: cut.lateral, half: cut.half });
        }
        this.held.items = sketch.items.push(item) - 1;
      }
      else {
        // Entre este punto y el siguiente, sin que se note hasta que se mueva.
        const order = this.order(layer), next = order[(order.indexOf(this.index) + 1) % order.length], gap = order.length > 1 ? route.wrap(this.placeOf(layer, next) - near) : route.total;
        const at = d ?? near + Math.min(gap / 2, 3000), spot = route.spotAt(at);
        this.held[layer] = layer === 'heights' ? sketch.heights.push({ ...spot, y: compiled.heightAt(at) }) - 1 : sketch.widths.push({ ...spot, half: compiled.halfAt(at) }) - 1;
      }
    });
    this.at = this.place;
  }
  /** A mitad de la recta que sale de una esquina o, si hay un looping en ella, a mitad de camino hasta él: ahí otra esquina no cambia nada de lo que hay. */
  private middleOf(corner: number): number {
    const { route, omitted } = this.compiled, { pieces, corners } = this.sketch, long = route.sideLength(corner), from = route.arcs[corner] / 2, loop = pieces.find((piece) => piece.kind === 'loop' && piece.corner === corner && !omitted.includes(piece));
    const to = loop ? route.wrap(route.distanceOf(loop) - route.apexOf(corner)) : long - route.arcs[(corner + 1) % corners.length] / 2;
    return route.apexOf(corner) + (from + to) / 2;
  }
  /** Lleva la banda de salto que hay cogida al siguiente sitio de la vuelta desde el que se ataja, o al anterior. @returns si lo hay */
  aim(direction = 1): boolean {
    this.fresh();
    const { compiled, track, index } = this, { total } = compiled.route, cut = findShortcut(compiled, track, this.place + STRIDE * direction, (total - STRIDE * 2) * direction);
    if (!cut) return false;
    this.edit('', ({ items }) => { Object.assign(items[index], compiled.route.spotAt(cut.d), { lateral: cut.lateral, half: cut.half }); });
    this.at = this.place;
    return true;
  }
  /** La banda de la pista hecha que corresponde a una de las que se editan. */
  leapOf(index: number): LeapPad | null {
    const { track, compiled: { route } } = this, item = this.sketch.items[index];
    if (item?.kind !== 'leap') return null;
    const s = track.fromPlan(route.distanceOf(item) / route.total), away = ({ start, lateral }: LeapPad): number => Math.min(track.wrap(start - s), track.wrap(s - start)) + Math.abs(lateral - item.lateral) * 0.01;
    return track.zones.leaps.reduce<LeapPad | null>((best, one) => (best && away(best) <= away(one) ? best : one), null);
  }
  addChicane(): void {
    this.edit('', (sketch) => { this.held.corners = addChicane(sketch, this.index); });
    this.at = this.place;
  }
  /** Quita lo que hay cogido y coge lo anterior. */
  remove(): void {
    const { layer, index, compiled: { route } } = this, order = this.order(layer);
    if (index < 0 || (layer === 'corners' && order.length <= LIMITS.corners[0])) return;
    const before = order[(order.indexOf(index) + order.length - 1) % order.length];
    this.edit('', (sketch) => {
      if (layer === 'corners') removeCorner(sketch, route, index);
      else sketch[layer].splice(index, 1);
    });
    this.held[layer] = order.length > 1 ? before - Number(before > index) : -1;
    this.at = this.place;
  }
  /** Lleva lo que hay cogido a otro sitio de la vuelta. */
  moveTo(d: number, more?: (sketch: Sketch) => void): void {
    const { layer, index } = this, spot = this.compiled.route.spotAt(d);
    if (index < 0 || layer === 'corners') return;
    this.edit(`${layer} ${index}`, (sketch) => {
      Object.assign(sketch[layer][index], spot);
      more?.(sketch);
    });
    this.at = d;
  }
  /** Reparte los turbos por toda la vuelta. La misma pista los da siempre igual, y así al ir y volver entre dos opciones no bailan. */
  layPads(amount: Traits['pads'], chain: Traits['chain']): void { this.fresh(); this.edit('pads', (sketch) => relayPads(sketch, this.compiled, this.track, amount, chain, seededRandom(this.seed))); }
  layPits(count: number, width: Traits['pitWidth']): void { this.fresh(); this.edit('pits', (sketch) => relayPits(sketch, this.compiled, this.track, count, width, seededRandom(this.seed))); }
  /** Zonas de recarga que hay. */
  get zones(): number { return pitsOf(this.sketch, this.compiled); }
  private get seed(): number { return Math.round(this.compiled.route.total) + this.sketch.corners.length; }
  moveStart(d: number): void { this.edit('start', (sketch) => { Object.assign(sketch.start, this.compiled.route.spotAt(d)); }); }
  /** Lleva una esquina a otro punto del plano. */
  moveCorner(x: number, z: number): void { this.edit(`corners ${this.index}`, ({ corners }) => { Object.assign(corners[this.index], { x, z }); }); }

  // Lo que sale de todo ello.

  /** El punto de la calzada que está a esa distancia de la salida. */
  nearest(d: number): Mark { const { route: { total } } = this.compiled; return this.marks[Math.round((this.compiled.route.wrap(d) / total) * MARKS) % MARKS]; }
  /**
   * El que está más cerca de un punto del plano.
   * @param near por dónde se iba: donde la pista se cruza o pasa cerca de sí misma, se sigue por el mismo tramo
   */
  under(x: number, z: number, near: number | null = null): Mark {
    const { route } = this.compiled, away = ({ pos }: Mark): number => Math.hypot(pos.x - x, pos.z - z);
    let best = this.marks[0], least = Infinity;
    for (const mark of this.marks) {
      const gap = away(mark);
      if (gap < least) { best = mark; least = gap; }
    }
    if (near === null) return best;
    let closest = Infinity;
    for (const mark of this.marks) {
      const ahead = route.wrap(mark.d - near), along = Math.min(ahead, route.total - ahead), gap = away(mark);
      if (gap < least + mark.halfWidth && along * 0.2 + gap < closest) { best = mark; closest = along * 0.2 + gap; }
    }
    return best;
  }
  /** El que está a esa distancia sobre la pista. */
  markAt(s: number): Mark {
    let low = 0, high = this.marks.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.marks[middle].s <= s) low = middle;
      else high = middle - 1;
    }
    return this.marks[low];
  }

  private touch(): void {
    this.stale = true;
    this.kmh = null;
    this.tested = false;
    this.pilots = null;
    // Con la pista a medio rehacer, lo que se pregunta después tiene que ir ya con las esquinas nuevas.
    try { this.compiled = compile(this.sketch); } catch (error) { this.takeBack(error); }
  }

  /** De un cambio ha salido algo que no se puede construir: se vuelve a lo último que sí se pudo. */
  private takeBack(error: unknown): void {
    if (this.sound === '' || this.sound === JSON.stringify(this.sketch)) throw error;
    console.error('That change cannot be built:', error);
    this.sketch = JSON.parse(this.sound) as Sketch;
    this.settle();
    this.compiled = compile(this.sketch);
  }

  /** Una llamada por fotograma: rehace la pista si ha cambiado, sin gastar más de un tercio del tiempo en ello, y la prueba cuando se deja quieta. @returns lo que ha hecho */
  update(now = performance.now()): 'rebuilt' | 'tested' | null {
    if (this.stale) {
      if (now - this.built.time < this.built.cost * 3) return null;
      this.rebuild(now, false);
      return 'rebuilt';
    }
    if (this.tested || now - this.built.time < REST) return null;
    if (this.rough) {
      this.rebuild(now - REST);
      return 'rebuilt';
    }
    return this.drive(PILOT_TIME) ? 'tested' : null;
  }

  /** @param proven si los atajos se prueban en vuelo */
  private rebuild(now = performance.now(), proven = true): void {
    const start = performance.now();
    try {
      this.compiled = compile(this.sketch);
      this.track = buildCircuit(this.compiled.circuit, proven);
    } catch (error) {
      this.takeBack(error);
      this.track = buildCircuit(this.compiled.circuit, proven);
    }
    this.rough = !proven && this.track.zones.leaps.length > 0;
    this.sound = JSON.stringify(this.sketch);
    const { track } = this, { route: { total }, omitted, route } = this.compiled, frame = createFrame();
    this.marks = Array.from({ length: MARKS }, (_, i) => {
      const s = track.fromPlan(i / MARKS), { pos, basis: { left }, halfWidth, bend } = track.sample(s, frame);
      return { d: (i / MARKS) * total, s, pos: new Vec3().copy(pos), left: new Vec3().copy(left), halfWidth, bend };
    });
    this.warnings = [
      ...omitted.map((piece): Warning => ({ s: track.fromPlan(route.distanceOf(piece) / total), text: piece.kind === 'loop' ? 'There is no room for a loop here' : `The ${piece.kind} does not fit here: leave a gap to the start line and to other sections`, grave: false })),
      ...lookOver(track),
    ];
    this.stale = this.tested = false;
    this.kmh = null;
    this.pilots = null;
    // Lo que tarda una que se ha probado en vuelo no dice nada de las que vienen mientras se mueve algo.
    this.built = { cost: this.track.zones.leaps.length > 0 && proven ? this.built.cost : performance.now() - start, time: now };
  }

  /** ¿Es la pista hecha la de ahora, con los atajos ya probados? */
  get settled(): boolean { return !this.stale && !this.rough; }
  /** Se va a mirar la pista entera: tiene que ser ya la de ahora. */
  private fresh(): void { if (!this.settled) this.rebuild(); }
  /** Manda a los pilotos de pruebas, si no han corrido ya en esta versión, y espera a lo que digan. */
  test(): void {
    this.fresh();
    if (!this.tested) this.drive(Infinity);
  }
  /** Los pilotos de pruebas corren un rato, en ms. @returns si ya han acabado */
  private drive(time: number): boolean {
    const until = performance.now() + time, pilots = this.pilots ??= driving(this.track);
    let turn = pilots.next();
    while (!turn.done && performance.now() < until) turn = pilots.next();
    if (!turn.done) return false;
    const { value: verdict } = turn, warning = warningOf(verdict);
    this.pilots = null;
    this.tested = true;
    if ('kmh' in verdict) this.kmh = verdict.kmh;
    if (warning) this.warnings = [...this.warnings, warning];
    return true;
  }
  /** Ya han pasado los pilotos de pruebas por la pista como está ahora. */
  get proven(): boolean { return this.tested; }

  /** Lleva un valor al siguiente paso. */
  static nudge(value: number, direction: number, step: number, [least, most]: readonly [number, number]): number { return clamp(Math.round(value / step + direction) * step, least, most); }
}
