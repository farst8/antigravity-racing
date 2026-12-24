import { pack } from '../pack/pack';

/**
 * Rótulos dibujados aparte por el jugador, en la carpeta `Rotulos` de su pack (pack/pack), como la de `Audio`.
 * Cada imagen es un PNG transparente con el texto centrado. El que falte lo sustituye el rótulo de `lettering.ts`.
 * Vale cualquier forma corriente de escribir el nombre: `final-lap.png`, `Final Lap.png`, `FINAL_LAP.png`…
 * El navegador no deja leer los píxeles de una imagen abierta desde el disco, así que aquí solo se escala y se le
 * pone el resplandor: por eso se coloca por su centro, y da igual cuánto margen vacío traiga.
 */

interface SignSpec {
  /** Anchura en pantalla, en centésimas del ancho de la ventana. */
  readonly width: number;
  /** Altura aproximada del texto, en las mismas unidades: la línea pequeña va justo debajo. */
  readonly tall: number;
  readonly glow: string;
}
const FIRE = '#ff3c0a', GOLD = '#ff9a14', BLUE = '#2f9dff', EMBER = '#c22a08';
const SIGNS = {
  'finish': { width: 58, tall: 22, glow: GOLD },
  'final-lap': { width: 46, tall: 18, glow: FIRE },
  'rival-destroyed': { width: 42, tall: 17, glow: FIRE },
  'boost-power': { width: 46, tall: 18, glow: BLUE },
  'lap-record': { width: 44, tall: 17, glow: GOLD },
  'go': { width: 44, tall: 24, glow: FIRE },
  'new-record': { width: 46, tall: 18, glow: GOLD },
  'first-place': { width: 56, tall: 21, glow: GOLD },
  'in-the-lead': { width: 44, tall: 17, glow: GOLD },
  'destroyed': { width: 54, tall: 20, glow: EMBER },
  'off-track': { width: 52, tall: 20, glow: EMBER },
  'wrong-way': { width: 42, tall: 16, glow: FIRE },
} as const satisfies Record<string, SignSpec>;
export type SignName = keyof typeof SIGNS;

export interface Sign { readonly art: HTMLCanvasElement; readonly spec: SignSpec }

/** Anchura a la que se guarda cada rótulo: la mayor que llega a ocupar en 1920×1080. */
const STORED_WIDTH = 1240;
const GLOW = 26;
/** Cifras y terminaciones ya cortadas de sus hojas; todas con la altura de su fila, para que casen por la base. */
const FIGURES = 'cifras';
const PIECES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'st', 'nd', 'rd', 'th'] as const;
const FIGURE_HEIGHT = 500;
const ENDING_SCALE = 0.5;
const OVERLAP = 0.02;

/** Terminación inglesa de un puesto: 1st, 2nd, 3rd, 4th… y 11th, 12th, 13th. */
export function ordinalEnding(n: number): 'st' | 'nd' | 'rd' | 'th' {
  if (Math.floor((n % 100) / 10) === 1) return 'th';
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as const)[n % 10] ?? 'th';
}

/** Un puesto en inglés y en texto corrido: 1st, 22nd… */
export const ordinal = (n: number): string => `${n}${ordinalEnding(n)}`;

async function load(path: string): Promise<HTMLImageElement | null> {
  const image = new Image(), url = pack.url(`Rotulos/${path}.png`);
  if (!url) return null;
  image.src = url;
  try { await image.decode(); } catch { return null; }
  return image;
}

/** Formas de escribir en un archivo el nombre de un rótulo: el disco de Linux distingue mayúsculas y separadores. */
export function spellings(name: string): readonly string[] {
  const words = name.split('-'), title = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
  // Las siglas van en mayúsculas: «GP Race», «VS Battle».
  const initials = words.map((word) => (word.length <= 2 ? word.toUpperCase() : title(word)));
  const cases = [words, words.map(title), [title(words[0]), ...words.slice(1)], initials, words.map((word) => word.toUpperCase())];
  return [...new Set(cases.flatMap((each) => ['-', ' ', '_', ''].map((gap) => each.join(gap))))];
}

/** Imagen de la carpeta, escrita como esté; nada si no existe. */
export async function find(name: string): Promise<HTMLImageElement | null> {
  for (const spelling of spellings(name)) {
    const image = await load(spelling);
    if (image) return image;
  }
  return null;
}

function canvasOf(width: number, height: number, glow: string): readonly [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = Math.ceil(width + GLOW * 2);
  canvas.height = Math.ceil(height + GLOW * 2);
  if (c) {
    c.imageSmoothingQuality = 'high';
    c.shadowColor = glow;
    c.shadowBlur = GLOW;
  }
  return [canvas, c];
}

export class Signs {
  private readonly signs = new Map<SignName, Sign>();
  private readonly pieces = new Map<string, HTMLImageElement>();
  private readonly figures = new Map<number, HTMLCanvasElement>();

  /** Lee lo que haya en la carpeta. Se dibuja todo al cargar: en plena carrera se notaría. */
  async load(): Promise<void> {
    const names = Object.keys(SIGNS) as SignName[];
    await Promise.all([
      ...names.map(async (name) => {
        const image = await find(name), spec = SIGNS[name];
        if (!image) return;
        const k = Math.min(1, STORED_WIDTH / image.naturalWidth), w = image.naturalWidth * k, h = image.naturalHeight * k;
        const [art, c] = canvasOf(w, h, spec.glow);
        c?.drawImage(image, GLOW, GLOW, w, h);
        this.signs.set(name, { art, spec });
      }),
      ...PIECES.map(async (name) => {
        const image = await load(`${FIGURES}/${name}`);
        if (image) this.pieces.set(name, image);
      }),
    ]);
    for (const place of [2, 3]) this.figure(place);
  }

  get(name: SignName): Sign | null { return this.signs.get(name) ?? null; }

  /** Puesto compuesto con las cifras del jugador y su terminación, o nada si falta alguna. */
  figure(n: number): HTMLCanvasElement | null {
    const made = this.figures.get(n);
    if (made) return made;
    const parts = [...String(n)].map((digit) => ({ name: digit, scale: 1 }));
    parts.push({ name: ordinalEnding(n), scale: ENDING_SCALE });
    const placed: { image: HTMLImageElement; x: number; w: number; h: number }[] = [];
    let x = 0;
    for (const { name, scale } of parts) {
      const image = this.pieces.get(name);
      if (!image) return null;
      const h = FIGURE_HEIGHT * scale, w = (image.naturalWidth / image.naturalHeight) * h;
      placed.push({ image, x, w, h });
      x += w - FIGURE_HEIGHT * OVERLAP;
    }
    const [art, c] = canvasOf(x + FIGURE_HEIGHT * OVERLAP, FIGURE_HEIGHT, BLUE);
    for (const { image, x: left, w, h } of placed) c?.drawImage(image, GLOW + left, GLOW + FIGURE_HEIGHT - h, w, h);
    this.figures.set(n, art);
    return art;
  }
}
