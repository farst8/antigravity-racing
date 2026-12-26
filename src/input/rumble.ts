import { clamp } from '../math/vec3';

/** Los dos motores de un mando: uno pesado, de golpes sordos, y otro ligero, de zumbido fino. De 0 a 1. */
export interface Shake { strong: number; weak: number }
interface Pulse extends Shake { left: number; readonly steps: number }

/** Cada orden dura algo más que lo que tarda la siguiente: sin huecos, y si el juego se para, el mando calla solo. */
const REFRESH_STEPS = 6;
const HOLD_MS = 170;
/** Un golpe no espera su turno: se manda en cuanto sube esto respecto a lo que ya suena. */
const JUMP = 0.1;
/** Por debajo no se nota y por encima el motor necesita un mínimo para arrancar. */
const SILENCE = 0.02;
const START = 0.05;
/** Parte de un golpe que va a toda su fuerza; el resto se apaga poco a poco. */
const PULSE_HOLD = 0.45;
const STEP_MS = 1000 / 60;

/** Un golpe más flojo que esto no se nota en un teléfono; y lo que dura el zumbido del más flojo y del más fuerte, en ms. */
const KNOCK = 0.28;
const KNOCK_MS = [14, 90] as const;

/** Si este navegador sabe hacer vibrar el propio teléfono. Los iPhone no dejan. */
export const canBuzz = (): boolean => typeof navigator !== 'undefined' && 'vibrate' in navigator;
/** Si este navegador sabe hacer vibrar un mando. Firefox, por ahora, no. */
export const canRumble = (): boolean => typeof Gamepad !== 'undefined' && 'vibrationActuator' in Gamepad.prototype;

const join = (a: number, b: number): number => 1 - (1 - a) * (1 - b);
const drive = (level: number, gain: number): number => (level * gain < SILENCE ? 0 : clamp(START + (1 - START) * level * gain, 0, 1));

/**
 * Vibración de un mando. Un mando solo obedece la última orden recibida, así que aquí se mezclan los golpes sueltos con el
 * zumbido continuo y se manda el resultado unas diez veces por segundo. En el original un acumulador daba la fuerza a pulsos
 * (controller.c), porque el motor de la N64 solo sabía estar encendido o apagado.
 */
export class Rumble {
  private readonly pulses: Pulse[] = [];
  private readonly base: Shake = { strong: 0, weak: 0 };
  private readonly sent: Shake = { strong: 0, weak: 0 };
  private wait = 0;
  /** El golpe más fuerte de este paso. */
  private knock = 0;

  /**
   * @param pads mandos que vibran; @param handheld se está jugando con el teléfono en la mano: vibra él, y solo con los golpes
   * @param onBuzz aviso de que el teléfono va a vibrar, y cuántos milisegundos
   */
  constructor(private readonly pads: () => readonly Gamepad[], private readonly handheld: () => boolean = () => false, private readonly onBuzz: (ms: number) => void = () => undefined) {}

  /** Golpe suelto. */
  hit(strong: number, weak: number, milliseconds: number): void {
    const steps = Math.max(1, Math.round(milliseconds / STEP_MS));
    this.pulses.push({ strong: clamp(strong, 0, 1), weak: clamp(weak, 0, 1), left: steps, steps });
    this.knock = Math.max(this.knock, clamp(strong, 0, 1), clamp(weak, 0, 1) * 0.7);
  }

  /** Zumbido de este paso; hay que repetirlo mientras dure. */
  hum(strong: number, weak: number): void {
    this.base.strong = Math.max(this.base.strong, clamp(strong, 0, 1));
    this.base.weak = Math.max(this.base.weak, clamp(weak, 0, 1));
  }

  /** Calla en el acto. */
  still(): void {
    this.pulses.length = 0;
    this.base.strong = this.base.weak = this.knock = 0;
    this.stop();
  }

  /** Una llamada por paso. @param gain fuerza elegida en las opciones, de 0 a 1 */
  step(gain: number): void {
    const { base, sent, pulses } = this;
    let { strong, weak } = base;
    base.strong = base.weak = 0;
    this.buzz(this.knock * gain);
    this.knock = 0;
    for (let i = pulses.length - 1; i >= 0; i--) {
      const pulse = pulses[i], fade = Math.min(1, pulse.left / pulse.steps / (1 - PULSE_HOLD));
      strong = join(strong, pulse.strong * fade);
      weak = join(weak, pulse.weak * fade);
      if (--pulse.left <= 0) pulses.splice(i, 1);
    }
    strong = drive(strong, gain);
    weak = drive(weak, gain);
    this.wait--;
    if (strong === 0 && weak === 0) {
      this.stop();
      return;
    }
    if (this.wait > 0 && strong - sent.strong < JUMP && weak - sent.weak < JUMP) return;
    this.wait = REFRESH_STEPS;
    sent.strong = strong;
    sent.weak = weak;
    for (const pad of this.pads()) {
      void pad.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: HOLD_MS, strongMagnitude: strong, weakMagnitude: weak })
        .catch(() => undefined);
    }
  }

  /** El motor de un teléfono solo sabe estar encendido o apagado: la fuerza del golpe se da con lo que dura. */
  private buzz(force: number): void {
    if (force < KNOCK || !this.handheld() || !canBuzz()) return;
    const [least, most] = KNOCK_MS, ms = Math.round(least + (most - least) * force ** 2);
    navigator.vibrate(ms);
    this.onBuzz(ms);
  }

  private stop(): void {
    const { sent } = this;
    if (sent.strong === 0 && sent.weak === 0) return;
    sent.strong = sent.weak = this.wait = 0;
    for (const pad of this.pads()) void pad.vibrationActuator?.reset?.().catch(() => undefined);
  }
}
