import type { CupKind } from '../game/cups';
import { lettering } from './lettering';
import { find } from './signs';

/**
 * Escudos de las copas y rótulo de la elección de pista: dibujos del jugador, leídos de su carpeta `Rotulos` como los demás
 * (signs.ts). Los escudos comparten plantilla: mismo tamaño de imagen y el marco en el mismo sitio. El que falte se dibuja aquí.
 */
interface Crest {
  readonly file: string;
  /** Lo que se escribe si falta el dibujo, y el color del fondo, de arriba abajo. */
  readonly title: string;
  readonly field: readonly [string, string];
}
const CRESTS: Readonly<Record<CupKind, Crest>> = {
  titan: { file: 'titan-cup', title: 'TITAN', field: ['#f0962c', '#6b2f04'] },
  spade: { file: 'spade-cup', title: 'SPADE', field: ['#e0327f', '#74103a'] },
  jade: { file: 'jade-cup', title: 'JADE', field: ['#21b89a', '#063f3c'] },
  jack: { file: 'jack-cup', title: 'JACK', field: ['#3fa95a', '#0f4513'] },
  queen: { file: 'queen-cup', title: 'QUEEN', field: ['#2f5fa5', '#0e2148'] },
  king: { file: 'king-cup', title: 'KING', field: ['#8c48a0', '#341044'] },
  joker: { file: 'joker-cup', title: 'JOKER', field: ['#c93f4a', '#5c0c0c'] },
  wild: { file: 'x-cup', title: 'X', field: ['#3a414c', '#07090b'] },
  own: { file: 'maker-cup', title: 'MAKER', field: ['#35b8c4', '#0a4650'] },
};

/** Marco del escudo en su imagen, en píxeles: izquierda, arriba, derecha y abajo. */
const FRAME = [146, 110, 1582, 2209] as const;
/** Anchura de un escudo respecto a su altura. */
export const CREST_SHAPE = (FRAME[2] - FRAME[0]) / (FRAME[3] - FRAME[1]);
/** Altura a la que se guardan: la del elegido en una pantalla de 1440 líneas. */
const HEIGHT = 640;
const WIDTH = Math.round(HEIGHT * CREST_SHAPE);
/** A qué altura acaban los lados y empieza la punta. */
const SHOULDER = 0.787;

const HEADING = { file: 'select-course', box: [60, 403, 2937, 886], width: 1100, margin: 30, glow: '#ff9a14' } as const;

type Paint = CanvasRenderingContext2D;
function sheet(width: number, height: number): Paint | null {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  const paint = canvas.getContext('2d');
  if (paint) paint.imageSmoothingQuality = 'high';
  return paint;
}

/** Contorno del escudo, metido hacia dentro. */
function outline(c: Paint, inset: number): void {
  const w = WIDTH - inset, h = HEIGHT * SHOULDER - inset * 0.55;
  c.beginPath();
  c.moveTo(inset, inset);
  c.lineTo(w, inset);
  c.lineTo(w, h);
  c.lineTo(WIDTH / 2, HEIGHT - inset * 1.25);
  c.lineTo(inset, h);
  c.closePath();
}

/** Una palabra ajustada a un hueco: se estira o se estrecha hasta llenarlo, como en los dibujos. */
function word(c: Paint, text: string, top: number, height: number, fill: string | CanvasGradient, across: number): void {
  c.font = `900 ${height}px Impact, "Arial Narrow", system-ui, sans-serif`;
  const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = c.measureText(text), tall = up + down || height * 0.72;
  c.save();
  c.translate(WIDTH / 2, top);
  c.scale(Math.min(across / (width || 1), 1.7), height / tall);
  c.lineJoin = 'round';
  c.lineWidth = height * 0.11;
  c.strokeStyle = '#04050a';
  c.strokeText(text, 0, up);
  c.fillStyle = fill;
  c.fillText(text, 0, up);
  c.restore();
}

/** Escudo dibujado por código, para la copa que no tenga el suyo. */
function draw({ title, field }: Crest): HTMLCanvasElement | null {
  const c = sheet(WIDTH, HEIGHT);
  if (!c) return null;
  const slope = (from: number, to: number, ...stops: ReadonlyArray<readonly [number, string]>): CanvasGradient => {
    const gradient = c.createLinearGradient(0, from, 0, to);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
  };
  const steel = slope(0, HEIGHT, [0, '#eef2f4'], [0.3, '#a9b2ba'], [0.55, '#f4f7f8'], [0.75, '#8d979f'], [1, '#dde2e5']);
  for (const [inset, fill] of [[0, '#04050a'], [6, steel], [19, '#04050a'], [23, '#5c666e'], [28, '#04050a']] as const) {
    outline(c, inset);
    c.fillStyle = fill;
    c.fill();
  }
  outline(c, 31);
  c.fillStyle = slope(30, HEIGHT * 0.95, [0, field[0]], [1, field[1]]);
  c.fill();
  c.textAlign = 'center';
  const white = slope(0, HEIGHT * 0.1, [0, '#ffffff'], [1, '#d3dadf']), room = WIDTH * 0.75;
  word(c, title, HEIGHT * 0.11, HEIGHT * 0.44, white, room);
  c.fillStyle = '#04050a';
  c.fillRect(WIDTH * 0.1, HEIGHT * 0.594, WIDTH * 0.8, HEIGHT * 0.028);
  c.fillStyle = '#e4e8ea';
  c.fillRect(WIDTH * 0.11, HEIGHT * 0.599, WIDTH * 0.78, HEIGHT * 0.018);
  word(c, 'CUP', HEIGHT * 0.655, HEIGHT * 0.11, '#fbd512', room * 0.72);
  return c.canvas;
}

/** Los que ya se han leído de la carpeta, y los que se han dibujado mientras tanto. */
const art = new Map<CupKind, HTMLCanvasElement>(), drawn = new Map<CupKind, HTMLCanvasElement | null>();
/** Se cumple al acabar de leerlos, con el rótulo si está. */
let finish: (heading: HTMLCanvasElement | null) => void = () => undefined, started = false;
const loaded = new Promise<HTMLCanvasElement | null>((resolve) => { finish = resolve; });

/** Lee los dibujos la primera vez que se pide, uno detrás de otro para no frenar la portada. La letra de los rótulos ya tiene que estar cargada. */
export async function loadCrests(): Promise<void> {
  if (started) return;
  started = true;
  for (const kind of Object.keys(CRESTS) as CupKind[]) {
    const image = await find(CRESTS[kind].file), c = image && sheet(WIDTH, HEIGHT);
    if (!image || !c) continue;
    const [x0, y0, x1, y1] = FRAME;
    c.drawImage(image, x0, y0, x1 - x0, y1 - y0, 0, 0, WIDTH, HEIGHT);
    art.set(kind, c.canvas);
  }
  const title = await find(HEADING.file), [x0, y0, x1, y1] = HEADING.box, { width, margin } = HEADING, height = (width * (y1 - y0)) / (x1 - x0);
  const c = title && sheet(width + margin * 2, Math.round(height) + margin * 2);
  if (title && c) {
    c.shadowColor = HEADING.glow;
    c.shadowBlur = margin * 0.7;
    c.drawImage(title, x0, y0, x1 - x0, y1 - y0, margin, margin, width, height);
  }
  finish(c ? c.canvas : null);
}

/** Copia un dibujo en el lienzo de una pantalla. */
function put(to: HTMLCanvasElement, from: HTMLCanvasElement): void {
  Object.assign(to, { width: from.width, height: from.height });
  to.getContext('2d')?.drawImage(from, 0, 0);
}

/** Pone en un lienzo el escudo de una copa: el del jugador o, mientras no se haya leído o si no lo hay, el dibujado aquí. */
export function paintCrest(canvas: HTMLCanvasElement, kind: CupKind): void {
  canvas.dataset.kind = kind;
  canvas.classList.add('crest');
  const own = art.get(kind);
  if (!own && !drawn.has(kind)) drawn.set(kind, draw(CRESTS[kind]));
  const picture = own ?? drawn.get(kind);
  if (picture) put(canvas, picture);
  if (own) return;
  void loaded.then(() => {
    const late = art.get(kind);
    if (late && canvas.dataset.kind === kind) put(canvas, late);
  });
}

/** El rótulo «Select course», para ponerlo encima de una lista de pistas o de copas. */
export function courseHeading(): HTMLElement {
  const holder = Object.assign(document.createElement('div'), { className: 'heading', role: 'heading', ariaLabel: 'Select course' });
  void loaded.then((title) => {
    const canvas = document.createElement('canvas');
    put(canvas, title ?? lettering('Select course', 'gold'));
    holder.append(canvas);
    holder.classList.toggle('drawn', title !== null);
  });
  return holder;
}
