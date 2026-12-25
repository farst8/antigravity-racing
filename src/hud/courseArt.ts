import type { CourseSpec } from '../game/courses';
import { trackOf } from '../game/courses';
import { Vec3, clamp } from '../math/vec3';
import { KMH_PER_UNIT, STEPS_PER_SECOND } from '../physics/constants';
import type { Track, TrackZone } from '../track/track';
import { createFrame } from '../track/track';

/** Puntos de la vuelta con los que se dibuja el trazado: más en las largas, para que no se les coman las esquinas. */
const POINTS = [300, 640] as const, POINT_EVERY = 420;
/** La pista se ensancha respecto a su largo: a escala sería un hilo. */
const WIDEN = 1.7;
/** Ancho mínimo de la cinta, respecto al radio del dibujo. */
const THINNEST = 0.022;
const LEAN = 0.62;
/** Lo que puede ocupar a cada lado del centro, a lo alto. Lo de delante se dibuja algo mayor. */
const TALLEST = 0.43;
/** Unidades de la pista en un kilómetro: las que se recorren al ir a esa velocidad (constants.ts, KMH_PER_UNIT). */
export const UNITS_PER_KM = (3600 * STEPS_PER_SECOND) / KMH_PER_UNIT;

/** Mancha de hielo o de barro: qué parte del ancho ocupa, de 0 en el borde izquierdo a 1 en el derecho. */
interface Patch { readonly kind: 'ice' | 'mud'; readonly from: number; readonly to: number }
interface Rib { readonly left: Vec3; readonly right: Vec3; readonly mark: 'road' | 'pad' | 'leap' | 'pit' | 'start'; readonly open: boolean; /** Aquí no hay pista: se pasa volando. */ readonly gap: boolean; readonly patch: Patch | null }

/** Maqueta de un trazado: la cinta de la pista centrada en el origen y con radio 1. */
export interface Model {
  readonly ribs: readonly Rib[];
  readonly kilometres: number;
  /** Lo más que se aparta del centro en la pantalla, a lo alto, mientras gira. */
  readonly tall: number;
}

const models = new WeakMap<CourseSpec, Model>();

/** Se construye la primera vez que hace falta y se guarda. */
export function modelOf(course: CourseSpec): Model {
  let model = models.get(course);
  if (!model) {
    model = buildModel(trackOf(course));
    models.set(course, model);
  }
  return model;
}

/** Lo que mide la vuelta y, si no son las de siempre, cuántas se dan. */
export const lengthOf = (course: CourseSpec): string => `${modelOf(course).kilometres.toFixed(1)} km${course.laps ? `, ${course.laps} laps` : ''}`;

export function buildModel(track: Track): Model {
  const { length, zones } = track, frame = createFrame(), points = Math.round(clamp(length / POINT_EVERY, ...POINTS));
  const inside = (list: readonly TrackZone[], s: number): boolean => list.some(({ start, length: long }) => track.wrap(s - start + length / points) < long + length / points);
  const patchAt = (s: number, halfWidth: number): Patch | null => {
    const zone = zones.grounds.find((one) => inside([one], s));
    if (!zone) return null;
    const across = (lateral: number): number => Math.min(1, Math.max(0, 0.5 - lateral / (halfWidth * 2)));
    return { kind: zone.kind, from: across(zone.lateral + zone.halfWidth), to: across(zone.lateral - zone.halfWidth) };
  };
  const raw = Array.from({ length: points }, (_, i) => {
    const s = (i / points) * length, { pos, basis: { left, up }, halfWidth } = track.sample(s, frame);
    return {
      pos: new Vec3().copy(pos), left: new Vec3().copy(left), up: new Vec3().copy(up), halfWidth, open: track.isOpen(s), gap: track.isGap(s), patch: patchAt(s, halfWidth),
      mark: i === 0 ? 'start' as const : inside(zones.leaps, s) ? 'leap' as const : inside(zones.pits, s) ? 'pit' as const : inside(zones.boostPads, s) ? 'pad' as const : 'road' as const,
    };
  });
  const middle = (axis: 'x' | 'y' | 'z'): number => (Math.min(...raw.map(({ pos }) => pos[axis])) + Math.max(...raw.map(({ pos }) => pos[axis]))) / 2;
  const centre = new Vec3(middle('x'), middle('y'), middle('z'));
  // Hasta el borde de la calzada: una explanada ancha en la punta también tiene que caber.
  const reach = Math.max(...raw.map(({ pos, halfWidth }) => new Vec3().subVectors(pos, centre).length() + halfWidth * WIDEN));
  const ribs = raw.map(({ pos, left, halfWidth, mark, open, gap, patch }) => {
    const at = new Vec3().subVectors(pos, centre).scale(1 / reach), wide = Math.max(THINNEST, (halfWidth * WIDEN) / reach);
    return { left: new Vec3().copy(at).addScaled(left, wide), right: new Vec3().copy(at).addScaled(left, -wide), mark, open, gap, patch };
  });
  const tall = Math.max(...ribs.flatMap(({ left, right }) => [left, right]).map(({ x, y, z }) => Math.hypot(x, z) * Math.sin(LEAN) + Math.abs(y) * Math.cos(LEAN)));
  return { ribs, tall, kilometres: length / UNITS_PER_KM };
}

type Point = readonly [x: number, y: number, ...rest: number[]];
const rgb = (color: number): readonly [number, number, number] => [(color >> 16) & 255, (color >> 8) & 255, color & 255];
const PAINT = { pad: [255, 214, 64], leap: [77, 255, 142], pit: [255, 122, 190], start: [255, 255, 255], ice: [150, 226, 255], mud: [168, 104, 58] } as const;

/**
 * Dibuja la maqueta como un holograma, girada y algo ladeada para que se lean los loopings y los cruces.
 * @param angle giro, en radianes; @param color el de la pista; @param shown parte de la vuelta que ya se ha trazado, de 0 a 1
 */
export function drawModel(canvas: HTMLCanvasElement, { ribs, tall }: Model, angle: number, color: number, shown = 1): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas, size = Math.min(width * 0.5, height * 0.74, (height * TALLEST) / tall), sin = Math.sin(angle), cos = Math.cos(angle), tip = Math.sin(LEAN), flat = Math.cos(LEAN);
  // Coordenadas de pantalla y, en z, lo cerca que queda.
  const project = ({ x, y, z }: Vec3): readonly [number, number, number] => {
    const across = x * cos - z * sin, deep = x * sin + z * cos, near = deep * flat + y * tip, scale = size / (1 - near * 0.16);
    return [width / 2 + across * scale, height / 2 + (deep * tip - y * flat) * scale, near];
  };
  const edges = ribs.map(({ left, right, mark, open, gap, patch }) => ({ left: project(left), right: project(right), mark, open, gap, patch }));
  const pieces = edges.slice(0, Math.ceil(edges.length * shown)).map((from, i) => {
    const to = edges[(i + 1) % edges.length];
    return { from, to, near: (from.left[2] + from.right[2] + to.left[2] + to.right[2]) / 4 };
  }).filter(({ from }) => !from.gap).sort((a, b) => a.near - b.near);
  c.clearRect(0, 0, width, height);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const main = rgb(color), line = Math.max(1.5, size * 0.007);
  // Resplandor de toda la cinta, por debajo.
  c.beginPath();
  edges.slice(0, Math.ceil(edges.length * shown) + 1).forEach(({ left, right }, i) => c[i === 0 ? 'moveTo' : 'lineTo']((left[0] + right[0]) / 2, (left[1] + right[1]) / 2));
  if (shown >= 1) c.closePath();
  for (const [wide, alpha] of [[size * 0.13, 0.05], [size * 0.085, 0.07]] as const) {
    c.lineWidth = wide;
    c.strokeStyle = `rgba(${main.join()}, ${alpha})`;
    c.stroke();
  }
  const quad = (a: Point, b: Point, d: Point, e: Point): void => {
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.lineTo(d[0], d[1]);
    c.lineTo(e[0], e[1]);
    c.closePath();
  };
  const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const shade = (own: readonly number[], fill: number, light: number): string => `rgb(${own.map((v, k) => Math.round((v * fill + [8, 10, 24][k] * (1 - fill)) * light)).join()})`;
  for (const { from, to, near } of pieces) {
    const light = 0.62 + 0.38 * Math.min(1, Math.max(0, (near + 1) / 2)), own = from.mark === 'road' ? main : PAINT[from.mark], fill = from.mark === 'road' ? 0.2 : 0.8;
    quad(from.left, to.left, to.right, from.right);
    c.fillStyle = shade(own, fill, light);
    c.fill();
    if (from.patch) {
      const { kind, from: a, to: b } = from.patch;
      quad(between(from.left, from.right, a), between(to.left, to.right, a), between(to.left, to.right, b), between(from.left, from.right, b));
      c.fillStyle = shade(PAINT[kind], 0.85, light);
      c.fill();
    }
    // Sin muro, el borde se queda en un hilo.
    c.lineWidth = line * (0.7 + 0.5 * light) * (from.open ? 0.45 : 1);
    c.strokeStyle = `rgba(${main.map((v) => Math.round(v + (255 - v) * 0.35)).join()}, ${((0.35 + 0.65 * light) * (from.open ? 0.4 : 1)).toFixed(2)})`;
    c.beginPath();
    c.moveTo(from.left[0], from.left[1]);
    c.lineTo(to.left[0], to.left[1]);
    c.moveTo(from.right[0], from.right[1]);
    c.lineTo(to.right[0], to.right[1]);
    c.stroke();
  }
}

/** Ajusta un lienzo a lo que ocupa en la página. */
export function fitCanvas(canvas: HTMLCanvasElement): void {
  const ratio = Math.min(1.5, window.devicePixelRatio || 1), width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
}
