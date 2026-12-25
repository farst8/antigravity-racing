import { find } from './signs';

/**
 * Carteles del menú dibujados por el jugador, leídos de su carpeta `Rotulos`. Son figuras con un letrero pintado; aquí se
 * separan las letras para encenderlas como tubos de neón: el gas, su resplandor y la luz que cae sobre el marco y la figura.
 * El navegador no deja leer los píxeles de una imagen abierta desde el disco: todo se hace con filtros y máscaras.
 */

/**
 * Zona de letras iguales: izquierda, arriba, derecha y abajo en la imagen, grosor de sus trazos y a partir de qué brillo es
 * ya el interior de la letra y no su borde (suma de los tres colores, de 0 a 3).
 */
interface Letters { readonly box: readonly [number, number, number, number]; readonly stroke: number; readonly gas: number }
/** Dónde está cada cosa en la imagen, en sus píxeles. */
interface Plan {
  readonly file: string;
  /** Marco del letrero: izquierda, arriba y anchura. Todos se escalan para que midan lo mismo. */
  readonly frame: readonly [number, number, number];
  readonly letters: readonly Letters[];
}

const PLANS = {
  race: { file: 'gp-race', frame: [509, 168, 1029], letters: [{ box: [600, 245, 1440, 825], stroke: 62, gas: 1.5 }, { box: [600, 840, 1440, 1112], stroke: 46, gas: 1.25 }] },
  trial: { file: 'time-attack', frame: [512, 181, 1042], letters: [{ box: [592, 262, 1500, 725], stroke: 56, gas: 2.3 }, { box: [592, 800, 1500, 1125], stroke: 30, gas: 1.7 }] },
  death: { file: 'death-race', frame: [514, 173, 1036], letters: [{ box: [592, 340, 1470, 1040], stroke: 38, gas: 1.05 }] },
  duel: { file: 'vs-battle', frame: [512, 194, 1064], letters: [{ box: [590, 262, 1500, 858], stroke: 56, gas: 2.1 }, { box: [574, 862, 1512, 1160], stroke: 46, gas: 0.7 }] },
  online: { file: 'online-race', frame: [512, 181, 1042], letters: [{ box: [590, 500, 1490, 890], stroke: 44, gas: 2.2 }] },
  practice: { file: 'practice', frame: [464, 103, 1143], letters: [{ box: [535, 378, 1525, 912], stroke: 48, gas: 1.4 }] },
  editor: { file: 'course-editor', frame: [512, 181, 1042], letters: [{ box: [590, 262, 1490, 650], stroke: 40, gas: 2 }, { box: [590, 745, 1490, 1125], stroke: 40, gas: 1.75 }] },
  yard: { file: 'ship-builder', frame: [512, 181, 1042], letters: [{ box: [590, 262, 1490, 762], stroke: 71, gas: 1.75 }, { box: [590, 764, 1490, 1125], stroke: 42, gas: 2.2 }] },
  options: { file: 'options', frame: [492, 102, 1084], letters: [{ box: [555, 440, 1512, 832], stroke: 40, gas: 0.9 }] },
} as const satisfies Record<string, Plan>;
export type BoardName = keyof typeof PLANS;
export const BOARD_NAMES = Object.keys(PLANS) as BoardName[];

/** Letras del rótulo «Select mode» dentro de su imagen. */
const HEADING = { file: 'select-mode', box: [69, 301, 3397, 862], width: 1100, margin: 34, glow: '#ff9a14' } as const;

/** Anchura del marco en los lienzos, que es la unidad de las medidas siguientes. */
const UNIT = 340;
/** Lo que se ve de cada imagen alrededor del marco: a los lados y hasta la cintura de la figura. */
export const BOARD = { left: 0.17, right: 1.17, top: 0.02, bottom: 1.695 } as const;
/** Sitio de más en los lienzos para que el resplandor salga del cartel. */
export const GLOW_ROOM = 0.24;
/** Interior del letrero, contado desde su marco. */
const PANE = { side: 0.035, top: 0.035, bottom: 0.952 } as const;

const WIDTH = Math.round((BOARD.left + BOARD.right + GLOW_ROOM * 2) * UNIT);
const HEIGHT = Math.round((BOARD.top + BOARD.bottom + GLOW_ROOM * 2) * UNIT);
const ORIGIN = { x: (BOARD.left + GLOW_ROOM) * UNIT, y: (BOARD.top + GLOW_ROOM) * UNIT } as const;

export interface BoardArt {
  /** La figura con su letrero, tal como está pintada. */
  readonly figure: HTMLCanvasElement;
  /** Solo la luz del neón: se pone encima y se enciende o se apaga. */
  readonly light: HTMLCanvasElement;
}

type Paint = CanvasRenderingContext2D;

function sheet(width = WIDTH, height = HEIGHT): Paint {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const paint = canvas.getContext('2d');
  if (!paint) throw new Error('Cannot create the canvas of the menu boards');
  paint.imageSmoothingQuality = 'high';
  return paint;
}

/** Copia un lienzo sobre otro con un filtro. @param strength opacidad de la copia */
function pass(to: Paint, from: Paint, filter: string, mode: GlobalCompositeOperation = 'source-over', strength = 1): void {
  to.save();
  to.filter = filter;
  to.globalCompositeOperation = mode;
  to.globalAlpha = strength;
  to.drawImage(from.canvas, 0, 0);
  to.restore();
}

/** Cuánto se adelgaza el interior de cada letra para dejar solo el centro del tubo, en píxeles del lienzo. */
const coreOf = (plan: Plan, { stroke }: Letters): number => Math.max(1, Math.round((stroke / plan.frame[2]) * UNIT * 0.2));
const coreName = (plan: Plan, i: number): string => `board-core-${plan.file}-${i}`;

/**
 * Filtros de los tubos: «lit» deja solo lo que brilla sobre negro, con la opacidad de su brillo, y los «core» se quedan con
 * el interior de las letras, lo adelgazan y lo dejan blanco.
 */
function tubeFilters(plans: readonly Plan[]): SVGSVGElement {
  const filter = (id: string, body: string): string => `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${body}</filter>`;
  const cores = plans.flatMap((plan) => plan.letters.map((each, i) => filter(coreName(plan, i),
    `<feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  4 4 4 0 ${-4 * each.gas}"/><feMorphology operator="erode" radius="${coreOf(plan, each)}"/>`)));
  const holder = document.createElement('div');
  holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${
    filter('board-lit', '<feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  1.6 1.6 1.6 0 -0.35"/>')}${cores.join('')}</svg>`;
  return holder.firstElementChild as SVGSVGElement;
}

function compose(image: HTMLImageElement, plan: Plan): BoardArt {
  const [left, top, width] = plan.frame, k = UNIT / width;
  const drawing = sheet();
  drawing.drawImage(image, ORIGIN.x - left * k, ORIGIN.y - top * k, image.naturalWidth * k, image.naturalHeight * k);
  const boxOf = ([x0, y0, x1, y1]: Letters['box']): readonly [number, number, number, number] =>
    [Math.round(ORIGIN.x + (x0 - left) * k), Math.round(ORIGIN.y + (y0 - top) * k), Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)];
  const pane = { x: ORIGIN.x + PANE.side * UNIT, y: ORIGIN.y + PANE.top * UNIT, w: (1 - PANE.side * 2) * UNIT, bottom: ORIGIN.y + PANE.bottom * UNIT };

  // La figura, con el fondo del letrero siempre negro: en algunas imágenes es un cristal por el que asoma el pelo.
  const figure = sheet();
  figure.fillStyle = '#020204';
  figure.fillRect(pane.x, pane.y, pane.w, pane.bottom - pane.y);
  pass(figure, drawing, 'none');
  const below = Math.max(...plan.letters.map(({ box }) => boxOf(box)[1] + boxOf(box)[3]));
  figure.fillRect(pane.x + 5, below, pane.w - 10, pane.bottom - below - 3);

  // Las letras solas y el centro de sus tubos.
  const letters = sheet(), core = sheet();
  plan.letters.forEach((each, i) => {
    const cut = sheet(), [x, y, w, h] = boxOf(each.box);
    cut.beginPath();
    cut.rect(x, y, w, h);
    cut.clip();
    cut.fillStyle = '#000';
    cut.fillRect(x, y, w, h);
    pass(cut, drawing, 'none');
    pass(letters, cut, 'url(#board-lit)');
    pass(core, cut, `url(#${coreName(plan, i)}) blur(1px)`);
  });

  // Lo que la luz alcanza de la figura y del marco: cerca del letrero mucho, y a la cintura ya nada.
  const spill = sheet();
  pass(spill, letters, `blur(${UNIT * 0.15}px) saturate(1.6)`, 'source-over', 0.9);
  pass(spill, letters, `blur(${UNIT * 0.06}px) saturate(1.6)`, 'lighter', 0.5);
  pass(spill, figure, 'none', 'destination-in');

  const light = sheet();
  pass(light, letters, `blur(${UNIT * 0.085}px) saturate(1.5)`, 'source-over', 0.5);
  pass(light, spill, 'none', 'lighter', 0.85);
  pass(light, letters, `blur(${UNIT * 0.02}px) saturate(1.5)`, 'source-over', 0.95);
  pass(light, letters, 'saturate(1.25) brightness(1.25)');
  pass(light, core, 'none', 'source-over', 0.82);
  return { figure: figure.canvas, light: light.canvas };
}

export interface MenuArt { readonly boards: ReadonlyMap<BoardName, BoardArt>; readonly heading: HTMLCanvasElement | null }

/** Lee las imágenes que haya y prepara sus lienzos, una detrás de otra para no frenar la portada. */
export async function loadMenuArt(): Promise<MenuArt> {
  const plans: ReadonlyArray<readonly [BoardName, Plan]> = BOARD_NAMES.map((name) => [name, PLANS[name]]);
  const filters = tubeFilters(Object.values(PLANS));
  document.body.append(filters);
  const boards = new Map<BoardName, BoardArt>();
  for (const [name, plan] of plans) {
    const image = await find(plan.file);
    if (image) boards.set(name, compose(image, plan));
  }
  filters.remove();
  const title = await find(HEADING.file);
  if (!title) return { boards, heading: null };
  const [x0, y0, x1, y1] = HEADING.box, { width, margin } = HEADING, height = (width * (y1 - y0)) / (x1 - x0);
  const heading = sheet(width + margin * 2, Math.round(height) + margin * 2);
  heading.shadowColor = HEADING.glow;
  heading.shadowBlur = margin * 0.8;
  heading.drawImage(title, x0, y0, x1 - x0, y1 - y0, margin, margin, width, height);
  return { boards, heading: heading.canvas };
}
