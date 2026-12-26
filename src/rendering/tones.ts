/** Color en valores de pantalla, de 0 a 255. */
export type Tone = readonly [number, number, number];

export const hex = (n: number): Tone => [n >> 16, (n >> 8) & 255, n & 255];
export const mix = (a: Tone, b: Tone, t: number): Tone => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = ([r, g, b]: Tone, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

/** Cuánto mira al sol una dirección del horizonte, de 0 a 1. Es la misma cuenta que hace la bruma (atmosphere.ts). */
export const SUNWARD_POWER = 2.4;
export const facing = (cos: number): number => (0.5 + 0.5 * cos) ** SUNWARD_POWER;
