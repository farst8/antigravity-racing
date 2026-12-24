import { isHandheld } from '../input/touch';

/** Lo que se le pide a la tarjeta gráfica. */
export interface Quality {
  /** Píxeles de imagen por cada píxel de la página, como mucho. */
  readonly ratio: number;
  /** Muestras por píxel para suavizar bordes. */
  readonly samples: number;
  /** El asfalto mojado puede reflejar lo que se ve en pantalla. */
  readonly mirror: boolean;
}

/** Un ordenador: aquí manda lo que elija el jugador, y solo se baja la resolución si no llega ni a unos 35 FPS. */
const DESK: Quality = { ratio: 1.5, samples: 4, mirror: true };
const DESK_LEAST = 0.6;
const DESK_SLOW_MS = 28;
const DESK_WINDOW_MS = 1500;

/**
 * Un teléfono, de más a menos. La pantalla es pequeña y tiene muchísimos píxeles: pasado cierto punto no se distinguen, y cuestan
 * batería y calor. Primero se quita lo que menos se echa de menos.
 */
const LADDER: readonly Quality[] = [
  { ratio: 2.25, samples: 4, mirror: true },
  { ratio: 1.8, samples: 4, mirror: true },
  { ratio: 1.6, samples: 4, mirror: false },
  { ratio: 1.35, samples: 4, mirror: false },
  { ratio: 1.15, samples: 2, mirror: false },
  { ratio: 1, samples: 0, mirror: false },
  { ratio: 0.8, samples: 0, mirror: false },
];
/** Peldaño de cada opción (game/settings.ts, GRAPHICS). La primera, automática, empieza según el teléfono y baja sola. */
const FIXED = { high: 0, medium: 2, low: 5 } as const;
/** Un fotograma que tarda más que esto ya no llega a 60 FPS. */
const LATE_MS = 19.5;
/** Cada cuánto se decide, y qué parte de los fotogramas tiene que llegar tarde para bajar un peldaño. */
const WINDOW_MS = 2000;
const TOO_MANY = 0.3;
/** Si el propio juego tarda más que esto en preparar un fotograma, lo lento es el procesador: bajar la imagen no arreglaría nada. */
const BUSY_MS = 13;
/** Si tras bajar estos peldaños seguidos cada fotograma tarda casi lo mismo, el freno es otro (el ahorro de batería, por ejemplo) y se devuelven. */
const FUTILE = 3;
const GAIN = 0.95;

/** Con cuánto se empieza: un teléfono de gama alta reciente dice tener ocho núcleos y ocho gigas. Los iPhone no dicen la memoria. */
export function firstStep(cores: number, gigas: number | undefined): number {
  if (gigas === undefined) return cores >= 6 ? 1 : 3;
  return gigas >= 8 && cores >= 8 ? 1 : gigas >= 4 ? 3 : 4;
}

/** Decide con qué detalle se dibuja y lo ajusta en marcha para no perder fluidez. */
export class QualityKeeper {
  /** Dónde ha quedado el teléfono en la pista anterior: no se vuelve a empezar desde arriba en cada una. */
  private static reached = -1;
  private step: number;
  /** En un ordenador, lo que se ha tenido que bajar la resolución. */
  private squeeze = 1;
  private choice = 0;
  private time = 0;
  private frames = 0;
  private late = 0;
  private work = 0;
  /** Lo que tardaba un fotograma antes de la última bajada, y cuántas seguidas no han servido. */
  private slower = 0;
  private futile = 0;
  private settled = false;

  constructor(readonly handheld = isHandheld()) {
    const { hardwareConcurrency = 4, deviceMemory } = navigator as Navigator & { deviceMemory?: number };
    this.step = QualityKeeper.reached >= 0 ? QualityKeeper.reached : firstStep(hardwareConcurrency, deviceMemory);
  }

  /** @param choice la opción elegida (GRAPHICS); @returns si cambia algo */
  choose(choice: number): boolean {
    if (!this.handheld || choice === this.choice) return false;
    const before = this.now;
    this.choice = choice;
    this.clear();
    return this.now !== before;
  }

  get now(): Quality {
    if (!this.handheld) return DESK;
    return LADDER[[this.step, FIXED.high, FIXED.medium, FIXED.low][this.choice] ?? this.step];
  }

  /** Píxeles de imagen por cada uno de la página. @param screen los que tiene la pantalla */
  ratio(screen: number): number { return Math.max(Math.min(screen, this.now.ratio) * this.squeeze, Math.min(screen, this.handheld ? 0 : DESK_LEAST)); }

  private clear(): void { this.time = this.frames = this.late = this.work = 0; }

  /** Un fotograma más. @param ms lo que ha durado; @param work lo que ha tardado el juego en prepararlo; @returns si hay que cambiar algo */
  note(ms: number, work: number): boolean {
    this.time += ms;
    this.work += work;
    this.frames++;
    if (ms > LATE_MS) this.late++;
    if (this.time < (this.handheld ? WINDOW_MS : DESK_WINDOW_MS)) return false;
    const { time, frames, late, work: busy } = this;
    this.clear();
    if (!this.handheld) {
      if (time / frames <= DESK_SLOW_MS || DESK.ratio * this.squeeze <= DESK_LEAST) return false;
      this.squeeze *= 0.85;
      return true;
    }
    if (this.choice !== 0 || this.settled || late / frames < TOO_MANY || busy / frames > BUSY_MS) return false;
    const mean = time / frames;
    this.futile = this.slower > 0 && mean > this.slower * GAIN ? this.futile + 1 : 0;
    this.slower = mean;
    if (this.futile >= FUTILE) {
      this.settled = true;
      this.step -= FUTILE;
    } else if (this.step < LADDER.length - 1) this.step++;
    else return false;
    QualityKeeper.reached = this.step;
    return true;
  }
}
