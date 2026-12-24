import { Vec3, lerp } from '../math/vec3';
import { LEAP_PAD_LENGTH } from '../physics/constants';
import type { ControlPoint, GroundZone, LeapPad, MineSpot, RailSpan, TrackSpan, TrackZone } from '../track/track';
import { Track, padSize } from '../track/track';
import type { BUILDINGS, GATES, Knot, OriginalLayout, SIGNS, Shape, Side } from './courseData';

/** Cuerdas en las que se parte cada tramo para medirlo, y cada cuánto se pone un punto del trazado nuestro. */
const CHORDS = 200;
const SPACING = 80;
const DEGREE = Math.PI / 180;

/** Tramo entre dos puntos del original. */
interface Segment {
  readonly knot: Knot;
  readonly next: Knot;
  /** Los cuatro puntos de los que sale la curva. */
  readonly posts: readonly [Knot, Knot, Knot, Knot];
  readonly tension: number;
  /** Distancia desde la meta, longitud y lo recorrido en cada cuerda. */
  readonly start: number;
  readonly length: number;
  readonly marks: readonly number[];
  /** Hacia dónde queda arriba al empezar. */
  readonly up: Vec3;
  /** Lo que tarda la carretera en abrirse en tubo, y al revés, por cada extremo. */
  readonly opens: number;
  readonly closes: number;
}

/** Curva cardinal con la tensión de cada tramo (course.c, Course_SplineGetPosition). */
function positionAt([p, a, b, n]: Segment['posts'], k: number, t: number, out: Vec3): Vec3 {
  const t2 = t * t, t3 = t2 * t, wp = (2 * t2 - t - t3) * k, wa = (2 - k) * t3 + (k - 3) * t2 + 1, wb = (k - 2) * t3 + (3 - 2 * k) * t2 + k * t, wn = (t3 - t2) * k;
  return out.set(wp * p.x + wa * a.x + wb * b.x + wn * n.x, wp * p.y + wa * a.y + wb * b.y + wn * n.y, wp * p.z + wa * a.z + wb * b.z + wn * n.z);
}

/** Derivada de la anterior (course.c, Course_SplineGetTangent). */
function tangentAt([p, a, b, n]: Segment['posts'], k: number, t: number, out: Vec3): Vec3 {
  const t2 = t * t, wp = (4 * t - 1 - 3 * t2) * k, wa = (6 - 3 * k) * t2 + (2 * k - 6) * t, wb = (3 * k - 6) * t2 + (6 - 4 * k) * t + k, wn = (3 * t2 - 2 * t) * k;
  return out.set(wp * p.x + wa * a.x + wb * b.x + wn * n.x, wp * p.y + wa * a.y + wb * b.y + wn * n.y, wp * p.z + wa * a.z + wb * b.z + wn * n.z);
}

const between = (a: Knot, b: Knot): Vec3 => new Vec3(b.x - a.x, b.y - a.y, b.z - a.z);

/**
 * Tensión con la que a mitad del tramo se va igual de deprisa que en sus extremos: la media de las dos que salen, una por extremo
 * (course.c, func_8009DB28).
 */
function tensionOf([p, a, b, n]: Segment['posts']): number {
  const chord = between(b, a), wide = between(n, p).addScaled(chord, 1), spread = wide.dot(wide) / 16, mix = chord.dot(wide) * 0.75, reach = chord.dot(chord) * 9;
  const solve = (end: Vec3): number => {
    const square = spread - end.dot(end), root = Math.sqrt(Math.max(0, mix * mix - square * reach));
    return Math.abs(square) < 0.05 ? 1 : square < 0 ? (mix - root) / (2 * square) : (mix + root) / (2 * square);
  };
  const tension = (solve(between(p, b)) + solve(between(a, n))) / 2;
  return tension > 0 && tension < 2 ? tension : 1;
}

/** Arriba en un punto: la vertical, tumbada lo que diga el peralte alrededor de la marcha (EA90.c, func_80074CE4). */
function upAt(tangent: Vec3, bank: number): Vec3 {
  const forward = new Vec3().copy(tangent).normalize(), flat = Math.hypot(forward.x, forward.z);
  // En una pared a plomo no hay vertical que valga: se toma el eje que toma el original.
  const left = flat > 1e-6 ? new Vec3(forward.z / flat, 0, -forward.x / flat) : new Vec3(0, 0, Math.sign(forward.y));
  const up = new Vec3().crossVectors(forward, left).normalize(), angle = bank * DEGREE;
  return up.scale(Math.cos(angle)).addScaled(left, -Math.sin(angle));
}

/** Lo que tarda cada forma en salir de la carretera (course.c, gTrackJoinUpperLength). Solo cuentan las que se curvan. */
const JOIN = 1000;
const isRound = (shape: Shape): boolean => shape === 'pipe' || shape === 'cylinder' || shape === 'halfPipe';
/** Las formas que se unen con todas las demás (fzx_course.h, TRACK_FLAG_JOINABLE). */
const joins = (shape: Shape): boolean => shape === 'road' || shape === 'air';

function segmentsOf(knots: readonly Knot[]): Segment[] {
  const n = knots.length, at = (i: number): Knot => knots[(i + n) % n], point = new Vec3(), last = new Vec3(), step = new Vec3();
  let start = 0;
  return knots.map((knot, i) => {
    const posts = [at(i - 1), knot, at(i + 1), at(i + 2)] as const, tension = tensionOf(posts), marks = [0];
    positionAt(posts, tension, 0, last);
    for (let k = 1; k <= CHORDS; k++) {
      positionAt(posts, tension, k / CHORDS, point);
      marks.push(marks[k - 1] + step.subVectors(point, last).length());
      last.copy(point);
    }
    const length = marks[CHORDS], join = isRound(knot.shape) ? Math.min(JOIN, length / 2) : 0;
    const segment: Segment = {
      knot, next: at(i + 1), posts, tension, start, length, marks, up: upAt(tangentAt(posts, tension, 0, step), knot.bank),
      opens: joins(at(i - 1).shape) ? join : 0, closes: joins(at(i + 1).shape) ? join : 0,
    };
    start += length;
    return segment;
  });
}

/** Lo que abarca cada sección curva: el tubo y el cilindro, la vuelta entera; el medio tubo, hasta 22,5 grados por debajo del eje (racer.c, func_8008FC80). */
const SPANS: Partial<Record<Shape, number>> = { pipe: Math.PI * 2, cylinder: -Math.PI * 2, halfPipe: Math.PI * 0.75 };

/** El parámetro de la curva a `d` unidades del principio del tramo. */
function parameterAt({ marks }: Segment, d: number): number {
  let low = 0, high = CHORDS;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (marks[middle] <= d) low = middle; else high = middle;
  }
  return (low + (d - marks[low]) / Math.max(1e-6, marks[high] - marks[low])) / CHORDS;
}

/** Semiancho de la calzada en una fracción del tramo, y cuánto se aparta su centro de la línea, hacia la izquierda. */
const halfAt = ({ knot, next }: Segment, f: number): number => (lerp(knot.left, next.left, f) + lerp(knot.right, next.right, f)) / 2;
const asideAt = ({ knot, next }: Segment, f: number): number => (lerp(knot.left, next.left, f) - lerp(knot.right, next.right, f)) / 2;

/** Punto de nuestro trazado a `d` unidades del principio de un tramo. */
function pointAt(segment: Segment, ups: readonly [Vec3, Vec3], d: number): ControlPoint {
  const { posts, tension, length, knot, opens, closes } = segment, t = parameterAt(segment, d), f = d / length, pos = positionAt(posts, tension, t, new Vec3());
  const forward = tangentAt(posts, tension, t, new Vec3()).normalize(), left = new Vec3().crossVectors(new Vec3().lerpVectors(ups[0], ups[1], f), forward).normalize(), up = new Vec3().crossVectors(forward, left);
  const half = halfAt(segment, f), span = SPANS[knot.shape];
  pos.addScaled(left, asideAt(segment, f));
  if (span === undefined) return { pos, halfWidth: half, bank: 0, bend: 0, up };
  // La línea del original va por el eje; la nuestra, por el asfalto: al abrirse, el suelo baja poco a poco del eje al fondo del tubo.
  const open = Math.min(1, opens > 0 ? d / opens : 1, closes > 0 ? (length - d) / closes : 1), round = Math.abs(span) / 2;
  return { pos: pos.addScaled(up, -Math.sign(span) * half * open), halfWidth: half * (1 + (round - 1) * open), bank: 0, bend: span * open, up };
}

/** Cuánto se separa del borde el eje de un turbo que va a un lado (course_gadgets.c, Course_SegmentDashInit). */
const DASH_INSET = 100;
/** En una sección curva los turbos van a un ángulo del fondo, en grados y hacia la izquierda (Course_SegmentDashInit). */
const DASH_ANGLES: Partial<Record<Shape, Readonly<Record<'middle' | 'left' | 'right', number>>>> = {
  halfPipe: { middle: 0, left: 45, right: -45 }, pipe: { middle: 22.5, left: 157.5, right: -112.5 }, cylinder: { middle: -22.5, left: -157.5, right: 112.5 },
};
/** Desde dónde llegan al borde la recarga, el hielo y la tierra que van a un lado (Course_SegmentPitInit). */
const STRIP_INSET = 100;
/** Dónde va una banda de salto: a 100 unidades del final del tramo (Course_JumpsInit). */
const JUMP_BEFORE_END = 100;
/** Filas de minas de un tramo, en partes de su longitud, y a qué parte del ancho van (Course_LandminesInit). */
const MINES: Readonly<Record<'middle' | 'left' | 'right', { readonly parts: number; readonly spots: ReadonlyArray<readonly [number, number]> }>> = {
  middle: { parts: 5, spots: [[1, -1 / 4], [1, 1 / 4], [2, 0], [3, -1 / 4], [3, 1 / 4], [4, 0]] },
  left: { parts: 6, spots: [[0, 1 / 8], [1, 3 / 8], [2, 1 / 8], [3, 3 / 8], [4, 1 / 8], [5, 3 / 8]] },
  right: { parts: 6, spots: [[0, -1 / 8], [1, -3 / 8], [2, -1 / 8], [3, -3 / 8], [4, -1 / 8], [5, -3 / 8]] },
};

/** Franja de un tramo entero: a un lado, a los dos o por el centro. Si la calzada cambia de ancho, la franja va con ella. */
function strips(segment: Segment, side: Side): TrackZone[] {
  const { start, length } = segment, near = halfAt(segment, 0), far = halfAt(segment, 1);
  const lane = (from: number, half: number): { lateral: number; halfWidth: number } => { const edge = Math.max(from, half); return { lateral: (from + edge) / 2, halfWidth: (edge - from) / 2 }; };
  if (side === 'middle') return [{ start, length, lateral: 0, halfWidth: Math.min(STRIP_INSET, near), end: { lateral: 0, halfWidth: Math.min(STRIP_INSET, far) } }];
  return (side === 'all' ? [1, -1] : side === 'left' ? [1] : [-1]).flatMap((sign) => {
    const a = lane(STRIP_INSET, near), b = lane(STRIP_INSET, far);
    return a.halfWidth + b.halfWidth > 0 ? [{ start, length, lateral: a.lateral * sign, halfWidth: a.halfWidth, end: { lateral: b.lateral * sign, halfWidth: b.halfWidth } }] : [];
  });
}

/** Une los tramos seguidos que cumplen algo; el que pasa por la meta también es uno solo. */
function runs(segments: readonly Segment[], total: number, fits: (knot: Knot) => boolean): TrackSpan[] {
  const out: Array<{ start: number; length: number }> = [];
  let before = false;
  for (const { knot, start, length } of segments) {
    const now = fits(knot);
    if (now && before) out[out.length - 1].length += length;
    else if (now) out.push({ start, length });
    before = now;
  }
  const [first] = out, last = out[out.length - 1];
  if (out.length > 1 && first.start === 0 && last.start + last.length > total - 1) {
    out.shift();
    last.length += first.length;
  }
  return out;
}

/** Una pista del cartucho, y a qué altura del suelo va su punto más bajo: el original no tiene suelo, y el nuestro depende del decorado. */
export interface OriginalCircuit extends OriginalLayout { readonly clearance?: number }

/** Altura a la que se pasa por encima del borde de una carretera, y por encima de los muros altos (racer.c, func_8008EC38 y func_8008EC58). */
const RAILS = { road: 40, walled: 145 } as const;

/** Construye en nuestro motor una pista del cartucho: el mismo trazado, los mismos anchos y peraltes y cada cosa en su sitio. */
export function buildOriginal({ knots, clearance }: OriginalCircuit): Track {
  const segments = segmentsOf(knots), { start: before, length: rest } = segments[segments.length - 1], total = before + rest;
  const count = Math.round(total / SPACING), points: ControlPoint[] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const d = (i * total) / count;
    while (k < segments.length - 1 && d >= segments[k].start + segments[k].length) k++;
    points.push(pointAt(segments[k], [segments[k].up, segments[(k + 1) % segments.length].up], d - segments[k].start));
  }
  const boostPads: TrackZone[] = [], pits: TrackZone[] = [], grounds: GroundZone[] = [], leaps: LeapPad[] = [], mines: MineSpot[] = [];
  for (const segment of segments) {
    const { knot, start, length } = segment, { shape } = knot;
    if (knot.pit) pits.push(...strips(segment, knot.pit));
    if (knot.ice) grounds.push(...strips(segment, knot.ice).map((zone) => ({ ...zone, kind: 'ice' as const })));
    if (knot.dirt) grounds.push(...strips(segment, knot.dirt).map((zone) => ({ ...zone, kind: 'mud' as const })));
    if (knot.dash && knot.dash !== 'all') {
      const half = halfAt(segment, 0.5), angle = DASH_ANGLES[shape]?.[knot.dash], sign = { left: 1, right: -1, middle: 0 }[knot.dash];
      // En plano crece con la calzada, medida al empezar el tramo; en una sección curva es siempre el pequeño (Course_CurvedDashVerticesInit).
      const size = padSize(angle === undefined ? halfAt(segment, 0) : 0);
      boostPads.push({ start: start + length / 2, ...size, lateral: angle === undefined ? sign * Math.max(0, half - DASH_INSET) : angle * DEGREE * half });
    }
    if (knot.jump && knot.jump !== 'middle') {
      const f = 1 - JUMP_BEFORE_END / length, half = halfAt(segment, f), sign = { left: 1, right: -1, all: 0 }[knot.jump];
      leaps.push({ start: start + length - JUMP_BEFORE_END, length: LEAP_PAD_LENGTH, lateral: (sign * half) / 2, halfWidth: sign === 0 ? half : half / 2, landing: null });
    }
    if (knot.mines && knot.mines !== 'all') {
      const { parts, spots } = MINES[knot.mines];
      mines.push(...spots.map(([row, across]) => ({ s: start + (length * row) / parts, lateral: across * 2 * halfAt(segment, row / parts) })));
    }
  }
  return new Track(points, {
    boostPads, pits, grounds, leaps, mines, jumps: [], loops: [],
    gaps: runs(segments, total, ({ shape }) => shape === 'air'),
    open: runs(segments, total, ({ shape }) => shape === 'open' || shape === 'halfPipe'),
    tunnels: runs(segments, total, ({ shape }) => shape === 'tunnel'),
    rails: (['road', 'walled'] as const).flatMap((kind) => runs(segments, total, ({ shape }) => shape === kind).map((span): RailSpan => ({ ...span, top: RAILS[kind] }))),
  }, clearance);
}

/** Tramo de asfalto de una sola clase: su forma y cuál de los de esa forma es. */
export interface Stretch extends TrackSpan { readonly shape: Shape; readonly finish: number }
/** Adorno junto a la pista: a qué distancia de la meta y a qué lado, 1 a la izquierda, -1 a la derecha y 0 de lado a lado. */
export interface Ornament { readonly s: number; readonly kind: (typeof GATES)[number] | (typeof BUILDINGS)[number] | (typeof SIGNS)[number]; readonly side: 1 | -1 | 0 }

const SIDES_OF: Readonly<Record<Side, ReadonlyArray<Ornament['side']>>> = { left: [1], right: [-1], middle: [0], all: [1, -1] };

/** Con qué se viste una pista del cartucho: el asfalto de cada tramo y lo que hay a los lados. */
export function dressingOf({ knots }: OriginalLayout): { readonly stretches: readonly Stretch[]; readonly ornaments: readonly Ornament[] } {
  const stretches: Stretch[] = [], ornaments: Ornament[] = [];
  for (const { knot, start, length } of segmentsOf(knots)) {
    const { shape, finish, gate, building, sign } = knot, before = stretches[stretches.length - 1];
    if (before?.shape === shape && before.finish === finish) stretches[stretches.length - 1] = { ...before, length: before.length + length };
    else stretches.push({ start, length, shape, finish });
    /** Todo va en el punto mismo, y los carteles, a los dos lados (course_gadgets.c, Course_TallBuildingsInit y siguientes). */
    const put = (kind: Ornament['kind'], sides: Side): void => { for (const side of SIDES_OF[sides]) ornaments.push({ s: start, kind, side }); };
    if (gate) put(gate, 'middle');
    if (building) put(building.kind, building.side);
    if (sign) put(sign, sign === 'overhead' ? 'middle' : 'all');
  }
  return { stretches, ornaments };
}
