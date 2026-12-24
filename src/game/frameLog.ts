/** Lo que se dibujó en un fotograma: ayuda a saber por qué el siguiente llegó tarde. */
export interface FrameLoad {
  readonly draws: number;
  /** Tiempo de la tarjeta gráfica, en ms, medido unos fotogramas antes; 0 si el navegador no lo da. */
  readonly gpu: number;
  /** Shaders compilados hasta ahora: si sube en plena carrera, la compilación causa el tirón. */
  readonly programs: number;
  /** Alto real de la imagen: cambia cuando se baja la resolución. */
  readonly height: number;
}

/** Un fotograma que llegó tarde. */
export interface Hitch extends FrameLoad {
  /** Posición en la vuelta, de 0 a 1. */
  readonly at: number;
  readonly lap: number;
  /** Tiempo desde el fotograma anterior, en ms. */
  readonly ms: number;
  /** Parte de ese tiempo que ocupó el propio juego; el resto es del navegador o de la tarjeta gráfica. */
  readonly own: number;
}

/** Un fotograma que dura más que esto se nota: la imagen ha bajado de 60 FPS. */
const LATE_MS = (1000 / 60) * 1.25;
const SMOOTHING = 0.03;
/** Tirones que se guardan, y cuántos de los peores salen en el registro. */
const LIMIT = 2000;
const LISTED = 40;
/** Por encima de esto no es un tirón: se cambió de pestaña o de ventana. */
const PAUSE_MS = 1000;
/** Tramos en que se divide la vuelta para el resumen, y datos de cada uno: fotogramas, tardíos, ms, peor ms, ms del juego, dibujos y ms de la tarjeta. */
const SECTORS = 20;
const FIELDS = 7;

/** Apunta dónde se retrasan los fotogramas durante la carrera, para localizar los tirones. */
export class FrameLog {
  readonly hitches: Hitch[] = [];
  /** Ritmo normal, en ms: media móvil. */
  pace = 0;
  /** Trabajo habitual de la tarjeta gráfica por fotograma, en ms. */
  card = 0;
  private readonly sectors = new Float64Array(SECTORS * FIELDS);

  clear(): void {
    this.hitches.length = 0;
    this.sectors.fill(0);
  }

  /** @param ms tiempo desde el fotograma anterior; @param own lo que tardó el juego en preparar ese fotograma, y load lo que dibujó */
  add(ms: number, own: number, at: number, lap: number, load: FrameLoad): void {
    if (ms <= 0 || ms > PAUSE_MS) return;
    if (this.pace === 0) this.pace = ms;
    const late = ms > LATE_MS;
    this.pace += (ms - this.pace) * SMOOTHING;
    this.card += (load.gpu - this.card) * SMOOTHING;
    if (late && this.hitches.length < LIMIT) this.hitches.push({ at, lap, ms, own, gpu: load.gpu, draws: load.draws, programs: load.programs, height: load.height });

    const { sectors } = this, i = Math.min(SECTORS - 1, Math.max(0, Math.floor(at * SECTORS))) * FIELDS;
    sectors[i]++;
    if (late) sectors[i + 1]++;
    sectors[i + 2] += ms;
    sectors[i + 3] = Math.max(sectors[i + 3], ms);
    sectors[i + 4] += own;
    sectors[i + 5] += load.draws;
    sectors[i + 6] += load.gpu;
  }

  /** Registro completo en texto, para copiarlo y enviarlo. @param heading datos del equipo y de la pista */
  report(heading: readonly string[]): string {
    const worst = this.hitches.map((h, i) => ({ h, i })).sort((a, b) => b.h.ms - a.h.ms).slice(0, LISTED).sort((a, b) => a.i - b.i);
    const lines = [...heading, `Pace ${this.pace.toFixed(1)} ms, frames below 60 FPS: ${this.hitches.length}`, '',
      `${worst.length} worst: lap, point, ms, game ms, GPU ms, draws, shaders, height`];
    for (const { h } of worst) {
      lines.push([h.lap, `${(h.at * 100).toFixed(1)}%`, h.ms.toFixed(1), h.own.toFixed(1), h.gpu.toFixed(1), h.draws, h.programs, h.height].join('; '));
    }
    lines.push('', 'Sectors: from, frames, stutters, average ms, worst ms, game ms, GPU ms, draws');
    for (let s = 0; s < SECTORS; s++) {
      const [count, late, ms, longest, own, draws, gpu] = this.sectors.subarray(s * FIELDS, (s + 1) * FIELDS);
      if (count === 0) continue;
      lines.push([`${(s * 100) / SECTORS}%`, count, late, (ms / count).toFixed(2), longest.toFixed(1), (own / count).toFixed(2), (gpu / count).toFixed(2), Math.round(draws / count)].join('; '));
    }
    return lines.join('\n');
  }
}
