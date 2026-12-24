import { clamp } from '../math/vec3';
import fontData from './letras/new-rocker.woff2?inline';

/**
 * Rótulos de portada de disco de heavy: letra gótica (New Rocker, licencia OFL) con acabado propio: cromo con
 * horizonte, bisel, canto en relieve, filo que subraya el nombre y resplandor. Cada rótulo se dibuja una sola vez
 * en un lienzo y después solo se mueve.
 */
export type Tone = 'fire' | 'steel' | 'gold';

interface Finish {
  /** Degradado de arriba abajo; el salto brusco del centro es el horizonte reflejado en el cromo. */
  readonly face: ReadonlyArray<readonly [number, string]>;
  readonly rim: string;
  /** Canto en relieve, del borde al fondo. */
  readonly side: readonly [string, string];
  readonly glow: string;
}

const FINISHES: Record<Tone, Finish> = {
  fire: {
    face: [[0, '#fff6c2'], [0.22, '#ffd640'], [0.46, '#ff7a12'], [0.52, '#5e0508'], [0.6, '#b30f12'], [0.82, '#ff3b14'], [1, '#ffc24a']],
    rim: '#ffe9a8', side: ['#9c1410', '#2a0406'], glow: '#ff3c0a',
  },
  steel: {
    face: [[0, '#ffffff'], [0.24, '#cfe0f5'], [0.47, '#7d93b8'], [0.52, '#131b30'], [0.62, '#33486e'], [0.84, '#a9c4ea'], [1, '#ffffff']],
    rim: '#f2f8ff', side: ['#3a4c78', '#0a0f20'], glow: '#2f7dff',
  },
  gold: {
    face: [[0, '#fffbe0'], [0.24, '#ffe27a'], [0.47, '#e0a01c'], [0.52, '#4a2403'], [0.62, '#a55f08'], [0.84, '#ffcf4a'], [1, '#fff6c8']],
    rim: '#fff6d0', side: ['#8a4c08', '#2a1202'], glow: '#ff9a14',
  },
};

const FAMILY = 'Rotulo';
/** Cuerpo de la letra en el lienzo, en píxeles, y margen para el resplandor. */
const SIZE = 150;
const MARGIN = 0.42;
/** La primera y la última letra crecen y bajan, como en los logotipos del género. */
const CAP = 1.36;
const CAP_DROP = 0.13;
const SLANT = -0.13;
const DEPTH = 0.1;

const cache = new Map<string, HTMLCanvasElement>();
let ready = false;

/** Carga la letra y dibuja de antemano los rótulos conocidos: hacerlo en plena carrera se notaría. */
export async function prepareLettering(known: ReadonlyArray<readonly [string, Tone]>): Promise<void> {
  const face = await new FontFace(FAMILY, `url(${fontData})`).load();
  document.fonts.add(face);
  ready = true;
  cache.clear();
  for (const [text, tone] of known) lettering(text, tone);
}

interface Glyph { readonly char: string; readonly x: number; readonly size: number; readonly drop: number }

/** Coloca las letras una a una. @returns anchura total y sitio de cada una sobre la línea base */
function layout(c: CanvasRenderingContext2D, text: string): { readonly glyphs: readonly Glyph[]; readonly width: number } {
  const chars = [...text], letters = chars.map((char, i) => (/\p{L}/u.test(char) ? i : -1)).filter((i) => i >= 0);
  // Con pocas letras no hay logotipo que rematar: 3, 2, 1, puestos…
  const ends = letters.length > 4 ? new Set([letters[0], letters[letters.length - 1]]) : new Set<number>();
  let x = 0;
  const glyphs = chars.map((char, i): Glyph => {
    const cap = ends.has(i), size = SIZE * (cap ? CAP : 1);
    c.font = font(size);
    const glyph = { char, x, size, drop: cap ? SIZE * CAP_DROP : 0 };
    x += c.measureText(char).width + SIZE * 0.012;
    return glyph;
  });
  return { glyphs, width: x };
}

const font = (size: number): string => `${size.toFixed(1)}px ${ready ? FAMILY : 'Impact, system-ui'}, system-ui, sans-serif`;

/** Filo que subraya el rótulo entre la primera y la última letra: ancho en el centro y afilado en las puntas. */
function blade(c: CanvasRenderingContext2D, from: number, to: number, y: number): void {
  const mid = (from + to) / 2, h = SIZE * 0.055;
  c.beginPath();
  c.moveTo(from, y);
  c.lineTo(from + SIZE * 0.5, y - h * 0.7);
  c.lineTo(mid - SIZE * 0.12, y - h * 0.55);
  c.lineTo(mid, y + h * 2.1);
  c.lineTo(mid + SIZE * 0.12, y - h * 0.55);
  c.lineTo(to - SIZE * 0.5, y - h * 0.7);
  c.lineTo(to, y);
  c.lineTo(to - SIZE * 0.55, y + h * 0.6);
  c.lineTo(mid + SIZE * 0.2, y + h * 0.6);
  c.lineTo(mid, y + h * 3.4);
  c.lineTo(mid - SIZE * 0.2, y + h * 0.6);
  c.lineTo(from + SIZE * 0.55, y + h * 0.6);
  c.closePath();
}

/** Destello de cuatro puntas. */
function sparkle(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, k = i % 2 ? r * 0.09 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  c.fill();
}

/** Rótulo dibujado. El mismo texto devuelve siempre el mismo lienzo. */
export function lettering(text: string, tone: Tone): HTMLCanvasElement {
  const key = `${tone} ${text}`, made = cache.get(key);
  if (made) return made;
  const { face, rim, side, glow } = FINISHES[tone];
  const canvas = document.createElement('canvas'), layer = document.createElement('canvas');
  const c = canvas.getContext('2d'), l = layer.getContext('2d');
  if (!c || !l) return canvas;
  const { glyphs, width } = layout(c, text), pad = SIZE * MARGIN, tall = SIZE * 1.5, long = glyphs.length > 5;
  canvas.width = layer.width = Math.ceil(width + pad * 2 + SIZE * 0.3);
  canvas.height = layer.height = Math.ceil(tall + pad * 1.5);
  const base = pad + SIZE * 1.06;

  /** Prepara el lienzo: inclinado, con el origen al principio de la línea base. */
  const pose = (g: CanvasRenderingContext2D, dx = 0, dy = 0): void => {
    g.setTransform(1, 0, SLANT, 1, pad + SIZE * 0.2 + dx, base + dy);
    g.lineJoin = 'miter';
    g.miterLimit = 3;
    g.textBaseline = 'alphabetic';
  };
  const each = (g: CanvasRenderingContext2D, draw: (glyph: Glyph) => void): void => {
    for (const glyph of glyphs) { g.font = font(glyph.size); draw(glyph); }
  };
  const line = SIZE * 0.24;
  const shape = (g: CanvasRenderingContext2D, how: 'fill' | 'stroke'): void => {
    each(g, ({ char, x, drop }) => (how === 'fill' ? g.fillText(char, x, drop) : g.strokeText(char, x, drop)));
    if (!long) return;
    blade(g, -SIZE * 0.34, width + SIZE * 0.3, line);
    if (how === 'fill') g.fill(); else g.stroke();
  };

  // Resplandor y silueta negra, que lo separan de cualquier fondo.
  pose(c, 0, SIZE * DEPTH * 0.5);
  c.shadowColor = glow;
  c.shadowBlur = SIZE * 0.26;
  c.strokeStyle = '#0a0206';
  c.lineWidth = SIZE * 0.15;
  shape(c, 'stroke');
  c.shadowBlur = 0;
  // Canto en relieve, del fondo hacia fuera.
  const depth = Math.round(SIZE * DEPTH);
  for (let i = depth; i > 0; i--) {
    pose(c, i * 0.45, i);
    c.fillStyle = c.strokeStyle = i > depth * 0.45 ? side[1] : side[0];
    c.lineWidth = SIZE * 0.05;
    shape(c, 'stroke');
    shape(c, 'fill');
  }
  // Reborde claro y otro negro más fino por dentro.
  pose(c);
  c.strokeStyle = rim;
  c.lineWidth = SIZE * 0.062;
  shape(c, 'stroke');
  c.strokeStyle = '#12040a';
  c.lineWidth = SIZE * 0.03;
  shape(c, 'stroke');

  // Cara de cromo con bisel: luz arriba a la izquierda y sombra abajo a la derecha, recortadas a la letra.
  pose(l);
  const chrome = l.createLinearGradient(0, -SIZE * 0.86, 0, SIZE * 0.16);
  for (const [stop, color] of face) chrome.addColorStop(clamp(stop, 0, 1), color);
  l.fillStyle = chrome;
  shape(l, 'fill');
  l.globalCompositeOperation = 'source-atop';
  l.lineWidth = SIZE * 0.035;
  pose(l, SIZE * 0.012, SIZE * 0.014);
  l.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  shape(l, 'stroke');
  pose(l, -SIZE * 0.014, -SIZE * 0.016);
  l.strokeStyle = 'rgba(20, 2, 4, 0.55)';
  shape(l, 'stroke');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(layer, 0, 0);

  // Destellos en las letras grandes.
  c.fillStyle = '#ffffff';
  c.shadowColor = rim;
  c.shadowBlur = SIZE * 0.1;
  pose(c);
  const last = glyphs[glyphs.length - 1];
  if (long) {
    sparkle(c, SIZE * 0.22, -SIZE * 0.84, SIZE * 0.25);
    sparkle(c, last.x + SIZE * 0.05, -SIZE * 0.55, SIZE * 0.16);
  } else {
    sparkle(c, width * 0.72, -SIZE * 0.66, SIZE * 0.2);
  }
  cache.set(key, canvas);
  return canvas;
}

/** Estrella de metal, con las caras alternadas para que parezca en relieve. */
export function starIcon(): string {
  const point = (i: number): string => {
    const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 4.6 : 11;
    return `${(12 + Math.cos(a) * r).toFixed(2)},${(12.6 + Math.sin(a) * r).toFixed(2)}`;
  };
  const outline = Array.from({ length: 10 }, (_, i) => point(i)).join(' ');
  const facets = Array.from({ length: 10 }, (_, i) =>
    `<polygon points="12,12.6 ${point(i)} ${point(i + 1)}" fill="${i % 2 ? '#fff0a8' : '#e08a10'}"/>`).join('');
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="${outline}" fill="#1a0a02" stroke="#1a0a02" stroke-width="2.6" stroke-linejoin="round"/>${facets}</svg>`;
}
