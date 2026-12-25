import { CODE_LENGTH, SYMBOLS, cleanCode, isCode } from '../generator/courseCode';
import type { Buttons } from '../input/inputManager';
import { byTouch } from './touchMode';
import { typeBox } from './typeBox';

/** Qué códigos se escriben: cuántas letras tienen y cómo se limpia lo que se teclea o se pega. */
export interface CodeShape { readonly length: number; readonly clean: (text: string) => string; readonly whole: (text: string) => boolean }
const COURSE_CODE: CodeShape = { length: CODE_LENGTH, clean: cleanCode, whole: isCode };

export interface CodeEntryActions {
  /** Está entero. */
  readonly done: (code: string) => void;
  readonly cancel: () => void;
  /** Están todas las letras, pero no es ninguno. */
  readonly wrong?: () => void;
  readonly sound: (sound: 'move' | 'accept') => void;
}

/**
 * Un código, letra a letra: el de una pista, si no se dice otra cosa. Se escribe con el teclado o pegándolo, y con el mando se cambia cada letra. Mientras se edita,
 * el teclado es solo suyo: las letras no llegan a los menús ni a los atajos.
 */
export class CodeEntry {
  readonly element = document.createElement('div');
  private readonly slots: readonly HTMLElement[];
  private letters: string[] = [];
  /** Letra que se está cambiando; -1 si no se edita. */
  private at = -1;
  /** Aún no se ha tocado nada: la primera letra que se escriba borra las que hay. */
  private fresh = false;

  constructor(private readonly actions: CodeEntryActions, private readonly shape = COURSE_CODE) {
    this.element.className = 'code';
    this.slots = Array.from({ length: shape.length }, () => document.createElement('b'));
    this.element.append(...this.slots);
    window.addEventListener('keydown', (event) => this.type(event), { capture: true });
    window.addEventListener('paste', (event) => {
      if (this.at < 0) return;
      const code = shape.clean(event.clipboardData?.getData('text') ?? '');
      if (!shape.whole(code)) return;
      event.preventDefault();
      this.letters = [...code];
      this.finish();
    });
  }

  get editing(): boolean { return this.at >= 0; }

  /** Enseña un código, sin editarlo. */
  show(code: string): void {
    this.letters = [...code];
    this.at = -1;
    this.refresh();
  }

  /** Con el dedo hay que abrirlo en el mismo instante en que se toca algo: si no, no sale el teclado del teléfono. */
  open(): void {
    if (byTouch()) {
      const { shape: { clean, whole, length }, actions } = this;
      typeBox({
        title: `${length} letters and numbers`, value: '', code: true, clean: (text) => clean(text).slice(0, length), valid: whole, cancel: actions.cancel,
        done: (code) => { this.letters = [...code]; this.finish(); },
      });
      return;
    }
    this.at = 0;
    this.fresh = true;
    this.refresh();
  }

  /** Un paso del mando. Las teclas las recoge `type`. */
  step(input: Buttons): void {
    const up = Number(input.wasPressed('menuUp')) - Number(input.wasPressed('menuDown')), across = Number(input.wasPressed('menuRight')) - Number(input.wasPressed('menuLeft'));
    if (input.wasPressed('cancel')) this.leave();
    else if (input.wasPressed('accept')) this.finish();
    else if (up !== 0) this.turn(up);
    else if (across !== 0) this.move(across);
  }

  private type(event: KeyboardEvent): void {
    if (this.at < 0 || event.ctrlKey || event.metaKey || event.altKey || /^F\d+$/.test(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { key } = event, letter = key.length === 1 ? this.shape.clean(key) : '';
    if (letter) this.write(letter);
    else if (key === 'Escape') this.leave();
    else if (key === 'Enter') this.finish();
    else if (key === 'Backspace') this.erase();
    else if (key === 'ArrowLeft') this.move(-1);
    else if (key === 'ArrowRight') this.move(1);
    else if (key === 'ArrowUp') this.turn(1);
    else if (key === 'ArrowDown') this.turn(-1);
  }

  private write(letter: string): void {
    if (this.fresh) this.letters = [];
    this.fresh = false;
    this.letters[this.at] = letter;
    this.actions.sound('move');
    const { shape: { length, whole } } = this;
    // Con la última puesta ya no hay nada que confirmar.
    if (whole(this.text) && this.at === length - 1) {
      this.finish();
      return;
    }
    if (this.at === length - 1) this.actions.wrong?.();
    this.at = Math.min(length - 1, this.at + 1);
    this.refresh();
  }

  private erase(): void {
    if (this.fresh) this.letters = [];
    this.fresh = false;
    if (!this.letters[this.at] && this.at > 0) this.at--;
    this.letters[this.at] = '';
    this.actions.sound('move');
    this.refresh();
  }

  private move(direction: number): void {
    this.fresh = false;
    this.at = (this.at + direction + this.shape.length) % this.shape.length;
    this.actions.sound('move');
    this.refresh();
  }

  private turn(direction: number): void {
    this.fresh = false;
    const now = SYMBOLS.indexOf(this.letters[this.at] || (direction > 0 ? SYMBOLS[SYMBOLS.length - 1] : SYMBOLS[1]));
    this.letters[this.at] = SYMBOLS[(now + direction + SYMBOLS.length) % SYMBOLS.length];
    this.actions.sound('move');
    this.refresh();
  }

  private get text(): string { return Array.from({ length: this.shape.length }, (_, i) => this.letters[i] ?? '').join(''); }

  private finish(): void {
    const { text } = this;
    if (!this.shape.whole(text)) {
      if (text.length === this.shape.length) this.actions.wrong?.();
      return;
    }
    this.at = -1;
    this.refresh();
    this.actions.sound('accept');
    this.actions.done(text);
  }

  private leave(): void {
    this.at = -1;
    this.actions.sound('move');
    this.actions.cancel();
  }

  private refresh(): void {
    this.element.classList.toggle('editing', this.editing);
    this.slots.forEach((slot, i) => {
      slot.textContent = this.letters[i] || '·';
      slot.classList.toggle('lit', i === this.at);
    });
  }
}
