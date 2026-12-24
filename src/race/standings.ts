import * as C from '../physics/constants';
import type { Racer } from './racer';

/** Cómo quedó alguien: fuera de carrera o no, y lo que tardó, en pasos. */
export interface Placed { readonly id: number; readonly out: boolean; readonly steps: number }

/** Cómo está una carrera, del primero al último. A quien sigue en la pista se le calcula el tiempo por lo que lleva recorrido (racer.c, al llegar el jugador). */
export const arrivalsOf = ({ clock, standings: { order, laps } }: { readonly clock: number; readonly standings: Pick<Standings, 'order' | 'laps'> }, trackLength: number): Placed[] =>
  order.map(({ id, finishSteps, retiredAt, distance }) => ({ id, out: finishSteps === 0 && retiredAt > 0, steps: finishSteps || Math.round((clock * laps * trackLength) / Math.max(1, distance)) }));

/** Cuenta vueltas por distancia recorrida, así retroceder sobre la meta no puntúa, y ordena la carrera. */
export class Standings {
  /** Participantes ordenados, del primero al último. */
  readonly order: Racer[];

  constructor(private readonly racers: readonly Racer[], private readonly trackLength: number, readonly laps: number) {
    this.order = [...racers];
  }

  /** Empieza de cero con cada nave ya colocada en la parrilla, por detrás de la línea de salida. */
  reset(): void {
    for (const r of this.racers) {
      r.distance = r.vehicle.s - this.trackLength;
      r.lap = 1;
      r.lapSteps.length = 0;
      r.finishSteps = r.retiredAt = r.glide = r.glideSteps = 0;
    }
    this.sort();
  }

  /**
   * Avanza a un participante después de moverlo. Ardiendo todavía se corre: las vueltas cuentan hasta que explota, y si cruza la meta ha
   * llegado (racer.c: el recuento solo se salta a quien ya ha explotado, a quien cae y a quien ha terminado).
   * @param previousS posición en la pista antes del paso
   * @param clock pasos desde la salida
   * @returns verdadero si acaba de completar una vuelta
   */
  advance(r: Racer, previousS: number, clock: number): boolean {
    const { vehicle: v } = r;
    if (!v.present || v.status === 'falling') {
      if (r.retiredAt > 0 || r.finishSteps > 0) return false;
      if (v.status === 'destroyed' && this.slidesHome(r)) return false;
      r.retiredAt = clock;
      return false;
    }
    let d = v.s - previousS;
    if (d > this.trackLength / 2) d -= this.trackLength;
    if (d < -this.trackLength / 2) d += this.trackLength;
    return this.move(r, d, clock);
  }

  /** Un paso de los restos de quien ha explotado a un paso de la meta: siguen arrastrándose hasta cruzarla. @returns verdadero si la cruzan */
  slide(r: Racer, clock: number): boolean {
    if (r.glide === 0) return false;
    if (++r.glideSteps > C.WRECK_FLIGHT) r.glide *= C.WRECK_DRAG;
    if (!this.move(r, r.glide, clock)) return false;
    r.glide = 0;
    return true;
  }

  /** Al explotar en la última vuelta: si a los restos les da para llegar a la meta, también es llegar. Es regla propia. */
  private slidesHome(r: Racer): boolean {
    const { finalVel, surface } = r.vehicle, pace = finalVel.dot(surface.basis.forward) * C.WRECK_PACE;
    // Con un pelo de margen: al final van tan despacio que no acabarían de cruzar.
    const reach = pace * (C.WRECK_FLIGHT + C.WRECK_DRAG / (1 - C.WRECK_DRAG)) * 0.98;
    if (r.lap !== this.laps || this.laps * this.trackLength - r.distance > reach) return false;
    r.glide = pace;
    return true;
  }

  /** Suma lo recorrido. @returns verdadero si acaba de completar una vuelta */
  private move(r: Racer, d: number, clock: number): boolean {
    r.distance += d;
    if (r.distance < r.lap * this.trackLength) return false;
    r.lap++;
    if (r.finishSteps > 0) return false;
    r.lapSteps.push(clock - r.lapSteps.reduce((sum, steps) => sum + steps, 0));
    if (r.lap > this.laps) r.finishSteps = clock;
    return true;
  }

  /** Primero quienes han llegado, luego quienes corren y al final los eliminados, del último al primero en caer (racer.c, raceDistancePosition). */
  sort(): void {
    const group = (r: Racer): number => (r.finishSteps > 0 ? 0 : r.retiredAt > 0 ? 2 : 1);
    // Inserción: el orden apenas cambia entre dos pasos y así no se crea nada nuevo.
    const { order } = this;
    for (let i = 1; i < order.length; i++) {
      const r = order[i];
      let j = i - 1;
      while (j >= 0 && this.isAhead(r, order[j], group)) order[j + 1] = order[j--];
      order[j + 1] = r;
    }
    order.forEach((r, i) => { r.position = i + 1; });
  }

  private isAhead(a: Racer, b: Racer, group: (r: Racer) => number): boolean {
    const ga = group(a), gb = group(b);
    if (ga !== gb) return ga < gb;
    if (ga === 0) return a.finishSteps < b.finishSteps;
    return ga === 1 ? a.distance > b.distance : a.retiredAt > b.retiredAt;
  }
}
