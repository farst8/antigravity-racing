/** Lo que mide el teléfono en un instante: aceleración, en m/s², y giro, en grados por segundo. */
export interface Motion { readonly push: readonly [number, number, number]; readonly spin: readonly [number, number, number] }

/** Lo que tiene que pesar un golpecito para contar, en m/s²: suave, medio y firme. Quieto en la mano, un teléfono da unas décimas. */
export const KNOCK_LIMITS: readonly number[] = [1.3, 2.2, 3.6];
/** Un golpe fuera del centro también tuerce el teléfono: lo que vale cada grado por segundo. */
const SPIN_WORTH = 0.03;
/** Con el teléfono en danza (en un coche, o dando manotazos al jugar) hace falta destacar esto sobre lo que ya se mueve. */
const ABOVE_NOISE = 3;
/** Lo que tarda en acostumbrarse al movimiento, en medidas: algo menos de medio segundo. */
const NOISE_MEMORY = 25;
/** Tras un golpe el teléfono rebota: hasta pasado esto, en ms, no cuenta otro. */
const REST = 320;
/**
 * Apoyar o levantar un dedo de los mandos también sacude el teléfono, y no es un golpe. Como no se sabe qué aviso llega antes, si el del
 * dedo o el de la sacudida, el golpe espera un momento por si aparece un dedo, y un dedo tapa lo que venga detrás. En ms.
 */
const WAIT = 45;
const FINGER_BEFORE = 70;
const FINGER_AFTER = 90;
/** Lo que tarda en apagarse la vibración del propio teléfono. */
const BUZZ_TAIL = 130;
/** Sin medidas durante esto, en ms, se empieza de nuevo: las anteriores ya no dicen nada. */
const GAP = 120;

/**
 * Distingue un golpecito con el dedo de todo lo demás que mueve un teléfono. Un golpe dura una o dos medidas; inclinarlo o agitarlo,
 * muchas: por eso no se mira cuánto acelera, sino cuánto se sale cada medida de la línea que llevaban las otras dos (la segunda diferencia).
 */
export class KnockDetector {
  /** Lo que tiene que pesar; infinito, no se escucha. */
  limit = Infinity;
  /** El golpe más fuerte de hace un momento, para enseñarlo en las opciones. */
  peak = 0;
  /** Cuándo contó el último. */
  felt = -Infinity;
  private older: Motion | null = null;
  private last: Motion | null = null;
  private lastAt = -Infinity;
  private noise = 0;
  private deafUntil = -Infinity;
  /** Un golpe que espera, por si era un dedo en la pantalla. */
  private waiting = NaN;

  /** Una medida del teléfono. @param at hora, en ms; la misma cuenta que en los demás métodos */
  feed(motion: Motion, at: number): void {
    if (this.limit === Infinity) return;
    if (at - this.lastAt > GAP) {
      this.older = this.last = null;
      // Recién llegado no se sabe cuánto se mueve: se empieza desconfiando.
      this.noise = this.limit;
    }
    const { older, last } = this;
    this.older = last;
    this.last = motion;
    this.lastAt = at;
    if (!older || !last) return;
    const force = bend(older.push, last.push, motion.push) + SPIN_WORTH * bend(older.spin, last.spin, motion.spin);
    this.peak = at < this.deafUntil ? 0 : Math.max(force, this.peak * 0.97);
    const least = Math.max(this.limit, ABOVE_NOISE * this.noise);
    this.noise += (Math.min(force, this.limit) - this.noise) / NOISE_MEMORY;
    if (force >= least && at >= this.deafUntil && at - this.felt > REST && Number.isNaN(this.waiting)) this.waiting = at;
  }

  /** Un dedo se ha apoyado en un mando de la pantalla, o se ha levantado de él. */
  touched(at: number): void {
    if (at - this.waiting < FINGER_BEFORE) this.waiting = NaN;
    this.peak = 0;
    this.deafUntil = Math.max(this.deafUntil, at + FINGER_AFTER);
  }

  /** El teléfono va a vibrar durante estos milisegundos. */
  buzzing(ms: number, at: number): void { this.deafUntil = Math.max(this.deafUntil, at + ms + BUZZ_TAIL); }

  /** @returns si acaba de confirmarse un golpe; cada uno se dice una sola vez */
  take(at: number): boolean {
    if (!(at - this.waiting >= WAIT)) return false;
    this.felt = this.waiting;
    this.waiting = NaN;
    return true;
  }
}

/** Cuánto se sale la medida de en medio de la recta que une las otras dos. */
function bend(a: Motion['push'], b: Motion['push'], c: Motion['push']): number {
  return Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1], a[2] - 2 * b[2] + c[2]) / 2;
}

type Asking = { readonly requestPermission?: () => Promise<PermissionState> };
/** Hay navegadores en los que el sensor de movimiento se pide: Safari, que se lo pregunta al jugador, y Chrome desde la 151, que por ahora dice que sí él solo. */
export const asksForMotion = (): boolean => typeof DeviceMotionEvent !== 'undefined' && typeof (DeviceMotionEvent as Asking).requestPermission === 'function';

/** Cómo está el sensor: sin usar, esperando noticias, pendiente de permiso, negado, sin nada que dar en este navegador, o midiendo. */
export type SensorState = 'off' | 'waiting' | 'asking' | 'denied' | 'missing' | 'ready';
/** Lo que se espera la primera medida antes de dar el sensor por perdido, en ms. */
const PATIENCE = 1500;

/** El sensor de movimiento del teléfono, que solo se enciende si hace falta. Lo que mide se lo pasa al que busca los golpes. */
export class MotionSensor {
  private since = NaN;
  private alive = false;
  private refused = false;
  private asked = false;
  private readonly listen = (event: DeviceMotionEvent): void => {
    const push = event.accelerationIncludingGravity ?? event.acceleration, spin = event.rotationRate;
    // Los navegadores que lo tapan (Brave) avisan igual, pero sin números.
    if (typeof push?.x !== 'number') return;
    this.alive = true;
    this.detector.feed({ push: [push.x, push.y ?? 0, push.z ?? 0], spin: [spin?.alpha ?? 0, spin?.beta ?? 0, spin?.gamma ?? 0] }, performance.now());
  };

  constructor(private readonly target: Window, private readonly detector: KnockDetector) {
    // El permiso solo se puede pedir mientras se atiende un toque.
    target.addEventListener('click', () => { if (this.state === 'asking' && !this.asked) this.ask(); });
  }

  /** Lo enciende o lo apaga. */
  use(on: boolean): void {
    if (on === !Number.isNaN(this.since)) return;
    this.since = on ? performance.now() : NaN;
    this.alive = false;
    if (on) this.target.addEventListener('devicemotion', this.listen);
    else this.target.removeEventListener('devicemotion', this.listen);
  }

  get state(): SensorState {
    if (Number.isNaN(this.since)) return 'off';
    if (this.alive) return 'ready';
    if (this.refused) return 'denied';
    if (asksForMotion() && !this.asked) return 'asking';
    return performance.now() - this.since < PATIENCE ? 'waiting' : 'missing';
  }

  private ask(): void {
    this.asked = true;
    this.since = performance.now();
    void (DeviceMotionEvent as Asking).requestPermission?.()
      .then((answer) => {
        this.refused = answer !== 'granted';
        if (!Number.isNaN(this.since)) this.since = performance.now();
      })
      // Sin un toque de por medio el navegador se niega sin preguntar: se vuelve a probar en el siguiente.
      .catch(() => { this.asked = false; });
  }
}
