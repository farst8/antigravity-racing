import type { Buttons } from '../input/inputManager';
import { byTouch } from './touchMode';
import { typeBox } from './typeBox';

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

  /** Un paso del mando: solo puede darlo por bueno o dejarlo como estaba. */
  step(input: Buttons): void {
    if (input.wasPressed('accept')) this.finish();
    else if (input.wasPressed('cancel')) this.close();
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
