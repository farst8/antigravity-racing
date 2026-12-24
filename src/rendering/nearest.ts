export interface Spot { readonly x: number; readonly y: number; readonly z: number }

/** Distancia desde un punto hasta la más cercana de varias cámaras. */
export function nearest({ x, y, z }: Spot, eyes: readonly Spot[]): number {
  let best = Infinity;
  for (const eye of eyes) best = Math.min(best, Math.hypot(x - eye.x, y - eye.y, z - eye.z));
  return best;
}
