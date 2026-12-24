/** Tiempo sin tocar nada, en ms, tras el que la pantalla vuelve a poder apagarse: una pausa larga o la partida abandonada. */
export const IDLE_LIMIT = 5 * 60_000;
/** Si el navegador lo niega, por ejemplo con la batería muy baja, espera antes de volver a pedirlo. */
const RETRY = 15_000;

/**
 * Mantiene la pantalla encendida mientras alguien juega (Screen Wake Lock API). El escritorio no cuenta el mando como
 * actividad, así que en plena carrera atenuaría la pantalla y suspendería el equipo.
 *
 * Al ocultar o cerrar la página el navegador retira el permiso por su cuenta; al volver se pide otra vez desde `update`.
 */
export class KeepAwake {
  private lock: WakeLockSentinel | null = null;
  private asking = false;
  private retryAt = 0;

  /** Una vez por fotograma: hora actual y hora de la última pulsación, en ms. */
  update(now: number, lastInput: number): void {
    const playing = now - lastInput < IDLE_LIMIT;
    if (playing && !this.lock && !this.asking && now >= this.retryAt) void this.ask(now);
    if (!playing && this.lock) {
      void this.lock.release();
      this.lock = null;
    }
  }

  private async ask(now: number): Promise<void> {
    this.asking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      this.lock = lock;
      lock.addEventListener('release', () => { if (this.lock === lock) this.lock = null; });
    } catch {
      // Sin la API o sin permiso, el equipo sigue con su ahorro de energía de siempre.
      this.retryAt = now + RETRY;
    } finally {
      this.asking = false;
    }
  }
}
