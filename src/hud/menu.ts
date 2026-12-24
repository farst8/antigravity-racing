import type { Buttons } from '../input/inputManager';
import { clamp } from '../math/vec3';

/** Fila de un menú: una opción que cambia a izquierda y derecha, o un botón. */
export interface MenuRow {
  readonly label: string;
  /** Texto actual de la opción. */
  readonly value?: () => string;
  /** Aclaración en pequeño, debajo del nombre. */
  readonly note?: () => string;
  /** Si existe, se dibuja como una barra de 0 a 1; con `value`, lleva además el texto al lado. */
  readonly level?: () => number;
  /** Lo que hay en cada extremo de la barra. */
  readonly ends?: readonly [string, string];
  /** Muestra de color junto al texto, como fondo CSS. */
  readonly chip?: () => string;
  readonly change?: (direction: number) => void;
  readonly accept?: () => void;
  /** Al señalarla se ve algo de ella en la pantalla: con el dedo, el primer toque solo la señala. */
  readonly preview?: boolean;
  /** La opción no pinta nada ahora mismo: la fila no se ve y se salta. */
  readonly hidden?: () => boolean;
}

/** Lista de opciones manejable con teclado, mando y ratón. */
export class Menu {
  readonly element = document.createElement('div');
  private index = 0;
  private readonly rows: ReadonlyArray<{ readonly row: MenuRow; readonly element: HTMLElement; readonly value: HTMLElement | null; readonly amount: HTMLElement | null; readonly chip: HTMLElement | null; readonly note: HTMLElement | null }>;

  /** @param primary qué hace aceptar en una fila sin acción propia; @param onSound aviso para el sonido de menú */
  constructor(rows: readonly MenuRow[], private readonly onSound: (sound: 'move' | 'accept') => void, private readonly primary?: () => void) {
    this.element.className = 'menu';
    this.rows = rows.map((row, i) => {
      const element: HTMLElement = document.createElement(row.change ? 'div' : 'button');
      element.className = `row ${row.change ? 'option' : 'action'}`;
      const label = Object.assign(document.createElement('span'), { className: 'label', textContent: row.label });
      element.append(label);
      let value: HTMLElement | null = null, amount: HTMLElement | null = null, chip: HTMLElement | null = null, note: HTMLElement | null = null;
      if (row.note) label.append(note = document.createElement('small'));
      if (row.change) {
        value = Object.assign(document.createElement('span'), { className: row.level ? 'value gauge' : 'value' });
        element.append(this.arrow('‹', `${row.label}: previous`, i, -1), value, this.arrow('›', `${row.label}: next`, i, 1));
        this.slide(value, row, i);
        if (row.level && row.value) {
          amount = Object.assign(document.createElement('span'), { className: 'amount' });
          element.append(amount);
        }
        if (row.ends) {
          element.classList.add('ended');
          element.append(...row.ends.map((text) => Object.assign(document.createElement('small'), { textContent: text })));
        }
        if (row.chip) {
          chip = Object.assign(document.createElement('i'), { className: 'chip' });
          value.before(chip);
        }
      } else {
        // El dedo también «pasa» por las filas al desplazar la lista: solo señala el ratón. Con él, lo que tiene algo que enseñar se señala tocándolo.
        let finger = false;
        element.addEventListener('pointerdown', ({ pointerType }) => { finger = pointerType === 'touch'; });
        element.addEventListener('click', () => {
          const known = this.index === i;
          this.select(i);
          if (known || !finger || !row.preview) this.activate();
        });
      }
      element.addEventListener('pointermove', ({ pointerType }) => { if (pointerType !== 'touch') this.select(i); });
      this.element.append(element);
      return { row, element, value, amount, chip, note };
    });
    this.refresh();
  }

  /** Deja elegida una fila; sin decir cuál, la primera que se vea. */
  reset(index = Math.max(0, this.rows.findIndex(({ row }) => !row.hidden?.()))): void {
    this.index = index;
    this.refresh();
  }

  /** La fila elegida, contando también las que no se ven. */
  get focus(): number { return this.index; }

  handle(input: Buttons): void {
    const vertical = Number(input.wasPressed('menuDown')) - Number(input.wasPressed('menuUp'));
    if (vertical !== 0) {
      const { length } = this.rows;
      for (let k = 1; k <= length; k++) {
        const i = (this.index + vertical * k + length * k) % length;
        if (!this.unseen(i)) {
          this.select(i);
          break;
        }
      }
    }
    const horizontal = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    if (horizontal !== 0) this.adjust(this.index, horizontal);
    if (input.wasPressed('accept')) this.activate();
  }

  private unseen(i: number): boolean { return this.rows[i]?.row.hidden?.() ?? false; }

  /** Lo que se acaba de cambiar puede haber escondido la fila elegida: se pasa a la de encima o, si no hay, a la de debajo. */
  private settle(): void {
    if (!this.unseen(this.index)) return;
    const seen = this.rows.map((_, i) => i).filter((i) => !this.unseen(i));
    this.index = seen.filter((i) => i < this.index).pop() ?? seen[0] ?? this.index;
  }

  refresh(): void {
    this.settle();
    this.rows.forEach(({ row, element, value, amount, chip, note }, i) => {
      element.classList.toggle('focused', i === this.index);
      element.hidden = row.hidden?.() ?? false;
      if (element.hidden) return;
      if (note) note.textContent = row.note?.() ?? '';
      if (!value) return;
      if (row.level) value.style.setProperty('--level', row.level().toFixed(3));
      else value.textContent = row.value?.() ?? '';
      if (amount) amount.textContent = row.value?.() ?? '';
      if (chip) chip.style.background = row.chip?.() ?? '';
    });
  }

  private select(i: number): void {
    if (i === this.index) return;
    this.index = i;
    this.onSound('move');
    this.refresh();
    this.rows[i].element.scrollIntoView({ block: 'nearest' });
  }

  private adjust(i: number, direction: number): void {
    const { change } = this.rows[i].row;
    if (!change) return;
    change(direction);
    this.onSound('move');
    this.refresh();
  }

  private activate(): void {
    const action = this.rows[this.index].row.accept ?? this.primary;
    if (!action) return;
    this.onSound('accept');
    action();
  }

  /** Lo que hay entre las dos flechas también vale: una barra se lleva a donde se toque, y un texto pasa al siguiente. */
  private slide(value: HTMLElement, row: MenuRow, i: number): void {
    const { level } = row;
    if (!level) {
      value.addEventListener('click', () => { this.select(i); this.adjust(i, 1); });
      return;
    }
    const drag = ({ clientX }: PointerEvent): void => {
      const { left, width } = value.getBoundingClientRect(), wanted = Math.round(clamp((clientX - left) / width, 0, 1) * 10);
      this.select(i);
      for (let k = 0; k < 10; k++) {
        const now = Math.round(level() * 10);
        if (now === wanted) break;
        this.adjust(i, Math.sign(wanted - now));
      }
    };
    value.addEventListener('pointerdown', (event) => { value.setPointerCapture(event.pointerId); drag(event); });
    value.addEventListener('pointermove', (event) => { if (value.hasPointerCapture(event.pointerId)) drag(event); });
  }

  private arrow(text: string, name: string, i: number, direction: number): HTMLElement {
    const button = Object.assign(document.createElement('button'), { className: 'arrow', textContent: text, ariaLabel: name });
    button.tabIndex = -1;
    button.addEventListener('click', () => { this.select(i); this.adjust(i, direction); });
    return button;
  }
}
