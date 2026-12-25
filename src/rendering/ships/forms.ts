import { Vec3 } from '../../math/vec3';
import { PALETTE } from '../palette';
import type { Area, Panel } from './parts';
import { frame, onPanel, patch, shade, skin } from './parts';
import type { ShipBuilder } from './shipBuilder';
import { v } from './shipBuilder';

/** Formas grandes de una nave: casco por costillas, planchas de cualquier contorno, cabinas y popas. */

/** Costilla del casco: profundidad y puntos [x, y] del lomo a la panza. El tercer valor adelanta o atrasa ese punto. */
export type Rib = readonly [z: number, ...points: ReadonlyArray<readonly [x: number, y: number, dz?: number]>];

export const ribs = (rows: readonly Rib[]): Vec3[][] => rows.map(([z, ...points]) => points.map(([x, y, dz = 0]) => v(x, y, z + dz)));

/** Plancha de una piel: de la fila `i` a la `i2` (`u`, hacia popa) y de la tira `k` a la `k2` (`w`, del lomo a la panza). */
export const cell = (rows: ReadonlyArray<readonly Vec3[]>, i: number, k: number, i2 = i + 1, k2 = k + 1): Panel => [rows[i][k], rows[i2][k], rows[i2][k2], rows[i][k2]];

/** Tapa el hueco de una costilla. Si empieza y acaba en el eje, se une a su simétrica; si no, se cierra sobre sí misma. */
export function cap(b: ShipBuilder, row: readonly Vec3[], color: number, aft: boolean): void {
  const first = row[0], last = row[row.length - 1], onAxis = Math.abs(first.x) < 0.01 && Math.abs(last.x) < 0.01;
  const center = new Vec3();
  if (onAxis) center.addScaled(first, 0.5).addScaled(last, 0.5);
  else for (const p of row) center.addScaled(p, 1 / row.length);
  const loop = onAxis ? row : [...row, first];
  for (let k = 0; k < loop.length - 1; k += 2) {
    const [p, q, r] = [loop[k], loop[k + 1], loop[Math.min(k + 2, loop.length - 1)]];
    if (aft) b.both(center, r, q, p, color);
    else b.both(center, p, q, r, color);
  }
}

/** Casco o góndola: piel entre costillas, con las tapas que se pidan. Devuelve las filas, para pintar sobre sus planchas. */
export function body(b: ShipBuilder, rows: readonly Rib[], color: (row: number, strip: number) => number, front?: number, aft?: number): Vec3[][] {
  const points = ribs(rows);
  skin(b, points, color);
  if (front !== undefined) cap(b, points[0], front, false);
  if (aft !== undefined) cap(b, points[points.length - 1], aft, true);
  return points;
}

/** Colores de una plancha con grosor: cara de fuera, cara de dentro y canto. */
export type Coat = readonly [outer: number, inner: number, rim: number];

/**
 * Plancha maciza de contorno convexo. `depth` va de la cara de fuera a la de dentro, y las caras se orientan solas. Con
 * `single` no lleva simétrica: es una pieza que cruza el eje.
 */
export function slab(b: ShipBuilder, rim: readonly Vec3[], depth: Vec3, [outer, inner, edge]: Coat, single = false): void {
  const normal = new Vec3(), n = rim.length;
  for (let i = 1; i < n - 1; i++) normal.addScaled(new Vec3().crossVectors(new Vec3().subVectors(rim[i], rim[0]), new Vec3().subVectors(rim[i + 1], rim[0])), 1);
  const near = normal.dot(depth) > 0 ? [...rim].reverse() : [...rim], far = near.map((p) => new Vec3().copy(p).addScaled(depth, 1));
  const face = (p: Panel, color: number): void => (single ? b.quad(...p, color) : b.both(...p, color));
  for (let k = 1; k < n - 1; k += 2) {
    const m = Math.min(k + 2, n - 1);
    face([near[0], near[k], near[k + 1], near[m]], outer);
    face([far[0], far[m], far[k + 1], far[k]], inner);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face([near[i], far[i], far[j], near[j]], edge);
  }
}

/** Cabina: cristal entre costillas, con marco en la base y en las filas `posts`. `tint` es el cristal de arriba. */
export interface Glazing { readonly tint: number; readonly frame: number; readonly size?: number; readonly posts?: readonly number[]; readonly opaque?: (row: number, strip: number) => number | undefined }

export function glazing(b: ShipBuilder, rows: readonly Rib[], { tint, frame: rail, size = 0.8, posts = [], opaque }: Glazing): Vec3[][] {
  const points = ribs(rows), last = points[0].length - 1;
  skin(b, points, (i, k) => opaque?.(i, k) ?? shade(tint, k === 0 ? 1.12 + 0.16 * (i % 2) : k === last - 1 ? 0.62 + 0.08 * (i % 2) : 0.86));
  frame(b, points.map((p) => p[last]), size, rail);
  for (const i of posts) frame(b, points[i], size * 0.8, rail);
  return points;
}

/** Franja de color a lo largo de varias planchas seguidas de una piel: de `w0` a `w1` de la tira `k`. */
export function stripe(b: ShipBuilder, rows: ReadonlyArray<readonly Vec3[]>, k: number, w0: number, w1: number, color: number, from = 0, to = rows.length - 1, lift = 0.14): void {
  for (let i = from; i < to; i++) patch(b, cell(rows, i, k), [0, w0, 1, w1], color, lift);
}

/** Popa a la vista: láminas y conductos sobre una plancha negra, siempre los mismos para una misma `seed`. */
export function machinery(b: ShipBuilder, panel: Panel, columns: number, seed: number): void {
  const { metal, metalDark, dark } = PALETTE;
  patch(b, panel, [0.02, 0.04, 0.98, 0.96], dark, 0.1);
  for (let i = 0; i < columns; i++) {
    const u0 = (i + 0.12) / columns, u1 = (i + 0.88) / columns, kind = (i * 7 + seed) % 3;
    if (kind === 0) for (let j = 0; j < 4; j++) patch(b, panel, [u0, 0.14 + j * 0.2, u1, 0.25 + j * 0.2], j % 2 ? metalDark : 0x3a4050, 0.2);
    else if (kind === 1) { patch(b, panel, [u0, 0.16, u1, 0.84], 0x2c313e, 0.2); patch(b, panel, [u0 + 0.12 / columns, 0.3, u1 - 0.12 / columns, 0.46], metal, 0.3); }
    else { patch(b, panel, [u0, 0.2, u1, 0.42], metalDark, 0.2); patch(b, panel, [u0, 0.56, u1, 0.8], 0x2c313e, 0.2); }
  }
}

/** Viga o tubo pintado entre dos puntos de una plancha: nervio, tirador o antena. */
export const rail = (b: ShipBuilder, panel: Panel, [u0, w0]: readonly [number, number], [u1, w1]: readonly [number, number], size: number, color: number): void =>
  b.beam(onPanel(panel, u0, w0, size * 0.3), onPanel(panel, u1, w1, size * 0.3), size, size, color);

/** Recuadro pintado en las dos caras de una plancha de `thick` unidades de grueso, como un timón. */
export function patchThrough(b: ShipBuilder, panel: Panel, area: Area, color: number, thick: number): void {
  patch(b, panel, area, color, 0.16);
  patch(b, panel, area, color, -thick - 0.16);
}
