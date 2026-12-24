import type { TouchInput } from '../input/touch';
import './touch.css';

/** Un teléfono de pie que se tumba. */
const TURN = `<svg viewBox="0 0 120 120" aria-hidden="true"><g><rect x="38" y="14" width="44" height="92" rx="7" fill="none" stroke="currentColor" stroke-width="5"/><path d="M54 97h12" stroke="currentColor" stroke-width="5"/></g></svg>`;

/** Lo que en un mando hacen los botones B y A, para los menús en una pantalla táctil: volver, y seguir con lo señalado. Y el aviso de tumbar el teléfono. */
export class TouchBar {
  private readonly back = document.createElement('button');
  private readonly go = document.createElement('button');
  private shown = '';

  /** @param turns este navegador puede poner la pantalla tumbada por su cuenta, en cuanto se toca */
  constructor(container: HTMLElement, input: TouchInput, turns: boolean) {
    const turn = Object.assign(document.createElement('div'), { className: 'turn', innerHTML: `${TURN}<p>Turn your phone sideways${turns ? '<br>or tap the screen' : ''}</p>` });
    this.back.className = 'touchback';
    this.back.textContent = 'Back';
    this.go.className = 'touchgo';
    this.back.addEventListener('click', () => input.tap('cancel'));
    this.go.addEventListener('click', () => input.tap('accept'));
    this.back.hidden = this.go.hidden = true;
    container.append(this.back, this.go, turn);
  }

  /** Una llamada por fotograma. @param back si hay a dónde volver; @param go qué dice el botón de seguir, o nada si la pantalla ya tiene el suyo */
  update(back: boolean, go: string): void {
    const look = `${back} ${go}`;
    if (look === this.shown) return;
    this.shown = look;
    this.back.hidden = !back;
    this.go.hidden = go === '';
    this.go.textContent = go;
  }
}
