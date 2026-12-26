import * as THREE from 'three';
import type { Vehicle } from '../../physics/vehicle';
import type { Track } from '../../track/track';
import type { Effects } from '../effects';
import type { Spot } from '../nearest';
import type { JungleLand } from './land';
import { Litter } from './litter';

/** Pasos que una nave sigue chorreando tras cruzar una cascada. */
const DRIPPING = 75;
/** Más de esto en un paso no es correr: la han vuelto a colocar. */
const LEAP = 900;

/**
 * Lo que hay al borde del camino y reacciona a las naves: hojas que se levantan y cortinas de agua que salpican. Es solo dibujo, a las
 * naves no les cambia nada.
 */
export class Wayside {
  readonly group = new THREE.Group();
  /** Dónde cruza la pista una cascada, en distancia desde la meta. */
  readonly veils: readonly number[];
  private readonly litter: Litter;
  /** Dónde estaba cada nave, y los pasos que le quedan de ir mojada. */
  private readonly before: number[] = [];
  private readonly wet: number[] = [];

  /** @param veils dónde cruza la pista una cascada, en fracción de la vuelta en planta */
  constructor(private readonly track: Track, land: JungleLand, veils: readonly number[]) {
    this.veils = veils.map((at) => track.fromPlan(at));
    this.litter = new Litter(track, land);
    this.group.add(this.litter.group);
  }

  step(vehicles: readonly Vehicle[], eyes: readonly Spot[], effects: Effects): void {
    this.litter.step(vehicles, eyes);
    if (this.veils.length === 0) return;
    const { length } = this.track;
    vehicles.forEach((v, i) => {
      const from = this.before[i] ?? v.s, moved = this.track.wrap(v.s - from + length / 2) - length / 2;
      this.before[i] = v.s;
      if (!v.present) { this.wet[i] = 0; return; }
      if (moved > 0 && moved < LEAP && this.veils.some((at) => this.track.wrap(at - from) < moved)) {
        this.wet[i] = DRIPPING;
        effects.douse(v);
      } else if (this.wet[i] > 0) effects.drip(v, this.wet[i]-- / DRIPPING);
    });
  }

  /** @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(eyes: readonly Spot[], t: number): void { this.litter.draw(eyes, t); }

  clear(): void {
    this.litter.clear();
    this.before.length = this.wet.length = 0;
  }
}
