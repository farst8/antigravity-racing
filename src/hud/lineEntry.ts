import type { Buttons } from '../input/inputManager';
import { byTouch } from './touchMode';
import { typeBox } from './typeBox';

/** Letras que se pasan con el mando. */
const WHEEL = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.';

export interface LineEntryActions {
  /** Qué es lo que se escribe. */
  readonly title: string;
  /** Deja solo lo que vale de lo que se escribe. */
  readonly clean: (text: string) => string;
  readonly done: (text: string) => void;
  /** Dejarlo en blanco también vale. */
  readonly blank?: boolean;
  /** Se ha escrito o borrado algo, o se ha dejado de escribir. */
  readonly changed: () => void;
}

/** Un texto corto que se escribe con el teclado, letra a letra. Mientras dura, el teclado es solo suyo: las letras no llegan a los menús ni a los atajos. */
export class LineEntry {
  private text: string | null = null;

  constructor(private readonly actions: LineEntryActions) { window.addEventListener('keydown', (event) => this.type(event), { capture: true }); }

  get editing(): boolean { return this.text !== null; }
  /** Lo escrito hasta ahora, con el cursor detrás. */
  get shown(): string { return `${this.text ?? ''}▏`; }

  /** Con el dedo hay que abrirlo en el mismo instante en que se toca algo: si no, no sale el teclado del teléfono. */
  open(text: string): void {
    if (byTouch()) {
      const { actions: { title, clean, blank, done } } = this;
      typeBox({ title, value: text, clean, valid: (line) => blank === true || line !== '', done, cancel: () => undefined });
      return;
    }
    this.text = text;
    this.actions.changed();
  }

  /** Un paso del mando: arriba y abajo cambian la última letra, a la derecha se añade otra y a la izquierda se borra. Las teclas las recoge `type`. */
  step(input: Buttons): void {
    const { text } = this, up = Number(input.wasPressed('menuUp')) - Number(input.wasPressed('menuDown'));
    if (input.wasPressed('accept')) this.finish();
    else if (input.wasPressed('cancel')) this.close();
    else if (text === null) return;
    else if (up !== 0) this.write(this.turned(text, up));
    else if (input.wasPressed('menuRight')) this.write(this.turned(`${text} `, 1));
    else if (input.wasPressed('menuLeft')) this.write(text.slice(0, -1));
  }

  private write(text: string): void {
    this.text = text;
    this.actions.changed();
  }

  /** El texto con su última letra cambiada por la siguiente que valga: mayúscula al empezar una palabra, y minúscula dentro de ella. */
  private turned(text: string, direction: number): string {
    const start = text.slice(0, -1), last = text.slice(-1).toUpperCase(), { length } = WHEEL, from = Math.max(0, WHEEL.indexOf(last === '' ? ' ' : last)), big = start === '' || start.endsWith(' ');
    for (let k = 1; k <= length; k++) {
      const letter = WHEEL[(from + direction * k + length * k) % length], next = start + (big ? letter : letter.toLowerCase());
      if (this.actions.clean(next) === next) return next;
    }
    return text;
  }

  close(): void {
    this.text = null;
    this.actions.changed();
  }

  private finish(): void {
    const { text } = this;
    this.close();
    if (text?.trim() || (text !== null && this.actions.blank)) this.actions.done(text.trim());
  }

  private type(event: KeyboardEvent): void {
    if (this.text === null || event.ctrlKey || event.metaKey || /^F\d+$/.test(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { key } = event;
    if (key === 'Enter') this.finish();
    else if (key === 'Escape') this.close();
    else {
      if (key === 'Backspace') this.text = this.text.slice(0, -1);
      else if (key.length === 1) this.text = this.actions.clean(this.text + key);
      this.actions.changed();
    }
  }
}
