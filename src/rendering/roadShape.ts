import { Vec3, clamp } from '../math/vec3';
import type { TrackFrame } from '../track/track';
import { Track } from '../track/track';

export const WALL_HEIGHT = 26;
export const WALL_WIDTH = 16;
export const SLAB_DEPTH = 45;

/**
 * La física frena el centro de la nave en el borde del asfalto, así que con el muro dibujado ahí la nave se
 * metía a medias dentro. El muro se dibuja media nave más afuera, y el asfalto llega hasta él.
 */
const WALL_GAP = 21;
/** Antes de un tramo sin muros el arcén se estrecha poco a poco: ahí el borde dibujado es el de verdad. */
const TAPER = 260;

/** Punto de la sección: `side` hacia la izquierda y `height` sobre el asfalto. */
export const point = (f: TrackFrame, side: number, height: number): Vec3 =>
  Track.sectionPoint(f, side, height, new Vec3());

/** Arcén entre el borde de la física y el muro dibujado, en unidades. */
export function shoulder(track: Track, s: number, f: TrackFrame): number {
  let room = 1;
  for (let d = 0; d <= TAPER && room > 0; d += 20) if (track.isOpen(s + d) || track.isOpen(s - d)) room = Math.min(room, d / TAPER);
  // En el tubo y el cilindro cerrados no hay muros; la transición es continua.
  return WALL_GAP * room * clamp(1.6 - Math.abs(f.bend) / Math.PI, 0, 1);
}

/** Dónde empieza el muro a cada lado. */
export const roadHalf = (track: Track, s: number, f: TrackFrame): number => f.halfWidth + shoulder(track, s, f);

