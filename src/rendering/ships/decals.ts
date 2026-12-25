import { Vec3, clamp } from '../../math/vec3';
import { PALETTE } from '../palette';
import type { Area, Panel } from './parts';
import { checks, onPanel, patch, shade } from './parts';
import type { ShipBuilder } from './shipBuilder';

/** Dibujos y rejillas planas que se pintan sobre una plancha del casco, y sus simétricos. */

type Spot = readonly [u: number, w: number];
const reach = (p: Vec3, q: Vec3): number => new Vec3().subVectors(q, p).length();

/** Respiradero redondo de ocho lados y `radius` unidades, con sectores alternos. */
export function vent(b: ShipBuilder, panel: Panel, [u, w]: Spot, radius: number): void {
  const du = radius / reach(panel[0], panel[1]), dw = radius / reach(panel[0], panel[3]);
  const at = (step: number): Vec3 => onPanel(panel, u + Math.cos((step * Math.PI) / 4) * du, w + Math.sin((step * Math.PI) / 4) * dw, 0.24);
  for (let i = 0; i < 4; i++) b.both(onPanel(panel, u, w, 0.24), at(i * 2), at(i * 2 + 1), at(i * 2 + 2), i % 2 ? PALETTE.metalDark : 0x33363f);
}

/** Malla metálica sobre fondo negro, de `n` por `m` casillas. */
export function grille(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: Area, n: number, m: number): void {
  const du = (u1 - u0) * 0.04, dw = (w1 - w0) * 0.04;
  patch(b, panel, [u0, w0, u1, w1], PALETTE.dark, 0.16);
  checks(b, panel, [u0 + du, w0 + dw, u1 - du, w1 - dw], n, m, shade(PALETTE.metal, 0.72), 0.26);
}

/** Láminas que cruzan una plancha, sobre fondo negro: `n` a lo largo de `u`, o de `w` si `across`. */
export function slats(b: ShipBuilder, panel: Panel, [u0, w0, u1, w1]: Area, n: number, across = false, color: number = PALETTE.metalDark): void {
  patch(b, panel, [u0, w0, u1, w1], PALETTE.dark, 0.16);
  for (let i = 0; i < n; i++) {
    const from = (i + 0.3) / n, to = (i + 0.8) / n, tone = i % 2 ? color : shade(color, 1.35);
    if (across) patch(b, panel, [u0, w0 + (w1 - w0) * from, u1, w0 + (w1 - w0) * to], tone, 0.3);
    else patch(b, panel, [u0 + (u1 - u0) * from, w0, u0 + (u1 - u0) * to, w1], tone, 0.3);
  }
}

/** Rayo en dientes de sierra de un punto a otro; `width` y `swing` son fracciones de la plancha a lo ancho. */
export function bolt(b: ShipBuilder, panel: Panel, [u0, w0]: Spot, [u1, w1]: Spot, teeth: number, width: number, swing: number, color: number): void {
  const at = (t: number, off: number): Vec3 => onPanel(panel, u0 + (u1 - u0) * t, w0 + (w1 - w0) * t + off, 0.2);
  for (let i = 0; i < teeth; i++) {
    const from = i / teeth, to = (i + 1.35) / teeth;
    b.both(at(from, -swing - width / 2), at(to, swing - width / 2), at(to, swing + width / 2), at(from, -swing + width / 2), color);
  }
}

/** Manchas irregulares de camuflaje, siempre las mismas para una misma `seed`. */
export function blotches(b: ShipBuilder, panel: Panel, count: number, seed: number, size: number, colors: readonly number[]): void {
  let state = seed;
  const next = (): number => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const [du, dw] = [size / reach(panel[0], panel[1]), size / reach(panel[0], panel[3])];
  for (let i = 0; i < count; i++) {
    const u = (i + 0.2 + next() * 0.6) / count, w = 0.1 + next() * 0.8, lift = 0.1 + (i % 3) * 0.05;
    const rim = Array.from({ length: 6 }, (_, k) => {
      const a = (k / 6) * Math.PI * 2, r = 0.55 + next() * 0.6;
      return onPanel(panel, clamp(u + Math.cos(a) * r * du, 0.01, 0.99), clamp(w + Math.sin(a) * r * dw, 0.01, 0.99), lift);
    });
    b.both(rim[0], rim[1], rim[2], rim[3], colors[i % colors.length]);
    b.both(rim[3], rim[4], rim[5], rim[0], colors[i % colors.length]);
  }
}

/** Zarpa: cuña curva que nace con su base de `size` a lo largo de `u` y se afila hasta la punta. Repetida, atigra una plancha. */
export function fang(b: ShipBuilder, panel: Panel, [u0, w0]: Spot, [u1, w1]: Spot, size: number, color: number, lift = 0.18): void {
  const at = (t: number, side: number): Vec3 => onPanel(panel, clamp(u0 + (u1 - u0) * t * t + side * size * 0.5 * (1 - t), 0, 1), clamp(w0 + (w1 - w0) * t, 0, 1), lift);
  b.both(at(0, -1), at(0, 1), at(0.5, 1), at(0.5, -1), color);
  b.both(at(0.5, -1), at(0.5, 1), at(1, 0), at(1, 0), color);
}
