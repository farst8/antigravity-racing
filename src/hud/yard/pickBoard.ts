import type { Buttons } from '../../input/inputManager';
import type { Blueprint } from '../../shipyard/blueprint';
import type { Shot } from '../../rendering/showroom';
import { writeDesign } from '../../shipyard/blueprint';
import { pointAt, reveal } from '../touchMode';

/** Una de las cosas que se pueden elegir en una línea. */
export interface Choice {
  readonly label: string;
  /** Lo que cuesta o lo que pesa, en pequeño. */
  readonly detail?: string;
  /** Muestra de color, como fondo CSS: se ve en vez del nombre. */
  readonly swatch?: string;
  /** No hay con qué pagarla. */
  readonly barred?: boolean;
}

interface Line {
  readonly label: string;
  readonly note?: () => string;
  /** No pinta nada ahora mismo: no se ve y se salta. */
  readonly hidden?: () => boolean;
}
interface Choosing extends Line {
  readonly choices: () => readonly Choice[];
  /** La que está puesta; -1 si no es ninguna. */
  readonly value: () => number;
  readonly choose: (i: number) => void;
}
/** Rejilla de miniaturas: la nave, con cada una de las opciones. */
export interface Grid extends Choosing {
  readonly kind: 'grid';
  /** Cómo quedaría; nada si es otra cosa, que se dibuja con su signo. */
  readonly sample: (i: number) => Blueprint | null;
  readonly sign?: string;
  /** Desde dónde se ve. */
  readonly shot?: Shot;
  /** Su propio dibujo, en vez de la nave. */
  readonly picture?: (i: number) => HTMLCanvasElement;
  /** Se quitan y se ponen por separado: si está puesta. */
  readonly on?: (i: number) => boolean;
  /** Aceptar en una lleva a otro sitio: señalarla ya la elige. */
  readonly accept?: (i: number) => void;
  /** Señalar una solo la enseña, y aceptar la pone: así se puede pasar por encima de las demás. @param i la señalada; nada al irse de la rejilla o al volver a la puesta */
  readonly tryOn?: (i: number | null) => void;
}
/** Todas las opciones en fila. */
export interface Strip extends Choosing { readonly kind: 'strip' }
export interface Action extends Line { readonly kind: 'action'; readonly value?: () => string; readonly accept: () => void }
export type BoardLine = Grid | Strip | Action;

interface Cell { readonly element: HTMLButtonElement; readonly detail: HTMLElement; picture: Element | null; drawn: string }
interface View { readonly line: BoardLine; readonly element: HTMLElement; readonly note: HTMLElement; readonly value: HTMLElement; readonly cells: readonly Cell[] }

/** Columnas de una rejilla: con pocas cosas que enseñar, cada una se ve más grande. */
export const columnsFor = (count: number): number => (count > 12 ? 5 : 4);
/** Las filas cortas, de medidas y letras, tienen principio y fin; las de colores dan la vuelta. */
const WRAPS = 12;
/** Fotogramas sin que cambie nada antes de volver a dibujar las miniaturas. */
const CALM = 9;

/** ¿Señalar no es elegir? */
const isFree = (line: BoardLine): line is Grid => line.kind === 'grid' && Boolean(line.on ?? line.tryOn);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });

/** Lo que se maneja en el astillero: rejillas de miniaturas, filas de opciones a la vista y botones, unos debajo de otros. Con teclado, mando, ratón o el dedo. */
export class PickBoard {
  readonly element = make('div', 'picks');
  private views: readonly View[] = [];
  private at = 0;
  /** Casilla señalada en las rejillas en las que señalar no es elegir. */
  private cursor = 0;
  private calm = 0;

  constructor(private readonly sound: (sound: 'move' | 'accept') => void) { this.element.addEventListener('scroll', () => this.shade(), { passive: true }); }

  /** Pone otras líneas. @param at la que queda elegida */
  show(lines: readonly BoardLine[], at = 0): void {
    this.views = lines.map((line, i) => this.build(line, i));
    this.element.replaceChildren(...this.views.map(({ element }) => element));
    this.element.scrollTop = 0;
    this.at = at;
    this.home();
    this.calm = CALM;
    this.refresh();
  }

  /** Vuelve a señalar lo que está puesto. */
  home(): void {
    const line = this.views[this.at]?.line;
    this.cursor = line?.kind === 'grid' && line.tryOn ? Math.max(0, line.value()) : 0;
  }

  private build(line: BoardLine, i: number): View {
    const label = make('span', 'label', line.label), note = make('small', ''), value = make('b', 'value');
    if (line.kind === 'action') {
      const element = make('button', 'pick action');
      element.tabIndex = -1;
      label.append(note);
      element.append(label, value);
      element.addEventListener('pointermove', ({ pointerType }) => { if (pointerType !== 'touch') this.focus(i); });
      element.addEventListener('click', () => { this.focus(i); this.accept(); });
      return { line, element, note, value, cells: [] };
    }
    const element = make('section', `pick ${line.kind}`), holder = make('div', 'choices'), choices = line.choices();
    const cells = choices.map(({ label: name, swatch }, k): Cell => {
      const button = make('button', swatch ? 'swatch' : 'choice'), detail = make('small', '');
      button.tabIndex = -1;
      button.ariaLabel = `${line.label}: ${name}`;
      if (swatch) {
        button.style.background = swatch;
        button.title = name;
      } else button.append(make('span', '', name), detail);
      this.listen(button, line, i, k);
      holder.append(button);
      return { element: button, detail, picture: null, drawn: '' };
    });
    if (line.kind === 'grid') holder.style.setProperty('--columns', String(columnsFor(cells.length)));
    element.classList.toggle('tries', line.kind === 'grid' && line.tryOn !== undefined);
    if (line.kind === 'strip') {
      label.append(note);
      element.append(label);
    }
    element.append(holder);
    return { line, element, note, value, cells };
  }

  private listen(button: HTMLButtonElement, line: Grid | Strip, i: number, k: number): void {
    const { accept } = line as Partial<Grid>;
    if (accept) {
      pointAt(button, { pointed: () => this.at === i && line.value() === k, point: () => this.pick(i, k), choose: () => { this.pick(i, k); this.accept(); } });
      return;
    }
    button.addEventListener('click', () => {
      this.pick(i, k);
      // Con el ratón o con el dedo no hace falta aceptar: lo que se toca se pone.
      if (isFree(line) && (line.on || k !== line.value())) this.accept();
    });
  }

  handle(input: Buttons): void {
    const across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft')), down = Number(input.wasPressed('menuDown')) - Number(input.wasPressed('menuUp'));
    if (across !== 0) this.move(across);
    else if (down !== 0) this.climb(down);
    if (input.wasPressed('accept')) this.accept();
  }

  private unseen(i: number): boolean { return this.views[i].line.hidden?.() ?? false; }
  private placeIn(line: BoardLine): number { return line.kind === 'action' ? 0 : isFree(line) ? this.cursor : Math.max(0, line.value()); }

  private move(across: number): void {
    const { line, cells } = this.views[this.at], { length } = cells;
    if (line.kind === 'action') return;
    const next = this.placeIn(line) + across;
    if (line.kind === 'strip' && length < WRAPS && (next < 0 || next >= length)) return;
    this.pick(this.at, (next + length) % length);
  }

  private climb(down: number): void {
    const { line, cells } = this.views[this.at];
    if (line.kind === 'grid') {
      const columns = columnsFor(cells.length), now = this.placeIn(line), next = now + down * columns, last = cells.length - 1;
      if (next >= 0 && next <= last) return this.pick(this.at, next);
      // La última fila puede no estar entera: se baja a la última que haya.
      if (down > 0 && Math.floor(now / columns) < Math.floor(last / columns)) return this.pick(this.at, last);
    }
    this.pass(down);
  }

  /** A la línea de abajo (1) o a la de arriba (-1) de las que se ven. */
  private pass(down: number): void {
    const { length } = this.views;
    for (let k = 1; k <= length; k++) {
      const i = (this.at + down * k + length * k) % length;
      if (this.unseen(i)) continue;
      this.focus(i);
      return;
    }
  }

  private focus(i: number): void {
    if (i === this.at) return;
    this.enter(i);
    this.sound('move');
    this.refresh();
    this.expose();
  }

  /** Pasa a otra línea. La rejilla de la que se sale enseña otra vez lo puesto, y en la que se entra es lo primero que se señala. */
  private enter(i: number): void {
    if (i === this.at) return;
    const { line } = this.views[this.at];
    if (line.kind === 'grid') line.tryOn?.(null);
    this.at = i;
    this.home();
  }

  /** Señala una de las opciones de una línea y, si señalar es elegir, la elige. */
  private pick(i: number, k: number): void {
    const { line } = this.views[i];
    if (line.kind === 'action') return;
    const same = i === this.at && k === this.placeIn(line);
    this.enter(i);
    if (isFree(line)) {
      this.cursor = k;
      if (!same) line.tryOn?.(k === line.value() ? null : k);
    } else if (k !== line.value()) line.choose(k);
    if (same) return;
    this.sound('move');
    this.refresh();
    this.expose();
  }

  private accept(): void {
    const { line } = this.views[this.at];
    if (line.kind === 'grid' && line.tryOn && this.cursor === line.value()) {
      // Ya está puesta: a lo siguiente, que son sus medidas.
      if (this.views.length > 1) this.pass(1);
      return;
    }
    this.sound('accept');
    if (line.kind === 'action') line.accept();
    else if (line.kind === 'grid') {
      if (isFree(line)) line.choose(this.cursor);
      line.accept?.(line.value());
    }
  }

  /** Lo señalado, a la vista, si la lista no cabe entera. */
  private expose(): void {
    const { element, line, cells } = this.views[this.at] ?? {};
    if (!element || !line) return;
    const row = line.kind === 'grid' ? cells?.[this.placeIn(line)]?.element : null, box = this.element.getBoundingClientRect(), own = (row ?? element).getBoundingClientRect();
    if (!row) reveal(element);
    else if (own.top < box.top) this.element.scrollTop -= box.top - own.top;
    else if (own.bottom > box.bottom) this.element.scrollTop += own.bottom - box.bottom;
  }

  /** Si la lista no cabe entera, se desvanece por donde sigue. */
  private shade(): void {
    const { scrollTop, scrollHeight, clientHeight, classList } = this.element;
    classList.toggle('above', scrollTop > 4);
    classList.toggle('below', scrollTop + clientHeight < scrollHeight - 4);
  }

  refresh(): void {
    if (this.views.length === 0) return;
    if (this.unseen(this.at)) this.at = Math.max(0, this.views.findIndex((_, i) => !this.unseen(i)));
    this.calm = 0;
    this.views.forEach(({ line, element, note, value, cells }, i) => {
      element.hidden = this.unseen(i);
      element.classList.toggle('focused', i === this.at);
      if (element.hidden) return;
      note.textContent = line.note?.() ?? '';
      if (line.kind === 'action') {
        value.textContent = line.value?.() ?? '';
        return;
      }
      const chosen = line.value(), choices = line.choices(), place = this.placeIn(line);
      cells.forEach(({ element: button, detail }, k) => {
        const { detail: text = '', barred = false } = choices[k];
        detail.textContent = text;
        button.classList.toggle('chosen', line.kind === 'grid' && line.on ? line.on(k) : k === chosen);
        button.classList.toggle('pointed', i === this.at && k === place);
        button.classList.toggle('barred', barred);
      });
    });
    this.shade();
  }

  /** Dibuja una de las miniaturas que falten o hayan cambiado, la señalada antes que ninguna. Una por fotograma, y con la mano quieta. */
  drawNext(portrait: (plan: Blueprint, shot: Shot | undefined) => HTMLCanvasElement): void {
    if (++this.calm < CALM) return;
    for (const { line, element, cells } of this.views) {
      if (line.kind !== 'grid' || element.hidden) continue;
      const first = this.placeIn(line), order = [first, ...cells.keys()];
      for (const k of order) {
        const cell = cells[k], plan = cell && !line.picture ? line.sample(k) : null;
        if (!cell) continue;
        const key = plan ? `${writeDesign(plan)} ${plan.name}` : 'sign';
        if (key === cell.drawn) continue;
        const picture = line.picture ? line.picture(k) : plan ? portrait(plan, line.shot) : make('i', 'sign', line.sign ?? '');
        if (cell.picture) cell.picture.replaceWith(picture);
        else cell.element.prepend(picture);
        cell.picture = picture;
        cell.drawn = key;
        if (plan) return;
      }
    }
  }
}
