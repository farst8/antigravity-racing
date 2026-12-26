import { Vec3 } from '../../math/vec3';
import type { Panel } from '../ships/parts';
import { onPanel } from '../ships/parts';
import type { ShipBuilder } from '../ships/shipBuilder';
import { v } from '../ships/shipBuilder';
import { LIFT } from './frame';

/** Lo que comparten los dibujos del casco y los de las alas: recuadros encendidos, discos y camuflaje. */

const mirrored = (p: Vec3): Vec3 => v(-p.x, p.y, p.z);

/** Recuadro encendido sobre una plancha. */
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
