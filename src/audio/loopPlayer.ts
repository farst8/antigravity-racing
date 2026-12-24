import { clamp } from '../math/vec3';

/**
 * Tema que se repite sin que se note. Los bucles se han medido sobre las grabaciones: cada tema se repite a los `period`
 * segundos, y se corta en `loopEnd`, antes del fundido final. Los tiempos van en segundos.
 */
export interface LoopTheme { readonly file: string; readonly from: number; readonly loopEnd: number; readonly period: number }

/** Antelación con la que arranca en silencio la siguiente repetición, para llegar alineada. */
const LEAD = 2;
/** La segunda copia no se carga hasta que falta esto para el relevo: la mayoría de los temas nunca llega. */
const FETCH = 20;
const CROSSFADE = 0.1;
const RETRY_MS = 500;

/** Lo que se pide cuando se sabe que no hay archivo: falla en el acto, como si no se encontrara, y sin salir a la red. */
const NOTHING = 'data:,';

/** @param url nada, si no lo hay */
export const load = (url: string | null): HTMLAudioElement => {
  const element = new Audio();
  element.preload = 'auto';
  element.src = url ?? NOTHING;
  return element;
};

export const begin = (element: HTMLAudioElement): void => { void element.play().catch(() => undefined); };

export const seek = (element: HTMLAudioElement, time: number): void => {
  element.playbackRate = 1;
  element.currentTime = time;
};

/** Un iPhone no deja que una página cambie el volumen de un archivo: ahí, al menos, a cero se calla. */
export const setLoudness = (element: HTMLAudioElement, volume: number): void => {
  element.volume = volume;
  const deaf = Math.abs(element.volume - volume) > 0.01, muted = deaf && volume < 0.02;
  if (element.muted !== muted) element.muted = muted;
};

/** Insiste con calma en que suene un archivo: el navegador no lo deja hasta la primera tecla o clic. */
export class Persistence {
  private next = 0;

  /** El próximo intento, sin esperar. */
  reset(): void { this.next = 0; }

  try(element: HTMLAudioElement): void {
    const now = performance.now();
    if (now < this.next) return;
    this.next = now + RETRY_MS;
    begin(element);
  }
}

/**
 * Dos copias del mismo tema se relevan en el punto de bucle. La entrante arranca muda y ajusta su velocidad hasta
 * coincidir con la saliente; después se cruzan los volúmenes.
 */
export class LoopPlayer {
  private readonly copies: HTMLAudioElement[];
  private readonly persistence = new Persistence();
  private current = 0;
  private handingOver = false;
  /** No se ha encontrado el archivo. */
  missing = false;

  constructor(private readonly theme: LoopTheme, private readonly url: string | null) {
    this.copies = [load(url)];
    this.copies[0].addEventListener('error', () => { this.missing = true; });
  }

  /** Segundos que lleva sonando desde el principio, o 0 si el navegador aún no lo deja. */
  get heard(): number {
    const playing = this.copies[this.current];
    return playing.paused ? 0 : Math.max(0, playing.currentTime - this.theme.from);
  }

  rewind(): void {
    this.pause();
    this.current = 0;
    this.handingOver = false;
    seek(this.copies[0], this.theme.from);
    this.persistence.reset();
  }

  pause(): void { for (const element of this.copies) element.pause(); }

  /** Una llamada por fotograma. */
  update(volume: number): void {
    const { loopEnd, period } = this.theme, playing = this.copies[this.current];
    if (playing.paused) this.persistence.try(playing);
    const remaining = loopEnd - playing.currentTime;
    if (remaining < FETCH && this.copies.length < 2) this.copies.push(load(this.url));
    if (remaining > LEAD) {
      setLoudness(playing, volume);
      return;
    }
    const next = this.copies[1 - this.current];
    if (!this.handingOver) {
      this.handingOver = true;
      seek(next, playing.currentTime - period);
      setLoudness(next, 0);
      begin(next);
    }
    const drift = playing.currentTime - period - next.currentTime;
    if (remaining > CROSSFADE) {
      setLoudness(playing, volume);
      next.playbackRate = next.paused || next.seeking ? 1 : clamp(1 + drift * 2, 0.8, 1.25);
      return;
    }
    next.playbackRate = 1;
    const k = clamp(remaining / CROSSFADE, 0, 1);
    setLoudness(playing, volume * k);
    setLoudness(next, volume * (1 - k));
    if (k === 0 || playing.ended) {
      playing.pause();
      this.current = 1 - this.current;
      this.handingOver = false;
    }
  }
}
