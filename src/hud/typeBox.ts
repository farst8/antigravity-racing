import './touch.css';

/** Lo que se va a escribir y qué se hace con ello. */
export interface Typing {
  readonly title: string;
  readonly value: string;
  /** Son letras y números sueltos, como en un código: en mayúsculas y sin corrector. */
  readonly code?: boolean;
  /** Deja solo lo que vale de lo que se escribe. */
  readonly clean: (text: string) => string;
  /** Si lo escrito ya se puede dar por bueno. */
  readonly valid: (text: string) => boolean;
  readonly done: (text: string) => void;
  readonly cancel: () => void;
}

/**
 * Una casilla de las del navegador, para escribir con el teclado del teléfono: es lo único que lo hace salir. Va arriba del todo,
 * porque tumbado el teclado ocupa más de media pantalla. Hay que abrirla en el mismo instante en que se toca algo.
 */
export function typeBox({ title, value, code = false, clean, valid, done, cancel }: Typing): void {
  const veil = Object.assign(document.createElement('div'), { className: 'typebox' }), form = document.createElement('form'), id = 'typebox-line';
  const label = Object.assign(document.createElement('label'), { textContent: title, htmlFor: id });
  const line = Object.assign(document.createElement('input'), { id, type: 'text', value, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
  const accept = Object.assign(document.createElement('button'), { type: 'submit', textContent: 'OK' }), leave = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cancel' });
  line.setAttribute('autocapitalize', code ? 'characters' : 'words');
  line.setAttribute('autocorrect', 'off');
  const check = (): void => { accept.disabled = !valid(clean(line.value).trim()); };
  const close = (): void => { veil.remove(); };
  form.append(label, line, accept, leave);
  veil.append(form);
  // Las letras son de la casilla: que no lleguen a los atajos ni a los menús.
  for (const type of ['keydown', 'keyup', 'paste'] as const) veil.addEventListener(type, (event) => event.stopPropagation());
  line.addEventListener('keydown', (event) => { if (event.key === 'Escape') { close(); cancel(); } });
  line.addEventListener('input', () => {
    // Mientras el teclado está componiendo una palabra no se le puede cambiar lo escrito.
    check();
    const neat = clean(line.value);
    if (code && neat !== line.value) line.value = neat;
  });
  leave.addEventListener('click', () => { close(); cancel(); });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = clean(line.value).trim();
    if (!valid(text)) return;
    close();
    done(text);
  });
  check();
  document.body.append(veil);
  line.focus();
  line.select();
}
