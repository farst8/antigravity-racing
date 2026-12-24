/**
 * Letras de tubo de neón: cada una es el recorrido del tubo sobre una rejilla de 6 de alto, con los codos redondeados.
 * Son estrechas y cuadradas, como las de los carteles de los locales. Se dibujan en SVG: un resplandor, el tubo de color
 * y el gas encendido por dentro.
 */
type Tube = ReadonlyArray<readonly [number, number]>;
interface Glyph { readonly width: number; readonly tubes: readonly Tube[] }

const glyph = (width: number, ...tubes: Tube[]): Glyph => ({ width, tubes });
const GLYPHS: Readonly<Record<string, Glyph>> = {
  A: glyph(3, [[0, 6], [0, 0], [3, 0], [3, 6]], [[0, 3.5], [3, 3.5]]),
  B: glyph(3, [[0, 3], [0, 0], [2.6, 0], [2.6, 3], [0, 3], [0, 6], [3, 6], [3, 3], [2.2, 3]]),
  C: glyph(3, [[3, 1.5], [3, 0], [0, 0], [0, 6], [3, 6], [3, 4.5]]),
  D: glyph(3, [[0, 3], [0, 0], [2, 0], [3, 1.4], [3, 4.6], [2, 6], [0, 6], [0, 3]]),
  E: glyph(2.7, [[2.7, 0], [0, 0], [0, 6], [2.7, 6]], [[0, 3], [2.2, 3]]),
  F: glyph(2.7, [[2.7, 0], [0, 0], [0, 6]], [[0, 3], [2.2, 3]]),
  G: glyph(3, [[3, 1.5], [3, 0], [0, 0], [0, 6], [3, 6], [3, 3.2], [1.7, 3.2]]),
  H: glyph(3, [[0, 0], [0, 6]], [[3, 0], [3, 6]], [[0, 3], [3, 3]]),
  I: glyph(0, [[0, 0], [0, 6]]),
  J: glyph(2.8, [[2.8, 0], [2.8, 6], [0, 6], [0, 4.4]]),
  K: glyph(3, [[0, 0], [0, 6]], [[3, 0], [0.2, 3.3]], [[1, 2.5], [3, 6]]),
  L: glyph(2.6, [[0, 0], [0, 6], [2.6, 6]]),
  M: glyph(4, [[0, 6], [0, 0], [2, 3.4], [4, 0], [4, 6]]),
  N: glyph(3, [[0, 6], [0, 0], [3, 6], [3, 0]]),
  O: glyph(3, [[0, 3], [0, 0], [3, 0], [3, 6], [0, 6], [0, 3]]),
  P: glyph(3, [[0, 6], [0, 0], [3, 0], [3, 3.4], [0, 3.4]]),
  Q: glyph(3, [[0, 3], [0, 0], [3, 0], [3, 6], [0, 6], [0, 3]], [[1.7, 4.4], [3.4, 6.6]]),
  R: glyph(3, [[0, 6], [0, 0], [3, 0], [3, 3.3], [0, 3.3]], [[1.4, 3.3], [3, 6]]),
  S: glyph(3, [[3, 1.5], [3, 0], [0, 0], [0, 3], [3, 3], [3, 6], [0, 6], [0, 4.5]]),
  T: glyph(3, [[0, 0], [3, 0]], [[1.5, 0], [1.5, 6]]),
  U: glyph(3, [[0, 0], [0, 6], [3, 6], [3, 0]]),
  V: glyph(3, [[0, 0], [1.5, 6], [3, 0]]),
  W: glyph(4.2, [[0, 0], [1, 6], [2.1, 2.2], [3.2, 6], [4.2, 0]]),
  X: glyph(3, [[0, 0], [3, 6]], [[3, 0], [0, 6]]),
  Y: glyph(3, [[0, 0], [1.5, 3], [3, 0]], [[1.5, 3], [1.5, 6]]),
  Z: glyph(3, [[0, 0], [3, 0], [0, 6], [3, 6]]),
};
/** Hueco entre letras y anchura de un espacio, en unidades de la rejilla. */
const GAP = 1.45;
const SPACE = 1.6;
const HEIGHT = 6;
/** Radio de los codos del tubo. */
const ELBOW = 0.75;

const round = (v: number): string => v.toFixed(2);

/** Recorrido de un tubo con los codos redondeados. */
function tubePath(tube: Tube, place: (x: number, y: number) => readonly [number, number]): string {
  const at = (x: number, y: number): string => place(x, y).map(round).join(' ');
  return tube.map(([x, y], i) => {
    if (i === 0) return `M${at(x, y)}`;
    if (i === tube.length - 1) return `L${at(x, y)}`;
    const toward = ([px, py]: readonly [number, number]): string => {
      const d = Math.hypot(px - x, py - y), k = Math.min(ELBOW, d / 2) / d;
      return at(x + (px - x) * k, y + (py - y) * k);
    };
    return `L${toward(tube[i - 1])}Q${at(x, y)} ${toward(tube[i + 1])}`;
  }).join('');
}

/** Sitio que ocupa una palabra en un cartel: centro, línea de arriba y tamaño máximo. */
export interface NeonPlace { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

/** Palabra en neón, ajustada a su hueco. Las palabras largas salen más estrechas, no más bajas. */
export function neonWord(text: string, color: string, { x, y, width, height }: NeonPlace): string {
  const letters = [...text.toUpperCase()].map((char) => (char === ' ' ? glyph(SPACE - GAP) : GLYPHS[char]));
  const missing = letters.findIndex((letter) => !letter);
  if (missing >= 0) throw new Error(`Missing neon letter “${text[missing]}”`);
  const total = letters.reduce((sum, letter) => sum + letter.width + GAP, -GAP), tall = height / HEIGHT, wide = Math.min(tall, width / total);
  let at = x - (total * wide) / 2;
  const path = letters.map((letter) => {
    const left = at;
    at += (letter.width + GAP) * wide;
    return letter.tubes.map((tube) => tubePath(tube, (u, v) => [left + u * wide, y + v * tall])).join('');
  }).join('');
  const thick = Math.max(3.2, Math.min(6, wide * 1.15));
  const line = (stroke: string, size: number, opacity = 1): string => `<path d="${path}" stroke="${stroke}" stroke-width="${round(size)}" stroke-opacity="${opacity}"/>`;
  return `<g class="tube" fill="none" stroke-linecap="round" stroke-linejoin="round">${line(color, thick * 3.4, 0.16)}${line(color, thick * 2.1, 0.3)}${line(color, thick)}${line('#ffffff', thick * 0.36, 0.92)}</g>`;
}
