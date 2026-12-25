/** Clase que lleva la página mientras se juega con los dedos. La pone el juego (game.ts); la miran las pantallas y las hojas de estilo. */
const MARK = 'touch';

export function markTouch(on: boolean): void { document.documentElement.classList.toggle(MARK, on); }
export const byTouch = (): boolean => document.documentElement.classList.contains(MARK);

/** Pantalla baja, de teléfono tumbado: las pantallas se colocan de otra manera (small.css, que usa la misma medida). */
const LOW = globalThis.matchMedia?.('(max-height: 540px)');
export const isSmall = (): boolean => LOW?.matches ?? false;

/**
 * Deja a la vista un elemento de una lista que se desplaza. Solo mueve su lista: nunca la pantalla entera.
 * @param spare píxeles que se dejan ver también por delante y por detrás; @param list la que se desplaza, si no es la que lo contiene
 */
export function reveal(element: HTMLElement, spare = 0, list = element.parentElement): void {
  if (!list || !/auto|scroll/.test(getComputedStyle(list).overflowY)) return;
  const own = element.getBoundingClientRect(), box = list.getBoundingClientRect();
  if (own.top - spare < box.top) list.scrollTop -= box.top - own.top + spare;
  else if (own.bottom + spare > box.bottom) list.scrollTop += own.bottom + spare - box.bottom;
}

/** Qué hacer al señalar algo y al elegirlo. */
export interface Pointing {
  /** Es lo que ya está señalado. */
  readonly pointed: () => boolean;
  readonly point: () => void;
  readonly choose: () => void;
}

/**
 * Señalar y elegir. El ratón señala al pasar por encima y elige al pulsar. Con el dedo no hay «por encima»: el primer toque
 * señala, para ver de qué se trata, y otro toque en lo mismo lo elige.
 */
export function pointAt(element: HTMLElement, { pointed, point, choose }: Pointing): void {
  let finger = false;
  element.addEventListener('pointerdown', ({ pointerType }) => { finger = pointerType === 'touch'; });
  // El dedo también «pasa» al desplazar la lista: no cuenta.
  element.addEventListener('pointermove', ({ pointerType }) => { if (pointerType !== 'touch') point(); });
  element.addEventListener('click', () => {
    if (finger && !pointed()) point();
    else {
      point();
      choose();
    }
  });
}
