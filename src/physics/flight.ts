import { clamp } from '../math/vec3';
import type { Vehicle } from './vehicle';

/** Altura a la que el vuelo empieza a contar y a la que ya cuenta entero: un bote sobre un bache no es volar. */
const FLIGHT_FROM = 22;
const FLIGHT_FULL = 80;

/** Cuánto vuela una nave, de 0 a 1: para lo que se oye y lo que se nota en el mando. */
export const flightOf = (v: Vehicle): number =>
  !v.airborne || v.status !== 'racing' ? 0 : v.aloft ? 1 : clamp((v.height - FLIGHT_FROM) / (FLIGHT_FULL - FLIGHT_FROM), 0, 1);
