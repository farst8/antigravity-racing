import * as exact from '../math/exact';
import { Basis, Vec3, lerp } from '../math/vec3';

/** Sección de la pista en una distancia `s`, medida en su línea central. */
export interface TrackFrame {
  readonly pos: Vec3;
  readonly basis: Basis;
  halfWidth: number;
  /** Curvatura en planta con signo: positiva hacia la izquierda. */
  curvature: number;
  /** Curvatura hacia arriba o abajo de la propia pista: positiva si se levanta por delante, negativa si se aleja. */
  rise: number;
  /**
   * Ángulo total que abarca la sección: 0 plana, π medio tubo, 2π tubo cerrado. Negativo si se curva al revés y se
   * corre por fuera: −2π es un cilindro (fzx_course.h, TRACK_SHAPE_CYLINDER).
   */
  bend: number;
}

/** Punto de la superficie bajo la nave. `lateral` se mide sobre el arco de la sección. */
export interface SurfacePoint {
  s: number;
  lateral: number;
  height: number;
  halfWidth: number;
  curvature: number;
  bend: number;
  readonly pos: Vec3;
  readonly basis: Basis;
}

export const createFrame = (): TrackFrame => ({
  pos: new Vec3(), basis: new Basis(), halfWidth: 0, curvature: 0, rise: 0, bend: 0,
});
export const createSurfacePoint = (): SurfacePoint => ({
  s: 0, lateral: 0, height: 0, halfWidth: 0, curvature: 0, bend: 0, pos: new Vec3(), basis: new Basis(),
});

export interface ControlPoint {
  readonly pos: Vec3;
  readonly halfWidth: number;
  /** Peralte en radianes: positivo inclina hacia la izquierda. Puede dar vueltas completas: entre dos puntos se va por el camino corto. */
  readonly bank: number;
  readonly bend: number;
  /** Hacia dónde queda arriba, sin contar el peralte. Solo hace falta en un looping: fuera de él, la vertical. */
  readonly up?: Vec3;
}

/** Zona rectangular sobre el asfalto. */
export interface TrackZone {
  readonly start: number;
  readonly length: number;
  readonly lateral: number;
  readonly halfWidth: number;
  /** Si no va siempre por el mismo carril ni mide lo mismo, cómo acaba: entre medias, cambia por igual. */
  readonly end?: { readonly lateral: number; readonly halfWidth: number };
}
/** Semiancho de calzada hasta el que un turbo mide lo de siempre, y eso que mide. */
const PAD_ROAD = 260;
const PAD = { length: 150, halfWidth: 50 } as const;
/** Lo que mide un turbo en una calzada así de ancha: de ahí en adelante crece con ella, a lo largo y a lo ancho (course_gadgets.c, segmentScale). */
export function padSize(halfRoad: number): Pick<TrackZone, 'length' | 'halfWidth'> {
  const scale = Math.max(1, halfRoad / PAD_ROAD);
  return { length: PAD.length * scale, halfWidth: PAD.halfWidth * scale };
}
/** Tramo de la vuelta, en unidades. */
export interface TrackSpan { readonly start: number; readonly length: number }
/** Rampa de salto: dónde empieza a subir, dónde está el filo, dónde termina el escalón y, si se sabe, dónde conviene caer, en unidades. */
export interface JumpZone { readonly start: number; readonly lip: number; readonly end: number; readonly aim?: number }
/** Dónde se cae al atajar con una banda: el tramo de más adelante, su carril y, si se sabe, desde qué velocidad se llega y con cuál se pasa uno de largo, en km/h. */
export interface LeapLanding { readonly s: number; readonly lateral: number; readonly kmh?: number; readonly most?: number }
/** Banda que lanza la nave por el aire (course_gadgets.c, Course_JumpsInit). */
export interface LeapPad extends TrackZone {
  /** Dónde se cae si se usa para atajar. Sin él, solo es un salto. */
  readonly landing: LeapLanding | null;
}
/** Suelo especial: el hielo desliza y el barro frena (fzx_course.h, ICE_* y DIRT_*). */
export type GroundKind = 'ice' | 'mud';
export interface GroundZone extends TrackZone { readonly kind: GroundKind }
/** Mina en el asfalto (course_gadgets.c, Course_LandminesInit). */
export interface MineSpot { readonly s: number; readonly lateral: number }
export interface RailSpan extends TrackSpan { readonly top: number }
export interface TrackZones {
  readonly boostPads: readonly TrackZone[];
  readonly pits: readonly TrackZone[];
  /** Tramos sin muros, por los que se puede caer (fzx_course.h, TRACK_SHAPE_BORDERLESS_ROAD). */
  readonly open: readonly TrackSpan[];
  /** Tramos bajo techo, dentro de un túnel. */
  readonly tunnels: readonly TrackSpan[];
  readonly loops: readonly TrackSpan[];
  readonly jumps: readonly JumpZone[];
  readonly leaps: readonly LeapPad[];
  readonly grounds: readonly GroundZone[];
  /** Huecos: la pista se corta y sigue más allá; hay que pasarlos volando (fzx_course.h, TRACK_SHAPE_AIR). */
  readonly gaps: readonly TrackSpan[];
  readonly mines: readonly MineSpot[];
  /** Muros que se pueden saltar, con la altura desde la que se pasa por encima. Los demás no se acaban nunca. */
  readonly rails: readonly RailSpan[];
}
const NO_ZONES: TrackZones = { boostPads: [], pits: [], open: [], tunnels: [], loops: [], jumps: [], leaps: [], grounds: [], gaps: [], mines: [], rails: [] };

/** Por dónde va una zona, y lo que mide a cada lado, a `d` unidades de su principio. */
export const laneOf = ({ length, lateral, halfWidth, end }: TrackZone, d: number): { readonly lateral: number; readonly halfWidth: number } =>
  (end ? { lateral: lerp(lateral, end.lateral, d / length), halfWidth: lerp(halfWidth, end.halfWidth, d / length) } : { lateral, halfWidth });
/** ¿Cae dentro de la zona un punto a `d` unidades de su principio? */
function covers(zone: TrackZone, d: number, across: number): boolean {
  if (d >= zone.length) return false;
  if (!zone.end) return Math.abs(across - zone.lateral) < zone.halfWidth;
  const { lateral, halfWidth } = laneOf(zone, d);
  return Math.abs(across - lateral) < halfWidth;
}

/** Tubo o cilindro completos: no tienen bordes. */
export const isClosedSection = (bend: number): boolean => Math.abs(bend) > Math.PI * 2 * 0.985;

/** Inclinación a partir de la cual una carretera cuenta como pared o techo: unos 57 grados. */
const STEEP = 0.55;
/** La pista está tan girada que, de soltarse, la nave no volvería a caer sobre ella. */
export const isSteep = (up: Vec3): boolean => up.y < STEEP;
/** Lo que se puede ladear una bajada a plomo para que quien despega de ella siga teniéndola debajo. */
const DIVE_BANK = 0.35;
/** Cae a plomo, pero de frente y sin ladearse: quien sale volando por arriba vuelve a encontrar la pista abajo. */
export const isDive = ({ forward, left, up }: Basis): boolean => up.y > 0 && forward.y < 0 && Math.abs(left.y) < DIVE_BANK;

const SAMPLE_SPACING = 25;
const SUBDIVISIONS = 64;
const SLOPE_STEP = 20;
/** Muestras que se saltan al buscar un tramo por toda la vuelta. */
const SEARCH_STRIDE = 4;
/** Hueco entre el punto más bajo de la pista y el suelo, si el trazado no dice otro. */
const GROUND_CLEARANCE = 420;
/** Antes del filo de un salto, desde dónde se empieza a mirar adónde caer. */
const AIM_BEFORE = 120;

/**
 * Circuito cerrado sobre una curva Catmull-Rom (course.c, Course_SplineGetPosition),
 * muestreada a distancia constante para que las consultas sean baratas. La sección es un
 * arco de curvatura variable: pasa de carretera a medio tubo, a tubo o a cilindro sin cortes, donde el
 * original usa formas separadas (fzx_course.h, TRACK_SHAPE_*).
 */
export class Track {
  readonly length: number;
  /** Altura del suelo sobre el que se levanta la pista. */
  readonly ground: number;
  /** Distancia a la que queda cada punto de control. */
  private readonly knots: number[];
  private readonly frames: TrackFrame[] = [];
  private readonly spacing: number;
  private readonly delta = new Vec3();
  private readonly frameA = createFrame();
  private readonly frameB = createFrame();
  private readonly before = new Vec3();

  /** @param pull lo que tira la pendiente de las naves, en partes de la gravedad: 0 si solo cuenta en el aire, como en el original */
  constructor(points: readonly ControlPoint[], readonly zones: TrackZones = NO_ZONES, clearance = GROUND_CLEARANCE, readonly pull = 0) {
    const n = points.length;
    const at = (i: number): ControlPoint => points[((i % n) + n) % n];
    const evaluate = (u: number, out: Vec3): Vec3 => {
      const i = Math.floor(u), t = u - i, t2 = t * t, t3 = t2 * t;
      return out.set(0, 0, 0)
        .addScaled(at(i - 1).pos, 0.5 * (2 * t2 - t - t3))
        .addScaled(at(i).pos, 1.5 * t3 - 2.5 * t2 + 1)
        .addScaled(at(i + 1).pos, 2 * t2 - 1.5 * t3 + 0.5 * t)
        .addScaled(at(i + 2).pos, 0.5 * (t3 - t2));
    };

    const cumulative = [0];
    const a = new Vec3(), b = new Vec3(), d = new Vec3();
    evaluate(0, a);
    for (let k = 1; k <= n * SUBDIVISIONS; k++) {
      evaluate(k / SUBDIVISIONS, b);
      cumulative.push(cumulative[k - 1] + d.subVectors(b, a).length());
      a.copy(b);
    }
    this.length = cumulative[cumulative.length - 1];
    this.knots = Array.from({ length: n + 1 }, (_, i) => cumulative[i * SUBDIVISIONS]);
    const count = Math.round(this.length / SAMPLE_SPACING);
    this.spacing = this.length / count;

    let k = 0;
    const banks: number[] = [], vertical = new Vec3(0, 1, 0), ups: Vec3[] = [];
    for (let i = 0; i < count; i++) {
      const target = i * this.spacing;
      while (cumulative[k + 1] < target) k++;
      const u = (k + (target - cumulative[k]) / (cumulative[k + 1] - cumulative[k])) / SUBDIVISIONS;
      const c = Math.floor(u), t = u - c;
      const frame = createFrame();
      evaluate(u, frame.pos);
      frame.halfWidth = lerp(at(c).halfWidth, at(c + 1).halfWidth, t);
      frame.bend = lerp(at(c).bend, at(c + 1).bend, t);
      const from = at(c).bank, swing = at(c + 1).bank - from;
      banks.push(from + (swing - Math.PI * 2 * Math.round(swing / (Math.PI * 2))) * t);
      ups.push(new Vec3().lerpVectors(at(c).up ?? vertical, at(c + 1).up ?? vertical, t));
      this.frames.push(frame);
    }

    this.ground = this.frames.reduce((low, f) => Math.min(low, f.pos.y), Infinity) - clearance;

    const wrap = (i: number): TrackFrame => this.frames[(i + count) % count];
    const up = new Vec3();
    for (let i = 0; i < count; i++) {
      const { basis } = this.frames[i];
      basis.forward.subVectors(wrap(i + 1).pos, wrap(i - 1).pos).normalize();
      basis.up.copy(ups[i]);
      basis.orthonormalizeAroundForward();
      up.set(0, 0, 0).addScaled(basis.up, exact.cos(banks[i])).addScaled(basis.left, exact.sin(banks[i]));
      basis.up.copy(up);
      basis.orthonormalizeAroundForward();
    }
    for (let i = 0; i < count; i++) {
      d.subVectors(wrap(i + 1).basis.forward, wrap(i - 1).basis.forward);
      this.frames[i].curvature = d.dot(this.frames[i].basis.left) / (2 * this.spacing);
      this.frames[i].rise = d.dot(this.frames[i].basis.up) / (2 * this.spacing);
    }
  }

  /** Distancia que corresponde a una fracción de la vuelta medida en planta, sin contar las cuestas. */
  fromPlan(fraction: number): number {
    const x = fraction * (this.knots.length - 1), i = Math.min(this.knots.length - 2, Math.floor(x));
    return lerp(this.knots[i], this.knots[i + 1], x - i);
  }

  wrap(s: number): number { return ((s % this.length) + this.length) % this.length; }

  sample(s: number, out: TrackFrame): TrackFrame {
    const x = this.wrap(s) / this.spacing;
    const count = this.frames.length;
    const i = Math.floor(x) % count, t = x - Math.floor(x);
    const a = this.frames[i], b = this.frames[(i + 1) % count];
    // Es la consulta más repetida de la simulación: se interpola sin funciones auxiliares.
    const { pos: p } = out, { forward: f, up: u } = out.basis;
    const pa = a.pos, pb = b.pos, fa = a.basis.forward, fb = b.basis.forward, ua = a.basis.up, ub = b.basis.up;
    p.x = pa.x + (pb.x - pa.x) * t; p.y = pa.y + (pb.y - pa.y) * t; p.z = pa.z + (pb.z - pa.z) * t;
    f.x = fa.x + (fb.x - fa.x) * t; f.y = fa.y + (fb.y - fa.y) * t; f.z = fa.z + (fb.z - fa.z) * t;
    u.x = ua.x + (ub.x - ua.x) * t; u.y = ua.y + (ub.y - ua.y) * t; u.z = ua.z + (ub.z - ua.z) * t;
    out.basis.orthonormalizeAroundForward();
    out.halfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
    out.curvature = a.curvature + (b.curvature - a.curvature) * t;
    out.rise = a.rise + (b.rise - a.rise) * t;
    out.bend = a.bend + (b.bend - a.bend) * t;
    return out;
  }

  /** Punto de una sección a `lateral` sobre el arco y a `height` sobre la superficie. */
  static sectionPoint(f: TrackFrame, lateral: number, height: number, out: Vec3): Vec3 {
    const k = f.bend / (2 * f.halfWidth);
    if (Math.abs(k) < 1e-7) {
      return out.copy(f.pos).addScaled(f.basis.left, lateral).addScaled(f.basis.up, height);
    }
    const angle = k * lateral, radius = 1 / k;
    return out.copy(f.pos)
      .addScaled(f.basis.left, exact.sin(angle) * (radius - height))
      .addScaled(f.basis.up, radius - exact.cos(angle) * (radius - height));
  }

  /**
   * Localiza `pos` sobre la pista buscando a partir de `hint` (mismo enfoque que
   * func_8009EBEC en course.c) y calcula la superficie que tiene debajo.
   */
  locate(pos: Vec3, hint: number, out: SurfacePoint): SurfacePoint {
    const f = this.frameA;
    let s = hint;
    for (let i = 0; i < 8; i++) {
      this.sample(s, f);
      this.delta.subVectors(pos, f.pos);
      const along = this.delta.dot(f.basis.forward);
      if (Math.abs(along) < 0.05) break;
      // El avance por punto se encoge o se estira según se esté por dentro o por fuera de la curva, también en vertical.
      s += along / Math.max(0.3, 1 - f.curvature * this.delta.dot(f.basis.left) - f.rise * this.delta.dot(f.basis.up));
    }
    out.s = this.wrap(s);
    this.sample(out.s, f);
    this.delta.subVectors(pos, f.pos);
    const x = this.delta.dot(f.basis.left), y = this.delta.dot(f.basis.up);
    const k = f.bend / (2 * f.halfWidth);
    // Por fuera (k negativa) el centro de la curva queda bajo la pista: se miden desde él los mismos dos lados.
    const flat = Math.abs(k) < 1e-7, angle = flat ? 0 : k > 0 ? exact.atan2(x, 1 / k - y) : exact.atan2(-x, y - 1 / k);
    out.lateral = flat ? x : angle / k;
    out.halfWidth = f.halfWidth;
    out.curvature = f.curvature;
    out.bend = f.bend;
    Track.sectionPoint(f, out.lateral, 0, out.pos);

    // Pendiente real de la superficie: incluye lomas, peraltes y paredes que se cierran.
    this.sample(s + SLOPE_STEP, this.frameB);
    Track.sectionPoint(this.frameB, out.lateral, 0, out.basis.forward);
    this.sample(s - SLOPE_STEP, this.frameB);
    Track.sectionPoint(this.frameB, out.lateral, 0, this.before);
    out.basis.forward.addScaled(this.before, -1).normalize();
    out.basis.left.set(0, 0, 0)
      .addScaled(f.basis.left, exact.cos(angle)).addScaled(f.basis.up, exact.sin(angle));
    out.basis.up.crossVectors(out.basis.forward, out.basis.left);
    out.basis.orthonormalizeAroundForward();
    out.height = this.delta.subVectors(pos, out.pos).dot(out.basis.up);
    return out;
  }

  /**
   * Busca por toda la vuelta el tramo que hay debajo de un punto en el aire: tras un salto puede no ser el de partida.
   * Ya a ras del asfalto, vale también quien cae un poco por fuera del borde.
   * @param depth cuánto se puede estar por debajo sin haberlo perdido @param low altura a la que se empieza a mirar el margen
   * @param bare el margen donde no hay muros
   * @returns falso si debajo no hay pista; entonces `out` no sirve
   */
  locateBelow(pos: Vec3, out: SurfacePoint, depth: number, low: number, margin: number, bare = margin): boolean {
    const { delta, frames } = this, along = this.spacing * SEARCH_STRIDE;
    let lowest = Infinity, found = -1;
    for (let i = 0; i < frames.length; i += SEARCH_STRIDE) {
      if (this.isGap(i * this.spacing)) continue;
      const f = frames[i], dx = pos.x - f.pos.x, dz = pos.z - f.pos.z, reach = f.halfWidth + margin + along;
      if (dx * dx + dz * dz > reach * reach) continue;
      delta.subVectors(pos, f.pos);
      const height = delta.dot(f.basis.up), edge = bare !== margin && this.isOpen(i * this.spacing) ? bare : margin;
      if (height < -depth || height >= lowest) continue;
      if (Math.abs(delta.dot(f.basis.left)) > f.halfWidth + (height < low ? edge : 0) || Math.abs(delta.dot(f.basis.forward)) > along) continue;
      lowest = height;
      found = i * this.spacing;
    }
    if (found < 0) return false;
    this.locate(pos, found, out);
    return !this.isGap(out.s) && Math.abs(out.lateral) <= out.halfWidth + (out.height < low ? (this.isOpen(out.s) ? bare : margin) : 0);
  }

  /** Altura del asfalto más bajo que hay alrededor de un punto; infinita si no hay ninguno. */
  lowestAround(pos: Vec3, radius: number): number {
    let lowest = Infinity;
    for (let i = 0; i < this.frames.length; i += SEARCH_STRIDE) {
      const { x, y, z } = this.frames[i].pos;
      if (y < lowest && !this.isGap(i * this.spacing) && exact.hypot(pos.x - x, pos.z - z) < radius) lowest = y;
    }
    return lowest;
  }

  /** Indica si en `s` la pista no tiene muros. */
  isOpen(s: number): boolean {
    return this.zones.open.some((o) => this.wrap(s - o.start) < o.length);
  }

  /** Indica si en `s` no hay pista, sino un hueco. */
  isGap(s: number): boolean {
    return this.zones.gaps.some((g) => this.wrap(s - g.start) < g.length);
  }

  /** El hueco en el que se está o, si no, el primero que haya a menos de `sight` por delante. */
  gapAhead(s: number, sight: number): TrackSpan | null {
    return this.zones.gaps.find((g) => this.wrap(g.start + g.length - s) < g.length + sight) ?? null;
  }

  /** Dónde conviene caer del salto que se está dando en `s`; nada si no se está en ninguno que lo diga. */
  aimAt(s: number): number | null {
    return this.zones.jumps.find(({ lip, aim }) => aim !== undefined && this.wrap(s - lip + AIM_BEFORE) < aim - lip + AIM_BEFORE)?.aim ?? null;
  }

  /** Altura a la que sigue la pista al otro lado del hueco que hay en `s`; infinita si no hay ninguno. */
  farSide(s: number): number {
    const gap = this.gapAhead(s, 0);
    return gap ? this.frames[Math.ceil(this.wrap(gap.start + gap.length) / this.spacing) % this.frames.length].pos.y : Infinity;
  }

  /** Altura desde la que se vuela por encima de los muros en `s`; infinita si no se puede. */
  wallTop(s: number): number {
    return this.zones.rails.find((r) => this.wrap(s - r.start) < r.length)?.top ?? Infinity;
  }

  /** Indica si en `s` la pista forma parte de un looping. */
  isLoop(s: number): boolean {
    return this.zones.loops.some((l) => this.wrap(s - l.start) < l.length);
  }

  /** Indica si en `s` se corre dentro de un túnel. */
  isCovered(s: number): boolean {
    return this.zones.tunnels.some((t) => this.wrap(s - t.start) < t.length);
  }

  /** La próxima banda de salto, si queda a menos de `sight` por delante. */
  leapAhead(s: number, sight: number): LeapPad | null {
    return this.zones.leaps.find((l) => this.wrap(l.start + l.length - s) < sight) ?? null;
  }

  /** Qué suelo especial hay en ese punto. */
  groundAt(s: number, lateral: number): GroundKind | null {
    const { grounds } = this.zones;
    return grounds.length === 0 ? null : grounds.find((z) => covers(z, this.wrap(s - z.start), lateral))?.kind ?? null;
  }

  /** Indica si el punto está sobre alguna de las zonas dadas. */
  isInside(zones: readonly TrackZone[], s: number, lateral: number): boolean {
    return zones.some((z) => covers(z, this.wrap(s - z.start), lateral));
  }
}
