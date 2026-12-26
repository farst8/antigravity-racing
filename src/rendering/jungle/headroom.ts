import { clamp } from '../../math/vec3';
import type { Passage } from './terrain';

const CELL = 130;
/** Lo que se deja libre a cada lado de la calzada, y por debajo de ella si pasa por encima de los árboles. */
const ASIDE = 105;
const BELOW = 80;
/** Y donde la selva se cierra, lo que ocupa la bóveda. */
const VAULT = 170;
/** Hasta dónde hay que ver la pista por delante, y lo ancho que es ese hueco. */
const SIGHTS = [900, 1700, 2600, 3500] as const;
const SIGHT_HALF = 150;
/** Los ojos del piloto van algo por encima del asfalto. */
const EYE = 70;

/**
 * Lo más alto que puede llegar lo que crece en cada sitio: nada pisa la calzada ni tapa la curva que viene. Por dentro de cada curva,
 * la recta que une la nave con la pista de más adelante queda despejada, así que ahí solo crece lo bajo.
 */
export class Headroom {
  private readonly x0: number;
  private readonly z0: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly tops: Float32Array;

  constructor(passages: readonly Passage[]) {
    const room = 1400;
    this.x0 = Math.min(...passages.map((p) => p.x)) - room;
    this.z0 = Math.min(...passages.map((p) => p.z)) - room;
    this.nx = Math.ceil((Math.max(...passages.map((p) => p.x)) + room - this.x0) / CELL);
    this.nz = Math.ceil((Math.max(...passages.map((p) => p.z)) + room - this.z0) / CELL);
    this.tops = new Float32Array(this.nx * this.nz).fill(Infinity);
    const step = passages[1].s - passages[0].s, n = passages.length;
    passages.forEach((p, i) => {
      if (p.buried) return;
      this.lower(p.x, p.z, p.reach + ASIDE + (p.roofed ? VAULT : 0), p.low - BELOW);
      if (Math.abs(p.bend) > Math.PI) return;
      for (const ahead of SIGHTS) {
        const q = passages[(i + Math.round(ahead / step)) % n];
        if (q.buried || (p.roofed && q.roofed) || Math.abs(q.bend) > Math.PI) continue;
        const length = Math.hypot(q.x - p.x, q.z - p.z), marks = Math.ceil(length / CELL);
        for (let k = 1; k < marks; k++) { const t = k / marks; this.lower(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t, SIGHT_HALF, p.y + (q.y - p.y) * t + EYE); }
      }
    });
  }

  private each(x: number, z: number, radius: number, visit: (i: number) => void): void {
    const { x0, z0, nx, nz } = this, reach = radius + CELL * 0.5;
    for (let j = Math.max(0, Math.floor((z - reach - z0) / CELL)); j <= Math.min(nz - 1, Math.floor((z + reach - z0) / CELL)); j++) {
      for (let k = Math.max(0, Math.floor((x - reach - x0) / CELL)); k <= Math.min(nx - 1, Math.floor((x + reach - x0) / CELL)); k++) {
        // Distancia al punto más cercano de la casilla.
        const dx = x - clamp(x, x0 + k * CELL, x0 + (k + 1) * CELL), dz = z - clamp(z, z0 + j * CELL, z0 + (j + 1) * CELL);
        if (dx * dx + dz * dz <= radius * radius) visit(j * nx + k);
      }
    }
  }

  private lower(x: number, z: number, radius: number, top: number): void { this.each(x, z, radius, (i) => { if (top < this.tops[i]) this.tops[i] = top; }); }

  /** Lo más alto que puede llegar algo redondo plantado ahí. */
  topAt(x: number, z: number, radius: number): number {
    let least = Infinity;
    this.each(x, z, radius, (i) => { if (this.tops[i] < least) least = this.tops[i]; });
    return least;
  }
}
