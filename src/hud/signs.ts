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
  'finish': { width: 58, tall: 16, glow: GOLD },
  'final-lap': { width: 48, tall: 10, glow: FIRE },
  'boost-power': { width: 50, tall: 9, glow: BLUE },
  'lap-record': { width: 46, tall: 8, glow: GOLD },
  'go': { width: 44, tall: 17, glow: GOLD },
  'new-record': { width: 52, tall: 10, glow: GOLD },
  'first-place': { width: 60, tall: 14, glow: GOLD },
  'destroyed': { width: 54, tall: 15, glow: EMBER },
  'game-over': { width: 56, tall: 11, glow: EMBER },
  'wrong-way': { width: 46, tall: 9, glow: FIRE },
} as const satisfies Record<string, SignSpec>;
export type SignName = keyof typeof SIGNS;

export interface Sign { readonly art: HTMLCanvasElement; readonly spec: SignSpec }

/** Anchura a la que se guarda cada rótulo: la mayor que llega a ocupar en 1920×1080. */
const STORED_WIDTH = 1240;
const GLOW = 26;
/** Cifras, signos, terminaciones y la palabra «Lap», ya recortados; todos con la altura de su fila, para que casen por la base. */
const FIGURES = 'cifras';
const PIECES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'st', 'nd', 'rd', 'th', 'lap', 'colon', 'point'] as const;
const MARKS: Readonly<Record<string, string>> = { ':': 'colon', '.': 'point' };
const FIGURE_HEIGHT = 500;
const ENDING_SCALE = 0.5;
/** Lo que se montan dos piezas seguidas y el hueco de un espacio, en partes de la altura. */
const OVERLAP = 0.02;
const SPACE = 0.18;
/** Píxeles por centésima del ancho de la ventana con los que se dibuja un texto montado: los de una pantalla de 1920 y algo más. */
const DETAIL = 26;

interface Part { readonly name: string; readonly scale: number; /** Hueco que deja detrás. */ readonly gap: number }
const digits = (n: number): Part[] => [...String(n)].map((name) => ({ name, scale: 1, gap: -OVERLAP }));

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
  private written: { readonly text: string; readonly sign: Sign } | null = null;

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
    const art = this.figures.get(n) ?? this.compose([...digits(n), { name: ordinalEnding(n), scale: ENDING_SCALE, gap: 0 }], FIGURE_HEIGHT);
    if (art) this.figures.set(n, art);
    return art;
  }

  /**
   * Un texto montado con las piezas del jugador, como «Lap 3» o «1:47.65», o nada si falta alguna.
   * Solo se guarda el último: en Practice las vueltas no se acaban nunca.
   * @param tall altura en pantalla, en las unidades de `SignSpec`
   */
  write(text: string, tall: number): Sign | null {
    if (this.written?.text === text) return this.written.sign;
    const names = text.toLowerCase().match(/[a-z]+|\S| /g) ?? [], height = tall * DETAIL;
    const art = this.compose(names.flatMap((name, i) => (name === ' ' ? [] : [{ name: MARKS[name] ?? name, scale: 1, gap: names[i + 1] === ' ' ? SPACE : -OVERLAP }])), height);
    if (!art) return null;
    const sign: Sign = { art, spec: { width: (tall * art.width) / height, tall, glow: GOLD } };
    this.written = { text, sign };
    return sign;
  }

  /** Pone las piezas en fila, apoyadas en la misma base. */
  private compose(parts: readonly Part[], height: number): HTMLCanvasElement | null {
    const placed: { image: HTMLImageElement; x: number; w: number; h: number }[] = [];
    let x = 0, width = 0;
    for (const { name, scale, gap } of parts) {
      const image = this.pieces.get(name);
      if (!image) return null;
      const h = height * scale, w = (image.naturalWidth / image.naturalHeight) * h;
      placed.push({ image, x, w, h });
      width = x + w;
      x = width + height * gap;
    }
    const [art, c] = canvasOf(width, height, GOLD);
    for (const { image, x: left, w, h } of placed) c?.drawImage(image, GLOW + left, GLOW + height - h, w, h);
    return art;
  }
}
