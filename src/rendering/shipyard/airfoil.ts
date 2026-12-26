import { Vec3 } from '../../math/vec3';
import { fang } from '../ships/decals';
import { slab } from '../ships/forms';
import type { Panel } from '../ships/parts';
import { checks, faced, onPanel, patch, seam } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { stamp, starOn } from './emblems';
import { lit as light, shards } from './fittings';
import type { Frame, Hues, Works } from './frame';
import { COAL, LIFT, dark } from './frame';

/** Lo que comparten las alas y las colas del astillero: planchas macizas de cantos rectos, con su dibujo. */

/** Punta de un ala: el borde de delante y el de detrás. Ahí van las luces de posición y las derivas de punta de ala. */
export interface Tip { readonly front: Vec3; readonly back: Vec3 }
/** Franjas de color de la raíz a la punta: hasta dónde llega cada una. La última, 1. */
export type Bands = ReadonlyArray<readonly [upTo: number, color: number]>;
type Side = readonly [front: Vec3, back: Vec3];

export interface Mount {
  readonly b: ShipBuilder; readonly form: Frame; readonly hues: Hues; readonly pattern: number;
  readonly bands: Bands;
  readonly emblem: number;
  /** Centro de la raíz a lo largo de la nave, y la envergadura de cada ala. */
  readonly z: number; readonly span: number;
  /** Raíz en el costado, `dz` por detrás del centro, y punto a esa distancia de ella (1 es la punta). */
  readonly root: (dz: number, dy?: number) => Vec3;
  readonly out: (reach: number, dz: number, dy?: number) => Vec3;
}

/** Dibujo del casco que sigue por el ala. La plancha va marcada con su cara: un ala más baja que la nave lo llevaría por debajo. */
function motif({ b, hues, pattern, emblem, span }: Mount, top: Panel): void {
  const lift = LIFT.pattern, long = Math.abs(top[1].z - top[0].z);
  if (pattern === 9) checks(b, top, [0.04, 0.4, 0.96, 1], 5, 5, hues.second, lift);
  if (pattern === 10) for (let i = 0; i < 6; i++) {
    const u = 0.14 + (i % 3) * 0.32, w = 0.2 + Math.floor(i / 3) * 0.42;
    patch(b, top, [u, w, u + 0.22, w + 0.24], [hues.second, hues.trim, hues.deep][i % 3], lift);
  }
  if (pattern === 7) for (let i = 0; i < 4; i++) fang(b, top, [0.96, 0.12 + i * 0.26], [0.3, 0.2 + i * 0.26], 0.16, hues.second, lift);
  if (pattern === 15) for (const [w, u] of [[0.34, 0.92], [0.56, 0.7], [0.78, 0.5]] as const) { light(b, top, [0, w - 0.02, u, w + 0.02], hues.second, lift); light(b, top, [u - 0.02, w, u + 0.02, w + 0.14], hues.trim, lift); }
  if (pattern === 16) for (const [u, w, size] of [[0.2, 0.4, 1.4], [0.8, 0.36, 1], [0.24, 0.84, 1]] as const) starOn(b, top, [u, w], size, u > 0.5 ? hues.trim : hues.second, lift);
  if (pattern === 17) for (let i = 0; i < 4; i++) { const u = 0.125 + i * 0.25; b.both(onPanel(top, u, 0.16, lift), onPanel(top, u + 0.11, 0.56, lift), onPanel(top, u, 0.96, lift), onPanel(top, u - 0.11, 0.56, lift), i % 2 ? hues.trim : hues.second); }
  if (pattern === 19) for (const [w, kind] of [[0, 1], [0.5, 2]] as const) shards(b, faced([onPanel(top, 0, w), onPanel(top, 1, w), onPanel(top, 1, w + 0.5), onPanel(top, 0, w + 0.5)]), kind, hues.second, hues.deep, lift);
  // El emblema, en mitad del ala.
  const size = Math.min(3, span * 0.2, long * 0.2);
  if (emblem > 0 && size > 0.8) stamp(b, emblem, top, [0.5, 0.42], v(1, 0, 0), size, LIFT.badge);
}

/** Ala de plancha: gruesa, de cantos rectos, con su franja en la punta y una luz de posición. */
export function wing(m: Mount, root: Side, tip: Side, thick = 1.8): Tip {
  const { b, hues, bands } = m, along = ([front, back]: Side, [front1, back1]: Side, t: number): Side => [new Vec3().lerpVectors(front, front1, t), new Vec3().lerpVectors(back, back1, t)];
  const under = (p: Vec3): Vec3 => v(p.x, p.y - thick, p.z);
  let from = 0;
  for (const [to, color] of bands) {
    const [a, c] = [along(root, tip, from), along(root, tip, to)];
    b.both(a[0], a[1], c[1], c[0], color);
    from = to;
  }
  b.both(under(root[1]), under(root[0]), under(tip[0]), under(tip[1]), hues.low);
  b.both(under(root[0]), root[0], tip[0], under(tip[0]), hues.trim);
  b.both(under(tip[0]), tip[0], tip[1], under(tip[1]), hues.deep);
  b.both(under(tip[1]), tip[1], root[1], under(root[1]), COAL);
  const top = faced([root[0], root[1], tip[1], tip[0]]);
  motif(m, top);
  // El corte del alerón.
  patch(b, top, [0.72, 0.16, 0.76, 0.94], dark, LIFT.line);
  const [front, back] = tip, lamp = new Vec3().lerpVectors(front, back, 0.4);
  b.lamp(lamp.x + 0.1, lamp.y - thick / 2, lamp.z, 0.6, 0.7, 2, 0xff5038);
  return { front, back };
}

/** Lo que hace falta para montar una cola. */
export interface Tail extends Works {
  readonly k: number;
  readonly tip?: Tip;
  /** Popa del casco, y dónde se apoya algo en ella: altura de la cubierta en ese punto. */
  readonly z: number;
  readonly deck: (x: number, z: number) => number;
}

/** Deriva: dónde nace, cuánto sube, cuánto se abre hacia fuera y lo que mide de raíz y de punta. */
export interface Fin { readonly x: number; readonly z: number; readonly high: number; readonly lean?: number; readonly root: number; readonly tip: number; readonly sweep: number; readonly thick?: number }

/** Placa con el canto de color, una franja en la punta y el timón marcado. Con `x` a cero va una sola. */
export function fin({ b, hues, deck }: Tail, { x, z, high, lean = 0, root, tip, sweep, thick = 1.6 }: Fin): Panel {
  const single = x === 0 && lean === 0, off = single ? thick / 2 : 0;
  const foot = (dz: number): Vec3 => v(x + off, deck(x, z + dz) - 0.8, z + dz), head = (dz: number): Vec3 => v(x + off + lean * high, deck(x, z + root) + high, z + dz);
  const face: Panel = [foot(0), foot(root), head(sweep + tip), head(sweep)];
  slab(b, face, v(-thick, 0, 0), [hues.hull, single ? hues.hull : hues.deep, hues.trim], single);
  const paint = (area: readonly [number, number, number, number], color: number): void => {
    patch(b, face, area, color, LIFT.line);
    // Con una sola, `patch` ya pinta la otra cara; con dos, falta la de dentro.
    if (!single) patch(b, face, area, color, -thick - LIFT.line);
  };
  paint([0.02, 0.7, 0.98, 0.9], hues.second);
  paint([0.7, 0.14, 0.75, 0.64], COAL);
  return face;
}

/** Placa de pie en una punta de ala. @param at de dónde sale su cara de fuera */
export function plate(b: ShipBuilder, hues: Hues, rim: readonly Vec3[], thick = 1.4): void {
  slab(b, rim, v(-thick, 0, 0), [hues.hull, hues.deep, hues.trim]);
}

/** Junta y franja en la cara de fuera de una placa de pie, y en la de dentro. */
export function dressed(b: ShipBuilder, hues: Hues, face: Panel, thick = 1.4): void {
  for (const lift of [LIFT.line, -thick - LIFT.line]) patch(b, face, [0.02, 0.68, 0.98, 0.9], hues.second, lift);
  seam(b, face, [0.12, 0.1, 0.88, 0.58], 0.3, hues.low, LIFT.line);
}
