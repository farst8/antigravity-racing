import { Vec3 } from '../math/vec3';
import type { Track, TrackFrame } from '../track/track';
import { createFrame } from '../track/track';

/** Semiancho de calzada que ya tiene en cuenta la separación normal de lo que se planta a los lados. */
export const ROOMY = 430;
const LINE_STEP = 250;
/** Punto del trazado en planta, con su altura; `extra` es lo que la pista se ensancha ahí por encima de lo normal, y `dip`, lo que cuelga su borde de abajo si además va inclinada. */
export type LinePoint = readonly [x: number, z: number, y: number, extra: number, dip: number];

/** El trazado visto por lo que se construye alrededor. */
export function lineOf(track: Track): LinePoint[] {
  const f = createFrame(), line: LinePoint[] = [];
  for (let s = 0; s < track.length; s += LINE_STEP) {
    const { pos: { x, y, z }, halfWidth, bend, basis: { left } } = track.sample(s, f), extra = bend === 0 ? Math.max(0, halfWidth - ROOMY) : 0;
    line.push([x, z, y, extra, extra ? halfWidth * Math.abs(left.y) : 0]);
  }
  return line;
}

const STEP = 80;
const CELL = 900;
/** Gálibo: lo que se deja libre a cada lado del asfalto, por debajo y por encima. */
const SIDE = 70;
const BELOW = 60;
const ABOVE = 260;
/** Lo que está a menos de esto por la propia pista no cuenta: es el mismo tramo. */
const SAME_STRETCH = 1500;

/** Dice si un punto cae en el hueco por el que corren las naves en otro tramo de la vuelta. */
export class TrackClearance {
  private readonly cells = new Map<string, Array<{ readonly s: number; readonly f: TrackFrame }>>();
  private readonly offset = new Vec3();

  constructor(private readonly track: Track) {
    for (let s = 0; s < track.length; s += STEP) {
      const f = track.sample(s, createFrame()), { x, y, z } = f.pos, reach = f.halfWidth + SIDE + STEP;
      const from = (v: number): number => Math.floor((v - reach) / CELL), to = (v: number): number => Math.floor((v + reach) / CELL);
      for (let i = from(x); i <= to(x); i++) for (let j = from(y); j <= to(y); j++) for (let k = from(z); k <= to(z); k++) {
        const key = `${i},${j},${k}`, cell = this.cells.get(key);
        if (cell) cell.push({ s, f }); else this.cells.set(key, [{ s, f }]);
      }
    }
  }

  /** @param own distancia del tramo al que pertenece lo que se construye; sin ella cuentan todos */
  blocks(p: Vec3, own?: number): boolean {
    const { offset, track } = this;
    return (this.cells.get(`${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)},${Math.floor(p.z / CELL)}`) ?? []).some(({ s, f }) => {
      if (own !== undefined && Math.min(track.wrap(s - own), track.wrap(own - s)) < SAME_STRETCH) return false;
      offset.subVectors(p, f.pos);
      if (Math.abs(offset.dot(f.basis.forward)) > STEP) return false;
      const height = offset.dot(f.basis.up);
      return height > -BELOW && height < ABOVE && Math.abs(offset.dot(f.basis.left)) < f.halfWidth + SIDE;
    });
  }

  /** Lo mismo para una viga entera. */
  crosses(from: Vec3, to: Vec3, own?: number): boolean {
    const n = Math.ceil(new Vec3().subVectors(to, from).length() / 60), p = new Vec3();
    for (let i = 0; i <= n; i++) if (this.blocks(p.lerpVectors(from, to, i / Math.max(1, n)), own)) return true;
    return false;
  }
}
