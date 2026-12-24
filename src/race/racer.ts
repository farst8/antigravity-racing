import type { Vehicle } from '../physics/vehicle';

/** Participante: su nave y cómo va en la carrera. */
export interface Racer {
  readonly id: number;
  readonly vehicle: Vehicle;
  /** Distancia desde la línea de salida; negativa en la parrilla. */
  distance: number;
  /** Vuelta en curso, desde 1. */
  lap: number;
  position: number;
  /** Duración de cada vuelta terminada, en pasos. */
  readonly lapSteps: number[];
  /** Pasos desde la salida hasta la meta; 0 mientras no llega. */
  finishSteps: number;
  /** Paso en el que quedó fuera de carrera; 0 si sigue en ella. */
  retiredAt: number;
  /** Unidades por paso que avanzan aún sus restos, si van a cruzar la meta; 0 si no. Y los pasos que llevan en ello. */
  glide: number;
  glideSteps: number;
  /** Naves que ha destruido; solo se cuentan las de los jugadores. */
  kos: number;
}

export const createRacer = (id: number, vehicle: Vehicle): Racer =>
  ({ id, vehicle, distance: 0, lap: 1, position: id + 1, lapSteps: [], finishSteps: 0, retiredAt: 0, glide: 0, glideSteps: 0, kos: 0 });
