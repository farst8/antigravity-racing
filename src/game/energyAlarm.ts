import { clamp, lerp } from '../math/vec3';

/** Energía, en fracción del máximo, a partir de la cual avisa. */
const START = 0.32;
/** Pasos entre avisos con la alarma recién encendida y con la barra vacía. */
const SLOWEST = 72;
const FASTEST = 14;
const FADE = 0.88;

/** Aviso de energía baja: el sonido es siempre el mismo y se acelera cuanto menos queda; el borde rojo, además, se intensifica. */
export class EnergyAlarm {
  /** Destello del borde de la pantalla, de 0 a 1. */
  pulse = 0;
  private wait = 0;

  reset(): void { this.pulse = this.wait = 0; }

  /**
   * Una llamada por paso.
   * @param level energía restante, de 0 a 1
   * @returns verdadero si toca avisar en este paso
   */
  step(level: number, active: boolean): boolean {
    this.pulse *= FADE;
    if (!active || level >= START) {
      this.wait = 0;
      return false;
    }
    const urgency = clamp(1 - level / START, 0, 1);
    if (--this.wait > 0) return false;
    this.wait = Math.round(lerp(SLOWEST, FASTEST, urgency ** 0.75));
    this.pulse = lerp(0.35, 1, urgency);
    return true;
  }
}
