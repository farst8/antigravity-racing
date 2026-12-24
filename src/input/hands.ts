import type { Controller } from './inputManager';

/** Con qué juega cada uno cuando son dos. */
export class Hands {
  private readonly held: [Controller | null, Controller | null] = [null, null];

  of(player: number): Controller | null { return this.held[player] ?? null; }

  holds(device: Controller): boolean { return this.held.includes(device); }

  /** @param device lo que coge ese jugador, o nada si lo suelta */
  give(player: number, device: Controller | null): void { this.held[player] = device; }
}
