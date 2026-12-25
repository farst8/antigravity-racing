import * as exact from '../math/exact';
import { clamp } from '../math/vec3';
import { CLEARANCE, MORPH, SECTIONS } from '../generator/blueprint';
import { FALL, RUN } from '../generator/layout';
import { PAD, PIT } from '../generator/supplies';
import type { CircuitSpec, Corner, GroundSpec, JumpSpec, LeapSpec, Loop, Profile, ZoneSpec } from '../track/circuitBuilder';
import { measureCorners, measureLoop, profileAt } from '../track/circuitBuilder';
import type { Bend, Item, Piece, Sketch, Spot } from './sketch';
import { isRound } from './sketch';

/** Recta que se deja, como poco, antes y después de un looping. */
const LOOP_MARGIN = 500;
/** Tangente de medio giro por debajo de la que una esquina no gira, y da igual su radio. */
const STRAIGHT = 1e-6;
const USUAL_HALF = 350;
/** Asfalto que queda entre una banda de salto y el borde. */
const LEAP_EDGE = 10;
/** Lo que se adelanta y se retrasa el peralte propio de una curva respecto a su arco. */
const BANK_LEAD = 600;
/** Dos puntos de un perfil no se ponen más juntos que esto. */
const NEAR = 1;

type Points = Array<[at: number, value: number]>;

/** La vuelta medida: a qué distancia de la salida queda cada sitio, por el centro de la pista y en planta. */
export class Route {
  /** @param apexes distancia a la mitad de cada curva; @param arcs lo que mide cada una */
  constructor(readonly total: number, private readonly apexes: readonly number[], readonly arcs: readonly number[]) {}

  /** De la mitad de una curva a la mitad de la siguiente. */
  sideLength(corner: number): number {
    const gap = this.apexes[(corner + 1) % this.apexes.length] - this.apexes[corner];
    return gap > 0 ? gap : gap + this.total;
  }
  wrap(d: number): number { return ((d % this.total) + this.total) % this.total; }
  distanceOf({ corner, along }: Spot): number { return this.wrap(this.apexes[corner] + along * this.sideLength(corner)); }
  apexOf(corner: number): number { return this.apexes[corner]; }
  spotAt(d: number): Spot {
    const at = this.wrap(d);
    let corner = 0, least = Infinity;
    this.apexes.forEach((apex, i) => {
      const past = this.wrap(at - apex);
      if (past < least) { least = past; corner = i; }
    });
    return { corner, along: Math.min(1, least / this.sideLength(corner)) };
  }
}

export interface Compiled {
  readonly circuit: CircuitSpec;
  readonly route: Route;
  /** Radio con el que ha quedado cada esquina: si no cabía el pedido, uno menor. */
  readonly radii: readonly number[];
  /** Lo que se ha quedado fuera: loopings que no caben en su recta y tramos redondos encima de otro o de la salida. */
  readonly omitted: readonly Piece[];
  /** Altura y semiancho de la calzada según los puntos que hay puestos, a cierta distancia de la salida: sin contar saltos ni tubos. */
  readonly heightAt: (d: number) => number;
  readonly halfAt: (d: number) => number;
}

/** Mide un trazado de esquinas y loopings, empezando a contar en la línea de salida. */
export function routeOf(corners: ReadonlyArray<Corner | Loop>, startAt: number): { readonly route: Route; /** Entrada de cada looping, por orden. */ readonly loops: readonly number[] } {
  const stretches = measureCorners(corners), last = stretches.length - 1, apexes: number[] = [], arcs: number[] = [], loops: number[] = [];
  let at = stretches[last].straight * (1 - startAt);
  corners.forEach((c, i) => {
    const { arc, straight } = stretches[i];
    if ('loop' in c) loops.push(at);
    else {
      apexes.push(at + arc / 2);
      arcs.push(arc);
    }
    at += arc + (i === last ? straight * startAt : straight);
  });
  return { route: new Route(at, apexes, arcs), loops };
}

type LoopPiece = Extract<Piece, { kind: 'loop' }>;
/** Un lado del trazado: rumbo y largo, y el looping que lleva, si tiene. */
interface Side { readonly hx: number; readonly hz: number; readonly long: number; readonly loop: { readonly piece: LoopPiece; readonly advance: number; readonly length: number } | null }

const sizes = new Map<string, ReturnType<typeof measureLoop>>();
/** Medir un looping cuesta, y mientras se edita se pide el mismo una y otra vez. */
export function sizeOfLoop({ radius, shift }: Pick<LoopPiece, 'radius' | 'shift'>): ReturnType<typeof measureLoop> {
  const key = `${radius}/${shift}`, size = sizes.get(key) ?? measureLoop(radius, shift);
  if (sizes.size > 60) sizes.clear();
  sizes.set(key, size);
  return size;
}

/** Rumbos de los lados. En los que llevan looping, la recta no apunta a la esquina siguiente: su salida queda a un lado. */
function sidesOf({ corners, pieces }: Sketch, omitted: Piece[]): Side[] {
  const loops = new Map<number, LoopPiece>();
  for (const piece of pieces) if (piece.kind === 'loop') {
    if (loops.has(piece.corner)) omitted.push(piece);
    else loops.set(piece.corner, piece);
  }
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length], d = Math.max(1, exact.hypot(b.x - a.x, b.z - a.z)), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, piece = loops.get(i);
    if (!piece) return { hx: ux, hz: uz, long: d, loop: null };
    const { shift } = piece, size = sizeOfLoop(piece), long = Math.sqrt(Math.max(0, d * d - shift * shift));
    if (long < size.advance + LOOP_MARGIN * 2) {
      omitted.push(piece);
      return { hx: ux, hz: uz, long: d, loop: null };
    }
    // En planta (x, z), la izquierda de (hx, hz) es (hz, −hx).
    return { hx: (ux * long - uz * shift) / d, hz: (uz * long + ux * shift) / d, long, loop: { piece, ...size } };
  });
}

/** Dos esquinas en el mismo sitio, o una vuelta sobre el mismo camino, no tienen curva que las una: se apartan un poco. */
const TOUCHING = 40, FULL_BACK = -0.99995;
function apart(corners: readonly Bend[]): Bend[] {
  const out = corners.map((corner) => ({ ...corner })), n = out.length;
  for (let pass = 0; pass < 3; pass++) out.forEach((b, i) => {
    const a = out[(i + n - 1) % n], c = out[(i + 1) % n];
    if (exact.hypot(b.x - a.x, b.z - a.z) < TOUCHING) { b.x += TOUCHING * (1 + i % 2); b.z += TOUCHING * 1.5; }
    const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z, u = exact.hypot(ux, uz), v = exact.hypot(vx, vz);
    if (ux * vx + uz * vz > FULL_BACK * u * v) return;
    b.x += (uz / u) * Math.min(u, v) * 0.03;
    b.z -= (ux / u) * Math.min(u, v) * 0.03;
  });
  return out;
}

/** Redondea las esquinas y pone los loopings: el trazado que entiende circuitBuilder.ts, con la salida en el último lado. */
function outline(drawn: Sketch, omitted: Piece[]): { corners: Array<Corner | Loop>; startAt: number; radii: number[] } {
  const sketch = { ...drawn, corners: apart(drawn.corners) }, { corners, start } = sketch, n = corners.length, sides = sidesOf(sketch, omitted);
  const turns = sides.map(({ hx, hz }, i) => { const from = sides[(i + n - 1) % n]; return exact.acos(clamp(from.hx * hx + from.hz * hz, -1, 1)); });
  const bites = turns.map((turn) => exact.tan(turn / 2)), cuts = corners.map(({ radius }, i) => radius * bites[i]);
  // Cuando dos curvas no caben en su recta se encogen las dos.
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n, { long, loop } = sides[i], room = Math.max(1, (long - (loop ? loop.advance + LOOP_MARGIN * 2 : 0)) * 0.999), asked = cuts[i] + cuts[next];
    if (asked <= room) continue;
    cuts[i] *= room / asked;
    cuts[next] *= room / asked;
  }
  const radii = corners.map(({ radius }, i) => (bites[i] < STRAIGHT ? radius : cuts[i] / bites[i]));
  const half = (i: number): number => (radii[i % n] * turns[i % n]) / 2;
  const out: Array<Corner | Loop> = [];
  let startAt = 0.5;
  for (let k = 1; k <= n; k++) {
    const i = (start.corner + k) % n, { hx, hz, long, loop } = sides[i], { x, z } = corners[i], straight = long - cuts[i] - cuts[(i + 1) % n] - (loop?.advance ?? 0);
    out.push({ x, z, radius: radii[i] });
    const span = half(i) + straight + (loop?.length ?? 0) + half(i + 1);
    let before = straight;
    if (loop) {
      before = straight < LOOP_MARGIN * 2 ? straight / 2 : clamp(loop.piece.along * span - half(i), LOOP_MARGIN, straight - LOOP_MARGIN);
      const at = cuts[i] + before, entry = { x: x + hx * at, z: z + hz * at, loop: loop.piece.radius, shift: loop.piece.shift };
      // El lado de la salida es el que cierra: si el looping va después de la línea, es lo primero de la vuelta.
      if (k === n && start.along * span < half(i) + before + loop.length / 2) out.unshift(entry);
      else out.push(entry);
    }
    if (k < n) continue;
    const past = start.along * span - half(i), beyond = loop !== null && past > before + loop.length / 2;
    startAt = beyond ? (past - before - loop.length) / Math.max(1, straight - before) : past / Math.max(1, before);
  }
  return { corners: out, startAt: clamp(startAt, 0.02, 0.98), radii };
}

/** Cierra un perfil: lo que vale en la salida es lo que toca entre el último punto y el primero. @param gained lo que ha crecido al dar la vuelta */
function closed(points: Points, total: number, usual: number, gained = 0): Points {
  const sorted = points.filter(([d]) => d < total - NEAR).sort((a, b) => a[0] - b[0]).filter(([d], i, all) => i === 0 || d > all[i - 1][0] + NEAR);
  if (sorted.length === 0) return [[0, usual], [total, usual + gained]];
  const [first] = sorted, last = sorted[sorted.length - 1];
  const start = first[0] <= NEAR ? first[1] : profileAt([[last[0] - total, last[1] - gained], [first[0], first[1]]], 0);
  return [[0, start], ...sorted.filter(([d]) => d > NEAR), [total, start + gained]];
}

/** Trozos que dan la vuelta por la salida, partidos en dos. */
function split(from: number, length: number, total: number): Array<[number, number]> {
  return from + length <= total ? [[from, from + length]] : [[from, total], [0, from + length - total]];
}

/** El circuito empieza por la esquina que va detrás de la salida: aquí se vuelven a contar por el orden en el que se editan. */
function inOwnOrder(route: Route, { corners, start }: Sketch): Route {
  const from = corners.map((_, i) => (i - start.corner - 1 + corners.length * 2) % corners.length);
  return new Route(route.total, from.map((k) => route.apexOf(k)), from.map((k) => route.arcs[k]));
}

/** Convierte lo que se edita en un circuito. Siempre sale algo que dibujar: lo que no cabe se encoge o se deja fuera. */
export function compile(sketch: Sketch): Compiled {
  const omitted: Piece[] = [], { corners, startAt, radii } = outline(sketch, omitted), route = inOwnOrder(routeOf(corners, startAt).route, sketch), { total } = route, { pieces, items, place, bank } = sketch;
  const at = (d: number): number => clamp(d / total, 0, 1), profile = (points: Points): Profile => points.map(([d, v]) => [at(d), v] as const);

  const jumps = pieces.flatMap((piece) => (piece.kind === 'jump' ? [{ lip: route.distanceOf(piece), rise: piece.rise, drop: piece.drop }] : [])).sort((a, b) => a.lip - b.lip);
  // Las alturas de circuitBuilder.ts no cuentan lo que se baja en cada salto: hay que devolvérselo.
  const lost = (d: number): number => jumps.reduce((sum, { lip, drop }) => sum + (lip < d ? drop : 0), 0), dropped = lost(Infinity);
  const heights = closed(sketch.heights.map((rise) => { const d = route.distanceOf(rise); return [d, rise.y + lost(d)]; }), total, 0, dropped);

  const open = closed(sketch.widths.map((breadth) => [route.distanceOf(breadth), breadth.half]), total, USUAL_HALF), bends: Points = [[0, 0]];
  let widths = open;
  const rounds = pieces.filter(isRound).map((piece) => ({ piece, from: route.distanceOf(piece) })).sort((a, b) => a.from - b.from);
  for (const { piece, from } of rounds) {
    const { kind, length, half } = piece, to = Math.min(from + length, total - NEAR * 2), [end] = bends[bends.length - 1], ease = Math.min(MORPH, (to - from) * 0.45);
    // Ni encima de otra ni en la línea de salida.
    if (from < end + NEAR || to - from < MORPH) {
      omitted.push(piece);
      continue;
    }
    bends.push([from, 0], [from + ease, SECTIONS[kind].bend], [to - ease, SECTIONS[kind].bend], [to, 0]);
    widths = [...widths.filter(([d]) => d < from - NEAR), [from, profileAt(open, from)], [from + ease, half], [to - ease, half], [to, profileAt(open, to)], ...widths.filter(([d]) => d > to + NEAR)];
  }
  bends.push([total, 0]);

  const halfAt = (d: number): number => profileAt(widths, d);
  const zone = ({ kind, length, lateral, half, ...spot }: Item, edge: number): ZoneSpec => {
    const d = route.distanceOf(spot), room = halfAt(route.wrap(d + length / 2)) - edge, halfWidth = Math.min(half, Math.max(40, room));
    return { at: at(d), length, lateral: clamp(lateral, -Math.max(0, room - halfWidth), Math.max(0, room - halfWidth)), halfWidth };
  };
  const only = (kind: Item['kind']): Item[] => items.filter((item) => item.kind === kind), byPlace = (a: ZoneSpec, b: ZoneSpec): number => a.at - b.at;
  const spans = (kind: 'open' | 'tunnel'): Array<[number, number]> =>
    pieces.flatMap((piece) => (piece.kind === kind ? split(route.distanceOf(piece), Math.min(piece.length, total * 0.9), total) : [])).map(([from, to]): [number, number] => [at(from), at(to)]).sort((a, b) => a[0] - b[0]);
  const own = sketch.corners.some((corner) => corner.bank !== null), leaps = only('leap').map((item): LeapSpec => { const { at: from, lateral, halfWidth } = zone(item, LEAP_EDGE); return { at: from, lateral, halfWidth, to: 'find' }; }).sort((a, b) => a.at - b.at);
  return {
    circuit: {
      corners, startAt, heights: profile(heights), halfWidths: profile(widths), bends: profile(bends), maxBank: bank, ...(own ? { bankLimits: profile(banksOf(sketch, route)) } : {}), byPlan: true, tight: true,
      jumps: jumps.map(({ lip, rise, drop }): JumpSpec => ({ at: at(lip), run: RUN, rise, fall: FALL, drop })),
      boostPads: only('boost').map((item) => zone(item, PAD.edge)).sort(byPlace), pits: only('energy').map((item) => zone(item, PIT.edge)).sort(byPlace),
      grounds: (['ice', 'mud'] as const).flatMap((kind) => only(kind).map((item): GroundSpec => ({ ...zone(item, 0), kind }))).sort(byPlace),
      open: spans('open'), tunnels: spans('tunnel'), clearance: CLEARANCE[place], ...(leaps.length > 0 ? { leaps } : {}),
    },
    route, radii, omitted, heightAt: (d) => profileAt(heights, route.wrap(d)) - lost(route.wrap(d)), halfAt: (d) => profileAt(open, route.wrap(d)),
  };
}

/** Peralte máximo en cada sitio: el de cada curva, de un poco antes a un poco después de su arco. */
function banksOf({ corners, bank }: Sketch, route: Route): Points {
  const points: Points = [];
  corners.forEach((corner, i) => {
    const apex = route.apexOf(i), reach = (side: number): number => Math.min(route.arcs[i] / 2 + BANK_LEAD, route.sideLength(side) * 0.45), value = corner.bank ?? bank;
    points.push([route.wrap(apex - reach((i + corners.length - 1) % corners.length)), value], [route.wrap(apex + reach(i)), value]);
  });
  return closed(points, route.total, bank);
}
