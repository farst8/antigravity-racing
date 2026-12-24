import { isHandheld } from '../input/touch';

/** Ya va sin las barras del navegador: abierto desde la pantalla de inicio del teléfono. */
const isInstalled = (): boolean => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** El bloqueo de la orientación, que TypeScript no trae porque no todos los navegadores lo tienen. */
type Lockable = ScreenOrientation & { lock?: (to: 'landscape') => Promise<void> };

/**
 * La pantalla entera de un teléfono. El navegador solo la da al tocar algo, y en Android deja además fijarla tumbada. Los iPhone no
 * la dan: allí hay que añadir el juego a la pantalla de inicio, y entonces se abre sin barras.
 */
export class PhoneScreen {
  /** @param wanted si ahora mismo conviene pedirla: ni la ha quitado el jugador ni está eligiendo un archivo */
  constructor(private readonly wanted: () => boolean) {
    window.addEventListener('click', () => { if (isHandheld() && this.wanted()) this.enter(); });
  }

  /** Este navegador la da. */
  get offered(): boolean { return document.fullscreenEnabled === true; }
  /** Y además sabe tumbarla. */
  get turns(): boolean { return this.offered && typeof (screen.orientation as Lockable | undefined)?.lock === 'function'; }
  /** Se puede ganar sitio añadiendo el juego a la pantalla de inicio. */
  get installable(): boolean { return !this.offered && !isInstalled(); }

  private enter(): void {
    if (!this.offered || document.fullscreenElement || isInstalled()) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      .then(() => (screen.orientation as Lockable).lock?.('landscape'))
      // Sin permiso, o sin saber girarla, se sigue con lo que haya.
      .catch(() => undefined);
  }

  leave(): void { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); }
}
