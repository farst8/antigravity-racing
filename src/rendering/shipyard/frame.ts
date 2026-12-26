import type { Vec3 } from '../../math/vec3';
import { clamp, lerp } from '../../math/vec3';
import type { Blueprint } from '../../shipyard/blueprint';
import type { Paint } from '../palette';
import { PALETTE } from '../palette';
import { cell as cut } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { bent, faced, onPanel, shade } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';

/**
 * Lo que comparten las piezas del astillero para encajar unas con otras. Una nave son dos bloques, la proa y la popa, hechos los dos con
 * la misma sección de seis esquinas: cubierta plana, un faldón en cuesta, el costado y la panza. Es como están hechas las naves del
 * original (y las de serie, ships/forms.ts): pocas planchas, grandes y de cantos vivos. Lo demás se apoya en esos dos bloques.
 */

/** Sección: profundidad, y las cuatro esquinas de su mitad derecha, de la cubierta a la panza. */
export interface Station {
  readonly z: number;
  /** Canto de la cubierta. */
  readonly deck: number; readonly top: number;
  /** Lo más ancho. */
  readonly w: number; readonly side: number;
  /** Donde acaba el costado. */
  readonly foot: number; readonly sill: number;
  readonly keel: number; readonly bottom: number;
}
type Corner = readonly [x: number, y: number];
/** Una sección escrita de corrido: dónde, y sus esquinas de la cubierta a la panza. */
export type Row = readonly [z: number, deck: Corner, edge: Corner, foot: Corner, keel: Corner];

/** @param length, width, height cuánto crece la pieza en cada sentido */
export const stationOf = ([z, [deck, top], [w, side], [foot, sill], [keel, bottom]]: Row, from: number, [length, width, height]: readonly [number, number, number]): Station =>
  ({ z: from + z * length, deck: deck * width, top: top * height, w: w * width, side: side * height, foot: foot * width, sill: sill * height, keel: keel * width, bottom: bottom * height });

/** Las tiras de la piel, de arriba abajo. */
export const [DECK, SLOPE, FLANK, LOWER, BELLY] = [0, 1, 2, 3, 4];
/** Contorno de una sección, del lomo a la panza. */
export const ringOf = ({ deck, top, w, side, foot, sill, keel, bottom }: Station): readonly Corner[] => [[0, top], [deck, top], [w, side], [foot, sill], [keel, bottom], [0, bottom]];
export const rowOf = (s: Station): Vec3[] => ringOf(s).map(([x, y]) => v(x, y, s.z));

/** Una nave ya medida: sus dos bloques, uno detrás de otro. */
export class Frame {
  private readonly all: readonly Station[];
  /**
   * @param nose secciones de la proa y @param hull las de la popa, de delante atrás
   * @param offset a qué distancia del centro va cada casco, si son dos; @param bridge las secciones del puente que los une
   * @param reach lo que sobresalen, de cada lado, los cuerpos que lleva la popa al costado
   */
  constructor(readonly nose: readonly Station[], readonly hull: readonly Station[], readonly offset = 0, readonly bridge: readonly Station[] = [], readonly reach = 0) {
    this.all = [...nose.filter(({ z }) => z < hull[0].z - 0.01), ...hull];
  }

  get tip(): Station { return this.nose[0]; }
  /** Donde empieza la popa. */
  get joint(): Station { return this.hull[0]; }
  get stern(): Station { return this.hull[this.hull.length - 1]; }
  get twin(): boolean { return this.offset > 0; }
  /** Un punto a lo largo de la popa: 0 donde se une a la proa y 1 al final. */
  along(t: number): number { return lerp(this.joint.z, this.stern.z, t); }

  /** Sección en esa profundidad; por delante y por detrás, la del extremo. */
  station(z: number, stations = this.all): Station {
    const i = clamp(stations.findIndex((s) => s.z >= z), 1, stations.length - 1), a = stations[i - 1], b = stations[i], t = clamp((z - a.z) / Math.max(0.01, b.z - a.z), 0, 1);
    const mix = (key: keyof Station): number => lerp(a[key], b[key], t);
    return { z, deck: mix('deck'), top: mix('top'), w: mix('w'), side: mix('side'), foot: mix('foot'), sill: mix('sill'), keel: mix('keel'), bottom: mix('bottom') };
  }

  /** Altura de la cubierta o del faldón a esa distancia del centro de la nave. */
  deck(x: number, z: number): number {
    const { offset, bridge } = this, own = this.station(z), local = Math.abs(Math.abs(x) - offset);
    if (offset > 0 && Math.abs(x) < offset && local > own.w * 0.9) return this.station(z, bridge).top;
    return local <= own.deck ? own.top : lerp(own.top, own.side, Math.min(1, (local - own.deck) / Math.max(0.01, own.w - own.deck)));
  }

  /** Lo más saliente del costado derecho. */
  flank(z: number): Vec3 {
    const { w, side } = this.station(z);
    return v(this.offset + w + this.reach, this.reach > 0 ? side * 0.5 : side, z);
  }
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

/** Color de una plancha: la fila, de proa a popa, y la tira. */
export type Tint = (row: number, strip: number) => number;

/** Capas de pintura sobre una plancha: el dibujo por debajo, luego las juntas y rejillas, y encima los números. */
export const LIFT = { pattern: 0.09, line: 0.2, badge: 0.3 } as const;

/** Plancha de la piel de una pieza: de la proa a la popa y del lomo a la panza, con la cara de fuera a la vista. */
export const cell = (rows: ReadonlyArray<readonly Vec3[]>, i: number, k: number): Panel => bent(faced(cut(rows, i, k)));

export const at = (panel: Panel, u: number, w: number, lift: number): Vec3 => onPanel(panel, clamp(u, 0, 1), clamp(w, 0, 1), lift);
export const { metal, metalDark, dark, hullDark, white } = PALETTE;
export const COAL = 0x20242f;

/** Lo más que puede sobresalir una nave por cada lado, como la más ancha de las de serie: más allá ya no se parecería a la caja con la que choca. */
export const REACH = 33;
