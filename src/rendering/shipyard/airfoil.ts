import { Vec3 } from '../../math/vec3';
import { fang } from '../ships/decals';
import { slab } from '../ships/forms';
import type { Blade, Panel } from '../ships/parts';
import { blade, checks, faced, onBlade, onPanel, patch, seam } from '../ships/parts';
import type { RotorGlow, ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { stamp, starOn } from './emblems';
import { lit as light, shards } from './fittings';
import type { Frame, Hues, Works } from './frame';
import { COAL, LIFT, dark, metal } from './frame';

/** Lo que comparten las alas y las derivas del astillero: el ala de perfil fino, con su dibujo, y la deriva de plancha. */

/** Punta de un ala: el borde de delante y el de detrás. Ahí van las luces de posición y las derivas de punta de ala. */
export interface Tip { readonly front: Vec3; readonly back: Vec3 }
export interface Wings { readonly tip?: Tip; readonly rotors?: RotorGlow }

export interface Mount {
  readonly b: ShipBuilder; readonly form: Frame; readonly hues: Hues; readonly pattern: number;
  /** Franjas de color de la raíz a la punta, según el dibujo elegido. */
  readonly bands: Blade['bands'];
  readonly emblem: number;
  /** Centro de la raíz a lo largo de la nave, y la envergadura de cada ala. */
  readonly z: number; readonly span: number;
  /** Altura de un punto según lo que se aleja del casco: las alas suben o bajan. */
  readonly slope: number;
  /** Raíz en el costado, `dz` por detrás del centro, y punto a esa distancia de ella (1 es la punta). */
  readonly root: (dz: number, dy?: number) => Vec3;
  readonly out: (reach: number, dz: number, dy?: number) => Vec3;
}

/** Dibujo del casco que sigue por el ala. La plancha va marcada con su cara: un ala más baja que la nave lo llevaría por debajo. */
function motif(m: Mount, spec: Blade): void {
  const { b, hues, pattern, emblem } = m;
  const top = faced([onBlade(spec, 0.1, 0.18), onBlade(spec, 0.1, 0.96), onBlade(spec, 0.96, 0.96), onBlade(spec, 0.96, 0.18)]), lift = spec.thick[0] / 2 + LIFT.pattern;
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
  const size = Math.min(3, m.span * 0.17, Math.abs(spec.root[1].z - spec.root[0].z) * 0.2);
  if (emblem > 0) stamp(b, emblem, top, [0.5, 0.56], v(1, 0, 0), size, lift + 0.08);
}

/** Ala de perfil fino con su alerón, su junta y su luz de posición. */
export function wing(m: Mount, root: Blade['root'], tip: Blade['tip'], thick: Blade['thick'] = [1.9, 0.6], edge: number = metal): Tip {
  const { b, hues } = m, spec: Blade = { root, tip, thick, bands: m.bands, under: hues.low, edge };
  blade(b, spec);
  motif(m, spec);
  // Alerón: una línea oscura por delante del borde de salida, y sus dos cortes.
  const top = faced([onBlade(spec, 0.14, 0.2, thick[0] * 0.42), onBlade(spec, 0.14, 0.95, thick[0] * 0.26), onBlade(spec, 0.9, 0.95, thick[1] * 0.3), onBlade(spec, 0.9, 0.2, thick[1] * 0.5)]);
  patch(b, top, [0.7, 0.16, 0.735, 0.9], dark, LIFT.line);
  for (const w of [0.16, 0.88]) patch(b, top, [0.7, w, 0.99, w + 0.03], dark, LIFT.line);
  seam(b, top, [0.08, 0.06, 0.6, 0.5], 0.22, hues.deep, LIFT.line);
  const [front, back] = tip, lamp = new Vec3().lerpVectors(front, back, 0.35);
  b.lamp(lamp.x + 0.15, lamp.y, lamp.z, 0.7, 0.7, 1.8, 0xff5038);
  return { front, back };
}

/** Lo que hace falta para montar una cola. */
export interface Tail extends Works {
  readonly k: number;
  readonly wings: Wings;
  /** Popa del casco, y dónde se apoya algo en ella: altura de la cubierta en ese punto. */
  readonly z: number;
  readonly deck: (x: number, z: number) => number;
}

/** Deriva: dónde nace, cuánto sube, cuánto se abre hacia fuera y lo que mide de raíz y de punta. */
export interface Fin { readonly x: number; readonly z: number; readonly high: number; readonly lean?: number; readonly root: number; readonly tip: number; readonly sweep: number; readonly thick?: number }

/** Placa con el canto de color, una franja en la punta y el timón marcado. Con `x` a cero va una sola. */
export function fin({ b, hues, deck }: Tail, { x, z, high, lean = 0, root, tip, sweep, thick = 1.1 }: Fin): Panel {
  const foot = (dz: number): Vec3 => v(x, deck(x, z + dz) - 0.8, z + dz), head = (dz: number): Vec3 => v(x + lean * high, deck(x, z + root) + high, z + dz), single = x === 0 && lean === 0, off = single ? thick / 2 : 0;
  const face: Panel = [foot(0), foot(root), head(sweep + tip), head(sweep)], shifted = face.map((p) => v(p.x + off, p.y, p.z)) as unknown as Panel;
  slab(b, shifted, v(-thick, 0, 0), [hues.hull, single ? hues.hull : hues.deep, hues.trim], single);
  const paint = (area: readonly [number, number, number, number], color: number): void => {
    patch(b, shifted, area, color, LIFT.line);
    // Con una sola, `patch` ya pinta la otra cara; con dos, falta la de dentro.
    if (!single) patch(b, shifted, area, color, -thick - LIFT.line);
  };
  paint([0.02, 0.74, 0.98, 0.9], hues.second);
  paint([0.7, 0.14, 0.75, 0.7], COAL);
  paint([0.1, 0.2, 0.5, 0.26], hues.trim);
  return shifted;
}

