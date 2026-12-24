import type { CameraPose } from './chaseCamera';

/**
 * El centro de proyección baja para dejar la nave abajo y ver más pista (camera.c lo baja
 * 77 de 240 píxeles). Aquí es algo menos porque 16:9 tiene menos campo vertical que 4:3.
 */
const CENTER_SHIFT = 0.48;
/** Desde la cabina el horizonte queda por encima del salpicadero. */
const COCKPIT_SHIFT = -0.12;
/** Proporción de la pantalla para la que están pensados los FOV del original. */
const REFERENCE = 4 / 3;

/** Lo que abarca una vista: la pendiente de sus bordes respecto al eje de la cámara, y cuánto se desplaza la imagen en vertical. */
export interface Lens { readonly tanX: number; readonly tanY: number; readonly shift: number }

/**
 * El FOV de referencia es horizontal en 4:3; en pantallas anchas se reparte entre ambos ejes.
 * @param aspect ancho entre alto de lo que ocupa la vista: la pantalla entera o una de sus mitades
 */
export function lensOf(fov: number, aspect: number, { cockpit }: Pick<CameraPose, 'cockpit'>): Lens {
  const tanX = Math.tan((fov * Math.PI) / 360) * Math.sqrt(aspect / REFERENCE);
  return { tanX, tanY: tanX / aspect, shift: cockpit ? COCKPIT_SHIFT : CENTER_SHIFT };
}
