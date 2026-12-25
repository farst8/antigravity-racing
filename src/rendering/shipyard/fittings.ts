import { Vec3 } from '../../math/vec3';
import { slats } from '../ships/decals';
import type { Panel } from '../ships/parts';
import { bubble, frame as edge, onPanel, seam } from '../ships/parts';
import type { MeshBuilder } from '../meshBuilder';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import type { Hues } from './frame';
import { LIFT, cell, white } from './frame';

/** Herrajes que comparten las piezas del astillero: mástiles, ojos de buey, discos encendidos, remates cromados y de latón, camuflaje. */

export const [WOOD, WOOD_DARK] = [0x7a5232, 0x4d3220];
export const [CHROME, BRASS, GOLD, COPPER, RUBBER] = [0xdfe5f0, 0xc2933a, 0xd8a83c, 0xb4683a, 0x191b21];
/** Luz de una ventana encendida, y de un faro. */
export const [WINDOW, LAMPLIGHT] = [0xffd68a, 0xfff1cc];

type Paint = (segment: number, face: number) => number;
const solid = (color: number | Paint): Paint => (typeof color === 'number' ? () => color : color);
const mirrored = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);

/** Rejilla de aire en la última plancha de una tira y juntas en las demás: lo que lleva cualquier casco. */
export function plates(b: ShipBuilder, rows: readonly (readonly Vec3[])[], strips: readonly number[], hues: Hues): void {
  const last = rows.length - 2;
  for (const k of strips) for (let i = 0; i <= last; i++) seam(b, cell(rows, i, k), [0.06, 0.1, 0.94, 0.9], 0.24, i % 2 ? hues.deep : hues.low, LIFT.line);
  slats(b, cell(rows, last, strips[strips.length - 1]), [0.3, 0.24, 0.82, 0.76], 5);
}

/** Aro que abraza el casco en una de sus secciones. */
export const hoop = (b: ShipBuilder, row: readonly Vec3[], size: number, color: number, upTo = 4): void => edge(b, row.slice(0, upTo + 1), size, color);

const SKULL = 9;
/** Piloto: casco, visera y hombros. */
export function pilot(b: ShipBuilder, hues: Hues, x: number, y: number, z: number, helmet: number = white): void {
  b.boxes(x, y + 0.5, z + 0.5, 3.6, 1.6, 2, hues.trim, hues.trim);
  bubble(b, [x, y + 1.5, z], [1.5, 1.9, 1.6], SKULL, 3, (row, face) => (row === 0 && (face < 2 || face > SKULL - 3) ? 0x101420 : row === 2 ? hues.trim : helmet));
}

/** Punto de un perfil: cuánto se avanza por el eje, y a qué distancia de él. */
type Turn = readonly [along: number, radius: number];

function revolve(target: MeshBuilder, profile: readonly Turn[], n: number, color: Paint, at: (along: number, sin: number, cos: number) => Vec3, twice: boolean): void {
  const point = ([along, r]: Turn, i: number): Vec3 => { const a = ((i + 0.5) / n) * Math.PI * 2; return at(along, Math.sin(a) * r, Math.cos(a) * r); };
  for (let k = 0; k < profile.length - 1; k++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [point(profile[k], i), point(profile[k + 1], i), point(profile[k + 1], i + 1), point(profile[k], i + 1)];
    target.quad(a, b, c, d, color(k, i));
    if (twice) target.quad(mirrored(a), mirrored(d), mirrored(c), mirrored(b), color(k, i));
  }
}

/** Pieza torneada de pie: chimenea, mástil, cúpula. Con `x` a cero va una sola. `rake` la inclina hacia popa por cada unidad que sube. */
export function upright(b: ShipBuilder, x: number, y: number, z: number, profile: readonly Turn[], n: number, color: number | Paint, rake = 0, target = b.mesh): void {
  revolve(target, profile, n, solid(color), (up, across, along) => v(x + across, y + up, z + along + up * rake), x !== 0);
}

/** Pieza torneada con el eje de lado a lado, como una rueda, y su simétrica. El perfil va de dentro afuera. */
export function axle(b: ShipBuilder, x: number, y: number, z: number, profile: readonly Turn[], n: number, color: number | Paint, target = b.mesh): void {
  revolve(target, profile, n, solid(color), (out, across, up) => v(x + out, y + up, z + across), true);
}

/** Pieza torneada a lo largo de la nave que brilla con luz propia. */
export function glowing(b: ShipBuilder, x: number, y: number, profile: readonly Turn[], n: number, color: number | Paint): void {
  revolve(b.light, profile, n, solid(color), (z, across, up) => v(x + across, y + up, z), x !== 0);
}

/** Recuadro encendido sobre una plancha: una ventana. */
export function lit(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: readonly [number, number, number, number], color: number, lift: number = LIFT.badge): void {
  b.glow(onPanel(panel, u0, w0, lift), onPanel(panel, u1, w0, lift), onPanel(panel, u1, w1, lift), onPanel(panel, u0, w1, lift), color);
}

const reach = (p: Vec3, q: Vec3): number => new Vec3().subVectors(q, p).length();

/** Disco plano sobre una plancha, de `radius` unidades, y su simétrico. */
export function disc(b: ShipBuilder, panel: Panel, [u, w]: readonly [number, number], radius: number, color: number, lift: number = LIFT.line, target = b.mesh, sides = 8): void {
  const du = radius / reach(panel[0], panel[1]), dw = radius / reach(panel[0], panel[3]);
  const at = (step: number): Vec3 => { const a = (step / sides) * Math.PI * 2; return onPanel(panel, u + Math.cos(a) * du, w + Math.sin(a) * dw, lift); };
  const center = onPanel(panel, u, w, lift);
  for (let i = 0; i < sides; i += 2) {
    const face = [center, at(i), at(i + 1), at(i + 2)] as const;
    target.quad(...face, color);
    target.quad(mirrored(face[0]), mirrored(face[3]), mirrored(face[2]), mirrored(face[1]), color);
  }
}

/** Ojo de buey encendido, con su aro. */
export function porthole(b: ShipBuilder, panel: Panel, spot: readonly [number, number], radius: number, rim: number, glass: number = WINDOW): void {
  disc(b, panel, spot, radius * 1.4, rim, LIFT.line);
  disc(b, panel, spot, radius, glass, LIFT.badge, b.light);
}

/** Cuatro repartos de dos cuñas en una plancha: cada una, tres o cuatro esquinas en [u, w]. */
const SHARDS: ReadonlyArray<readonly [ReadonlyArray<readonly [number, number]>, ReadonlyArray<readonly [number, number]>]> = [
  [[[0, 0], [0.46, 0], [0.24, 1], [0, 0.62]], [[0.62, 0.3], [1, 0], [1, 0.58], [0.78, 1]]],
  [[[0.12, 0], [0.7, 0], [0.52, 0.56], [0.12, 0]], [[0.3, 1], [0.66, 0.6], [1, 0.74], [1, 1]]],
  [[[0, 0.3], [0.38, 0.62], [0.3, 1], [0, 1]], [[0.5, 0], [0.92, 0], [0.7, 0.8], [0.5, 0]]],
  [[[0.4, 0.2], [1, 0.42], [1, 1], [0.62, 1]], [[0, 0], [0.34, 0], [0.16, 0.7], [0, 0.44]]],
];
/** Camuflaje de esquinas rectas: dos cuñas por plancha, repartidas según `kind`. */
export function shards(b: ShipBuilder, panel: Panel, kind: number, first: number, second: number, lift: number = LIFT.pattern): void {
  SHARDS[kind % SHARDS.length].forEach((corners, i) => {
    const [p, q, r, s] = corners.map(([u, w]) => onPanel(panel, u, w, lift));
    b.both(p, q, r, s, i ? second : first);
  });
}

/** Cable o cabo tirante. */
export const wire = (b: ShipBuilder, from: Vec3, to: Vec3, color: number, size = 0.22, mirror = true): void => b.beam(from, to, size, size, color, color, mirror);
