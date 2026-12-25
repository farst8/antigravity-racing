import type { Blueprint } from '../../shipyard/blueprint';
import type { Vec3 } from '../../math/vec3';
import { clamp, lerp } from '../../math/vec3';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import type { Panel } from '../ships/parts';
import { faced, onPanel, shade } from '../ships/parts';
import { cell as cut } from '../ships/forms';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';

/**
 * Lo que comparten las piezas del astillero para encajar unas con otras. El casco da las medidas: su sección en cualquier punto, la altura
 * de la cubierta y lo que sobresale el costado. Las demás piezas se apoyan en ellas, y así cualquiera vale con cualquier casco.
 */

/** Sección del casco: profundidad, semiancho, y alturas del lomo, de lo más saliente del costado y de la panza. */
export interface Station { readonly z: number; readonly w: number; readonly top: number; readonly side: number; readonly bottom: number }
/** Contorno de una sección, del lomo a la panza: siempre siete puntos, y en proporción a las medidas, para que entre dos secciones salga recto. */
export type Ring = (station: Station) => ReadonlyArray<readonly [x: number, y: number]>;

const between = ({ top, side }: Station, t: number): number => side + (top - side) * t;
const under = ({ side, bottom }: Station, t: number): number => side + (bottom - side) * t;
const turn = (degrees: number): readonly [number, number] => [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];

/** Fuselaje de hombros blandos, con el canto fino. */
export const soft: Ring = (s) => [[0, s.top], [s.w * 0.32, s.top], [s.w * 0.7, between(s, 0.62)], [s.w, between(s, 0.12)], [s.w, under(s, 0.14)], [s.w * 0.72, s.bottom], [0, s.bottom]];
/** Caja de esquinas matadas y costado a plomo. */
export const boxy: Ring = (s) => [[0, s.top], [s.w * 0.6, s.top], [s.w * 0.94, between(s, 0.72)], [s.w, between(s, 0.3)], [s.w * 0.98, under(s, 0.62)], [s.w * 0.84, s.bottom], [0, s.bottom]];
const ANGLES = [0, 30, 60, 90, 120, 150, 180].map(turn);
/** Tubo. */
export const round: Ring = (s) => ANGLES.map(([x, y]) => [x * s.w, y >= 0 ? between(s, y) : under(s, -y)] as const);
/** Lente de bordes afilados. */
export const lens: Ring = (s) => [[0, s.top], [s.w * 0.34, between(s, 0.86)], [s.w * 0.7, between(s, 0.44)], [s.w, between(s, 0.05)], [s.w, under(s, 0.12)], [s.w * 0.6, under(s, 0.8)], [0, s.bottom]];
/** Caparazón: cúpula alta sobre panza plana. */
export const dome: Ring = (s) => [[0, s.top], [s.w * 0.4, between(s, 0.93)], [s.w * 0.74, between(s, 0.68)], [s.w * 0.96, between(s, 0.24)], [s.w, under(s, 0.1)], [s.w * 0.8, s.bottom], [0, s.bottom]];
/** Lancha: cubierta hundida entre dos bordas. */
export const tub: Ring = (s) => [[0, between(s, 0.42)], [s.w * 0.5, between(s, 0.42)], [s.w * 0.6, s.top], [s.w * 0.84, s.top], [s.w, s.side], [s.w * 0.78, s.bottom], [0, s.bottom]];

/** Un casco ya medido. */
export class Frame {
  /**
   * @param stations de proa a popa; @param offset a qué distancia del centro va cada casco, si son dos
   * @param bridge y las secciones del puente que los une
   */
  constructor(readonly stations: readonly Station[], readonly ring: Ring, readonly offset = 0, readonly bridge: readonly Station[] = []) {}

  get front(): Station { return this.stations[0]; }
  get stern(): Station { return this.stations[this.stations.length - 1]; }
  get twin(): boolean { return this.offset > 0; }
  /** Un punto a lo largo del casco: 0 en la proa y 1 en la popa. */
  along(t: number): number { return lerp(this.front.z, this.stern.z, t); }

  /** Sección del casco en esa profundidad; por delante y por detrás, la del extremo. */
  station(z: number, stations = this.stations): Station {
    const i = clamp(stations.findIndex((s) => s.z >= z), 1, stations.length - 1), a = stations[i - 1], b = stations[i];
    const t = clamp((z - a.z) / (b.z - a.z), 0, 1);
    return { z, w: lerp(a.w, b.w, t), top: lerp(a.top, b.top, t), side: lerp(a.side, b.side, t), bottom: lerp(a.bottom, b.bottom, t) };
  }

  /** Altura de la cubierta a esa distancia del centro de la nave. */
  deck(x: number, z: number): number {
    const { offset, bridge, ring } = this, own = this.station(z), local = Math.abs(Math.abs(x) - offset);
    if (offset > 0 && Math.abs(x) < offset && local > own.w * 0.9) return this.station(z, bridge).top;
    const points = ring(own);
    for (let k = 0; k < 3; k++) {
      const [x0, y0] = points[k], [x1, y1] = points[k + 1];
      if (local <= x1) return lerp(y0, y1, x1 > x0 ? (local - x0) / (x1 - x0) : 0);
    }
    return own.side;
  }

  /** Lo más saliente del costado derecho. */
  flank(z: number): Vec3 {
    const { w, side } = this.station(z);
    return v(this.offset + w, side, z);
  }

  /** Puntos de la piel del casco, de proa a popa, centrados en su propio eje. */
  rows(): Vec3[][] { return this.stations.map((s) => this.ring(s).map(([x, y]) => v(x, y, s.z))); }
}

/** Los colores de la nave y los que salen de ellos. */
export interface Hues {
  readonly hull: number; readonly lit: number; readonly deep: number; readonly low: number;
  readonly second: number; readonly secondDeep: number; readonly trim: number; readonly glass: number;
}
export const huesOf = ({ hull, hullDeep, hullLight, accent }: Paint, glass: number): Hues => ({
  hull, lit: shade(hull, 1.16), deep: hullDeep, low: shade(hullDeep, 0.72), second: hullLight, secondDeep: shade(hullLight, 0.66), trim: accent, glass,
});

/** Lo que recibe cada pieza para hacerse. */
export interface Works {
  /** Donde se dibuja lo que va una vez, o una a cada lado. */
  readonly b: ShipBuilder;
  readonly frame: Frame;
  readonly hues: Hues;
  readonly plan: Blueprint;
}

/** Capas de pintura sobre una plancha: el dibujo por debajo, luego las juntas y rejillas, y encima los números. */
export const LIFT = { pattern: 0.09, line: 0.2, badge: 0.3 } as const;

/** Plancha de la piel de una pieza: de la proa a la popa y del lomo a la panza, con la cara de fuera a la vista. */
export const cell = (rows: ReadonlyArray<readonly Vec3[]>, i: number, k: number): Panel => faced(cut(rows, i, k));

export const at = (panel: Panel, u: number, w: number, lift: number): Vec3 => onPanel(panel, clamp(u, 0, 1), clamp(w, 0, 1), lift);
export const { metal, metalDark, dark, hullDark, white } = PALETTE;
export const COAL = 0x20242f;

/** Lo más que puede sobresalir una nave por cada lado: más allá ya no se parecería a la caja con la que choca. */
export const REACH = 28.5;
